/* global TextDecoder, URLSearchParams */
// First-party Chief workspace. No storage, provider model calls or publishing in this lane.
import { resolveFriendInput, FRIEND_MODE_RULE_VERSION } from '../src/domain/friend-mode.js';

const MAX_BYTES = 16000;
const MAX_TEXT = 3500;
const escape = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const energies = new Set(['low','medium','high']);
const steps = {
  life: ['Write one line in Notes naming what needs your attention first.', 5],
  money: ['Open Notes and list the next bill or invoice and its due date, without making a payment.', 7],
  builds: ['Open your build notes and write the one task you can finish next.', 10],
  relationship: ['Write one private sentence about what you want to say. Leave it unsent.', 5],
  noise: ['Write the one thing you need to decide next.', 5],
};

const form = '<p>Life and builds can go in the same note. Chief reads this request but does not save it, send it to a model, or contact anyone.</p>' +
  '<form method="post" action="/account/friend/resolve" autocomplete="off"><label>What’s on your mind?<textarea name="note" maxlength="3500" required></textarea></label>' +
  '<label>Energy right now<select name="energy"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>' +
  '<button>Find one move</button></form><p><a href="/workspace">Back to workspace</a></p>';

async function readForm(request) {
  const reader = request.body?.getReader();
  if (!reader) return {status:400};
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let bytes = 0, raw = '';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        try {await reader.cancel();} catch {/* keep the size rejection */}
        return {status:413};
      }
      raw += decoder.decode(value,{stream:true});
    }
    return {form:new URLSearchParams(raw + decoder.decode())};
  } catch {
    try {await reader.cancel();} catch {/* keep the validation rejection */}
    return {status:400};
  } finally {reader.releaseLock();}
}

export async function privateFriendPage(request) {
  if (request.method === 'GET') return {title:'Tell Tales',body:form};
  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get('content-type') ?? ''))
    return {status:415,title:'Invalid form',body:form};
  const input = await readForm(request);
  if (!input.form) return {status:input.status,title:'Note could not be processed',body:form};
  const entries = [...input.form.keys()];
  const note = input.form.get('note')?.trim();
  const energy = input.form.get('energy');
  if (entries.length !== 2 || !note || note.length > MAX_TEXT || !energies.has(energy))
    return {status:400,title:'Add a short note',body:form};

  const result = resolveFriendInput(note,energy);
  const [action,minutes] = steps[result.dominantDomain] ?? steps.noise;
  const areas = [result.dominantDomain,...result.competingDomains].map(escape).join(', ');
  return {title:'Your one move',body:
    '<p>Chief noticed these themes: '+areas+'. This is an inference from your note, not a verified fact.</p>'+
    '<section><h2>One small move</h2><p>'+escape(action)+'</p><small>About '+(energy==='low'?5:minutes)+' minutes. Suggestion only.</small></section>'+
    '<details><summary>How this was worked out</summary><p>Local rules ('+escape(FRIEND_MODE_RULE_VERSION)+'). No model call, save or external action.</p></details>'+form};
}
