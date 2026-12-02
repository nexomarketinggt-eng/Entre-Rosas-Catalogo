/* Adaptador local para demo. Contrato público Sistema.* reutilizable con Firebase. */
(() => {
  'use strict';
  const DB_KEY = 'entrerosas_data_v1';
  const PRODUCTS_EDITED_KEY = 'entrerosas_products_edited_v1';
  const FIELDS = ['nombre','precio','categoria','imagen','descripcion','sku','stock','medidas','variantes'];
  const emitter = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB_KEY) : null;
  const now = () => new Date().toISOString();
  const uid = () => typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const demoImage = type => type === 1 ? '../assets/producto-1.svg' : '../assets/producto-2.svg';
  const vis = () => Object.fromEntries(FIELDS.map(x=>[x,true]));
  const seed = () => {const start = ({
    version:2, revision:1, updatedAt:now(),
    settings:{brandName:'Entre Rosas',primaryColor:'#25422f',accentColor:'#c8d5a9',logo:'',whatsappNumber:'',publicKey:null},
    analytics:{visits:0,byDate:{}},
    products:[
      {id:'demo-01',activoEnWeb:true,public:{nombre:'Producto Esencial',precio:295,categoria:'Colección',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Un producto versátil para presentar tu negocio.',sku:'ROS-012',stock:20,medidas:'Mediano',variantes:'Rosado, Rojo, Blanco'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-02',activoEnWeb:true,public:{nombre:'Kit de Bienvenida',precio:395,categoria:'Packs',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Personaliza este kit desde el panel administrativo.',sku:'ARR-021',stock:12,medidas:'Grande',variantes:'Pastel, Vibrante'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-03',activoEnWeb:true,public:{nombre:'Selección Especial',precio:235,categoria:'Destacados',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Una selección de tus mejores productos.',sku:'GIR-007',stock:18,medidas:'Mediano',variantes:'Amarillo, Con rosas'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-04',activoEnWeb:true,public:{nombre:'Producto Premium',precio:325,categoria:'Colección',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Calidad y estilo para tus clientes.',sku:'ROS-018',stock:14,medidas:'Mediano',variantes:'Rosa pastel, Crema'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-05',activoEnWeb:true,public:{nombre:'Accesorio Diario',precio:195,categoria:'Accesorios',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Pequeños detalles, grandes posibilidades.',sku:'DET-003',stock:23,medidas:'Pequeño',variantes:'Rosado, Amarillo'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-06',activoEnWeb:true,public:{nombre:'Colección Signature',precio:495,categoria:'Premium',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Una propuesta de mayor valor para tu catálogo.',sku:'PRE-032',stock:8,medidas:'Grande',variantes:'Rosado, Blanco'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-07',activoEnWeb:true,public:{nombre:'Edición Limitada',precio:350,categoria:'Especiales',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Un producto que destaca en tu tienda.',sku:'GRD-011',stock:15,medidas:'Mediano',variantes:'Borgoña, Rosado'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()},
      {id:'demo-08',activoEnWeb:true,public:{nombre:'Producto Favorito',precio:275,categoria:'Destacados',imagen:'../assets/producto-1.svg',imagenes:['../assets/producto-1.svg'],descripcion:'Tu producto de mayor demanda.',sku:'GIR-012',stock:17,medidas:'Grande',variantes:'Clásico, Con rosas'},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()}
    ],
    orders:[],audit:[]
  });
    const published=window.PublishedSite?.products;
    if(Array.isArray(published)) start.products=published.slice(0,500).filter(p=>p && typeof p==='object').map(p=>({id:String(p.id||uid()),activoEnWeb:p.activoEnWeb!==false,public:{...p},visibility:vis(),privateBlob:null,vistas:0,vecesPedido:0,revision:1,createdAt:now(),updatedAt:now()}));
    return start;
  };
  let memory = null;
  function ensurePOS(db) {
    if (!db.pos || typeof db.pos !== 'object') db.pos = {};
    for (const key of ['sales','expenses','cashSessions','customers','suppliers','receivables','payables','supplies','stockMovements','employees']) {
      if (!Array.isArray(db.pos[key])) db.pos[key] = [];
    }
    if (!db.pos.recipes || typeof db.pos.recipes !== 'object') db.pos.recipes = {};
    return db;
  }
  function read() {
    try { return ensurePOS(JSON.parse(localStorage.getItem(DB_KEY)) || seed()); }
    catch { return ensurePOS(memory || seed()); }
  }
  function emit(type, detail) { emitter.forEach(fn=>{try{fn({type,detail})}catch(e){console.error(e)}}); }
  function save(db,type,detail) {
    db.revision = (db.revision || 0)+1; db.updatedAt=now();
    try { localStorage.setItem(DB_KEY,JSON.stringify(db)); } catch(e) { throw Error('Almacenamiento local lleno. Usa imágenes pequeñas o Firebase Storage.'); }
    memory = db;
    emit(type,detail);
    channel?.postMessage({type,detail});
    return db;
  }
  if (!window.SUPABASE_CONFIG && !localStorage.getItem(DB_KEY)) { try{ localStorage.setItem(DB_KEY,JSON.stringify(seed())); }catch{} }
  window.addEventListener('storage',e=>{ if(e.key===DB_KEY){memory=read();emit('sync');} });
  if (channel) channel.onmessage=e=>{memory=read();emit(e.data?.type||'sync',e.data?.detail);};
  const subscribe = fn => { emitter.add(fn);return()=>emitter.delete(fn); };
  const withVariants = p => {
    if(Array.isArray(p._variants))return p;
    const names=String(p.variantes||'').split(',').map(x=>x.trim()).filter(Boolean);
    return {...p,_variants:(names.length?names:['Única']).map(nombre=>({nombre,precio:typeof p.precio==='number'?p.precio:null,activo:true}))};
  };
  const getProducts = ({publicOnly=false}={}) => {
    if(publicOnly && !localStorage.getItem(PRODUCTS_EDITED_KEY) && Array.isArray(window.PublishedSite?.products)) {
      return structuredClone(window.PublishedSite.products.filter(p=>p.activoEnWeb!==false).map(p=>withVariants({...p,activoEnWeb:true})));
    }
    return read().products.filter(p=>!publicOnly||p.activoEnWeb).map(p=>publicOnly?withVariants({id:p.id,...p.public,activoEnWeb:true}):structuredClone(p));
  };
  const getSettings = ({publicOnly=false}={}) => {const s=read().settings;return structuredClone({...s,whatsappNumber:s.whatsappNumber ?? ''});};
  const getOrders = () => structuredClone(read().orders).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const getAudit = () => structuredClone(read().audit).reverse();
  const getAnalytics = () => structuredClone(read().analytics);
  function log(db,action,detail,actor='admin') {
    db.audit.push({id:uid(),at:now(),actor,action,detail:String(detail).slice(0,120)});
    if(db.audit.length>400) db.audit.shift();
  }
  const normalized = values => {
    const out={};
    FIELDS.forEach(f=>{
      const raw=values[f];
      if(f==='precio'||f==='stock') out[f] = raw===''||raw===null||raw===undefined ? '' : Math.max(0,Number(raw)||0);
      else out[f]=String(raw??'').trim().slice(0,f==='imagen'?2000000:(f==='descripcion'?1400:1500));
    });
    out.imagen=Seguridad.validImageURL(out.imagen);
    // `imagenes` es una galería adicional de máximo cinco fotografías. Su privacidad
    // depende del mismo interruptor de visibilidad que el campo principal `imagen`.
    const rawGallery=Array.isArray(values.imagenes)?values.imagenes:[];
    out.imagenes=[...new Set(rawGallery.map(Seguridad.validImageURL).filter(Boolean))].slice(0,5);
    if(out.imagen && !out.imagenes.includes(out.imagen))out.imagenes=[out.imagen,...out.imagenes].slice(0,5);
    if(!out.imagen && out.imagenes.length)out.imagen=out.imagenes[0];
    // localStorage no está hecho para bibliotecas de medios grandes.
    if(out.imagenes.some(x=>x.length>430000))throw Error('Una fotografía es muy grande. Optimízala antes de subirla.');
    if(out.imagenes.reduce((sum,x)=>sum+x.length,0)>1450000)throw Error('La galería excede el tamaño local. Reduce las imágenes o usa Firebase Storage.');
    return out;
  };
  async function saveProduct({id,fields,visibility,active,expectedRevision}) {
    if(!Seguridad.isUnlocked()) throw Error('Inicia sesión antes de editar.');
    const values=normalized(fields);
    const checked=Object.fromEntries(FIELDS.map(f=>[f,Boolean(visibility[f])]));
    const publicData={}; const privateData={};
    FIELDS.forEach(f=>{ if(checked[f]) publicData[f]=values[f]; else privateData[f]=values[f]; });
    // Nunca filtrar la galería si el administrador ocultó las imágenes.
    if(checked.imagen)publicData.imagenes=values.imagenes;
    else privateData.imagenes=values.imagenes;
    const privateBlob=Object.keys(privateData).length ? await Seguridad.encryptInternal(privateData):null;
    const db=read(); const found=db.products.find(p=>p.id===id);
    if(found && expectedRevision!==undefined && expectedRevision!==found.revision) throw Error('Conflicto: otro operador modificó este producto. Recarga su edición.');
    if(!found && db.products.length>=5000) throw Error('Demasiados productos para este prototipo local.');
    const product={id:found?.id||uid(),activoEnWeb:Boolean(active),public:publicData,visibility:checked,privateBlob,
      vistas:found?.vistas||0,vecesPedido:found?.vecesPedido||0,revision:(found?.revision||0)+1,createdAt:found?.createdAt||now(),updatedAt:now()};
    if(found) db.products[db.products.findIndex(p=>p.id===found.id)]=product;else db.products.push(product);
    localStorage.setItem(PRODUCTS_EDITED_KEY,'1');
    log(db,found?'Actualizar producto':'Crear producto',values.nombre||product.id);
    save(db,'products',{id:product.id}); return product;
  }
  async function getProductForEdit(id) {
    if(!Seguridad.isUnlocked()) throw Error('Inicia sesión.');
    const p=read().products.find(p=>p.id===id);
    if(!p) throw Error('Producto inexistente');
    return {...p,fields:{...p.public,...await Seguridad.decryptInternal(p.privateBlob)}};
  }
  function setActive(id,active) {
    if(!Seguridad.isUnlocked()) throw Error('Inicia sesión.');
    const db=read();const p=db.products.find(x=>x.id===id);
    if(!p) return;
    p.activoEnWeb=Boolean(active);p.revision++;p.updatedAt=now();log(db,active?'Publicar':'Ocultar',p.public.nombre||id);
    localStorage.setItem(PRODUCTS_EDITED_KEY,'1');save(db,'products',{id});
  }
  function deleteProduct(id) {
    if(!Seguridad.isUnlocked()) throw Error('Inicia sesión.');
    const db=read();const p=db.products.find(x=>x.id===id);
    if(!p)return;
    db.products=db.products.filter(p=>p.id!==id);log(db,'Eliminar producto',p.public.nombre||id);localStorage.setItem(PRODUCTS_EDITED_KEY,'1');save(db,'products',{id});
  }
  function setSettings(patch) {
    if(!Seguridad.isUnlocked()) throw Error('Inicia sesión.');
    const db=read();const safe={};
    if('brandName' in patch) safe.brandName=String(patch.brandName).slice(0,70);
    for(const key of ['primaryColor','accentColor']) if(/^#[0-9a-f]{6}$/i.test(patch[key]||''))safe[key]=patch[key];
    if('logo' in patch) safe.logo=Seguridad.validImageURL(patch.logo);
    if('whatsappNumber' in patch){
      const digits=String(patch.whatsappNumber||'').replace(/\D/g,'');
      if(digits && !/^\d{8,15}$/.test(digits)) throw Error('WhatsApp debe tener 8 a 15 dígitos con código de país.');
      safe.whatsappNumber=digits;
    }
    db.settings={...db.settings,...safe};log(db,'Actualizar marca',safe.brandName||'Colores / logo');save(db,'settings');
  }
  function setPublicKey(jwk) {
    if(!Seguridad.isUnlocked()) throw Error('Se requiere desbloquear la bóveda.');
    const db=read();db.settings.publicKey=jwk;log(db,'Inicializar seguridad','Clave pública para pedidos');save(db,'settings');
  }
  function recordVisit() {
    const db=read();const day=new Date().toLocaleDateString('en-CA');
    db.analytics.visits++;db.analytics.byDate[day]=(db.analytics.byDate[day]||0)+1;
    save(db,'visit');
  }
  function recordProductView(id) {
    const db=read();const p=db.products.find(p=>p.id===id&&p.activoEnWeb);
    if(!p)return;
    p.vistas++;save(db,'view',{id});
  }
  function addOrder({date,time,items,clientCipher,requestId}) {
    if(!clientCipher?.wrappedKey) throw Error('Datos de contacto no cifrados.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))throw Error('Fecha u hora inválida.');
    if(new Date(`${date}T${time}:00`).getTime()<Date.now()-60000)throw Error('Elige una fecha y hora futura.');
    if(!Array.isArray(items)||!items.length||items.length>40)throw Error('Carrito inválido.');
    const db=read();
    if(db.orders.some(x=>x.requestId===requestId))throw Error('Este pedido ya se registró.');
    const orderItems=[];let total=0;
    for(const item of items){
      const p=db.products.find(x=>x.id===item.id&&x.activoEnWeb);
      const qty=Number(item.qty);
      if(!p||!Number.isInteger(qty)||qty<1||qty>99||typeof p.public.precio!=='number') throw Error('Verifica los artículos y sus precios.');
      const vars=String(p.public.variantes||'').split(',').map(x=>x.trim()).filter(Boolean);
      if(item.variant && !vars.includes(item.variant))throw Error('Variante no disponible.');
      const line=Number((p.public.precio*qty).toFixed(2));total+=line;p.vecesPedido+=qty;
      orderItems.push({id:p.id,nombre:p.public.nombre||'Producto',cantidad:qty,variante:item.variant||'',precioUnitario:p.public.precio,subtotal:line});
    }
    total=Number(total.toFixed(2));
    const order={id:uid(),requestId:requestId||uid(),createdAt:now(),date,time,items:orderItems,total,status:'Pendiente',readAt:null,clientCipher,revision:1};
    db.orders.push(order);save(db,'order',{id:order.id});return order;
  }
  function markRead(id) {if(!Seguridad.isUnlocked())throw Error('Inicia sesión.');const db=read();const order=db.orders.find(x=>x.id===id);if(!order||order.readAt)return;order.readAt=now();order.revision++;save(db,'orders',{id});}
  function setOrderStatus(id,status) {if(!Seguridad.isUnlocked())throw Error('Inicia sesión.');if(!['Pendiente','Confirmado','Entregado','Cancelado'].includes(status))throw Error('Estado inválido.');const db=read();const order=db.orders.find(x=>x.id===id);if(!order)throw Error('Pedido inexistente.');order.status=status;order.revision++;log(db,'Cambiar estado pedido',`${id.slice(0,8)}: ${status}`);save(db,'orders',{id});}
  // API administrativa separada para POS: una escritura por transacción local.
  // No proporciona atomicidad entre dispositivos ni permisos reales de servidor.
  function posSnapshot() {
    if (!Seguridad.isUnlocked()) throw Error('Desbloquea la bóveda para gestionar ventas.');
    return structuredClone(read().pos);
  }
  function posCommit(action, mutator) {
    if (!Seguridad.isUnlocked()) throw Error('Debes desbloquear el panel administrativo.');
    const db = read();
    const result = mutator(db);
    log(db,action, 'Módulo POS demo');
    const touchesProducts = action === 'Registrar venta' || action === 'Ajuste inventario';
    if (touchesProducts) localStorage.setItem(PRODUCTS_EDITED_KEY,'1');
    save(db,touchesProducts?'products':'pos',{action});
    return result;
  }
  function stats(){const db=read();return{visits:db.analytics.visits,active:db.products.filter(p=>p.activoEnWeb).length,products:db.products.length,orders:db.orders.length,unread:db.orders.filter(o=>!o.readAt).length};}
  function applyBrand(){const s=getSettings({publicOnly:true});document.documentElement.style.setProperty('--primary-color',s.primaryColor);document.documentElement.style.setProperty('--accent-color',s.accentColor);document.querySelectorAll('[data-brand-name]').forEach(n=>n.textContent=s.brandName||'Mi catálogo');document.querySelectorAll('[data-brand-logo]').forEach(img=>{if(s.logo){img.src=s.logo;img.hidden=false;}else img.hidden=true;});}
  const THEME_KEY='entrerosas_theme_v1';
  function theme(){return localStorage.getItem(THEME_KEY)||'light';}
  function applyTheme(){document.documentElement.dataset.theme=theme();}
  function toggleTheme(){localStorage.setItem(THEME_KEY,theme()==='dark'?'light':'dark');applyTheme();}
  window.addEventListener('storage',e=>{if(e.key===THEME_KEY)applyTheme()});
  window.Sistema=Object.freeze({DB_KEY,FIELDS,subscribe,getProducts,getProductForEdit,saveProduct,setActive,deleteProduct,getSettings,setSettings,setPublicKey,getOrders,getAudit,getAnalytics,recordVisit,recordProductView,addOrder,markRead,setOrderStatus,posSnapshot,posCommit,stats,applyBrand,applyTheme,toggleTheme,theme});
  applyTheme();
})();
