// cambio ef5bf7 · Una entrada devuelta deja de valer en la puerta.
// En el modal «Reembolsar pedido», la casilla «Cancelar también el pedido» sale marcada de serie (cliente y SSR) y el
// envío no pide cancelar un pedido ya cancelado. Lo aplica el paso «textos fijos del JS» de patch.mjs con el grupo de
// cambio ef5bf7 de overrides/js-textos.json. La guía del promotor lleva la línea en «Devoluciones».
// Ejecutar desde branding/: node --test test/reembolso-anula.test.mjs   (o PATCH=<ruta de patch.mjs> …)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = join(dirname(fileURLToPath(import.meta.url)), '..');
const PATCH = process.env.PATCH || join(B, 'patch.mjs');
const PASO = 'textos fijos del JS';
const sha = (t) => createHash('sha256').update(t).digest('hex');
const linguiId = (m) => createHash('sha256').update(m + '\u001F').digest('base64').slice(0, 6);

// Fragmentos con la forma exacta de Hi.Events v2.2.0 (RefundOrderModal, cliente minificado y SSR).
const CLIENTE = 'const{eventId:a}=$(),{data:i}=_e(a,n),d=Bt(),u=he(),c=pe({initialValues:{amount:0,notify_buyer:!1,cancel_order:!1}}),p=1;' +
  'if(!i)return null;const m=o=>d.mutate({eventId:a,orderId:n,refundData:{amount:o.amount,notify_buyer:o.notify_buyer,cancel_order:o.cancel_order}},{onSuccess:()=>{}});';
const SERVIDOR = '  const form2 = useForm({\n    initialValues: {\n      amount: 0,\n      notify_buyer: false,\n      cancel_order: false\n    }\n  });\n' +
  '  const handleSubmit = (values) => mutation.mutate({\n    eventId,\n    orderId,\n    refundData: {\n      amount: values.amount,\n      notify_buyer: values.notify_buyer,\n      cancel_order: values.cancel_order\n    }\n  }, {});\n';

function grupo() {
  const J = JSON.parse(readFileSync(join(B, 'overrides/js-textos.json'), 'utf-8'));
  const g = (J.grupos || []).find((x) => x.nombre.includes('cambio ef5bf7'));
  assert.ok(g, 'falta el grupo de cambio ef5bf7 en overrides/js-textos.json');
  return g;
}

// Raíz y branding de prueba: solo nuestro grupo, con la huella de los fragmentos en vez de la de la imagen.
function montar(cliente, servidor) {
  const r = mkdtempSync(join(tmpdir(), 'utopia-reembolso-'));
  const g = structuredClone(grupo());
  const textos = [cliente, servidor];
  g.ficheros.forEach((f, k) => {
    const p = join(r, f.ruta);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, textos[k]);
    f.sha256 = sha(textos[k]);
  });
  mkdirSync(join(r, 'overrides'), { recursive: true });
  writeFileSync(join(r, 'overrides/js-textos.json'), JSON.stringify({ grupos: [g] }));
  return { r, g };
}
const correr = (r) => execFileSync(process.execPath, [PATCH, '--root', r, '--branding', r, '--nginx', join(r, 'no-existe.conf'), '--solo', PASO], { encoding: 'utf-8' });

