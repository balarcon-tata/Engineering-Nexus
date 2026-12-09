import { createClient } from 'npm:@supabase/supabase-js@2.95.0';

const ORIGIN='https://balarcon-tata.github.io';
const headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
const url=Deno.env.get('SUPABASE_URL')!;
const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
export async function identify(req:Request){
 const token=(req.headers.get('authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return null;
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)return null;
 const result=await db.from('nexus_members').select('user_id,email,role,active').eq('user_id',data.user.id).eq('active',true).maybeSingle();
 if(result.error)throw result.error;
 return result.data;
}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST'].includes(req.method))return reply({error:'Método no permitido'},405);
 try {
  const member=await identify(req);
  if(!member)return reply({error:'Inicia sesión con una cuenta autorizada por el administrador.'},401);
  const u=new URL(req.url);
  const body=req.method==='POST'?await req.json():{};
  const action=String(body.action||u.searchParams.get('action')||'session');
  if(action==='session')return reply({user:member});
  if(action==='document'){
   const documentKey=String(body.document_key||u.searchParams.get('document_key')||'');
   const doc=await db.from('nexus_documents').select('document_key,title,admin_only,source_sha,compressed_payload').eq('document_key',documentKey).eq('active',true).maybeSingle();
   if(doc.error)throw doc.error;
   if(!doc.data)return reply({error:'Balance no disponible'},404);
   if(doc.data.admin_only&&member.role!=='admin')return reply({error:'Solo el administrador puede abrir este apartado'},403);
   if(!doc.data.compressed_payload)return reply({error:'Documento pendiente de publicación'},503);
   const packed=Uint8Array.from(atob(doc.data.compressed_payload),c=>c.charCodeAt(0));
   const html=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
   const {compressed_payload,...metadata}=doc.data;
   return reply({document:metadata,html});
  }
  if(member.role!=='admin')return reply({error:'Solo el administrador puede gestionar usuarios'},403);
  if(action==='list_users'){
   const result=await db.from('nexus_members').select('user_id,email,role,active,created_at,updated_at').order('created_at');
   if(result.error)throw result.error;
   return reply({users:result.data});
  }
  if(req.method!=='POST')return reply({error:'Utiliza POST'},405);
  if(action==='set_active'){
   if(typeof body.active!=='boolean')return reply({error:'Estado inválido'},400);
   const target=String(body.user_id||'');
   if(target===member.user_id)return reply({error:'No puedes desactivar tu propia cuenta administradora'},400);
   const result=await db.from('nexus_members').update({active:body.active,updated_at:new Date().toISOString()}).eq('user_id',target).eq('role','member').select('user_id').maybeSingle();
   if(result.error)throw result.error;
   if(!result.data)return reply({error:'Usuario no encontrado o cuenta protegida'},404);
   await db.from('nexus_access_audit').insert({actor_id:member.user_id,action:body.active?'activate':'deactivate',target_id:target});
   return reply({ok:true});
  }
  if(action==='invite'){
   const email=String(body.email||'').trim().toLowerCase();
   if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:'Escribe un correo válido'},400);
   let user:any=null;
   for(let page=1;page<=100;page++){
    const result=await db.auth.admin.listUsers({page,perPage:1000});
    if(result.error)throw result.error;
    user=result.data.users.find((x:any)=>x.email?.toLowerCase()===email);
    if(user||result.data.users.length<1000)break;
   }
   let activationLink:string|null=null;
   if(!user){
    const invited=await db.auth.admin.generateLink({type:'invite',email});
    if(invited.error)return reply({error:'No se pudo crear la invitación. '+invited.error.message},400);
    user=invited.data.user; activationLink=ORIGIN+'/Engineering-Nexus/acceso.html#nexus_invite='+encodeURIComponent(invited.data.properties.hashed_token);
   }
   if(!user)return reply({error:'No se pudo crear el usuario'},400);
   const existing=await db.from('nexus_members').select('role').eq('user_id',user.id).maybeSingle();
   if(existing.error)throw existing.error;
   const saved=await db.from('nexus_members').upsert({user_id:user.id,email,role:existing.data?.role||'member',active:true,updated_at:new Date().toISOString()},{onConflict:'user_id'});
   if(saved.error)throw saved.error;
   await db.from('nexus_access_audit').insert({actor_id:member.user_id,action:'authorize',target_id:user.id,detail:{email,activation_link_created:!!activationLink}});
   return reply({ok:true,activation_link:activationLink,message:activationLink?'Usuario autorizado. Comparte su enlace de activación de forma privada para que establezca su contraseña.':'Usuario autorizado. Puede entrar con su contraseña existente.'});
  }
  return reply({error:'Acción no disponible'},400);
 }catch(error){
  console.error('Nexus access operation failed',error instanceof Error?error.message:'unknown');
  return reply({error:'No fue posible completar la solicitud. Inténtalo nuevamente.'},500);
 }
});
