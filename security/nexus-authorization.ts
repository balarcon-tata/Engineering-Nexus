import { createClient } from 'npm:@supabase/supabase-js@2.95.0';
const url=Deno.env.get('SUPABASE_URL')!;
const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const headers={'Access-Control-Allow-Origin':'https://balarcon-tata.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
export function serveNexus(handler:(req:Request)=>Promise<Response>|Response){
 Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   const token=(req.headers.get('authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
   if(!token)return Response.json({error:'Inicia sesión en Engineering Nexus'},{status:401,headers});
   // Existing server integrations may use the project's private service credential.
   // A publishable key is never accepted as user or server authorization.
   if(token!==secret&&token!==Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')){
    const {data,error}=await db.auth.getUser(token);
    if(error||!data.user)return Response.json({error:'Sesión inválida'},{status:401,headers});
    const allowed=await db.from('nexus_members').select('user_id').eq('user_id',data.user.id).eq('active',true).maybeSingle();
    if(allowed.error)throw allowed.error;
    if(!allowed.data)return Response.json({error:'Usuario no autorizado por el administrador'},{status:403,headers});
   }
   return await handler(req);
  }catch{return Response.json({error:'No se pudo validar el acceso'},{status:503,headers});}
 });
}
