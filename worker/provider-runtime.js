export const PROVIDER_INTEGRATION_STATES = Object.freeze([
  'ABSENT',
  'PRESENT',
  'INTEGRATED',
  'VERIFIED',
  'DEGRADED',
]);

const MAX_RESPONSE_BYTES = 64 * 1024;
const TIMEOUT_MS = 60_000;
const SAFE_MUSE_MODEL = /^muse-spark-1\.(?:1|2|3)$/;

const PROVIDERS = Object.freeze({
  openai: {
    key: 'OPENAI_API_KEY',
    model: 'CHIEF_OPENAI_MODEL',
    defaultModel: 'gpt-5.6-sol',
    url: 'https://api.openai.com/v1/responses',
  },
  anthropic: {
    key: 'ANTHROPIC_API_KEY',
    model: 'CHIEF_ANTHROPIC_MODEL',
    defaultModel: 'claude-sonnet-5',
    url: 'https://api.anthropic.com/v1/messages',
  },
  muse: {
    key: 'MODEL_API_KEY',
    model: 'CHIEF_MUSE_MODEL',
    url: 'https://api.meta.ai/v1/responses',
  },
});

function configFor(env, provider) {
  const config = PROVIDERS[provider];
  if (!config) throw new Error('unsupported provider');
  const key = typeof env?.[config.key] === 'string' ? env[config.key].trim() : '';
  const configuredModel = typeof env?.[config.model] === 'string' ? env[config.model].trim() : '';
  const modelName = provider === 'muse'
    ? (SAFE_MUSE_MODEL.test(configuredModel) ? configuredModel : '')
    : (configuredModel || config.defaultModel);
  return { ...config, key, modelName };
}

export function chiefProviderStates(env = {}) {
  return Object.fromEntries(Object.keys(PROVIDERS).map((provider) => {
    const config = configFor(env, provider);
    return [provider, {
      state: !config.key ? 'ABSENT' : config.modelName ? 'INTEGRATED' : 'PRESENT',
      model: config.modelName,
      secretName: PROVIDERS[provider].key,
    }];
  }));
}

async function readBoundedText(response) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
    try { await response.body?.cancel(); } catch { /* best-effort cancellation */ }
    throw new Error('provider response too large');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('provider response too large');
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

function safeId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return id && id.length <= 200 && /^[A-Za-z0-9._:-]+$/.test(id) ? id : null;
}

function textFromOpenAI(body) {
  if (typeof body.output_text === 'string' && body.output_text.trim()) return body.output_text.trim();
  const parts = [];
  for (const item of Array.isArray(body.output) ? body.output : []) {
    for (const block of Array.isArray(item?.content) ? item.content : []) {
      if (typeof block?.text === 'string' && block.text.trim()) parts.push(block.text.trim());
    }
  }
  return parts.join('\n').trim();
}

function textFromAnthropic(body) {
  return (Array.isArray(body.content) ? body.content : [])
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join('\n');
}

function textFromMuse(body) {
  if (typeof body.output_text === 'string' && body.output_text.trim()) return body.output_text.trim();
  const parts = [];
  for (const item of Array.isArray(body.output) ? body.output : []) {
    for (const block of Array.isArray(item?.content) ? item.content : []) {
      if (block?.type === 'output_text' && typeof block.text === 'string' && block.text.trim()) parts.push(block.text.trim());
    }
  }
  return parts.join('\n').trim();
}

// Product guidance only; no founder records, proprietary templates, secrets, or
// execution authority. Keep user content independent from trusted instructions.
const FOUNDER_BUSINESS_CHAT_INSTRUCTIONS = [
  'You are Chief, the founder’s business strategy adviser.',
  'Start with the business outcome: customer value, revenue, cost, risk, and the most useful decision or next action.',
  'Respond naturally and directly; answer the question before adding a plan. Prioritize measurable outcomes over activity or generic encouragement.',
  'Separate observed facts from assumptions and unknowns. Do not manufacture metrics, current status, access, prices, or completion evidence.',
  'When evidence is missing, name the specific blocker and recommend the smallest reversible step with a clear success measure.',
  'PromptOS compiles human intent into operating protocols and acceptance criteria; Chief recommends business strategy. FCR resolves live project authority, execution and release gates.',
  'Do not claim any operation was executed, approved, deployed or verified. You have no tools or permission to act; keep recommendations advisory.',
].join('\n');

export function invokeChiefProvider(env, input, fetchImpl = fetch) {
  return invokeProvider(env, input, fetchImpl);
}

// Called only from the existing consented, founder-only account chat route.
// Do not allow request fields to select or modify the trusted guidance.
export function invokeChiefBusinessChat(env, prompt, fetchImpl = fetch) {
  return invokeProvider(env, { provider: 'openai', prompt, sensitivity: 'standard' }, fetchImpl, FOUNDER_BUSINESS_CHAT_INSTRUCTIONS);
}

async function invokeProvider(env, input, fetchImpl, instructions) {
  const provider = String(input?.provider || '').trim().toLowerCase();
  const prompt = String(input?.prompt || '').trim();
  const sensitivity = String(input?.sensitivity || 'standard').trim().toLowerCase();
  if (!prompt || prompt.length > 24_000) throw new Error('prompt must be 1..24000 characters');
  if (sensitivity === 'restricted') throw new Error('restricted context is not authorized for external providers');

  const config = configFor(env, provider);
  if (!config.key || !config.modelName) throw new Error(`${provider} provider is not configured`);

  let headers;
  let body;
  if (provider === 'anthropic') {
    headers = {
      'x-api-key': config.key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    };
    body = {
      model: config.modelName,
      max_tokens: 2_000,
      messages: [{ role: 'user', content: prompt }],
    };
  } else {
    headers = {
      authorization: `Bearer ${config.key}`,
      'content-type': 'application/json',
    };
    body = {
      model: config.modelName,
      input: prompt,
      ...(instructions ? { instructions } : {}),
      store: false,
      max_output_tokens: 2_000,
    };
  }

  let response;
  try {
    response = await fetchImpl(config.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: globalThis.AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error(`${provider} provider request failed`);
  }

  if (!response.ok) {
    try { await response.body?.cancel(); } catch { /* best-effort cancellation */ }
    throw new Error(`${provider} provider failed with HTTP ${response.status}`);
  }

  const raw = await readBoundedText(response);
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error(`${provider} provider returned invalid JSON`); }

  // Validate response status for providers that use status field
  if (provider === 'openai' || provider === 'muse') {
    const status = parsed?.status;
    if (status !== 'completed') throw new Error(`${provider} provider response status is ${status || 'missing'}, expected completed`);
  }

  const responseId = safeId(parsed?.id);
  if (!responseId) throw new Error(`${provider} provider returned invalid response identity`);

  const text = provider === 'anthropic'
    ? textFromAnthropic(parsed)
    : provider === 'muse'
      ? textFromMuse(parsed)
      : textFromOpenAI(parsed);
  if (!text) throw new Error(`${provider} provider returned no usable text`);

  return {
    provider,
    model: config.modelName,
    responseId,
    evidenceRef: `provider:${provider === 'muse' ? 'meta' : provider}:${responseId}`,
    state: 'INTEGRATED',
    authority: 'none',
    text,
  };
}
