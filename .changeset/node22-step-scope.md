---
'e2e': patch
'@e2e-dev/core': patch
---

Fix tests running slower the more tests their worker had already run on Node 22. Node 24 and later were not affected.
