// End-to-end test of the popup's extract button: the popup injects content.js
// into the (fake) mintsh.de tab via chrome.scripting and shows the result.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function runPopupOn(fixture) {
  // The "tab": a fixture page in its own window
  const page = new JSDOM(read(path.join('tests', 'fixtures', fixture)), { runScripts: 'outside-only' }).window;
  const injected = [];

  const popup = new JSDOM(read('popup.html'), { runScripts: 'dangerously' }).window;
  await new Promise(r => setTimeout(r, 0));
  popup.chrome = {
    storage: { local: { async get() { return {}; }, async set() {}, async remove() {} } },
    tabs: { async query() { return [{ id: 7, url: 'https://mintsh.de/mod/quiz/attempt.php?attempt=1' }]; } },
    scripting: {
      async executeScript({ target, files, func }) {
        assert.strictEqual(target.tabId, 7);
        if (files) { files.forEach(f => { injected.push(f); page.eval(read(f)); }); return [{ result: undefined }]; }
        return [{ result: page.eval(`(${func.toString()})()`) }];
      },
    },
  };
  const s = popup.document.createElement('script');
  s.textContent = read('popup.js');
  popup.document.body.appendChild(s);
  popup.document.dispatchEvent(new popup.Event('DOMContentLoaded'));
  await new Promise(r => setTimeout(r, 10));

  // Nothing is injected before the click
  assert.deepStrictEqual(injected, []);
  popup.document.getElementById('extract-btn').click();
  await new Promise(r => setTimeout(r, 50));
  return { popup, injected };
}

test('extract button injects content.js and shows the numbered exercise', async () => {
  const { popup, injected } = await runPopupOn('stack-hypothesentest.html');
  assert.deepStrictEqual(injected, ['content.js']);
  const out = popup.document.getElementById('output').value;
  assert.match(out, /## Exercise: Test 10\. Übung \(Hypothesentests\) Aufgabe 2/);
  assert.match(out, /Prüfwert: \| \[Box 13: ___\]/);
  assert.ok(!popup.document.getElementById('output-area').classList.contains('hidden'));
  assert.ok(popup.document.getElementById('no-exercise').classList.contains('hidden'));
  // the button gets its original label back
  assert.match(popup.document.getElementById('extract-btn').innerHTML, /<svg[\s\S]*Aufgabe extrahieren/);
});

test('several questions on one page get "Frage N" headings', async () => {
  const { popup } = await runPopupOn('stack-mehrere-fragen.html');
  const out = popup.document.getElementById('output').value;
  assert.match(out, /### Frage 1[\s\S]*### Frage 2/);
});
