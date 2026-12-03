const RECORDS = 'https://chief.foundercontrolroom.org/account/mobile/records';
const kinds = new Map([['objective','proposed'],['knowledge','user_reported'],['decision','proposed'],['measurement','user_reported']]);
const jwt = /^[\w-]+\.[\w-]+\.[\w-]+$/;
function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('INVALID_EMAIL');
  return email;
}
export function createChiefClient({url,key,fetchImpl=fetch,now=Date.now}) {
  if(typeof url!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw Error('CHIEF_AUTH_CONFIGURATION_REQUIRED');
  let session=null, generation=0;
  async function auth(path,body,token) {
    const headers={apikey:key,Accept:'application/json','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
    return fetchImpl(url+path,{method:'POST',headers,body:JSON.stringify(body),redirect:'error'});
  }
  async function revoke(token) {
    try { await auth('/auth/v1/logout?scope=local',{},token); } catch { /* local state already cleared */ }
  }
  async function read(token) {
    const response=await fetchImpl(RECORDS,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error'});
    if(!response.ok || response.redirected) throw Error('CHIEF_ACCESS_UNCONFIRMED');
    const data=await response.json();
    if(!data||!['member','founder'].includes(data.role)||data.executionAuthorized!==false||!Array.isArray(data.records)||data.records.length>100||data.records.some(r=>!r||typeof r.record_key!=='string'||typeof r.title!=='string'||typeof r.detail!=='string'||!kinds.has(r.kind)||r.classification!==kinds.get(r.kind))) throw Error('CHIEF_RESPONSE_INVALID');
    return {role:data.role,executionAuthorized:false,records:data.records.map(({record_key,kind,title,detail,classification})=>({record_key,kind,title,detail,classification}))};
  }
  function valid(){if(session&&now()>=session.expiresAt){session=null;generation++;}return !!session;}
  return {
    async requestCode(value){
      const email=emailAddress(value);
      try{const response=await auth('/auth/v1/otp',{email,create_user:false});if(!response.ok||response.redirected)throw Error();}catch{throw Error('CODE_REQUEST_FAILED');}
    },
    async signIn(value,code){
      const email=emailAddress(value);
      if(typeof code!=='string'||!/^\d{6,8}$/.test(code))throw Error('INVALID_CODE');
      const current=++generation;const old=session;session=null;if(old)await revoke(old.token);
      let issued;
      try{
        const response=await auth('/auth/v1/verify',{email,token:code,type:'email'});
        if(!response.ok||response.redirected)throw Error();
        const data=await response.json();
        if(typeof data.access_token!=='string'||data.access_token.length>=4096||!jwt.test(data.access_token)||!Number.isFinite(data.expires_in)||data.expires_in<1)throw Error();
        issued=data.access_token;
        const expiresAt=now()+Math.min(data.expires_in,900)*1000;
        const result=await read(issued);
        if(current!==generation||now()>=expiresAt)throw Error();
        session={token:issued,expiresAt};return result;
      }catch{if(issued)await revoke(issued);throw Error('CHIEF_SIGN_IN_UNCONFIRMED');}
    },
    async refresh(){
      if(!valid())throw Error('SIGN_IN_REQUIRED');const active=session, current=generation;
      try{const result=await read(active.token);if(current!==generation||session!==active||!valid())throw Error();return result;}
      catch{if(session===active){session=null;generation++;await revoke(active.token);}throw Error('CHIEF_ACCESS_UNCONFIRMED');}
    },
    hasSession:valid,
    async signOut(){const old=session;session=null;generation++;if(old)await revoke(old.token);}
  };
}
