const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const {webcrypto}=require('node:crypto');
const root=path.join(__dirname,'..');
function runtime(){
  const db=new Map(),storage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,String(v)),removeItem:k=>db.delete(k)};
  const x={console,crypto:webcrypto,localStorage:storage,document:{documentElement:{dataset:{},style:{setProperty(){}}},querySelectorAll(){return[]}},location:{href:'https://demo.netlify.app/admin/admin.html'},URL,TextEncoder,TextDecoder,Uint8Array,structuredClone,atob,btoa,setTimeout,clearTimeout,Date,BroadcastChannel:undefined};
  x.window=x;x.addEventListener=()=>{};x.matchMedia=()=>({matches:false});vm.createContext(x);
  for(const f of ['shared/crypto-security.js','shared/db.js','shared/pos-db.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x);
  return x;
}
test('POS: opening cash, paid sale, stock deduction, expenses, closure',async()=>{
  const x=runtime(),{POS,Sistema,Seguridad}=x;
  const pub=await Seguridad.setup('test-pos-demo-password-123');Sistema.setPublicKey(pub);
  POS.openCash({opening:200,operator:'Turno mañana'});
  const s=await POS.createSale({lines:[{id:'demo-01',qty:2,price:295},{id:'demo-02',qty:1,price:395}],discountType:'percent',discount:10,method:'Efectivo'});
  assert.equal(s.gross,985);assert.equal(s.discountValue,98.5);assert.equal(s.total,886.5);
  assert.equal((await Sistema.getProductForEdit('demo-01')).fields.stock,18);
  assert.equal((await Sistema.getProductForEdit('demo-02')).fields.stock,11);
  POS.createExpense({description:'Insumos',amount:50,category:'Operación',method:'Efectivo'});
  assert.equal(POS.expectedCash(POS.getView().cash),1036.5);
  const close=POS.closeCash({counted:1030});assert.equal(close.difference,-6.5);
  assert.equal(POS.getView().sales.length,1);
  assert.equal(Sistema.getProducts({publicOnly:true}).find(p=>p.id==='demo-01').stock,18);
  await assert.rejects(()=>POS.createSale({lines:[{id:'demo-01',qty:500,price:295}],method:'Tarjeta'}),/Stock insuficiente/);
});
test('POS: credit receivables, partial installments, supplier debts',async()=>{
  const x=runtime(),{POS,Sistema,Seguridad}=x;
  const pub=await Seguridad.setup('test-pos-demo-password-123');Sistema.setPublicKey(pub);
  const customer=POS.saveCustomer({name:'Cliente de prueba',phone:'55555555'});
  const supplier=POS.saveSupplier({name:'Proveedor de prueba'});
  const sale=await POS.createSale({lines:[{id:'demo-03',qty:1,price:235}],discountType:'amount',discount:35,method:'Crédito',customerId:customer.id,paid:0,dueDate:'2026-11-10'});
  assert.equal(sale.total,200);assert.equal(POS.getView().receivables[0].balance,200);
  POS.payDebt('receivable',POS.getView().receivables[0].id,80,'Transferencia');
  assert.equal(POS.getView().receivables[0].balance,120);
  assert.equal(POS.getView().sales[0].balance,120);
  POS.createExpense({description:'Compra de insumos',amount:400,category:'Inventario',method:'Crédito',supplierId:supplier.id,dueDate:'2026-11-10'});
  assert.equal(POS.getView().payables[0].balance,400);
  POS.payDebt('payable',POS.getView().payables[0].id,150,'Tarjeta');
  assert.equal(POS.getView().payables[0].balance,250);
});
test('POS: recipes consume supplies and hidden inventory stays encrypted',async()=>{
  const x=runtime(),{POS,Sistema,Seguridad}=x;
  const pub=await Seguridad.setup('test-pos-demo-password-123');Sistema.setPublicKey(pub);
  let p=await Sistema.getProductForEdit('demo-01');p.visibility.stock=false;
  await Sistema.saveProduct({id:p.id,fields:p.fields,visibility:p.visibility,active:true,expectedRevision:p.revision});
  const supply=POS.saveSupply({name:'Ingrediente A',stock:10,minStock:2,cost:5,unit:'u'});
  POS.setRecipe('demo-01',[{supplyId:supply.id,qty:1.5}]);
  const sold=await POS.createSale({lines:[{id:'demo-01',qty:2,price:295}],method:'Tarjeta'});
  assert.equal(sold.total,590);
  assert.equal(POS.getView().supplies[0].stock,7);
  assert.equal((await Sistema.getProductForEdit('demo-01')).fields.stock,18);
  assert.equal(Sistema.getProducts({publicOnly:true}).find(p=>p.id==='demo-01').stock,undefined);
  assert.equal(JSON.stringify(x.localStorage.getItem(Sistema.DB_KEY)).includes('"stock":18'),false);
});
test('POS: shared recipe ingredients cannot be oversold across different products',async()=>{
  const x=runtime(),{POS,Sistema,Seguridad}=x;const pub=await Seguridad.setup('test-pos-demo-password-123');Sistema.setPublicKey(pub);
  const raw=POS.saveSupply({name:'Cartón',stock:3,unit:'unidad',cost:2});
  POS.setRecipe('demo-01',[{supplyId:raw.id,qty:2}]);POS.setRecipe('demo-02',[{supplyId:raw.id,qty:2}]);
  await assert.rejects(()=>POS.createSale({lines:[{id:'demo-01',qty:1,price:295},{id:'demo-02',qty:1,price:395}],method:'Tarjeta'}),/Insumos insuficientes/);
  assert.equal(POS.getView().supplies[0].stock,3);
  assert.equal(POS.getView().sales.length,0);
  assert.equal((await Sistema.getProductForEdit('demo-01')).fields.stock,20);
});