test('la casilla sale marcada y el envío no recancela un pedido cancelado, en cliente y SSR; idempotente', () => {
  const { r, g } = montar(CLIENTE, SERVIDOR);
  try {
    const out = correr(r);
    assert.match(out, /textos fijos del JS OK 2\/2 ficheros/);
    const cli = readFileSync(join(r, g.ficheros[0].ruta), 'utf-8');
    const srv = readFileSync(join(r, g.ficheros[1].ruta), 'utf-8');
    assert.ok(cli.includes('notify_buyer:!1,cancel_order:!0}'), 'cliente: la casilla no sale marcada');
    assert.ok(cli.includes('cancel_order:o.cancel_order&&i.status!=="CANCELLED"}'), 'cliente: falta la guarda del pedido cancelado');
    assert.ok(!cli.includes('cancel_order:!1'), 'cliente: queda el valor de serie desmarcado');
    assert.ok(srv.includes('      notify_buyer: false,\n      cancel_order: true\n'), 'SSR: la casilla no sale marcada');
    assert.ok(srv.includes('cancel_order: values.cancel_order && order.status !== "CANCELLED"'), 'SSR: falta la guarda');
    // notify_buyer no cambia: la casilla del correo sigue como la deja Hi.Events.
    assert.ok(cli.includes('notify_buyer:!1') && srv.includes('notify_buyer: false'));
    // Segundo arranque («docker restart»): parte de la prístina y sale igual.
    assert.match(correr(r), /textos fijos del JS OK 2\/2 ficheros/);
    assert.equal(readFileSync(join(r, g.ficheros[0].ruta), 'utf-8'), cli);
    assert.equal(readFileSync(join(r, g.ficheros[0].ruta + '.utopia-orig'), 'utf-8'), CLIENTE, 'copia prístina');
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('la guarda envía cancel_order solo si la casilla está marcada y el pedido no está cancelado', () => {
  const g = grupo();
  const [, nuevo] = g.ficheros[0].cambios[1];
  const expr = nuevo.replace(/^cancel_order:/, '').replace(/}$/, '');
  const f = new Function('o', 'i', `return ${expr};`);
  assert.equal(f({ cancel_order: true }, { status: 'COMPLETED' }), true);
  assert.equal(f({ cancel_order: false }, { status: 'COMPLETED' }), false, 'desmarcada se respeta');
  assert.equal(f({ cancel_order: true }, { status: 'CANCELLED' }), false, 'pedido ya cancelado: no se recancela');
});

test('si la imagen cambia (otro texto), avisa y deja el fichero de la imagen', () => {
  // Otra minificación: «cancel_order:!1,x:!0}» ya no casa con el texto esperado (0 veces en vez de 1).
  const otro = CLIENTE.replace('notify_buyer:!1,cancel_order:!1}', 'notify_buyer:!1,cancel_order:!1,x:!0}');
  const { r, g } = montar(otro, SERVIDOR);
  try {
    const out = correr(r);
    assert.match(out, /AVISO: textos fijos del JS/);
    assert.equal(readFileSync(join(r, g.ficheros[0].ruta), 'utf-8'), otro, 'no se toca el fichero que no casa');
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('textos en castellano de la casilla (catálogo) y línea de la guía del promotor', () => {
  const es = JSON.parse(readFileSync(join(B, 'i18n/frontend-es.json'), 'utf-8'));
  assert.equal(es['Also cancel this order'], 'Cancelar también el pedido');
  assert.match(es['Cancel all products and release them back to the pool'], /dejan de valer en la puerta/);
  // Ids lingui de Hi.Events v2.2.0 para esos msgid (si cambian, el paso del catálogo avisa de msgid que faltan).
  assert.equal(linguiId('Also cancel this order'), 'RtxQTF');
  assert.equal(linguiId('Cancel all products and release them back to the pool'), 'H4nE+E');
  for (const rel of ['paginas/contenido.py', 'public/promotores/guia.html']) {
    const t = readFileSync(join(B, rel), 'utf-8');
    const i = t.indexOf('pulsa <em>Reembolsar</em>');
    const j = t.indexOf('deja marcada <em>Cancelar también el pedido</em>');
    assert.ok(i > 0 && j > i, `${rel}: falta la línea de la casilla junto a «pulsa Reembolsar»`);
    assert.match(t, /Desmárcala solo si devuelves una parte y el resto de entradas debe seguir valiendo/);
    assert.match(t, /desde Stripe y no desde el panel, la entrada sigue valiendo: avisa a Utopia para anularla/);
  }
});

// Dentro del contenedor (tras el arranque): el chunk servido lleva el cambio. Con UTOPIA_EXIGIR_VIVO=1 (lo pone
// el script de aplicación al aplicar) es obligatorio: si el paso no se aplicó, falla en vez de saltarse. Sin esa variable,
// fuera del contenedor, se salta.
const EXIGIR = process.env.UTOPIA_EXIGIR_VIVO === '1';
const VIVO_CLI = '/app/frontend/dist/client/assets/index-DnBg0v3K.js';
const VIVO_SSR = '/app/frontend/dist/server/assets/index-5AZvR2TO.js';
test('en el contenedor, el modal servido sale con la casilla marcada', { skip: !EXIGIR && !existsSync(VIVO_CLI + '.utopia-orig') && 'fuera del contenedor o sin parchear (UTOPIA_EXIGIR_VIVO=1 lo exige)' }, () => {
  for (const f of [VIVO_CLI, VIVO_SSR]) assert.ok(existsSync(f + '.utopia-orig'), `${f}: sin copia prístina, el paso no se aplicó`);
  const g = grupo();
  const textos = [readFileSync(VIVO_CLI, 'utf-8'), readFileSync(VIVO_SSR, 'utf-8')];
  g.ficheros.forEach((f, k) => {
    for (const [de, a] of f.cambios) {
      assert.equal(textos[k].split(a).length - 1, 1, `${f.ruta}: falta ${a}`);
      assert.ok(!textos[k].includes(de) || a.includes(de), `${f.ruta}: queda ${de}`);
    }
  });
});
