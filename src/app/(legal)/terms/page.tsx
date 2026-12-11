import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'The rules for using Anonify, written plainly.',
  alternates: { canonical: '/terms' },
};

const UPDATED = '18 November 2026';

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Use</h1>
      <p className="!mt-3 text-sm text-stone-500">Last updated: {UPDATED}</p>

      <p>
        These terms cover using Anonify, whether you have an inbox or are writing a note to
        someone. They are written to be read rather than skipped. Using the service means you
        accept them.
      </p>

      <h2>1. You must be 18 or older</h2>
      <p>
        Anonify is for adults. You must confirm you are 18 or over to create an inbox, and you may
        not use the service, with or without an account, if you are under 18. An account found to
        belong to someone under 18 will be removed.
      </p>

      <h2>2. What the service is</h2>
      <p>
        You pick a username and get a public link. Anyone who opens it can write you a note
        without creating an account. You can read your notes, report them, delete them, and
        pause your link so no new notes arrive.
      </p>
      <p>
        Anonify is free. There is no paid tier, no advertising, and nothing is sold to pay for it.
      </p>

      <h2 id="anonymous">3. Senders are anonymous, and that is not reversible</h2>
      <p>
        No sender identity is stored with a note, so there is no way to find out who sent one.
        This applies to you, and it applies to the operator: there is no feature, no upgrade and
        no request that will reveal a sender. The only place a sender&apos;s IP address appears at
        all is a short-lived abuse counter holding a key and a number, never the note, and nothing
        stored links the two — see the{' '}
        <a href="/privacy#rate-limiting">Privacy Policy</a> for exactly what that record is.
      </p>
      <p>
        It follows that a specific sender cannot be blocked. If notes become unwelcome, pause your
        inbox — your link stays alive and tells people you are not accepting notes.
      </p>

      <h2>4. What you may not send</h2>
      <p>Do not use Anonify to send:</p>
      <ul>
        <li>Harassment, threats, bullying, or abuse directed at anyone</li>
        <li>Content that sexualises anyone, and in particular anyone under 18</li>
        <li>Hate speech targeting people for who they are</li>
        <li>Someone else&apos;s private information, including addresses and phone numbers</li>
        <li>Spam, advertising, scams, or links intended to deceive</li>
        <li>Anything unlawful under Indian law</li>
      </ul>
      <p>
        Notes are screened automatically before delivery and abusive ones are refused. That filter
        is useful, not perfect — see <a href="#filter">section 6</a>. Sending prohibited content
        is a breach of these terms whether or not the filter catches it.
      </p>

      <h2>5. Your inbox, your responsibility</h2>
      <p>
        Keep your password to yourself. You are responsible for what happens through your account.
        Do not impersonate someone else or pick a username designed to be mistaken for another
        person or organisation.
      </p>
      <p>
        Do not attempt to flood the service, circumvent rate limits, scrape it, or probe it for
        vulnerabilities without asking first. If you find a security problem, please report it to{' '}
        <a href="mailto:hello@anonify.in">hello@anonify.in</a> rather than demonstrating it.
      </p>

      <h2 id="filter">6. What the filter does and does not do</h2>
      <p>
        Every note is scored by a classifier trained on public datasets of toxic comments, plus a
        list of commonly transliterated Hindi and Marathi abuse. Notes judged abusive are rejected
        at the moment of sending and never stored.
      </p>
      <p>
        Being straightforward about its limits: it catches roughly half of clearly toxic messages
        at the current setting, and it is weaker on sarcasm, politely phrased threats, and
        deliberate misspellings such as <code>st*pid</code>. Around three in a thousand ordinary
        notes are wrongly blocked, which is a deliberate trade — wrongly blocking a kind message
        is treated as worse than letting a rude one through.
      </p>
      <p>
        <strong>Anonify does not promise that you will never receive something upsetting.</strong>{' '}
        Report it, delete it, and pause your inbox if you want it to stop.
      </p>

      <h2>7. Reporting a note</h2>
      <p>
        Reporting a note removes it from your inbox and keeps its text, with nothing identifying
        you or the sender, so the filter can be improved. Reported text may be used to retrain
        the classifier.
      </p>
      <p>
        There is no moderation team and no appeals process. A report is a signal that improves
        the filter, not a case being opened, and it cannot result in a sender being blocked or
        identified — see <a href="#anonymous">section 3</a>.
      </p>

      <h2>8. Ending it</h2>
      <p>
        Delete your notes, pause your link, or delete the whole account at any time from
        your dashboard. Deleting the account removes it and every note in it immediately,
        and cannot be undone. Your username becomes available again afterwards, so someone
        else may claim it.
      </p>
      <p>
        Accounts that breach these terms may be suspended or removed, usually without warning
        where the breach involves harm to someone else.
      </p>

      <h2>9. No warranty</h2>
      <p>
        Anonify is provided as it is, with no guarantee that it will be available, that notes will
        be delivered, or that nothing will be lost. It is run by one person on free hosting tiers.
        Keep anything that matters to you somewhere else as well.
      </p>
      <p>
        To the extent the law allows, the operator is not liable for loss arising from your use of
        the service, including anything a note contains. Nothing here limits rights that cannot be
        limited by law.
      </p>

      <h2>10. Changes</h2>
      <p>
        These terms may change. The date at the top will change with them, and material changes
        will be announced on the site. Continuing to use Anonify after a change means accepting
        the revised terms.
      </p>

      <h2>11. Governing law</h2>
      <p>
        These terms are governed by the laws of India, and the courts of Pune, Maharashtra have
        jurisdiction over any dispute.
      </p>

      <h2>12. Contact</h2>
      <p>
        <a href="mailto:hello@anonify.in">hello@anonify.in</a>
      </p>
    </>
  );
}
