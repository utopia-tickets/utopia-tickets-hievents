// cambio ddfde6 · Comprobaciones estáticas de la capa de marca para los arreglos de cambio 588d4a (P2-1, P2-2, P2-4, P2-6).
// Ejecutar desde branding/: node --test test/arreglos.test.mjs   (o BRANDING=<dir> node --test <ruta>/arreglos.test.mjs)
// La prueba de verdad (cabeceras, estados y JSON-LD servidos) es la sonda de out/TIQUETERA-ARREGLOS-3DIC-20261127.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(B, 'public');
const leer = (p) => readFileSync(join(B, p), 'utf-8');

function htmls(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'versiones' && n !== 'revision') out.push(...htmls(p)); }
    else if (n.endsWith('.html')) out.push(p);
  }
  return out;
}

test('cada /utopia/…?v=<10 hex> casa con la huella del fichero (nginx lo guarda un año, immutable)', () => {
  let n = 0;
  for (const f of htmls(PUB)) {
    for (const m of readFileSync(f, 'utf-8').matchAll(/["'(]\/utopia\/([^"'()?#\s]+\.(?:css|js))\?v=([0-9a-f]{10})["')]/g)) {
      const fichero = join(PUB, m[1]);
      assert.ok(existsSync(fichero), `${f}: no existe /utopia/${m[1]}`);
      const buf = readFileSync(fichero);
      const huellas = [createHash('sha256').update(buf).digest('hex').slice(0, 10), createHash('sha1').update(buf).digest('hex').slice(0, 10)];
      assert.ok(huellas.includes(m[2]), `${f}: /utopia/${m[1]}?v=${m[2]} no casa con el contenido (${huellas.join(' / ')})`);
      n++;
    }
  }
  assert.ok(n >= 2, `solo ${n} referencias versionadas`);
});

test('nginx: noindex por cabecera, robots.txt sin Disallow, favicon real, redirecciones relativas, caché immutable', () => {
  const u = leer('nginx/ubicaciones.conf');
  assert.match(u, /location ~ \^\/\(manage\|admin\|auth\|account\|accounts\|welcome\)[\s\S]*?add_header X-Robots-Tag "noindex, nofollow" always;\n\}/);
  for (const p of ['checkout', 'order', 'my-tickets', 'product', 'check-in', 'box-office', 'emails', 'sso']) assert.ok(u.includes(p + '|') || u.includes('|' + p + ')'), p);
  assert.match(u, /^rewrite \^\/favicon\\\.ico\$ \/utopia\/favicon\/favicon\.ico last;$/m);
  assert.match(u, /^absolute_redirect off;$/m);
  assert.match(u, /location = \/utopia\/favicon\/favicon\.ico \{[\s\S]*?add_header Content-Type "image\/x-icon" always;/);
  assert.match(u, /add_header Cache-Control \$utopia_cache always;/);
  // En el bloque /utopia/, los «if» solo llevan «set» y van antes de los «rewrite … break».
  const bloque = u.slice(u.indexOf('location ^~ /utopia/ {'), u.indexOf('location ~ ^/(manage'));
  const ifs = bloque.split('\n').map((x) => x.trim()).filter((x) => x.startsWith('if ('));
  assert.equal(ifs.length, 7); // cambio e23e02: 4 + los 3 de legal.css con versión de fecha
  for (const l of ifs) assert.match(l, /\{ set \$utopia_\w+ "[^"]*"; \}$/);
  assert.ok(bloque.lastIndexOf('if (') < bloque.indexOf('rewrite '), 'los if van antes de los rewrite');
  const robots = readFileSync(join(PUB, 'robots.txt'), 'utf-8');
  assert.doesNotMatch(robots, /Disallow/);
  assert.ok(statSync(join(PUB, 'favicon/favicon.ico')).size > 0);
});

test('sitemap propio con la portada y sin la 404', () => {
  const s = readFileSync(join(PUB, 'sitemap.xml'), 'utf-8');
  assert.match(s, /<loc>https:\/\/tickets\.utopiabooking\.com\/<\/loc>/);
  assert.doesNotMatch(s, /404\.html|versiones\//);
});

test('js-textos.json: JSON-LD, noindex/404 y autocomplete, con cada cambio una sola vez', () => {
  const J = JSON.parse(leer('overrides/js-textos.json'));
  const todos = J.grupos.flatMap((g) => g.ficheros.map((f) => ({ ruta: f.ruta, cambios: f.cambios || g.cambios })));
  const de = (ruta) => (todos.find((f) => f.ruta === ruta) || { cambios: [] }).cambios.map((c) => c[1]).join('\n');
  const ssr = de('frontend/dist/server/assets/index-BFzkTHa0.js');
  const cli = de('frontend/dist/client/assets/index-BjMQdjB0.js');
  for (const t of [ssr, cli]) {
    assert.match(t, /"@context": ?"https:\/\/schema\.org"/);
    assert.match(t, /MusicEvent/);
    assert.match(t, /price_including_taxes_and_fees/);
    assert.match(t, /\.format\(\)/);
    assert.doesNotMatch(t, /http:\/\/schema\.org/);
  }
  assert.match(de('frontend/dist/client/assets/index-gmg7RKMK.js'), /autoComplete:"given-name"[\s\S]*autoComplete:"family-name"[\s\S]*autoComplete:"email"/);
  assert.match(de('frontend/dist/server/assets/index-CFCUjbrE.js'), /autoComplete: "given-name"[\s\S]*autoComplete: "family-name"[\s\S]*autoComplete: "email"/);
  assert.match(de('frontend/dist/server/assets/index-CnECRYfW.js'), /name: "robots",\n\s*content: "noindex"/);
  assert.match(de('frontend/dist/client/assets/index-DrXRXqsy.js'), /\{name:"robots",content:"noindex"\}/);
  assert.match(de('frontend/server.js'), /utopiaNoEncontrado \? 404/);
  for (const f of todos) for (const c of f.cambios) assert.equal(c.length, 3, f.ruta);
});

test('CLS: hueco reservado para la portada en banner sin tamaño', () => {
  assert.match(readFileSync(join(PUB, 'utopia.css'), 'utf-8'), /\[data-variant="banner"\]:not\(\[data-sized\]\) \{ aspect-ratio: 16 \/ 5;/);
});
