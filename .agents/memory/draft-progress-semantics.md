---
name: Draft progress semantics
description: Durable rules for Voice IQ draft completeness, versions, and revision snapshots.
---

Draft completeness is computed only by the server: 65% from resolved open questions and 35% from word progress against the user's median published length, with a 300-word fallback.

**Why:** Clients must show one consistent progress value, and published-history data may not exist for new users.

**How to apply:** Recompute after body changes or open-question resolution. Clamp to zero through one, and mark a draft ready only when it reaches one.

A draft version increments on each accepted write or brief-resolution update, while an immutable body revision snapshot is created no more than once per 30-second window.

**Why:** Versions provide optimistic concurrency; revision snapshots provide bounded history. Treating them as the same counter creates revision spam and misleading UI.

**How to apply:** Use versions for conflict detection and show revision counts separately. Never update or delete a stored revision.