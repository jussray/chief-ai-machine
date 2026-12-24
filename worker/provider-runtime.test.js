import { describe, expect, it, vi } from 'vitest';
import {
  chiefProviderStates,
  invokeChiefProvider,
} from './provider-runtime.js';

const jsonResponse = (body) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { 'content-type': 'application/json' },
});

describe('Chief provider runtime', () => {
  it('reports provider integration without exposing secret values', () => {
    const states = chiefProviderStates({
      OPENAI_API_KEY: 'openai-secret-value',
      ANTHROPIC_API_KEY: 'anthropic-secret-value',
      MODEL_API_KEY: 'muse-secret-value',
      CHIEF_MUSE_MODEL: 'muse-spark-1.3',
    });
    expect(states.openai.state).toBe('INTEGRATED');
    expect(states.anthropic.state).toBe('INTEGRATED');
    expect(states.muse.state).toBe('INTEGRATED');
    expect(JSON.stringify(states)).not.toContain('secret-value');
  });

  it('invokes OpenAI and records model plus provider identity', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      expect(String(url)).toBe('https://api.openai.com/v1/responses');
      expect(init.headers.authorization).toBe('Bearer openai-key');
      expect(String(init.body)).not.toContain('openai-key');
      return jsonResponse({ id: 'resp_openai_1', status: 'completed', output_text: 'OpenAI result' });
    });
    const result = await invokeChiefProvider({ OPENAI_API_KEY: 'openai-key' }, {
      provider: 'openai',
      prompt: 'Challenge this architecture.',
    }, fetchMock);
    expect(result).toMatchObject({
      provider: 'openai',
      model: 'gpt-5.6-sol',
      evidenceRef: 'provider:openai:resp_openai_1',
      authority: 'none',
      text: 'OpenAI result',
    });
  });

  it('invokes Anthropic without serializing its key', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
      expect(init.headers['x-api-key']).toBe('anthropic-key');
      expect(String(init.body)).not.toContain('anthropic-key');
      return jsonResponse({
        id: 'msg_claude_1',
        type: 'message',
        role: 'assistant',
        content: [{ type: 'text', text: 'Claude result' }],
      });
    });
    const result = await invokeChiefProvider({ ANTHROPIC_API_KEY: 'anthropic-key' }, {
      provider: 'anthropic',
      prompt: 'Find the weakest assumption.',
    }, fetchMock);
    expect(result.evidenceRef).toBe('provider:anthropic:msg_claude_1');
    expect(result.model).toBe('claude-sonnet-5');
  });

  it.each([undefined, '', ' ', 'muse-spark-1.4', 'other-model', 'muse-spark-1.3/extra'])('requires an explicit approved Muse model (%s)', async (model) => {
    const env = { MODEL_API_KEY: 'muse-fixture', ...(model === undefined ? {} : { CHIEF_MUSE_MODEL: model }) };
    const fetchMock = vi.fn(async () => jsonResponse({ id: 'unexpected', status: 'completed', output_text: 'unexpected' }));
    expect(chiefProviderStates(env).muse).toMatchObject({ state: 'PRESENT', model: '' });
    await expect(invokeChiefProvider(env, { provider: 'muse', prompt: 'Synthetic' }, fetchMock)).rejects.toThrow(/not configured/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['muse-spark-1.1', 'muse-spark-1.2', 'muse-spark-1.3'])('uses only the approved configured Muse model %s', async (model) => {
    const env = { MODEL_API_KEY: 'muse-fixture', CHIEF_MUSE_MODEL: model };
    const fetchMock = vi.fn(async (url, init) => {
      expect(String(url)).toBe('https://api.meta.ai/v1/responses');
      expect(JSON.parse(init.body)).toMatchObject({ model, store: false });
      return jsonResponse({ id: 'synthetic_muse_receipt', status: 'completed', output_text: 'synthetic' });
    });
    expect(chiefProviderStates(env).muse).toMatchObject({ state: 'INTEGRATED', model });
    const result = await invokeChiefProvider(env, { provider: 'muse', model: 'caller-override', prompt: 'Synthetic' }, fetchMock);
    expect(result.model).toBe(model);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(invokeChiefProvider(env, { provider: 'muse', sensitivity: 'restricted', prompt: 'Synthetic' }, fetchMock)).rejects.toThrow(/restricted context/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('invokes Muse and rejects restricted context', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({
      id: 'resp_muse_1',
      status: 'completed',
      output_text: 'Muse result',
    }));
    const result = await invokeChiefProvider({ MODEL_API_KEY: 'muse-key', CHIEF_MUSE_MODEL: 'muse-spark-1.3' }, {
      provider: 'muse',
      prompt: 'Challenge provider drift.',
    }, fetchMock);
    expect(result.evidenceRef).toBe('provider:meta:resp_muse_1');
    await expect(invokeChiefProvider({ MODEL_API_KEY: 'muse-key', CHIEF_MUSE_MODEL: 'muse-spark-1.3' }, {
      provider: 'muse',
      prompt: 'private',
      sensitivity: 'restricted',
    }, fetchMock)).rejects.toThrow(/restricted context/);
  });
});
