// Deploy separately only after explicit approval. No Places key or travel data is needed.
const allowedOrigin='https://henieday.github.io';
const shortHost=u=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((u.hostname==='maps.app.goo.gl'&&/^\/[\w-]+\/?$/.test(u.pathname))||(u.hostname==='goo.gl'&&/^\/maps\/[\w-]+\/?$/.test(u.pathname)));
const longHost=u=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:www\.|maps\.)?google\.(?:com|co\.kr|co\.jp|co\.uk|com\.au|ca|de|fr|es|it|co\.in|com\.tw|com\.sg|co\.th|com\.hk)$/.test(u.hostname)&&(u.pathname.startsWith('/maps')||u.hostname.startsWith('maps.'));
export async function resolveLink(raw,fetcher=fetch){
  if(typeof raw!=='string'||raw.length>2048)throw Error('invalid');
  let current=new URL(raw);if(!shortHost(current))throw Error('invalid');
  for(let i=0;i<5;i++){
    if(!shortHost(current))throw Error('invalid redirect');
    const response=await fetcher(current.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'Accept':'text/html'}});
    const loc=response.headers.get('location');
    if(response.body)await response.body.cancel().catch(()=>{});
    if(![301,302,303,307,308].includes(response.status)||!loc)throw Error('unresolved');
    const target=new URL(loc,current);if(longHost(target))return target.href;
    if(!shortHost(target))throw Error('invalid redirect');current=target;
  }
  throw Error('too many redirects');
}
export default {async fetch(request){
  const origin=request.headers.get('Origin');const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':allowedOrigin,'X-Content-Type-Options':'nosniff'};
  const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers});
  if(origin!==allowedOrigin)return reply({error:'forbidden'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, OPTIONS'}});
  if(request.method!=='GET')return reply({error:'method'},405);
  try{return reply({url:await resolveLink(new URL(request.url).searchParams.get('url'))},200);}catch{return reply({error:'unresolved'},422);}
}};
