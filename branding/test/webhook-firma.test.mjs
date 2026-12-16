// cambio 76dd2f · Webhook de Stripe sin firma (bloque 6 de nginx/ubicaciones.conf).
// Lo que no puede romperse sin que nadie se entere:
// - un POST a /api/public/webhooks/stripe sin Stripe-Signature (o con la cabecera vacía) acaba en 400 en nginx: si
//   llega a Laravel, encola un job que falla siempre y vuelve el «Failed jobs present in queue» de cada minuto;
// - con firma, el webhook sigue llegando a Laravel (solo el método POST, esa ruta y la cabecera vacía dan 400):
//   si la condición se ensanchara, los pagos de Stripe dejarían de completar pedidos.
// La prueba de verdad (con y sin firma, failed_jobs y un pago de prueba por stripe-listen) se hace en el servidor de pruebas.
// Ejecutar desde branding/: node --test test/webhook-firma.test.mjs   (o BRANDING=<dir> node --test <ruta>/webhook-firma.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const directivas = (t) => t.split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
const d = directivas(readFileSync(join(B, 'nginx/ubicaciones.conf'), 'utf8'));
const conVar = d.filter((l) => l.includes('$utopia_webhook_sin_firma'));

test('ubicaciones.conf: POST a la ruta del webhook sin Stripe-Signature → 400', () => {
  assert.deepEqual(conVar, [
    'set $utopia_webhook_sin_firma "";',
    'if ($request_method = POST) { set $utopia_webhook_sin_firma "p"; }',
    'if ($uri ~ "^/api/public/webhooks/stripe/*$") { set $utopia_webhook_sin_firma "${utopia_webhook_sin_firma}u"; }',
    'if ($http_stripe_signature = "") { set $utopia_webhook_sin_firma "${utopia_webhook_sin_firma}f"; }',
    'if ($utopia_webhook_sin_firma = "puf") { return 400; }',
  ]);
});

test('ubicaciones.conf: el 400 exige las tres condiciones y va a nivel server, al final del fichero', () => {
  const i = d.indexOf(conVar[0]);
  // A nivel server: ninguna «location» abierta entre el principio del bloque y el final del fichero.
  assert.ok(!d.slice(i).some((l) => l.startsWith('location')), 'el bloque 6 va al final y fuera de cualquier location');
  const llaves = d.slice(0, i).join('\n');
  assert.equal((llaves.match(/{/g) || []).length, (llaves.match(/}/g) || []).length, 'antes del bloque, llaves cerradas');
  assert.equal(d.filter((l) => /return 400/.test(l)).length, 1, 'un solo return 400 en toda la capa nginx');
});
