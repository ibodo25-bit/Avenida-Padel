const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),{JSDOM}=require('jsdom');
test('turnos parciales, vencimiento y rechazo de una confirmación atrasada',async()=>{
 const {occupied,startOf,syncSlots,available,HOLD}=await import('../src/slots.js');
 const b={date:'2030-03-04',court:1,time:'10:15',duration:30};
 const start=startOf(b.date,'09:00');
 assert.deepEqual([...occupied([b])],[start,start+5400000]);
 assert.equal(occupied([{...b,status:'cancelled'}]).size,0);
 const now=Date.now(),held={toMillis:()=>now,isEqual:t=>t===held};
 const changes=[],tx={get:async()=>({data:()=>({held})}),set:(...v)=>changes.push(v),delete:k=>changes.push(k)};
 assert(!available({held},now+HOLD-1));assert(available({held},now+HOLD));
 const sync=approval=>syncSlots(tx,x=>x,[],[{...b,time:'09:00',duration:90}],approval);
 await assert.rejects(sync(),/bloqueado/);
 await assert.rejects(sync({start,held:null}),/cambió/);
 assert.equal(changes.length,0);
 await sync({start,held});
 assert.deepEqual(changes,[['slots/'+start,{start}],'requests/'+start]);
});
test('página pública: 9 horarios, seña y WhatsApp sin confirmar',async t=>{
 const slots=await import('../src/slots.js');
 const {window:w}=new JSDOM(fs.readFileSync('public/reservas/index.html','utf8'),{runScripts:'outside-only'});
 t.after(()=>w.close());
 const logo=w.document.querySelector('header img');
 assert.equal(logo.alt,'Avenida Padel Club');
 assert(fs.existsSync('public/reservas/'+logo.getAttribute('src')));
 // Reproducir el encabezado de la primera publicación.
 w.document.querySelector('header').innerHTML='AVENIDA PÁDEL<svg></svg>';
 const writes=[];
 Object.assign(w,slots,{firebaseConfig:{},initializeApp:()=>({}),getFirestore:()=>({}),doc:(_,path)=>path,
  onSnapshot:(path,opts,fn)=>{queueMicrotask(()=>fn({metadata:{},exists:()=>true,data:()=>undefined}));return ()=>{}},
  serverTimestamp:()=>1,runTransaction:(_,fn)=>fn({get:async()=>({data:()=>undefined}),set:(...args)=>writes.push(args)})});
 w.eval(fs.readFileSync('src/reservas.js','utf8').replace(/^import .*$/gm,''));
 assert.equal(w.document.querySelector('header img').src,logo.src);
 assert.equal(w.document.querySelector('header svg'),null);
 const el=id=>w.document.getElementById(id);
 await new Promise(r=>setImmediate(r));
 el('day').value=el('day').max;el('day').onchange();
 await new Promise(r=>setImmediate(r));
 assert.equal(el('grid').children.length,9);
 el('grid').lastChild.click();el('customer').value='Ana García';
 await el('booking').onsubmit({preventDefault(){}});
 assert.equal(writes.length,2);
 assert.deepEqual(Object.keys(writes[0][1]),['start','held']);
 assert.equal(writes[1][1].name,'Ana García');
 assert(!el('receipt').hidden);
 assert.match(el('summary').textContent,/21:00/);
 assert.match(el('wa').href,/wa.me\/5493416476616/);
 assert.match(el('receipt').textContent,/padelavenida.mp/);
 assert(!el('wa').onclick);
});
test('agenda real con Firestore simulado: activación, seña, cancelación y turnos semanales',async t=>{
 const {mockFirestore}=require('./mock-firestore.cjs');
 const {createSyncEngine,emptyState}=await import('../src/sync-engine.js');
 const {ROOT,startOf}=await import('../src/slots.js');
 const mock=mockFirestore();
 const dom=new JSDOM(fs.readFileSync('public/index.html','utf8'),{runScripts:'outside-only'});
 const w=dom.window;
 t.after(()=>w.close());
 w.structuredClone=structuredClone;
 w.eval(fs.readFileSync('public/app.js','utf8'));
 // Preserve the Timestamp methods that structuredClone would strip.
 const held={toMillis:()=>Date.now(),isEqual:other=>other===held};
 const run=mock.sdk.runTransaction;
 mock.sdk.runTransaction=(db,op)=>run(db,tx=>op({...tx,get:async ref=>{
  const snap=await tx.get(ref);
  return snap.data()?.held===1?{data:()=>({start,held})}:snap;
 }}));
 const engine=createSyncEngine({sdk:mock.sdk,db:{},normalize:w.normalizeBackup,applyOperation:w.applyCloudOperation});
 engine.start();t.after(()=>engine.close());
 const date='2099-03-01',start=startOf(date,'21:00');
 const slot=ROOT+'/slots/'+start,details=ROOT+'/requests/'+start;
 await engine.replace({...emptyState(),clients:[{id:1,name:'Juan'}]});
 await new Promise(r=>setImmediate(r));
 await engine.post('/api/bookings',{clientId:1,date,time:'09:00',duration:90,court:1,repeat:'weekly',until:'2099-03-08'});
 await engine.activate();
 for(const d of [date,'2099-03-08'])assert(mock.data.has(ROOT+'/slots/'+startOf(d,'09:00')));
 mock.data.set(slot,{start,held:1});
 mock.data.set(details,{name:'Ana'});
 await assert.rejects(engine.post('/api/bookings',{clientId:1,date,time:'20:30',duration:90,court:1}),/bloqueado/);
 await engine.approve({start,held,name:'Ana',code:'ABCDEF1234'});
 assert.equal(engine.current.bookings.length,3);
 assert.equal(engine.current.entries.length,0);
 assert.deepEqual(mock.data.get(slot),{start});
 assert(!mock.data.has(details));
 await engine.post('/api/bookings/status',{id:3,status:'cancelled'});
 assert(!mock.data.has(slot));
});
