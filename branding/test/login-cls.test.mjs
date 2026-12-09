// Acceso sin salto · El acceso y el alta (/auth/*) llegan pintados del SSR y el sello del panel tiene contraste AA.
// Lo que no puede volver atrás sin que nadie se entere:
// - entry.server.js (paso 8, overrides/js-textos.json) declara handle.styles en /auth y en sus 6 pantallas; sin eso el
//   HTML del SSR no trae el CSS de AuthShell y el formulario salta al cargarlo (CLS 0,50 en escritorio);
// - cada clave existe en el manifiesto de Vite de la imagen y da al menos un CSS (si no, no se enlaza nada);
// - el sello «Agotado» va en un naranja con ≥ 4,5:1 sobre su fondo (#FFF6F3).
// La prueba de verdad es Lighthouse sobre la página servida (CLS < 0,1 y color-contrast sin fallos).
// Ejecutar desde branding/: node --test test/login-cls.test.mjs (dentro del contenedor mira también /app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const B = process.env.BRANDING || join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = process.env.APP_ROOT || '/app';
const leer = (p) => readFileSync(join(B, p), 'utf-8');
const ENTRY = 'frontend/dist/server/entry.server.js';
const CLAVES = [
  'src/components/layouts/AuthLayout/index.tsx',
  'src/components/routes/auth/Login/index.tsx',
  'src/components/routes/auth/Register/index.tsx',
  'src/components/routes/auth/ForgotPassword/index.tsx',
  'src/components/routes/auth/ResetPassword/index.tsx',
  'src/components/routes/auth/AcceptInvitation/index.tsx',
  'src/components/routes/auth/RequiredTwoFactorSetup/index.tsx',
];

const cambiosEntry = () => {
  const man = JSON.parse(leer('overrides/js-textos.json'));
  const its = man.grupos.flatMap((g) => g.ficheros.map((it) => ({ ...it, cambios: it.cambios || g.cambios })))
    .filter((it) => it.ruta === ENTRY);
  assert.equal(its.length, 1, 'entry.server.js una sola vez en js-textos.json (si no, el segundo pisa al primero)');
  return its[0];
};

test('entry.server.js: handle.styles en /auth y sus 6 pantallas, una vez cada uno', () => {
  const it = cambiosEntry();
  const nuevos = it.cambios.filter(([, a]) => a.includes('Utopia (acceso sin salto)'));
  assert.equal(nuevos.length, 7);
  const claves = nuevos.map(([de, a, n]) => {
    assert.equal(n, 1);
    assert.ok(a.startsWith(de), 'el cambio añade detrás del texto original, no lo sustituye');
    return a.match(/styles: "([^"]+)"/)[1];
  });
  assert.deepEqual(claves, CLAVES);
});

test('en la imagen: cada texto aparece una vez y cada clave da CSS en el manifiesto de Vite', { skip: !existsSync(join(APP, ENTRY + '.utopia-orig')) && 'sin /app (fuera del contenedor)' }, () => {
  const it = cambiosEntry();
  let s = readFileSync(join(APP, ENTRY + '.utopia-orig'), 'utf-8');
  for (const [de, a, n] of it.cambios) { assert.equal(s.split(de).length - 1, n, de.slice(0, 60)); s = s.split(de).join(a); }
  const m = JSON.parse(readFileSync(join(APP, 'frontend/dist/client/.vite/manifest.json'), 'utf-8'));
  for (const k of CLAVES) {
    assert.ok(m[k], `falta ${k} en el manifiesto`);
    const css = new Set(); const vistos = new Set();
    const ir = (c) => { const x = m[c]; if (!x || x.isEntry || vistos.has(c)) return; vistos.add(c); (x.css || []).forEach((f) => css.add(f)); (x.imports || []).forEach(ir); };
    ir(k);
    assert.ok(css.size > 0, `${k} no da ningún CSS`);
  }
});

const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('sello del panel derecho: texto con --utopia-orange-ink y ≥ 4,5:1 sobre #FFF6F3', () => {
  const u = leer('public/utopia.css');
  const ink = u.match(/--utopia-orange-ink:\s*(#[0-9A-Fa-f]{6})/);
  assert.ok(ink, 'falta --utopia-orange-ink');
  assert.ok(contraste(ink[1], '#FFF6F3') >= 4.5, `contraste ${contraste(ink[1], '#FFF6F3').toFixed(2)}`);
  assert.match(u, /\[class\*="_rightPanel_"\] \[class\*="_stamp_"\] \{\n  color: var\(--utopia-orange-ink\) !important;/);
});
