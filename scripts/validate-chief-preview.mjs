import { pathToFileURL } from 'node:url';

const SHA_PATTERN = /^[a-f0-9]{40}$/;
const CHIEF_PREVIEW_HOST = /^[a-f0-9]{8}-chief-ai\.mcgill-raylene\.workers\.dev$/;
const VERSION_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// Immutable version origins are always constructed from this allowlisted
// suffix plus a validated Version ID prefix — never from summary URL text.
const CHIEF_PREVIEW_SUFFIX = '-chief-ai.mcgill-raylene.workers.dev';

function trustedChecks(data, expectedSha, cloudflareAppId) {
  if (!SHA_PATTERN.test(expectedSha || '') || !Number.isSafeInteger(cloudflareAppId) || cloudflareAppId < 1) {
    throw new Error('Invalid exact-head proof inputs');
  }
  if (!data || !Array.isArray(data.check_runs)) {
    throw new Error('Invalid Cloudflare check response');
  }
  const matches = data.check_runs.filter((check) => (
    check?.name === 'Workers Builds: chief-ai'
    && check.head_sha === expectedSha
    && check.app?.id === cloudflareAppId
    && check.status === 'completed'
    && check.conclusion === 'success'
  ));
  if (matches.length === 0) throw new Error('Missing trusted exact-head Cloudflare build');
  return matches;
}

// Parse one trusted check summary into its bound identity. Branch builds
// carry a Preview URL receipt; production-branch (main) builds carry only a
// Version ID receipt, from which the immutable origin is derived. A check
// with neither receipt, duplicated receipts, a malformed Version ID, or a
// Version ID disagreeing with its Preview URL host is rejected.
function checkIdentity(check) {
  const summary = check.output?.summary;
  if (typeof summary !== 'string') throw new Error('Missing Cloudflare preview receipt');

  const previewReceipts = [...summary.matchAll(/^Preview URL:[ \t]*(\S+)[ \t]*$/gm)];
  if (previewReceipts.length > 1) throw new Error('Ambiguous Cloudflare preview receipt');
  const versionReceipts = [...summary.matchAll(/^Version ID:[ \t]*([0-9a-f-]+)[ \t]*$/gim)];
  if (versionReceipts.length > 1) throw new Error('Ambiguous Cloudflare Version ID');

  let versionId = null;
  if (versionReceipts.length === 1) {
    versionId = versionReceipts[0][1].toLowerCase();
    if (!VERSION_ID_PATTERN.test(versionId)) {
      throw new Error('Malformed Cloudflare Version ID');
    }
  }

  if (previewReceipts.length === 1) {
    const raw = previewReceipts[0][1];
    let preview;
    try {
      preview = new URL(raw);
    } catch {
      throw new Error('Invalid Cloudflare preview URL');
    }
    if (preview.protocol !== 'https:'
      || preview.username
      || preview.password
      || preview.port
      || preview.search
      || preview.hash
      || preview.pathname !== '/'
      || !CHIEF_PREVIEW_HOST.test(preview.hostname)
      || (raw !== preview.origin && raw !== `${preview.origin}/`)) {
      throw new Error('Untrusted Cloudflare preview origin');
    }
    if (versionId && versionId.slice(0, 8) !== preview.hostname.slice(0, 8)) {
      throw new Error('Cloudflare version is not bound to the verified preview');
    }
    return { origin: preview.origin, versionId };
  }

  if (versionId) {
    return { origin: `https://${versionId.slice(0, 8)}${CHIEF_PREVIEW_SUFFIX}`, versionId };
  }

  throw new Error('Missing Cloudflare preview receipt');
}

// Only accept a completed exact-head check from the installed Cloudflare app.
// Never use untrusted check text as an HTTP destination with Access credentials.
export function selectTrustedChiefPreview(data, expectedSha, cloudflareAppId = 85455) {
  const identities = trustedChecks(data, expectedSha, cloudflareAppId).map(checkIdentity);
  const origins = new Set(identities.map((identity) => identity.origin));
  if (origins.size !== 1) throw new Error('Conflicting exact-head Cloudflare preview origins');
  return identities[0].origin;
}

// Version promotion must be bound to the same trusted preview identity.
// A matching check name or an unvalidated provider summary is not authority.
export function selectTrustedChiefVersion(data, expectedSha, cloudflareAppId = 85455) {
  const identities = trustedChecks(data, expectedSha, cloudflareAppId).map(checkIdentity);
  const origins = new Set(identities.map((identity) => identity.origin));
  if (origins.size !== 1) throw new Error('Conflicting exact-head Cloudflare preview origins');
  const ids = identities.map((identity) => {
    if (!identity.versionId) throw new Error('Missing trusted Cloudflare version receipt');
    return identity.versionId;
  });
  if (new Set(ids).size !== 1) throw new Error('Conflicting Cloudflare Version IDs');
  return ids[0];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let raw = '';
    for await (const chunk of process.stdin) raw += chunk;
    const expectedSha = process.env.EXPECTED_HEAD_SHA;
    const appId = Number(process.env.CLOUDFLARE_CHECK_APP_ID);
    const mode = process.argv[2] || 'preview';
    if (mode !== 'preview' && mode !== 'version') throw new Error('Unsupported proof mode');
    const data = JSON.parse(raw);
    process.stdout.write(mode === 'version'
      ? selectTrustedChiefVersion(data, expectedSha, appId)
      : selectTrustedChiefPreview(data, expectedSha, appId));
  } catch {
    // Do not echo an untrusted URL, response body, token or authorization header.
    process.stderr.write('Trusted exact-head Chief preview is unavailable.\n');
    process.exitCode = 1;
  }
}
