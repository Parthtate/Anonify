#!/usr/bin/env bash
# End-to-end API checks against a running Anonify server.
#
#   npm run build && npm start      # in one terminal
#   npm run test:e2e                # in another
#
# Talks to the database named in .env and cleans up after itself: it deletes accounts
# matching /^(e2e_|tmp_|anonify_demo)/ and clears the rate-limit buckets so the suite is
# repeatable. It refuses to start if the database holds any other account. It used to
# also delete any account holding E2E_EMAIL, and that removed a real account which had
# signed up with the same address. Reports are NOT cleared wholesale — only the
# suite's own probe rows are removed, because real reported notes are training data.
#
# E2E_EMAIL must be a real inbox you control. It falls back to BREVO_SENDER_EMAIL,
# which only works while the sender is a mailbox: once the sender is a no-reply
# address on an authenticated domain, signing up as it bounces every run and costs
# that domain sending reputation.
set -u
cd "$(dirname "$0")/.." || exit 1

B=${BASE_URL:-http://localhost:3000}
U="e2e_$(date +%H%M%S)"
P="Test@12345"
NEWP="Fresh@98765"
CHP="Rotated@24680"
EMAIL=$(awk -F= '/^E2E_EMAIL=/{print $2}' .env | tr -d '[:space:]')
EMAIL=${EMAIL:-$(awk -F= '/^BREVO_SENDER_EMAIL=/{print $2}' .env | tr -d '[:space:]')}
# Signed up with the local part upper-cased on purpose. Emails are stored lowercase
# and every lookup normalises to match, so an address typed with a capital letter must
# still be findable — it used to be written verbatim and then never found again, which
# silently broke password reset and sign-in by email.
EMAIL_MIXED=$(printf '%s' "$EMAIL" | awk -F@ '{print toupper($1)"@"$2}')
EMAIL_LOWER=$(printf '%s' "$EMAIL" | tr 'A-Z' 'a-z')
JAR=$(mktemp)
PASS=0
FAIL=0
CLEAN="Hey, hope your week is going well. Keep it up!"
BAD="shut up already, you idiot"

req() { # method path [json] -> CODE, BODY
  local m=$1 p=$2 d=${3:-} out
  if [ -n "$d" ]; then
    out=$(curl -s -b "$JAR" -c "$JAR" -X "$m" -H 'content-type: application/json' -d "$d" -w $'\n%{http_code}' "$B$p")
  else
    out=$(curl -s -b "$JAR" -c "$JAR" -X "$m" -w $'\n%{http_code}' "$B$p")
  fi
  CODE=${out##*$'\n'}; BODY=${out%$'\n'*}
}
check() { # label expected-code [substring]
  local ok=1
  [ "$CODE" = "$2" ] || ok=0
  if [ -n "${3:-}" ]; then case "$BODY" in *"$3"*) ;; *) ok=0;; esac; fi
  if [ $ok = 1 ]; then PASS=$((PASS+1)); printf 'PASS  %-48s %s\n' "$1" "$CODE"
  else FAIL=$((FAIL+1)); printf 'FAIL  %-48s got %s want %s%s\n      body: %s\n' \
    "$1" "$CODE" "$2" "${3:+ containing \"$3\"}" "${BODY:0:200}"; fi
}
dbnode() { # $1 = JS body with `col` (users) and `rl` (ratelimits) in scope
  node -e "
const fs=require('fs');
const env=Object.fromEntries(fs.readFileSync('.env','utf8').split(/\r?\n/).filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1).trim()]));
const m=require('mongoose');const crypto=require('crypto');
m.connect(env.MONGODB_URI,{serverSelectionTimeoutMS:10000}).then(async()=>{
  const TEST_NAMES=/^(e2e_|tmp_|anonify_demo)/;
  const col=m.connection.collection('users');const rl=m.connection.collection('ratelimits');const rep=m.connection.collection('reports');
  $1
  process.exit(0);
}).catch(e=>{console.log('DBERR '+e.message.slice(0,90));process.exit(1)});
" "$U" 2>/dev/null
}

