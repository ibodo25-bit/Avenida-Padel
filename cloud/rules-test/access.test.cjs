const {test,before,after,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,query,where,writeBatch,deleteDoc,runTransaction,serverTimestamp,Timestamp}=require('firebase/firestore');
const OWNER='cVO9GozjI7O98zuswrSWH2xpfa23',STAFF='staff-test',ROOT='clubs/avenida-padel',GEN='generation-test',base=`${ROOT}/datasets/${GEN}/records`;
let env;
const entry=(id,activity='padel',kind='income')=>({id,kind,activity,monthlyIncome:false,bookingId:null,quantity:0,unitPrice:0,date:'2026-11-11',time:'18:00',client:'Cliente de prueba',concept:kind==='expense'?'Gasto de prueba':'',category:'Otros',source:'Manual',paymentMethod:'Efectivo',rate:0,details:'{}',cash:kind==='income'?1000:0,transfer:0,products:0,amount:1000});
const meta=()=>({revision:0,settings:{logo:'',startMonth:'2026-11',gymHistoryImported:true},scope:'staff',accessSchemaVersion:2,nextIds:{entries:51,clients:2,products:2,bookings:2},updatedAt:Timestamp.fromMillis(0)});
before(async()=>{if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Ejecutar npm run verify:rules: estas pruebas requieren el emulador, nunca producción.');const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-avenida-roles',firestore:{host,port:Number(port),rules:fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8')}})});
after(async()=>{await env?.cleanup()});
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async context=>{const db=context.firestore(),batch=writeBatch(db);batch.set(doc(db,`${ROOT}/members/${STAFF}`),{role:'staff',enabled:true,displayName:'Empleado de prueba',email:'employee@example.test',updatedAt:Timestamp.fromMillis(0)});batch.set(doc(db,`${ROOT}/control/current`),{generation:GEN,schemaVersion:1,accessSchemaVersion:2});batch.set(doc(db,base+'/_meta'),meta());for(const data of [entry(1),entry(2,'padel','expense'),entry(50,'gym')])batch.set(doc(db,base+'/entries-'+data.id),{kind:'entries',scope:data.activity==='gym'?'admin':'staff',value:data});batch.set(doc(db,base+'/clients-1'),{kind:'clients',scope:'staff',value:{id:1,name:'Cliente de prueba'}});batch.set(doc(db,base+'/products-1'),{kind:'products',scope:'staff',value:{id:1,name:'Agua',price:1000}});batch.set(doc(db,base+'/bookings-1'),{kind:'bookings',scope:'admin',value:{id:1,date:'2026-11-11',clientName:'Reserva privada'}});batch.set(doc(db,`${ROOT}/datasets/archived/records/entries-1`),{kind:'entries',scope:'staff',value:entry(1)});await batch.commit()})});
const staffDB=()=>env.authenticatedContext(STAFF).firestore(),ownerDB=()=>env.authenticatedContext(OWNER).firestore();
async function updateRecord(db,key,change){await runTransaction(db,async tx=>{const ref=doc(db,base+'/'+key),metaRef=doc(db,base+'/_meta'),row=await tx.get(ref),m=await tx.get(metaRef);tx.set(ref,{...row.data(),value:{...row.data().value,...change}});tx.set(metaRef,{...m.data(),revision:m.data().revision+1,updatedAt:serverTimestamp()})})}
test('staff debe filtrar scope; Gym, agenda, archivo y colección completa están bloqueados',async()=>{const db=staffDB();await assertSucceeds(getDoc(doc(db,base+'/entries-1')));await assertFails(getDoc(doc(db,base+'/entries-50')));await assertFails(getDoc(doc(db,base+'/bookings-1')));await assertFails(getDoc(doc(db,`${ROOT}/datasets/archived/records/entries-1`)));await assertFails(getDocs(collection(db,base)));const rows=await assertSucceeds(getDocs(query(collection(db,base),where('scope','==','staff'))));assert(rows.docs.every(d=>d.data().scope==='staff'));assert(!rows.docs.some(d=>d.id==='entries-50'||d.id==='bookings-1'))});
test('staff puede editar cobros, gastos, clientes y productos mediante transacción',async()=>{const db=staffDB();await assertSucceeds(updateRecord(db,'entries-1',{cash:1500,amount:1500}));await assertSucceeds(updateRecord(db,'entries-2',{amount:2200,concept:'Gasto corregido'}));await assertSucceeds(updateRecord(db,'clients-1',{name:'Cliente actualizado'}));await assertSucceeds(updateRecord(db,'products-1',{price:1500}));assert.equal((await getDoc(doc(db,base+'/entries-2'))).data().value.amount,2200)});
test('staff puede crear un cobro usando el contador global sin pisar Gym',async()=>{const db=staffDB();await assertSucceeds(runTransaction(db,async tx=>{const metaRef=doc(db,base+'/_meta'),m=await tx.get(metaRef),id=m.data().nextIds.entries;tx.set(doc(db,base+'/entries-'+id),{kind:'entries',scope:'staff',value:entry(id)});tx.set(metaRef,{...m.data(),revision:m.data().revision+1,nextIds:{...m.data().nextIds,entries:id+1},updatedAt:serverTimestamp()})}));assert.equal((await getDoc(doc(ownerDB(),base+'/entries-50'))).data().value.activity,'gym');assert((await getDoc(doc(db,base+'/entries-51'))).exists())});
test('staff no puede borrar registros, promoverse, reemplazar la base ni cambiar configuración',async()=>{const db=staffDB();await assertFails(deleteDoc(doc(db,base+'/entries-1')));await assertFails(setDoc(doc(db,`${ROOT}/members/${STAFF}`),{role:'admin',enabled:true}));await assertFails(setDoc(doc(db,`${ROOT}/control/current`),{generation:'evil',accessSchemaVersion:2}));await assertFails(setDoc(doc(db,base+'/_meta'),{...meta(),revision:1,settings:{logo:'cambiado'},updatedAt:serverTimestamp()}));await assertFails(setDoc(doc(db,base+'/entries-1'),{kind:'entries',scope:'staff',value:entry(1,'gym')}))});
test('staff no puede modificar sin revisión, crear IDs arbitrarios ni vincular reservas ocultas',async()=>{const db=staffDB();await assertFails(setDoc(doc(db,base+'/entries-1'),{kind:'entries',scope:'staff',value:{...entry(1),amount:2000}}));await assertFails(runTransaction(db,async tx=>{const m=await tx.get(doc(db,base+'/_meta'));tx.set(doc(db,base+'/entries-3'),{kind:'entries',scope:'staff',value:entry(3)});tx.set(doc(db,base+'/_meta'),{...m.data(),revision:1,updatedAt:serverTimestamp()})}));await assertFails(runTransaction(db,async tx=>{const m=await tx.get(doc(db,base+'/_meta'));tx.set(doc(db,base+'/entries-51'),{kind:'entries',scope:'staff',value:{...entry(51),bookingId:1}});tx.set(doc(db,base+'/_meta'),{...m.data(),revision:1,nextIds:{...m.data().nextIds,entries:52},updatedAt:serverTimestamp()})}))});
test('nadie puede publicar Gym o reservas como visibles para empleados',async()=>{for(const db of [staffDB(),ownerDB()]){await assertFails(setDoc(doc(db,base+'/entries-51'),{kind:'entries',scope:'staff',value:entry(51,'gym')}));await assertFails(setDoc(doc(db,base+'/bookings-2'),{kind:'bookings',scope:'staff',value:{id:2}}))}});
test('revocación corta el acceso; otra cuenta no autorizada tampoco puede leer',async()=>{const db=staffDB();await assertSucceeds(getDoc(doc(db,base+'/entries-1')));await setDoc(doc(ownerDB(),`${ROOT}/members/${STAFF}`),{role:'staff',enabled:false,displayName:'Empleado',email:'employee@example.test'});await assertFails(getDoc(doc(db,base+'/entries-1')));await assertSucceeds(getDoc(doc(db,`${ROOT}/members/${STAFF}`)));await assertFails(getDocs(collection(env.authenticatedContext('unknown-user').firestore(),base)));await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),base+'/entries-1')))});
test('administrador conserva acceso completo y gestiona empleados',async()=>{const db=ownerDB();await assertSucceeds(getDocs(collection(db,base)));await assertSucceeds(getDoc(doc(db,base+'/entries-50')));await assertSucceeds(setDoc(doc(db,`${ROOT}/members/new-staff`),{role:'staff',enabled:true,displayName:'Operador',email:'operator@example.test',updatedAt:serverTimestamp()}));await assertSucceeds(deleteDoc(doc(db,base+'/entries-2')))});

