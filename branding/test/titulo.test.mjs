// Paso «título del evento sin organizador» de patch.mjs: la pestaña y el og:title de la página del evento quedan solo
// con el título del evento (seo_title o title), sin « | <organizador>». Se prueba sobre fragmentos del cliente
// (minificado, con otros nombres de variable) y del SSR, sin tocar el título del organizador ni otras concatenaciones.
// Ejecutar desde branding/: node --test test/titulo.test.mjs   (o PATCH=<ruta de patch.mjs> node --test <ruta>/titulo.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, utimesSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PATCH = process.env.PATCH || join(dirname(fileURLToPath(import.meta.url)), '..', 'patch.mjs');
const PASO = 'título del evento sin organizador';

// Fragmentos con la forma de Hi.Events v2.2.0 (cliente minificado y SSR) y otra minificación (otros nombres, ?.).
const CLIENTE = 'rn=({event:s})=>{var q,O;const o=s.settings,i=((o==null?void 0:o.seo_title)??s.title)+" | "+((O=s.organizer)==null?void 0:O.name),I=[b,L,(Y=s.organizer)==null?void 0:Y.name].filter(Boolean).join(" · ");return i};';
const CLIENTE_ESP = 'rn=({event:s})=>{var q,O;const o=s.settings,i=((o==null?void 0:o.seo_title)??s.title),I=[b,L,(Y=s.organizer)==null?void 0:Y.name].filter(Boolean).join(" · ");return i};';
const OTRA = 'x=((e==null?void 0:e.seo_title)??t.title)+\' | \'+(t.organizer?.name),y=a+" | "+b;';
const OTRA_ESP = 'x=((e==null?void 0:e.seo_title)??t.title),y=a+" | "+b;';
const ORGANIZADOR = 'Ox=({organizer:t})=>{const o=t.settings,i=(o==null?void 0:o.seo_title)||`${t.name} - Events`;return i};';
const SERVIDOR = '  const title2 = ((eventSettings == null ? void 0 : eventSettings.seo_title) ?? event.title) + " | " + ((_b = event.organizer) == null ? void 0 : _b.name);\n  const d = [(_i = event.organizer) == null ? void 0 : _i.name].join(" · ");\n';
const SERVIDOR_ESP = '  const title2 = ((eventSettings == null ? void 0 : eventSettings.seo_title) ?? event.title);\n  const d = [(_i = event.organizer) == null ? void 0 : _i.name].join(" · ");\n';

function raiz(ficheros) {
  const r = mkdtempSync(join(tmpdir(), 'utopia-titulo-'));
  for (const [rel, txt] of Object.entries(ficheros)) {
    const p = join(r, 'frontend/dist', rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, txt);
  }
  return r;
}
const correr = (r) => execFileSync(process.execPath, [PATCH, '--root', r, '--branding', r, '--nginx', join(r, 'no-existe.conf'), '--solo', PASO], { encoding: 'utf-8' });
const leer = (r, rel) => readFileSync(join(r, 'frontend/dist', rel), 'utf-8');

test('quita « | organizador» en cliente y SSR, deja el resto igual y es idempotente', () => {
  const r = raiz({ 'client/assets/index-A.js': CLIENTE, 'client/assets/index-B.js': ORGANIZADOR, 'client/assets/index-C.js': OTRA, 'server/assets/index-S.js': SERVIDOR });
  try {
    const out = correr(r);
    assert.match(out, /título del evento sin organizador OK 3 apariciones/);
    assert.match(out, /fin: 1 OK, 0 con aviso/);
    assert.equal(leer(r, 'client/assets/index-A.js'), CLIENTE_ESP);
    assert.equal(leer(r, 'client/assets/index-C.js'), OTRA_ESP);
    assert.equal(leer(r, 'server/assets/index-S.js'), SERVIDOR_ESP);
    assert.equal(leer(r, 'client/assets/index-B.js'), ORGANIZADOR, 'el título del organizador no se toca');
    assert.ok(!existsSync(join(r, 'frontend/dist/client/assets/index-B.js.utopia-orig')), 'sin copia de lo que no se toca');
    assert.equal(readFileSync(join(r, 'frontend/dist/client/assets/index-A.js.utopia-orig'), 'utf-8'), CLIENTE, 'copia prístina');
    // Segundo arranque («docker restart»): parte de la copia prístina y sale igual.
    const out2 = correr(r);
    assert.match(out2, /OK 3 apariciones/);
    assert.equal(leer(r, 'client/assets/index-A.js'), CLIENTE_ESP);
    assert.equal(leer(r, 'server/assets/index-S.js'), SERVIDOR_ESP);
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('si un paso anterior ya reescribió el fichero en este arranque, parte de ese contenido (no pisa los textos fijos)', () => {
  const r = raiz({ 'client/assets/index-A.js': CLIENTE, 'server/assets/index-S.js': SERVIDOR });
  try {
    writeFileSync(join(r, 'frontend/dist/client/assets/index-A.js.utopia-orig'), CLIENTE);
    const conTextos = CLIENTE.replace('return i', 'return i/*textos fijos*/');
    writeFileSync(join(r, 'frontend/dist/client/assets/index-A.js'), conTextos);
    const futuro = new Date(Date.now() + 60_000);   // escrito «después» de arrancar el proceso
    utimesSync(join(r, 'frontend/dist/client/assets/index-A.js'), futuro, futuro);
    correr(r);
    assert.equal(leer(r, 'client/assets/index-A.js'), CLIENTE_ESP.replace('return i', 'return i/*textos fijos*/'));
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('si la imagen ya no lo trae: aviso, sigue y no escribe nada', () => {
  const r = raiz({ 'client/assets/index-A.js': CLIENTE_ESP, 'server/assets/index-S.js': SERVIDOR_ESP });
  try {
    const out = correr(r);
    assert.match(out, /AVISO: título del evento sin organizador no encuentro/);
    assert.match(out, /fin: 0 OK, 1 con aviso/);
    assert.equal(leer(r, 'client/assets/index-A.js'), CLIENTE_ESP);
    assert.ok(!existsSync(join(r, 'frontend/dist/client/assets/index-A.js.utopia-orig')));
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('si solo está en un lado lo quita allí y avisa', () => {
  const r = raiz({ 'client/assets/index-A.js': CLIENTE, 'server/assets/index-S.js': SERVIDOR_ESP });
  try {
    const out = correr(r);
    assert.match(out, /AVISO: título del evento sin organizador solo en el cliente/);
    assert.equal(leer(r, 'client/assets/index-A.js'), CLIENTE_ESP);
  } finally { rmSync(r, { recursive: true, force: true }); }
});
