// cambio 9e70c5 · performer en el JSON-LD del evento (paso 8, overrides/js-textos.json), en el SSR y en el cliente.
// Si el título lleva «·», performer = {"@type": "MusicGroup", name: <texto antes del primer «·», recortado>};
// si no lo lleva (o lo de antes queda vacío), no se añade. Va justo después de «name» y antes del cartel de
// Hi.Events (lineupStructuredData), así que si un evento tiene cartel con su sección activa, manda el de Hi.Events.
// Ejecutar desde branding/: node --test test/performer.test.mjs   (o BRANDING=<dir> node --test <ruta>)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const J = JSON.parse(readFileSync(join(B, 'overrides/js-textos.json'), 'utf-8'));
const todos = J.grupos.flatMap((g) => g.ficheros.map((f) => ({ ruta: f.ruta, cambios: f.cambios || g.cambios })));
const cambios = (ruta) => (todos.find((f) => f.ruta === ruta) || { cambios: [] }).cambios;
const SSR = 'frontend/dist/server/assets/index-BFzkTHa0.js';
const CLI = 'frontend/dist/client/assets/index-BjMQdjB0.js';

// El cambio que pone «name» del JSON-LD y, detrás, el fragmento con el performer.
function fragmento(ruta, ancla) {
  const c = cambios(ruta).filter(([, a]) => a.includes(ancla));
  assert.equal(c.length, 1, `${ruta}: un solo cambio con ${ancla}`);
  const [de, a, n] = c[0];
  assert.equal(n, 1);
  assert.ok(!de.includes('performer'), 'el original de la imagen no lleva performer');
  return a.slice(a.indexOf(ancla) + ancla.length);
}

const ssr = fragmento(SSR, 'name: event.title,\n');
const cli = fragmento(CLI, 'name:s.title,');
// Lo evalúa como el resto del objeto: { …fragmento }
const conSsr = (title) => new Function('event', `return {${ssr}}`)({ title });
const conCli = (title) => new Function('s', `return {${cli}}`)({ title });

const casos = [
  ['Dúo Ejemplo & Amigos · Gira 2027 · Ciudad', 'Dúo Ejemplo & Amigos'],
  ['Dúo & Amigos·Gira', 'Dúo & Amigos'],
  ['  Bolu2Death  · Sala X', 'Bolu2Death'],
  ['Concierto sin punto medio', null],
  [' · Solo detrás', null],
  ['', null],
  [null, null],
  [undefined, null],
];

for (const [nombre, eval_] of [['SSR', conSsr], ['cliente', conCli]]) {
  test(`${nombre}: performer desde el título`, () => {
    for (const [titulo, esperado] of casos) {
      const o = eval_(titulo);
      if (esperado === null) assert.deepEqual(o, {}, `${JSON.stringify(titulo)} no lleva performer`);
      else assert.deepEqual(o, { performer: { '@type': 'MusicGroup', name: esperado } }, JSON.stringify(titulo));
    }
  });
}

test('el performer va detrás de name y antes del cartel de Hi.Events, una sola vez por fichero', () => {
  for (const [ruta, cartel] of [[SSR, '...lineupStructuredData('], [CLI, '...cn(s,t,l,']]) {
    const a = cambios(ruta).map((c) => c[1]).join('\n');
    assert.equal(a.split('performer').length - 1, 1, `${ruta}: performer una vez`);
    assert.ok(!a.includes(cartel), `${ruta}: no se toca el cartel de Hi.Events`);
  }
  // Solo ASCII en el JS insertado: el «·» va como ·.
  assert.match(ssr, /\\u00b7/);
  assert.match(cli, /\\u00b7/);
  assert.doesNotMatch(ssr + cli, /[^\x00-\x7f]/);
});
