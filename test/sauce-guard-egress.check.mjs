import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import test from 'node:test';
import { scanAddedLines } from '../scripts/verify-sauce-guard-egress.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const entrypoints = ["AGENTS.md","CHATGPT.md","CLAUDE.md","PERPLEXITY.md","AGENTS_FOUNDER_INTELLIGENCE.md"];
const skill = 'jussray/founder-control-room/.agents/skills/sauce-guard/SKILL.md';

test('all contributor and AI-agent entry points inherit canonical Sauce Guard', () => {
  for (const path of entrypoints) {
    const content = read(path);
    assert.ok(content.includes(skill), `${path}: canonical skill`);
    assert.ok(content.includes('Current You'), `${path}: exact approval`);
    assert.ok(content.includes('provider readback'), `${path}: publication proof`);
    assert.ok(content.includes('verify-sauce-guard-egress.mjs'), `${path}: logger guard`);
  }
});

test('dynamic log arguments are blocked, while fixed opaque event codes are allowed', () => {
  const wrap = line => `diff --git a/src/thing.ts b/src/thing.ts\n+++ b/src/thing.ts\n@@ -1 +1 @@\n+${line}\n`;
  assert.deepEqual(scanAddedLines(wrap("console.error('SAUCE_GUARD_REQUEST_DENIED');")), []);
  for (const line of [
    'console.log(userId);',
    'console.error(error.message);',
    'console.info(JSON.stringify(providerResponse));',
    'logger.warn(customerEmail);',
    'process.stderr.write(secret);',
    'console.log(`user=${userId}`);',
    'console.log(',
  ]) assert.equal(scanAddedLines(wrap(line)).length, 1, line);
});

test('scanner does not disclose source and excludes unrelated docs', () => {
  assert.equal(scanAddedLines('+++ b/docs/notes.md\n@@ -1 +1 @@\n+console.log(secret)\n').length, 0);
  const a = scanAddedLines('+++ b/worker/auth.ts\n@@ -9 +9 @@\n+console.log(accountId);\n');
  assert.deepEqual(a, [{ path: 'worker/auth.ts', line: 9, reason: 'SAUCE_GUARD_DYNAMIC_LOG' }]);
  assert.equal(JSON.stringify(a).includes('accountId'), false);
});

test('established PR/push CI job executes Sauce Guard tests and blocks dynamic logs', () => {
  const workflow = read('.github/workflows/control-room-contracts.yml');
  assert.ok(workflow.includes('node --test test/sauce-guard-egress.check.mjs'));
  assert.ok(workflow.includes('node scripts/verify-sauce-guard-egress.mjs --base='));
  assert.ok(workflow.includes('SAUCE_GUARD_BASE_SHA'));
});

test('detects multiline calls, split method access and argument-only changes', () => {
  const cases = [
    { source: 'console\n  .log(secret);', added: '+  .log(secret);' },
    { source: 'console.log(\n  secret\n);', added: '+  secret' },
    { source: 'console.error(\n  providerResponse\n);', added: '+  providerResponse' },
  ];
  for (const item of cases) {
    const source = item.source;
    const changeLine = item.added.includes('secret') && source.includes('console.log(\n') ? 2 : 2;
    const diff = `+++ b/src/new.ts\n@@ -1,0 +${changeLine},1 @@\n${item.added}\n`;
    assert.equal(scanAddedLines(diff, { 'src/new.ts': source }).length, 1, source);
  }
});

test('accepts fixed code inside control flow, trailing comments and multiline fixed calls', () => {
  const cases = [
    "if (!ok) console.error('REQUEST_FAILED'); // safe event",
    "console.error(\n 'REQUEST_FAILED'\n);",
    "if (blocked) { console.error('REQUEST_FAILED'); }",
  ];
  for (const source of cases) {
    const diff = `+++ b/src/new.ts\n@@ -1,0 +1,1 @@\n+${source.split('\n')[0]}\n`;
    assert.deepEqual(scanAddedLines(diff, { 'src/new.ts': source }), [], source);
  }
});

test('audits the deployed ProofMode plugin and excludes comments/strings', () => {
  const diff = '+++ b/plugins/proofmode/src/github-client.ts\n@@ -1,0 +1,1 @@\n+console.error(providerResponse);\n';
  assert.equal(scanAddedLines(diff, { 'plugins/proofmode/src/github-client.ts': 'console.error(providerResponse);' }).length, 1);
  assert.deepEqual(scanAddedLines('+++ b/src/demo.ts\n@@ -1,0 +1,1 @@\n+// console.log(secret);\n'), []);
  assert.deepEqual(scanAddedLines('+++ b/src/demo.ts\n@@ -1,0 +1,1 @@\n+const message = "console.log(secret)";\n'), []);
});

test('manual CI has a valid comparison base fallback without skipping Sauce Guard', () => {
  const workflow = read('.github/workflows/control-room-contracts.yml');
  assert.ok(workflow.includes('workflow_dispatch:'));
  assert.ok(workflow.includes('fetch-depth: 0'));
  assert.ok(workflow.includes('git merge-base HEAD FETCH_HEAD'));
  assert.ok(workflow.includes('git rev-parse HEAD^'));
});

test('Sauce Guard blocks structured console output and computed sensitive log sinks', () => {
  const file = 'src/privacy-check.ts';
  const badCalls = [
    'console.dir(providerResponse);',
    'console[method](providerResponse);',
    'logger[method](customerEmail);',
    'process.stderr[method](privateUserId);',
    'console[method]("SAFE_EVENT");',
    'console.table(customerRecords);',
    "console['dir'](providerResponse);",
    "console['table'](customerRecords);",
    'console.trace(error);',
    'console.assert(ok, privateUserId);',
    'console.count(privateUserId);',
    "logger['warn'](customerEmail);",
    'console.dir("SAFE_EVENT");',
  ];
  for (const source of badCalls) {
    const diff = '+++ b/' + file + '\n@@ -1,0 +1,1 @@\n+' + source + '\n';
    assert.equal(scanAddedLines(diff, { [file]: source }).length, 1, source);
  }
  const safe = [
    "console.log('SAUCE_GUARD_EVENT_OK');",
    "console['error']('SAUCE_GUARD_EVENT_FAILED');",
  ];
  for (const source of safe) {
    const diff = '+++ b/' + file + '\n@@ -1,0 +1,1 @@\n+' + source + '\n';
    assert.equal(scanAddedLines(diff, { [file]: source }).length, 0, source);
  }
});


test('native compiler and pinned JavaScript AST parser are separate', async () => {
  const compiler = (await import('typescript')).default;
  const parser = (await import('typescript-ast')).default;
  assert.match(compiler.version, /^7[.]/);
  assert.equal(parser.version, '5.9.3');
  assert.equal(typeof parser.createSourceFile, 'function');
  assert.ok(JSON.parse(read('package.json')).scripts.typecheck.includes('node_modules/typescript/bin/tsc'));
});
