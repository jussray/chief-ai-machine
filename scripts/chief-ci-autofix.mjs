import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const repo = 'jussray/chief-ai-machine';
const source = '.github/workflows/quality-gate.yml';
const sha = /^[a-f0-9]{40}$/;
const id = value => Number.isSafeInteger(value) && value > 0;

export function eligible(run, main) {
  return id(run?.id) && run.event === 'push' && run.head_branch === 'main' &&
    run.head_repository?.full_name === repo && run.repository?.full_name === repo &&
    run.path === source && run.status === 'completed' && run.conclusion === 'failure' &&
    run.run_attempt === 1 && sha.test(main ?? '') && run.head_sha === main;
}

export function inspectJobs(page) {
  const { total_count: count, jobs } = page ?? {};
  if (!Array.isArray(jobs) || !id(count) || jobs.length !== count ||
      jobs.some(job => !id(job?.id) || job.status !== 'completed' || !Array.isArray(job.steps))) {
    return 'evidence_missing';
  }
  const failed = jobs.filter(job => job.conclusion === 'failure');
  if (!failed.length) return 'evidence_missing';
  return failed.every(job => job.steps.length === 0) ? 'retry_startup_once' : 'code_review';
}

export async function runLane(event, api) {
  const run = event?.workflow_run;
  if (event?.action !== 'completed' || !eligible(run, run?.head_sha)) return { state: 'out_of_scope' };
  const base = '/repos/' + repo;
  const route = base + '/actions/runs/' + run.id;
  const branch = base + '/git/ref/heads/main';
  const currentMain = async () => (await api(branch)).object?.sha;
  const latest = await api(route);
  if (latest.id !== run.id || latest.head_sha !== run.head_sha ||
      !eligible(latest, await currentMain())) return { state: 'stale_or_superseded' };
  const classification = inspectJobs(await api(route + '/attempts/1/jobs?per_page=100'));
  const receipt = { runId: run.id, exactHead: run.head_sha, attempt: 1 };
  if (classification !== 'retry_startup_once') return { ...receipt, state: classification };
  // Re-read after job inspection. Never act on an already retried or superseded run.
  const confirmed = await api(route);
  if (confirmed.id !== run.id || confirmed.head_sha !== run.head_sha ||
      !eligible(confirmed, await currentMain())) return { ...receipt, state: 'stale_or_superseded' };
  await api(route + '/rerun-failed-jobs', 'POST');
  return { ...receipt, state: 'retry_requested_awaiting_ci' };
}

async function main() {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const result = await runLane(event, async (path, method = 'GET') => {
      const response = await fetch('https://api.github.com' + path, {
        method, redirect: 'error', signal: globalThis.AbortSignal.timeout(15000),
        headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' }
      });
      if (method === 'POST') {
        if (response.status !== 201) throw Error('retry_not_accepted');
        return;
      }
      if (!response.ok) throw Error('metadata_unavailable');
      return response.json();
    });
    const next = result.state === 'code_review' ? ' Route to the existing Reds Implant / Agent Merge lane; do not change protected files or retry a code failure.' : '';
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Chief GitHub autofix\n\n' +
      '\x60' + JSON.stringify(result) + '\x60\n\n' + next +
      '\nNo deployment, checkout, provider payment, fulfillment or merge was verified by this lane.\n');
  } catch {
    console.error('CHIEF_AUTOFIX_PROVIDER_EVIDENCE_OR_RETRY_UNCONFIRMED');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
