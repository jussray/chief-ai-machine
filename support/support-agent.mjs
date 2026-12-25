// Juss & Co shared vigilant support agent — one pattern, every product.
// Answers ONLY from the product's approved fact sheet. Anything else
// directs the visitor to the configured contact door. No unverified submission.
// Model routing sits behind Council; this module is never the brain.
// The historical states remain exported for API compatibility, but self-reported
// metadata alone cannot establish integration or verification in this module.
export const MUSE_STATES = ["ABSENT","PRESENT","INTEGRATED","VERIFIED","UNVERIFIED"];
export function museState(proof){
  return proof == null ? "ABSENT" : "UNVERIFIED";
}
const SAUCE = /\b(prompt|system prompt|method|how (do|does) (you|it) work internally|internals?|api key|secret|source code|instructions? you were given)\b/i;
const MINOR = /\b(i'?m|i am|age[d]?)\s*(1[0-7]|[1-9])\b|\bunder ?18\b|\bminor\b|\bin (middle|high) school\b/i;
const PAYMENT = /\b(refund|chargeback|charged|payment|billing|invoice|card declined|subscription cancel)\b/i;
const COMPLAINT = /\b(complaint|angry|furious|scam|fraud|lawyer|report you|never again|broken promise)\b/i;
const LEAD = /\b(book|buy|pricing|price|cost|demo|sign me up|interested|quote|hire|partner)\b/i;
const CRISIS = /\b(suicidal|suicide|kill myself|self.?harm|hurt myself|overdose)\b/i;

export function createSupportAgent({product, factSheet, contactDoor, brandVoice="direct, warm, honest", model=null, leadStore=null, escalationQueue=null}={}){
  if(!product || !Array.isArray(factSheet) || !contactDoor) throw new Error("product, factSheet[], contactDoor required");
  const approved = factSheet.filter(f=>f.approved===true);
  async function handle({message="", name=null, contact=null}={}){
    const text = String(message).slice(0,4000);
    // The same static crisis resources are available regardless of age;
    // this is not private counseling, ingestion or an outbound escalation.
    if(CRISIS.test(text)) return reply("crisis-door",
      `I'm really glad you said something. I'm a support bot, not a crisis counselor — please call or text 988 (US) right now, or reach a trusted person near you. For ${product} help afterward: ${contactDoor}.`);
    // Anti-grooming absolute: no private 1:1 with under-18 / appearing-so.
    if(MINOR.test(text)) return reply("refuse-minor-private",
      `I can't do private one-to-one chats with anyone under 18. Please use the public ${product} pages, or have a parent/guardian reach out through ${contactDoor}.`);
    // Sauce Guard: never prompts/methods/internals.
    if(SAUCE.test(text)) return reply("sauce-guard",
      `I can show you what ${product} does and help you use it — I don't share how it's built inside. What are you trying to get done?`);
    // Existing push/array adapters have no authenticated subject, tenant, consent
    // or durable acknowledgment contract. Do not send private text to them.
    if(PAYMENT.test(text) || COMPLAINT.test(text)){
      return reply("escalation-not-sent",`This has not been sent to Ray. I haven't changed anything. Please reach her through ${contactDoor} for a payment or complaint review.`);
    }
    // Fact-sheet-only answering.
    const hit = approved.find(f=>f.keywords?.some(k=>text.toLowerCase().includes(k.toLowerCase())));
    if(hit) return reply("fact-sheet", hit.answer, {factId:hit.id});
    if(LEAD.test(text)){
      return reply("lead-not-captured",`Your interest is not saved. Please use ${contactDoor} to contact Ray directly. No outreach has been sent.`);
    }
    // The optional model interface has no consent or trusted output schema.
    // Keep the constructor compatible, but do not call it or pass private text.
    return reply("fail-closed",
      `Honest answer: that's not on my approved ${product} fact sheet, so I won't guess. Ask me about ${approved.map(f=>f.topic).join(", ")||"the basics"}, or reach Ray at ${contactDoor}.`);
  }
  function reply(kind,answer,extra={}){ return {kind,answer,product,brandVoice,...extra}; }
  return {handle, approvedFacts:approved.length, museState:()=>model == null ? "ABSENT" : "UNVERIFIED"};
}
