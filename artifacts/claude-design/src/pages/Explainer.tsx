import './presentation.css';

export interface ExplainerProps {
  onContinue?: () => void;
}

export default function Explainer({ onContinue }: ExplainerProps) {
  return (
    <div className="presentation-container animate-v5in">
      <span className="step-indicator">How it works</span>
      <h1 className="presentation-title">The capture-to-publish loop.</h1>
      <p className="presentation-subtitle">Voice IQ turns your scattered observations into publishable authority. Here is how we get there.</p>

      <div className="explainer-loop">
        <div className="loop-step">
          <div className="loop-number">1</div>
          <div className="loop-content">
            <h3>Capture</h3>
            <p>Dump your raw thoughts, URLs, and half-baked ideas into the system. Don't worry about formatting or coherence — just get it out of your head.</p>
          </div>
        </div>
        
        <div className="loop-step">
          <div className="loop-number">2</div>
          <div className="loop-content">
            <h3>Draft</h3>
            <p>We analyze your captures and propose strong, evidence-backed angles. When you're ready, select an angle and we'll assemble a rough draft grounded in your own words.</p>
          </div>
        </div>
        
        <div className="loop-step">
          <div className="loop-number">3</div>
          <div className="loop-content">
            <h3>Publish</h3>
            <p>Refine the drafted narrative in our focused editor. Since the ideas and evidence are already yours, you spend your energy on voice and rhythm.</p>
          </div>
        </div>
      </div>

      <div className="form-actions" style={{ borderTop: 'none', marginTop: '24px', paddingTop: '0' }}>
        <button className="btn btn-primary" style={{ width: '100%', fontSize: '18px', padding: '16px' }} onClick={onContinue}>
          Got it
        </button>
      </div>
    </div>
  );
}
