import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {gzipSync} from 'node:zlib';
let identity=null, membership=null, queries=0;
const query=()=>{
  queries++;
  const q={select(){return q},eq(){return q},order(){return q},maybeSingle:async()=>({data:membership,error:null})};
  return q;
};
const db={auth:{getUser:async()=>identity?{data:{user:{id:identity}},error:null}:{data:{user:null},error:{message:'invalid'}}},from:query};
const env={SUPABASE_URL:'https://test.invalid',SUPABASE_SECRET_KEYS:'{"default":"server-secret"}'};
let handler;
function compile(path){let code=fs.readFileSync(path,'utf8').replace(/^import.*createClient.*;\s*/m,'const createClient=()=>mockDb;\n');code=stripTypeScriptTypes(code,{mode:'transform'}).replace(/export\s+(async\s+)?function/g,'$1function');return code;}
function context(){return {mockDb:db,Response,Request,URL,Blob,DecompressionStream,Uint8Array,atob,console,Deno:{env:{get:k=>env[k]},serve:h=>{handler=h}}};}
vm.runInNewContext(compile('nexus-access/index.ts'),context());
async function call(action,token){return handler(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,document_key:'balance-test/index.html'})}));}
assert.equal((await call('document')).status,401);assert.equal(queries,0);
assert.equal((await call('document','publishable-key')).status,401);assert.equal(queries,0);
identity='unapproved';assert.equal((await call('document','valid-user-token')).status,401);
identity='approved';membership={user_id:identity,email:'approved@example.invalid',role:'member',active:true};
assert.equal((await call('session','valid-user-token')).status,200);
for(const action of ['list_users','invite','set_active'])assert.equal((await call(action,'valid-user-token')).status,403);
membership=null;assert.equal((await call('session','valid-user-token')).status,401);
const guardContext=context();vm.runInNewContext(compile('nexus-authorization.ts')+'\nserveNexus(()=>new Response("guarded"));',guardContext);
assert.equal((await call('anything')).status,401);
identity=null;assert.equal((await call('anything','publishable-key')).status,401);
identity='unapproved';assert.equal((await call('anything','valid-user-token')).status,403);
membership={user_id:identity,active:true};assert.equal((await call('anything','valid-user-token')).status,200);
assert.equal((await call('anything','server-secret')).status,200);
console.log('PASS: missing token, publishable key, unapproved/revoked membership, member restrictions, approved membership, server integration.');
