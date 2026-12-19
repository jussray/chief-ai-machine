// Guard: Chief front-door motion wiring + canon (never-fail-twice, Lane A 2026-12-19)
import {readFileSync} from "node:fs";import assert from "node:assert";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const css=readFileSync(new URL("../styles/motion-system.css",import.meta.url),"utf8");
const pkg=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8"));
assert.match(html,/href="\.\/styles\/motion-system\.css"/,"index must link motion-system.css");
assert.match(html,/<section class="hero juss-rise">/,"hero must carry juss-rise");
assert.match(html,/class="features juss-reveal"/,"features must carry juss-reveal");
assert.ok(pkg.scripts.test.includes("test/motion-system.node.mjs"),"guard must run in npm test");
assert.match(css,/prefers-reduced-motion:reduce/,"kill switch missing");
assert.match(css,/animation:none!important/,"kill switch must stop animation");
assert.match(css,/cubic-bezier\(\.2,\.7,\.2,1\)/,"canon easing missing");
assert.match(css,/@supports \(animation-timeline:view\(\)\)/,"scroll reveal must be @supports-gated");
assert.doesNotMatch(css,/\.juss-reveal\{[^}]*opacity:0/,"reveal must not hide content by default");
console.log("chief motion guard: PASS");