test('web: bloqueo atómico, acceso privado y confirmación exclusiva del propietario',async()=>{
 const owner=ownerDB(),guest=env.unauthenticatedContext().firestore();
 const start=Math.floor(Date.now()/86400000)*86400000+129600000;
 const slot=ROOT+'/slots/'+start,details=ROOT+'/requests/'+start;
 function hold(db,t=start,extra={}){
  const batch=writeBatch(db);
  batch.set(doc(db,ROOT+'/slots/'+t),{start:t,held:serverTimestamp(),...extra});
  batch.set(doc(db,ROOT+'/requests/'+t),{name:'Ana García',code:'0123456789',held:serverTimestamp()});
  return batch.commit();
 }
 await assertFails(hold(guest));
 await setDoc(doc(owner,ROOT+'/web/status'),{enabled:true});
 await assertFails(hold(guest,start+60000));
 await assertFails(hold(guest,start-5400000));
 await assertFails(hold(guest,start,{confirmed:true}));
 await assertFails(setDoc(doc(guest,slot),{start,held:serverTimestamp()}));
 const results=await Promise.allSettled([hold(guest),hold(env.unauthenticatedContext().firestore())]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await assertSucceeds(getDoc(doc(guest,slot)));
 await assertFails(getDoc(doc(guest,details)));
 await assertFails(getDoc(doc(staffDB(),details)));
 await assertSucceeds(getDoc(doc(owner,details)));
 await assertFails(deleteDoc(doc(guest,slot)));
 await assertFails(setDoc(doc(guest,slot),{start,confirmed:true}));
 function confirm(){
  const batch=writeBatch(owner);
  batch.set(doc(owner,slot),{start});
  batch.delete(doc(owner,details));
  return batch.commit();
 }
 await assertFails(setDoc(doc(owner,slot),{start}));
 await assertSucceeds(confirm());
 await assertFails(hold(guest));
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),slot),{start,held:Timestamp.fromMillis(Date.now()-1801000)}));
 await assertFails(confirm());
 await assertSucceeds(hold(guest));
});
