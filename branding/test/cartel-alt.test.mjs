// cambio 989f15 (WEB-4) · Texto alternativo de la imagen que se comparte de la ficha del evento y su idioma
// (og:image:alt, twitter:image:alt y og:locale), en el SSR (paso 8, overrides/js-textos.json, grupo de la OG del evento).
// - Con texto revisado en carteles/alt.json para la portada ACTUAL del evento: ese texto y su idioma.
// - Si la portada cambió, si nadie lo revisó («PENDIENTE…») o si el texto no vale: «Portada del evento: <título>».
// - Sin portada (imagen OG genérica): el mismo alt que la portada del sitio (public/inicio/index.html).
// Ejecutar desde branding/: node --test test/cartel-alt.test.mjs   (o BRANDING=<dir> node --test <ruta>)
// Con SSR_ORIG=<copia prístina de index-BFzkTHa0.js> comprueba además que los cambios encajan en el fichero de la imagen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const J = JSON.parse(readFileSync(join(B, 'overrides/js-textos.json'), 'utf-8'));
const SSR = 'frontend/dist/server/assets/index-BFzkTHa0.js';
const fich = J.grupos.flatMap((g) => g.ficheros.map((f) => ({ ...f, cambios: f.cambios || g.cambios }))).find((f) => f.ruta === SSR);
const nuevos = fich.cambios.filter(([de, a]) => !de.includes('_utopiaOg') && (a.includes('_utopiaOg') || a.includes('_utopiaCartelOg')));
const ALT_PORTADA = (() => {
  const h = readFileSync(join(B, 'public/inicio/index.html'), 'utf8');
  return h.match(/<meta property="og:image:alt" content="([^"]*)">/)[1];
})();

// La función tal cual va en js-textos.json, con eventCoverImage (de Hi.Events) y process falsos.
const helper = (() => {
  const c = fich.cambios.filter(([, a]) => a.includes('function _utopiaCartelOg('));
  assert.equal(c.length, 1, 'un solo cambio define _utopiaCartelOg');
  const [de, a] = c[0];
  return a.slice(0, a.length - de.length);
})();
function og(event, fichero) {
  const fs = { readFileSync: (p, enc) => {
    assert.equal(p, '/branding/carteles/alt.json'); assert.equal(enc, 'utf8');
    if (fichero instanceof Error) throw fichero;
    return typeof fichero === 'string' ? fichero : JSON.stringify(fichero);
  } };
  const proc = { getBuiltinModule: (m) => { assert.equal(m, 'node:fs'); return fs; } };
  const cover = (ev) => ev && ev.images && ev.images.find((i) => i.type === 'EVENT_COVER');
  return new Function('eventCoverImage', 'process', `${helper}\nreturn _utopiaCartelOg;`)(cover, proc)(event);
}

const PORTADA = 'event_cover/ejemplo-portada-1600x900-ABCDE.jpg';
const TITULO = 'Dúo Ejemplo & Amigos · Gira 2027 · Ciudad';
const ev = (path = PORTADA, title = TITULO, id = 5) => ({
  id, title, images: [{ type: 'TICKET_LOGO', path: 'ticket_logo/x.png', url: 'https://t/storage/ticket_logo/x.png' },
    ...(path ? [{ type: 'EVENT_COVER', path, url: `https://tickets.utopiabooking.com/storage/${path}` }] : [])],
});
const ALT5 = 'Cartel de Dúo Ejemplo & Amigos, gira 2027: los dos sonríen. Viernes 5 de marzo, Ciudad.';
const mapa = (e) => ({ eventos: { 5: { imagen: PORTADA, alt: ALT5, locale: 'es_ES', revisado: 'Persona revisora, 12-dic-2026', ...e } } });
const POR_DEFECTO = { alt: `Portada del evento: ${TITULO}`, locale: 'es_ES' };

test('legítimo: texto revisado para la portada actual → ese texto y su idioma', () => {
  assert.deepEqual(og(ev(), mapa()), { alt: ALT5, locale: 'es_ES' });
  assert.deepEqual(og(ev(), mapa({ locale: 'pt_PT' })), { alt: ALT5, locale: 'pt_PT' });
  assert.deepEqual(og(ev(), mapa({ alt: `  ${ALT5.replace(' los dos', '\n  los dos')}  ` })), { alt: ALT5, locale: 'es_ES' }, 'espacios recogidos');
});

test('debe caer: un cartel nuevo no hereda la descripción del anterior', () => {
  assert.deepEqual(og(ev('event_cover/cartel-nuevo-ABCDE.jpg'), mapa()), POR_DEFECTO);
});

test('debe caer: texto sin revisar por una persona no sale (BLOG-18)', () => {
  for (const revisado of [undefined, '', '   ', 'PENDIENTE: borrador automático', 'pendiente de revisión', 7]) {
    assert.deepEqual(og(ev(), mapa({ revisado })), POR_DEFECTO, `revisado=${JSON.stringify(revisado)}`);
  }
});

