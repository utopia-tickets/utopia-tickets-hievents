# branding/ · marca de Utopia sobre Hi.Events sin fork (cambio 2fa711, ampliada en cambio 0f9d5e, cambio 680c47 y cambio fafb54)

Va en `branding` del servidor, junto al `docker-compose.yml`. El compose monta:

| Montaje | Para qué |
|---|---|
| `./branding:/branding:ro` | Todo el material (solo lectura). |
| `./branding/99-utopia-branding.sh:/etc/entrypoint.d/99-utopia-branding.sh:ro` | El entrypoint de la imagen (serversideup) ejecuta los `*.sh` de `/etc/entrypoint.d/` antes de `/startup.sh`. Llama a `patch.mjs`. Si falla, la app arranca igual con su aspecto original y deja el aviso en el log. |
| `./branding/public:/app/frontend/dist/client/utopia:ro` | Lo sirve el servidor del frontend (sirv) en `/utopia/…`: `utopia.css`, Chivo, logos, favicon, legales, logo de correo, portada genérica. |

## Qué hace `patch.mjs` en cada arranque (idempotente: siempre parte de la copia `*.utopia-orig` de la imagen)

1. `index.html`: `lang="es"`, quita Google/Bunny Fonts (`fonts.bunny.net`), pone los iconos y el manifest de Utopia, precarga Chivo y añade `/utopia/utopia.css`.
2. Iconos en las rutas fijas de la imagen (`/favicon.ico`, `/manifest-icons/*`, `/site.webmanifest`).
3. Catálogo `es` del frontend (lingui compilado, `dist/{client,server}/assets/es-*.js`): cambia los textos de `i18n/frontend-es.json`. La clave de cada texto es `base64(sha256(msgid + U+001F + contexto))[:6]`. Avisa si un `msgid` ya no existe.
4. `backend/lang/es.json`: fusiona `i18n/backend-es.json` (textos de los correos de tú y en español natural, y las claves que faltaban).
5. Tema de correo: añade `mail/utopia-mail.css` al final de `vendor/mail/html/themes/default.css`.
6. Plantillas Blade con fechas o importes en formato inglés fijo y el pie de los correos (`overrides/`, `message.blade.php` desde cambio 0f9d5e; `order-refunded.blade.php` y `app/Helper/Currency.php` desde cambio 680c47): solo se sustituyen si el original coincide con el `sha256` de `overrides/manifest.json`. Si la imagen cambió, se deja la de la imagen y se avisa. `Currency.php` solo cambia el idioma por defecto de los importes: sin locale explícito sigue `APP_LOCALE` («59,50 €» en vez de «€59.50»), y el reembolso ya no sale como «EUR 20.00».
   Desde cambio 79e40f también `app/Validators/Rules/BaseQuestionRule.php`: la imagen dejaba sin `__()` el aviso «This field is required.» de las preguntas obligatorias de la compra; la traducción está en `i18n/backend-es.json`.
7. `config/app.php`: `'locale' => 'en'` pasa a `env('APP_LOCALE', 'en')`; con `APP_LOCALE=es` los correos sin idioma propio (el aviso al organizador) salen en español.
8. Textos fijos del JavaScript compilado que no pasan por el catálogo (`overrides/js-textos.json`, cambio 680c47): la entrada de ejemplo de la pantalla de acceso («Festival Jazz Manzanares», Madrid, «Agotado»), el título por defecto del organizador («Utopia · Eventos»), el texto emergente del enlace a Hi.Events, el `aria-label` del ojo de la contraseña y el correo de ejemplo de los formularios. Por fichero: solo si el original coincide con su `sha256` y cada texto aparece las veces exactas; si no, se deja el de la imagen y se avisa.
9. Versiones contra la caché (cambio 680c47): el servidor no manda `Cache-Control` y los `.js` cambiados conservan su nombre, así que un navegador que ya los tenía seguía viendo la versión vieja durante horas. A cada `.js` del cliente con copia `*.utopia-orig` se le añade `?v=<huella>`: en el `<script>` de entrada de `index.html` y con un `<script type="importmap">` para los que se importan desde otros módulos. Probado en Chromium (Brave) con caché vieja y en WebKit (motor de Safari).

