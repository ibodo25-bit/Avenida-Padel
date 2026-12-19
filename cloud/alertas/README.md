# Avisos opcionales por correo

El propietario puede recibir un correo agrupado por solicitudes nuevas, aun con el navegador cerrado. El script consulta solo el horario de creación de las pendientes cada cinco minutos. No incluye nombres ni comprobantes. No instala funciones en Firebase. Consume cuota de lecturas de Spark y está sujeto a las cuotas y demoras de Apps Script y MailApp. Una solicitud resuelta entre consultas puede no generar aviso.

1. Con la cuenta de Google propietaria de avenida-padel, abrí https://script.google.com/ y creá un proyecto privado. No lo compartas ni lo publiques como aplicación web.
2. En el editor reemplazá el contenido de Código.gs por el archivo [Correo.gs](Correo.gs). En Configuración del proyecto habilitá mostrar el manifiesto appsscript.json y reemplazá su contenido por [appsscript.json](appsscript.json). Guardá.
3. Revisá los permisos. El script usa la identidad Google del ejecutor y permisos IAM de Firestore, independientes de las reglas de clientes. El permiso datastore permite también escribir si la cuenta puede hacerlo. Este código solo consulta la colección requests. No pegues contraseñas ni claves. Si aparece un error 403 revisá el acceso IAM y la habilitación de la API de Firestore en el proyecto de Google Cloud asociado al script. No abras las reglas ni habilites facturación.
4. Elegí activarAvisos, ejecutá y autorizá con la cuenta que recibirá los mensajes. Comprobá en Activadores que exista avisarReservas cada cinco minutos. No hace falta implementar el script como servicio.
5. Probá con una solicitud de prueba sin transferir, comprobá la bandeja y revisá Ejecuciones. El primer ciclo incluye las solicitudes todavía pendientes. Para detener el envío ejecutá desactivarAvisos con la misma cuenta.
