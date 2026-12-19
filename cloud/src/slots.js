export const ROOT='clubs/avenida-padel';
export const HOLD=30*60000;
export const hours=['09:00','10:30','12:00','13:30','15:00','16:30','18:00','19:30','21:00'];
export const startOf=(date,time)=>Date.parse(date+'T'+time+':00-03:00');
export const available=(slot,now)=>!slot || (slot.held && slot.held.toMillis()+HOLD<=now);

export function occupied(bookings){
 const result=new Set();
 for(const b of bookings){
  if(b.status==='cancelled'||b.court!==1)continue;
  const begin=startOf(b.date,b.time);
  for(const time of hours){
   const start=startOf(b.date,time);
   if(start<begin+b.duration*60000 && begin<start+90*60000)result.add(start);
  }
 }
 return result;
}

// Read all affected locks before writing, including for weekly series and restores.
export async function syncSlots(tx,ref,before,after,approval){
 const previous=occupied(before), next=occupied(after);
 const added=[...next].filter(s=>!previous.has(s));
 const removed=[...previous].filter(s=>!next.has(s));
 if(approval&&!added.includes(approval.start))throw Error('Turno ocupado');
 const locks=await Promise.all(added.map(s=>tx.get(ref('slots/'+s))));
 for(const [i,start] of added.entries()){
  const slot=locks[i].data();
  const approving=approval?.start===start;
  if(approving){
   if(!slot?.held?.isEqual(approval.held)||available(slot,Date.now()))throw Error('La solicitud venció o cambió');
  }else if(!available(slot,Date.now()))throw Error('Horario bloqueado por una reserva web');
 }
 for(const start of added){
  tx.set(ref('slots/'+start),{start});
  if(approval?.start===start)tx.delete(ref('requests/'+start));
 }
 for(const start of removed)tx.delete(ref('slots/'+start));
}
