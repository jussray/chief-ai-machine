import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const repo = 'jussray/chief-ai-machine';
const source = '.github/workflows/quality-gate.yml';
const security = /security|secret|codeql|authority|ruleset|bearer|access policy/i;
const sha = /^[a-f0-9]{40}$/;
const id = value => Number.isSafeInteger(value) && value > 0;
const terminalFailure = value => value === 'failure' || value === 'startup_failure';
const nonAuthorizing = (state, extra = {}) => ({
  state,
  retryAuthorized: false,
  mutationAuthorized: false,
  mergeAuthorized: false,
  deployAuthorized: false,
  ...extra,
});

export function eligible(run, main) {
  return id(run?.id) && id(run?.run_attempt) && run.event === 'push' && run.head_branch === 'main' &&
    run.head_repository?.full_name === repo && run.repository?.full_name === repo &&
    run.path === source && run.status === 'completed' && terminalFailure(run.conclusion) &&
    sha.test(main ?? '') && run.head_sha === main;
}

export function inspectJobs(page, run = null) {
  const { total_count: count, jobs } = page ?? {};
  if (!Array.isArray(jobs) || !Number.isSafeInteger(count) || count < 0 || jobs.length !== count || jobs.length >= 100 ||
      jobs.some(job => !id(job?.id) || job.status !== 'completed' || !Array.isArray(job.steps) ||
        (run && job.run_id !== run.id) ||
        (run && job.head_sha !== run.head_sha) ||
        (run && Object.hasOwn(job, 'run_attempt') && job.run_attempt !== run.run_attempt))) {
    return 'evidence_missing';
  }
  if (run?.conclusion === 'startup_failure') return count === 0 ? 'startup_review' : 'evidence_missing';
  const failed = jobs.filter(job => job.conclusion === 'failure');
  if (!failed.length) return 'evidence_missing';
  const names = failed.flatMap(job => [
    job.name ?? '',
    ...job.steps.filter(step => step?.conclusion === 'failure').map(step => step.name ?? ''),
  ]);
  if (names.some(name => security.test(name))) return 'security_review';
  if (failed.every(job => job.steps.length === 0)) return 'startup_review';
  return 'code_review';
}

function sameFailedAttempt(candidate, observed, main) {
  return eligible(candidate, main)
    && candidate.id === observed.id
    && candidate.head_sha === observed.head_sha
    && candidate.workflow_id === observed.workflow_id
    && candidate.run_attempt === observed.run_attempt
    && candidate.conclusion === observed.conclusion;
}

function recurrenceFamily(classification, jobPage) {
  if (classification === 'startup_review') return 'zero_step_failure';
  if (classification === 'security_review') return 'security_review_required';
  if (classification === 'code_review' && jobPage.jobs.some(job =>
    job.conclusion === 'failure' && job.steps.some(step => step?.conclusion === 'failure')
  )) return 'executed_step_failure';
  return null;
}

export async function runLane(event, api) {
  const observed = event?.workflow_run;
  if (event?.action !== 'completed' || !observed || !terminalFailure(observed.conclusion)) {
    return nonAuthorizing('out_of_scope');
  }

  const base = '/repos/' + repo;
  const route = base + '/actions/runs/' + observed.id;
  const branch = base + '/git/ref/heads/main';
  const currentMain = async () => (await api(branch)).object?.sha;

  const before = await currentMain();
  if (!eligible(observed, before)) return nonAuthorizing('stale_or_superseded');

  const latest = await api(route);
  if (!sameFailedAttempt(latest, observed, before)) {
    return nonAuthorizing('stale_or_superseded');
  }

  const attempt = await api(route + '/attempts/' + observed.run_attempt);
  if (!sameFailedAttempt(attempt, observed, before)) {
    return nonAuthorizing('evidence_missing');
  }

  const jobs = await api(route + '/attempts/' + observed.run_attempt + '/jobs?per_page=100');
  const classification = inspectJobs(jobs, attempt);
  const finalLatest = await api(route);
  if (!sameFailedAttempt(finalLatest, observed, before)) return nonAuthorizing('stale_or_superseded');
  const after = await currentMain();
  if (after !== before || after !== observed.head_sha) return nonAuthorizing('stale_or_superseded');

  const family = recurrenceFamily(classification, jobs);
  return nonAuthorizing(classification, {
    ...(family ? { recurrenceFamily: family } : {}),
    runId: observed.id,
    exactHead: observed.head_sha,
    attempt: observed.run_attempt,
  });
}

async function main() {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const result = await runLane(event, async path => {
      const response = await fetch('https://api.github.com' + path, {
        method: 'GET',
        redirect: 'error',
        signal: globalThis.AbortSignal.timeout(15000),
        headers: {
          Authorization: 'Bearer ' + process.env.GH_TOKEN,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      if (!response.ok) throw Error('metadata_unavailable');
      return response.json();
    });

    const next = {
      startup_review: 'Preserve the exact-attempt zero-step receipt and route to Founder Control Room. Do not retry or change application code without executable failure evidence.',
      security_review: 'Route exact head to Founder Control Room / Protect Me Model Two. Do not expose or rotate secrets from this read-only lane.',
      code_review: 'Route exact head to the scoped Chief code repair owner. Reproduce the executed failure before proposing the smallest reversible patch.',
      evidence_missing: 'Hold. Exact-attempt job inventory was incomplete or inconsistent; no repair or retry authority exists.',
    }[result.state] ?? '';

    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Chief GitHub failure classifier\n\n' +
      '`' + JSON.stringify(result) + '`\n\n' + next +
      '\nA recurrence family groups evidence shape only; it does not establish a shared root cause.\nThis lane is read-only and cannot retry, deploy, merge, pay, publish, or fulfill.\n');
  } catch {
    console.error('CHIEF_FAILURE_CLASSIFIER_EVIDENCE_UNCONFIRMED');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
