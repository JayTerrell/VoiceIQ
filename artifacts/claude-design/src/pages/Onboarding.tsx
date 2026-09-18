import { useEffect, useRef, useState } from 'react';
import { useCreateLinkSource } from '@workspace/api-client-react';
import './presentation.css';

export interface OnboardingData {
  profile: {
    displayName: string;
    timezone: string;
  };
  source: {
    title: string;
    rawText?: string;
    url?: string;
  };
  /** Returned by the dedicated link ingestion endpoint. */
  sourceResult?: { source: unknown; job: unknown };
  intake: {
    answer: string;
  };
}

export interface OnboardingProps {
  onComplete?: (data: OnboardingData) => void;
  isSubmitting?: boolean;
  serverOnboardingState?: 'signed_up' | 'sources_added' | 'intake_complete' | 'ready';
}

const ONBOARDING_DRAFT_KEY = 'voice-iq:onboarding-draft:v2';
type Draft = {
  step: 1 | 2 | 3;
  profile: { displayName: string; timezone: string };
  source: { title: string; rawText: string; url: string };
  sourceMode: 'paste' | 'link';
  intake: { answer: string };
};
const readDraft = (): Draft | null => {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(ONBOARDING_DRAFT_KEY) || 'null');
    if (!value || typeof value !== 'object') return null;
    const d = value as Partial<Draft>;
    if (![1, 2, 3].includes(d.step as number) || !d.profile || !d.source || !d.intake ||
      (d.sourceMode !== 'paste' && d.sourceMode !== 'link')) return null;
    if (typeof d.profile.displayName !== 'string' || typeof d.profile.timezone !== 'string' ||
      typeof d.source.title !== 'string' || typeof d.source.rawText !== 'string' || typeof d.source.url !== 'string' ||
      typeof d.intake.answer !== 'string') return null;
    return d as Draft;
  } catch { return null; }
};

export default function Onboarding({ onComplete, isSubmitting, serverOnboardingState = 'signed_up' }: OnboardingProps) {
  const draft = readDraft();
  const serverStep = serverOnboardingState === 'signed_up' ? 1 : serverOnboardingState === 'ready' ? 3 : 3;
  const [step, setStep] = useState<1 | 2 | 3>(() => Math.max(draft?.step || 1, serverStep) as 1 | 2 | 3);
  const [profile, setProfile] = useState(() => draft?.profile || { displayName: '', timezone: 'UTC' });
  const [source, setSource] = useState(() => draft?.source || { title: '', rawText: '', url: '' });
  const [sourceMode, setSourceMode] = useState<'paste' | 'link'>(() => draft?.sourceMode || 'paste');
  const [intake, setIntake] = useState(() => draft?.intake || { answer: '' });
  const [linkError, setLinkError] = useState<string | null>(null);
  const [focusPaste, setFocusPaste] = useState(false);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const createLink = useCreateLinkSource();
  useEffect(() => {
    sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ step, profile, source, sourceMode, intake }));
  }, [step, profile, source, sourceMode, intake]);

  useEffect(() => {
    if (!focusPaste || sourceMode !== 'paste') return;
    const frame = requestAnimationFrame(() => {
      pasteRef.current?.focus();
      setFocusPaste(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPaste, sourceMode]);

  const handleNext = () => {
    if (step < 3) setStep((s) => (s + 1) as 1 | 2 | 3);
  };

  const handleBack = () => {
    if (step > 1) setStep((s) => (s - 1) as 1 | 2 | 3);
  };

  const handleComplete = () => {
    if (!onComplete) return;
    if (sourceMode === 'link') {
      setLinkError(null);
      createLink.mutate({ data: { url: source.url.trim(), title: source.title.trim() } }, {
        onSuccess: (result) => {
          onComplete({ profile, source: { title: source.title, url: source.url }, intake, sourceResult: result });
        },
        onError: (error) => {
          setLinkError(error instanceof Error ? error.message : 'We could not read that link. Paste the text instead.');
          setSourceMode('paste');
          setFocusPaste(true);
        },
      });
      return;
    }
    onComplete({ profile, source, intake });
  };

  const isStep1Valid = profile.displayName.trim().length > 0;
  const isStep2Valid = source.title.trim().length > 0 && (sourceMode === 'paste' ? source.rawText.trim().length > 0 : /^https?:\/\/\S+$/i.test(source.url.trim()));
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
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <button type="button" className={`btn ${sourceMode === 'paste' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setSourceMode('paste'); setFocusPaste(true); }}>Paste text</button>
              <button type="button" className={`btn ${sourceMode === 'link' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSourceMode('link')}>Add a URL</button>
            </div>
            <label className="form-label">Title</label>
            <input 
              type="text" 
              className="input-text" 
              placeholder="e.g. Thoughts on remote work culture"
              value={source.title}
              onChange={(e) => setSource({ ...source, title: e.target.value })}
            />
          </div>

          {sourceMode === 'link' ? (
            <div className="form-group">
              <label className="form-label">Source URL</label>
              <input type="url" className="input-text" placeholder="https://example.com/article" value={source.url} onChange={(e) => setSource({ ...source, url: e.target.value, rawText: '' })} />
              <p className="presentation-subtitle" style={{ fontSize: '13px', marginTop: '8px' }}>We’ll read the page; you can use paste text instead if access fails.</p>
            </div>
          ) : <div className="form-group">
            <label className="form-label">Source Text</label>
            <textarea 
              className="textarea-presentation" 
              ref={pasteRef}
              placeholder="Paste your raw text, ideas, or references here..."
              value={source.rawText}
              onChange={(e) => setSource({ ...source, rawText: e.target.value })}
            />
          </div>}
          {linkError && <p className="presentation-error" role="alert">{linkError} Your title and URL are still saved above.</p>}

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
              disabled={!isStep3Valid || isSubmitting || createLink.isPending}
              onClick={handleComplete}
            >
              {isSubmitting || createLink.isPending ? 'Saving source...' : 'Complete setup'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
