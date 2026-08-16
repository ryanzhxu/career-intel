import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service — Career Intelligence Platform',
};

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-semibold tracking-tight mt-10 mb-3">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-6 text-muted-foreground mb-3">{children}</p>;
}

function Li({ children }: { children: React.ReactNode }) {
  return <li className="text-sm leading-6 text-muted-foreground mb-1">{children}</li>;
}

export default function TermsOfServicePage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
        [PLACEHOLDER: Effective date — fill in before publishing]
      </p>
      <h1 className="text-3xl font-bold tracking-tight mb-2">Terms of Service</h1>
      <P>
        These terms govern your use of Career Intelligence Platform (&quot;the service&quot;).
        By creating an account, you agree to them.
      </P>

      <H2>What this service is</H2>
      <P>
        The service searches publicly available job listings, evaluates them against your
        confirmed profile and eligibility information, and shows you the results — including
        which sources were checked, what could not be verified, and where compensation is not
        disclosed. It does not fabricate matches, compensation figures, or eligibility outcomes
        it cannot support with evidence.
      </P>

      <H2>No guarantee of employment outcomes</H2>
      <P>
        The service is a search and assessment tool. It does not guarantee that you will be
        matched with, interviewed for, or hired into any position. Eligibility assessments
        reflect the information available to us at the time of the search and may be
        incomplete or become outdated — always verify requirements directly with the employer
        before relying on an assessment.
      </P>

      <H2>Not legal or immigration advice</H2>
      <P>
        Any information related to work authorization, licensing, or relocation requirements is
        provided for general informational purposes only and is not legal or immigration
        advice. Consult a qualified attorney or licensed immigration professional before making
        decisions based on this information.
      </P>

      <H2>Accounts</H2>
      <P>
        You must provide accurate information when creating an account and are responsible for
        activity under your account. You may sign in with Google or via an email sign-in link.
      </P>

      <H2>Subscription plans and billing</H2>
      <ul className="list-disc pl-5 mb-3">
        <Li>Paid plans are billed in advance for the term you select, processed by Stripe.</Li>
        <Li>Subscriptions renew automatically until canceled. You can cancel any time from
          Settings → Billing; cancellation takes effect at the end of the current billing
          period.</Li>
        <Li>[PLACEHOLDER: state your actual refund policy — e.g. no partial refunds for unused
          time, or refunds available within N days — this needs a real business decision, not a
          default we picked for you.]</Li>
      </ul>

      <H2>Acceptable use</H2>
      <P>You agree not to:</P>
      <ul className="list-disc pl-5 mb-3">
        <Li>Scrape, reverse-engineer, or programmatically extract data from the service outside
          of the features it provides.</Li>
        <Li>Resell or share your account access with people outside your own use.</Li>
        <Li>Use the service to submit false eligibility declarations or fabricated evidence.</Li>
        <Li>Attempt to disrupt or overload the service.</Li>
      </ul>

      <H2>Job listing accuracy</H2>
      <P>
        Job listings are retrieved from third-party public sources. We do not control, and are
        not responsible for, their accuracy, availability, or continued existence. A listing
        shown in the service may have changed or closed on the source site.
      </P>

      <H2>Intellectual property</H2>
      <P>
        The service, including its design, code, and assessment methodology, belongs to us.
        Your profile information and evidence remain yours; you grant us the right to process
        it solely to provide the service to you.
      </P>

      <H2>Termination</H2>
      <P>
        You may delete your account at any time from Settings → Privacy. We may suspend or
        terminate accounts that violate these terms.
      </P>

      <H2>Limitation of liability</H2>
      <P>
        [PLACEHOLDER: standard limitation-of-liability language — this section has real legal
        consequences and should be reviewed and finalized by a lawyer before this page is
        published, not used as-is.]
      </P>

      <H2>Governing law</H2>
      <P>[PLACEHOLDER: jurisdiction — depends on where your business is legally registered,
        which we don&apos;t have yet.]</P>

      <H2>Changes to these terms</H2>
      <P>If we make a material change to these terms, we will notify active accounts by email
        before the change takes effect.</P>

      <H2>Contact</H2>
      <P>Questions about these terms: [PLACEHOLDER: support/contact email].</P>

      <p className="text-xs text-muted-foreground mt-10">
        <Link href="/" className="underline">Back to home</Link>
      </p>
    </div>
  );
}
