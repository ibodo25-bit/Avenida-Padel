const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('correo opcional agrupa, evita repeticiones y detecta otro bloqueo del mismo turno',()=>{
 let stored,items=[],sent=[];
 const env={
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
  PropertiesService:{getUserProperties:()=>({getProperty:()=>stored,setProperty:(_,v)=>stored=v})},
  MailApp:{getRemainingDailyQuota:()=>10,sendEmail:(...args)=>sent.push(args)},
  ScriptApp:{getOAuthToken:()=>''},
  UrlFetchApp:{fetch:(url,opt)=>{
   assert(url.endsWith('/clubs/avenida-padel:runQuery'));
   assert.deepEqual(JSON.parse(opt.payload).structuredQuery.select.fields,[{fieldPath:'held'}]);
   return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(items)};
  }}
 };
 vm.runInNewContext(fs.readFileSync('alertas/Correo.gs','utf8'),env);
 const row=(id,time)=>({document:{name:'requests/'+id,fields:{held:{timestampValue:time}}}});
 env.avisarReservas();assert.equal(sent.length,0);
 items=[row(1,'a'),row(2,'b')];env.avisarReservas();env.avisarReservas();
 assert.equal(sent.length,1);assert.match(sent[0][1],/\(2\)/);
 items=[row(1,'c')];env.avisarReservas();assert.equal(sent.length,2);
 assert.deepEqual(sent.map(args=>args[0]),['avenidapadel@gmail.com','avenidapadel@gmail.com']);
});
