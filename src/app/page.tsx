import Link from "next/link";
import "@/components/marketing/landing.css";

export default function LandingPage() {
  return (
    <div className="landing-page">
      {/* Navigation */}
      <nav className="fixed top-8 left-1/2 -translate-x-1/2 z-50">
        <div className="landing-nav-pill">
          <Link href="/" className="landing-logo">
            Career Intelligence
          </Link>
          <div className="landing-nav-divider" />
          <Link href="/signin" className="landing-nav-link">
            Sign In
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="landing-hero">
        <div className="landing-hero-content">
          <h1 className="landing-hero-headline">
            Job matches you can actually take.
          </h1>
          <p className="landing-hero-subheading">
            A job search platform that puts eligibility first, covers the sources honestly, and never guesses at pay.
          </p>
          <Link href="/signin" className="landing-cta-button">
            Get Started
          </Link>
        </div>
      </section>

      {/* Differentiators Section */}
      <section className="landing-features">
        <div className="landing-features-container">
          {/* Feature 1: Eligibility-First */}
          <article className="landing-feature">
            <div className="landing-feature-header">
              <h2 className="landing-feature-title">
                Eligibility First
              </h2>
            </div>
            <p className="landing-feature-description">
              Hard eligibility gates run before any job is shown as a match. Work authorization, licensing requirements, and other legal gates are checked first. You're never shown a job you legally can't take, dressed up as a great fit.
            </p>
          </article>

          {/* Feature 2: Honest Coverage */}
          <article className="landing-feature">
            <div className="landing-feature-header">
              <h2 className="landing-feature-title">
                Honest Coverage
              </h2>
            </div>
            <p className="landing-feature-description">
              Every search states exactly which job sources it searched and what it skipped. It never claims to search "everywhere." You know which boards, companies, and networks are included in your results.
            </p>
          </article>

          {/* Feature 3: Compensation Transparency */}
          <article className="landing-feature">
            <div className="landing-feature-header">
              <h2 className="landing-feature-title">
                Compensation Transparency
              </h2>
            </div>
            <p className="landing-feature-description">
              When a job listing doesn't disclose pay, we say "Not disclosed." We never silently invent an estimated figure and present it as real. You see what's disclosed, nothing more.
            </p>
          </article>
        </div>
      </section>

      {/* CTA Section */}
      <section className="landing-cta-section">
        <div className="landing-cta-content">
          <h2 className="landing-cta-headline">
            Ready to search smarter?
          </h2>
          <Link href="/signin" className="landing-cta-button landing-cta-button-large">
            Sign Up Now
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <p className="landing-footer-text">
          Career Intelligence Platform
        </p>
        <p className="landing-footer-links">
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
        </p>
      </footer>
    </div>
  );
}
