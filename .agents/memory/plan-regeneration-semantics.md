---
name: Plan regeneration semantics
description: Durable ordering and history rules for Voice IQ two-week plans.
---

Plan candidate assignment is deterministic and server-owned. The model may supply bounded weekly themes and permitted formats, but it cannot select, duplicate, invent, or reorder candidates.

**Why:** Goal behavior must remain stable across identical inputs, and valid-looking model output must not bypass the specified ordering policy.

**How to apply:** Keep distinct deterministic ordering for the three goals, consume each preferred candidate once, validate model output, and fill unused slots with honest placeholders.

Generating a replacement plan must leave the current active schedule visible. On success, supersede rather than delete the old plan and clone drafting or published slots into the new plan while preserving the old rows.

**Why:** Users must not lose active work or historical schedules during asynchronous reshuffles or failures.

**How to apply:** Activate replacements only in a fenced success transaction. A terminal generation failure marks only the pending plan failed and leaves the previous active plan unchanged.