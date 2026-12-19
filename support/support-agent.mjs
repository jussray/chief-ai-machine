// Juss & Co shared vigilant support agent — one pattern, every product.
// Answers ONLY from the product's approved fact sheet. Anything else
// escalates to Ray with a draft. Fail-closed: no model/backend => say so.
// Model routing sits behind Council; this module is never the brain.
export const MUSE_STATES = ["ABSENT","PRESENT","INTEGRATED","VERIFIED"];
export function museState(proof){
  if(!proof) return "ABSENT";
  if(proof.verifiedRequestId && proof.exactSha) return "VERIFIED"; // real request at exact SHA only
  if(proof.integrated) return "INTEGRATED";
  if(proof.present) return "PRESENT";
  return "ABSENT";
}
const SAUCE = /\b(prompt|system prompt|method|how (do|does) (you|it) work internally|internals?|api key|secret|source code|instructions? you were given)\b/i;
const MINOR = /\b(i'?m|i am|age[d]?)\s*(1[0-7]|[1-9])\b|\bunder ?18\b|\bminor\b|\bin (middle|high) school\b/i;
const PAYMENT = /\b(refund|chargeback|charged|payment|billing|invoice|card declined|subscription cancel)\b/i;
const COMPLAINT = /\b(complaint|angry|furious|scam|fraud|lawyer|report you|never again|broken promise)\b/i;
const LEAD = /\b(book|buy|pricing|price|cost|demo|sign me up|interested|quote|hire|partner)\b/i;
const CRISIS = /\b(suicid|kill myself|self.?harm|hurt myself|overdose)\b/i;

export function createSupportAgent({product, factSheet, contactDoor, brandVoice="direct, warm, honest", model=null, leadStore=null, escalationQueue=null}={}){
  if(!product || !Array.isArray(factSheet) || !contactDoor) throw new Error("product, factSheet[], contactDoor required");
  const approved = factSheet.filter(f=>f.approved===true);
  async function handle({message="", name=null, contact=null}={}){
    const text = String(message).slice(0,4000);
    // Anti-grooming absolute: no private 1:1 with under-18 / appearing-so.
    if(MINOR.test(text)) return reply("refuse-minor-private",
      `I can't do private one-to-one chats with anyone under 18. Please use the public ${product} pages, or have a parent/guardian reach out through ${contactDoor}.`);
    if(CRISIS.test(text)) return reply("crisis-door",
      `I'm really glad you said something. I'm a support bot, not a crisis counselor — please call or text 988 (US) right now, or reach a trusted person near you. For ${product} help afterward: ${contactDoor}.`);
    // Sauce Guard: never prompts/methods/internals.
    if(SAUCE.test(text)) return reply("sauce-guard",
      `I can show you what ${product} does and help you use it — I don't share how it's built inside. What are you trying to get done?`);
    if(PAYMENT.test(text) || COMPLAINT.test(text)){
      const draft = `Hi${name?" "+name:""}, thanks for flagging this — Ray is reviewing it personally and will reply here. Nothing is charged or changed without her word.`;
      await enqueue(escalationQueue,{kind:PAYMENT.test(text)?"payment":"complaint",product,message:text,name,contact,draft,status:"awaiting-ray-tap"});
      return reply("escalated",`That one's above my pay grade — I've sent it to Ray with a draft reply for her approval. She answers personally. Faster door: ${contactDoor}.`);
    }
    // Fact-sheet-only answering.
    const hit = approved.find(f=>f.keywords?.some(k=>text.toLowerCase().includes(k.toLowerCase())));
    if(hit) return reply("fact-sheet", hit.answer, {factId:hit.id});
    if(LEAD.test(text)){
      if(name && contact){
        await enqueue(leadStore,{kind:"lead",product,name,contact,intent:text,status:"awaiting-ray-tap",outreach:"none-auto"});
        return reply("lead-captured",`Got it — you're on Ray's list for ${product}. She reaches out personally; nothing auto-sends. Anything else I can answer from the fact sheet?`);
      }
      return reply("lead-ask",`Love to hear it. Drop your name and best contact and I'll put you straight on Ray's list for ${product} — she replies personally, no auto-blasts.`);
    }
    // Off-sheet: optional model may ONLY rephrase approved facts; absent => fail closed.
    if(!model) return reply("fail-closed",
      `Honest answer: that's not on my approved ${product} fact sheet, and my live model isn't connected right now, so I won't guess. Ask me about ${approved.map(f=>f.topic).join(", ")||"the basics"}, or reach Ray at ${contactDoor}.`);
    try{
      const out = await model({product,brandVoice,facts:approved,message:text,rule:"Answer only from facts; if not covered, say so."});
      if(!out) throw new Error("empty");
      return reply("model-fact-bound", String(out));
    }catch{
      return reply("fail-closed",`My live model just failed, so I won't fake an answer. Reach Ray at ${contactDoor} — she answers personally.`);
    }
  }
  function reply(kind,answer,extra={}){ return {kind,answer,product,brandVoice,...extra}; }
  async function enqueue(store,item){ if(store?.push) await store.push(item); else if(Array.isArray(store)) store.push(item); }
  return {handle, approvedFacts:approved.length, museState:()=>museState(model?.proof)};
}
