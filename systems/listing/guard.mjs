// Listing guard — no deps. Run: node systems/listing/guard.mjs
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync(new URL("./registry.json", import.meta.url), "utf8"));
const STATUSES = ["live","building","browse","blocked"];
const fail = (m)=>{ console.error("LISTING GUARD FAIL:", m); process.exit(1); };
if (r.schema !== "juss-listing-registry/v1") fail("schema");
if (!Array.isArray(r.entries) || !r.entries.length) fail("entries empty");
for (const e of r.entries) {
  if (!STATUSES.includes(e.status)) fail(`bad status ${e.id}: ${e.status}`);
  if (!e.id || !e.name || !e.repo || !e.page_source) fail(`missing field ${e.id}`);
  if (e.status === "live" && !(e.evidence && e.evidence.url && e.evidence.checked_at)) fail(`live without evidence ${e.id}`);
  if (e.status === "blocked" && !e.blocker) fail(`blocked without blocker ${e.id}`);
}
console.log(`LISTING GUARD PASS ${r.entries.length} entr${r.entries.length===1?"y":"ies"} status=${r.entries.map(e=>e.status).join(",")}`);
