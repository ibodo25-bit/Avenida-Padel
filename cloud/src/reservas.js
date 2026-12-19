import {initializeApp} from 'firebase/app';
import {getFirestore,doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore';
import {firebaseConfig} from './config.js';
import {ROOT,hours,startOf,HOLD,available} from './slots.js';

// El HTML original puede seguir en caché aunque reservas.js ya se haya actualizado.
const oldCourt=document.querySelector('header > svg');
if(oldCourt){
 const logo=document.createElement('img');
 logo.src='./avenida.jpg';
 logo.alt='Avenida Padel Club';
 logo.style.cssText='width:clamp(160px,42vw,210px);height:auto;margin:auto;mix-blend-mode:screen';
 oldCourt.parentElement.replaceChildren(logo);
}

const db=getFirestore(initializeApp(firebaseConfig,'reservas'));
const ref=path=>doc(db,ROOT+'/'+path);
const el=id=>document.getElementById(id);
const day=el('day'),form=el('booking'),send=el('send'),note=el('note');
const localDay=ms=>new Date(ms-10800000).toISOString().slice(0,10);
day.min=day.value=localDay(Date.now());
day.max=localDay(Date.now()+30*86400000);
let choices=[],selected=null,busy=false,enabled=false;
function refresh(){
 for(const item of choices){
  item.button.disabled=busy||!enabled||!item.ready||item.start<=Date.now()||!available(item.slot,Date.now());
  if(!busy&&item.button.disabled&&item===selected)selected=null;
  item.button.setAttribute('aria-pressed',String(selected===item));
 }
 send.disabled=busy||!selected;
 send.textContent=busy?'Reservando…':selected?'Reservar a las '+selected.time:'Elegí un horario';
 day.disabled=busy;
}
function clear(){
 for(const item of choices)item.stop();
 choices=[];selected=null;el('grid').replaceChildren();refresh();
}
function loadDay(){
 clear();
 if(!enabled||!day.checkValidity())return;
 note.textContent='Consultando horarios…';
 choices=hours.map(time=>{
  const start=startOf(day.value,time);
  const button=document.createElement('button');
  button.type='button';button.textContent=time;
  el('grid').append(button);
  const item={time,start,button};
  button.onclick=()=>{selected=item;refresh()};
  item.stop=onSnapshot(ref('slots/'+start),{includeMetadataChanges:true},snap=>{
   item.ready=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
   item.slot=snap.data();
   if(choices.every(c=>c.ready)&&note.textContent==='Consultando horarios…')note.textContent='';
   refresh();
  },()=>{item.ready=false;refresh();note.textContent='No se pudo consultar la agenda. Recargá la página.'});
  return item;
 });
 refresh();
}
day.onchange=loadDay;
const timer=setInterval(refresh,1000);
const stop=onSnapshot(ref('web/status'),{includeMetadataChanges:true},snap=>{
 enabled=!snap.metadata.fromCache&&snap.exists();
 loadDay();
 if(!enabled)note.textContent=snap.metadata.fromCache?'Conectando…':'Las reservas web todavía no están habilitadas.';
},()=>{enabled=false;clear();note.textContent='Agenda no disponible. Intentá más tarde.'});
form.onsubmit=async event=>{
 event.preventDefault();
 if(!selected||busy||!enabled)return;
 const name=el('customer').value.trim();
 if(!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .-]{1,59}$/.test(name)){
  note.textContent='Ingresá tu nombre y apellido usando letras, espacios, puntos o guiones.';return;
 }
 const {start,time}=selected;
 const label=day.value.split('-').reverse().join('/')+' · '+time;
 const code=crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase();
 busy=true;refresh();note.textContent='';
 try{
  const slot=ref('slots/'+start);
  const until=await runTransaction(db,async tx=>{
   const current=await tx.get(slot);
   if(!available(current.data(),Date.now()))throw Error('Ocupado');
   tx.set(slot,{start,held:serverTimestamp()});
   tx.set(ref('requests/'+start),{name,code,held:serverTimestamp()});
   return Date.now()+HOLD;
  });
  stop();clearInterval(timer);clear();form.hidden=true;el('receipt').hidden=false;
  el('summary').textContent=label+' · Código '+code;
  el('wa').href='https://wa.me/5493416476616?text='+encodeURIComponent('Hola, adjunto el comprobante de la seña de $15.000 para '+label+'. Código '+code+'.');
  function tick(){
   const seconds=Math.max(0,Math.floor((until-Date.now())/1000));
   el('clock').textContent=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'Plazo finalizado. No transfieras. Consultá al club.';
   if(!seconds)document.querySelector('strong').hidden=true;
  }
  tick();setInterval(tick,1000);
 }catch{
  busy=false;loadDay();note.textContent='No pudimos reservar. Revisá la conexión y los horarios disponibles. No transfieras.';
 }
};
