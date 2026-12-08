// End-to-end test of the popup's extract button: the popup injects content.js
// into the (fake) mintsh.de tab via chrome.scripting and shows the result.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// buttonId: 'extract-btn' (exercise only) or 'extract-prompt-btn' (with prompt)
async function runPopupOn(fixture, buttonId = 'extract-btn') {
  // The "tab": a fixture page in its own window
  const page = new JSDOM(read(path.join('tests', 'fixtures', fixture)), { runScripts: 'outside-only' }).window;
  const injected = [];
  const copied = [];

  const popup = new JSDOM(read('popup.html'), { runScripts: 'dangerously' }).window;
  await new Promise(r => setTimeout(r, 0));
  Object.defineProperty(popup.navigator, 'clipboard', {
    value: { async writeText(t) { copied.push(t); } },
  });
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
  popup.document.getElementById(buttonId).click();
  await new Promise(r => setTimeout(r, 50));
  return { popup, injected, copied };
}

const PROMPT_START = '# Task: Solve a MINT.SH exercise';

test('"Aufgabe extrahieren" injects content.js and copies only the exercise', async () => {
  const { popup, injected, copied } = await runPopupOn('stack-hypothesentest.html', 'extract-btn');
  assert.deepStrictEqual(injected, ['content.js']);
  const out = popup.document.getElementById('output').value;
  assert.match(out, /## Exercise: Test 10\. Übung \(Hypothesentests\) Aufgabe 2/);
  assert.match(out, /Prüfwert: \| \[Box 13: ___\]/);
  assert.ok(!popup.document.getElementById('output-area').classList.contains('hidden'));
  assert.ok(popup.document.getElementById('no-exercise').classList.contains('hidden'));
  // clipboard: the exercise exactly as previewed, no AI instructions
  assert.deepStrictEqual(copied, [out]);
  assert.ok(!copied[0].includes(PROMPT_START));
  // both buttons are usable again and keep their labels
  for (const id of ['extract-btn', 'extract-prompt-btn']) {
    assert.strictEqual(popup.document.getElementById(id).disabled, false);
    assert.match(popup.document.getElementById(id).innerHTML, /<svg[\s\S]*Aufgabe extrahieren/);
  }
  // the "Kopieren" button copies the same text again
  popup.document.getElementById('copy-btn').click();
  await new Promise(r => setTimeout(r, 10));
  assert.deepStrictEqual(copied, [out, out]);
});

test('"Aufgabe extrahieren mit Prompt" copies the prompt with the exercise', async () => {
  const { popup, copied } = await runPopupOn('stack-hypothesentest.html', 'extract-prompt-btn');
  const out = popup.document.getElementById('output').value;
  assert.strictEqual(copied.length, 1);
  assert.ok(copied[0].startsWith(PROMPT_START));
  assert.ok(copied[0].includes(out), 'the prompt contains the previewed exercise');
  assert.ok(!copied[0].includes('[AUFGABE]') && !copied[0].includes('[SPRACHE]'));
  // the preview itself stays the exercise only
  assert.ok(!out.includes(PROMPT_START));
  assert.match(popup.document.getElementById('mode-hint').textContent, /Anweisungen für die KI automatisch vorangestellt/);
});

test('several questions on one page get "Frage N" headings', async () => {
  const { popup } = await runPopupOn('stack-mehrere-fragen.html');
  const out = popup.document.getElementById('output').value;
  assert.match(out, /### Frage 1[\s\S]*### Frage 2/);
});
