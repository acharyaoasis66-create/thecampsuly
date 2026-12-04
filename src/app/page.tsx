import Link from "next/link";
import { ArrowRight, ArrowUpRight, HeartHandshake, Sparkles, UsersRound } from "lucide-react";
import { CampusScene } from "@/app/components/campus-scene";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export default function LandingPage() {
  const configured = isSupabaseConfigured();

  return (
    <main className="landing campusly-landing">
      <header className="masthead">
        <Link className="wordmark" href="/">campusly<span>.</span></Link>
        <p className="masthead-note">A little more connected to campus.</p>
        <nav className="masthead-actions" aria-label="Account">
          <Link className="text-link" href="/login">Log in</Link>
          <Link className="button button-dark" href="/signup">Join Campusly <ArrowUpRight size={16} /></Link>
        </nav>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" /> MADE FOR THE IN-BETWEEN</p>
          <h1>Your campus.<br />Your people.<br /><em>Your kind of place.</em></h1>
          <p className="hero-description">
            Find your circle, share what you&apos;re making, and see what&apos;s happening around you.
            Campusly is the student community that goes where you go.
          </p>
          <div className="hero-actions">
            <Link className="button button-signal" href="/signup">Make yourself at home <ArrowRight size={17} /></Link>
            <Link className="underlined-link" href="/login">Already a member? Log in</Link>
          </div>
          <div className="hero-footnote"><HeartHandshake size={17} /><span>Good people. Shared interests. Real campus life.</span></div>
        </div>
        <CampusScene className="hero-art" />
      </section>

      <section className="manifesto campusly-manifesto">
        <div className="section-index"><span>YOUR LIFE, ALL IN ONE PLACE</span><span>01—03</span></div>
        <div className="manifesto-grid">
          <h2>Room to be<br /><em>all of you.</em></h2>
          <p>Campus is more than class. It&apos;s the people you click with, the projects you care about, and the moments that turn a place into yours.</p>
        </div>
        <div className="principle-list">
          <article><span className="principle-no"><UsersRound size={18} /></span><h3>Find your circle</h3><p>Meet people who share your interests, wherever they study.</p></article>
          <article><span className="principle-no"><Sparkles size={18} /></span><h3>Put it out there</h3><p>Share your ideas, your work, your questions, and your everyday wins.</p></article>
          <article><span className="principle-no"><HeartHandshake size={18} /></span><h3>Show up together</h3><p>Make room for study partners, communities, and new opportunities.</p></article>
        </div>
      </section>

      <footer className="landing-footer">
        <Link className="wordmark" href="/">campusly<span>.</span></Link>
        <p>Made for students, made together.</p>
        <Link className="footer-link" href="/signup">Come on in <ArrowUpRight size={14} /></Link>
      </footer>
      {!configured && (
        <aside className="setup-ribbon" role="status">
          <span>Local setup</span> Add the Supabase URL and publishable key to enable accounts. See <code>.env.example</code>.
        </aside>
      )}
    </main>
  );
}
