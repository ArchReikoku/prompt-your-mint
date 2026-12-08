// Tests for theme.js and the "Darstellung" switch in the settings
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Popup with theme.js + popup.js; osDark: what the operating system prefers
async function openPopup({ osDark = false, stored = null } = {}) {
  // (jsdom has no localStorage for chrome-extension:// URLs; Chrome does)
  const w = new JSDOM(read('popup.html'), {
    runScripts: 'dangerously', url: 'https://popup.test/popup.html',
  }).window;
  if (stored) w.localStorage.setItem('pym_theme', stored);
  const listeners = [];
  w.matchMedia = () => ({ matches: osDark, addEventListener: (_, fn) => listeners.push(fn) });
  w.chrome = {
    storage: { local: { async get() { return {}; }, async set() {}, async remove() {} } },
    tabs: { async query() { return [{ id: 1, url: 'https://example.org/' }]; } },
  };
  for (const f of ['theme.js', 'popup.js']) {
    const s = w.document.createElement('script');
    s.textContent = read(f);
    w.document.head.appendChild(s);
  }
  await w.eval('loadSettings()');
  w.eval('initSettingsPanel(() => {})');
  return { w, listeners };
}

const theme = w => w.document.documentElement.dataset.theme;
const checked = w => Array.from(w.document.querySelectorAll('[data-theme-pref]'))
  .filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.themePref);

test('default "System" follows the operating system', async () => {
  assert.strictEqual(theme((await openPopup({ osDark: false })).w), 'light');
  const { w } = await openPopup({ osDark: true });
  assert.strictEqual(theme(w), 'dark');
  assert.deepStrictEqual(checked(w), ['system']);
});

test('"Dunkel" / "Hell" override the system and are remembered', async () => {
  const { w } = await openPopup({ osDark: false });
  w.document.querySelector('[data-theme-pref="dark"]').click();
  assert.strictEqual(theme(w), 'dark');
  assert.deepStrictEqual(checked(w), ['dark']);
  assert.strictEqual(w.localStorage.getItem('pym_theme'), 'dark');

  const again = await openPopup({ osDark: true, stored: 'light' });
  assert.strictEqual(theme(again.w), 'light');
  assert.deepStrictEqual(checked(again.w), ['light']);
});

test('the dark theme defines every color the light theme defines', () => {
  const css = read('popup.css');
  const vars = block => new Set((block.match(/--[\w-]+(?=:)/g) || []));
  const light = vars(css.match(/:root \{([\s\S]*?)\}/)[1]);
  const dark  = vars(css.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\}/)[1]);
  const missing = [...light].filter(v => v !== '--radius' && !dark.has(v));
  assert.deepStrictEqual(missing, []);
  // no hard-coded colors outside the two theme blocks
  const rest = css.replace(/:root(\[data-theme="dark"\])? \{[\s\S]*?\}/g, '');
  assert.deepStrictEqual(rest.match(/#[0-9a-fA-F]{3,8}\b/g), null);
});
