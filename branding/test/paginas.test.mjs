// Generador de las páginas propias (paginas/gen_paginas.py): se ejecuta de verdad en una copia temporal de
// paginas/ y public/, nunca sobre el árbol del repo.
// - Con la configuración publicada (BORRADOR=0 REPO_PUBLICO=1) reproduce byte a byte lo que hay en public/: el código
//   ofrecido (AGPL §13) es el que genera lo que se sirve.
// - El sitemap que escribe lista justo las páginas indexables que acaba de escribir, más la portada; ni la 404 ni las
//   copias de legal/versiones/.
// - En borrador (por defecto) nada es indexable y el sitemap sale vacío; las versiones legales llevan «-borrador».
// - SITIO cambia todas las URL absolutas (canónica, og:url, sitemap, robots.txt).
// - legal/versiones.json: la huella de cada documento es la del fichero y su copia en versiones/ es idéntica.
// - Es idempotente y solo escribe dentro de public/.
// Ejecutar desde branding/: node --test test/paginas.test.mjs   (necesita python3)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const SITIO = 'https://tickets.utopiabooking.com';
const PUBLICADA = { BORRADOR: '0', REPO_PUBLICO: '1' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const meta = (h, re) => (h.match(re) || [])[1];

function arbol(dir, base = dir, out = new Map()) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) arbol(p, base, out);
    else out.set(relative(base, p), sha(readFileSync(p)));
  }
  return out;
}

