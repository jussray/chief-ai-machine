import assert from 'node:assert/strict';
import { test } from 'vitest';
import { canonicalizeRelayJcsV31, deliveryFingerprintV31, sha256HexV31 } from './federated-relay-v31.js';
import { handleFederatedRelayV31Transport } from './federated-relay-v31-transport.js';
import { handleFederatedRelayV31Runtime } from './federated-relay-v31-runtime.js';

const env = { RELAY_SUPABASE_URL: 'https://relay.invalid', RELAY_SUPABASE_SERVICE_ROLE_KEY: 'test-only' };
const uid = () => crypto.randomUUID();
function envelope(member = 'solcontinuity') {
  const repository = member === 'founder-control-room' ? 'jussray/founder-control-room' : 'jussray/solcontinuity';
  return { contract: 'juss/federated-agent-relay@v3.1', messageId: uid(), nonce: uid(),
    ordering: { chainId: uid(), logicalOperationId: uid(), sourceSequence: 0, chainPosition: 0, relation: {type:'root'} },
    source: {member, repository, branch:'main', headSha:'a'.repeat(40)},
    target: {member:'chief-ai-machine', repository:'jussray/chief-ai-machine',branch:'main',headSha:'b'.repeat(40)},
    issuedAt:'2026-01-01T00:00:00.000Z', expiresAt:'2026-01-01T00:04:00.000Z',
    disposition:'observe', subject:'test replay', payload:{contentType:'text/plain',body:'test',sha256:'c'.repeat(64)},
    contextFingerprint:'d'.repeat(64), predecessorProofCookie:'Q4R:v3.1:genesis', evidence:[],supersedesMessageIds:[],
    signature:{algorithm:'Ed25519',keyId:'test-key',valueBase64Url:'A'.repeat(86)} };
}
const request = (body) => new Request('https://worker.invalid/api/federated-relay/v3', {
  method:'POST',headers:{'content-type':'application/json'},body:canonicalizeRelayJcsV31(body) });
async function stored(e) {
  const semantic = await sha256HexV31(canonicalizeRelayJcsV31({
    contract:e.contract,logicalOperationId:e.ordering.logicalOperationId,relation:e.ordering.relation,
    source:e.source,target:e.target,disposition:e.disposition,subject:e.subject,payload:e.payload,
    contextFingerprint:e.contextFingerprint,evidence:e.evidence,supersedesMessageIds:e.supersedesMessageIds
  }));
  return {message_id:e.messageId,semantic_fingerprint:semantic,delivery_fingerprint:await deliveryFingerprintV31(e),
    receipt:{receiptId:uid(),messageId:e.messageId,delivery:'accepted'},status:'superseded',superseded_by_message_id:uid()};
}

test('v3.1 exact retry returns the existing signed receipt and keeps mutable state separate', async () => {
  const e = envelope();
  const row = await stored(e);
  let calls = 0;
  const fetchMock = async (url) => {
    calls++;
    assert.equal(new URL(url).pathname, '/rest/v1/federated_relay_v31_messages');
    return Response.json([row]);
  };
  const res = await handleFederatedRelayV31Transport(request(e), env, fetchMock);
  assert.equal(res.status,200);
  const result = await res.json();
  assert.equal(result.delivery,'duplicate');
  assert.deepEqual(result.receipt,row.receipt);
  assert.equal(result.currentState,'superseded');
  assert.equal(result.supersededByMessageId,row.superseded_by_message_id);
  assert.equal(calls,1);
});

test('v3.1 reply retry reads the durable v3.1 outbox and returns the stored envelope', async () => {
  const e = envelope('founder-control-room');
  const row = await stored(e);
  const reply = {...envelope(),source:e.target,target:e.source, replyToMessageId:e.messageId,
    predecessorProofCookie:'Q4R:v3.1:proof',
    ordering:{...e.ordering,chainPosition:1,relation:{type:'reply',parentMessageId:e.messageId}}};
  const seen = [];
  const fetchMock = async(url) => {
    const path = new URL(url).pathname;
    seen.push(path);
    if (path === '/rest/v1/federated_relay_v31_messages') return Response.json([row]);
    assert.equal(path,'/rest/v1/federated_relay_v31_outbox');
    return Response.json([{envelope:reply,delivery_status:'signed'}]);
  };
  const res = await handleFederatedRelayV31Transport(request(e),env,fetchMock);
  assert.equal(res.status,200);
  assert.deepEqual((await res.json()).replyEnvelope,reply);
  assert.deepEqual(seen,['/rest/v1/federated_relay_v31_messages','/rest/v1/federated_relay_v31_outbox']);
});

test('v3.1 same ID with inconsistent persisted semantic digest is rejected', async () => {
  const e = envelope(), row = await stored(e);
  row.semantic_fingerprint = '0'.repeat(64);
  const res = await handleFederatedRelayV31Transport(request(e),env,async()=>Response.json([row]));
  assert.equal(res.status,409);
  assert.equal((await res.json()).error,'relay_message_id_collision');
});

for (const [code, expected] of [['40P01','relay_deadlock_retry'],['40001','relay_serialization_retry']]) {
  test('v3.1 transport and ack preflight map '+code+' to retryable 503', async () => {
    const fetchError = async () => Response.json({code,message:'internal database detail'},{status:409});
    const res = await handleFederatedRelayV31Transport(request(envelope()),env,fetchError);
    assert.equal(res.status,503);
    assert.equal((await res.json()).error,expected);
    const ack={contract:'juss/federated-agent-relay-delivery-ack@v3.1',messageId:uid(),receipt:{signature:{keyId:'test-key'}}};
    const ackResponse=await handleFederatedRelayV31Runtime(request(ack),env,async(url)=>{
      assert.equal(new URL(url).pathname,'/rest/v1/federated_relay_v31_outbox');
      return fetchError();
    });
    assert.equal(ackResponse.status,503);
    assert.equal((await ackResponse.json()).error,expected);
  });
}
