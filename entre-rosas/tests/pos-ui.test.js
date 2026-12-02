const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {webcrypto}=require('node:crypto');
const rootDir=path.resolve(__dirname,'..');
function uiHarness(){
  const storage=new Map();
  const elements={
    '#pos-root':{innerHTML:'',addEventListener(){}},
    '#tab-pos':{hidden:false}
  };
  const document={querySelector:s=>elements[s]||null,querySelectorAll:()=>[],createElement:()=>({addEventListener(){},style:{},setAttribute(){},appendChild(){},showModal(){}}),body:{appendChild(){}},documentElement:{dataset:{},style:{setProperty(){}}}};
  const x={console,crypto:webcrypto,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v))},location:{href:'https://demotienda-gt.netlify.app/admin/admin.html'},document,URL,TextEncoder,TextDecoder,Uint8Array,structuredClone,atob,btoa,setTimeout,clearTimeout,Date,BroadcastChannel:undefined};x.window=x;x.window.addEventListener=()=>{};x.window.matchMedia=()=>({matches:false});vm.createContext(x);
  for(const file of ['shared/crypto-security.js','shared/db.js','shared/pos-db.js','admin/ventas.js'])vm.runInContext(fs.readFileSync(path.join(rootDir,file),'utf8'),x);
  return {x,elements};
}
test('POS admin section renders with catalog products and all navigation areas',async()=>{
  const {x,elements}=uiHarness(),pub=await x.Seguridad.setup('test-pos-demo-password-123');x.Sistema.setPublicKey(pub);
  x.VentasPOS.activate();
  await new Promise(r=>setTimeout(r,10));
  const out=elements['#pos-root'].innerHTML;
  for(const label of ['Administrador de ventas','Punto de venta','Caja','Inventario','Clientes y créditos','Proveedores','Reportes','Equipo','Producto Esencial','Registrar venta']) assert.ok(out.includes(label),`Missing ${label}`);
  assert.ok(out.includes('Sin turno')||out.includes('Caja cerrada'));
});