// Copia temporal con paginas/ y public/ y ejecuta el generador; devuelve la ruta y lo que escribió.
function generar(env = {}, dir = null) {
  if (!dir) {
    dir = mkdtempSync(join(tmpdir(), 'utopia-paginas-'));
    cpSync(join(B, 'paginas'), join(dir, 'paginas'), { recursive: true });
    cpSync(join(B, 'public'), join(dir, 'public'), { recursive: true });
  }
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['BORRADOR', 'REPO_PUBLICO', 'SITIO'].includes(k)));
  const out = execFileSync('python3', ['-I', '-B', join(dir, 'paginas', 'gen_paginas.py')],
    { env: { ...limpio, ...env }, encoding: 'utf8' });
  const escritas = [...out.matchAll(/^escrita (.+)$/gm)].map((m) => m[1]);
  return { dir, pub: join(dir, 'public'), out, escritas };
}
const sitemapLocs = (pub) => [...readFileSync(join(pub, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

test('configuración publicada: reproduce byte a byte lo que hay en public/', (t) => {
  const g = generar(PUBLICADA);
  t.after(() => rmSync(g.dir, { recursive: true, force: true }));
  const html = g.escritas.filter((f) => f.endsWith('.html'));
  assert.ok(html.length >= 10, `pocas páginas: ${html.length}`);
  for (const f of [...g.escritas, 'sitemap.xml', 'robots.txt']) {
    assert.equal(sha(readFileSync(join(g.pub, f))), sha(readFileSync(join(B, 'public', f))),
      `public/${f} no es lo que genera gen_paginas.py con BORRADOR=0 REPO_PUBLICO=1`);
  }
  // Todo public/ igual, legal/versiones.json y sus copias incluidos: la huella que guarda cada alta es la que regenera
  // el código publicado, no solo una coherente consigo misma (los tests siguientes miran esa coherencia).
  assert.deepEqual(arbol(g.pub), arbol(join(B, 'public')), 'el generador no añade ni cambia ningún otro fichero de public/, legal/versiones.json incluido');
});

// Prueba legal del alta: utopia_aceptaciones guarda la huella que dice legal/versiones.json. Tiene que ser la del
// documento que se sirve, y su copia en legal/versiones/ tiene que ser ese mismo documento, byte a byte. Si cambia
// un legal publicado (aunque sea solo el <head> o un enlace), hay que regenerar con gen_paginas.py
// (BORRADOR=0 REPO_PUBLICO=1) y publicar versiones.json con sus copias nuevas.
test('versiones.json publicado = huella de los legales publicados, con su copia', () => {
  const pub = join(B, 'public');
  const v = JSON.parse(readFileSync(join(pub, 'legal/versiones.json'), 'utf8'));
  assert.ok(Object.keys(v.documentos).length > 0, 'versiones.json sin documentos');
  for (const [doc, d] of Object.entries(v.documentos)) {
    const servido = sha(readFileSync(join(pub, d.url.replace(/^\/utopia\//, ''))));
    assert.equal(d.sha256, servido, `${doc}: versiones.json no tiene la huella del documento servido`);
    const copia = join(pub, d.copia.replace(/^\/utopia\//, ''));
    assert.ok(existsSync(copia), `${doc}: falta su copia`);
    assert.equal(sha(readFileSync(copia)), servido, `${doc}: la copia no es el documento servido`);
  }
});

test('sitemap = las páginas indexables que escribe el generador, más la portada', (t) => {
  const g = generar(PUBLICADA);
  t.after(() => rmSync(g.dir, { recursive: true, force: true }));
  const indexables = [`${SITIO}/`];
  const noindex = [];
  for (const f of g.escritas.filter((x) => x.endsWith('.html'))) {
    const h = readFileSync(join(g.pub, f), 'utf8');
    const robots = meta(h, /<meta name="robots" content="([^"]+)">/) || '';
    const canon = meta(h, /<link rel="canonical" href="([^"]+)">/);
    if (robots.startsWith('index')) {
      assert.ok(canon, `${f} es indexable y no tiene canónica`);
      assert.equal(canon, `${SITIO}/utopia/${f.replace(/index\.html$/, '')}`, `canónica de ${f}`);
      indexables.push(canon);
    } else noindex.push(f);
  }
  assert.deepEqual(noindex, ['404.html'], 'solo la 404 queda fuera del índice');
  const locs = sitemapLocs(g.pub);
  assert.equal(new Set(locs).size, locs.length, 'URL repetidas en el sitemap');
  assert.deepEqual([...locs].sort(), indexables.sort());
  assert.equal(locs[0], `${SITIO}/`, 'la portada va la primera');
  assert.match(g.out, new RegExp(`^sitemap ${locs.length} URL$`, 'm'));
  assert.doesNotMatch(readFileSync(join(g.pub, 'sitemap.xml'), 'utf8'), /404\.html|\/versiones\//);
});

test('en borrador nada es indexable: sitemap vacío, noindex y versiones «-borrador»', (t) => {
  const g = generar({});
  t.after(() => rmSync(g.dir, { recursive: true, force: true }));
  assert.deepEqual(sitemapLocs(g.pub), []);
  for (const f of g.escritas.filter((x) => x.endsWith('.html'))) {
    const robots = meta(readFileSync(join(g.pub, f), 'utf8'), /<meta name="robots" content="([^"]+)">/);
    assert.match(robots, /^noindex/, `${f} en borrador tiene que ser noindex`);
  }
  const legal = readFileSync(join(g.pub, 'legal/aviso-legal.html'), 'utf8');
  assert.match(legal, /class="draft"/, 'banda de borrador en los legales');
  assert.doesNotMatch(legal, /Código fuente \(AGPL\)/, 'sin REPO_PUBLICO no enlaza el repo');
  const v = JSON.parse(readFileSync(join(g.pub, 'legal/versiones.json'), 'utf8'));
  for (const [doc, d] of Object.entries(v.documentos)) assert.match(d.version, /-borrador$/, `versión de ${doc}`);
});

test('SITIO cambia todas las URL absolutas', (t) => {
  const otro = 'https://prueba.example.org';
  const g = generar({ ...PUBLICADA, SITIO: otro + '/' });
  t.after(() => rmSync(g.dir, { recursive: true, force: true }));
  for (const u of sitemapLocs(g.pub)) assert.ok(u.startsWith(otro + '/'), u);
  for (const f of g.escritas.filter((x) => x.endsWith('.html') && x !== '404.html')) {
    const h = readFileSync(join(g.pub, f), 'utf8');
    for (const re of [/<link rel="canonical" href="([^"]+)">/, /<meta property="og:url" content="([^"]+)">/, /<meta property="og:image" content="([^"]+)">/]) {
      assert.ok((meta(h, re) || '').startsWith(otro + '/'), `${f}: ${re}`);
    }
  }
  const robots = readFileSync(join(g.pub, 'robots.txt'), 'utf8');
  assert.match(robots, new RegExp(`Sitemap: ${otro}/utopia/sitemap.xml`));
  assert.doesNotMatch(robots + readFileSync(join(g.pub, 'sitemap.xml'), 'utf8'), /tickets\.utopiabooking\.com/);
});

test('versiones.json: huella del documento y copia idéntica en legal/versiones/', (t) => {
  const g = generar(PUBLICADA);
  t.after(() => rmSync(g.dir, { recursive: true, force: true }));
  const v = JSON.parse(readFileSync(join(g.pub, 'legal/versiones.json'), 'utf8'));
  assert.deepEqual(Object.keys(v.documentos).sort(),
    ['condiciones-de-compra', 'condiciones-promotores', 'privacidad', 'reventa-y-transferencia']);
  for (const [doc, d] of Object.entries(v.documentos)) {
    const f = join(g.pub, d.url.replace(/^\/utopia\//, ''));
    assert.equal(d.sha256, sha(readFileSync(f)), `huella de ${doc}`);
    const copia = join(g.pub, d.copia.replace(/^\/utopia\//, ''));
    assert.ok(existsSync(copia), `copia de ${doc}`);
    assert.equal(sha(readFileSync(copia)), d.sha256, `la copia de ${doc} es el documento aceptado`);
    assert.ok(copia.endsWith(`-${d.sha256.slice(0, 12)}.html`), `nombre de la copia de ${doc}`);
  }
});

test('idempotente y solo escribe dentro de public/', (t) => {
  const g1 = generar(PUBLICADA);
  t.after(() => rmSync(g1.dir, { recursive: true, force: true }));
  const fuera = arbol(join(g1.dir, 'paginas'));
  const antes = arbol(g1.pub);
  generar(PUBLICADA, g1.dir);
  assert.deepEqual(arbol(g1.pub), antes, 'una segunda pasada no cambia nada');
  assert.deepEqual(arbol(join(g1.dir, 'paginas')), fuera, 'no escribe fuera de public/');
  assert.deepEqual(readdirSync(g1.dir).sort(), ['paginas', 'public']);
});
