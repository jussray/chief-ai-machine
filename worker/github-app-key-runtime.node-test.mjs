import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createGitHubAppJwt } from './github-app.js';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
test('actual Worker JWT signing accepts escaped PKCS1 and PKCS8 without changing issuer',async()=>{
  for(const type of ['pkcs1','pkcs8']){
    const pem=privateKey.export({format:'pem',type}).toString().replaceAll('\n','\\n');
    const jwt=await createGitHubAppJwt('12345',pem,{now:1700000000000});
    const [header,payload,signature]=jwt.split('.');
    assert.equal(JSON.parse(Buffer.from(payload,'base64url').toString()).iss,'12345');
    assert.equal(verify('RSA-SHA256',Buffer.from(header+'.'+payload),publicKey,Buffer.from(signature,'base64url')),true);
  }
});
test('actual Worker refuses malformed credential',async()=>{
  await assert.rejects(createGitHubAppJwt('12345','not a private key'),/invalid GitHub App PEM/);
});
