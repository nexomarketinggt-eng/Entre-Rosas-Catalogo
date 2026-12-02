/* Sistema de ventas y caja DEMO. Todo opera en el mismo localStorage del constructor.
   No es una fuente de verdad cloud ni garantiza transacciones concurrentes entre dispositivos. */
(() => {
  'use strict';
  const money = n => Math.round((Number(n)||0)*100)/100;
  const uid = () => typeof crypto.randomUUID==='function'?crypto.randomUUID():`pos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const now = () => new Date().toISOString();
  const check = (condition,message) => {if(!condition)throw Error(message)};
  const txt=(v,max=160)=>String(v??'').trim().slice(0,max);
  const validMoney=(v,label='Importe')=>{const n=Number(v);check(Number.isFinite(n)&&n>=0,`${label} debe ser un número válido.`);return money(n)};
  const methods=['Efectivo','Tarjeta','Transferencia'];
  const scope = () => Sistema.posSnapshot();
  const commit = (name,fn) => Sistema.posCommit(name,fn);
  const products = () => Sistema.getProducts().map(p=>({id:p.id,nombre:p.public.nombre||`Producto ${p.id.slice(0,6)}`,sku:p.public.sku||'',precio:Number(p.public.precio||0),stock:p.public.stock,imagen:p.public.imagen,variantes:p.public.variantes||'',activoEnWeb:p.activoEnWeb,revision:p.revision}));
  const currentSession = pos => [...pos.cashSessions].reverse().find(s=>s.status==='open')||null;
  const totals = (sale) => ({gross:money(sale.lines.reduce((s,x)=>s+x.qty*x.price,0)),discount:money(sale.discountValue||0),total:money(sale.total)});
  const addCashMovement = (session,kind,amount,reference,method) => {if(!session)return;session.movements.push({id:uid(),createdAt:now(),type:kind,amount:money(amount),reference,method});};

  function getView(){const p=scope();return { ...p, products:products(), cash:currentSession(p) };}

  function openCash({opening,operator,note}){
    const amount=validMoney(opening,'Saldo inicial');
    return commit('Abrir caja',db=>{
      check(!currentSession(db.pos),'Ya existe una caja abierta. Ciérrala antes de iniciar otra.');
      const s={id:uid(),openedAt:now(),operator:txt(operator,100)||'Operador',opening:amount,note:txt(note,400),status:'open',movements:[]};
      db.pos.cashSessions.push(s);return s;
    });
  }
  function expectedCash(s){return money(s.opening+s.movements.reduce((sum,m)=>sum+(m.method==='Efectivo'?(m.type==='in'?m.amount:-m.amount):0),0));}
  function closeCash({counted,note}){
    const cash=validMoney(counted,'Efectivo contado');
    return commit('Cerrar caja',db=>{
      const s=currentSession(db.pos);check(Boolean(s),'No hay una caja abierta.');
      const expected=expectedCash(s);
      Object.assign(s,{status:'closed',closedAt:now(),counted:cash,expected,difference:money(cash-expected),closingNote:txt(note,500)});
      return s;
    });
  }
  function recordCashMovement({type,amount,note}){
    const n=validMoney(amount);check(n>0,'El importe debe ser mayor que cero.');
    return commit('Movimiento de caja',db=>{const s=currentSession(db.pos);check(s,'Abre una caja.');const k=type==='in'?'in':'out';addCashMovement(s,k,n,txt(note)||'Movimiento manual','Efectivo');return s;});
  }
  function saveCustomer(data){
    return commit('Guardar cliente',db=>{
      const id=txt(data.id),name=txt(data.name,100),phone=txt(data.phone,30),email=txt(data.email,100);
      check(name,'Ingresa el nombre del cliente.');
      const prev=db.pos.customers.find(x=>x.id===id);
      const val={id:prev?.id||uid(),name,phone,email,note:txt(data.note,400),updatedAt:now(),createdAt:prev?.createdAt||now()};
      if(prev)Object.assign(prev,val);else db.pos.customers.push(val);
      return val;
    });
  }
  function saveSupplier(data){
    return commit('Guardar proveedor',db=>{
      const id=txt(data.id),name=txt(data.name,100);check(name,'Ingresa el nombre del proveedor.');
      const prev=db.pos.suppliers.find(x=>x.id===id);
      const val={id:prev?.id||uid(),name,phone:txt(data.phone,30),email:txt(data.email,100),note:txt(data.note,400),updatedAt:now(),createdAt:prev?.createdAt||now()};
      if(prev)Object.assign(prev,val);else db.pos.suppliers.push(val);return val;
    });
  }
  function saveEmployee(data){
    const roles=['Administrador','Cajero','Ventas','Inventario'];
    return commit('Guardar perfil de equipo',db=>{
      const name=txt(data.name,100);check(name,'Indica nombre del operador.');
      const role=roles.includes(data.role)?data.role:'Ventas';
      const prev=db.pos.employees.find(x=>x.id===data.id);
      const item={id:prev?.id||uid(),name,role,active:data.active!==false,createdAt:prev?.createdAt||now()};
      if(prev)Object.assign(prev,item);else db.pos.employees.push(item);return item;
    });
  }
  function saveSupply(data){
    return commit('Guardar insumo',db=>{
      const name=txt(data.name,100),qty=Number(data.stock),minimum=Number(data.minStock||0),cost=validMoney(data.cost||0,'Costo');
      check(name,'El insumo necesita nombre.');check(Number.isFinite(qty)&&qty>=0,'Stock inválido.');check(Number.isFinite(minimum)&&minimum>=0,'Mínimo inválido.');
      const prev=db.pos.supplies.find(x=>x.id===data.id);
      const item={id:prev?.id||uid(),name,unit:txt(data.unit,20)||'unidad',stock:money(qty),minStock:money(minimum),cost,createdAt:prev?.createdAt||now()};
      if(prev)Object.assign(prev,item);else db.pos.supplies.push(item);return item;
    });
  }
  function adjustSupply(id,delta,note){
    check(Number.isFinite(Number(delta))&&Number(delta)!==0,'Indica un ajuste diferente de cero.');
    return commit('Ajuste insumo',db=>{const item=db.pos.supplies.find(x=>x.id===id);check(item,'Insumo inexistente.');check(item.stock+Number(delta)>=0,'No hay suficiente insumo.');item.stock=money(item.stock+Number(delta));db.pos.stockMovements.push({id:uid(),type:'supply',ref:id,delta:Number(delta),at:now(),note:txt(note,150)});});
  }
  function setRecipe(productId,ingredients){
    const clean=ingredients.map(x=>({supplyId:txt(x.supplyId),qty:Number(x.qty)})).filter(x=>x.supplyId&&x.qty>0);
    check(clean.length<=30,'Demasiados insumos.');check(clean.every(x=>Number.isFinite(x.qty)),'Cantidad inválida.');
    return commit('Guardar receta',db=>{
      check(db.products.some(x=>x.id===productId),'Producto inexistente.');
      for(const i of clean)check(db.pos.supplies.some(x=>x.id===i.supplyId),'Un insumo no existe.');
      db.pos.recipes[productId]=clean;
    });
  }
  async function adjustProductStock(productId,delta,note){
    const val=Number(delta);check(Number.isInteger(val)&&val!==0,'Ajuste entero requerido.');
    const target=await Sistema.getProductForEdit(productId);
    const stock=Number(target.fields.stock);
    check(Number.isFinite(stock),'El stock no está configurado.');
    check(stock+val>=0,'El stock no puede quedar negativo.');
    const privateData=await Seguridad.decryptInternal(target.privateBlob);
    const encrypted=target.visibility.stock===false?await Seguridad.encryptInternal({...privateData,stock:stock+val}):null;
    return commit('Ajuste inventario',db=>{
      const p=db.products.find(x=>x.id===productId);check(p && p.revision===target.revision,'Otro cambio alteró el producto. Recarga e intenta de nuevo.');
      if(target.visibility.stock===false)p.privateBlob=encrypted;else p.public.stock=stock+val;
      p.revision++;p.updatedAt=now();db.pos.stockMovements.push({id:uid(),type:'product',ref:productId,delta:val,at:now(),note:txt(note,150)});
    });
  }
  async function createSale(input){
    const lines=Array.isArray(input.lines)?input.lines:[];
    check(lines.length>0&&lines.length<=80,'Agrega artículos para registrar la venta.');
    const prepared=[],storedProducts=[];
    for(const x of lines){
      const product=await Sistema.getProductForEdit(x.id);
      const qty=Number(x.qty);check(Number.isInteger(qty)&&qty>0&&qty<=999,`Cantidad inválida: ${product.fields.nombre}`);
      const price=validMoney(x.price??product.fields.precio,'Precio');
      const stockRaw=product.fields.stock;
      const hasStock=stockRaw!==''&&stockRaw!==null&&stockRaw!==undefined;
      const stock=hasStock?Number(stockRaw):null;
      check(!hasStock || Number.isFinite(stock),'Stock incorrecto para '+product.fields.nombre);
      const variants=String(product.fields.variantes||'').split(',').map(t=>t.trim()).filter(Boolean);
      const variant=txt(x.variant,80);
      check(!variant || variants.includes(variant),'La variante seleccionada no está disponible.');
      const fields=await Seguridad.decryptInternal(product.privateBlob);
      prepared.push({id:product.id,name:product.fields.nombre||'Producto',sku:product.fields.sku||'',qty,price,variant,subtotal:money(qty*price),hasStock,stock,revision:product.revision,visibility:product.visibility,privateData:fields});
      storedProducts.push(product);
    }
    const aggregated=new Map();prepared.forEach(l=>aggregated.set(l.id,(aggregated.get(l.id)||0)+l.qty));
    for(const line of prepared)if(line.hasStock)check(line.stock>=aggregated.get(line.id),`Stock insuficiente: ${line.name}`);
    const net=money(prepared.reduce((s,l)=>s+l.subtotal,0));
    const discountType=input.discountType==='percent'?'percent':'amount';
    const rawDiscount=validMoney(input.discount||0,'Descuento');
    check(discountType!=='percent'||rawDiscount<=100,'El porcentaje no puede superar 100 %.');
    const discountValue=money(Math.min(net,discountType==='percent'?net*rawDiscount/100:rawDiscount));
    const total=money(net-discountValue);
    const paymentMode=input.method==='Crédito'?'Crédito':methods.includes(input.method)?input.method:'Efectivo';
    let paid=paymentMode==='Crédito'?validMoney(input.paid||0,'Abono'):total;
    check(paid<=total,'El abono no puede superar el total.');
    const paidMethod=paymentMode==='Crédito'?(methods.includes(input.paidMethod)?input.paidMethod:'Efectivo'):paymentMode;
    const clientId=txt(input.customerId);
    check(paymentMode!=='Crédito'||clientId,'Selecciona un cliente para crear la cuenta por cobrar.');
    const dueDate=txt(input.dueDate,10);
    if(paymentMode==='Crédito')check(/^\d{4}-\d{2}-\d{2}$/.test(dueDate),'Indica fecha de vencimiento.');
    const encryptedStock={};
    for(const line of prepared){
      if(line.hasStock&&line.visibility.stock===false){
        encryptedStock[line.id]=await Seguridad.encryptInternal({...line.privateData,stock:line.stock-aggregated.get(line.id)});
      }
    }
    return commit('Registrar venta',db=>{
      if(clientId)check(db.pos.customers.some(x=>x.id===clientId),'Cliente no encontrado.');
      const changed=new Set();
      for(const line of prepared){
        const p=db.products.find(x=>x.id===line.id);check(p&&p.revision===line.revision,'El inventario cambió en otra pestaña. Vuelve a calcular la venta.');
        if(changed.has(line.id))continue;
        changed.add(line.id);
        if(line.hasStock){if(p.visibility.stock===false)p.privateBlob=encryptedStock[line.id];else p.public.stock=line.stock-aggregated.get(line.id);}
        p.vecesPedido=(p.vecesPedido||0)+aggregated.get(line.id);
        p.revision++;p.updatedAt=now();
        if(line.hasStock)db.pos.stockMovements.push({id:uid(),type:'product',ref:line.id,delta:-aggregated.get(line.id),at:now(),note:'Venta en POS'});
      }
      // Una misma materia prima puede utilizarse en varios productos del ticket.
      // Validar el consumo total agregado ANTES de aplicar cualquier descuento.
      const requiredSupplies=new Map();
      for(const [productId,qty] of aggregated){
        for(const ingredient of db.pos.recipes[productId]||[]){
          const delta=Number(ingredient.qty)*qty;
          requiredSupplies.set(ingredient.supplyId,money((requiredSupplies.get(ingredient.supplyId)||0)+delta));
        }
      }
      for(const [supplyId,qty] of requiredSupplies){
        const supply=db.pos.supplies.find(s=>s.id===supplyId);
        check(supply,'Insumo de receta inexistente.');
        check(supply.stock>=qty,`Insumos insuficientes: ${supply.name}`);
      }
      for(const [supplyId,qty] of requiredSupplies){
        const supply=db.pos.supplies.find(s=>s.id===supplyId);
        supply.stock=money(supply.stock-qty);
        db.pos.stockMovements.push({id:uid(),type:'supply',ref:supply.id,delta:-qty,at:now(),note:'Receta POS'});
      }
      const sale={id:uid(),code:`V-${String(db.pos.sales.length+1).padStart(5,'0')}`,at:now(),lines:prepared.map(({id,name,sku,qty,price,variant,subtotal})=>({id,name,sku,qty,price,variant,subtotal})),gross:net,discountType,discount:rawDiscount,discountValue,total,paid,balance:money(total-paid),method:paymentMode,paidMethod,customerId:clientId,notes:txt(input.notes,300),operator:txt(input.operator,100)||'Admin demo'};
      db.pos.sales.push(sale);
      if(paymentMode==='Crédito'&&sale.balance>0){db.pos.receivables.push({id:uid(),saleId:sale.id,customerId:clientId,original:sale.balance,balance:sale.balance,dueDate,status:'Pendiente',payments:[],createdAt:now()});}
      const cash=currentSession(db.pos);
      if(paid&&paidMethod==='Efectivo')check(cash,'Abre una caja antes de registrar ventas pagadas en efectivo.');
      if(cash&&paid) addCashMovement(cash,'in',paid,`Venta ${sale.code}`,paidMethod);
      return sale;
    });
  }
  function createExpense(data){
    const amount=validMoney(data.amount);check(amount>0,'El gasto debe ser mayor que cero.');
    const category=txt(data.category,70)||'Operación';
    const method=data.method==='Crédito'?'Crédito':methods.includes(data.method)?data.method:'Efectivo';
    const paid=method==='Crédito'?0:amount;
    return commit('Registrar gasto',db=>{
      const supplierId=txt(data.supplierId);
      if(supplierId)check(db.pos.suppliers.some(x=>x.id===supplierId),'Proveedor inexistente.');
      const cash=currentSession(db.pos);if(method==='Efectivo')check(cash,'Abre la caja para gastos en efectivo.');
      const expense={id:uid(),at:now(),description:txt(data.description,200)||'Gasto operativo',amount,category,method,paid,supplierId,notes:txt(data.notes,300)};
      db.pos.expenses.push(expense);
      if(method==='Crédito'){check(supplierId,'Elige proveedor para registrar cuenta por pagar.');check(/^\d{4}-\d{2}-\d{2}$/.test(String(data.dueDate||'')),'Indica fecha de vencimiento.');db.pos.payables.push({id:uid(),expenseId:expense.id,supplierId,original:amount,balance:amount,dueDate:txt(data.dueDate,10),status:'Pendiente',payments:[],createdAt:now()});}
      if(cash&&paid) addCashMovement(cash,'out',paid,`Gasto: ${expense.description}`,method);
      return expense;
    });
  }
  function payDebt(kind,id,amount,method){
    const v=validMoney(amount,'Abono');check(v>0,'El abono debe ser mayor a cero.');
    check(methods.includes(method),'Selecciona un método de pago.');
    return commit('Registrar abono',db=>{
      const list=kind==='payable'?db.pos.payables:db.pos.receivables;
      const bill=list.find(x=>x.id===id);check(bill,'Cuenta inexistente.');check(v<=bill.balance,'El abono es mayor que el saldo.');
      const cash=currentSession(db.pos);if(method==='Efectivo')check(cash,'Abre la caja antes de recibir o realizar pagos en efectivo.');
      bill.balance=money(bill.balance-v);bill.status=bill.balance===0?'Pagado':'Parcial';bill.payments.push({id:uid(),at:now(),amount:v,method});
      if(cash)addCashMovement(cash,kind==='payable'?'out':'in',v,kind==='payable'?'Abono a proveedor':'Cobro a cliente',method);
      if(kind!=='payable'){const sale=db.pos.sales.find(x=>x.id===bill.saleId);if(sale){sale.paid=money(sale.paid+v);sale.balance=money(sale.balance-v);}}
      return bill;
    });
  }
  function dashboard(period='month'){
    const p=scope(),days=period==='day'?1:period==='week'?7:period==='year'?365:30,cutoff=Date.now()-days*86400000;
    const sales=p.sales.filter(x=>new Date(x.at).getTime()>=cutoff);
    const expenses=p.expenses.filter(x=>new Date(x.at).getTime()>=cutoff);
    const revenue=money(sales.reduce((s,x)=>s+x.total,0));const expensesTotal=money(expenses.reduce((s,x)=>s+x.amount,0));
    const paid=money(sales.reduce((s,x)=>s+x.paid,0));
    const byProduct=new Map();sales.forEach(s=>s.lines.forEach(l=>{const old=byProduct.get(l.id)||{name:l.name,qty:0,total:0};old.qty+=l.qty;old.total=money(old.total+l.subtotal);byProduct.set(l.id,old)}));
    return {sales:sales.length,revenue,paid,expenses:expensesTotal,netCash:money(paid-expensesTotal),receivables:money(p.receivables.reduce((s,x)=>s+x.balance,0)),payables:money(p.payables.reduce((s,x)=>s+x.balance,0)),ticket:sales.length?money(revenue/sales.length):0,ranking:[...byProduct.values()].sort((a,b)=>b.qty-a.qty),period};
  }
  window.POS=Object.freeze({getView,openCash,closeCash,expectedCash,recordCashMovement,saveCustomer,saveSupplier,saveEmployee,saveSupply,adjustSupply,setRecipe,adjustProductStock,createSale,createExpense,payDebt,dashboard,methods,money,totals});
})();