echo "server=$B  user=$U"
echo "--- preflight: clear test accounts and rate-limit buckets ---"
# Read-only, and before any write. Fails closed: no number means no run.
REAL=$(dbnode "console.log(await col.countDocuments({username:{\$not:TEST_NAMES}}))")
if [ "$REAL" != "0" ]; then
  echo "REFUSED: the database in .env holds ${REAL} account(s) this suite did not create."
  echo "         Point MONGODB_URI at an empty test database. Nothing was changed."
  exit 1
fi
dbnode "const r=await col.deleteMany({username:TEST_NAMES});await rl.deleteMany({});console.log('  cleared '+r.deletedCount+' leftover test account(s)');"

echo "--- sign-up and verification ---"
req GET "/api/check-username-unique?username=$U";              check "username availability" 200 "unique"
req POST /api/sign-up "{\"username\":\"tmp_age1\",\"email\":\"$EMAIL\",\"password\":\"$P\"}"
                                                                check "sign-up without the 18+ flag is refused" 400 "18 or older"
req POST /api/sign-up "{\"username\":\"tmp_age2\",\"email\":\"$EMAIL\",\"password\":\"$P\",\"confirmedAdult\":false}"
                                                                check "sign-up with 18+ declined is refused" 400 "18 or older"
req POST /api/sign-up "{\"username\":\"has space\",\"email\":\"$EMAIL\",\"password\":\"$P\",\"confirmedAdult\":true}"
                                                                check "sign-up rejects a bad username" 400
req POST /api/sign-up "{\"username\":\"tmp_pw\",\"email\":\"$EMAIL\",\"password\":\"123\",\"confirmedAdult\":true}"
                                                                check "sign-up rejects a short password" 400
req POST /api/sign-up "{\"username\":\"$U\",\"email\":\"$EMAIL_MIXED\",\"password\":\"$P\",\"confirmedAdult\":true}"
                                                                check "sign-up (sends a real email)" 201
if grep -q 'anonify-signup' "$JAR"; then
  PASS=$((PASS+1)); printf 'PASS  %-48s cookie in the jar\n' "creating an account sets the sign-up ticket"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s no anonify-signup cookie\n' "creating an account sets the sign-up ticket"
fi
STORED=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u?u.email:'NOUSER')")
if [ "$STORED" = "$EMAIL_LOWER" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s %s\n' "mixed-case email stored lowercase" "$STORED"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s stored "%s" want "%s"\n' "mixed-case email stored lowercase" "$STORED" "$EMAIL_LOWER"
fi
AGEAT=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u&&u.ageConfirmedAt?'YES':'NO')")
if [ "$AGEAT" = "YES" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s recorded\n' "18+ affirmation stored on the account"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s ageConfirmedAt missing\n' "18+ affirmation stored on the account"
fi
req POST /api/sign-up "{\"username\":\"$U\",\"email\":\"tmp_other@example.invalid\",\"password\":\"$P\",\"confirmedAdult\":true}"
                                                                check "taken username is 400, not 500" 400 "already taken"
# Same address while the first sign-up is still unverified, but a NEW username: the
# code is re-issued to the pending account (which keeps its name and password), and
# the response must say so instead of claiming a registration. A 201 here sent the
# browser to /verify/<new-name> — "User not found", resend posting the same wrong
# name — with the email's one-tap link built from the wrong username too (real email).
req POST /api/sign-up "{\"username\":\"tmp_squat\",\"email\":\"$EMAIL\",\"password\":\"$P\",\"confirmedAdult\":true}"
                                                                check "pending email with a new username is honest" 409 "waiting to be verified"
SQUAT=$(dbnode "console.log(await col.findOne({username:'tmp_squat'})?'CREATED':'ABSENT')")
if [ "$SQUAT" = "ABSENT" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s pending row kept its username\n' "no account created under the new name"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s a tmp_squat row exists\n' "no account created under the new name"
fi
# Re-submitting sign-up for a pending account re-issues the code without checking the
# password, so it must never hand out a sign-in ticket: whoever knew the email and the
# username would be signed in as the owner the moment the owner verified.
RESUBMIT=$(curl -s -o /dev/null -D - -X POST -H 'content-type: application/json' \
  -d "{\"username\":\"$U\",\"email\":\"$EMAIL\",\"password\":\"Other@12345\",\"confirmedAdult\":true}" "$B/api/sign-up")
case "$RESUBMIT" in
  *anonify-signup=*) FAIL=$((FAIL+1)); printf 'FAIL  %-48s ticket cookie was set\n' "re-submitted sign-up issues no ticket";;
  *" 201"*) PASS=$((PASS+1)); printf 'PASS  %-48s 201, no ticket cookie\n' "re-submitted sign-up issues no ticket";;
  *) FAIL=$((FAIL+1)); printf 'FAIL  %-48s %s\n' "re-submitted sign-up issues no ticket" "$(printf '%s' "$RESUBMIT" | head -1)";;
