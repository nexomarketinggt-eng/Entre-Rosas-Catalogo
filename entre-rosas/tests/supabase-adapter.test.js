const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
function start(){
 const queries=[];
 const mock={
  from(table){
   const q={table,select(selection){queries.push([table,selection]);return q;},eq(){return q;},order(){return q;},maybeSingle:async()=>({data:table==='configuracion_sitio'?{diseno:{sections:[{id:'s-01',type:'hero',title:'Prueba'}]},marca:{brandName:'Belleza'}}:null,error:null}),then(resolve){resolve({data:table==='productos'?[{id:'5a4bfeee-1234-4567-8901-123456789012',nombre:'Labial',publicado:true,descripcion:'',subcategoria_id:'9b4bfeee-1234-4567-8901-123456789012',imagenes:[],subcategorias:{id:'9b4bfeee-1234-4567-8901-123456789012',nombre:'Labiales y brillos',categorias:{nombre:'Maquillaje'}},variantes_producto:[{id:'9',nombre_variante:'Única',precio_q:180,imagen_url:'https://example.com/img.png',activo:true}],revision:1}]:[],error:null});}
   };return q;
  },
  auth:{getUser:async()=>({data:{user:null}}),signInWithPassword:async()=>({data:{},error:null}),signOut:async()=>({})}
 };
 const original={FIELDS:['nombre','precio','sku','stock'],toggleTheme(){},applyBrand(){}};
 const builder={makePreset:()=>({sections:[],global:{}}),normalize:x=>x,cleanURL:x=>x,cleanImage:x=>x};
 const win={SUPABASE_CONFIG:{url:'https://abcdef.supabase.co',publishableKey:'sb_publishable_test'},supabase:{createClient:()=>mock},Sistema:original,SiteBuilder:builder,Seguridad:{}};
 const context={window:win,crypto:webcrypto,structuredClone,console,fetch,document:{getElementById:()=>null}};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../shared/supabase-bridge.js'),'utf8'),context);
 return {win,queries};
}
test('visitante solo recibe catálogo publicado y no datos admin',async()=>{
 const {win,queries}=start();await win.SupabaseBridge.ready();
 const products=win.Sistema.getProducts({publicOnly:true});assert.equal(products.length,1);
 assert.equal(products[0].precio,180);assert.equal(products[0].categoria,'Maquillaje');
 assert.equal(products[0].sku,undefined);assert.equal(win.Sistema.getProducts().length,0);
 assert.deepEqual(win.Sistema.getOrders(),[]);assert.equal(win.SupabaseBridge.isAdmin(),false);
 assert.ok(!queries.find(x=>x[0]==='productos')[1].includes('sku'));
 await assert.rejects(win.Sistema.saveProduct({fields:{nombre:'Malo'}}),/permiso/);
});
