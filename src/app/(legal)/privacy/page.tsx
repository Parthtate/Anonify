import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What Anonify stores, what it deliberately does not store, and how long it keeps it.',
  alternates: { canonical: '/privacy' },
};

const UPDATED = '27 December 2026';

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="!mt-3 text-sm text-stone-500">Last updated: {UPDATED}</p>

      <p>
        Anonify lets you share one link so people can write to you without signing in. This page
        describes what the service stores, what it deliberately does not store, and how long each
        thing is kept. It describes the system as actually built, not an intention.
      </p>

      <h2>If you only read one section</h2>
      <ul>
        <li>
          A note you receive consists of its text and the time it arrived.{' '}
          <strong>Nothing about the sender is recorded alongside it</strong> — no name, no
          account, no email, no IP address, no device identifier.
        </li>
        <li>
          IP addresses <strong>are</strong> processed briefly, but only inside separate
          rate-limiting counters that expire automatically and are never linked to the text of any
          note. See <a href="#rate-limiting">Abuse prevention</a>.
        </li>
        <li>Anonify runs no analytics, no advertising and no third-party tracking of any kind.</li>
      </ul>

      <h2>Who is responsible</h2>
      <p>
        Anonify is operated by an individual, not a company. For any question about your data, or
        to make a request under applicable data-protection law, write to{' '}
        <a href="mailto:hello@anonify.in">hello@anonify.in</a>.
      </p>

      <h2>What is stored, and for how long</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Why</th>
            <th>Kept for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Username</td>
            <td>Your public link</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>Email address</td>
            <td>Verifying the account and resetting the password</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>Password</td>
            <td>Signing in. Stored only as a bcrypt hash — the password itself is never stored</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>A record that you confirmed being 18 or older</td>
            <td>Evidence that the age requirement was applied</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>
              Your inbox settings: which group you said writes to you, whether the inbox is
              paused, and whether the email address has been verified
            </td>
            <td>
              Choosing which starter prompts visitors are offered, and running the inbox. The
              group you pick is your own choice and is never guessed from anything you do
            </td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>Six-digit verification code</td>
            <td>Confirming your email at sign-up</td>
            <td>
              Valid for one hour, and erased the moment you verify. If you never verify, the last
              code stays with the unverified account until it is deleted
            </td>
          </tr>
          <tr>
            <td>Password-reset token</td>
            <td>
              Resetting a forgotten password. Only a SHA-256 hash is stored; the token itself
              exists only in the email
            </td>
            <td>One hour, and deleted the moment it is used</td>
          </tr>
          <tr>
            <td>One-time sign-in ticket</td>
            <td>
              Signing in the browser you created the account in, once your email is verified,
              without asking for the password again. Only a SHA-256 hash is stored; the ticket
              itself exists only in that browser
            </td>
            <td>
              At most one hour. Erased the moment it is used, or as soon as your email is
              verified in a different browser
            </td>
          </tr>
          <tr>
            <td>Notes you receive</td>
            <td>Your inbox</td>
            <td>Until you delete them, or the account</td>
          </tr>
          <tr>
            <td>Rate-limiting counters</td>
            <td>Preventing spam and brute-force attempts</td>
            <td>Deleted automatically, within five minutes to one hour</td>
          </tr>
          <tr>
            <td>The text of a note you report</td>
            <td>Improving the abuse filter</td>
            <td>Kept, with nothing identifying you or the sender</td>
          </tr>
        </tbody>
      </table>

      <h2>Notes sent to you</h2>
      <p>
        A note is stored as its text and a timestamp. There is no sender field, because no sender
        identity is ever collected. Senders do not create accounts and are not asked for any
        personal detail.
      </p>
      <p>
        Every note is screened before it is stored. A note the filter judges abusive is{' '}
        <strong>rejected at the moment of sending and never written to the database</strong>, so
        there is nothing in your inbox to read, and nothing retained about it.
      </p>

      <h3 id="reported">Notes you report</h3>
      <p>
        If you report a note, it is removed from your inbox and its words are copied into a
        separate record used to improve the filter. That record holds the text, the score the
        filter had given it, and the time it was reported — and nothing identifying you or the
        sender. It is not linked to your account.
      </p>
      <p>
        This is the one case where the text of a note outlives your inbox, which is why it is
        called out separately. Reported text may be used to retrain the classifier so the same
        kind of note is refused before delivery next time.
      </p>

      <h2 id="rate-limiting">Abuse prevention, and the one place IP addresses appear</h2>
      <p>
        To stop one person flooding an inbox or guessing passwords, Anonify keeps short-lived
        counters. Some are keyed by IP address, others by username, email address or account id.
        These
        counters hold only a key and a number — never the content of a note.
      </p>
      <p>
        Each counter carries an expiry and is deleted automatically by the database once its
        window passes, between five minutes and one hour depending on the endpoint.{' '}
        <strong>These records are never joined to the notes in anyone&apos;s inbox</strong>, and
        no stored relationship exists that would let a note be traced back to an IP address.
      </p>
      <p>
        Separately, the hosting provider keeps its own server request logs, as every website does.
        Those are outside Anonify&apos;s control and are not used to identify senders. Treat
        Anonify as anonymous between people, not as a tool for anything carrying legal
        consequences.
      </p>

      <h2>Cookies</h2>
      <p>
        Four first-party cookies, none of them for tracking. Three come from the sign-in library.
        Two of those are set on any visit, including by someone who only writes you a note: a CSRF
        token and a return-address cookie, both of which exist to make signing in safe. The third
        is a session cookie, added only after you sign in. The fourth is set only when you create
        an account: the one-time ticket above, which signs that browser in once your email is
        verified. It lasts at most an hour, and stops working after one use or once your email is
        verified in any other browser. All four are readable only by
        the server, never by scripts in the page, and there are no advertising, analytics or
        tracking cookies. Anonify sets nothing on the page you write a note on; the two that appear
        there come from the sign-in library loading on every page.
      </p>

      <h2>Who else processes your data</h2>
      <ul>
        <li>
          <strong>Vercel</strong> — hosting, and therefore server request logs.
        </li>
        <li>
          <strong>MongoDB Atlas</strong> — the database holding everything in the table above.
        </li>
        <li>
          <strong>Brevo</strong> — sends verification and password-reset email. Brevo receives the
          recipient address and the content of those emails. It is never sent the notes in your
          inbox.
        </li>
      </ul>
      <p>Nothing is sold, and nothing is shared for advertising.</p>

      <h2>Age requirement</h2>
      <p>
        Anonify is for people aged 18 and over, and creating an inbox requires confirming this. If
        you believe an account belongs to someone under 18, write to{' '}
        <a href="mailto:hello@anonify.in">hello@anonify.in</a> and it will be removed.
      </p>

      <h2>Your rights</h2>
      <p>
        You can delete your account yourself, at any time, from your dashboard. It removes the
        account, your email address, your password and every note in it from the database
        immediately, along with the short-lived rate-limiting counters keyed to your username,
        email address and account id. Counters keyed to an IP address are left to expire on their
        own, within the hour, because an address is shared with whoever else is behind it and
        clearing it would lift their flood limit too. Nothing is archived and it cannot be
        undone. You can also delete individual notes or your whole
        inbox, and pause your link so no new notes arrive.
      </p>
      <p>
        Two things are not removed, stated plainly. The text of a note you previously{' '}
        <a href="#reported">reported</a> stays in the filter&apos;s training data: it holds
        nothing identifying you or the sender and is not linked to your account, so there is no
        way to attribute it to you, and nothing personal in it to remove. And the verification or
        password-reset emails already sent to you remain in the mail provider&apos;s own delivery
        records, under its retention policy rather than Anonify&apos;s.
      </p>
      <p>
        To see what is held about you, or to correct it, write to{' '}
        <a href="mailto:hello@anonify.in">hello@anonify.in</a>.
      </p>
      <p>
        One limit worth stating plainly: because no sender identity is recorded, Anonify{' '}
        <strong>cannot</strong> tell you who sent a note, and cannot block a specific sender.
        Nobody can, including the operator. That is a consequence of the design, not a setting.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes in a way that affects what is stored, the date at the top will
        change. Material changes will be announced on the site.
      </p>
    </>
  );
}