test('debe caer: texto que no vale o fichero roto → «Portada del evento: <título>», sin romper la página', () => {
  for (const e of [{ alt: 'corto' }, { alt: 'x'.repeat(421) }, { alt: 42 }, { imagen: undefined }, { imagen: 5 }]) {
    assert.deepEqual(og(ev(), mapa(e)), POR_DEFECTO, JSON.stringify(e));
  }
  assert.deepEqual(og(ev(), mapa({ alt: 'x'.repeat(420) })).alt.length, 420, '420 sí (tope de twitter:image:alt)');
  for (const f of [new Error('ENOENT'), '{roto', 'null', '[]', { eventos: null }, { eventos: { 6: mapa().eventos[5] } }]) {
    assert.deepEqual(og(ev(), f), POR_DEFECTO, String(f));
  }
  assert.deepEqual(og(ev(PORTADA, TITULO, '__proto__'), { eventos: JSON.parse('{"__proto__": {"imagen": "x"}}') }), POR_DEFECTO);
  assert.deepEqual(og(ev(PORTADA, TITULO, 'constructor'), { eventos: {} }), POR_DEFECTO);
});

test('idioma: un locale mal escrito no sale, se queda es_ES', () => {
  for (const locale of ['es', 'es-ES', 'ES_es', 'es_ES"><script>', null]) {
    assert.equal(og(ev(), mapa({ locale })).locale, 'es_ES', String(locale));
  }
});

test('título: espacios recogidos; sin título, «Portada del evento»', () => {
  assert.deepEqual(og(ev(PORTADA, `  Dúo   &\nAmigos `), new Error('x')), { alt: 'Portada del evento: Dúo & Amigos', locale: 'es_ES' });
  for (const t of [null, undefined, '', '   ', 7]) assert.equal(og({ ...ev(), title: t }, new Error('x')).alt, 'Portada del evento', String(t));
});

test('sin portada: la imagen OG genérica lleva el alt de la portada del sitio, sin leer el fichero', () => {
  assert.equal(ALT_PORTADA, 'Utopia Tickets: tus entradas de concierto. Conciertos, giras y fiestas.');
  assert.deepEqual(og(ev(null), mapa()), { alt: ALT_PORTADA, locale: 'es_ES' });
  assert.deepEqual(og({ id: 9, title: 'x', images: [{ type: 'EVENT_COVER', path: 'p', url: '' }] }, mapa()), { alt: ALT_PORTADA, locale: 'es_ES' });
  assert.deepEqual(og({ id: 9 }, mapa()), { alt: ALT_PORTADA, locale: 'es_ES' });
});

test('metaetiquetas: og:image:alt y twitter:image:alt con el mismo texto y solo con imagen; og:locale siempre', () => {
  const a = nuevos.map(([, x]) => x).join('\n');
  assert.equal(nuevos.length, 5, 'cinco cambios nuevos');
  assert.match(a, /image && _utopiaOg\.alt && \/\* @__PURE__ \*\/ jsx\("meta", \{\n\s+property: "og:image:alt",\n\s+content: _utopiaOg\.alt\n/);
  assert.match(a, /image && _utopiaOg\.alt && \/\* @__PURE__ \*\/ jsx\("meta", \{\n\s+name: "twitter:image:alt",\n\s+content: _utopiaOg\.alt\n/);
  assert.match(a, /jsx\("meta", \{\n\s+property: "og:locale",\n\s+content: _utopiaOg\.locale\n/);
  assert.equal(a.split('const _utopiaOg = _utopiaCartelOg(event);').length - 1, 1);
  for (const [, x, n] of nuevos) assert.equal(n, 1);
  assert.doesNotMatch(a, /[^\x00-\x7f]/, 'solo ASCII en el JS insertado');
});

test('carteles/alt.json: cada evento con portada, texto de 10 a 420 caracteres, idioma y revisión', () => {
  const f = existsSync(join(B, 'carteles/alt.json')) ? join(B, 'carteles/alt.json') : join(B, 'carteles/alt.example.json');
  assert.ok(existsSync(f), 'existe carteles/alt.json (en la copia pública, carteles/alt.example.json)');
  const m = JSON.parse(readFileSync(f, 'utf8'));
  const ids = Object.keys(m.eventos);
  assert.ok(ids.length >= 1);
  for (const id of ids) {
    const e = m.eventos[id];
    assert.match(id, /^\d+$/, `${id}: id numérico`);
    assert.match(e.imagen, /^event_cover\/[^/]+\.(jpe?g|png|webp)$/i, `${id}: imagen = path de la portada`);
    const alt = e.alt.replace(/\s+/g, ' ').trim();
    assert.ok(alt.length >= 10 && alt.length <= 420, `${id}: alt de ${alt.length} caracteres`);
    assert.match(e.locale, /^[a-z]{2}_[A-Z]{2}$/, `${id}: locale`);
    assert.equal(typeof e.revisado, 'string', `${id}: revisado`);
  }
});

test('encaja en el SSR de la imagen (SSR_ORIG) y el resultado es JS válido', { skip: !process.env.SSR_ORIG && 'sin SSR_ORIG' }, () => {
  let s = readFileSync(process.env.SSR_ORIG, 'utf8');
  assert.equal(createHash('sha256').update(s).digest('hex'), fich.sha256, 'la prístina es la del manifiesto');
  for (const [de, a, n] of fich.cambios) {
    assert.equal(s.split(de).length - 1, n, `aparece ${n} vez: ${de.slice(0, 60)}`);
    s = s.split(de).join(a);
  }
  for (const t of ['"og:image:alt"', '"twitter:image:alt"', '"og:locale"']) assert.equal(s.split(t).length - 1, 1, t);
  assert.ok(s.indexOf('"og:image:alt"') > s.indexOf('"og:image"') && s.indexOf('"twitter:image:alt"') > s.indexOf('"twitter:image"'));
  // Sintaxis por stdin, sin dejar copias del SSR en disco (AR-2 de la autoreview).
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: s });
});
