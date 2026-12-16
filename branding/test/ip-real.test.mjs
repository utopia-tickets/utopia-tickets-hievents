// cambio d249d5 · IP real del comprador detrás del túnel (nginx/ip-real.conf y el paso 10 de patch.mjs).
// Lo que no puede romperse sin que nadie se entere:
// - solo se cree CF-Connecting-IP si la conexión viene de cloudflared (una sola IP, la fija del compose del servidor de producción);
//   un rango o real_ip_recursive dejaría a cualquiera elegir su IP y saltarse los topes por IP;
// - PHP sigue recibiendo la IP de la conexión en REMOTE_ADDR ($realip_remote_addr): si recibiera la del comprador,
//   Laravel dejaría de fiarse del túnel (APP_TRUSTED_PROXIES) y perdería el https y el prefijo /api.
// La prueba de verdad (log y Laravel, con y sin túnel) se hace en el servidor de pruebas con una red que simula el túnel (cambio d249d5).
// Ejecutar desde branding/: node --test test/ip-real.test.mjs   (o BRANDING=<dir> node --test <ruta>/ip-real.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (p) => readFileSync(join(B, p), 'utf8');
const directivas = (t) => t.split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);

test('ip-real.conf: solo la IP fija de cloudflared y CF-Connecting-IP, sin rangos ni recursión', () => {
  const d = directivas(leer(existsSync(join(B, 'nginx/ip-real.conf')) ? 'nginx/ip-real.conf' : 'nginx/ip-real.conf.example'));
  const ips = d.filter((l) => l.startsWith('set_real_ip_from'));
  assert.equal(ips.length, 1, 'una sola directiva set_real_ip_from');
  assert.match(ips[0], /^set_real_ip_from [^\s\/;]+;$/, 'una sola dirección, sin rango');
  assert.ok(d.includes('real_ip_header CF-Connecting-IP;'));
  assert.ok(!d.some((l) => /real_ip_recursive\s+on/.test(l)), 'sin real_ip_recursive on');
  assert.equal(d.length, 2, 'nada más que esas dos directivas');
});

test('patch.mjs: PHP recibe la IP de la conexión y X-Forwarded-For con la IP real, detrás de cada fastcgi_params', () => {
  const p = leer('patch.mjs');
  assert.match(p, /fastcgi_param REMOTE_ADDR \$realip_remote_addr;/);
  assert.match(p, /fastcgi_param HTTP_X_FORWARDED_FOR \$proxy_add_x_forwarded_for;/);
  assert.match(p, /include \/branding\/nginx\/ip-real\.conf;/);
  assert.match(p, /veces !== 3/, 'si la imagen cambia el número de «include fastcgi_params;», se deja sin ip-real.conf');
});