esac
OTP=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u?u.verifyCode:'NOUSER')")
echo "      code from DB: $OTP"
req POST /api/verify-code "{\"username\":\"$U\",\"code\":\"000000\"}"; check "wrong code rejected" 400 "Incorrect"
# Resend, and the expiry it exists to rescue. Expiring the code by hand is the only
# way to reach that branch without waiting an hour.
dbnode "await col.updateOne({username:process.argv[1]},{\$set:{verifyCodeExpiry:new Date(Date.now()-1000)}});" >/dev/null
req POST /api/verify-code "{\"username\":\"$U\",\"code\":\"$OTP\"}"
                                                                check "an expired code is refused" 400 "expired"
req POST /api/resend-code '{}';                                 check "resend needs a username" 400
req POST /api/resend-code '{"username":{"$ne":null}}';           check "resend rejects an operator" 400
# Existence of a username is public (/u/<name>, check-username-unique), so a
# missing name is answered honestly instead of "on its way" into the void. What
# stays hidden is verification STATUS: an existing account answers identically
# whether or not it is verified (see "resend is a no-op once verified" below).
req POST /api/resend-code '{"username":"no_such_user_zz"}';       check "resend for a missing name says so" 404 "No account"
req POST /api/resend-code "{\"username\":\"$U\"}"
                                                                check "resend issues a new code (real email)" 200 "on its way"
