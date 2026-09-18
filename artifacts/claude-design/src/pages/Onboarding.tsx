import { useState } from 'react';
import './presentation.css';

export interface OnboardingData {
  profile: {
    displayName: string;
    timezone: string;
  };
  source: {
    title: string;
    rawText: string;
  };
  intake: {
    answer: string;
  };
}

export interface OnboardingProps {
  onComplete?: (data: OnboardingData) => void;
  isSubmitting?: boolean;
}

export default function Onboarding({ onComplete, isSubmitting }: OnboardingProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [profile, setProfile] = useState({ displayName: '', timezone: 'UTC' });
  const [source, setSource] = useState({ title: '', rawText: '' });
  const [intake, setIntake] = useState({ answer: '' });

  const handleNext = () => {
    if (step < 3) setStep((s) => (s + 1) as 1 | 2 | 3);
  };

  const handleBack = () => {
    if (step > 1) setStep((s) => (s - 1) as 1 | 2 | 3);
  };

  const handleComplete = () => {
    if (onComplete) {
      onComplete({ profile, source, intake });
    }
  };

  const isStep1Valid = profile.displayName.trim().length > 0;
  const isStep2Valid = source.title.trim().length > 0 && source.rawText.trim().length > 0;
  const isStep3Valid = intake.answer.trim().length > 0;

  return (
    <div className="presentation-container animate-v5in">
      <div className="step-progress">
        <div className={`step-dot ${step >= 1 ? 'active' : ''}`} />
        <div className={`step-dot ${step >= 2 ? 'active' : ''}`} />
        <div className={`step-dot ${step >= 3 ? 'active' : ''}`} />
      </div>

      {step === 1 && (
        <div className="animate-v5in">
          <span className="step-indicator">Step 1 of 3</span>
          <h1 className="presentation-title">Welcome to Voice IQ.</h1>
          <p className="presentation-subtitle">Let's set up your personal writing studio.</p>

          <div className="form-group">
            <label className="form-label">Display Name</label>
            <input 
              type="text" 
              className="input-text" 
              placeholder="How should we address you?"
              value={profile.displayName}
              onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Timezone</label>
            <select 
              className="select-input"
              value={profile.timezone}
              onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}
            >
              <option value="UTC">UTC (Universal Coordinated Time)</option>
              <option value="America/New_York">Eastern Time (ET)</option>
              <option value="America/Chicago">Central Time (CT)</option>
              <option value="America/Denver">Mountain Time (MT)</option>
              <option value="America/Los_Angeles">Pacific Time (PT)</option>
              <option value="Europe/London">London (GMT/BST)</option>
              <option value="Europe/Paris">Central European Time (CET)</option>
              <option value="Asia/Tokyo">Japan Standard Time (JST)</option>
            </select>
          </div>

          <div className="form-actions">
            <button 
              className="btn btn-primary" 
              disabled={!isStep1Valid}
              onClick={handleNext}
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="animate-v5in">
          <span className="step-indicator">Step 2 of 3</span>
          <h1 className="presentation-title">Add your first source.</h1>
          <p className="presentation-subtitle">Voice IQ builds angles from your knowledge. Paste a recent note, journal entry, or article you've written.</p>

          <div className="form-group">
            <label className="form-label">Title</label>
            <input 
              type="text" 
              className="input-text" 
              placeholder="e.g. Thoughts on remote work culture"
              value={source.title}
              onChange={(e) => setSource({ ...source, title: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Source Text</label>
            <textarea 
              className="textarea-presentation" 
              placeholder="Paste your raw text, ideas, or references here..."
              value={source.rawText}
              onChange={(e) => setSource({ ...source, rawText: e.target.value })}
            />
          </div>

          <div className="form-actions">
            <button className="btn btn-ghost" onClick={handleBack}>Back</button>
            <button 
              className="btn btn-primary" 
              disabled={!isStep2Valid}
              onClick={handleNext}
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="animate-v5in">
          <span className="step-indicator">Step 3 of 3</span>
          <h1 className="presentation-title">Define your focus.</h1>
          <p className="presentation-subtitle">Help us understand the central themes you want to explore in your writing.</p>

          <div className="form-group">
            <label className="form-label">What is the main topic you want to establish your voice in?</label>
            <textarea 
              className="textarea-presentation" 
              placeholder="e.g. I want to write about the intersection of design engineering and product strategy, focusing on how technical constraints breed creative solutions."
              value={intake.answer}
              onChange={(e) => setIntake({ ...intake, answer: e.target.value })}
            />
          </div>

          <div className="form-actions">
            <button className="btn btn-ghost" onClick={handleBack} disabled={isSubmitting}>Back</button>
            <button 
              className="btn btn-primary" 
              disabled={!isStep3Valid || isSubmitting}
              onClick={handleComplete}
            >
              {isSubmitting ? 'Finishing...' : 'Complete setup'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
