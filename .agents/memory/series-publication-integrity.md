---
name: Series and publication integrity
description: Durable grounding, continuity, and publication rules for Voice IQ series and exports.
---

Every generated series part must reference persisted proof attached to the source angle, and its title and promise must pass support validation before the part is committed.

**Why:** Per-part promises can otherwise introduce unsupported claims even when the source angle itself is evidence-backed.

**How to apply:** Give the model real evidence IDs, require at least one allowed ID per part, persist the links, and validate lexical plus numeric/date/currency support against the cited proof.

Series-part drafts are unique per part. Their brief input includes all preceding part promises so a later part advances the series without repeating earlier commitments.

**Why:** Reusing the normal one-draft-per-angle path loses series identity and continuity.

**How to apply:** Prioritize the series-part identifier over the shared angle whenever a scheduled part starts a draft.

Export publication is a canonical database event, not a file-download side effect. It requires a ready, nonempty draft and atomically records one export, marks the draft published, marks its angle written, and closes linked plan slots.

**Why:** Home progress, angle usage, history, and plan status must all derive from the same committed event.

**How to apply:** Keep export idempotent per draft, lock published drafts against edits, derive metrics from publication rows, and generate Markdown from the persisted published content.