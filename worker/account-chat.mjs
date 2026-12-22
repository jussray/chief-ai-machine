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

const sendIcon = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const motionDot = '<span class="chief-chat-dot" aria-hidden="true"><i><svg viewBox="0 0 44 44" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l8 8 9-15 9 15 8-8-5 20H10L5 13zm5 24h24"/></svg></i></span>';
const form = '<form class="chief-text-form" method="post" action="/account/chat/ask" autocomplete="off">' +
  '<div class="chief-text-glass"><label class="chief-chat-sr" for="chief-message">Your message</label>' +
  '<textarea id="chief-message" name="prompt" rows="2" placeholder="Message Chief…" maxlength="1600" required></textarea>' +
  '<button class="chief-text-send" type="submit" aria-label="Send message">' + sendIcon + '</button></div>' +
  '<label class="chief-text-consent"><input type="checkbox" name="provider_opt_in" value="yes" required> Send this message to OpenAI</label>' +
  '<span class="chief-chat-privacy">One exchange. No chat history saved here. Leave out sensitive details.</span></form>';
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

/** @param {{prompt?: string, text?: string, notice?: string}} [view] */
const compose = ({prompt, text, notice} = {}) => '<div class="chief-chat-layout">' +
  '<div class="chief-chat-thread" role="region" aria-label="Conversation" tabindex="0">' +
  (prompt && text ? '<div class="chief-chat-turn"><div class="chief-chat-bubble is-you"><span>You</span><p>' +
    escape(prompt) + '</p></div><article class="chief-chat-bubble is-chief" aria-labelledby="chief-reply">' +
    '<h2 id="chief-reply">' + motionDot + 'Chief’s draft reply</h2><p>' + escape(text) + '</p>' +
    '<small>Nothing was executed.</small></article></div>' :
    '<div class="chief-chat-hello">' + motionDot + '<p>What’s on your mind?</p></div>') +
  (notice ? '<p class="chief-chat-notice" role="alert">' + escape(notice) + '</p>' : '') +
  '</div>' + form + navigation + '</div>';

