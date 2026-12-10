(() => {
  'use strict';
  const PROJECT = 'https://ezhlltgcqektrclgzhfi.supabase.co';
  const KEY = 'sb_publishable_QnmVt7kK6LTX6HqY3eJcUg_wTN-O6Hp';
  const HOME = 'https://balarcon-tata.github.io/Engineering-Nexus/';
  const ENTRY = HOME + 'acceso.html';
  const root = document.getElementById('nexus-root');
  const query = new URLSearchParams(location.search);
  let setup = query.get('setup') === '1' || /type=(recovery|invite)/.test(location.hash);
  const inviteHash = new URLSearchParams(location.hash.slice(1)).get('nexus_invite');
  if(inviteHash){ setup=true; history.replaceState(null,'',location.pathname+'?setup=1'); }
  const storageKey = 'nexus-auth-v1';
  const originalFetch = window.fetch.bind(window);
  let selectedRouteVersion = '';
  let routeSimulation = false;
  let routeRequests = 0;
  async function routeFetch(input,init={}) {
    const address = typeof input === 'string' ? input : (input.url || String(input));
    const url = new URL(address,location.href);
    const method = String(init.method || input?.method || 'GET').toUpperCase();
    if(url.origin !== PROJECT) return originalFetch(input,init);
    if(routeSimulation && /^\/(rest|functions)\/v1\//.test(url.pathname) && !['GET','HEAD'].includes(method)){
      return new Response(JSON.stringify({code:'NEXUS_SIMULATION',message:'Modo comparación de rutas: guardado y sincronización desactivados. Recarga el balance para volver al modo operativo.'}),{status:409,headers:{'Content-Type':'application/json'}});
    }
    const isRoute = url.pathname==='/rest/v1/rutas_activas';
    const isMarker = url.pathname==='/rest/v1/control_actualizaciones' && url.searchParams.get('proceso')==='eq.RUTAS_ACTIVAS';
    if(!isRoute && !isMarker) return originalFetch(input,init);
    routeRequests++;
    try {
      if(selectedRouteVersion && ['GET','HEAD'].includes(method)){
        url.pathname=isRoute?'/rest/v1/nexus_route_history':'/rest/v1/nexus_route_versions';
        url.searchParams.set('lote_id','eq.'+selectedRouteVersion);
        return await originalFetch(url.toString(),init);
      }
      return await originalFetch(input,init);
    } finally {routeRequests--;}
  }
  const client = window.supabase.createClient(PROJECT, KEY, {auth:{storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch:routeFetch}});
  let member = null;
  let currentView = '';
  let sequence = 0;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function token() {
    const {data,error} = await client.auth.getSession();
    if(error || !data.session) throw Object.assign(new Error('Inicia sesión para continuar.'),{status:401});
    return data.session.access_token;
  }
  async function api(action, values={}) {
    const res = await originalFetch(PROJECT+'/functions/v1/nexus-access',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+await token(),'Content-Type':'application/json'},body:JSON.stringify({action,...values}),cache:'no-store'});
    const data = await res.json();
    if(!res.ok) throw Object.assign(new Error(data.error || 'No fue posible completar la solicitud.'),{status:res.status});
    return data;
  }
  window.NexusAccess = {
    client,
    clientFor(url,key,options) {
      if(String(url).replace(/\/$/,'') === PROJECT) return client;
      return window.supabase.createClient(url,key,options);
    },
    async fetch(input,init={}) {
      const address = typeof input === 'string' ? input : (input.url || String(input));
      const url = new URL(address,location.href);
      if(url.origin !== PROJECT || !/^\/(rest|functions)\/v1\//.test(url.pathname)) return originalFetch(input,init);
      const headers = new Headers(init.headers || (typeof input==='object'?input.headers:undefined));
      headers.set('Authorization','Bearer '+await token());
      return routeFetch(input,{...init,headers});
    }
  };
  function message(text) { const el=document.getElementById('message'); if(el)el.textContent=text; }
  function showLogin(text='') {
    root.classList.remove('nexus-integrated');
    selectedRouteVersion='';routeSimulation=false;
    member=null; currentView='login'; sequence++;
    root.innerHTML='<section class="screen"><div class="card"><div class="brand">TATA · ENGINEERING NEXUS</div><h1>Acceso al portal</h1><p class="muted">Inicia sesión para abrir todos tus balances. Solo pueden entrar los correos autorizados por el administrador.</p><form id="login"><label>Correo electrónico<input id="email" type="email" autocomplete="username" required></label><label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label><button class="primary" id="enter">Iniciar sesión</button></form><p id="message" class="message" role="status"></p><button class="text-button" id="recover">Olvidé mi contraseña</button> <button class="text-button" id="use-code">Ya tengo un código</button></div></section>';
    message(text);
    document.getElementById('login').addEventListener('submit',async e=>{
      e.preventDefault(); const button=document.getElementById('enter'); button.disabled=true; message('Verificando acceso…');
      try {
        const {error}=await client.auth.signInWithPassword({email:document.getElementById('email').value.trim(),password:document.getElementById('password').value});
        if(error)throw new Error('Correo o contraseña incorrectos.');
        await enter();
      }catch(error){message(error.message);}finally{if(button.isConnected)button.disabled=false;}
    });
    document.getElementById('use-code').onclick=()=>showCode(document.getElementById('email').value.trim());
    document.getElementById('recover').addEventListener('click',async()=>{
      const input=document.getElementById('email');if(!input.reportValidity()||!input.value)return;
      const {error}=await client.auth.resetPasswordForEmail(input.value.trim(),{redirectTo:ENTRY+'?setup=1'});
      if(!error)return showCode(input.value.trim());
      message(error?'No se pudo solicitar la recuperación. Inténtalo nuevamente.':'Si el correo puede recuperar su cuenta, recibirá las instrucciones por email.');
    });
  }
  function showCode(email){
    currentView='recovery-code';
    root.innerHTML='<section class="screen"><div class="card"><div class="brand">TATA · ENGINEERING NEXUS</div><h1>Recuperar contraseña</h1><p class="muted">Ingresa el código recibido en tu correo para elegir una nueva contraseña.</p><form id="verify-code"><label>Correo electrónico<input name="email" type="email" autocomplete="email" required></label><label>Código de recuperación<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]+" required></label><button class="primary">Verificar código</button></form><p id="message" class="message" role="status"></p><button class="text-button" id="back-login">Volver al inicio de sesión</button></div></section>';
    const form=document.getElementById('verify-code');
    form.elements.email.value=email;
    (email?form.elements.code:form.elements.email).focus();
    document.getElementById('back-login').onclick=()=>showLogin();
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button');
      button.disabled=true;
      try{
        const {error}=await client.auth.verifyOtp({email:form.elements.email.value.trim(),token:form.elements.code.value.trim(),type:'recovery'});
        if(error){message('No se pudo verificar el código. Revisa el correo y utiliza el código más reciente.');return;}
        setup=true;
        await enter();
      }catch{message('No se pudo conectar. Inténtalo nuevamente.');}
      finally{button.disabled=false;}
    };
  }
  function bar() {
    return '<header class="topbar"><a href="'+HOME+'">Engineering Nexus</a>'+(member.role==='admin'?'<a href="'+ENTRY+'?view=users">Usuarios</a><a href="'+ENTRY+'?view=audit">Auditoría</a>':'')+'<span class="email">'+esc(member.email)+'</span><button id="logout" class="secondary">Salir</button></header>';
  }
  function attachLogout(){document.getElementById('logout')?.addEventListener('click',async()=>{await client.auth.signOut({scope:'local'});showLogin('Sesión cerrada.');});}
  function showSetup(){
    currentView='setup';
    root.innerHTML='<section class="screen"><div class="card"><div class="brand">ENGINEERING NEXUS</div><h1>Tu contraseña</h1><p class="muted">'+esc(member.email)+'</p><form id="setup"><label>Nueva contraseña<input id="new-password" type="password" autocomplete="new-password" minlength="12" required></label><label>Repite la contraseña<input id="confirm-password" type="password" autocomplete="new-password" minlength="12" required></label><button class="primary">Guardar contraseña</button></form><p id="message" class="message" role="status"></p></div></section>';
    document.getElementById('setup').addEventListener('submit',async e=>{
      e.preventDefault();const password=document.getElementById('new-password').value;
      if(password!==document.getElementById('confirm-password').value)return message('Las contraseñas no coinciden.');
      const button=e.target.querySelector('button');button.disabled=true;
      const {error}=await client.auth.updateUser({password});
      if(error){message(error.message);button.disabled=false;return;}
      setup=false;location.replace(HOME);
    });
  }
  async function showUsers(){
    currentView='users';
    root.innerHTML=bar()+'<section class="admin"><h1>Usuarios autorizados</h1><p class="muted">Agrega los correos que podrán utilizar todos los balances. Puedes retirar el acceso en cualquier momento.</p><form id="invite" class="invite"><label>Correo electrónico<input id="invite-email" type="email" autocomplete="email" required></label><button id="authorize">Autorizar usuario</button></form><p id="message" class="message" role="status"></p><div id="users" class="users"></div></section>';
    attachLogout();
    async function loadUsers(){
      const {users}=await api('list_users'); const list=document.getElementById('users');list.replaceChildren();
      users.forEach(user=>{
        const row=document.createElement('article');row.className='user';
        row.innerHTML='<div class="details"><strong>'+esc(user.email)+'</strong><p>'+(user.role==='admin'?'Administrador':'Acceso a todos los balances')+'</p><span class="badge '+(!user.active?'inactive':'')+'">'+(user.active?'Autorizado':'Desactivado')+'</span></div>';
        if(user.active){
          const recover=document.createElement('button');
          recover.type='button';
          recover.className='secondary';
          recover.textContent='Recuperar contraseña';
          recover.setAttribute('aria-label','Recuperar contraseña de '+user.email);
          recover.addEventListener('click',async()=>{
            recover.disabled=true;
            message('Solicitando recuperación para '+user.email+'…');
            try{
              const {error}=await client.auth.resetPasswordForEmail(user.email,{redirectTo:ENTRY+'?setup=1'});
              if(error)throw error;
              message('Recuperación solicitada. Indícale a '+user.email+' que revise su bandeja de entrada y el correo no deseado.');
            }catch(error){
              message(error.status===429?'Se alcanzó el límite de envíos. Espera unos minutos antes de reintentar.':'No se pudo solicitar la recuperación para '+user.email+'. Inténtalo nuevamente.');
            }finally{recover.disabled=false;}
          });
          row.appendChild(recover);
        }
        if(user.role!=='admin'){
          const button=document.createElement('button');button.className='secondary';button.textContent=user.active?'Desactivar':'Activar';
          button.addEventListener('click',async()=>{button.disabled=true;try{await api('set_active',{user_id:user.user_id,active:!user.active});await loadUsers();message(user.active?'Acceso desactivado.':'Acceso activado.');}catch(error){message(error.message);button.disabled=false;}});
          row.appendChild(button);
          const remove=document.createElement('button');
          remove.type='button';
          remove.className='secondary';
          remove.textContent='Eliminar';
          remove.onclick=async()=>{
            if(!window.confirm('¿Eliminar a '+user.email+' del portal? Perderá el acceso. Podrás volver a autorizar su correo.'))return;
            remove.disabled=true;
            try{
              await api('delete_member',{user_id:user.user_id});
              await loadUsers();
              message('Usuario eliminado. Para volver a crearlo, escribe su correo y pulsa Autorizar usuario.');
            }catch(error){message(error.message);remove.disabled=false;}
          };
          row.appendChild(remove);
        }
        list.appendChild(row);
      });
    }
    document.getElementById('invite').addEventListener('submit',async e=>{
      e.preventDefault();const button=document.getElementById('authorize');button.disabled=true;message('Autorizando usuario…');
      try{const result=await api('invite',{email:document.getElementById('invite-email').value});message(result.message);if(result.activation_link){const input=document.createElement('input');input.readOnly=true;input.value=result.activation_link;input.setAttribute('aria-label','Enlace privado de activación');document.getElementById('message').appendChild(input);input.addEventListener('click',()=>input.select());}document.getElementById('invite-email').value='';await loadUsers();}catch(error){message(error.message);}finally{button.disabled=false;}
    });
    await loadUsers();
  }
  async function showAudit(){
    currentView='audit';
    root.innerHTML=bar()+'<section class="admin"><h1>Auditoría de accesos</h1><p class="muted">Últimos 200 eventos del portal. Aperturas, sesiones y cambios de autorización. Horario de Guatemala.</p><button id="refresh-audit" class="secondary">Actualizar</button><p id="message" class="message" role="status"></p><div id="users" class="users"></div></section>';
    attachLogout();
    const labels={delete_member:'Usuario eliminado',session_entry:'Apertura de sesión',document_open:'Balance abierto',authorize:'Usuario autorizado',activate:'Usuario activado',deactivate:'Usuario desactivado'};
    async function loadAudit(){
      const button=document.getElementById('refresh-audit');button.disabled=true;
      try{
        const {events}=await api('audit_events');const list=document.getElementById('users');if(!list)return;list.replaceChildren();
        for(const event of events){
          const row=document.createElement('article');row.className='user';
          const date=new Date(event.created_at).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:'medium',timeStyle:'medium'});
          row.innerHTML='<div class="details"><strong>'+esc(labels[event.action]||event.action)+'</strong><p>'+esc(event.actor_email)+' · '+esc(date)+'</p><p>'+esc(event.title||event.document_key||event.target_email||'')+'</p></div>';
          list.appendChild(row);
        }
        message(events.length?events.length+' eventos registrados.':'Todavía no hay eventos.');
      }catch(error){message(error.message);}finally{if(button.isConnected)button.disabled=false;}
    }
    document.getElementById('refresh-audit').addEventListener('click',loadAudit);
    await loadAudit();
  }
  function documentKey(){
    if(window.NEXUS_DOCUMENT_KEY)return window.NEXUS_DOCUMENT_KEY;
    const candidate=query.get('document');
    if(candidate && /^(Engineering-Nexus|balance-[a-z0-9-]+)\/[a-z0-9_./-]+\.html$/i.test(candidate) && !candidate.includes('..'))return candidate;
    return 'Engineering-Nexus/index.html';
  }
  function prepareDocument(html,key){
    const base=HOME.replace(/Engineering-Nexus\/$/,'')+key;
    html=html.replace(/(?:window\.)?supabase\.createClient\s*\(/g,'window.nexusCreateClient(');
    const runtime='<script>window.nexusCanSwitchRoutes=function(){try{return typeof cargarSamsDesdeSupabase==="function" && (typeof cargandoSamsSupabase==="undefined"||!cargandoSamsSupabase) && !document.getElementById("btnBalancear")?.classList.contains("processing")}catch{return false}};window.nexusReloadRoutes=async function(){if(!window.nexusCanSwitchRoutes())throw Error("Consulta en curso");await cargarSamsDesdeSupabase(true,false);if(typeof estado!=="undefined"&&!estado.mapaSams)throw Error("No se pudieron cargar las rutas");};window.nexusCreateClient=function(u,k,o){return parent.NexusAccess.clientFor(u,k,o)};const nexusOriginalFetch=window.fetch.bind(window);window.fetch=function(input,init){const address=typeof input==="string"?input:(input.url||String(input));const u=new URL(address,document.baseURI);return u.origin==="'+PROJECT+'"&&/^\\/(rest|functions)\\/v1\\//.test(u.pathname)?parent.NexusAccess.fetch(input,init):nexusOriginalFetch(input,init)};document.addEventListener("click",function(e){const a=e.target.closest&&e.target.closest("a[href]");if(!a||a.hasAttribute("download")||a.getAttribute("href").startsWith("#"))return;const u=new URL(a.href);if(u.origin==="https://balarcon-tata.github.io")a.target="_top"});<\/script>';
    if(/\befRecalc\b/.test(html)){
      const install='<script>document.addEventListener("DOMContentLoaded",()=>('+attachEfficiencyExport.toString()+')({contentDocument:document,contentWindow:window},'+JSON.stringify(key).replace(/</g,'\\u003c')+'));<\/script>';
      html=html.replace(/<\/body>/i,()=>install+'</body>');
    }
    return html.replace(/<head([^>]*)>/i,'<head$1><base href="'+esc(base)+'">'+runtime);
  }
  function routeVersionLabel(row) {
    const date = new Date(row.fecha_actualizacion).toLocaleString('es-GT',{timeZone:'America/Guatemala',dateStyle:'medium',timeStyle:'short'});
    return date+' · '+Number(row.registros).toLocaleString('es-GT')+' registros';
  }
  function styleIntegratedRoutes(frame,panel){
    if(!document.getElementById('nexus-integrated-style')){
      const style=document.createElement('style');style.id='nexus-integrated-style';style.textContent="\n#nexus-root.nexus-integrated{--nx-bg:#f3f4f6;--nx-panel:#fff;--nx-control:#f9fafb;--nx-border:#e5e7eb;--nx-border2:#d1d5db;--nx-text:#111827;--nx-muted:#6b7280;--nx-accent:#b3202d;--nx-font:'DM Sans',system-ui,sans-serif;background:var(--nx-bg);color:var(--nx-text);font-family:var(--nx-font)}\n#nexus-root.nexus-integrated>.topbar{height:auto;min-height:44px;padding:6px 28px;gap:18px;background:var(--nx-panel);border-color:var(--nx-border)}\n#nexus-root.nexus-integrated>.topbar a{color:var(--nx-muted);font-size:12px;font-weight:600;white-space:nowrap}\n#nexus-root.nexus-integrated>.topbar a:first-child{color:var(--nx-accent);font-size:13px;font-weight:800;letter-spacing:-.015em}\n#nexus-root.nexus-integrated>.topbar a:hover{color:var(--nx-accent)}\n#nexus-root.nexus-integrated>.topbar .email{font-size:12px;color:var(--nx-muted)}\n#nexus-root.nexus-integrated>.topbar button{background:var(--nx-control);color:var(--nx-text);border:1px solid var(--nx-border);border-radius:999px;padding:5px 13px;font-size:12px;font-weight:600}\n#nexus-root.nexus-integrated>.topbar button:hover{border-color:var(--nx-accent);color:var(--nx-accent)}\n#nexus-root .nexus-route-panel{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;padding:9px 28px;background:var(--nx-panel);color:var(--nx-text);border-bottom:1px solid var(--nx-border);font:inherit;font-size:13px}\n#nexus-root .nexus-route-label{display:inline-flex;align-items:center;gap:7px;font-weight:700;white-space:nowrap;letter-spacing:-.015em}\n#nexus-root .nexus-route-label svg{width:16px;height:16px;color:var(--nx-accent);flex-shrink:0}\n#nexus-root .nexus-route-panel select{min-width:220px;max-width:100%;padding:7px 30px 7px 12px;background-color:var(--nx-control);color:var(--nx-text);border:1px solid var(--nx-border2);border-radius:8px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;outline:none;color-scheme:var(--nx-scheme,light)}\n#nexus-root .nexus-route-panel select:focus-visible{border-color:var(--nx-accent);outline:2px solid var(--nx-accent);outline-offset:2px}\n#nexus-root .nexus-route-panel select:disabled{opacity:.65;cursor:wait}\n#nexus-root .nexus-route-note{font-size:12px;color:var(--nx-muted);line-height:1.4;flex:1 1 260px}\n#nexus-root .nexus-route-panel[data-simulation=\"true\"] .nexus-route-note{color:var(--nx-accent);font-weight:600}\n#nexus-root .nexus-route-panel details{font-size:12px;color:var(--nx-muted)}\n#nexus-root .nexus-route-panel summary{cursor:pointer;color:var(--nx-accent);font-weight:600}\n#nexus-root .nexus-route-panel ul{padding-left:18px;margin:8px 0}\n@media(max-width:720px){#nexus-root.nexus-integrated>.topbar{padding:6px 12px;gap:10px;flex-wrap:wrap}#nexus-root .nexus-route-panel{padding:9px 12px;gap:7px 10px}#nexus-root .nexus-route-panel select{min-width:0;flex:1 1 200px}#nexus-root .nexus-route-note{flex-basis:100%;font-size:11px}}\n";document.head.append(style);
    }
    const doc=frame.contentDocument,win=frame.contentWindow;
    if(!doc?.body||!win)return;
    root.classList.add('nexus-integrated');
    if(!document.getElementById('nexus-integrated-font')){
      const font=Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).find(el=>el.href.startsWith('https://fonts.googleapis.com/css2?family=DM+Sans'));
      if(font){const link=document.createElement('link');link.id='nexus-integrated-font';link.rel='stylesheet';link.href=font.href;document.head.append(link);}
    }
    function syncTheme(){
      if(!panel.isConnected)return;
      const body=win.getComputedStyle(doc.body);
      const rgb=body.color.match(/\d+(?:\.\d+)?/g)?.slice(0,3).map(Number)||[17,24,39];
      const light=doc.body.classList.contains('light-mode')||rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<140;
      const val=(key,fallback)=>body.getPropertyValue(key).trim()||fallback;
      const palette={
        '--nx-bg':val('--bg',light?'#f3f4f6':'#090b0f'),
        '--nx-panel':light?val('--surface','#fff'):val('--bg','#090b0f'),
        '--nx-control':val('--surface2',light?'#f9fafb':'#1c2233'),
        '--nx-border':val('--border',light?'#e5e7eb':'#30343c'),
        '--nx-border2':val('--border2',light?'#d1d5db':'#454b56'),
        '--nx-text':val('--text-1',body.color),
        '--nx-muted':val('--text-3',light?'#6b7280':'#aeb6c2'),
        '--nx-accent':light?'#b3202d':val('--blue','#ff4255'),
        '--nx-font':body.fontFamily,
        '--nx-scheme':light?'light':'dark'
      };
      for(const [name,value] of Object.entries(palette))root.style.setProperty(name,value);
    }
    syncTheme();
    const observer=new MutationObserver(syncTheme);
    observer.observe(doc.body,{attributes:true,attributeFilter:['class','style','data-theme']});
    observer.observe(doc.documentElement,{attributes:true,attributeFilter:['class','style','data-theme']});
    const cleanup=new MutationObserver(()=>{if(!panel.isConnected){observer.disconnect();cleanup.disconnect();}});
    cleanup.observe(root,{childList:true});
  }
  async function attachRouteSelector(frame,key){
    if(!member)return;
    const canSwitch = /^balance-/.test(key) && typeof frame.contentWindow?.cargarSamsDesdeSupabase==='function';
    const isAdmin = member.role==='admin' && key==='Engineering-Nexus/admin.html';
    if(!canSwitch && !isAdmin)return;
    const panel=document.createElement('section');
    panel.className='nexus-route-panel';
    const label=document.createElement('strong');label.className='nexus-route-label';label.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 9"/><path d="M3 3v6h6M12 7v5l3 2"/></svg>';label.append(document.createTextNode(isAdmin?'Historial de rutas DP070':'Versión de rutas DP070'));panel.append(label);
    const select=document.createElement('select');select.setAttribute('aria-label','Versión de rutas DP070');select.className='nexus-route-select';select.disabled=true;
    const note=document.createElement('span');note.setAttribute('role','status');note.className='nexus-route-note';note.textContent='Consultando historial…';
    panel.append(select,note);frame.before(panel);styleIntegratedRoutes(frame,panel);
    const topbar=root.querySelector('.topbar');
    const fit=()=>{if(panel.isConnected)frame.style.height='calc(100dvh - '+((topbar?.offsetHeight||58)+panel.offsetHeight)+'px)';};fit();if(typeof ResizeObserver!=='undefined'){const resize=new ResizeObserver(fit);resize.observe(panel);if(topbar)resize.observe(topbar);}
    try{
      const {data,error}=await client.from('nexus_route_versions').select('lote_id,fecha_actualizacion,registros').order('fecha_actualizacion',{ascending:false});
      if(error)throw error;
      select.add(new Option('Vigente · base activa',''));
      for(const row of data||[])select.add(new Option(routeVersionLabel(row),row.lote_id));
      if(isAdmin){
        select.remove();
        note.textContent=(data?.length||0)+' cargas exitosas guardadas. Las nuevas cargas se conservan automáticamente.';
        const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Ver fechas y registros';details.append(summary);
        const list=document.createElement('ul');for(const row of data||[]){const li=document.createElement('li');li.textContent=routeVersionLabel(row);list.append(li);}details.append(list);panel.append(details);return;
      }
      select.disabled=false;note.textContent='Vigente · Selecciona una carga anterior para recalcular el mismo programa.';
      select.addEventListener('change',async()=>{
        const prior=selectedRouteVersion,next=select.value;
        if(next===prior)return;
        const win=frame.contentWindow;
        if(routeRequests || !win.nexusCanSwitchRoutes?.()){
          select.value=prior;note.textContent='Espera a que termine la consulta o el cálculo y vuelve a elegir.';return;
        }
        select.disabled=true;routeSimulation=true;selectedRouteVersion=next;panel.dataset.simulation='true';
        note.textContent='Modo comparación · Cargando SAM de la versión seleccionada…';
        try{
          await win.nexusReloadRoutes();
          note.textContent='Modo comparación · '+(next?'Histórica':'Vigente')+' · Sin publicación de resultados. Recarga la página para salir.';
        }catch(err){
          selectedRouteVersion=prior;select.value=prior;
          note.textContent='No se pudo cargar la versión. Recuperando la selección previa…';
          try{await win.nexusReloadRoutes();note.textContent='Selección anterior recuperada. Modo comparación sin publicación.';}catch{note.textContent='No se pudo recuperar las rutas. Recarga el balance antes de calcular.';}
        }finally{select.disabled=false;}
      });
    }catch(error){select.disabled=true;note.textContent='Historial no disponible. Continúa con rutas vigentes.';console.warn('Historial de rutas:',error);}
  }
  function attachEfficiencyExport(frame,key){
    const doc=frame.contentDocument, win=frame.contentWindow;
    if(doc?.getElementById('nexusEfficiencyExport'))return;
    const anchor=doc?.getElementById('efRecalc');
    if(!anchor || !doc.getElementById('efList'))return;
    const button=doc.createElement('button');
    button.type='button';
    button.id='nexusEfficiencyExport';
    button.style.cssText='display:inline-flex;align-items:center;align-self:flex-start;margin:8px 0 0;padding:7px 14px;border:1px solid #97152a;border-radius:7px;background:#ad1830;color:#fff;font:600 14px/1.3 system-ui;cursor:pointer';
    button.textContent='Exportar Excel';
    button.title='Descargar las operaciones del filtro actual';
    const header=doc.querySelector('#efPanel .ef-panel-header, .ef-panel-header');
    if(header)header.append(button);else anchor.before(button);
    button.addEventListener('click',async()=>{
      const rows=[...doc.querySelectorAll('#efList .ef-input')].map(input=>{
        const row=input.closest('.ef-row');
        const check=row?.querySelector('.ef-check');
        return [input.dataset.op || '',input.dataset.etapa || row?.querySelector('.ef-op-key')?.textContent || '',
          check ? (check.checked?'Activa':'Inactiva') : '', input.value===''?null:Number(input.value)/100];
      });
      if(!rows.length){win.alert('No hay operaciones para exportar con el filtro actual.');return;}
      button.disabled=true;
      try{
        if(!win.XLSX)await new Promise((resolve,reject)=>{
          const script=doc.createElement('script');
          script.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
          script.onload=resolve;script.onerror=reject;doc.head.append(script);
        });
        const xlsx=win.XLSX;
        const sheet=xlsx.utils.aoa_to_sheet([['Operación','Etapa','Estado','Eficiencia'],...rows]);
        rows.forEach((_,i)=>{const cell=sheet['D'+(i+2)];if(cell)cell.z='0.0%';});
        sheet['!cols']=[{wch:50},{wch:24},{wch:14},{wch:16}];
        sheet['!autofilter']={ref:sheet['!ref']};
        const book=xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(book,sheet,'Eficiencias');
        xlsx.writeFile(book,'Eficiencias_'+key.split('/')[0]+'.xlsx');
      }catch{win.alert('No se pudo generar el Excel. Intenta nuevamente.');}
      finally{button.disabled=false;}
    });
  }
  async function showDocument(){
    const run=++sequence;currentView='document';selectedRouteVersion='';routeSimulation=false;root.classList.remove('nexus-integrated');
    root.innerHTML=bar()+'<p class="loading">Abriendo balance…</p>';attachLogout();
    const key=documentKey();const result=await api('document',{document_key:key});if(run!==sequence)return;
    const frame=document.createElement('iframe');frame.className='app-frame';frame.title=result.document.title;frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
    frame.addEventListener('load',()=>{attachEfficiencyExport(frame,key);attachRouteSelector(frame,key);},{once:true});
    frame.srcdoc=prepareDocument(result.html,key);
    root.querySelector('.loading').replaceWith(frame);
    document.title=result.document.title;
    if(location.hash && !/access_token|refresh_token|error/.test(location.hash))frame.addEventListener('load',()=>{try{frame.contentDocument.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();}catch{}});
  }
  async function enter(){
    try {
      const result=await api('entry');member=result.user;
      if(setup)return showSetup();
      if(query.get('view')==='users'&&member.role==='admin')return await showUsers();
      if(query.get('view')==='audit'&&member.role==='admin')return await showAudit();
      await showDocument();
    }catch(error){
      if(error.status===401){await client.auth.signOut({scope:'local'});showLogin('No tienes una sesión autorizada. Inicia sesión con un correo habilitado por el administrador.');return;}
      if(!member){showLogin(error.message);return;}
      root.innerHTML=bar()+'<section class="screen"><div class="card"><h1>No se pudo abrir</h1><p class="muted">'+esc(error.message)+'</p><button id="retry">Reintentar</button></div></section>';attachLogout();document.getElementById('retry').onclick=enter;
    }
  }
  async function checkAccess(){
    if(!member)return;
    try{await api('session');}catch(error){if(error.status===401){await client.auth.signOut({scope:'local'});showLogin('Tu acceso ya no está autorizado.');}}
  }
  client.auth.onAuthStateChange((event)=>{
    if(event==='SIGNED_OUT'&&currentView!=='login')setTimeout(()=>showLogin('Sesión cerrada.'),0);
    if(event==='PASSWORD_RECOVERY'&&currentView!=='recovery-code'){setup=true;setTimeout(enter,0);}
  });
  window.addEventListener('storage',e=>{if(e.key===storageKey&&!e.newValue)showLogin('Sesión cerrada.');});
  window.addEventListener('focus',checkAccess);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAccess();});
  setInterval(checkAccess,60000);
  (async()=>{if(inviteHash){const {error}=await client.auth.verifyOtp({token_hash:inviteHash,type:'invite'});if(error){showLogin('El enlace de activación expiró o ya fue utilizado. Solicita uno nuevo al administrador.');return;}}const {data}=await client.auth.getSession();if(data.session)await enter();else showLogin();})();
})();
