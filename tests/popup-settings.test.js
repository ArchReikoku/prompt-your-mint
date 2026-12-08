// Tests for template storage in popup.js: unedited (old) defaults must never be
// kept, custom templates are kept and flagged when a newer default exists.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const popupHtml = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
const popupJs = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');

// Fake chrome.storage.local backed by a plain object
function fakeStorage(initial) {
  const data = { ...initial };
  return {
    data,
    async get(keys) { const r = {}; keys.forEach(k => { if (k in data) r[k] = data[k]; }); return r; },
    set(obj) { Object.assign(data, obj); return Promise.resolve(); },
    remove(keys) { keys.forEach(k => delete data[k]); return Promise.resolve(); },
  };
}

// Load the popup with the given stored values; returns its window and storage
async function openPopup(stored) {
  const dom = new JSDOM(popupHtml, { runScripts: 'dangerously' });
  const w = dom.window;
  await new Promise(r => setTimeout(r, 0));          // let DOMContentLoaded pass first
  const storage = fakeStorage(stored);
  w.chrome = { storage: { local: storage } };
  const s = w.document.createElement('script');
  s.textContent = popupJs;
  w.document.body.appendChild(s);
  await w.eval('loadSettings()');
  w.eval('initSettingsPanel(() => {})');
  return { w, storage };
}

// The first default template (before this project changed it), from git history
const V1_START = '# Task: Universal formulas for a MINT.SH exercise';

test('an unedited old default is dropped and replaced by the current default', async () => {
  const oldDefault = require('child_process')
    .execSync('git show 3bab1be:popup.js', { cwd: ROOT, encoding: 'utf8' })
    .match(/const DEFAULT_TEMPLATE = (`[\s\S]*?\[AUFGABE\]`);/)[1];
  const { w, storage } = await openPopup({ pym_template: eval(oldDefault), pym_language: 'German' });
  assert.ok(eval(oldDefault).startsWith(V1_START));
  assert.strictEqual(w.eval('settings.template'), w.eval('DEFAULT_TEMPLATE'));
  assert.ok(!('pym_template' in storage.data));
  assert.ok(w.document.getElementById('tpl-outdated').classList.contains('hidden'));
});

test('an old default where only whitespace was touched also counts as unedited', async () => {
  const oldDefault = eval(require('child_process')
    .execSync('git show 55df7de:popup.js', { cwd: ROOT, encoding: 'utf8' })
    .match(/const DEFAULT_TEMPLATE = (`[\s\S]*?\[AUFGABE\]`);/)[1]);
  const touched = oldDefault.replace('## Rules', '\n\n## Rules  ').replace(/\n/g, '\r\n') + '\n  ';
  const { w, storage } = await openPopup({ pym_template: touched });
  assert.strictEqual(w.eval('settings.template'), w.eval('DEFAULT_TEMPLATE'));
  assert.ok(!('pym_template' in storage.data));
});

test('"Standardvorlage laden" replaces an own template, "Wiederherstellen" brings it back', async () => {
  const { w, storage } = await openPopup({ pym_template: 'Mein Prompt [AUFGABE]', pym_template_version: 2 });
  const $ = id => w.document.getElementById(id);
  assert.match($('tpl-status').textContent, /eigene Vorlage – es gibt eine neuere/);
  assert.ok($('restore-tpl-btn').classList.contains('hidden'));

  $('load-default-btn').click();
  assert.strictEqual($('tpl-input').value, w.eval('DEFAULT_TEMPLATE'));
  assert.ok(!('pym_template' in storage.data));
  assert.strictEqual(JSON.stringify(storage.data.pym_template_backup),
    JSON.stringify({ template: 'Mein Prompt [AUFGABE]', base: 2 }));
  assert.match($('tpl-status').textContent, /aktuelle Standardvorlage/);
  assert.ok($('load-default-btn').disabled);
  assert.ok($('tpl-outdated').classList.contains('hidden'));
  assert.ok(!$('restore-tpl-btn').classList.contains('hidden'));

  // the default can be edited right away and is then an own template
  $('tpl-input').value = w.eval('DEFAULT_TEMPLATE') + '\nImmer auf Deutsch.';
  $('tpl-input').dispatchEvent(new w.Event('input'));
  assert.match(storage.data.pym_template, /Immer auf Deutsch\.$/);
  assert.match($('tpl-status').textContent, /^Du nutzt eine eigene Vorlage\.$/);

  // restore: the old own template is back (still flagged as outdated), the edited one is the new backup
  $('restore-tpl-btn').click();
  assert.strictEqual($('tpl-input').value, 'Mein Prompt [AUFGABE]');
  assert.strictEqual(storage.data.pym_template, 'Mein Prompt [AUFGABE]');
  assert.strictEqual(storage.data.pym_template_version, 2);
  assert.ok(!$('tpl-outdated').classList.contains('hidden'));
  assert.match(storage.data.pym_template_backup.template, /Immer auf Deutsch\.$/);
});

test('a custom template from an older version is kept and flagged', async () => {
  const { w } = await openPopup({ pym_template: 'Mein Prompt [AUFGABE]' });
  assert.strictEqual(w.eval('settings.template'), 'Mein Prompt [AUFGABE]');
  assert.ok(!w.document.getElementById('tpl-outdated').classList.contains('hidden'));
  assert.ok(w.document.getElementById('settings-btn').classList.contains('has-notice'));
});

test('editing an outdated custom template keeps the notice; reset clears it', async () => {
  const { w, storage } = await openPopup({ pym_template: 'Mein Prompt [AUFGABE]', pym_template_version: 1 });
  const tpl = w.document.getElementById('tpl-input');
  tpl.value = 'Mein Prompt v2 [AUFGABE]';
  tpl.dispatchEvent(new w.Event('input'));
  assert.strictEqual(storage.data.pym_template, 'Mein Prompt v2 [AUFGABE]');
  assert.strictEqual(storage.data.pym_template_version, 1);
  assert.ok(!w.document.getElementById('tpl-outdated').classList.contains('hidden'));

  w.document.getElementById('reset-tpl-btn').click();
  assert.ok(!('pym_template' in storage.data));
  assert.ok(w.document.getElementById('tpl-outdated').classList.contains('hidden'));
});

test('a custom template for the current version is not flagged', async () => {
  const { w } = await openPopup({ pym_template: 'Mein Prompt [AUFGABE]', pym_template_version: w_version() });
  assert.ok(w.document.getElementById('tpl-outdated').classList.contains('hidden'));
});

test('changing only the language does not store the template', async () => {
  const { w, storage } = await openPopup({});
  const lang = w.document.getElementById('lang-select');
  lang.value = 'English';
  lang.dispatchEvent(new w.Event('input'));
  assert.strictEqual(storage.data.pym_language, 'English');
  assert.ok(!('pym_template' in storage.data));
});

test('the current default is not listed as a legacy default', async () => {
  const { w } = await openPopup({});
  assert.ok(!w.eval('LEGACY_DEFAULT_HASHES.includes(templateHash(DEFAULT_TEMPLATE))'),
    'DEFAULT_TEMPLATE changed? Bump TEMPLATE_VERSION and add the OLD hash, not the new one');
});

// TEMPLATE_VERSION as written in popup.js
function w_version() {
  return Number(popupJs.match(/const TEMPLATE_VERSION = (\d+);/)[1]);
}
