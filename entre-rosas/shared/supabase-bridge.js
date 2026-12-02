/* Adaptador central: catálogo, pedidos, marca y diseño en Supabase.
   Sin service_role; toda autorización real se verifica con RLS en Postgres. */
(()=>{
'use strict';
const cfg=window.SUPABASE_CONFIG||{};
const enabled=/^https:\/\/[-a-z0-9]+\.supabase\.co\/?$/i.test(cfg.url||'') && /^(sb_publishable_|eyJ)/.test(cfg.publishableKey||'');
if(!enabled){
 const off=async()=>{throw Error('Falta configurar Supabase en shared/supabase-config.js.')};
 window.SupabaseBridge=Object.freeze({enabled,client:null,ready:async()=>false,restoreAdmin:async()=>false,signIn:off,signOut:async()=>{},categories:()=>[]});
 return;
}
const client=enabled&&window.supabase?.createClient?window.supabase.createClient(cfg.url.replace(/\/$/,''),cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
const oldSistema=window.Sistema,oldBuilder=window.SiteBuilder,oldSeguridad=window.Seguridad;
let admin=false,publicProducts=[],adminProducts=[],orders=[],categoryList=[],configRecord=null,design=null,settings={},readyPublic=null,loadingAdmin=null;
const listeners=new Set();const notify=(type='sync')=>{for(const fn of listeners){try{fn({type})}catch(e){console.error(e)}}};
const clone=x=>structuredClone(x);
const fail=({error})=>{if(error)throw Error(error.message||'Error de Supabase');};
const requireClient=()=>{if(!client)throw Error('Falta configurar la URL y la clave publicable de Supabase en shared/supabase-config.js.');return client;};
const requireAdmin=()=>{requireClient();if(!admin)throw Error('No tienes permiso de administrador en Supabase.');};
const slugify=x=>String(x||'producto').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,76)||'producto';
const randomId=()=>crypto.randomUUID();
const isImageData=x=>/^data:image\/(png|jpeg|webp);base64,/i.test(x||'');
async function storeImage(src){
 if(!isImageData(src))return String(src||'');
 requireAdmin();const blob=await(await fetch(src)).blob();if(blob.size>5*1024*1024)throw Error('Imagen mayor de 5 MB.');
 const ext=blob.type==='image/png'?'png':blob.type==='image/jpeg'?'jpg':'webp';
 const filename=`catalogo/${randomId()}.${ext}`;
 const upload=await client.storage.from('productos').upload(filename,blob,{contentType:blob.type,upsert:false});fail(upload);
 return client.storage.from('productos').getPublicUrl(filename).data.publicUrl;
}
async function serializeDesign(config){
 const result=clone(config);if(result.global){for(const f of ['logo','favicon'])result.global[f]=await storeImage(result.global[f]);}
 for(const s of (result.sections||[]))if(s.image)s.image=await storeImage(s.image);
 return result;
}
function convert(row,full){
 const variants=(row.variantes_producto||[]).filter(v=>full||v.activo).sort((a,b)=>a.nombre_variante.localeCompare(b.nombre_variante,'es'));
 const available=variants.filter(v=>v.activo&&v.precio_q!==null&&v.precio_q!==undefined);
 const main=available[0]||variants[0]||{};
 const precio=available.length?Math.min(...available.map(v=>Number(v.precio_q))):'';
 const sub=row.subcategorias||{},cat=sub.categorias||{};
 const gallery=(row.imagenes||[]).filter(Boolean),imagen=gallery[0]||main.imagen_url||'';
 const fields={nombre:row.nombre,descripcion:row.descripcion||'',categoria:cat.nombre||'',subcategoria:sub.nombre||'',subcategoria_id:row.subcategoria_id,
 linea:row.linea||'',audiencia:row.audiencia||'general',edicion_limitada:row.edicion_limitada===true,
 precio,stock:full?(main.stock??''):'',sku:full?(main.sku||''):'',imagen,imagenes:gallery.length?gallery:[imagen].filter(Boolean),medidas:row.medidas||'',
 variantes:variants.length===1&&variants[0].nombre_variante==='Única'?'':variants.map(v=>v.nombre_variante).join(', ')};
 const visibility=Object.fromEntries(oldSistema.FIELDS.map(f=>[f,!['sku','stock'].includes(f)]));
 return {id:row.id,activoEnWeb:row.publicado,public:fields,fields,visibility,privateBlob:null,revision:row.revision||1,
 createdAt:row.created_at||'',updatedAt:row.updated_at||'',vistas:0,vecesPedido:0,variants, _variants:variants.map(v=>({id:v.id,nombre:v.nombre_variante,precio:v.precio_q===null?null:Number(v.precio_q),stock:full?v.stock:null,activo:v.activo}))};
}
const queryPublic='id,nombre,subcategoria_id,descripcion,linea,audiencia,edicion_limitada,publicado,imagenes,medidas,revision,created_at,updated_at,subcategorias(id,nombre,slug,categorias(id,nombre,slug)),variantes_producto(id,nombre_variante,precio_q,imagen_url,activo)';
const queryAdmin='id,nombre,subcategoria_id,descripcion,linea,audiencia,edicion_limitada,publicado,imagenes,medidas,revision,created_at,updated_at,subcategorias(id,nombre,slug,categorias(id,nombre,slug)),variantes_producto(id,nombre_variante,sku,precio_q,stock,imagen_url,activo)';
async function loadCatalog(full=false){
 requireClient();let q=client.from('productos').select(full?queryAdmin:queryPublic).order('nombre',{ascending:true});
 if(!full)q=q.eq('publicado',true);
 const r=await q;fail(r);
 const normalized=(r.data||[]).map(p=>convert(p,full));
 if(full){adminProducts=normalized;publicProducts=normalized.filter(p=>p.activoEnWeb).map(p=>({...p,public:{...p.public,sku:'',stock:''}}));}
 else publicProducts=normalized.filter(p=>p.activoEnWeb);
 notify('products');return normalized;
}
async function loadConfig(){
 requireClient();const r=await client.from('configuracion_sitio').select('diseno,marca').eq('id',1).maybeSingle();fail(r);
 configRecord=r.data;settings={...(r.data?.marca||{})};
 const d=r.data?.diseno;
 design=d&&Array.isArray(d.sections)?oldBuilder.normalize(d):oldBuilder.makePreset('floreria');
 notify('settings');notify('design');
}
async function loadCategories(){
 const r=await client.from('subcategorias').select('id,nombre,slug,categorias(id,nombre,slug,orden)').order('orden',{ascending:true});fail(r);
 categoryList=(r.data||[]).sort((a,b)=>(a.categorias?.orden||0)-(b.categorias?.orden||0)||a.nombre.localeCompare(b.nombre,'es'));
}
async function loadOrders(){requireAdmin();const r=await client.from('pedidos_web').select('*').order('creado_en',{ascending:false}).limit(500);fail(r);
 orders=(r.data||[]).map(o=>({id:o.id,requestId:o.request_id,createdAt:o.creado_en,date:o.fecha_entrega,time:String(o.hora_entrega).slice(0,5),
 items:o.items,total:Number(o.total_q),status:o.estado,readAt:o.leido_en,customer:{clienteNombre:o.cliente_nombre,clienteTelefono:o.cliente_telefono,notasCliente:o.notas},clientCipher:null}));notify('order');
}
async function bootstrapPublic(){
 if(!enabled)return false;
 await Promise.all([loadConfig(),loadCatalog(false)]);
 return true;
}
function ready(){return readyPublic||(readyPublic=bootstrapPublic());}
async function isAuthorized(){
 const c=requireClient();const current=await c.auth.getUser();if(current.error||!current.data?.user){admin=false;return false;}
 const r=await c.from('admin_catalogo').select('user_id').eq('user_id',current.data.user.id).maybeSingle();fail(r);
 admin=!!r.data;return admin;
}
async function loadAdmin(){requireAdmin();if(loadingAdmin)return loadingAdmin;loadingAdmin=(async()=>{await Promise.all([loadConfig(),loadCategories(),loadCatalog(true),loadOrders()]);notify('sync');})();try{await loadingAdmin;}finally{loadingAdmin=null;}}
async function signIn(email,password){
 requireClient();const r=await client.auth.signInWithPassword({email,password});fail(r);
 if(!await isAuthorized()){await client.auth.signOut();throw Error('Tu cuenta no tiene permisos en admin_catalogo.');}
 await loadAdmin();return true;
}
async function restoreAdmin(){
 if(!enabled)return false;
 if(!await isAuthorized())return false;
 await loadAdmin();return true;
}
async function signOut(){admin=false;orders=[];adminProducts=[];if(client)await client.auth.signOut();notify('sync');}
async function writeSettings(patch){requireAdmin();settings={...settings,...patch};const r=await client.from('configuracion_sitio').update({marca:settings,updated_at:new Date().toISOString()}).eq('id',1).select('id');fail(r);if(!r.data?.length)throw Error('No tienes permiso para editar marca.');notify('settings');}
let saveDesignPromise=Promise.resolve();
function saveDesign(data){
 requireAdmin();design=oldBuilder.normalize(data);notify('design');
 const snapshot=clone(design);
 saveDesignPromise=saveDesignPromise.catch(()=>{}).then(async()=>{
  const safe=await serializeDesign(snapshot);
  const r=await client.from('configuracion_sitio').update({diseno:safe,updated_at:new Date().toISOString()}).eq('id',1).select('id');fail(r);
  if(!r.data?.length)throw Error('Sin autorización para guardar diseño.');
  // No sobrescribir cambios más nuevos en memoria con una respuesta antigua.
  const indicator=document.getElementById('builder-status');if(indicator)indicator.textContent='Diseño guardado en Supabase';
 }).catch(err=>{console.error('Error al guardar diseño',err);const indicator=document.getElementById('builder-status');if(indicator)indicator.textContent='ERROR: '+err.message;});
 return design;
}
async function saveProduct({id,fields,active,expectedRevision}){
 requireAdmin();
 const row=id?adminProducts.find(p=>p.id===id):null;
 if(id&&!row)throw Error('Producto no encontrado en el servidor.');
 if(row&&expectedRevision!==undefined&&row.revision!==expectedRevision)throw Error('Este producto cambió. Recarga antes de guardar.');
 let subId=fields.subcategoria_id||row?.fields?.subcategoria_id;
 if(!subId)subId=categoryList.find(x=>x.nombre.toLowerCase()===(fields.categoria||'').toLowerCase())?.id;
 if(!subId)throw Error('Elige una subcategoría del catálogo antes de guardar.');
 const name=String(fields.nombre||'').trim();if(!name)throw Error('Ingresa el nombre del producto.');
 const gallery=[];for(const url of [...new Set([fields.imagen,...(fields.imagenes||[])].filter(Boolean))].slice(0,5))gallery.push(await storeImage(url));
 const productData={nombre:name,subcategoria_id:subId,descripcion:String(fields.descripcion||'').slice(0,1400),linea:String(fields.linea||row?.fields.linea||'').slice(0,100),
 audiencia:['general','masculino','femenino'].includes(fields.audiencia)?fields.audiencia:row?.fields.audiencia||'general',edicion_limitada:!!(fields.edicion_limitada??row?.fields.edicion_limitada),
 publicado:!!active,imagenes:gallery,medidas:String(fields.medidas||'').slice(0,150),updated_at:new Date().toISOString()};
 const existing=row?.variants||[];
 let payloads;
 if(Array.isArray(fields._variantRows)&&fields._variantRows.length){
  payloads=fields._variantRows.map(v=>({
    nombre_variante:String(v.nombre_variante||'').trim(),
    precio_q:v.precio_q===''||v.precio_q==null?null:Number(v.precio_q),
    stock:v.stock===''||v.stock==null?null:Number(v.stock),
    sku:String(v.sku||'').trim()||null,imagen_url:gallery[0]||existing.find(x=>x.nombre_variante===v.nombre_variante)?.imagen_url||null,
    activo:!!active&&!!v.activo&&v.precio_q!==null&&v.precio_q!==''
  }));
 }else{
  const names=String(fields.variantes||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,30);
  const variantNames=names.length?names:['Única'];
  const rawPrice=fields.precio===''?null:Number(fields.precio);
  const rawStock=fields.stock===''?null:Number(fields.stock);
  payloads=variantNames.map((label,i)=>{
   const old=existing.find(x=>x.nombre_variante===label);
   return {nombre_variante:label,precio_q:variantNames.length>1&&old?.precio_q!=null?Number(old.precio_q):rawPrice,
     activo:!!active&&rawPrice!==null,imagen_url:gallery[0]||old?.imagen_url||null,
     stock:variantNames.length===1?rawStock:(old?.stock??null),
     sku:variantNames.length===1?(String(fields.sku||'').trim()||null):old?.sku||(i===0?(String(fields.sku||'').trim()||null):null)};
  });
 }
 if(!payloads.length||payloads.length>30||payloads.some(v=>!v.nombre_variante||v.precio_q!==null&&(!Number.isFinite(v.precio_q)||v.precio_q<0)||v.stock!==null&&(!Number.isInteger(v.stock)||v.stock<0)))
  throw Error('Revisa nombre, precio y stock de las variantes.');
 const rpc=await client.rpc('admin_guardar_producto',{
   p_id:id||null,p_expected_revision:row?.revision||null,
   p_producto:{...productData,slug:slugify(name)+'-'+randomId().slice(0,8)},p_variantes:payloads
 });fail(rpc);
 const productId=rpc.data;
 await loadCatalog(true);return {id:productId};
}
async function setActive(id,active){requireAdmin();const r=await client.from('productos').update({publicado:!!active}).eq('id',id).select('id');fail(r);if(!r.data?.length)throw Error('No se pudo cambiar publicación.');
 // Cada variante mantiene su propia disponibilidad.
 await loadCatalog(true);
}
async function removeProduct(id){requireAdmin();const r=await client.from('productos').delete().eq('id',id).select('id');fail(r);if(!r.data?.length)throw Error('No se pudo eliminar el producto.');await loadCatalog(true);}
async function createOrder(data){requireClient();const personal=data.personal||{};
 const request_id=data.requestId||randomId();
 const params={p_request_id:request_id,p_fecha:data.date,p_hora:data.time,p_cliente_nombre:personal.clienteNombre,
 p_cliente_telefono:personal.clienteTelefono,p_notas:personal.notasCliente||'',
 p_lineas:data.items.map(x=>({producto_id:x.id,variante:x.variant||'Única',cantidad:Number(x.qty)}))};
 const r=await client.rpc('crear_pedido_catalogo',params);fail(r);return {id:r.data};
}
async function markRead(id){requireAdmin();const r=await client.from('pedidos_web').update({leido_en:new Date().toISOString()}).eq('id',id);fail(r);await loadOrders();}
async function statusOrder(id,status){requireAdmin();if(!['Pendiente','Confirmado','Entregado','Cancelado'].includes(status))throw Error('Estado inválido.');const r=await client.from('pedidos_web').update({estado:status}).eq('id',id);fail(r);await loadOrders();}
const publicFields=p=>{const f={...p.public};delete f.sku;delete f.stock;return {id:p.id,...f,activoEnWeb:true,_variants:p._variants};};
const newSistema={...oldSistema,
 subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
 getProducts({publicOnly=false}={}){return publicOnly?publicProducts.map(publicFields):clone(adminProducts);},
 getProductForEdit:async id=>{requireAdmin();const p=adminProducts.find(p=>p.id===id);if(!p)throw Error('Producto inexistente');return clone(p);},
 saveProduct,setActive,deleteProduct:removeProduct,
 getOrders:()=>clone(admin?orders:[]),getAudit:()=>[],getAnalytics:()=>({visits:0,byDate:{}}),
 getSettings:()=>clone({...settings,whatsappNumber:settings.whatsappNumber||'',publicKey:null}),
 setSettings(patch){void writeSettings(patch).catch(err=>window.alert('No se pudo guardar la marca: '+err.message));},
 setPublicKey(){throw Error('Supabase Auth reemplaza la bóveda local.');},
 addOrder:createOrder,markRead,setOrderStatus:statusOrder,
 recordVisit(){},recordProductView(){},
 stats(){return {visits:0,products:adminProducts.length,active:adminProducts.filter(p=>p.activoEnWeb).length,orders:orders.length,unread:orders.filter(x=>!x.readAt).length};},
 posSnapshot(){throw Error('El módulo POS local está inhabilitado hasta implementar transacciones seguras.');},
 posCommit(){throw Error('El módulo POS local está inhabilitado en la versión con Supabase.');}
};
window.Sistema=Object.freeze(newSistema);
window.SiteBuilder=Object.freeze({...oldBuilder,read(){return design?clone(design):oldBuilder.makePreset('floreria');},save:saveDesign,
 subscribe(fn){listeners.add(ev=>{if(ev.type==='design')fn(window.SiteBuilder.read())});return()=>{};}});
window.Seguridad=Object.freeze({...oldSeguridad,isUnlocked:()=>admin,hasVault:()=>false,
 encryptInternal(){throw Error('No se usa bóveda local.');},decryptInternal:async()=>({}),
 decryptClient:async blob=>{if(!admin)throw Error('Sin permiso');if(blob?.customer)return blob.customer;throw Error('Datos privados solo en Supabase.');},
 logout(){void signOut();}});
window.SupabaseBridge=Object.freeze({enabled,client,ready,restoreAdmin,signIn,signOut,isAdmin:()=>admin,loadAdmin,loadOrders,loadCatalog,
 categories:()=>clone(categoryList),storeImage,saveDesign:()=>saveDesignPromise});
})();
