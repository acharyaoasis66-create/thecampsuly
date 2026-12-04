import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BookOpen, Compass, Users } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export default function LandingPage() {
  const configured = isSupabaseConfigured();

  return (
    <main className="landing">
      <header className="masthead">
        <Link className="wordmark" href="/">theBOOK<span>.</span></Link>
        <p className="masthead-note">A place for what you&apos;re becoming.</p>
        <nav className="masthead-actions" aria-label="Account">
          <Link className="text-link" href="/login">Log in</Link>
          <Link className="button button-dark" href="/signup">Join the community <ArrowUpRight size={16} /></Link>
        </nav>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" /> Made for student life</p>
          <h1>Your people.<br />Your ideas.<br /><em>Your next chapter.</em></h1>
          <p className="hero-description">
            A social home for everything happening between lectures: the people you meet,
            the things you make, and the opportunities you find along the way.
          </p>
          <div className="hero-actions">
            <Link className="button button-signal" href="/signup">Find your people <ArrowUpRight size={17} /></Link>
            <Link className="underlined-link" href="/login">Already a member? Log in</Link>
          </div>
          <div className="hero-footnote"><span className="tiny-rule" /> Built for students, wherever they study.</div>
        </div>
        <div className="hero-art" aria-label="Illustration of connected student interests">
          <div className="art-index">VOL. 01&nbsp; / &nbsp;STUDENT LIFE</div>
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit-core"><BookOpen size={29} strokeWidth={1.5} /></div>
          <div className="orbit-note note-one"><Users size={15} /> find your people</div>
          <div className="orbit-note note-two"><Compass size={15} /> find your next thing</div>
          <div className="art-caption"><span>01</span> A campus without borders</div>
          <div className="art-arrow"><ArrowDownRight size={28} strokeWidth={1.3} /></div>
        </div>
      </section>

      <section className="manifesto">
        <div className="section-index">A DIFFERENT KIND OF NETWORK <span>01—03</span></div>
        <div className="manifesto-grid">
          <h2>More life.<br /><em>Less noise.</em></h2>
          <p>Meet students beyond your campus. Find a study partner, share a project, join a conversation, or spot the opportunity that changes your plans. Your world, with more doors into it.</p>
        </div>
        <div className="principle-list">
          <article><span className="principle-no">01</span><h3>Belong somewhere</h3><p>Communities start with the things you love, not just where you study.</p></article>
          <article><span className="principle-no">02</span><h3>Make something</h3><p>Find collaborators, share what you&apos;re learning, and build in public.</p></article>
          <article><span className="principle-no">03</span><h3>Go somewhere</h3><p>Discover events and opportunities from people who get student life.</p></article>
        </div>
      </section>

      <footer className="landing-footer">
        <Link className="wordmark" href="/">theBOOK<span>.</span></Link>
        <p>A new chapter in student life.</p>
        <Link className="footer-link" href="/signup">Make it yours <ArrowUpRight size={14} /></Link>
      </footer>
      {!configured && (
        <aside className="setup-ribbon" role="status">
          <span>Local setup</span> Add the Supabase URL and publishable key to enable accounts. See <code>.env.example</code>.
        </aside>
      )}
    </main>
  );
}
