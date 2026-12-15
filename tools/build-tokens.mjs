// Builds tokens.css from the W3C-format token files in tokens/ (v5.4).
//   node tools/build-tokens.mjs           writes tokens.css
//   node tools/build-tokens.mjs --check   fails if tokens.css is out of date or a contrast check fails
// Colors defined in OKLCH are converted to sRGB hex here, so every browser and the accessibility checks read
// plain colors. Aliases ("{color.text.default}") become var(--…) references, so the high-contrast overrides
// flow through to everything that uses them.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => JSON.parse(readFileSync(join(root, 'tokens', f), 'utf8'));
const light = load('asc.tokens.json');
const dark = load('asc.dark.tokens.json');
const hc = load('asc.high-contrast.tokens.json');

// ---- color math
function oklchToHex([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
  const enc = (x) => { x = Math.min(1, Math.max(0, x)); return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; };
  return '#' + lin.map((x) => Math.round(enc(x) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---- names: the token path becomes the CSS variable name
function cssName(path) {
  const p = path.split('.');
  if (p[0] === 'primitive' && p[1] === 'color') return '--c-' + p[2];
  if (p[0] === 'primitive' && p[1] === 'font') return '--font-' + p.slice(2).join('-');
  if (p[0] === 'primitive' && p[1] === 'space') return '--space-' + p[2];
  if (p[0] === 'color') return '--' + p.slice(1).join('-');
  if (p[0] === 'motion') return '--motion-' + p.slice(2).join('-');
  if (p[0] === 'control') return '--ctl-' + p.slice(2).join('-');
  return '--' + p.join('-');
}
function flatten(obj, prefix = '', out = {}) {
  Object.entries(obj).forEach(([k, v]) => {
    if (k.startsWith('$')) return;
    const path = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && '$value' in v) out[path] = v; else if (v && typeof v === 'object') flatten(v, path, out);
  });
  return out;
}
const dimText = (v) => v.value + v.unit;
function cssValue(t, all) {
  const v = t.$value;
  if (typeof v === 'string' && v.startsWith('{')) return 'var(' + cssName(v.slice(1, -1)) + ')';
  switch (t.$type) {
    case 'color': return v.colorSpace === 'oklch' ? oklchToHex(v.components) : v.hex;
    case 'dimension': case 'duration': return dimText(v);
    case 'fontFamily': return v.map((f) => (/\s/.test(f) ? "'" + f + "'" : f)).join(', ');
    case 'fontWeight': return String(v);
    case 'shadow': { const c = v.color; const a = parseInt(c.slice(7, 9), 16) / 255; const rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(', ');
      return [v.offsetX, v.offsetY, v.blur, v.spread].map(dimText).join(' ') + ' rgba(' + rgb + ', ' + a.toFixed(2) + ')'; }
    default: return String(v);
  }
}
// Resolves a color token to hex, following aliases, for the contrast checks.
function hexOf(path, ...layers) {
  for (const layer of layers) {
    const t = layer[path];
    if (!t) continue;
    if (typeof t.$value === 'string') return hexOf(t.$value.slice(1, -1), ...layers);
    return cssValue(t);
  }
  throw new Error('No token ' + path);
}

const L = flatten(light), H = flatten(hc), D = flatten(dark);
const block = (tokens) => Object.entries(tokens).map(([p, t]) => '  ' + cssName(p) + ': ' + cssValue(t) + ';').join('\n');

// The app's older names, pointed at the semantic tokens, so existing styles pick up the system (and high contrast).
const LEGACY = {
  '--white': 'var(--surface-default)', '--smoke': 'var(--surface-sunken)', '--ash': 'var(--surface-track)',
  '--black': 'var(--text-default)', '--slate': 'var(--text-secondary)', '--stone': 'var(--text-muted)',
  '--blue': 'var(--action-default)', '--dark-blue': 'var(--action-strong)', '--light-blue': 'var(--action-icon)',
  '--green': 'var(--c-green)', '--yellow': 'var(--c-yellow)', '--red': 'var(--c-red)', '--sky': 'var(--c-sky)',
  '--red-text': '#B4382C', /* errors and destructive actions: a clear red, 5.9:1 on white */ '--green-text': 'var(--status-success-fg)',
  '--hairline': 'var(--c-hairline)', '--outline': 'var(--border-control)', '--disabled': 'var(--c-disabled)',
  '--line': 'var(--border-subtle)', '--line-strong': 'var(--border-default)',
  '--font': 'var(--font-family-sans)',
  '--radius-sm': 'var(--radius-small)', '--radius': 'var(--radius-control)', '--radius-lg': 'var(--radius-card)', '--radius-xl': 'var(--radius-card)',
  '--shadow-pop': 'var(--shadow-pop)', '--ease': 'var(--motion-short) ease',
  '--ctl': 'var(--ctl-default)', '--ctl-sm': 'var(--ctl-small)'
};

const css = `/* Generated by tools/build-tokens.mjs from tokens/*.tokens.json. Don't edit by hand: change the token files and
   run \`node tools/build-tokens.mjs\`. Dark mode is defined in tokens/asc.dark.tokens.json but not used by the app yet. */
:root {
${block(L)}
${Object.entries(LEGACY).map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n')}
  color-scheme: light;
}
@media (pointer: coarse) {
  :root { --ctl: var(--ctl-touch); --ctl-sm: var(--ctl-touch-small); }
}
/* High contrast, when the device asks for it */
@media (prefers-contrast: more) {
  :root {
${block(H).replace(/^/gm, '  ')}
  }
}
`;

// ---- contrast checks: every status tone, in every mode, and the muted text the app uses for secondary lines
const problems = [];
const need = (what, a, b, min) => { const r = contrast(a, b); if (r < min) problems.push(what + ': ' + r.toFixed(2) + ' (needs ' + min + ')'); };
const white = hexOf('primitive.color.white', L);
['success', 'warn', 'danger', 'info', 'neutral'].forEach((t) => {
  const p = 'color.status.' + t + '.';
  need(t + ' text on its tint', hexOf(p + 'fg', L), hexOf(p + 'bg', L), 4.5);
  need(t + ' text on white', hexOf(p + 'fg', L), white, 4.5);
  need(t + ' text on its tint, high contrast', hexOf(p + 'fg', H, L), hexOf(p + 'bg', H, L), 7);
  need(t + ' text on its tint, dark', hexOf(p + 'fg', D, L), hexOf(p + 'bg', D, L), 4.5);
});
need('muted text on white', hexOf('color.text.muted', L), white, 4.5);
need('muted text on the page', hexOf('color.text.muted', L), hexOf('color.surface.sunken', L), 4.5);
need('a control\'s border on white', hexOf('color.border.control', L), white, 3);
need('a control\'s border on the page', hexOf('color.border.control', L), hexOf('color.surface.sunken', L), 3);
need('a selected segment\'s ring on the track', hexOf('color.border.selected', L), hexOf('color.surface.track', L), 3);
need('dark: text on surface', hexOf('color.text.default', D), hexOf('color.surface.default', D), 4.5);
need('dark: muted text on surface', hexOf('color.text.muted', D), hexOf('color.surface.default', D), 4.5);
if (problems.length) { console.error('Contrast problems:\n  ' + problems.join('\n  ')); process.exit(1); }

const out = join(root, 'tokens.css');
if (process.argv.includes('--check')) {
  let now = ''; try { now = readFileSync(out, 'utf8'); } catch (e) { /* missing */ }
  if (now !== css) { console.error('tokens.css is out of date. Run: node tools/build-tokens.mjs'); process.exit(1); }
  console.log('tokens.css is up to date; contrast checks pass.');
} else {
  writeFileSync(out, css);
  console.log('Wrote tokens.css (' + Object.keys(L).length + ' tokens); contrast checks pass.');
}
