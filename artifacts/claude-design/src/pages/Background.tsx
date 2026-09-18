import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Loader2, AlertCircle } from "lucide-react";
import { 
  useGetBackground, 
  getGetBackgroundQueryKey, 
  useCreateSource, 
  useRetrySource, 
} from "@workspace/api-client-react";

// Local re-definitions to avoid isolatedModules export conflicts
const SOURCE_KINDS = {
  resume: 'resume',
  project_writeup: 'project_writeup',
  intake_conversation: 'intake_conversation',
  writing_sample: 'writing_sample',
  voice_note: 'voice_note',
  external_link: 'external_link',
  repository: 'repository',
} as const;

type SourceKindStr = typeof SOURCE_KINDS[keyof typeof SOURCE_KINDS];

const SOURCE_STATUS = {
  uploaded: 'uploaded',
  extracting: 'extracting',
  read: 'read',
  failed: 'failed',
} as const;
import { useUpload } from "@workspace/object-storage-web";

export default function Background() {
  const queryClient = useQueryClient();
  const { data: background, isLoading, error: fetchError } = useGetBackground();
  const { mutateAsync: createSource, isPending: isCreating } = useCreateSource();
  const { mutateAsync: retrySource, isPending: isRetrying } = useRetrySource();
  const { uploadFile, isUploading, progress } = useUpload();

  const [showForm, setShowForm] = useState(false);
  const [addMode, setAddMode] = useState<"paste" | "upload">("paste");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<SourceKindStr>("writing_sample");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [expandedSource, setExpandedSource] = useState<string | null>(null);

  useEffect(() => {
    if (!background) return;
    const hasProcessing = background.sources?.some(
      (s) => s.status === SOURCE_STATUS.uploaded || s.status === SOURCE_STATUS.extracting
    );
    
    if (hasProcessing) {
      const timer = setInterval(() => {
        queryClient.invalidateQueries({ queryKey: getGetBackgroundQueryKey() });
      }, 3000);
      return () => clearInterval(timer);
    }
  }, [background, queryClient]);

  const handleAddSource = async () => {
    if (!title.trim()) {
      setSubmitError("Please provide a title.");
      return;
    }
    setSubmitError(null);

    try {
      if (addMode === "paste") {
        if (!rawText.trim()) {
          setSubmitError("Please provide source content.");
          return;
        }
        await createSource({ data: { title, kind, rawText } });
      } else {
        if (!file) {
          setSubmitError("Please select a file to upload.");
          return;
        }
        const inferredType = file.type || (file.name.toLowerCase().endsWith(".md") ? "text/markdown" : "text/plain");
        const uploadableFile = file.type ? file : new File([file], file.name, { type: inferredType });
        const res = await uploadFile(uploadableFile);
        if (!res) {
          setSubmitError("Upload failed.");
          return;
        }
        await createSource({ data: { 
          title, 
          kind, 
          storageKey: res.objectPath, 
          mimeType: uploadableFile.type,
          byteSize: file.size 
        } });
      }
      
      setTitle("");
      setRawText("");
      setFile(null);
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: getGetBackgroundQueryKey() });
    } catch (err: any) {
      setSubmitError(err.message || "Failed to save source.");
    }
  };

  const handleRetry = async (sourceId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await retrySource({ sourceId });
      queryClient.invalidateQueries({ queryKey: getGetBackgroundQueryKey() });
    } catch (err: any) {
      alert(err.message || "Failed to retry.");
    }
  };

  const formatKind = (k: string) => k.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  const getStatusColor = (status: string) => {
    switch (status) {
      case SOURCE_STATUS.failed: return 'var(--color-accent-2-700)';
      case SOURCE_STATUS.uploaded:
      case SOURCE_STATUS.extracting: return 'var(--color-accent-600)';
      case SOURCE_STATUS.read: return 'var(--color-neutral-700)';
      default: return 'var(--color-neutral-600)';
    }
  };

  if (isLoading) {
    return (
      <main className="animate-v5in" style={{ maxWidth: '920px', padding: '60px 56px 130px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--color-neutral-600)' }}>
          <Loader2 className="animate-spin" size={20} />
          <span>Loading background...</span>
        </div>
      </main>
    );
  }

  if (fetchError || !background) {
    return (
      <main className="animate-v5in" style={{ maxWidth: '920px', padding: '60px 56px 130px' }}>
        <div style={{ padding: '24px', background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)', borderRadius: 'var(--radius-lg)', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ margin: '0 0 4px', fontWeight: '600' }}>Failed to load background</h3>
            <p style={{ margin: 0, fontSize: '15px' }}>There was an error loading your sources and evidence. Please refresh the page.</p>
          </div>
        </div>
      </main>
    );
  }

  const stats = [
    { value: String(background.totals.sourcesRead), label: "Sources read" },
    { value: String(background.totals.evidenceItems), label: "Evidence items" },
    { value: String(background.totals.themesSupported), label: "Themes supported" }
  ];

  return (
    <main className="animate-v5in" style={{ maxWidth: '920px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Your background</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>What we can back up.</h1>
      <p style={{ margin: '0 0 48px', fontSize: '19px', color: 'var(--color-neutral-700)', maxWidth: '46ch' }}>Every angle we suggest has to point back to something here.</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '48px', borderTop: '3px solid var(--color-text)', borderBottom: '1px solid var(--color-text)', padding: '26px 0', marginBottom: '52px' }}>
        {stats.map((s, i) => (
          <div key={i} style={{ flex: '0 1 auto' }}>
            <p style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '42px', lineHeight: '1', letterSpacing: '-0.04em' }}>{s.value}</p>
            <p style={{ margin: '4px 0 0', fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{s.label}</p>
          </div>
        ))}
      </div>

      <h3 style={{ margin: '0 0 20px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>Themes we can support</h3>
      {background.themes && background.themes.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px', marginBottom: '56px' }}>
          {background.themes.map((t) => {
            const strengthPercent = t.strength > 1 ? t.strength : t.strength * 100;
            return (
              <div key={t.id} style={{ background: 'var(--color-surface)', padding: '20px', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <h4 style={{ margin: '0', fontSize: '17px', fontWeight: '600' }}>{t.label}</h4>
                  <span style={{ fontSize: '12px', color: 'var(--color-neutral-600)', background: 'var(--color-neutral-200)', padding: '2px 8px', borderRadius: '12px' }}>
                    {t.evidenceCount} items
                  </span>
                </div>
                <p style={{ margin: '0 0 16px', fontSize: '14px', color: 'var(--color-neutral-700)', flex: 1, lineHeight: '1.4' }}>{t.description}</p>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-neutral-600)' }}>Strength</span>
                  <div style={{ height: '4px', flex: 1, background: 'var(--color-neutral-300)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(100, strengthPercent)}%`, background: 'var(--color-accent-500)', borderRadius: '2px' }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p style={{ marginBottom: '56px', fontSize: '15px', color: 'var(--color-neutral-600)' }}>No themes established yet. Add sources to build evidence.</p>
      )}

      <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px' }}>Sources</h3>
      
      {background.sources?.length === 0 && !showForm && (
        <p style={{ padding: '20px 0', fontSize: '15px', color: 'var(--color-neutral-600)' }}>No sources added yet.</p>
      )}

      {background.sources?.map((s) => {
        const isProcessing = s.status === SOURCE_STATUS.uploaded || s.status === SOURCE_STATUS.extracting;
        const isFailed = s.status === SOURCE_STATUS.failed;
        const isExpandable = s.evidenceCount > 0;
        const isExpanded = expandedSource === s.id;

        return (
          <div key={s.id} style={{ borderBottom: '1px solid var(--color-divider)' }}>
            <div 
              style={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: '20px', 
                alignItems: 'flex-start', 
                justifyContent: 'space-between', 
                cursor: isExpandable ? 'pointer' : 'default',
                transition: 'background 150ms ease',
                margin: '0 -12px',
                padding: '20px 12px',
                borderRadius: 'var(--radius-md)',
              }}
              className={isExpandable ? 'hover-surface' : ''}
              onClick={() => isExpandable && setExpandedSource(isExpanded ? null : s.id)}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                <span style={{ fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '20px', letterSpacing: '-0.015em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {s.title}
                  {isFailed && (
                    <span className="tag tag-accent-2" style={{ fontSize: '10px' }}>Failed</span>
                  )}
                  {isProcessing && (
                    <span className="tag tag-accent" style={{ fontSize: '10px', display: 'flex', alignItems: 'center' }}>
                      <Loader2 size={10} className="animate-spin" style={{ marginRight: '4px' }} />
                      Extracting
                    </span>
                  )}
                </span>
                <span style={{ fontSize: '14px', color: 'var(--color-neutral-700)' }}>
                  {formatKind(s.kind)} • {new Date(s.createdAt).toLocaleDateString()}
                </span>
                {isFailed && s.failureReason && (
                  <span style={{ fontSize: '13px', color: 'var(--color-accent-2-700)', marginTop: '4px' }}>
                    Reason: {s.failureReason}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                <span style={{ fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: getStatusColor(s.status) }}>
                  {isProcessing ? 'Processing' : s.status}
                </span>
                {isExpandable && (
                  <span style={{ fontSize: '13px', color: 'var(--color-accent-600)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {s.evidenceCount} items {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                )}
                {isFailed && (
                  <button 
                    onClick={(e) => handleRetry(s.id, e)} 
                    disabled={isRetrying}
                    style={{ background: 'transparent', border: '1px solid var(--color-accent-2-400)', color: 'var(--color-accent-2-700)', borderRadius: '4px', padding: '4px 10px', fontSize: '12px', cursor: isRetrying ? 'not-allowed' : 'pointer' }}
                  >
                    {isRetrying ? 'Retrying...' : 'Retry extraction'}
                  </button>
                )}
              </div>
            </div>

            {isExpanded && s.evidence && s.evidence.length > 0 && (
              <div style={{ padding: '0 12px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {s.evidence.map((e) => (
                  <div key={e.id} style={{ 
                    padding: '20px', 
                    background: 'var(--color-surface)', 
                    borderRadius: 'var(--radius-lg)', 
                    borderLeft: '4px solid var(--color-accent-500)',
                  }}>
                    <p style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: '500', color: 'var(--color-text)', lineHeight: '1.4' }}>{e.statement}</p>
                    <p style={{ margin: '0', fontSize: '15px', fontStyle: 'italic', color: 'var(--color-neutral-700)', lineHeight: '1.5' }}>"{e.quote}"</p>
                    <div style={{ marginTop: '16px', fontSize: '12px', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--color-neutral-600)', display: 'flex', gap: '24px' }}>
                      <span>Confidence {Math.round(e.confidence * 100)}%</span>
                      {e.occurredOn && <span>Date: {e.occurredOn}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      
      {showForm ? (
        <div style={{ background: 'var(--color-surface)', padding: '32px', borderRadius: 'var(--radius-lg)', marginTop: '40px', border: '1px solid var(--color-divider)' }}>
          <h3 style={{ margin: '0 0 24px', fontSize: '20px', fontFamily: 'var(--font-heading)', fontWeight: '600' }}>Add new source</h3>
          
          <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', paddingBottom: '24px', borderBottom: '1px solid var(--color-divider)' }}>
            <button 
              className={`btn ${addMode === 'paste' ? 'btn-primary' : 'btn-ghost'}`} 
              onClick={() => { setAddMode('paste'); setSubmitError(null); }}
              style={{ borderRadius: '8px', flex: 1 }}
            >
              Paste text
            </button>
            <button 
              className={`btn ${addMode === 'upload' ? 'btn-primary' : 'btn-ghost'}`} 
              onClick={() => { setAddMode('upload'); setSubmitError(null); }}
              style={{ borderRadius: '8px', flex: 1 }}
            >
              Upload file
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px', color: 'var(--color-neutral-800)' }}>Source Title</label>
              <input 
                value={title} 
                onChange={e => setTitle(e.target.value)} 
                placeholder="e.g. Acme Corp 2024 Strategy" 
                style={{ 
                  width: '100%',
                  padding: '12px 16px', 
                  fontSize: '15px', 
                  color: 'var(--color-text)', 
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-divider)', 
                  borderRadius: 'var(--radius-md)' 
                }} 
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px', color: 'var(--color-neutral-800)' }}>Source Kind</label>
              <select 
                value={kind} 
                onChange={e => setKind(e.target.value as SourceKindStr)}
                style={{ 
                  width: '100%',
                  padding: '12px 16px', 
                  fontSize: '15px', 
                  color: 'var(--color-text)', 
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-divider)', 
                  borderRadius: 'var(--radius-md)' 
                }}
              >
                {Object.values(SOURCE_KINDS).map(k => (
                  <option key={k} value={k}>{formatKind(k)}</option>
                ))}
              </select>
            </div>

            {addMode === 'paste' ? (
              <div>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px', color: 'var(--color-neutral-800)' }}>Content</label>
                <textarea 
                  value={rawText} 
                  onChange={e => setRawText(e.target.value)} 
                  placeholder="Paste the raw text of your source here..."
                  style={{ 
                    width: '100%',
                    minHeight: '160px',
                    padding: '12px 16px', 
                    fontSize: '15px', 
                    color: 'var(--color-text)', 
                    background: 'var(--color-bg)',
                    border: '1px solid var(--color-divider)', 
                    borderRadius: 'var(--radius-md)',
                    resize: 'vertical'
                  }} 
                />
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px', color: 'var(--color-neutral-800)' }}>File</label>
                <div style={{ 
                  padding: '32px 24px', 
                  border: '2px dashed var(--color-divider)', 
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--color-bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <input 
                    type="file" 
                    accept=".pdf,text/plain,text/markdown"
                    onChange={e => setFile(e.target.files?.[0] || null)}
                    style={{ maxWidth: '100%' }}
                  />
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-neutral-600)' }}>
                    Supported formats: PDF, TXT, MD (Max 10MB)
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div style={{ padding: '12px 16px', background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)', borderRadius: 'var(--radius-md)', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                <AlertCircle size={16} />
                {submitError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px', marginTop: '12px', alignItems: 'center' }}>
              <button 
                onClick={handleAddSource} 
                disabled={isCreating || isUploading}
                className="btn btn-primary" 
                style={{ borderRadius: '8px', fontSize: '15px', minWidth: '140px' }}
              >
                {isUploading ? (
                  <><Loader2 size={16} className="animate-spin" /> {progress}%</>
                ) : isCreating ? (
                  <><Loader2 size={16} className="animate-spin" /> Saving...</>
                ) : (
                  'Save source'
                )}
              </button>
              <button 
                onClick={() => { setShowForm(false); setSubmitError(null); }} 
                className="btn btn-ghost" 
                style={{ borderRadius: '8px', fontSize: '15px' }}
                disabled={isCreating || isUploading}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowForm(true)} className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '15px', marginTop: '32px' }}>
          Add a source
        </button>
      )}

      <style>{`
        .hover-surface:hover {
          background-color: var(--color-surface);
        }
      `}</style>
    </main>
  );
}
