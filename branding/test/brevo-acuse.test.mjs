// cambio 0c672c · Acuse de entrega de Brevo (paso 6: 3 overrides y un fichero nuevo).
// Lo que no puede romperse sin que nadie se entere:
// - el proveedor «brevo» existe en el enum y en el resolver (si falta en uno, la ruta da 404 o un error 500);
// - el secreto sale SOLO de BREVO_WEBHOOK_SECRET (nunca un valor escrito en la capa, que va al repo AGPL);
// - el receptor compara el secreto con hash_equals y sin secreto no se da por configurado (→ 404, ruta apagada);
// - los eventos del contrato (delivered, hard_bounce, soft_bounce, blocked) siguen mapeados;
// - el fichero nuevo lleva «Utopia (cambio », o patch.mjs no lo vuelve a escribir en el siguiente arranque.
// La prueba de verdad (POST simulados de Brevo con y sin secreto contra email_deliveries) se hace en el servidor de pruebas.
// Ejecutar desde branding/: node --test test/brevo-acuse.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const O = (f) => readFileSync(join(B, 'overrides', f), 'utf8');
const man = JSON.parse(readFileSync(join(B, 'overrides/manifest.json'), 'utf8'));
const porTarget = Object.fromEntries(man.map((it) => [it.target, it]));
const DIR = 'backend/app/Services/Infrastructure/Email/Delivery/';

test('manifest: las 4 piezas del acuse de Brevo, con su fichero en overrides/', () => {
  const esperadas = {
    'backend/app/DomainObjects/Enums/EmailDeliveryProvider.php': 'EmailDeliveryProvider.php',
    [DIR + 'EmailDeliveryWebhookReceiverResolver.php']: 'EmailDeliveryWebhookReceiverResolver.php',
    'backend/config/services.php': 'services.php',
    [DIR + 'BrevoEmailDeliveryWebhookReceiver.php']: 'nuevos/BrevoEmailDeliveryWebhookReceiver.php',
  };
  for (const [target, file] of Object.entries(esperadas)) {
    assert.ok(porTarget[target], `falta ${target} en el manifest`);
    assert.equal(porTarget[target].file, file);
    assert.ok(existsSync(join(B, 'overrides', file)), `falta overrides/${file}`);
  }
  assert.equal(porTarget[DIR + 'BrevoEmailDeliveryWebhookReceiver.php'].nuevo, true);
  for (const t of ['backend/app/DomainObjects/Enums/EmailDeliveryProvider.php', DIR + 'EmailDeliveryWebhookReceiverResolver.php', 'backend/config/services.php']) {
    assert.match(porTarget[t].originalSha256, /^[0-9a-f]{64}$/, `${t} sin sha256 del original`);
  }
});

test('enum y resolver: «brevo» en los dos', () => {
  assert.match(O('EmailDeliveryProvider.php'), /case BREVO = 'brevo';/);
  assert.match(O('EmailDeliveryProvider.php'), /case POSTMARK = 'postmark';/);
  const r = O('EmailDeliveryWebhookReceiverResolver.php');
  assert.match(r, /private readonly BrevoEmailDeliveryWebhookReceiver \$brevoReceiver,/);
  assert.match(r, /EmailDeliveryProvider::BREVO => \$this->brevoReceiver,/);
  assert.match(r, /EmailDeliveryProvider::POSTMARK => \$this->postmarkReceiver,/);
});

test('services.php: el secreto sale solo de BREVO_WEBHOOK_SECRET y Postmark/Stripe siguen igual', () => {
  const s = O('services.php');
  assert.match(s, /'brevo' => \[\s*'webhook_secret' => env\('BREVO_WEBHOOK_SECRET'\),\s*\],/);
  assert.match(s, /'webhook_secret' => env\('POSTMARK_WEBHOOK_SECRET'\)/);
  assert.match(s, /'webhook_secret' => env\('STRIPE_WEBHOOK_SECRET'\)/);
  assert.doesNotMatch(s, /env\('BREVO_WEBHOOK_SECRET',/, 'sin valor por defecto: vacío = ruta apagada');
});

test('receptor: secreto con hash_equals, fichero nuestro y eventos del contrato', () => {
  const p = O('nuevos/BrevoEmailDeliveryWebhookReceiver.php');
  assert.ok(p.includes('Utopia (cambio '), 'sin la marca, patch.mjs no lo reescribe al arrancar');
  assert.match(p, /class BrevoEmailDeliveryWebhookReceiver implements EmailDeliveryWebhookReceiverInterface/);
  assert.match(p, /return \$this->secret\(\) !== '';/);
  assert.equal((p.match(/hash_equals\(\$this->secret\(\), /g) || []).length, 2, 'Bearer y Basic con hash_equals');
  assert.match(p, /config->get\('services\.brevo\.webhook_secret'\)/);
  for (const [ev, tipo] of [['delivered', 'DELIVERED'], ['hard_bounce', 'BOUNCED'], ['soft_bounce', 'BOUNCED'], ['blocked', 'BOUNCED']]) {
    assert.match(p, new RegExp(`'${ev}' => \\[EmailDeliveryEventType::${tipo},`), `${ev} sin mapear`);
  }
  assert.match(p, /'hard_bounce' => \[EmailDeliveryEventType::BOUNCED, EmailBounceType::PERMANENT\]/);
  assert.match(p, /'soft_bounce' => \[EmailDeliveryEventType::BOUNCED, EmailBounceType::TRANSIENT\]/);
  assert.match(p, /\[utopia-brevo\] /, 'los rebotes tienen que verse en el log');
  assert.doesNotMatch(p, /xkey[s]ib-|xsmtp[s]ib-/, 'ninguna clave de Brevo en la capa');
});
