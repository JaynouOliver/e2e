---
'@e2e-dev/web': patch
---

Fix `context.webmcp.callTool()` failing before the new page loads when a tool navigates away from a page that has an `<iframe>`. It now waits for that page to load, as it already did on a page without one, so the next step does not race it.
