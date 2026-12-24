/* global URL, URLSearchParams */
// Dedicated test-account proof: fixed synthetic data only, own user JWT, no
// customer/founder records, no external provider, no general workspace actions.
const FIXTURE_KEY='chief-controlled-test-v1';
const FIXTURE=Object.freeze({record_key:FIXTURE_KEY,kind:'knowledge',title:'Synthetic Chief test record',
 detail:'Synthetic test data only. Not customer or founder activity.',classification:'user_reported'});
function fixtureRow(identity){return {owner_id:identity.id,...FIXTURE}}
async function readFixture(c,token,identity,fetchImpl){
 const url=new URL('/rest/v1/chief_business_records',c.url);
 url.searchParams.set('owner_id','eq.'+identity.id);
 url.searchParams.set('record_key','eq.'+FIXTURE_KEY);
 url.searchParams.set('select','owner_id,record_key,kind,title,detail,classification');
 url.searchParams.set('limit','2');
 const response=await fetchImpl(url.toString(),{method:'GET',headers:{apikey:c.key,Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error'});
 if(!response.ok)throw Error('TEST_WORKSPACE_STORAGE_UNAVAILABLE');
 const rows=await response.json(),expected=fixtureRow(identity);
 if(!Array.isArray(rows)||rows.length>1||rows.some(row=>!row||Object.keys(row).length!==Object.keys(expected).length||Object.keys(expected).some(k=>row[k]!==expected[k])))throw Error('TEST_WORKSPACE_READBACK_INVALID');
 return rows.length===1;
}
export async function controlledTestWorkspace(path,request,c,token,identity,fetchImpl){
 if(identity.role!=='test'||!token)return {status:403,title:'Dedicated test account required'};
 if(path==='/account/test-record'){
  if(request.headers.get('origin')!==new URL(request.url).origin)return {status:403,title:'Test account request rejected'};
  if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return {status:415,title:'Invalid test request'};
  const raw=await request.text();if(raw.length>128)return {status:413,title:'Invalid test request'};
  const form=new URLSearchParams(raw);
  if([...form].length!==1||form.get('confirm')!=='write-synthetic-test-record')return {status:400,title:'Explicit synthetic test confirmation required'};
  // Never overwrite or repair an unexpected row. Reading after writing is mandatory,
  // and retries reuse the same owner/key so no additional records are created.
  if(!await readFixture(c,token,identity,fetchImpl)){
   const url=new URL('/rest/v1/chief_business_records',c.url);
   url.searchParams.set('on_conflict','owner_id,record_key');
   const response=await fetchImpl(url.toString(),{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+token,
    Accept:'application/json',Prefer:'resolution=ignore-duplicates,return=minimal','Content-Type':'application/json'},
    redirect:'error',body:JSON.stringify([fixtureRow(identity)])});
   if(!response.ok||!await readFixture(c,token,identity,fetchImpl))throw Error('TEST_WORKSPACE_READBACK_UNCONFIRMED');
  }
  return {redirect:'/workspace'};
 }
 if(path!=='/workspace'||request.method!=='GET')return {status:403,title:'Dedicated test account restricted'};
 const verified=await readFixture(c,token,identity,fetchImpl);
 return {title:'Dedicated test workspace',body:'<p>Test identity verified. Only fixed synthetic test data is allowed.</p>'+
  (verified?'<p>Synthetic test record readback verified.</p>':'<p>Synthetic test record not yet verified.</p><form method="post" action="/account/test-record"><input type="hidden" name="confirm" value="write-synthetic-test-record"><button>Create and verify synthetic record</button></form>')+
  '<p>This test is not customer, business, paid service or founder activity.</p><form method="post" action="/account/logout"><button>Sign out</button></form>'};
}
