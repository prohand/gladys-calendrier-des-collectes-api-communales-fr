# Calendrier des collectes

Los días de recogida de residuos de su dirección en Gladys: residuos domésticos, reciclaje (envases y papel), restos de poda y vidrio. La integración lee las rutas publicadas como datos abiertos por **Toulouse Métropole**, **Bordeaux Métropole** y **Nantes Métropole**, metrópolis francesas ausentes de los calendarios de recogida existentes. En el resto de Francia, usted escribe sus propias reglas, sin ningún acceso a la red.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Calendrier des collectes** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Dirección postal**: número, calle, código postal y municipio. Se envía al geocodificador del IGN (Géoplateforme) y luego solo sus coordenadas llegan al portal de datos abiertos de la metrópoli. Sin cuenta ni clave de API.
- **Fuente del calendario**: _Automática_ elige la metrópoli según la dirección. _Solo reglas manuales_ nunca usa la red.
- **Lado de la calle**: en Toulouse, algunas calles tienen un día distinto en cada lado («Lundi d'un côté de la voie ; Jeudi de l'autre»): elija el primer o el segundo día.
- **Reglas manuales y correcciones**: una regla escrita aquí sustituye a la del portal. Escriba días («lunes y jueves»), una paridad de semana ISO («miércoles semana impar») o fechas («2026-03-16, 2026-04-13»).
- **Días sin recogida**: fechas anunciadas sin recogida (huelga, obras).
- **Días festivos**: por defecto, las reglas semanales omiten el 1 de enero, el 1 de mayo y el 25 de diciembre. Las recuperaciones no se publican: consulte el calendario de su municipio.
- **Recordatorios**: la hora del recordatorio la víspera (19 h) y la del mismo día (7 h).
- **Idioma de nombres y mensajes**: idioma del dispositivo y de los mensajes enviados a las escenas.

Haga clic en **Comprobar el calendario**: la integración muestra la dirección encontrada, la regla de cada recogida y su próxima fecha.

Las fechas se calculan localmente a partir de las reglas; el portal solo se vuelve a leer cada 12 horas (configurable). Si el portal no responde, se conserva el último calendario conocido.

## Uso

En **Descubrimiento**, añada el dispositivo **Recogida de residuos**. Para cada tipo tiene dos funciones: los días hasta la próxima recogida (0 = hoy) y la fecha de la próxima recogida (AAAA-MM-DD).

## Escenas y paneles

Disparadores de escena:

- **Recogida mañana**: la víspera, a la hora del recordatorio, un evento por tipo. Filtro por tipo; variables: tipo, fecha, todos los tipos del día y un **mensaje listo para enviar**.
- **Recogida hoy**: el mismo día, a la hora de la mañana.
- **Regla de recogida modificada**: el portal publica una nueva ruta para su dirección.
- **Calendario no disponible**: dirección no encontrada o no cubierta, portal inaccesible (una sola vez, no en cada intento).

Acciones de escena:

- **Obtener la próxima recogida**: de un tipo o de cualquiera; devuelve la fecha, el número de días, «hoy» y «mañana».
- **Actualizar el calendario**: vuelve a leer el portal de inmediato.

Widget de panel **Próximas recogidas**: la próxima recogida, la lista de las siguientes, la fuente, el municipio, la hora de actualización y un botón **Actualizar**. La dirección completa nunca se muestra.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/issues).
