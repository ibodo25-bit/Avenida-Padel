// Proyecto privado de Apps Script. No publicar como aplicación web.
function activarAvisos() {
  // Verificar acceso antes de crear el activador.
  consultarPendientes_(Date.now());
  if (!Session.getEffectiveUser().getEmail()) throw Error('No se pudo identificar al propietario');
  desactivarAvisos();
  ScriptApp.newTrigger('avisarReservas').timeBased().everyMinutes(5).create();
}

function desactivarAvisos() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'avisarReservas') ScriptApp.deleteTrigger(trigger);
  }
}

function consultarPendientes_(now) {
  const endpoint = 'https://firestore.googleapis.com/v1/projects/avenida-padel/databases/(default)/documents/clubs/avenida-padel:runQuery';
  const structuredQuery = {
    from: [{collectionId:'requests'}],
    select: {fields:[{fieldPath:'held'}]},
    where: {fieldFilter: {
      field:{fieldPath:'held'}, op:'GREATER_THAN',
      value:{timestampValue:new Date(now-1800000).toISOString()}
    }}
  };
  const response = UrlFetchApp.fetch(endpoint, {
    method:'post', contentType:'application/json', payload:JSON.stringify({structuredQuery}),
    headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()}, muteHttpExceptions:true
  });
  if (response.getResponseCode() !== 200) throw Error('Error de lectura de Firestore '+response.getResponseCode());
  return JSON.parse(response.getContentText()).filter(row=>row.document).map(row=>{
    const id=row.document.name.split('/').pop();
    return id+'_'+row.document.fields.held.timestampValue;
  });
}

function avisarReservas() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const active=consultarPendientes_(Date.now());
    if (active.length>150) throw Error("Demasiadas solicitudes, revisar el panel");
    const props=PropertiesService.getUserProperties();
    const seen=new Set(JSON.parse(props.getProperty('avisadas')||'[]'));
    const count=active.filter(key=>!seen.has(key)).length;
    if (count) {
      if (MailApp.getRemainingDailyQuota()<1) throw Error('Cuota de correo agotada');
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
        'Avenida Pádel · Nuevas solicitudes ('+count+')',
        'Revisá Registro de turnos en https://avenida-padel.web.app/ . El bloqueo dura 30 minutos desde la solicitud. Verificá la acreditación antes de confirmar.');
    }
    // Guardar solo claves activas. Cada propiedad admite hasta 9 KB.
    const next=JSON.stringify(active);
    if (next!==props.getProperty('avisadas')) props.setProperty('avisadas',next);
  } finally { lock.releaseLock(); }
}