export const founderChatCss = `
  body.chief-account-page:has(.chief-chat-layout) {
    display:grid;grid-template-rows:auto minmax(0,1fr);height:100svh;
    padding-bottom:max(.4rem,env(safe-area-inset-bottom));
  }
  .chief-account-page:has(.chief-chat-layout) .chief-account-bar {
    margin:0;padding:.35rem .7rem;min-height:44px;gap:.25rem .7rem;
    background:#120d1cbf;backdrop-filter:blur(9px);
  }
  .chief-account-page:has(.chief-chat-layout) .chief-account-bar a {min-height:32px;display:inline-grid;align-items:center}
  .chief-account-page:has(.chief-chat-layout) .chief-scene-control {font-size:.75rem}
  .chief-account-page main:has(.chief-chat-layout) {
    display:flex; flex-direction:column; max-width:47rem; width:100%;min-height:0;
    margin-inline:auto; padding:clamp(.5rem,2svh,1.45rem) 0 0;
    border:0; background:transparent; backdrop-filter:none;
  }
  .chief-account-page main:has(.chief-chat-layout)>h1 {
    font:600 clamp(1.65rem,4vw,2.65rem)/1.1 Georgia,serif; letter-spacing:-.03em;
    margin:0 .25rem .55rem; text-shadow:0 3px 15px #05060e;
  }
  .chief-chat-layout {flex:1;min-height:0;display:grid;grid-template-rows:minmax(8rem,1fr) auto auto;gap:.5rem}
  .chief-chat-thread {min-height:0;overflow-y:auto;
    scrollbar-width:thin;scrollbar-color:#efbd70a3 #09091366;overscroll-behavior:contain;
    padding:.65rem .55rem 1rem;scrollbar-gutter:stable;outline-offset:3px;border-radius:18px}
  .chief-chat-hello {display:flex;align-items:center;gap:.7rem;margin:.2rem 0}
  .chief-chat-layout .chief-chat-hello p {margin:0;color:#fff3de;text-shadow:0 2px 9px #050309,0 1px 3px #050309;font-size:1.08rem}
  .chief-chat-turn {display:grid;justify-items:start;gap:1rem}
  .chief-chat-layout .chief-chat-bubble {width:fit-content;max-width:min(92%,37rem);padding:.78rem 1rem;
    border-radius:21px 21px 21px 7px;color:#fff8ef;background:#131522e8;
    border:1px solid #f2c78065;box-shadow:0 12px 28px #05040955,inset 0 1px #ffe4ba29;
    backdrop-filter:blur(9px);overflow-wrap:anywhere}
  .chief-chat-layout .chief-chat-bubble.is-you {justify-self:end;background:#392c43ea;
    border-radius:21px 21px 7px 21px;border-color:#eba5dc5c}
  .chief-chat-bubble h2,.chief-chat-bubble span:not(.chief-chat-dot),.chief-chat-bubble small {
    font-size:.74rem;line-height:1.3;color:#f9dfb9;margin:0}
  .chief-chat-bubble h2 {display:flex;align-items:center;gap:.6rem}
  .chief-chat-layout .chief-chat-bubble p {margin:.38rem 0;color:#fff8ef;white-space:pre-wrap}
  .chief-chat-dot {position:relative;display:inline-grid;place-items:center;flex:none;width:1.4rem;height:1.4rem;
    border:1px solid #ffe2a787;border-radius:999px;background:#150f23;box-shadow:0 0 10px #f2ae5577}
  .chief-chat-dot i {display:grid;place-items:center;color:#ffe1a8;filter:drop-shadow(0 0 4px #ffbd6a99)}
  .is-chief .chief-chat-dot i {animation:chief-message-glow 840ms ease-out}
  @keyframes chief-message-glow {0%{transform:scale(.62);opacity:.5}45%{transform:scale(1.28)}100%{transform:scale(1);opacity:1}}
  .chief-chat-layout .chief-text-form {display:grid;margin:0;gap:.38rem;padding:.3rem .2rem}
  .chief-text-glass {display:flex;align-items:end;gap:.25rem;padding:.42rem;
    border:1px solid #f2c7808c;border-radius:25px;background:#161320ed;
    box-shadow:0 12px 35px #0b09146f,inset 0 1px #fff4d13d;backdrop-filter:blur(13px)}
  .chief-chat-layout .chief-text-glass textarea {width:100%;min-width:0;min-height:2.9rem;max-height:8rem;resize:vertical;
    margin:0;padding:.63rem .68rem;border:0;background:none;color:#fff7e8;font-size:1rem;outline-offset:-2px}
  .chief-text-glass textarea::placeholder {color:#d8cbd8}
  .chief-chat-layout button.chief-text-send {display:grid;place-items:center;min-width:44px;width:44px;height:44px;
    border-radius:50%;padding:0;margin:0;color:#211421;background:linear-gradient(155deg,#ffebbd,#dca765);
    border:1px solid #ffe5ad;box-shadow:inset 0 1px #fff7dc,0 4px 13px #0b080866}
  .chief-chat-layout .chief-text-consent {display:flex;align-items:center;gap:.5rem;min-height:26px;
    color:#fff1d9;font-size:.82rem;text-shadow:0 1px 5px #08050d}
  .chief-chat-layout input[type=checkbox] {inline-size:1.08rem;block-size:1.08rem;accent-color:var(--primary);margin:0}
  .chief-chat-privacy {font-size:.73rem;color:#f0e3e9;text-shadow:0 1px 5px #08050d}
  .chief-chat-layout .chief-chat-nav {display:flex;justify-content:flex-start;align-items:center;gap:.5rem;flex-wrap:wrap;
    padding:.15rem .2rem max(.2rem,env(safe-area-inset-bottom))}
  .chief-chat-layout .chief-chat-nav a,.chief-chat-layout .chief-chat-nav button {
    display:inline-flex;align-items:center;min-height:44px;padding:.35rem .75rem;margin:0;width:auto;
    text-decoration:none;font-size:.8rem;border-radius:999px;color:#fff1d9;border:1px solid #f2c78065;
    background:#1c1526e8;box-shadow:inset 0 1px #ffe4ba25;backdrop-filter:blur(8px)}
  .chief-chat-nav form {margin:0}
  .chief-chat-notice {width:fit-content;padding:.5rem .7rem;border-radius:12px;color:#fff3de;background:#2b1c26}
  .chief-chat-sr {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  @media (max-height:480px) {
    body.chief-account-page:has(.chief-chat-layout) {height:auto;grid-template-rows:auto 1fr}
    .chief-chat-thread {max-height:45vh}
  }
  @media (prefers-reduced-motion:reduce) {.is-chief .chief-chat-dot i {animation:none}}
  @media (prefers-reduced-transparency:reduce) {
    .chief-chat-layout .chief-chat-bubble,.chief-text-glass,.chief-chat-layout .chief-chat-nav a,.chief-chat-layout .chief-chat-nav button {
      background:#171522;backdrop-filter:none}
  }
`;

export async function founderChatPage(path, request, env, fetchImpl) {
  if (path === '/account/chat') return { title: 'Chat with Chief', body: compose() };
  const input = await readPrompt(request);
  if (input.status) return { status: input.status, title: 'Message not sent', body: compose({notice: 'Your message was not sent. Check it and try again.'}) };
  try {
    const result = await invokeChiefProvider(env, {
      provider: 'openai', prompt: input.prompt, sensitivity: 'standard',
    }, fetchImpl);
    return { title: 'Chat with Chief', body: compose({prompt: input.prompt, text: result.text}) };
  } catch {
    return { status: 503, title: 'Chief could not answer', body: compose({notice: 'No answer came back. Nothing was saved. Try again.'}) };
  }
}
