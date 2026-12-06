import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { normalizeAppPem } from './github-app-key.mjs';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
for(const type of ['pkcs1','pkcs8']) test('normalize '+type+' raw, CRLF and escaped PEM',()=>{
  const pem=privateKey.export({format:'pem',type});
  const a=normalizeAppPem(pem);
  assert.equal(a.isPkcs1,type==='pkcs1');
  assert.deepEqual(normalizeAppPem(pem.replaceAll('\n','\\n')),a);
  assert.deepEqual(normalizeAppPem(pem.replaceAll('\n','\r\n')),a);
  assert.deepEqual(normalizeAppPem(pem.replaceAll('\n','\\r\\n')),a);
  assert.ok(a.base64.length>1000);
});
test('reject invalid, mismatched, concatenated and public keys',()=>{
  const pem=privateKey.export({format:'pem',type:'pkcs8'});
  for(const value of ['', 'garbage', pem.replace('END PRIVATE','END RSA PRIVATE'),pem+pem,pem.replaceAll('PRIVATE','PUBLIC'),'-----BEGIN PRIVATE KEY-----\nAAAA!\n-----END PRIVATE KEY-----']) assert.throws(()=>normalizeAppPem(value),/invalid GitHub App PEM/);
});
