# Listing / launch status — Chief AI

IN-APP = IN-REPO (Ray, 2026-12-23 / 2026-12-30): this repo runs the listing system itself.
`registry.json` is this OS's own entry (honest status: live / building / browse / blocked);
the shared portfolio source is the hub copy in founder-control-room `systems/listing/`.
Per-Page listing source: Juss & Co Page. Status changes land here first, then hub + Page read from it.
Guard: `node systems/listing/guard.mjs` — live requires evidence, blocked requires a named blocker.
No switch flip, payment activation, or secret is part of this carrier. $1 trial stands where pricing applies.
