(() => {
  'use strict';
  const $ = s=>document.querySelector(s);
  const $$ = s=>[...document.querySelectorAll(s)];
  const e = Seguridad.esc;
  const money = amount=>`${window.SiteBuilder?.read().global.currencySymbol||'Q'} ${Number(amount||0).toLocaleString('es-GT',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const formatDate = iso => new Date(iso).toLocaleString('es-GT',{dateStyle:'medium',timeStyle:'short'});
  const fieldLabels={nombre:'Nombre del producto',precio:'Precio (Q)',categoria:'Categoría',imagen:'Imagen (URL o archivo)',descripcion:'Descripción',sku:'SKU interno',stock:'Stock disponible',medidas:'Medidas',variantes:'Variantes (separadas por coma)'};
  let editId=null,editRevision=null,galleryImages=[],currentTab='overview',knownOrders=new Set(),initialized=false,onlinePeers=new Map();
  const sessionId=crypto.randomUUID();
  const liveChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('catalogo-admin-presence'):null;
  let toastTimeout,bannerTimeout;
  function toast(msg){clearTimeout(toastTimeout);$('#toast').textContent=msg;$('#toast').hidden=false;toastTimeout=setTimeout(()=>$('#toast').hidden=true,4300);}
  function showBanner(msg){const b=$('#banner');b.textContent=`✦ ${msg}`;b.hidden=false;clearTimeout(bannerTimeout);bannerTimeout=setTimeout(()=>b.hidden=true,7500);}
  async function enterPanel(){
    $('#auth-screen').hidden=true;$('#app').hidden=false;
    knownOrders=new Set(Sistema.getOrders().map(o=>o.id));initialized=true;
    switchTab('overview');refresh();
  }
  async function boot(){
    $('#auth-title').textContent='Acceso de administrador';
    $('#auth-description').textContent='Inicia sesión con tu usuario de Supabase autorizado en admin_catalogo.';
    $('#auth-submit').textContent='Iniciar sesión segura →';
    if(!SupabaseBridge.enabled){toast('Configura URL y clave publicable en shared/supabase-config.js');return;}
    try{if(await SupabaseBridge.restoreAdmin())await enterPanel();}catch(err){toast('Error al cargar el panel: '+err.message);}
  }
  $('#auth-form').addEventListener('submit',async ev=>{
    ev.preventDefault();const btn=$('#auth-submit');btn.disabled=true;
    try{
      await SupabaseBridge.signIn($('#auth-email').value.trim(),$('#auth-password').value);
      $('#auth-password').value='';await enterPanel();
    }catch(err){toast(err.message||'No se pudo iniciar sesión.');}
    finally{btn.disabled=false;}
  });
  function switchTab(tab){if(!['overview','website','products','orders','brand','audit'].includes(tab))return;currentTab=tab;$$('.tab').forEach(el=>el.hidden=el.id!==`tab-${tab}`);$$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.tab===tab));$('#breadcrumb').textContent=({overview:'RESUMEN',website:'EDITOR WEB',products:'PRODUCTOS',orders:'PEDIDOS',pos:'ADMINISTRADOR DE VENTAS',brand:'MARCA',audit:'AUDITORÍA'})[tab];if(tab==='brand')loadBrand();if(tab==='pos')window.VentasPOS?.activate();if(tab==='website')window.SiteEditor?.show();refresh();}
  function renderStats(){const s=Sistema.stats();$('#stat-visits').textContent=s.visits.toLocaleString('es-GT');$('#stat-products').textContent=`${s.active} / ${s.products}`;$('#stat-orders').textContent=s.orders;$('#stat-unread').textContent=s.unread;$('#nav-unread').textContent=s.unread;$('#nav-unread').hidden=s.unread===0;}
  function renderChart(){const all=Sistema.getAnalytics().byDate;const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {day:d.toLocaleDateString('en-CA'),short:d.toLocaleDateString('es-GT',{weekday:'short'})};});const top=Math.max(1,...days.map(d=>all[d.day]||0));$('#visit-bars').innerHTML=days.map(d=>`<div class="bar-col"><b>${all[d.day]||0}</b><div class="bar" style="height:${Math.max(2,Math.round((all[d.day]||0)/top*155))}px"></div><span>${e(d.short)}</span></div>`).join('');}
  async function renderProducts(){const query=$('#admin-search').value.trim().toLowerCase();const products=Sistema.getProducts();const enriched=await Promise.all(products.map(async p=>{try{return {...p,fields:(await Sistema.getProductForEdit(p.id)).fields};}catch{return {...p,fields:p.public};}}));const filtered=enriched.filter(p=>`${p.fields.nombre||''} ${p.fields.sku||''} ${p.fields.categoria||''}`.toLowerCase().includes(query));$('#inventory-count').textContent=`${filtered.length} producto(s)`;$('#product-rows').innerHTML=filtered.length?filtered.map(p=>{
    const image=Seguridad.validImageURL(p.fields.imagen)||'../assets/producto-1.svg';
    return `<tr><td><div class="product-cell"><img class="product-thumb" src="${e(image)}" alt=""><div><strong>${e(p.fields.nombre||'Producto sin nombre')}</strong><small>${e(p.fields.categoria||'Sin categoría')} · ${e(p.fields.sku||'Sin SKU')}</small></div></div></td><td>${p.fields.precio!==''?money(p.fields.precio):'—'}</td><td>${p.fields.stock!==''?e(p.fields.stock):'—'}</td><td>${Number(p.vistas||0)}</td><td>${Number(p.vecesPedido||0)}</td><td><input class="inline-toggle" type="checkbox" data-publish="${e(p.id)}" aria-label="Publicar producto" ${p.activoEnWeb?'checked':''}></td><td><div class="action-group"><button title="Editar" data-edit="${e(p.id)}">Editar</button><button title="Eliminar" class="delete" data-delete="${e(p.id)}">✕</button></div></td></tr>`;
  }).join(''):'<tr><td colspan="7" class="empty">No se encontraron productos.</td></tr>';
  }
  async function renderOrders(){const orders=Sistema.getOrders();$('#order-count').textContent=`${orders.length} pedido(s)`;const decr=orders;$('#order-rows').innerHTML=decr.length?decr.map(o=>`<tr><td><strong>#${e(o.id.slice(0,8).toUpperCase())}</strong>${!o.readAt?' <span class="pill red">NUEVO</span>':''}<br><small class="muted">${e(formatDate(o.createdAt))}</small></td><td>${e(o.date)}<br><strong>${e(o.time)}</strong></td><td>${e(o.customer.clienteNombre||'—')}<br><small class="muted">${e(o.customer.clienteTelefono||'—')}</small></td><td>${o.items.reduce((sum,item)=>sum+item.cantidad,0)} unidad(es)</td><td><strong>${money(o.total)}</strong></td><td><select data-order-status="${e(o.id)}" aria-label="Estado pedido"><option ${o.status==='Pendiente'?'selected':''}>Pendiente</option><option ${o.status==='Confirmado'?'selected':''}>Confirmado</option><option ${o.status==='Entregado'?'selected':''}>Entregado</option><option ${o.status==='Cancelado'?'selected':''}>Cancelado</option></select></td><td><button class="btn light small" data-order-detail="${e(o.id)}">Ver detalle →</button></td></tr>`).join(''):'<tr><td colspan="7" class="empty">Todavía no hay pedidos. Abre el catálogo y programa uno de prueba.</td></tr>';
    $('#latest-orders').innerHTML=decr.slice(0,4).map(o=>`<div class="mini-order"><div><strong>${e(o.customer.clienteNombre||'Cliente')} ${!o.readAt?'●':''}</strong><small class="muted">${e(o.date)} · ${e(o.time)}</small></div><div><b>${money(o.total)}</b><br><span class="pill blue">${e(o.status)}</span></div></div>`).join('')||'<p class="empty">Los pedidos aparecerán aquí.</p>';
  }
  function renderAudit(){const entries=Sistema.getAudit().slice(0,100);$('#audit-list').innerHTML=entries.length?entries.map(a=>`<div class="audit-item"><div><strong>${e(a.action)}</strong><p class="muted" style="margin:5px 0">${e(a.detail)}</p></div><small>${e(formatDate(a.at))} · ${e(a.actor)}</small></div>`).join(''):'<div class="empty">Sin eventos todavía</div>';}
  function refresh(){if(!Seguridad.isUnlocked())return;Sistema.applyBrand();renderStats();if(currentTab==='overview')renderChart();if(currentTab==='products')renderProducts();if(currentTab==='orders'||currentTab==='overview')renderOrders();if(currentTab==='audit')renderAudit();}
  function loadBrand(){const s=Sistema.getSettings();$('#brand-name').value=s.brandName||'';$('#brand-primary').value=s.primaryColor||'#348eff';$('#brand-accent').value=s.accentColor||'#bcf733';$('#brand-logo').value=/^https?:/i.test(s.logo||'')?s.logo:'';$('#brand-whatsapp').value=s.whatsappNumber||'';}
  $('#brand-form').addEventListener('submit',ev=>{ev.preventDefault();try{Sistema.setSettings({brandName:$('#brand-name').value,primaryColor:$('#brand-primary').value,accentColor:$('#brand-accent').value,logo:$('#brand-logo').value||localLogo||Sistema.getSettings().logo||'',whatsappNumber:$('#brand-whatsapp').value});localLogo='';if(window.SiteBuilder){const cfg=SiteBuilder.read();cfg.global.brandName=$('#brand-name').value;cfg.global.primary=$('#brand-primary').value;cfg.global.accent=$('#brand-accent').value;cfg.global.logo=$('#brand-logo').value||localLogo||Sistema.getSettings().logo||'';cfg.global.whatsapp=$('#brand-whatsapp').value;SiteBuilder.save(cfg);}toast('Identidad visual actualizada.');}catch(err){toast(err.message);}});
  let localLogo='';
  async function imageAsDataURL(file){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Formato de imagen no válido (JPG, PNG, WebP).');
    if(file.size>4*1024*1024)throw Error('La imagen supera 4 MB.');
    const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('No se pudo leer imagen.'));reader.readAsDataURL(file);});
    const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Imagen inválida.'));image.src=base64;});
    let scale=Math.min(1,720/Math.max(img.naturalWidth,img.naturalHeight));
    for(let attempt=0;attempt<5;attempt++){
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/webp',Math.max(.43,.72-attempt*.08));
      if(result.length<=350000)return result;
      scale*=.78;
    }
    throw Error('Esta foto sigue siendo muy grande. Usa una imagen más pequeña.');
  }
  $('#brand-logo-file').addEventListener('change',async ev=>{try{localLogo=await imageAsDataURL(ev.target.files[0]);$('#brand-logo').value='';toast('Logotipo preparado. Pulsa Guardar.');}catch(err){toast(err.message);}});
  function fieldUI(f,p){const val=(f==='imagen' && String(p?.fields?.imagen||'').startsWith('data:')) ? '' : (p?.fields?.[f]??'');const visible=p?.visibility?.[f]??true;let input;if(f==='descripcion')input=`<textarea id="f-${f}" rows="3">${e(val)}</textarea>`;else input=`<input id="f-${f}" type="${['precio','stock'].includes(f)?'number':'text'}" ${['precio','stock'].includes(f)?'min="0" step="'+(f==='precio'?'0.01':'1')+'"':''} value="${e(val)}">`;
    return `<div class="editor-field"><div class="row"><label class="field-title" for="f-${f}">${e(fieldLabels[f])}</label><label class="switch"><input type="checkbox" id="v-${f}" ${visible?'checked':''}> Mostrar en Web</label></div>${input}${f==='imagen'?'<button class="btn light small gallery-add-url" type="button" id="gallery-add-url">+ Añadir URL a la galería</button><label class="field-title" for="image-file">O subir fotografías (hasta 5)</label><input class="upload-input" type="file" id="image-file" accept="image/jpeg,image/png,image/webp" multiple><div id="gallery-preview" class="gallery-preview"></div><small>Puedes añadir varias fotos, eliminarlas antes de guardar y elegir la portada (la primera foto). Las imágenes se comprimen para la versión local.</small>':''}</div>`;
  }
  function renderGallery(){
    const container=$('#gallery-preview');if(!container)return;
    container.innerHTML=galleryImages.length?galleryImages.map((src,i)=>`<div class="gallery-thumb"><img src="${e(src)}" alt="Foto ${i+1} del producto"><div class="gallery-thumb-tools"><button type="button" data-gallery-primary="${i}" title="Elegir como portada" aria-label="Poner foto ${i+1} de portada">${i===0?'★':'☆'}</button><button type="button" data-gallery-remove="${i}" title="Eliminar foto" aria-label="Eliminar foto ${i+1}">✕</button></div></div>`).join(''):'<span class="muted minor">Todavía no agregaste fotos. El catálogo usará la imagen de muestra.</span>';
  }
  function addGalleryURL(){
    const input=$('#f-imagen');const src=Seguridad.validImageURL(input.value.trim());
    if(!src){toast('Escribe una URL http(s) válida.');return;}
    if(galleryImages.length>=5){toast('Máximo 5 fotografías por producto.');return;}
    if(!galleryImages.includes(src))galleryImages.push(src);
    input.value='';renderGallery();
  }
  let variantDraft=[];
  function drawVariantRows(){
    $('#variant-editor-rows').innerHTML=variantDraft.map((v,i)=>`<div class="editor-field" data-variant-row="${i}" style="padding:12px;border:1px solid var(--line,#ddd);border-radius:12px;margin:10px 0"><div class="row between"><strong>Variante ${i+1}</strong><button type="button" class="btn light small" data-remove-variant="${i}" ${variantDraft.length===1?'disabled':''}>Eliminar</button></div><div class="field-list"><label>Nombre / tono<input data-v-field="nombre_variante" value="${e(v.nombre_variante||'')}" maxlength="150" required></label><label>Precio (Q)<input data-v-field="precio_q" type="number" min="0" step="0.01" value="${e(v.precio_q??'')}"></label><label>Stock por variante<input data-v-field="stock" type="number" min="0" step="1" value="${e(v.stock??'')}"></label><label>SKU<input data-v-field="sku" maxlength="120" value="${e(v.sku||'')}"></label><label class="switch"><input type="checkbox" data-v-field="activo" ${v.activo?'checked':''}> Disponible en la web</label></div></div>`).join('');
  }
  function collectVariants(){return [...document.querySelectorAll('[data-variant-row]')].map(row=>{
    const val=k=>row.querySelector(`[data-v-field="${k}"]`).value.trim();
    return {nombre_variante:val('nombre_variante'),precio_q:val('precio_q')===''?null:Number(val('precio_q')),
       stock:val('stock')===''?null:Number(val('stock')),sku:val('sku')||null,activo:row.querySelector('[data-v-field="activo"]').checked};
  });}
  $('#add-product-variant').addEventListener('click',()=>{
    variantDraft=collectVariants();if(variantDraft.length>=30)return toast('Máximo 30 variantes por producto.');
    variantDraft.push({nombre_variante:'',precio_q:null,stock:null,sku:null,activo:true});drawVariantRows();
  });
  $('#variant-editor-rows').addEventListener('click',ev=>{
    const b=ev.target.closest('[data-remove-variant]');if(!b)return;
    variantDraft=collectVariants().filter((_,i)=>i!==Number(b.dataset.removeVariant));drawVariantRows();
  });
  async function openProduct(id){try{
    const p=id?await Sistema.getProductForEdit(id):null;
    editId=id||null;editRevision=p?.revision??null;
    galleryImages=Array.isArray(p?.fields?.imagenes)&&p.fields.imagenes.length?[...p.fields.imagenes]:[p?.fields?.imagen].filter(Boolean);
    $('#dynamic-fields').innerHTML=Sistema.FIELDS.filter(f=>!['categoria','precio','stock','sku','variantes'].includes(f)).map(f=>fieldUI(f,p)).join('');const cats=SupabaseBridge.categories();$('#product-subcategory').innerHTML='<option value="">Selecciona una subcategoría</option>'+cats.map(c=>`<option value="${e(c.id)}">${e(c.categorias?.nombre||'Otras')} · ${e(c.nombre)}</option>`).join('');$('#product-subcategory').value=p?.fields?.subcategoria_id||'';$('#product-line').value=p?.fields?.linea||'';$('#product-audience').value=p?.fields?.audiencia||'general';variantDraft=p?.variants?.length?p.variants.map(v=>({nombre_variante:v.nombre_variante,precio_q:v.precio_q,stock:v.stock,sku:v.sku,activo:v.activo})):[{nombre_variante:'Única',precio_q:null,stock:null,sku:null,activo:true}];drawVariantRows();
    if($('#f-imagen'))$('#f-imagen').value='';
    renderGallery();$('#active-on-web').checked=p?.activoEnWeb??true;
    $('#product-dialog-title').textContent=id?'Editar producto':'Nuevo producto';$('#product-dialog').showModal();
  }catch(err){toast(err.message);}}
  $('#dynamic-fields').addEventListener('click',ev=>{
    if(ev.target.closest('#gallery-add-url'))addGalleryURL();
    const primary=ev.target.closest('[data-gallery-primary]');
    if(primary){const i=Number(primary.dataset.galleryPrimary);const [src]=galleryImages.splice(i,1);galleryImages.unshift(src);renderGallery();}
    const remove=ev.target.closest('[data-gallery-remove]');
    if(remove){galleryImages.splice(Number(remove.dataset.galleryRemove),1);renderGallery();}
  });
  $('#dynamic-fields').addEventListener('change',async ev=>{
    if(ev.target.id!=='image-file')return;
    const files=[...ev.target.files];
    if(files.length+galleryImages.length>5){toast('Puedes guardar hasta 5 fotos por producto.');ev.target.value='';return;}
    try{for(const file of files){galleryImages.push(await imageAsDataURL(file));}renderGallery();toast('Fotos preparadas. Pulsa Guardar producto.');}
    catch(err){toast(err.message);}finally{ev.target.value='';}
  });
  $('#product-form').addEventListener('submit',async ev=>{ev.preventDefault();const btn=$('#save-product-btn');btn.disabled=true;
    try{
      // Si se dejó una URL sin añadir, se añade al guardar.
      const pending=$('#f-imagen')?.value.trim();
      if(pending){const safe=Seguridad.validImageURL(pending);if(!safe)throw Error('La URL de la imagen no es válida.');if(!galleryImages.includes(safe)){if(galleryImages.length>=5)throw Error('Máximo cinco fotos.');galleryImages.push(safe);}}
      const fields={},visibility={};Sistema.FIELDS.filter(f=>!['categoria','precio','stock','sku','variantes'].includes(f)).forEach(f=>{fields[f]=$(`#f-${f}`).value;visibility[f]=$(`#v-${f}`).checked;});
      fields._variantRows=collectVariants();if(!fields._variantRows.length)throw Error('Agrega una variante');fields.categoria='';fields.subcategoria_id=$('#product-subcategory').value;fields.linea=$('#product-line').value.trim();fields.audiencia=$('#product-audience').value;fields.imagen=galleryImages[0]||'';fields.imagenes=[...galleryImages];
      await Sistema.saveProduct({id:editId,fields,visibility,active:$('#active-on-web').checked,expectedRevision:editRevision??undefined});
      $('#product-dialog').close();toast('Producto y galería guardados.');refresh();
    }catch(err){toast(err.message)}finally{btn.disabled=false;}
  });
  async function openOrder(id){const o=Sistema.getOrders().find(x=>x.id===id);if(!o)return;const customer=o.customer;const rows=o.items.map(i=>`<div class="detail-line"><div><strong>${e(i.nombre)}</strong><div class="muted">${i.cantidad} × ${money(i.precioUnitario)} ${i.variante?'· '+e(i.variante):''}</div></div><strong>${money(i.subtotal)}</strong></div>`).join('');$('#order-detail').innerHTML=`<div class="detail-list"><div><strong>Cliente</strong><p>${e(customer.clienteNombre)} · ${e(customer.clienteTelefono)}</p></div><div><strong>Fecha y hora de entrega solicitada</strong><p>${e(o.date)} a las ${e(o.time)}</p></div><div><strong>Productos</strong>${rows}</div><div class="detail-line"><strong>Total estimado</strong><strong>${money(o.total)}</strong></div><div><strong>Notas</strong><p>${e(customer.notasCliente)||'Sin notas'}</p></div><div class="muted minor">Solicitud creada: ${e(formatDate(o.createdAt))}</div></div>`;await Sistema.markRead(id);$('#order-dialog').showModal();refresh();}
  document.addEventListener('click',ev=>{const t=ev.target.closest('button');if(!t)return;if(t.dataset.tab)switchTab(t.dataset.tab);if(t.dataset.action==='new-product')openProduct();if(t.dataset.edit)openProduct(t.dataset.edit);if(t.dataset.delete&&confirm('¿Eliminar definitivamente este producto?')){Sistema.deleteProduct(t.dataset.delete).then(()=>{toast('Producto eliminado.');refresh();}).catch(err=>toast(err.message));}if(t.dataset.orderDetail)openOrder(t.dataset.orderDetail);if(t.dataset.close)document.getElementById(t.dataset.close)?.close();if(t.hasAttribute('data-theme-toggle'))Sistema.toggleTheme();});
  document.addEventListener('change',ev=>{const t=ev.target;if(t.dataset.publish){Sistema.setActive(t.dataset.publish,t.checked).then(()=>{toast('Publicación actualizada.');refresh();}).catch(err=>{t.checked=!t.checked;toast(err.message);});}if(t.dataset.orderStatus){Sistema.setOrderStatus(t.dataset.orderStatus,t.value).then(()=>{toast('Estado actualizado.');refresh();}).catch(err=>toast(err.message));}});
  $('#admin-search').addEventListener('input',()=>renderProducts());
  $('#logout').addEventListener('click',async()=>{await SupabaseBridge.signOut();initialized=false;$('#auth-screen').hidden=false;$('#app').hidden=true;liveChannel?.postMessage({type:'bye',id:sessionId});boot();});
  let audioContext=null;
  async function sound(){try{audioContext=audioContext||new (window.AudioContext||window.webkitAudioContext)();await audioContext.resume();const o=audioContext.createOscillator();const gain=audioContext.createGain();o.type='sine';o.frequency.setValueAtTime(660,audioContext.currentTime);o.frequency.exponentialRampToValueAtTime(900,audioContext.currentTime+.14);gain.gain.setValueAtTime(.08,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.35);o.connect(gain);gain.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.35);}catch{}}
  $('#notifications').addEventListener('click',async()=>{try{await sound();if('Notification' in window){const r=await Notification.requestPermission();toast(r==='granted'?'Notificaciones activadas.':'Alertas visuales y sonoras habilitadas.');}else toast('Alertas sonoras habilitadas.');}catch{toast('El navegador no permite notificaciones aquí.');}});
  function notifyOrders(){if(!initialized)return;const orders=Sistema.getOrders();const newly=orders.filter(o=>!knownOrders.has(o.id));orders.forEach(o=>knownOrders.add(o.id));if(newly.length){showBanner(`¡${newly.length} pedido(s) nuevo(s)! Revisa la bandeja.`);sound();if('Notification' in window&&Notification.permission==='granted')new Notification('Nuevo pedido programado',{body:'Hay una nueva solicitud en el catálogo.'});}}
  Sistema.subscribe(evt=>{if(!Seguridad.isUnlocked())return;if(evt.type==='order'||evt.type==='sync')notifyOrders();refresh();});
  function presenceTick(){if(!initialized)return;const now=Date.now();onlinePeers.set(sessionId,now);liveChannel?.postMessage({type:'ping',id:sessionId});onlinePeers.forEach((stamp,id)=>{if(now-stamp>40000)onlinePeers.delete(id)});$('#online-count').textContent=`● ${onlinePeers.size} pestaña(s) admin`;}
  if(liveChannel)liveChannel.onmessage=ev=>{const msg=ev.data||{};if(msg.type==='bye')onlinePeers.delete(msg.id);if(msg.type==='ping'||msg.type==='hello'){onlinePeers.set(msg.id,Date.now());if(msg.type==='hello'&&initialized)liveChannel.postMessage({type:'ping',id:sessionId});}if(initialized)$('#online-count').textContent=`● ${onlinePeers.size||1} pestaña(s) admin`;};
  setInterval(presenceTick,15000);window.addEventListener('beforeunload',()=>liveChannel?.postMessage({type:'bye',id:sessionId}));
  boot();
})();
