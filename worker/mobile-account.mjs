const ORIGIN = 'https://chief.foundercontrolroom.org';
const PATH = '/account/mobile/records';
const CLASS = new Map([['objective','proposed'],['knowledge','user_reported'],['decision','proposed'],['measurement','user_reported']]);
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const deny = (status,error) => json({error,executionAuthorized:false},status);
export async function handleMobileAccount(request,env,{verify,records}) {
  const url = new URL(request.url);
  if (url.origin!==ORIGIN || url.pathname!==PATH || url.search) return deny(404,'NOT_FOUND');
  if (request.method!=='GET') return deny(405,'METHOD_NOT_ALLOWED');
  if (env?.CHIEF_ACCOUNTS_ENABLED!=='true' || env?.CHIEF_MOBILE_READ_ENABLED!=='true') return deny(503,'MOBILE_UNAVAILABLE');
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('authorization')||'')?.[1];
  if (!token || token.length>=4096) return deny(401,'AUTHENTICATION_REQUIRED');
  try {
    const identity = await verify(token);
    if (!identity || typeof identity.id!=='string' || !identity.id || !['founder','member'].includes(identity.role)) return deny(401,'AUTHENTICATION_REQUIRED');
    if (identity.role!=='founder' && env.CHIEF_PUBLIC_SIGNUP_ENABLED!=='true') return deny(403,'ACCOUNT_NOT_ADMITTED');
    const rows = await records(token,identity);
    if (!Array.isArray(rows) || rows.length>100 || rows.some(r=>!r || r.owner_id!==identity.id || !CLASS.has(r.kind) || r.classification!==CLASS.get(r.kind) || typeof r.record_key!=='string' || typeof r.title!=='string' || typeof r.detail!=='string')) return deny(503,'WORKSPACE_UNAVAILABLE');
    return json({role:identity.role,records:rows.map(({record_key,kind,title,detail,classification})=>({record_key,kind,title,detail,classification})),executionAuthorized:false});
  } catch { return deny(503,'WORKSPACE_UNAVAILABLE'); }
}
