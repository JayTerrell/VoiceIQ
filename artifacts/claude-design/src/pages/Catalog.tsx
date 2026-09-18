import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { getGetCatalogQueryKey, useGetCatalog } from "@workspace/api-client-react";
import type { Angle, CatalogTab, CaptureRecord, Draft } from "@workspace/api-client-react/schemas";

const tabs: { value: CatalogTab; label: string }[] = [
  { value: "thoughts", label: "Thoughts" },
  { value: "stories", label: "Stories" },
  { value: "angles", label: "Angles" },
  { value: "drafts", label: "Drafts" },
];

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function Catalog() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const requestedTab = new URLSearchParams(search).get("tab") as CatalogTab | null;
  const tab = tabs.some((candidate) => candidate.value === requestedTab) ? requestedTab! : "thoughts";
  const [pageTab, setPageTab] = useState<CatalogTab>(tab);
  const [cursor, setCursor] = useState<string | undefined>();
  const [pages, setPages] = useState<Record<string, (CaptureRecord | Angle | Draft)[]>>({});
  const [pageOrder, setPageOrder] = useState<string[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const queryCursor = pageTab === tab ? cursor : undefined;
  const params = useMemo(() => ({ tab, limit: 15, ...(queryCursor ? { cursor: queryCursor } : {}) }), [queryCursor, tab]);
  const catalog = useGetCatalog(params, {
    query: { queryKey: getGetCatalogQueryKey(params) },
  });

  useEffect(() => {
    setPageTab(tab);
    setCursor(undefined);
    setPages({});
    setPageOrder([]);
    setLoadingMore(false);
  }, [tab]);

  useEffect(() => {
    if (!catalog.data || pageTab !== tab) return;
    const pageKey = queryCursor ?? "__first__";
    setPages((previous) => ({ ...previous, [pageKey]: catalog.data!.items }));
    setPageOrder((previous) => previous.includes(pageKey) ? previous : [...previous, pageKey]);
    setLoadingMore(false);
  }, [catalog.data, pageTab, queryCursor, tab]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    return pageOrder.flatMap((pageKey) => pages[pageKey] ?? []).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [pageOrder, pages]);

  const counts = catalog.data?.counts;
  const setTab = (nextTab: CatalogTab) => {
    setLocation(`/catalog?tab=${nextTab}`);
  };

  return (
    <main className="animate-v5in" style={{ maxWidth: "1020px", padding: "60px 56px 130px" }}>
      <p style={{ margin: "0 0 10px", fontSize: "11px", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Catalog</p>
      <h1 style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontWeight: "600", fontSize: "46px", lineHeight: "1.05", letterSpacing: "-0.03em" }}>Everything you've captured.</h1>
      <p style={{ margin: "0 0 40px", fontSize: "19px", color: "var(--color-neutral-700)" }}>Nothing expires. Every thought stays claimable.</p>

      <div role="tablist" aria-label="Catalog categories" style={{ display: "flex", flexWrap: "wrap", gap: "28px", borderBottom: "1px solid var(--color-text)", marginBottom: "8px" }}>
        {tabs.map((candidate) => (
          <button key={candidate.value} type="button" role="tab" aria-selected={tab === candidate.value} data-testid={`tab-catalog-${candidate.value}`} onClick={() => setTab(candidate.value)} style={{ padding: "0 0 10px", border: "0", borderBottom: `2px solid ${tab === candidate.value ? "#0088b0" : "transparent"}`, background: "none", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: "17px", fontWeight: tab === candidate.value ? 600 : 400, color: tab === candidate.value ? "var(--color-text)" : "var(--color-neutral-700)", marginBottom: "-1px" }}>
            {candidate.label} <span style={{ fontWeight: 400, color: "var(--color-neutral-600)" }}>{counts?.[candidate.value as keyof typeof counts] ?? "—"}</span>
          </button>
        ))}
      </div>
      <p data-testid="text-catalog-total" style={{ margin: "18px 0 0", color: "var(--color-neutral-600)", fontSize: "14px" }}>{catalog.data ? `${catalog.data.totalCount} catalog items` : "Loading catalog…"}</p>

      {catalog.isLoading && !items.length && <p data-testid="status-catalog-loading" style={{ marginTop: "30px" }}>Loading your catalog…</p>}
      {catalog.error && <p data-testid="status-catalog-error" role="alert" style={{ marginTop: "30px", color: "#a33a32" }}>We could not load your catalog. Please try again.</p>}
      {!catalog.isLoading && !catalog.error && !items.length && (
        <div data-testid={`empty-catalog-${tab}`} style={{ marginTop: "30px", padding: "28px 4px", color: "var(--color-neutral-600)" }}>
          <p style={{ margin: 0, fontFamily: "var(--font-heading)", fontSize: "24px", color: "var(--color-text)" }}>{tab === "angles" ? "No angles yet." : tab === "drafts" ? "No drafts yet." : "Nothing here yet."}</p>
          <p style={{ margin: "8px 0 0" }}>{tab === "angles" ? "Save a story and find angles grounded in your evidence." : tab === "drafts" ? "Your first draft will appear here when you choose an angle." : "Start a capture and it will stay here until you're ready to use it."}</p>
        </div>
      )}
      <div aria-live="polite">
        {items.map((item) => {
          const capture = "bodyPreview" in item;
          const angle = "premise" in item;
          const preview = capture ? item.bodyPreview : angle ? item.premise : item.body;
          const draftRecord = !capture && !angle ? item as Draft & { angleTitle?: string; bodyPreview?: string } : null;
          const destination = capture ? `/capture?id=${item.id}` : angle ? `/angles?captureId=${item.captureId}` : `/write?draftId=${item.id}`;
          return (
           <button key={item.id} type="button" data-testid={`row-catalog-${item.id}`} onClick={() => setLocation(destination)} style={{ width: "100%", textAlign: "left", display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "baseline", justifyContent: "space-between", padding: "22px 4px", border: "0", borderBottom: "1px solid var(--color-divider)", background: "none", cursor: "pointer", fontFamily: "var(--font-body)" }}>
            <span style={{ flex: "1 1 320px", minWidth: "240px", display: "flex", flexDirection: "column", gap: "5px" }}>
              <span data-testid={`title-capture-${item.id}`} style={{ fontFamily: "var(--font-heading)", fontWeight: "600", fontSize: "22px", lineHeight: "1.2", letterSpacing: "-0.02em" }}>{item.title}</span>
               <span data-testid={`preview-catalog-${item.id}`} style={{ fontSize: "15px", color: "var(--color-neutral-700)" }}>{draftRecord?.bodyPreview ?? preview}</span>
               <span style={{ fontSize: "13px", color: "var(--color-neutral-600)" }}>{capture ? `${item.mode === "story" ? "Story" : "Thought"} · Saved ${dateLabel(item.updatedAt)}` : angle ? `Angle · ${item.status} · Saved ${dateLabel(item.updatedAt)}` : `Draft${draftRecord?.angleTitle ? ` · ${draftRecord.angleTitle}` : ""} · ${Math.round(item.completeness * 100)}% complete · Saved ${dateLabel(item.updatedAt)}`}</span>
            </span>
             <span data-testid={`status-catalog-${item.id}`} style={{ fontSize: "12px", letterSpacing: "0.12em", textTransform: "uppercase", color: capture && item.status === "incomplete" ? "#a36b28" : "var(--color-accent-700)" }}>{capture ? (item.status === "incomplete" ? "Unfinished" : item.status) : item.status}</span>
          </button>
          );
        })}
      </div>
      {pageTab === tab && catalog.data?.hasMore && (
        <button type="button" data-testid="button-catalog-load-more" disabled={loadingMore} onClick={() => { setLoadingMore(true); setCursor(catalog.data?.nextCursor ?? undefined); }} className="btn btn-ghost" style={{ marginTop: "26px" }}>{loadingMore ? "Loading…" : "Load more"}</button>
      )}
    </main>
  );
}