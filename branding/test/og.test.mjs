// cambio c4f5c9 · Imagen para compartir enlaces (OG) de las páginas propias de Utopia Tickets.
// Cada página propia (portada, ayuda, promotores, legales y 404; no las copias de legal/versiones/) declara og:image y
// twitter:image absolutos a una imagen que existe en public/, con og:image:type, :width, :height y :alt que casan con
// la imagen real: JPG opaco de 1200×630 y de menos de 300 KB.
// Ejecutar desde branding/: node --test test/og.test.mjs   (o BRANDING=<dir> node --test <ruta>/og.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(B, 'public');
const SITIO = 'https://tickets.utopiabooking.com';

function htmls(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'versiones' && n !== 'revision') out.push(...htmls(p)); }
    else if (n.endsWith('.html')) out.push(p);
  }
  return out;
}
const meta = (h, attr, name) => {
  const m = h.match(new RegExp(`<meta ${attr}="${name.replace(/[:.]/g, '\\$&')}" content="([^"]*)">`, 'g')) || [];
  return m.map((t) => t.replace(/.*content="([^"]*)">$/, '$1'));
};
// Tamaño de un JPEG leyendo su marcador SOF.
function jpegSize(buf) {
  assert.equal(buf.readUInt16BE(0), 0xffd8, 'no es un JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), comps: buf[i + 9] };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error('JPEG sin SOF');
}

test('páginas propias: og:image y twitter:image absolutos a la imagen OG, con tipo, tamaño y texto alternativo', () => {
  const pags = htmls(PUB);
  assert.ok(pags.length >= 10, `pocas páginas (${pags.length})`);
  for (const p of pags) {
    const h = readFileSync(p, 'utf8'); const r = relative(PUB, p);
    const [img, ...dup] = meta(h, 'property', 'og:image');
    assert.ok(img && !dup.length, `${r}: una og:image`);
    assert.ok(img.startsWith(SITIO + '/utopia/'), `${r}: og:image absoluta en ${SITIO}/utopia/ (${img})`);
    assert.deepEqual(meta(h, 'name', 'twitter:image'), [img], `${r}: twitter:image = og:image`);
    assert.deepEqual(meta(h, 'name', 'twitter:card'), ['summary_large_image'], `${r}: twitter:card`);
    const f = join(PUB, img.slice((SITIO + '/utopia/').length));
    assert.ok(existsSync(f), `${r}: la imagen ${img} existe en public/`);
    const buf = readFileSync(f); const s = jpegSize(buf);
    assert.deepEqual(meta(h, 'property', 'og:image:type'), ['image/jpeg'], `${r}: og:image:type`);
    assert.deepEqual(meta(h, 'property', 'og:image:width'), [String(s.w)], `${r}: og:image:width = ${s.w}`);
    assert.deepEqual(meta(h, 'property', 'og:image:height'), [String(s.h)], `${r}: og:image:height = ${s.h}`);
    const [alt] = meta(h, 'property', 'og:image:alt');
    assert.ok(alt && alt.length >= 10, `${r}: og:image:alt`);
    assert.deepEqual(meta(h, 'name', 'twitter:image:alt'), [alt], `${r}: twitter:image:alt = og:image:alt`);
    assert.ok(meta(h, 'property', 'og:title').length === 1 && meta(h, 'property', 'og:description').length === 1, `${r}: og:title y og:description`);
  }
});

test('imagen OG: JPG opaco de 1200×630 y de menos de 300 KB, con la versión en el nombre', () => {
  const dir = join(PUB, 'og');
  const fs = readdirSync(dir).filter((n) => n.endsWith('.jpg'));
  assert.ok(fs.length >= 1, 'hay imagen OG');
  for (const n of fs) {
    assert.match(n, /-v\d+\.jpg$/, `${n}: lleva -vN en el nombre`);
    const buf = readFileSync(join(dir, n)); const s = jpegSize(buf);
    assert.deepEqual([s.w, s.h], [1200, 630], `${n}: 1200×630`);
    assert.equal(s.comps, 3, `${n}: JPEG en color (3 componentes, sin transparencia)`);
    assert.ok(buf.length < 300 * 1024, `${n}: ${buf.length} B < 300 KB`);
  }
});