OTP2=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u?u.verifyCode:'NOUSER')")
if [ -n "$OTP2" ] && [ "$OTP2" != "$OTP" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s code changed and unexpired\n' "resend replaces the expired code"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s old=%s new=%s\n' "resend replaces the expired code" "$OTP" "$OTP2"
fi
req POST /api/verify-code "{\"username\":\"$U\",\"code\":\"$OTP2\"}"
                                                                check "the resent code verifies" 200 "verified"
# The spent code is erased, not kept: the Privacy Policy publishes its lifetime, and
# a verified account has no use for it.
ERASED=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u.verifyCode===undefined&&u.verifyCodeExpiry===undefined?'ERASED':'KEPT')")
if [ "$ERASED" = "ERASED" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s code and expiry unset\n' "verifying erases the spent code"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s %s\n' "verifying erases the spent code" "$ERASED"
fi
# Clicking the link in the email twice read as a wrong code, then after an hour as an
# expired one, while resend-code answers only unverified accounts: a dead end.
req POST /api/verify-code "{\"username\":\"$U\",\"code\":\"$OTP2\"}"
                                                                check "verifying twice is idempotent" 200 "verified"
# A verified account must not be able to pull a fresh code into a real inbox.
req POST /api/resend-code "{\"username\":\"$U\"}"
                                                                check "resend is a no-op once verified" 200 "on its way"
SAME=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u.verifyCode===undefined?'NONE':'REISSUED')")
if [ "$SAME" = "NONE" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s still no code on the account\n' "resend does nothing for a verified account"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s code was reissued (%s)\n' "resend does nothing for a verified account" "$SAME"
fi

echo "--- sign-in ---"
req GET /api/auth/csrf
CSRF=$(printf '%s' "$BODY" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
signin() { # identifier password -> CODE/BODY
  local out
  out=$(curl -s -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrfToken=$CSRF" \
    --data-urlencode "identifier=$1" --data-urlencode "password=$2" --data-urlencode "json=true" \
    -w $'\n%{http_code}' "$B/api/auth/callback/credentials")
  CODE=${out##*$'\n'}; BODY=${out%$'\n'*}
  case "$BODY" in *"error="*) CODE="ERR";; esac
}
ticket() { # sign in with the sign-up ticket cookie in $JAR -> CODE/BODY
  local out
  out=$(curl -s -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrfToken=$CSRF" --data-urlencode "json=true" \
    -w $'\n%{http_code}' "$B/api/auth/callback/signup-ticket")
  CODE=${out##*$'\n'}; BODY=${out%$'\n'*}
  case "$BODY" in *"error="*) CODE="ERR";; esac
}
# Verifying in a different browser: the code proved the email, not the password.
MAIN_JAR=$JAR; MAIN_CSRF=$CSRF; JAR=$(mktemp); req GET /api/auth/csrf
CSRF=$(printf '%s' "$BODY" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
ticket;                                check "no sign-up ticket, no sign-in" ERR
JAR=$MAIN_JAR; CSRF=$MAIN_CSRF
ticket;                                check "the sign-up browser is signed in on verify" 200
req GET /api/auth/session;             check "ticket session carries the username" 200 "\"username\":\"$U\""
ticket;                                check "the sign-up ticket works only once" ERR
# A browser left holding a ticket (a shared computer, or a stranger who signed up with
# someone else's address) must get nothing once the owner verifies anywhere else.
# Staged by hand: the account pending again with a fresh ticket, the code entered
# from a clean jar, then the ticket presented from a jar that holds only it.
STALE=$(dbnode "const t=crypto.randomBytes(32).toString('hex');await col.updateOne({username:process.argv[1]},{\$set:{isVerified:false,verifyCode:'135791',verifyCodeExpiry:new Date(Date.now()+600000),signupTicketHash:crypto.createHash('sha256').update(t).digest('hex'),signupTicketExpiry:new Date(Date.now()+3600000)}});console.log(t)")
MAIN_JAR=$JAR; MAIN_CSRF=$CSRF; JAR=$(mktemp)
req POST /api/verify-code "{\"username\":\"$U\",\"code\":\"135791\"}"
                                       check "verifying elsewhere still verifies" 200 "verified"
GONE=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u.signupTicketHash===undefined&&u.signupTicketExpiry===undefined?'ERASED':'KEPT')")
if [ "$GONE" = "ERASED" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s hash and expiry unset\n' "verifying elsewhere erases the sign-up ticket"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s %s\n' "verifying elsewhere erases the sign-up ticket" "$GONE"
fi
JAR=$(mktemp); req GET /api/auth/csrf
CSRF=$(printf '%s' "$BODY" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
printf '%s\tFALSE\t/\tFALSE\t0\tanonify-signup\t%s\n' "$(printf '%s' "$B" | sed -E 's#^https?://([^:/]+).*#\1#')" "$STALE" >> "$JAR"
ticket;                                check "a ticket left behind cannot sign in" ERR
JAR=$MAIN_JAR; CSRF=$MAIN_CSRF
signin "no_such_user_zz" "whatever";   check "unknown user: no account enumeration" ERR "not%20right"
signin "$U" "wrongpassword";           check "wrong password: same message" ERR "not%20right"
signin "$U" "$P";                      check "valid credentials sign in" 200
req GET /api/auth/session;             check "session carries the username" 200 "\"username\":\"$U\""
signin "$EMAIL_MIXED" "$P";            check "sign-in by email ignores casing" 200

echo "--- inbox and settings ---"
req GET /api/get-messages;             check "empty inbox returns []" 200 "\"messages\":[]"
req GET /api/accept-messages;          check "accepting is on by default" 200 "\"isAcceptingMessages\":true"
                                       check "new accounts read as age-confirmed" 200 "\"ageConfirmed\":true"
# An account predating the gate: strip the stamp and confirm the app asks, then records.
dbnode "await col.updateOne({username:process.argv[1]},{\$unset:{ageConfirmedAt:1}});" >/dev/null
req GET /api/accept-messages;          check "legacy account reads as unconfirmed" 200 "\"ageConfirmed\":false"
req POST /api/confirm-age;             check "age can be confirmed" 200 "recorded"
req GET /api/accept-messages;          check "confirmation persists" 200 "\"ageConfirmed\":true"
STAMP1=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u.ageConfirmedAt?String(u.ageConfirmedAt.getTime()):'NONE')")
req POST /api/confirm-age >/dev/null
STAMP2=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u.ageConfirmedAt?String(u.ageConfirmedAt.getTime()):'NONE')")
if [ "$STAMP1" = "$STAMP2" ] && [ "$STAMP1" != "NONE" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s original date kept\n' "re-confirming does not rewrite the date"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s %s then %s\n' "re-confirming does not rewrite the date" "$STAMP1" "$STAMP2"
fi
req GET /api/accept-messages;          check "settings carry the prompt role" 200 "\"role\":\"student\""
req POST /api/role '{"role":"teacher"}';              check "role can be changed" 200 "teacher"
req POST /api/role '{"role":"wizard"}';               check "unknown role refused" 400 "Unknown role"
req POST /api/role '{"role":123}';                    check "non-string role refused" 400
req GET /api/accept-messages;          check "changed role persists" 200 "\"role\":\"teacher\""

echo "--- role-based prompts on the public page ---"
PAGE=$(curl -s "$B/u/$U")
if printf '%s' "$PAGE" | grep -q "never skip"; then
  PASS=$((PASS+1)); printf 'PASS  %-48s teacher pool served\n' "public page shows role-matched prompts"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s teacher prompt not in the HTML\n' "public page shows role-matched prompts"
fi
if printf '%s' "$PAGE" | grep -q "historical figure"; then
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s old generic pool still present\n' "generic prompt pool is gone"
else
  PASS=$((PASS+1)); printf 'PASS  %-48s replaced by role pools\n' "generic prompt pool is gone"
fi
req POST /api/suggest-messages;        check "retired suggestions endpoint is gone" 404

echo "--- moderation (public endpoint) ---"
SESSION_JAR=$JAR; JAR=$(mktemp)
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN\"}";  check "clean note accepted" 201
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$BAD\"}";    check "offensive note blocked" 400 "inappropriate"
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"tu pura chutiya hai\"}"
                                                                check "transliterated abuse blocked" 400 "inappropriate"
# One note delivered, two blocked: the inbox's hourly budget must show 1, not 3, or
# notes that never arrive can lock real senders out of the inbox.
SPENT=$(dbnode "const d=await rl.find({_id:{\$regex:'^send:to:'+process.argv[1]+':'}}).toArray();console.log(String(d.reduce((s,x)=>s+x.count,0)))")
if [ "$SPENT" = "1" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s %s\n' "blocked notes spend no recipient budget" "$SPENT"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s spent "%s" want "1"\n' "blocked notes spend no recipient budget" "$SPENT"
fi
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"hi\"}";      check "too-short note rejected" 400 "at least 10"
req POST /api/send-message "{\"username\":{\"\$ne\":null},\"content\":\"$CLEAN\"}"
                                                                check "operator injection rejected" 400 "Invalid username"
req POST /api/send-message "{\"username\":\"no_such_user_zz\",\"content\":\"$CLEAN\"}"
                                                                check "unknown recipient" 404
JAR=$SESSION_JAR

echo "--- owner actions ---"
req GET /api/get-messages;             check "inbox shows the note" 200 "$CLEAN"
                                       check "total reported" 200 '"total":1'
                                       check "hasMore reported" 200 '"hasMore":false'
MID=$(printf '%s' "$BODY" | sed -E 's/.*"_id":"([a-f0-9]{24})".*/\1/')
req GET "/api/get-messages?before=1970-01-01T00:00:00.000Z"; check "cursor past the end is empty" 200 '"messages":[]'
req GET "/api/get-messages?before=not-a-date";               check "invalid cursor rejected" 400 "Invalid cursor"
req POST /api/accept-messages '{"acceptMessages":false}';    check "pause the inbox" 200
SESSION_JAR=$JAR; JAR=$(mktemp)
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN\"}";  check "paused inbox refuses notes" 403
JAR=$SESSION_JAR
req POST /api/accept-messages '{"acceptMessages":true}';     check "resume the inbox" 200
echo "--- reporting and the labelling loop ---"
dbnode "await rep.deleteMany({content:/E2E REPORT PROBE/});" >/dev/null
SESSION_JAR=$JAR; JAR=$(mktemp)
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"E2E REPORT PROBE - this note is about to be reported.\"}" >/dev/null
JAR=$SESSION_JAR
RID=$(dbnode "const u=await col.findOne({username:process.argv[1]});const note=(u.messages||[]).find(x=>/E2E REPORT PROBE/.test(x.content));console.log(note?String(note._id):'NONE')")
echo "      probe note id: $RID"
req POST "/api/report-message/not-an-objectid";              check "malformed id on report is 404" 404
req POST "/api/report-message/$RID";                         check "report a note" 200 "reported"
req POST "/api/report-message/$RID";                         check "reporting it again is 404" 404
LABEL=$(dbnode "const r=await rep.findOne({content:/E2E REPORT PROBE/});console.log(r?(r.score!==undefined?'YES':'NOSCORE'):'NONE')")
if [ "$LABEL" = "YES" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s label stored with a score\n' "report writes a training label"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s got %s\n' "report writes a training label" "$LABEL"
fi
ANON=$(dbnode "const r=await rep.findOne({content:/E2E REPORT PROBE/});console.log(r&&!r.userId&&!r.username&&!r.ip?'YES':'NO')")
if [ "$ANON" = "YES" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s no identifying fields\n' "report label is anonymous"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s label carries an identifier\n' "report label is anonymous"
fi
dbnode "await rep.deleteMany({content:/E2E REPORT PROBE/});" >/dev/null

req DELETE "/api/delete-message/$MID";                       check "delete one note" 200
req DELETE "/api/delete-message/$MID";                       check "deleting it again is 404" 404
SESSION_JAR=$JAR; JAR=$(mktemp)
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN\"}" >/dev/null
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN 2\"}" >/dev/null
JAR=$SESSION_JAR
req DELETE /api/delete-messages;                             check "delete every note" 200 '"deleted":2'
req GET /api/get-messages;                                   check "inbox empty again" 200 '"total":0'
req DELETE /api/delete-messages;                             check "delete-all on empty is a no-op" 200 '"deleted":0'
req POST /api/accept-messages '{"acceptMessages":"nope"}';   check "accept-messages rejects a non-boolean" 400
req DELETE "/api/delete-message/not-an-objectid";            check "malformed note id is 404, not 500" 404
dbnode "await col.updateOne({username:process.argv[1]},{\$set:{isVerified:false}});" >/dev/null
SESSION_JAR=$JAR; JAR=$(mktemp)
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN\"}"
                                                             check "unverified inbox refuses notes" 404
JAR=$SESSION_JAR
dbnode "await col.updateOne({username:process.argv[1]},{\$set:{isVerified:true}});" >/dev/null

echo "--- not signed in ---"
JAR=$(mktemp)
req GET /api/get-messages;             check "inbox needs auth" 401
req DELETE "/api/delete-message/$MID"; check "delete needs auth" 401
req DELETE /api/delete-messages;       check "delete-all needs auth" 401
req POST /api/confirm-age;             check "age confirmation needs auth" 401
req POST "/api/report-message/$MID";   check "report needs auth" 401

echo "--- password reset ---"
dbnode "await col.updateOne({username:process.argv[1]},{\$unset:{resetTokenHash:1,resetTokenExpiry:1}});" >/dev/null
req POST /api/forgot-password "{\"email\":\"$EMAIL_LOWER\"}"
                                                              check "reset for the real address (real email)" 200 "on its way"
HASTOKEN=$(dbnode "const u=await col.findOne({username:process.argv[1]});console.log(u&&u.resetTokenHash?'YES':'NO')")
if [ "$HASTOKEN" = "YES" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s token written\n' "reset finds an account signed up mixed-case"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s no token written - the lookup missed\n' "reset finds an account signed up mixed-case"
fi
req POST /api/forgot-password '{"email":"not-an-email"}';     check "bad email rejected" 400
req POST /api/forgot-password '{"email":"nobody-here@example.invalid"}'
                                                              check "unknown email: no enumeration" 200 "on its way"
req POST /api/reset-password "{\"token\":\"deadbeef\",\"password\":\"$NEWP\",\"confirmPassword\":\"$NEWP\"}"
                                                              check "bogus token rejected" 400 "invalid or has expired"
req POST /api/reset-password "{\"token\":\"x\",\"password\":\"$NEWP\",\"confirmPassword\":\"different\"}"
                                                              check "mismatched passwords rejected" 400 "must match"
# Plant a known token (the real one only exists in the email) and use it.
dbnode "const t='e2e-token-'+Date.now();const h=require('crypto').createHash('sha256').update(t).digest('hex');await col.updateOne({username:process.argv[1]},{\$set:{resetTokenHash:h,resetTokenExpiry:new Date(Date.now()+36e5)}});require('fs').writeFileSync('.e2e-token',t);" >/dev/null
TOKEN=$(cat .e2e-token 2>/dev/null); rm -f .e2e-token
req POST /api/reset-password "{\"token\":\"$TOKEN\",\"password\":\"$NEWP\",\"confirmPassword\":\"$NEWP\"}"
                                                              check "valid token resets password" 200 "Password updated"
req POST /api/reset-password "{\"token\":\"$TOKEN\",\"password\":\"$NEWP\",\"confirmPassword\":\"$NEWP\"}"
                                                              check "token cannot be reused" 400 "invalid or has expired"
JAR=$(mktemp); req GET /api/auth/csrf
CSRF=$(printf '%s' "$BODY" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
req POST /api/change-password "{\"currentPassword\":\"$NEWP\",\"password\":\"$CHP\",\"confirmPassword\":\"$CHP\"}"
                                       check "change-password needs auth" 401
signin "$U" "$P";                      check "old password no longer works" ERR "not%20right"
signin "$U" "$NEWP";                   check "new password works" 200

echo "--- change password (from dashboard settings) ---"
req POST /api/change-password "{\"currentPassword\":\"wrongpassword\",\"password\":\"$CHP\",\"confirmPassword\":\"$CHP\"}"
                                       check "wrong current password refuses" 400 "not right"
req POST /api/change-password "{\"currentPassword\":\"$NEWP\",\"password\":\"short\",\"confirmPassword\":\"short\"}"
                                       check "short new password rejected" 400
req POST /api/change-password "{\"currentPassword\":\"$NEWP\",\"password\":\"$CHP\",\"confirmPassword\":\"nomatch\"}"
                                       check "mismatched new passwords rejected" 400 "must match"
req POST /api/change-password "{\"currentPassword\":\"$NEWP\",\"password\":\"$CHP\",\"confirmPassword\":\"$CHP\"}"
                                       check "right current password changes it" 200 "changed"
signin "$U" "$NEWP";                   check "replaced password no longer works" ERR "not%20right"
signin "$U" "$CHP";                    check "changed password signs in" 200

echo "--- rate limiting (runs last: it consumes this IP's budget) ---"
JAR=$(mktemp)
LIMITED=""
for i in $(seq 1 34); do
  req POST /api/send-message "{\"username\":\"$U\",\"content\":\"Rate limit probe number $i, hello there.\"}"
  if [ "$CODE" = "429" ]; then LIMITED=$i; break; fi
done
if [ -n "$LIMITED" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s 429 at request %s\n' "send-message is rate limited" "$LIMITED"
  case "$BODY" in *"sending notes very quickly"*) PASS=$((PASS+1)); printf 'PASS  %-48s %s\n' "429 explains itself" ok;;
    *) FAIL=$((FAIL+1)); printf 'FAIL  %-48s body: %s\n' "429 explains itself" "${BODY:0:120}";; esac
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s never hit 429 in 34 requests\n' "send-message is rate limited"
fi


echo "--- account deletion (runs last: it destroys the test account) ---"
# The rate-limit section above left JAR on a signed-out jar; sign back in.
JAR=$(mktemp); req GET /api/auth/csrf
CSRF=$(printf '%s' "$BODY" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
req POST /api/delete-account '{"password":"x"}'; check "deletion needs auth" 401
signin "$U" "$CHP" >/dev/null
# One bucket per prefix, so the email-keyed ones - the only keys that contain regex
# metacharacters - are actually exercised. send:to: alone proves nothing about
# escaping, because a username cannot contain a metacharacter.
dbnode "const u=process.argv[1];const e=(await col.findOne({username:u})).email;for(const k of ['send:to:'+u,'verify:'+u,'signin:'+u.toLowerCase(),'signin:'+e,'signup:email:'+e,'forgot:email:'+e]){await rl.updateOne({_id:k+':999'},{\$set:{count:1,expiresAt:new Date(Date.now()+36e5)}},{upsert:true});}" >/dev/null
# Substring match rather than a regex: replicating the escaping here would test the
# copy, not the code. Any bucket id still containing this account identifies it.
COUNT_MINE="const ids=(await rl.find({},{projection:{_id:1}}).toArray()).map(x=>String(x._id));console.log(String(ids.filter(i=>i.includes(process.argv[1])||i.includes('$EMAIL_LOWER')).length))"
BEFORE=$(dbnode "$COUNT_MINE")
req POST /api/delete-account '{}';                           check "password is required" 400
req POST /api/delete-account '{"password":"wrongpassword"}'; check "wrong password refuses" 400 "not right"
STILL=$(dbnode "console.log(await col.findOne({username:process.argv[1]})?'ALIVE':'GONE')")
if [ "$STILL" = "ALIVE" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s account untouched\n' "a failed attempt deletes nothing"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s account went anyway\n' "a failed attempt deletes nothing"
fi
# Keep a live cookie: the delete response expires it, so without this copy the
# stale-session paths below cannot be reached by the suite at all.
cp "$JAR" "$JAR.stale"
req POST /api/delete-account "{\"password\":\"$CHP\"}";             check "correct password deletes" 200 "gone"
AFTER=$(dbnode "console.log(await col.findOne({username:process.argv[1]})?'ALIVE':'GONE')")
if [ "$AFTER" = "GONE" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s user document removed\n' "account is gone from the database"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s user document still present\n' "account is gone from the database"
fi
LEFT=$(dbnode "$COUNT_MINE")
# Print the survivors, not just a count: "before=13 after=1" does not say which
# key was missed, and naming it is the whole point of this check.
LEFT_IDS=$(dbnode "const ids=(await rl.find({},{projection:{_id:1}}).toArray()).map(x=>String(x._id));console.log(ids.filter(i=>i.includes(process.argv[1])||i.includes('$EMAIL_LOWER')).join(' ')||'-')")
if [ "$BEFORE" != "0" ] && [ "$LEFT" = "0" ]; then
  PASS=$((PASS+1)); printf 'PASS  %-48s %s bucket(s) purged\n' "rate-limit buckets keyed to the user go too" "$BEFORE"
else
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s before=%s after=%s left=%s\n' "rate-limit buckets keyed to the user go too" "$BEFORE" "$LEFT" "$LEFT_IDS"
fi
# The route expires the session cookie, so the session dies with the account even
# if the browser never signs out. Without this the JWT stays valid, middleware keeps
# treating the holder as signed in, and /sign-in bounces them to a dashboard that
# cannot load.
if grep -q "next-auth.session-token" "$JAR"; then
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s cookie survived the delete\n' "deleting clears the session cookie"
else
  PASS=$((PASS+1)); printf 'PASS  %-48s session cookie cleared\n' "deleting clears the session cookie"
fi
req GET /api/get-messages;                                   check "the dead session cannot read an inbox" 401
req POST /api/delete-account "{\"password\":\"$CHP\"}";             check "deleting twice is refused" 401
# The stale-cookie paths: a retry after a lost response, and a second tab that
# lost the race. Both must answer 404 AND expire the cookie, or they recreate the
# stranded state the route exists to prevent: no account, a live session.
SESSION_JAR=$JAR; JAR="$SESSION_JAR.stale"
req GET /api/get-messages;                                   check "a stale session reads no inbox" 404
req POST /api/delete-account "{\"password\":\"$CHP\"}"
                                                             check "a stale session deleting again is 404" 404
if grep -q "next-auth.session-token" "$JAR"; then
  FAIL=$((FAIL+1)); printf 'FAIL  %-48s stale cookie survived\n' "the 404 path kills the session too"
else
  PASS=$((PASS+1)); printf 'PASS  %-48s stale cookie cleared\n' "the 404 path kills the session too"
fi
rm -f "$JAR"; JAR=$SESSION_JAR
SESSION_JAR=$JAR; JAR=$(mktemp)
# The rate-limit section above spent this IP's send budget on purpose, so clear it
# or this probe gets a 429 and can never see the 404 it is testing for.
dbnode "await rl.deleteMany({_id:/^send:ip:/});" >/dev/null
req POST /api/send-message "{\"username\":\"$U\",\"content\":\"$CLEAN\"}"
                                                             check "the public link is dead" 404
JAR=$SESSION_JAR
REPORTS=$(dbnode "console.log(String(await rep.countDocuments({})))")
echo "      reports left untouched: $REPORTS (anonymous by design, never deleted)"

echo
echo "--- cleanup ---"
dbnode "const r=await col.deleteMany({username:TEST_NAMES});await rl.deleteMany({});console.log('  removed '+r.deletedCount+' test account(s); users now '+await col.countDocuments());"
echo
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
