import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Loader2, AlertCircle, X, Image as ImageIcon } from "lucide-react";
import { 
  useGetBackground, 
  getGetBackgroundQueryKey, 
  useCreateSource, 
  useRetrySource, 
  useCreateLinkSource,
  useListRepositories,
  useCreateRepositorySource,
  useDeleteRepositorySource,
  useGetSourceScreenshot,
  getListRepositoriesQueryKey,
  getGetSourceScreenshotQueryKey,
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
  const [addMode, setAddMode] = useState<"paste" | "upload" | "link" | "repository">("paste");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<SourceKindStr>("writing_sample");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [repositoryId, setRepositoryId] = useState("");
  const [screenshotSource, setScreenshotSource] = useState<string | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [focusPaste, setFocusPaste] = useState(false);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const { mutateAsync: createLinkSource, isPending: isCreatingLink } = useCreateLinkSource();
  const { data: repositories, isLoading: isLoadingRepositories, error: repositoriesError } = useListRepositories({
    query: { queryKey: getListRepositoriesQueryKey(), enabled: showForm && addMode === "repository" },
  });
  const { mutateAsync: createRepositorySource, isPending: isCreatingRepository } = useCreateRepositorySource();
  const { mutateAsync: deleteRepositorySource, isPending: isDeletingRepository } = useDeleteRepositorySource();
  const { data: screenshot, isLoading: isLoadingScreenshot, error: screenshotError } = useGetSourceScreenshot(
    screenshotSource || "",
    { query: { queryKey: getGetSourceScreenshotQueryKey(screenshotSource || ""), enabled: Boolean(screenshotSource) } },
  );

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
    if (addMode !== "repository" && !title.trim() && addMode !== "link") {
      setSubmitError("Please provide a title.");
      return;
    }
    setSubmitError(null);

    try {
      if (addMode === "link") {
        let parsed: URL;
        try { parsed = new URL(url.trim()); } catch { setSubmitError("Enter a valid http or https URL."); return; }
        if (!["http:", "https:"].includes(parsed.protocol)) {
          setSubmitError("Enter a valid http or https URL."); return;
        }
        await createLinkSource({ data: { url: parsed.toString(), ...(title.trim() ? { title: title.trim() } : {}) } });
      } else if (addMode === "repository") {
        const repository = repositories?.repositories.find((item) => String(item.id) === repositoryId);
        if (!repository) { setSubmitError("Choose a repository to connect."); return; }
        await createRepositorySource({ data: { owner: repository.owner, repo: repository.name, title: repository.fullName } });
      } else if (addMode === "paste") {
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
      setUrl("");
      setRepositoryId("");
      setFile(null);
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: getGetBackgroundQueryKey() });
    } catch (err: any) {
      const payload = err as { message?: string; data?: { message?: string } };
      setSubmitError(payload.data?.message || payload.message || "We could not add that source. You can paste the text instead.");
      if (addMode === "link") {
        setAddMode("paste");
        setFocusPaste(true);
      }
    }
  };

  const handleDisconnectRepository = async (sourceId: string) => {
    if (!window.confirm("Disconnect this repository? Existing evidence will be removed.")) return;
    setDisconnecting(sourceId);
    try {
      await deleteRepositorySource({ sourceId });
      queryClient.invalidateQueries({ queryKey: getGetBackgroundQueryKey() });
    } catch (err: any) {
      setSubmitError(err?.message || "We could not disconnect the repository.");
    } finally { setDisconnecting(null); }
  };

  useEffect(() => {
    if (!screenshot) { setScreenshotUrl(null); return; }
    const objectUrl = URL.createObjectURL(screenshot);
    setScreenshotUrl(objectUrl);
    return () => { URL.revokeObjectURL(objectUrl); setScreenshotUrl(null); };
  }, [screenshot]);

  useEffect(() => {
    if (!focusPaste || addMode !== "paste") return;
    const frame = requestAnimationFrame(() => {
      pasteRef.current?.focus();
      setFocusPaste(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPaste, addMode]);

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
                {s.kind === SOURCE_KINDS.external_link && s.metadata && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', color: 'var(--color-neutral-700)' }}>
                    {(s.metadata.finalUrl || s.metadata.canonicalUrl) && (
                      <a href={s.metadata.finalUrl || s.metadata.canonicalUrl || undefined} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ color: 'var(--color-accent-700)', overflowWrap: 'anywhere' }}>
                        {s.metadata.finalUrl || s.metadata.canonicalUrl}
                      </a>
                    )}
                    {(s.metadata.siteName || s.metadata.ogTitle) && <strong>{s.metadata.ogTitle || s.metadata.siteName}</strong>}
                    {s.metadata.ogDescription && <span>{s.metadata.ogDescription}</span>}
                    <span>{s.metadata.screenshotAvailable ? 'Screenshot available' : 'Screenshot unavailable'}</span>
                  </div>
                )}
                {isFailed && s.failureReason && (
                  <span style={{ fontSize: '13px', color: 'var(--color-accent-2-700)', marginTop: '4px' }}>
                    Reason: {s.failureReason}
                  </span>
                )}
                {s.kind === SOURCE_KINDS.repository && s.metadata && (
                  <span style={{ fontSize: '13px', color: 'var(--color-neutral-600)' }}>
                    {s.metadata.fullName || s.title} · {s.metadata.private ? 'Private' : 'Public'}
                    {s.metadata.defaultBranch ? ` · ${s.metadata.defaultBranch}` : ''}
                    {typeof s.metadata.commitCount === 'number' ? ` · ${s.metadata.commitCount} commits` : ''}
                    {typeof s.metadata.pullRequestCount === 'number' ? ` · ${s.metadata.pullRequestCount} PRs` : ''}
                    {s.metadata.hasReadme ? ' · README' : ''}{s.metadata.hasChangelog ? ' · CHANGELOG' : ''}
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
                {s.kind === SOURCE_KINDS.external_link && s.status === SOURCE_STATUS.read && s.metadata?.screenshotAvailable && (
                  <button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); setScreenshotSource(s.id); }} style={{ fontSize: '12px', padding: '4px 8px' }}>
                    <ImageIcon size={14} /> View screenshot
                  </button>
                )}
                {s.kind === SOURCE_KINDS.repository && (
                  <button className="btn btn-ghost" disabled={isDeletingRepository && disconnecting === s.id} onClick={(e) => { e.stopPropagation(); handleDisconnectRepository(s.id); }} style={{ fontSize: '12px', padding: '4px 8px' }}>
                    {isDeletingRepository && disconnecting === s.id ? 'Disconnecting…' : 'Disconnect'}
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
              onClick={() => { setAddMode('paste'); setSubmitError(null); setFocusPaste(true); }}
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
            <button className={`btn ${addMode === 'link' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setAddMode('link'); setSubmitError(null); }} style={{ borderRadius: '8px', flex: 1 }}>
              Add a link
            </button>
            <button className={`btn ${addMode === 'repository' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setAddMode('repository'); setSubmitError(null); }} style={{ borderRadius: '8px', flex: 1 }}>
              GitHub repository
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

            {addMode === 'link' ? (
              <div>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>URL</label>
                <input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/article" style={{ width: '100%', padding: '12px 16px', fontSize: '15px', background: 'var(--color-bg)', border: '1px solid var(--color-divider)', borderRadius: 'var(--radius-md)' }} />
                <p style={{ fontSize: '13px', color: 'var(--color-neutral-600)' }}>If reading fails, you can paste the text instead.</p>
              </div>
            ) : addMode === 'repository' ? (
              <div>
                <p style={{ marginTop: 0, fontSize: '14px', color: 'var(--color-neutral-700)' }}>Read-only ingestion of commits, pull request titles, README, and CHANGELOG. Source code is never imported.</p>
                {repositoriesError ? <p role="alert" style={{ color: 'var(--color-accent-2-700)' }}>GitHub repositories are unavailable right now.</p> :
                  <select value={repositoryId} onChange={e => setRepositoryId(e.target.value)} disabled={isLoadingRepositories} style={{ width: '100%', padding: '12px 16px', fontSize: '15px', background: 'var(--color-bg)', border: '1px solid var(--color-divider)', borderRadius: 'var(--radius-md)' }}>
                    <option value="">{isLoadingRepositories ? 'Loading repositories…' : 'Choose a repository'}</option>
                    {repositories?.repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.fullName}{repo.private ? ' · private' : ''}</option>)}
                  </select>}
              </div>
            ) : addMode === 'paste' ? (
              <div>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '500', marginBottom: '8px', color: 'var(--color-neutral-800)' }}>Content</label>
                  <textarea
                    ref={pasteRef}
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
                disabled={isCreating || isUploading || isCreatingLink || isCreatingRepository}
                className="btn btn-primary" 
                style={{ borderRadius: '8px', fontSize: '15px', minWidth: '140px' }}
              >
                {isUploading ? (
                  <><Loader2 size={16} className="animate-spin" /> {progress}%</>
                ) : isCreating || isCreatingLink || isCreatingRepository ? (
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

      {screenshotSource && (
        <div role="dialog" aria-modal="true" aria-label="Source screenshot" style={{ position: 'fixed', inset: 0, zIndex: 20, background: 'rgba(0,0,0,.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }} onClick={() => setScreenshotSource(null)}>
          <div style={{ position: 'relative', width: 'min(1100px, 100%)', maxWidth: '100%', maxHeight: 'calc(100vh - 32px)', overflow: 'auto', background: 'var(--color-bg)', padding: '16px', borderRadius: 'var(--radius-lg)' }} onClick={e => e.stopPropagation()}>
            <button aria-label="Close screenshot" onClick={() => setScreenshotSource(null)} className="btn btn-ghost" style={{ position: 'absolute', right: 8, top: 8, padding: 6 }}><X size={18} /></button>
            {isLoadingScreenshot && <p>Loading screenshot…</p>}
            {screenshotError && <p role="alert">Screenshot unavailable.</p>}
            {screenshotUrl && <img src={screenshotUrl} alt="Captured source page" style={{ display: 'block', width: '100%', maxWidth: '100%', maxHeight: 'calc(100vh - 96px)', objectFit: 'contain' }} />}
          </div>
        </div>
      )}

      <style>{`
        .hover-surface:hover {
          background-color: var(--color-surface);
        }
      `}</style>
    </main>
  );
}
