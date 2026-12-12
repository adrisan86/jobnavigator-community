# JobNavigator Community

Una instalación independiente y vacía de JobNavigator para organizar la búsqueda de empleo. Incluye el tablero visual adaptable a móvil y escritorio, puntuación por estrellas, plazos, CV y cartas de presentación y una página privada por candidatura.

<p align="center">
  <img src="docs/screenshots/tablero.png" width="31%" alt="Filtrar las tarjetas del tablero por documentos vinculados">
  <img src="docs/screenshots/vincular.png" width="31%" alt="Elegir un CV y una carta para una oferta">
  <img src="docs/screenshots/ficha.png" width="31%" alt="Abrir y descargar los PDF de la ficha">
</p>

*Capturas de la interfaz móvil con una candidatura ficticia. La instalación comienza vacía.*

## Arranque rápido

Necesitas Git, Docker con el complemento Compose y Bash con OpenSSL (en Windows, usa Git Bash y arranca Docker Desktop).

```bash
git clone https://github.com/adrisan86/jobnavigator-community.git
cd jobnavigator-community
./setup.sh
docker compose up -d --build
```

1. Abre <http://localhost:8080/>. La primera compilación descarga dependencias y Chromium, por lo que puede tardar varios minutos.
2. En la pantalla inicial, introduce el valor de `INITIAL_API_KEY` que se generó en el archivo local `.env`. No lo compartas.
3. Añade tu primera oferta. Empieza por **Candidaturas** y usa **Abrir ficha** para abrir una candidatura en su propia página. Puedes añadir CV y cartas desde el panel; no se incluye ningún documento de ejemplo.
4. Si necesitas otro puerto, cambia `JN_PORT` en `.env` y vuelve a ejecutar `docker compose up -d`.

Si ya tienes este directorio configurado, no vuelvas a ejecutar `setup.sh`. `.env` y `.local/settings.key` son únicos para tu instalación: guárdalos junto a una copia de seguridad de tu volumen, fuera de Git.

### Vincular el CV y la carta de una oferta

1. Crea o importa tu CV en **Currículums** y prepara la carta en **Cartas**.
2. En **Candidaturas**, abre la ficha de una oferta. Elige **Vincular documentos**, selecciona uno o ambos archivos de tu cuenta y pulsa **Guardar vínculos**.
3. Comprueba los PDF desde la ficha o en **Ver detalles** de la tarjeta. Abre **Filtros y opciones** y combina el filtro de estrellas con **Sin CV vinculado**, **Sin carta vinculada** o **CV y carta vinculados** para localizar qué falta.

Los vínculos apuntan a la versión actual de cada documento. Si necesitas conservar una versión concreta, descárgala antes de editar el original. Al elegir **Sin vincular** quitas el vínculo de esa tarjeta y conservas el documento. El filtro comprueba los identificadores vinculados. Abre el PDF para verificar el contenido y la disponibilidad antes de usarlo.

Si otro dispositivo modifica el tablero durante la edición, recarga la ficha y revisa la selección. Guardar los vínculos no envía la candidatura ni modifica el historial de envíos.

### Uso y privacidad

- El panel, la base de datos y el historial de cada persona son independientes. No se incluyen cuentas, CV, candidaturas, cookies ni conexiones de ninguna instalación anterior.
- El puerto solo escucha en tu propio equipo. No abras el panel directamente a Internet. Para acceder desde otros dispositivos, configura tu propio proxy privado con HTTPS y ajusta `JN_SECURE_COOKIES=1`.
- El tablero manual no necesita IA ni cuentas externas. Telemetría y tareas en segundo plano están desactivadas por defecto; si quieres activar el programador, cambia `JN_SCHEDULER_DISABLED=0` y configura únicamente tus propias integraciones. Al habilitar un proveedor de IA, revisa qué datos se envían y lo que cobra el proveedor. Los clientes CLI de suscripción no se incluyen.
- Las fichas son de tu sesión privada. Para añadir información estructurada en las notas de una tarjeta, usa este formato:

```text
[FICHA DE CANDIDATURA]
La empresa: descripción breve

El puesto en el día a día: responsabilidades

Qué pedían: requisitos

Cómo contarlo: experiencia relevante

Qué aclarar: dudas para la entrevista

Idioma: idioma de trabajo o por confirmar
[/FICHA DE CANDIDATURA]
```

### Mantenimiento

```bash
docker compose ps
docker compose logs -f backend
docker compose down
```

`docker compose down` conserva los datos. No añadas `-v` salvo que quieras eliminar deliberadamente todos los datos de esta copia.

## Comprobar la interfaz

Con Node.js 24 puedes ejecutar las mismas comprobaciones que realiza GitHub Actions en cada propuesta de cambio. La suite usa datos simulados y no necesita Docker, claves ni una cuenta.

```bash
cd frontend
npm ci --no-audit --fund=false
npm test -- --maxWorkers=2
npm run build
```

## Origen y licencia

Edición independiente basada en [JobNavigator de vesaias](https://github.com/vesaias/jobnavigator), versión 3.1. El código y los avisos originales se conservan bajo la licencia [MIT](LICENSE). Esta edición incluye un tablero y fichas adaptados y un despliegue local con datos vacíos. Consulta también el [aviso legal](LEGAL_DISCLAIMER.md), especialmente antes de habilitar fuentes de datos de terceros.
