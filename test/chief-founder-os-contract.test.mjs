import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

test('Chief OS commands remain distinct, project-specific, and non-authorizing', () => {
  const agents = read('AGENTS.md');
  const think = read('.agents/skills/chief-ai-machine-superthink-os/SKILL.md');
  const speed = read('.agents/skills/chief-ai-machine-superspeed-os/SKILL.md');
  const makeover = read('.agents/skills/chief-ai-machine-makeover-os/SKILL.md');

  assert.match(agents, /\/superthink/);
  assert.match(agents, /\/superspeed/);
  assert.match(agents, /\/makeover/);
  assert.match(think, /Map:[\s\S]*Architect:[\s\S]*Adversary:[\s\S]*Decision:/);
  assert.match(speed, /Triage:[\s\S]*Route:[\s\S]*Reconcile:[\s\S]*Proof:/);
  assert.match(makeover, /Signal → Source → Synthesis → Decision → Continuity/);
  assert.match(makeover, /No agent may move anyone's money/);
  assert.match(makeover, /Human-impacting decisions remain with the relevant human authority/);
  assert.match(makeover, /fail closed/);
  assert.match(agents, /An agent may never self-approve or merge/);
  assert.match(agents, /Never close a PR without explicit founder instruction/);
  assert.match(agents, /No agent may move anyone's money/);
});