10. nginx (cambio fafb54): `/etc/nginx/nginx.conf` de la imagen, solo si coincide con su `sha256`. Añade `server_tokens off`, incluye `nginx/cabeceras.conf` (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) y `nginx/ubicaciones.conf` (`/assets/` con `Cache-Control: immutable` de un año, `/utopia/` con una hora y los índices de carpeta, y el panel `/manage`, `/admin`, `/auth`… con `X-Frame-Options: DENY` y `no-store`), y quita `X-Powered-By: Express`. HSTS lo pone el proxy TLS público, no esto.

## Páginas propias (`paginas/`, cambio fafb54)
`paginas/contenido.py` + `paginas/gen_paginas.py` generan en `public/`: `legal/` (índice, aviso legal, condiciones de compra, condiciones para promotores con el anexo del art. 28 RGPD, privacidad y cookies), `promotores/` (captación con la tarifa y guía paso a paso) y `ayuda/`. Se editan en `contenido.py` y se regeneran con `python3 -I paginas/gen_paginas.py`; `BORRADOR=0` quita la banda y el `noindex` (tras la revisión jurídica) y `REPO_PUBLICO=1` añade al pie el enlace «Código fuente (AGPL)».

Variables del `.env` que usa la marca: `APP_LOCALE`, `VITE_APP_LOGO_LIGHT/DARK`, `VITE_APP_FAVICON`, `VITE_APP_PRIMARY_COLOR`, `VITE_APP_SECONDARY_COLOR`, `VITE_TOS_URL`, `VITE_PRIVACY_URL`, `VITE_DEFAULT_IMAGE_URL`, `APP_EMAIL_LOGO_URL` (ver `env.template`).

## Imagen para compartir enlaces (OG, cambio c4f5c9)
`public/og/og-utopia-tickets-v1.jpg` (1200×630, JPG opaco) es la imagen de la previsualización de enlaces en WhatsApp y redes sociales. La declaran con `og:image` (más `:type`, `:width`, `:height` y `:alt`) y `twitter:image` las páginas de `paginas/gen_paginas.py` (`OG_IMAGEN`) y la portada (`public/inicio/index.html`). En las páginas de Hi.Events, el paso 8 (`overrides/js-textos.json`) cambia solo el HTML del servidor: el organizador sin portada ni logo y el evento sin portada usan esta imagen; si tienen la suya, sale la suya. Fuente y variantes en `out/TICKETS-OG-20261127/diseno/`. **Si se cambia la imagen, súbela con otro nombre** (`…-v2.jpg`) y cambia las referencias: WhatsApp y Facebook guardan la vieja en caché por URL.

**Trampa al quitar un fichero de `js-textos.json`** (medida en cambio c4f5c9): el paso 8 solo reescribe los ficheros que lista. Si se quita uno de la lista, el contenedor se queda con la versión parcheada hasta que se recree; hay que devolverlo a mano desde su `*.utopia-orig` (`cat f.utopia-orig > f`) y reiniciar.

