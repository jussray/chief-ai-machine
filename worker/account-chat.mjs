/* global TextDecoder, URLSearchParams */
// Founder pilot only. Reuse the existing server provider; never grant execution
// authority or pass the session, workspace data, or a provider key to the page.
import { invokeChiefProvider } from './provider-runtime.js';

const MAX_FORM_BYTES = 8192;
const MAX_PROMPT = 1600;
const escape = (value) => String(value).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function founderChatAvailable(env) {
  return env?.CHIEF_FOUNDER_CHAT_ENABLED === 'true' &&
    env?.CHIEF_PROVIDER_RUNTIME_ENABLED === 'true' &&
    typeof env?.OPENAI_API_KEY === 'string' && env.OPENAI_API_KEY.trim().length > 0;
}

const form = '<section aria-labelledby="chief-composer"><h2 id="chief-composer">Start a conversation</h2>' +
  '<p>Ask for a draft, a second opinion, or a next step. Chief cannot act or approve for you.</p>' +
  '<form method="post" action="/account/chat/ask" autocomplete="off">' +
  '<label for="chief-message">Your message</label><textarea id="chief-message" name="prompt" maxlength="1600" required></textarea>' +
  '<label><input type="checkbox" name="provider_opt_in" value="yes" required> Send this message to OpenAI. Do not include confidential information.</label>' +
  '<button type="submit">Ask Chief</button></form>' +
  '<p>This pilot shows one exchange at a time. Chief does not save chat history here.</p></section>';
const navigation = '<nav class="chief-chat-nav" aria-label="Chief account"><a href="/workspace">Business dashboard</a>' +
  '<form method="post" action="/account/logout"><button type="submit">Sign out</button></form></nav>';

async function readPrompt(request) {
  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return { status: 415 };
  const declared = request.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_FORM_BYTES)) return { status: 413 };
  if (!request.body) return { status: 400 };
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, raw = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FORM_BYTES) {
        await reader.cancel().catch(() => {});
        return { status: 413 };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch {
    return { status: 400 };
  } finally {
    reader.releaseLock();
  }
  const data = new URLSearchParams(raw);
  if ([...data.keys()].length !== 2 || data.getAll('prompt').length !== 1 ||
      data.getAll('provider_opt_in').length !== 1 || data.get('provider_opt_in') !== 'yes') return { status: 400 };
  const prompt = data.get('prompt').trim();
  return prompt && prompt.length <= MAX_PROMPT ? { prompt } : { status: 400 };
}

const compose = (reply = '') => '<div class="chief-chat-layout">' +
  '<p class="chief-chat-kicker">Chief Intelligence · Private Founder Studio</p>' +
  reply + form + navigation + '</div>';

export const founderChatCss = `
  .chief-account-page main:has(.chief-chat-layout) {
    max-width:47rem; margin-inline:auto; padding:clamp(1rem,5svh,3.5rem) 0 0;
    border:0; background:transparent; backdrop-filter:none;
  }
  .chief-account-page main:has(.chief-chat-layout)>h1 {
    font:600 clamp(2.25rem,6.5vw,4.7rem)/.98 Georgia,serif; letter-spacing:-.04em;
    margin:0 .25rem .6rem; text-shadow:0 3px 20px #05060e;
  }
  .chief-chat-kicker { color:#ffe1ad; text-transform:uppercase; letter-spacing:.13em;
    font-size:.72rem; font-weight:750; margin:.25rem .3rem .95rem;
    text-shadow:0 2px 10px #070811; }
  .chief-chat-layout section {padding:clamp(14px,3vw,24px);border:1px solid #efbd706a;
    border-top-color:#efbd70b3;border-radius:clamp(16px,4vw,27px);
    background:linear-gradient(155deg,#171322da,#111523d9 64%,#211822e8);
    backdrop-filter:blur(10px);box-shadow:0 18px 46px #04061282,inset 0 1px #efbd703f; }
  .chief-chat-layout section h2 {margin-top:0}
  .chief-chat-layout section p:last-child {margin-bottom:0}
  .chief-chat-layout nav {padding:.85rem .4rem}
  .chief-chat-layout section h2,.chief-chat-layout article h2 {font-size:1.08rem;color:#ffe0ad}
  .chief-chat-layout textarea {min-height:clamp(7rem,17svh,10rem);resize:vertical;background:#111522eb}
  .chief-chat-layout input[type=checkbox] {accent-color:var(--primary);margin-inline-end:.45rem}
  .chief-chat-layout article {background:#152133d0;border:1px solid #9cabc638;
    border-inline-start:3px solid #efbd70;border-radius:8px 16px 16px 8px;
    padding:.75rem 1rem;margin-bottom:1.3rem}
  .chief-chat-nav {display:flex;justify-content:space-between;align-items:center;gap:.65rem;flex-wrap:wrap}
  .chief-chat-nav button {width:auto;background:transparent;color:var(--primary);border:1px solid var(--border-2);margin:0}
  @media (prefers-reduced-transparency:reduce) {
    .chief-chat-layout section,.chief-chat-layout article {background:#151622;backdrop-filter:none}
  }
`;

export async function founderChatPage(path, request, env, fetchImpl) {
  if (path === '/account/chat') return { title: 'Chat with Chief', body: compose() };
  const input = await readPrompt(request);
  if (input.status) return { status: input.status, title: 'Message not sent', body: compose() };
  try {
    const result = await invokeChiefProvider(env, {
      provider: 'openai', prompt: input.prompt, sensitivity: 'standard',
    }, fetchImpl);
    return { title: 'Chat with Chief', body:compose(
      '<article aria-labelledby="chief-reply"><h2 id="chief-reply">Chief’s draft reply</h2>' +
      '<p>Review it before acting. Nothing was executed.</p><p style="white-space:pre-wrap;overflow-wrap:anywhere">' +
      escape(result.text) + '</p></article>') };
  } catch {
    return { status: 503, title: 'Chief could not answer', body: compose('<p>The provider did not return an answer. No substitute response was generated.</p>') };
  }
}
