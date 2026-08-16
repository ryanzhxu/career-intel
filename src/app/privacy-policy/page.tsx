import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy — Career Intelligence Platform',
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

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
        [PLACEHOLDER: Effective date — fill in before publishing]
      </p>
      <h1 className="text-3xl font-bold tracking-tight mb-2">Privacy Policy</h1>
      <P>
        This policy describes what information Career Intelligence Platform (&quot;we,&quot;
        &quot;us&quot;) collects when you use the service, how we use it, and the controls you
        have over it. It is written to reflect what this product actually does, not generic
        boilerplate — where a section says we do or do not do something, that is a true
        statement about the running application.
      </P>

      <H2>Information we collect</H2>
      <P>When you create an account and use the service, we collect:</P>
      <ul className="list-disc pl-5 mb-3">
        <Li>
          <strong>Account information</strong> — your email address, and if you sign in with
          Google, the basic profile information Google shares (name, email).
        </Li>
        <Li>
          <strong>Profile information you provide</strong> — headline, years of experience,
          current location, and currency preference.
        </Li>
        <Li>
          <strong>Evidence you explicitly confirm</strong> — work history, credentials, and
          eligibility declarations you enter and mark as verified. We do not treat unconfirmed
          information as fact anywhere in the product.
        </Li>
        <Li>
          <strong>Search activity</strong> — the saved searches you create, the criteria you
          search with, and the results and eligibility assessments generated for you.
        </Li>
        <Li>
          <strong>Payment information</strong> — if you subscribe to a paid plan, our payment
          processor (Stripe) handles your card details directly. We never see or store your
          full card number.
        </Li>
        <Li>
          <strong>Usage data</strong> — basic technical logs (timestamps, request metadata)
          needed to operate and secure the service.
        </Li>
      </ul>

      <H2>Where job listing data comes from</H2>
      <P>
        Job listings shown in the app are retrieved from publicly available job board sources
        (for example Greenhouse, Lever, USAJOBS, and other public listing pages) — never from
        private or scraped applicant data. Every search run discloses exactly which sources
        were checked and which were not, rather than implying the entire internet was searched.
      </P>

      <H2>How we use your information</H2>
      <P>
        We use your profile and confirmed evidence to run eligibility checks and generate
        per-dimension fit assessments against job listings you search for. We use your account
        information to operate your account, process payments, and communicate with you about
        your searches and your subscription.
      </P>

      <H2>What we never do with your information</H2>
      <ul className="list-disc pl-5 mb-3">
        <Li>We never assert a claim about you in a generated document unless it traces back to
          evidence you explicitly confirmed.</Li>
        <Li>We never invent a compensation figure — when a job&apos;s pay is not disclosed, we
          show it as not disclosed, never as an estimate presented as fact.</Li>
        <Li>We never claim to have searched a source we did not actually query.</Li>
        <Li>We do not sell your personal information to third parties.</Li>
      </ul>

      <H2>Who we share information with</H2>
      <P>We share limited information with the following categories of service providers, only
        as needed to operate the service:</P>
      <ul className="list-disc pl-5 mb-3">
        <Li><strong>Stripe</strong> — payment processing for paid subscriptions.</Li>
        <Li><strong>Google</strong> — if you choose Google sign-in.</Li>
        <Li><strong>Our email delivery provider</strong> — for sign-in links and account
          notifications.</Li>
        <Li><strong>Hosting and database providers</strong> — to run and store the application.</Li>
      </ul>
      <P>We do not share your data with data brokers or advertisers.</P>

      <H2>Your controls</H2>
      <P>
        From Settings → Privacy, you can grant or revoke consent separately for each purpose we
        use your data for (storing your profile and evidence, running searches, tracking
        opportunities, generating documents, and email updates), request a full export of your
        data, and request deletion of your account. Deletion never removes billing records we
        are legally required to retain.
      </P>

      <H2>How long we keep your data</H2>
      <P>
        Search and assessment history is retained according to your plan (30, 365, or 730 days
        depending on plan, shown in your plan details) after which older history is
        automatically cleared. Your profile and evidence are kept until you delete them or your
        account.
      </P>

      <H2>Children&apos;s privacy</H2>
      <P>This service is not directed to children and is not intended for use by anyone under
        16.</P>

      <H2>Changes to this policy</H2>
      <P>If we make a material change to this policy, we will notify active accounts by email
        before the change takes effect.</P>

      <H2>Contact</H2>
      <P>Questions about this policy: [PLACEHOLDER: support/contact email].</P>

      <p className="text-xs text-muted-foreground mt-10">
        <Link href="/" className="underline">Back to home</Link>
      </p>
    </div>
  );
}