## Buscadores, datos del evento y pequeños de nginx (cambio ddfde6)
- **Fuera de Google** (`nginx/ubicaciones.conf`): `X-Robots-Tag: noindex, nofollow` en el panel y el acceso (`/manage`, `/auth`, `/admin`, `/account(s)`, `/welcome`) y en el pago, el pedido, las entradas, el check-in, la taquilla, la baja de correos, el SSO y las vistas previas (`/checkout`, `/order`, `/my-tickets`, `/product`, `/check-in`, `/box-office`, `/emails`, `/sso`, `/event|organizer/<id>/preview`). Por cabecera y **sin** `Disallow` en `robots.txt`: con `Disallow`, Google no pide la página y no ve el `noindex`. El widget ya lo trae de `server.js` (`noindex, indexifembedded`).
- **«No encontrado» con 404 de verdad**: `GenericErrorPage` (SSR y cliente) lleva `<meta name="robots" content="noindex">`, y `frontend/server.js` responde 404 cuando una página pública `/event(s)/…`, `/e/…` u `/organizer(s)/…` la lleva («Organizador no encontrado», «Evento no disponible», también un evento en borrador). Todo por el paso 8 (`overrides/js-textos.json`).
- **JSON-LD del evento** (SSR y cliente, paso 8): `@context` https, `@type` `MusicEvent` (música, festival, noche) o `Event`, `name` sin « | organizador», fechas con zona (`+01:00`), `price` con gastos (`price_including_taxes_and_fees`), `validFrom` solo si hay inicio de venta (el de cada entrada en el panel), `performer` (`MusicGroup`) con lo que va antes del primer «·» del título (cambio 9e70c5; si el evento tiene cartel con su sección activa, manda el de Hi.Events), sin `null` ni `currency` suelto, y la descripción sin entidades HTML (el «Meet&amp;amp;Greet» de `og:description`). Hi.Events no tiene campo de apertura de puertas: no hay `doorTime`. La dirección sale si el recinto tiene calle y código postal rellenos en el panel.
- **Autocompletar** del comprador (paso 8): `given-name`, `family-name` y `email` (también en «confirmar correo»).
- **nginx**: `/favicon.ico` se reescribe al de la marca (el de la imagen tiene 0 bytes); `absolute_redirect off` (sin «http://» en las redirecciones de nginx detrás del túnel); un año `immutable` para `/utopia/*.css|js?v=<10 hex>` y las fuentes `woff2`. **Si cambias `inicio.css`, `inicio.js` o una fuente, cambia la huella del `?v=` o el nombre**: `test/arreglos.test.mjs` comprueba que cada `?v=` de 10 hex casa con el `sha256` del fichero.
- **CLS** (`public/utopia.css`): la portada en banner sin tamaño conocido reserva un hueco 16:5.

## Al actualizar la imagen de Hi.Events

1. Cambia el digest en el compose y `docker compose up -d all-in-one`.
2. `docker logs hievents-all-in-one-1 | grep utopia-branding`: tiene que acabar en `fin: 10 OK, 0 con aviso`.
3. Si hay avisos:
   - `msgid que ya no existen`: el texto cambió en inglés; busca el nuevo en `frontend/src/locales/es.po` de la imagen y actualiza `i18n/frontend-es.json`.
   - `el original cambió`: rehaz la plantilla de `overrides/` sobre la nueva (los cambios son pocas líneas marcadas con `$utopiaEs`) y pon el `sha256` nuevo en `manifest.json`.
   - `config/app.php`: comprueba que la línea `'locale' => 'en',` sigue igual.
   - `index.html`: si cambió la cabecera, ajusta las expresiones del paso 1 (y el `<script type="module">` de entrada que busca el paso 9).
   - `textos fijos del JS`: los nombres de los `.js` llevan huella y cambian con cada versión. Busca el texto en inglés en `frontend/dist` (y en `node_modules/@mantine/core` para el `aria-label` de la contraseña), y pon en `overrides/js-textos.json` la ruta, el `sha256` del original y las veces que aparece cada texto.
4. Revisa a ojo la página del evento, la entrada, el check-in y un correo en Mailpit, y pasa axe (`scripts/axe.mjs`).
5. Los selectores de `utopia.css` usan clases estables (`hi-*`, `mantine-*`) y prefijos de módulos CSS (`[class*="_title_"]`). Una versión nueva puede cambiarlos: revísalo con las capturas.

## Reglas fijas
- El aviso de Hi.Events se queda visible y legible (AGPL §7(b), decisión da1cd7). Desde cambio 0f9d5e dice **«Powered by Utopia Tickets based on Hi.Events»**, que es la fórmula que permite el propio aviso del código cuando se modifica Hi.Events. Desde cambio e23e02, en las páginas de Hi.Events en español (la 404 del panel, el evento, el pago) dice «Funciona con Utopia Tickets, basado en Hi.Events», misma fórmula en español; las páginas propias de `/utopia/` y los correos siguen con la frase en inglés. En la web se cambia con el texto `Powered by` de `i18n/frontend-es.json` y en los correos con `overrides/message.blade.php`. El enlace sigue yendo a `https://hi.events` con el mismo tamaño y contraste. Nada de aquí lo oculta, lo encoge ni le baja el contraste. No se usa `APP_EMAIL_FOOTER_TEXT`.
- Logotipo: el apilado es el principal y el de en línea solo va en la cabecera, el panel y la barra del móvil. Detalle en `logo/REGLA-DE-USO.md`.
- Esta carpeta es una modificación de un programa AGPL: si la tiquetera se abre a internet (fase 1), el código de `branding/` se ofrece a los usuarios igual que el de Hi.Events (AGPL §13).
- Después de cambiar ficheros de `public/`, reinicia el contenedor: sirv lee la lista de ficheros al arrancar.
- Ejemplos en la marca (entrada de la pantalla de acceso, nombres y correos de los formularios): siempre en español e inventados, nunca un evento real ni de fuera.

## Mejoras de diciembre: idioma tras el JS, CSP de las páginas de Hi.Events, toque de 44 px y otros
- **Idioma al hidratar** (paso 8): sin cookie `locale`, el cliente sigue el idioma con el que pintó el servidor (`<html lang>`), no el del navegador. `server.js` pone en `<html lang>` el idioma del SSR (la plantilla trae `lang="es"` del paso 1). Un rastreador en en-US sin `Accept-Language` ve la página en español también tras ejecutar el JS. Quien elige idioma en el selector lo guarda en la cookie, que va antes.
- **CSP de las páginas públicas de Hi.Events** (paso 8, en `frontend/server.js`): organizador, evento, widget, pago, pedido, entradas y vistas previas. `server.js` genera un nonce por petición y lo pone en sus `<script>` en línea; `StaticRouterProvider` (`entry.server.js`), en el de hidratación. La cabecera solo sale si ese `<script>` lleva el nonce, así que si un parche del paso 8 no entra (imagen nueva), la página sale sin CSP en lugar de bloqueada. Permite scripts propios, Stripe.js y Turnstile; vídeos de YouTube sin cookies y Vimeo. Sin `frame-ancestors`, para que el widget y el pago se puedan enmarcar. Si se añade un servicio de fuera (un mapa incrustado, analítica, un chat), hay que añadir su origen a la CSP de `js-textos.json` o no cargará.
- **`users/me` de la API** (paso 8): no se pide en las páginas públicas (daba 401 en la consola sin sesión). El panel lo sigue pidiendo igual.
- **Resumen del pedido** (paso 8): el icono del desglose de gastos e impuestos es un `<button>` con nombre («Ver el desglose»), que se abre con el teclado.
- **Toque de 44 px**: `public/utopia.css` amplía la zona de toque de los botones e iconos de Hi.Events con un `:after` transparente (lo que se ve no cambia) y sube a 44 px el alto de los enlaces del pie; `legal.css` e `inicio.css` hacen lo mismo en las páginas propias y la portada.
- **Portada**: `inicio.js` añade un `ItemList` de schema.org con la URL de cada evento que pinta.
- Lo comprueba `test/mejoras.test.mjs`.

## Acceso y alta: CSP e idioma; CSP de la portada (cambio 10c3f4)
- **CSP de `/auth/*`** (paso 8, `frontend/server.js`): el acceso, el alta, la contraseña olvidada y la invitación llevan la misma CSP con nonce que las páginas públicas, más `frame-ancestors 'none'`. Turnstile del alta ya está permitido. El panel (`/manage/*`) sigue sin ella: el acceso entra en él con una carga completa de página. Si se añade algo de fuera al acceso (un proveedor de SSO con su script, por ejemplo), hay que añadir su origen a la CSP de `js-textos.json`.
- **Idioma del panel y del acceso** (`nginx/ubicaciones.conf`, bloque 3): sin `Accept-Language` o solo con `*`, el SSR recibe `es`, como `location /` con `idioma.conf`. No usa el map de `idioma.conf` (sin ese fichero nginx no arrancaría), sino un `set` con dos `if`. La cookie `locale` y un `Accept-Language` con idioma siguen mandando.
- **CSP de «/»** (`nginx/ubicaciones.conf`, bloque 4): la de `/utopia/` (`estaticas.conf`) más `img-src 'self' data: https:` para las portadas de los eventos. La portada no puede llevar `<script>` ni estilos en línea (salvo el JSON-LD).
- Meta descripción de la portada en 159 caracteres (máximo 160).
- Lo comprueban `test/mejoras.test.mjs` y `test/seguridad.test.mjs`.

## IP real del comprador detrás del túnel (cambio d249d5)
- **`nginx/ip-real.conf`** (paso 10, incluido en `http {}`): `set_real_ip_from IP_FIJA_DE_CLOUDFLARED` (la IP fija de cloudflared en el compose del servidor de producción) y `real_ip_header CF-Connecting-IP`. Solo desde esa IP se cree la cabecera, que pone el borde de Cloudflare; desde la VPN o la red interna se ignora. En el servidor de pruebas no hay túnel y no cambia nada.
- **PHP**: detrás de cada `include fastcgi_params;` (3 en el `nginx.conf` de la imagen) el paso 10 pone `REMOTE_ADDR $realip_remote_addr` (la conexión, como antes: Laravel sigue fiándose solo del túnel por `APP_TRUSTED_PROXIES` y no cambian el https ni el prefijo `/api`) y `HTTP_X_FORWARDED_FOR $proxy_add_x_forwarded_for` (la IP del comprador al final, que es la que toma Laravel para sus topes por IP). Con `nginx -t` antes; si falla o la imagen no tiene 3 `include fastcgi_params;`, se deja sin ella y se avisa.
- El log de acceso y el `X-Real-IP` del SSR llevan la IP del comprador. Si cambia la IP de cloudflared en el compose del servidor de producción, se cambia aquí y en `APP_TRUSTED_PROXIES`.
- Lo comprueba `test/ip-real.test.mjs`.

## Webhook de Stripe sin firma (cambio 76dd2f)
- **`nginx/ubicaciones.conf`, bloque 6** (nivel `server`, antes de elegir `location`): un `POST` a `/api/public/webhooks/stripe` (con o sin barra final) sin `Stripe-Signature`, o con la cabecera vacía, recibe `400` de nginx y no llega a Laravel. Antes respondía `204` y encolaba un job que fallaba siempre (`$headerSignature` null): quedaba en `failed_jobs` y el planificador avisaba cada minuto con «Failed jobs present in queue».
- Con firma, aunque sea mala, pasa igual que antes: solo Laravel tiene el secreto para comprobarla. Una firma mala sigue dejando un job fallido; eso ya no lo puede filtrar nginx. El `GET` sigue en `405`.
- Se aplica con `nginx -t` y `nginx -s reload` dentro del contenedor, sin recrearlo: `ubicaciones.conf` se lee de `/branding` en cada recarga y `patch.mjs` no cambia.
- Lo comprueba `test/webhook-firma.test.mjs`.

## Acuse de entrega de Brevo (cambio 0c672c)
- Hi.Events ya trae el marco: `POST /api/public/webhooks/email-delivery/{provider}` rellena `email_deliveries` (`delivered_at`, `bounced_at` y `bounce_type`, `complained_at`, `first_opened_at`, `first_clicked_at`) por `provider_message_id`, pero solo con un receptor de Postmark. La capa añade el proveedor `brevo` (paso 6): `EmailDeliveryProvider.php` (enum), `EmailDeliveryWebhookReceiverResolver.php`, `config/services.php` (`services.brevo.webhook_secret` ← `BREVO_WEBHOOK_SECRET`) y el fichero nuevo `nuevos/BrevoEmailDeliveryWebhookReceiver.php`.
- **Secreto**: `BREVO_WEBHOOK_SECRET` solo en `.env` del servidor (entra al recrear `all-in-one`). Vacío = la ruta responde 404. En Brevo, el webhook transaccional va a `https://<dominio>/api/public/webhooks/email-delivery/brevo` con autenticación `bearer` y ese token (o Basic con el secreto como contraseña). Sin cabecera válida → 401 y no cambia nada.
- **Eventos**: `delivered` → `delivered_at`; `hard_bounce`, `blocked` e `invalid_email` → `bounced_at` + `PERMANENT`; `soft_bounce` → `bounced_at` + `TRANSIENT` (un permanente posterior lo sustituye); `spam` → `complained_at`; `unique_opened`/`opened` → `first_opened_at`; `click` → `first_clicked_at`. `error` y `deferred` solo dejan línea en el log. Acepta un evento por POST o la lista de un webhook «batched».
- **Message-ID**: Hi.Events guarda el `Message-ID` de Symfony sin `<>` (`<hex>@utopiabooking.com`); el receptor busca el id de Brevo con y sin `<>`. Si llega un id que no está en la tabla, lo dice en el log («no está en email_deliveries») y responde 200 para que Brevo no reintente.
- **Log** (`docker logs`, stderr): cada evento deja `[utopia-brevo]` con categoría, correo enmascarado (`j***@dominio`) y `ref` (12 hex del sha256 del correo en minúsculas). Los rebotes y quejas van como WARNING («REBOTE PERMANENT: el correo no llegó»). Para «no me llegó»: `ref` del correo del comprador y `docker logs … | grep <ref>`.
- Lo comprueba `test/brevo-acuse.test.mjs`. Si una versión nueva de Hi.Events cambia alguno de los 3 originales, el paso 6 avisa y deja el de la imagen: la ruta `brevo` deja de existir (404) y Brevo verá fallos en sus envíos al webhook.

## cambio e23e02 · Pequeños de capa y textos (R4 del barrido cambio 7d0d08)
- **Validación del pedido** (paso 6, override de `backend/lang/es/validation.php` → `overrides/validation-es.php`): `attributes` con los campos del pedido en español (nombre, apellido, correo, confirmación del correo y los de la dirección). Antes, un apellido con cifras daba «El campo order.last name solo puede contener letras…». Los mensajes `max` del validador de Hi.Events («First name must be under 40 characters») están escritos sin `__()` y siguen en inglés.
- **Campos obligatorios del comprador** (paso 8, `js-textos.json`, junto al autocomplete): nombre, apellido, correo y confirmación llevan `aria-required="true"`, en el cliente y en el SSR. Sin `required` nativo, para que la validación siga siendo la de la página y no la burbuja del navegador.
- **Una sola CSP en `/auth/*`** (paso 8, `frontend/server.js`): la `frame-ancestors 'self'` de Hi.Events se une a la nuestra con nonce. En el acceso queda `frame-ancestors 'none'` (con dos cabeceras se cumplían las dos, así que ya era la efectiva) y en las vistas previas se añade `'self'`.
- **`legal.css`** (nginx, `ubicaciones.conf`): un año `immutable` con `?v=<VERSION de contenido.py>` (fecha y letra). No pasa a huella en la URL para no cambiar los legales aceptados, cuya `sha256` está registrada. `test/r4-capa.test.mjs` exige que la versión de las páginas case con la huella del fichero: si cambias `legal.css`, sube `VERSION`, regenera y apunta la huella nueva en el test.
- **`Permissions-Policy`** sin `interest-cohort` (FLoC ya no existe; Chrome daba error en la consola).
- **Aviso de Hi.Events de la SPA** en español: «Funciona con Utopia Tickets, basado en Hi.Events», con el mismo enlace (AGPL §7(b); el propio aviso del código permite reformularlo al modificar Hi.Events).

## cambio eaede4 · Acceso sin salto al cargar y sello con contraste
- **Salto del formulario** (CLS 0,50 en escritorio en `/auth/login`): el SSR de `/auth/*` no traía el CSS de `AuthShell` ni el de cada pantalla, que llegaba al hidratar y movía el formulario. Hi.Events ya tiene el mecanismo: `handle.styles` en la ruta, con la clave del manifiesto de Vite, y `server.js` (`routeStylesheets`) pone esos `<link rel="stylesheet">` en el HTML; upstream lo usa en el evento, el organizador y la portada del evento, no en `/auth`. El paso 8 (`js-textos.json`, entrada de `entry.server.js`) añade 7 `handle.styles`: el layout `AuthLayout` y Login, Register, ForgotPassword, ResetPassword, AcceptInvitation y RequiredTwoFactorSetup. Con CSS en el SSR, Hi.Events tampoco pinta su capa blanca de carga (`ssr-loader`). Al cambiar de imagen: si upstream ya pone `handle` en esas rutas, quitar los 7; si cambia una ruta o una clave, el paso 8 avisa y la página vuelve a saltar (sin romperse).
- **Sello «Agotado»** del panel derecho: el texto va en `--utopia-orange-ink` (#C23400, mismo tono que #FF6831 con luz 38 %), 5,2:1 sobre su fondo (antes 2,7:1); el borde sigue en el naranja de marca.
- Lo comprueba `test/login-cls.test.mjs` (en el contenedor también contra `/app`). La prueba de verdad es Lighthouse de la página servida: `out/TIQUETERA-LOGIN-CLS-CONTRASTE-20261209/`.

## cambio 989f15 · Texto alternativo de la imagen del evento al compartir (WEB-4)
- **Qué sale** (paso 8, `js-textos.json`, grupo de la OG del evento; solo el HTML del servidor, que es el que leen WhatsApp, Facebook, X y otras apps): `og:image:alt` y `twitter:image:alt` con el mismo texto, y `og:locale` con su idioma.
- **De dónde sale el texto** (`_utopiaCartelOg`): de `carteles/alt.json`, por id de evento, solo si su `imagen` es la ruta (`path`) de la portada actual y `revisado` dice quién lo revisó (vacío o «PENDIENTE…» no vale); 10 a 420 caracteres (el tope de X). Si no, «Portada del evento: <título>», que no afirma nada que no se sepa. Sin portada, la imagen OG genérica lleva el alt de la portada del sitio. `og:locale` es el del texto: `locale` del fichero o `es_ES`.
- **Al cambiar la portada de un evento** (skill `hievents-portada-evento`), poner su texto nuevo en `carteles/alt.json` con la ruta nueva; hasta entonces sale el texto por defecto, nunca el del cartel viejo. El fichero se lee en cada petición: cambiarlo no pide reiniciar. Fichero ausente o roto: texto por defecto, la página sale igual.
- Lo comprueba `test/cartel-alt.test.mjs` (con `SSR_ORIG=<prístina>`, también que los cambios encajan en el fichero de la imagen). Ensayo con el SSR de verdad: `out/ASTRA-T8-69-TEXTO-ALTERNATIVO-CARTEL-20261210/`.

## cambio 484984 · noindex en la página técnica de la API (15-dic-2026)
- `nginx/ubicaciones.conf`, bloque 7: `X-Robots-Tag: noindex` solo en `/api` (la 301) y `/api/` («Utopia Tickets API is running»), que Google tenía indexada. Nivel `server` con una variable que solo se rellena para `^/api/*$`; en el resto queda vacía y nginx no manda la cabecera. El resto de `/api/*` no cambia.
- Se aplica con `nginx -t` y `nginx -s reload`, sin recrear (la venta no se corta).
- Comprobar: `curl -sI https://tickets.utopiabooking.com/api/ | grep -i x-robots` → `noindex`; `/`, `/api/public/events/<id>` y una ficha de evento, sin esa cabecera.

## cambio ef5bf7 · Una entrada devuelta deja de valer en la puerta
- **Modal «Reembolsar pedido»** (paso 8, `js-textos.json`, grupo de cambio ef5bf7): la casilla «Cancelar también el pedido» sale **marcada de serie** en el cliente (`index-DnBg0v3K.js`) y en el SSR (`index-5AZvR2TO.js`). Se puede desmarcar. Con ella marcada, Hi.Events cancela el pedido (`OrderCancelService`): los asistentes pasan a `CANCELLED` y el check-in los rechaza («la entrada está cancelada»). En v2.2.0 venía desmarcada y una devolución dejaba las entradas activas.
- **Guarda del envío**: `cancel_order` solo va a `true` si el pedido no está ya cancelado. En un pedido cancelado la casilla no se ve, y sin la guarda el valor de serie haría que el manejador de Stripe volviera a cancelar (cantidades de producto y correo de cancelación por segunda vez).
- **Textos** (`i18n/frontend-es.json`): «Cancelar también el pedido» y una descripción que dice qué pasa («Anula todas sus entradas: dejan de valer en la puerta y vuelven a la venta…»).
- **Guía del promotor** (`paginas/contenido.py` → `public/promotores/guia.html`, «Devoluciones»): una línea junto a «pulsa Reembolsar».
- Lo que esto **no** cubre: un reembolso hecho desde el panel de Stripe solo cambia `refund_status` y no anula nada, y Hi.Events no tiene manejador de contracargos. Para eso está el aviso diario de solo lectura (`tiquetera_devoluciones_activas.py`, fuera de la capa).
- Si la imagen cambia, el paso avisa (`textos fijos del JS: … cambió`) y se rehace el grupo con las huellas nuevas; `test/reembolso-anula.test.mjs` prueba el grupo sobre fragmentos de v2.2.0.
