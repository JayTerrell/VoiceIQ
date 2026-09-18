---
name: Local evidence retrieval
description: The retrieval strategy and limitation used by Voice IQ angle generation.
---

Angle generation retrieves candidate evidence with deterministic local TF-IDF/token cosine ranking, supplemented by confidence, capture affinity, and theme support.

**Why:** Replit's managed OpenAI integration does not expose the embeddings API. The product still needs retrieval before generation without asking users for another provider key or pretending semantic vectors exist.

**How to apply:** Keep retrieval bounded and deterministic, enforce evidence ownership and citation validation after generation, and treat a future embeddings integration as an explicit migration rather than silently changing ranking behavior.