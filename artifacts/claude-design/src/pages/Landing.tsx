import './presentation.css';

export interface LandingProps {
  onSignIn?: () => void;
  onSignUp?: () => void;
}

export default function Landing({ onSignIn, onSignUp }: LandingProps) {
  return (
    <div className="landing-wrapper">
      <header className="landing-header">
        <div className="landing-logo">Voice IQ</div>
        <div className="landing-nav">
          <button className="btn btn-ghost" onClick={onSignIn}>Sign in</button>
          <button className="btn btn-primary" onClick={onSignUp}>Get started</button>
        </div>
      </header>

      <main className="landing-main animate-v5in">
        <div className="landing-hero">
          <h1 className="hero-title">
            Your lived experience,<br/>
            <span style={{ color: 'var(--color-accent-700)', fontStyle: 'italic' }}>ready to publish.</span>
          </h1>
          <p className="hero-subtitle">
            Voice IQ is a personal writing workspace that transforms your scattered thoughts, notes, and sources into evidence-backed content that sounds like you.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary hero-btn" onClick={onSignUp}>Start your workspace</button>
            <button className="btn btn-secondary hero-btn" onClick={onSignIn}>Sign in</button>
          </div>
        </div>

        <div className="landing-features">
          <div className="feature-card">
            <div className="feature-icon">1</div>
            <h3>Capture</h3>
            <p>Gather your thoughts and sources in one quiet place, without worrying about format.</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">2</div>
            <h3>Synthesize</h3>
            <p>Discover angles and evidence automatically matched to your unique writing rhythm.</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">3</div>
            <h3>Publish</h3>
            <p>Write with absolute confidence, backed entirely by your own curated knowledge.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
