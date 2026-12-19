# Publicar las reservas de Avenida Pádel

La administración sigue en https://avenida-padel.web.app/ y el enlace para clientes será https://avenida-padel.web.app/reservas/. No necesita registro, funciones, Storage, facturación ni cambios de plan. No actives Blaze.

## 1. Prepará una copia segura

Entrá como propietario, exportá el respaldo JSON y guardalo fuera del repositorio. Conservá también una copia de las reglas vigentes de Firestore. Cerrá las demás sesiones administrativas durante la actualización. No importes el respaldo encima de los datos actuales.

## 2. Probá la versión nueva

Usá el checkout que contiene estos cambios. Si vas a usar Google Cloud Shell, primero integrá los cambios en GitHub y abrí una copia actualizada del repositorio. En una terminal ubicada en la raíz de Avenida-Padel ejecutá cada línea por separado. Usá Node 22.13 o posterior y Java 21.

```sh
cd cloud
test -f src/reservas.js && echo "Versión con reservas"
node --version
java -version
npm ci
npm run build
npm test
npm run verify:rules
```

Si no aparece el mensaje de versión o falla cualquier paso, detenete. El último comando descarga el emulador oficial de storage.googleapis.com y usa el proyecto local demo-avenida-roles. Debe terminar sin fallos e incluir la prueba de dos reservas simultáneas. En Codex Cloud revisá y guardá los permisos de red del borrador si esa descarga está bloqueada.

## 3. Publicá desde Cloud Shell

Con la cuenta propietaria y dentro de cloud, ejecutá lo siguiente solo después de pasar las pruebas. Si la consola de Firebase contiene reglas adicionales de otras aplicaciones, integralas y repetí las pruebas antes de reemplazarlas.

```sh
npx --yes firebase-tools@15.35.0 login --no-localhost
npx --yes firebase-tools@15.35.0 deploy --only firestore:rules,hosting --project avenida-padel
```

Esperá la confirmación de ambos despliegues. No ejecutes firebase init. Publicar el entorno de Codex es independiente de publicar Firebase.

## 4. Activá la agenda

1. Recargá la administración en todos los dispositivos. Como propietario, esperá la sincronización y comprobá los turnos existentes de la cancha 1. Si la base es anterior al esquema de empleados, seguí primero la preparación de datos indicada en la sección Accesos de cloud/README.md.
2. Abrí la agenda y pulsá **Activar reservas web**. La operación bloquea los horarios ocupados antes de abrir la web. Si falla, no compartas el enlace. Las agendas grandes pueden exceder los límites de una transacción y requerir una migración por etapas.
3. Abrí /reservas/ en incógnito. Verificá que un turno de la agenda esté tachado. Probá un horario libre en dos navegadores. Solo una solicitud debe obtener código. No hagas una transferencia de prueba. Verificá que aparezca como pendiente y que, sin confirmación, se libere a los 30 minutos.
4. Compartí únicamente el enlace de clientes después de verificarlo.

## Operación diaria

La web ofrece hoy y los próximos 30 días, hora argentina, de 09:00 a 21:00 cada 90 minutos. El último turno termina a las 22:30. La hora del servidor decide si el bloqueo sigue vigente. Mantené el reloj de los dispositivos en automático.

El cliente transfiere $15.000 a padelavenida.mp y adjunta el comprobante en WhatsApp. El mensaje incluye el código. El club compara código, fecha, nombre, importe y acreditación real antes de pulsar **Confirmar seña** en la agenda. La confirmación crea una reserva y reutiliza el cliente por nombre si coincide. Revisá homónimos. Registrá el cobro aparte y descontá la seña del total de $56.000. Si llega tarde un pago, verificá disponibilidad antes de acordar otro horario o devolución.

La web consulta únicamente el indicador de activación y los horarios. Las solicitudes privadas contienen nombre, código y hora de creación. Solo el propietario las lee. Una confirmación elimina la solicitud. El vencimiento libera el turno sin una tarea programada, pero no borra el documento privado. Una nueva solicitud del mismo turno lo reemplaza. Revisá y eliminá periódicamente las solicitudes antiguas de fechas pasadas en clubs/avenida-padel/requests. Los respaldos administrativos no incluyen pendientes. No se guardan comprobantes en Firebase.

Controlá las cuotas de Spark en la consola. La web anónima no impide bloqueos abusivos de horarios distintos. Considerá App Check antes de una difusión amplia, verificando primero ambas aplicaciones. Si necesitás suspender reservas, deshabilitá las dos autorizaciones de escritura pública en slots y requests mediante reglas probadas. Conservá las protecciones de la agenda y atendé las solicitudes ya recibidas.
