// Comprobaciones estáticas de las mejoras de diciembre de la capa de marca: idioma tras el JS, CSP de las páginas
// públicas de Hi.Events con nonce, la consulta users/me de la API fuera de las páginas públicas, botón del desglose del resumen del
// pedido, zonas de toque de 44 px e ItemList de la portada.
// Ejecutar desde branding/: node --test test/mejoras.test.mjs   (o BRANDING=<dir> node --test <ruta>/mejoras.test.mjs)
// Dentro del contenedor (existe /app/frontend) comprueba además cada cambio contra el original de la imagen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (p) => readFileSync(join(B, p), 'utf-8');
const J = JSON.parse(leer('overrides/js-textos.json'));
const todos = J.grupos.flatMap((g) => g.ficheros.map((f) => ({ ...f, cambios: f.cambios || g.cambios })));
const de = (ruta) => { const f = todos.find((x) => x.ruta === ruta); assert.ok(f, `falta ${ruta} en js-textos.json`); return f; };
const nuevo = (ruta) => de(ruta).cambios.map((c) => c[1]).join('\n');

test('CSP de las páginas públicas (server.js): nonce propio, Stripe y Turnstile, sin unsafe en los scripts y enmarcable', () => {
  const srv = nuevo('frontend/server.js');
  const m = srv.match(/const utopiaCsp = ([\s\S]*?);\n/);
  assert.ok(m, 'falta la CSP en el parche de server.js');
  const csp = m[1].split('\n').map((l) => (l.match(/["`]([^"`]*)["`]/) || [, ''])[1]).join('').replace('${utopiaNonce}', 'NONCE');
  const d = Object.fromEntries(csp.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [k, ...v] = x.split(/\s+/); return [k, v]; }));
  for (const k of ['default-src', 'script-src', 'style-src', 'img-src', 'connect-src', 'frame-src', 'object-src', 'base-uri', 'form-action']) assert.ok(d[k], `falta ${k}`);
  assert.deepEqual(d['default-src'], ["'self'"]);
  assert.ok(d['script-src'].includes("'nonce-NONCE'"), 'script-src sin el nonce de la petición');
  for (const h of ['https://js.stripe.com', 'https://*.js.stripe.com', 'https://challenges.cloudflare.com']) assert.ok(d['script-src'].includes(h), `script-src sin ${h}`);
  assert.ok(!d['script-src'].some((x) => /unsafe|^\*$|^https:$/.test(x)), 'script-src con unsafe-* o comodín');
  for (const h of ['https://js.stripe.com', 'https://hooks.stripe.com', 'https://challenges.cloudflare.com']) assert.ok(d['frame-src'].includes(h), `frame-src sin ${h}`);
  assert.ok(d['connect-src'].includes('https://api.stripe.com'));
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.ok(!('frame-ancestors' in d), 'el widget y el pago tienen que poder enmarcarse');
  // El nonce lo genera server.js (no viene de la petición) y la CSP solo sale si la hidratación lo lleva.
  assert.ok(srv.includes('const utopiaNonce = globalThis.crypto.randomUUID().replace(/-/g, "");'));
  assert.ok(srv.includes('req.headers["x-utopia-nonce"] = utopiaNonce;'));
  assert.ok(srv.includes('if ((utopiaPublica || utopiaAcceso) && utopiaHidrataOk) {'));
  assert.ok(srv.includes('const utopiaPreviaFa = utopiaPrevia === "frame-ancestors \'self\'";'), 'se pierde la frame-ancestors de las vistas previas');
  // Solo los <script> en línea reciben el nonce; los <script src> de fuera siguen sujetos a la lista.
  const re = new RegExp(srv.match(/s\.replace\(\/(.*)\/g, `<script nonce=/)[1]);
  assert.ok(re.test('<script>'), 'el en línea tiene que recibir el nonce');
  assert.ok(!re.test('<script async src="https://www.googletagmanager.com/gtag/js?id=X">'), 'un script de fuera no puede recibir el nonce');
  // Rutas públicas: requestPathOf va en minúsculas, así que /Event/1/X también lleva CSP.
  const pub = new RegExp(srv.match(/const utopiaPublica = \/(.*)\/\.test\(requestPathOf\(req\)\);/)[1]);
  for (const p of ['/events/1/utopia', '/event/1/x', '/widget/1', '/checkout/1/abc/details', '/order/1/abc/print', '/my-tickets/abc', '/event/1/preview']) assert.ok(pub.test(p), p);
  for (const p of ['/manage/events', '/auth/login', '/check-in/abc', '/box-office/abc', '/sso/x', '/widget.js']) assert.ok(!pub.test(p), p);
  // cambio 10c3f4 · El acceso y el alta (/auth/*) llevan la misma CSP con frame-ancestors 'none'; el panel no.
  const acc = new RegExp(srv.match(/const utopiaAcceso = \/(.*)\/\.test\(requestPathOf\(req\)\);/)[1]);
  for (const p of ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password/x', '/auth/accept-invitation/x', '/auth']) assert.ok(acc.test(p), p);
  for (const p of ['/manage/events', '/authx', '/account', '/welcome', '/event/1/auth', '/widget/1']) assert.ok(!acc.test(p), p);
  // cambio e23e02 · Una sola CSP: la «frame-ancestors 'self'» de las vistas previas se suma dentro de la nuestra.
  assert.ok(srv.includes(`const utopiaCspFinal = utopiaAcceso ? utopiaCsp + "; frame-ancestors 'none'"`), 'el acceso sin frame-ancestors none');
  assert.ok(srv.includes(`: (utopiaPreviaFa ? utopiaCsp + "; frame-ancestors 'self'" : utopiaCsp);`), 'las vistas previas pierden frame-ancestors self');
  assert.ok(srv.includes('res.setHeader("Content-Security-Policy", (utopiaPrevia && !utopiaPreviaFa) ? [].concat(utopiaPrevia, utopiaCspFinal) : utopiaCspFinal);'), 'la CSP final no es la que se manda');
});

test('nginx sin cambios de esta tarea: no hay csp-publica.conf ni X-Utopia-Nonce', () => {
  assert.ok(!existsSync(join(B, 'nginx/csp-publica.conf')));
  assert.doesNotMatch(leer('nginx/ubicaciones.conf'), /X-Utopia-Nonce|csp-publica/);
});

test('js-textos.json: idioma del SSR, nonce, users/me y botón del desglose, cada cambio con su cuenta', () => {
  const cli = nuevo('frontend/dist/client/assets/index-D_iCEXGN.js');
  assert.match(cli, /Yv\(n\|\|document\.documentElement\.lang\|\|window\.navigator\.language\)/);
  assert.match(cli, /iE=\(t=!0\)=>su\(\{.*enabled:t\}\)/);
  assert.equal(cli.split('iE(typeof window>"u"||!/^\\/(event|events').length - 1, 2, 'P9 y U9 sin la condición de página pública');
  assert.match(cli, /Gestiona eventos y vende entradas online con Hi\.Events/, 'se perdió el texto emergente del grupo');
  const ssr = nuevo('frontend/dist/server/entry.server.js');
  assert.match(ssr, /StaticRouterProvider, \{\n\s+router: routerWithContext,\n\s+context,\n\s+nonce: \/\^\[0-9a-f\]\{32\}\$\//);
  assert.match(ssr, /Gestiona eventos y vende entradas online con Hi\.Events/);
  const srv = nuevo('frontend/server.js');
  assert.match(srv, /utopiaNoEncontrado \? 404/, 'se perdió el 404 de verdad');
  assert.ok(srv.includes('.replace(/<html lang="[^"]*">/, '));
  assert.match(srv, /const html = utopiaConNonce\(template\)/);
  assert.ok(nuevo('frontend/dist/server/entry.server.js').includes('params.req.headers["x-utopia-nonce"]'));
  assert.ok(srv.includes('.replace("<!--app-html-->", () => appHtml)'), 'el HTML de la app no recibe el nonce');
  assert.ok(nuevo('frontend/dist/client/assets/index-CDEqVKrc.js').includes('e.jsx("button",{type:"button",className:t.infoIcon,"aria-label":"Ver el desglose"'));
  assert.ok(nuevo('frontend/dist/client/assets/index-CDEqVKrc.js').includes('e.jsx("h1",{className:m.title,children:l})'), 'el pago sin <h1>');
  assert.ok(nuevo('frontend/dist/server/assets/index-BV0QxIqZ.js').includes('jsx("h1", {\n      className: classes$1.title,'), 'el pago (SSR) sin <h1>');
  assert.ok(srv.includes('type="application\\/ld\\+json")(?![^>]*\\snonce=)/g, `<script nonce="${utopiaNonce}"`'), 'JSON-LD del helmet sin nonce');
  assert.match(nuevo('frontend/dist/server/assets/index-BV0QxIqZ.js'), /jsx\("button", \{\n\s+type: "button",\n\s+className: classes\.infoIcon,\n\s+"aria-label": "Ver el desglose",/);
  // Un fichero solo puede estar una vez: el paso 8 parte siempre del original, y la segunda entrada borraría la primera.
  const rutas = todos.map((f) => f.ruta);
  assert.equal(new Set(rutas).size, rutas.length, 'un fichero repetido en js-textos.json');
  for (const f of todos) for (const c of f.cambios) assert.equal(c.length, 3, f.ruta);
});

test('dentro del contenedor: cada cambio casa con el original de la imagen (sha256 y cuentas)', { skip: !existsSync('/app/frontend') && 'fuera del contenedor' }, () => {
  for (const f of todos) {
    const p = join('/app', f.ruta);
    if (!existsSync(p)) continue;
    const orig = readFileSync(existsSync(p + '.utopia-orig') ? p + '.utopia-orig' : p, 'utf-8');
    assert.equal(createHash('sha256').update(orig).digest('hex'), f.sha256, `${f.ruta}: el original cambió`);
    let out = orig;
    for (const [a, b, n] of f.cambios) { assert.equal(out.split(a).length - 1, n, `${f.ruta}: ${a.slice(0, 60)}`); out = out.split(a).join(b); }
  }
});

test('toque de 44 px en utopia.css, legal.css e inicio.css; ItemList en la portada', () => {
  const u = leer('public/utopia.css');
  assert.ok(u.includes('width: max(100%, 44px); height: max(100%, 44px);'));
  assert.ok(u.includes('[class*="_footerLinks_"] a[class*="_footerLink_"], .utopia-pie-legal a { min-height: 44px; }'));
  assert.ok(u.includes('button[class*="_infoIcon_"] { appearance: none;'));
  assert.ok(u.includes('[class*="_stepTitleBlock_"] h1[class*="_title_"] { font-weight: 700 !important;'));
  assert.ok(leer('public/legal/legal.css').includes('.mainnav a, footer > a, footer .powered a, nav.toc li a { display: inline-flex; align-items: center; min-height: 44px; }'));
  assert.ok(leer('public/inicio/inicio.css').includes('.top .acceso, .seccion-cab a { display: inline-flex; align-items: center; min-height: 44px; }'));
  const js = leer('public/inicio/inicio.js');
  assert.ok(js.includes("'@type': 'ItemList'"));
  assert.ok(js.includes('datosParaBuscadores(evs);'));
  assert.ok(js.includes(".replace(/</g, '\\\\u003c')"), 'el JSON-LD escapa «<»');
});
