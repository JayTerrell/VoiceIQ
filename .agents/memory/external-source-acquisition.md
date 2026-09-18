---
name: External source acquisition
description: Security and evidence-integrity rules for link parsing and GitHub repository ingestion.
---

External links and repositories must be acquired inside the existing `extract_source` job rather than through a parallel pipeline. Link requests resolve and validate public addresses once per redirect hop, then connect to that pinned address while preserving HTTP Host and TLS SNI. Screenshots render sanitized static HTML with JavaScript disabled and every page request aborted.

**Why:** A separate DNS lookup creates a rebinding window, and sanitized markup alone does not prevent CSS, SVG, or media network requests. Keeping acquisition in the existing job also preserves lease fencing, audit generations, retry behavior, and the source-to-evidence pipeline.

**How to apply:** Any future external source kind must validate and pin network destinations, fence acquisition writes with the live job claim and generation, keep private assets tenant-scoped, and fail with safe fallback guidance.

Repository ingestion uses server-only, read-only connector calls and is limited to commit history, pull-request titles, README, and CHANGELOG. Deterministic evidence identity is based on repository plus entity kind plus commit SHA or pull-request number—not quote text.

**Why:** Distinct commits and pull requests can share identical text, while source-code, diff, and pull-request body ingestion exceeds the approved scope.

**How to apply:** Preserve exact commit SHA/date locators, deduplicate by stable entity identity, and never call GitHub code, tree, file-list, diff, archive, or mutation endpoints for repository evidence.