---
'@e2e-dev/core': patch
---

Fix `agent.act` acting on another node with the same name, such as the next row's button, when its target left the screen, for example after an earlier action in the same turn removed its row. The action now fails with `LOCATOR_NOT_FOUND`.
