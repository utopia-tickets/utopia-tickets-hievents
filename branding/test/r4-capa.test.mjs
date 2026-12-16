// cambio e23e02 · R4 del barrido cambio 7d0d08: pequeños de capa y textos.
// Lo que no puede volver atrás sin que nadie se entere:
// - los mensajes de validación del pedido nombran los campos en español (no «order.last name»);
// - los 4 campos del comprador del pago llevan aria-required (cliente y SSR);
// - server.js manda una sola CSP en /auth/* y en las vistas previas;
// - legal.css va un año «immutable» con su versión de fecha, y esa versión casa con la huella del fichero;
// - Permissions-Policy sin interest-cohort;
// - el aviso de Hi.Events de la SPA en español conserva el enlace (el texto va justo antes de <a>Hi.Events</a>).
// La prueba de verdad (cabeceras y páginas servidas) es la sonda de out/TICKETS-R4-PEQUENOS-CAPA-20261207.
// Ejecutar desde branding/: node --test test/r4-capa.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(B, 'public');
const leer = (p) => readFileSync(join(B, p), 'utf-8');

// Huella de legal.css por versión (la VERSION de paginas/contenido.py). Si cambias legal.css, sube VERSION, regenera
// las páginas y añade aquí la huella nueva: nginx lo guarda un año sin volver a preguntar.
const LEGAL_CSS = { '20261125b': '7e80e4bff0375e87cb637b3c538abfe6fdc6b5b1f01a1baea1f0719c766d2806' };

function htmls(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'versiones' && n !== 'revision') out.push(...htmls(p)); }
    else if (n.endsWith('.html')) out.push(p);
  }
  return out;
}

test('validación del pedido: atributos en español en lang/es/validation.php (override del paso 6)', () => {
  const man = JSON.parse(leer('overrides/manifest.json'));
  const it = man.find((m) => m.target === 'backend/lang/es/validation.php');
  assert.ok(it && !it.nuevo && /^[0-9a-f]{64}$/.test(it.originalSha256), 'entrada del manifest con la huella del original');
  const v = leer(join('overrides', it.file));
  for (const [k, n] of [['order.first_name', 'nombre'], ['order.last_name', 'apellido'], ['order.email', 'correo']]) {
    assert.match(v, new RegExp(`'${k.replace('.', '\\.')}' => '${n}'`), k);
  }
  assert.doesNotMatch(v, /'attributes' => \[\],/);
});

test('pago: los 4 campos del comprador con aria-required (cliente y SSR)', () => {
  const J = JSON.parse(leer('overrides/js-textos.json'));
  const todos = J.grupos.flatMap((g) => g.ficheros.map((f) => ({ ruta: f.ruta, cambios: f.cambios || g.cambios })));
  const de = (ruta) => (todos.find((f) => f.ruta === ruta) || { cambios: [] }).cambios.map((c) => c[1]).join('\n');
  const cli = de('frontend/dist/client/assets/index-gmg7RKMK.js');
  const ssr = de('frontend/dist/server/assets/index-CFCUjbrE.js');
  for (const campo of ['first_name', 'last_name', 'email', 'email_confirmation']) {
    assert.match(cli, new RegExp(`"aria-required":!0,\\.\\.\\.a\\.getInputProps\\("order\\.${campo}"\\)`), `cliente ${campo}`);
    assert.match(ssr, new RegExp(`"aria-required": true,\\n\\s*\\.\\.\\.form\\.getInputProps\\("order\\.${campo}"\\)`), `SSR ${campo}`);
  }
});

test('server.js: una sola CSP en el acceso y las vistas previas', () => {
  const J = JSON.parse(leer('overrides/js-textos.json'));
  const s = J.grupos.flatMap((g) => g.ficheros).filter((f) => f.ruta === 'frontend/server.js').flatMap((f) => f.cambios).map((c) => c[1]).join('\n');
  assert.match(s, /const utopiaPreviaFa = utopiaPrevia === "frame-ancestors 'self'";/);
  assert.match(s, /\(utopiaPrevia && !utopiaPreviaFa\) \? \[\]\.concat\(utopiaPrevia, utopiaCspFinal\) : utopiaCspFinal/);
  assert.match(s, /utopiaAcceso \? utopiaCsp \+ "; frame-ancestors 'none'"/);
});

test('nginx: legal.css un año immutable con versión de fecha, y Permissions-Policy sin interest-cohort', () => {
  const u = leer('nginx/ubicaciones.conf');
  assert.match(u, /if \(\$arg_v ~ "\^\[0-9\]\{8\}\[a-z\]\?\$"\) \{ set \$utopia_legal_css "f"; \}/);
  assert.match(u, /if \(\$uri = "\/utopia\/legal\/legal\.css"\) \{ set \$utopia_legal_css "\$\{utopia_legal_css\}l"; \}/);
  assert.match(u, /if \(\$utopia_legal_css = "fl"\) \{ set \$utopia_cache "public, max-age=31536000, immutable"; \}/);
  const cab = leer('nginx/cabeceras.conf').replace(/^#.*$/gm, '');
  assert.match(cab, /Permissions-Policy "geolocation=\(\), microphone=\(\), usb=\(\)"/);
  assert.doesNotMatch(cab, /interest-cohort/);
});

test('legal.css: la versión de las páginas casa con la huella del fichero', () => {
  const sha = createHash('sha256').update(readFileSync(join(PUB, 'legal/legal.css'))).digest('hex');
  const vistas = new Set();
  for (const f of htmls(PUB)) for (const m of readFileSync(f, 'utf-8').matchAll(/\/utopia\/legal\/legal\.css\?v=([^"'\s)]+)/g)) vistas.add(m[1]);
  assert.ok(vistas.size >= 1, 'alguna página enlaza legal.css');
  for (const v of vistas) {
    assert.match(v, /^[0-9]{8}[a-z]?$/, `versión ${v} con forma de fecha (la que nginx guarda un año)`);
    assert.equal(LEGAL_CSS[v], sha, `legal.css?v=${v}: la huella no casa; sube VERSION en contenido.py, regenera y apunta la huella`);
  }
});

test('aviso de Hi.Events de la SPA en español, con «Utopia Tickets» y «basado en»', () => {
  const es = JSON.parse(leer('i18n/frontend-es.json'));
  assert.equal(es['Powered by'], 'Funciona con Utopia Tickets, basado en');
});
