// Snapshot tests for content.js: every tests/fixtures/*.html page is run through
// extractExercise()/extractMeta() and compared with tests/expected/<name>.txt.
//
//   npm test                 → compare
//   UPDATE=1 npm test        → (re)write the expected files after a deliberate change
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const FIXTURES = path.join(__dirname, 'fixtures');
const EXPECTED = path.join(__dirname, 'expected');
const contentJs = fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8');

function runExtractor(html, opts = {}) {
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window;
  // Same two steps as popup.js: inject the file, then call the entry point
  w.eval(contentJs);
  return w.eval(`globalThis.__pymExtract(${JSON.stringify(opts)})`);
}

function format(result) {
  if (result.error) return `ERROR\n${result.error}\n`;
  let out = `meta: ${JSON.stringify(result.meta)}\n`;
  if (!result.data) return out + 'data: null\n';
  result.data.forEach((d, i) => {
    out += `\n===== ${i + 1} | Aufgabe =====\n${d.exercise}\n----- Gefragt -----\n${d.asked}\n`;
    if ('feedback' in d) out += `----- Feedback -----\n${JSON.stringify(d.feedback, null, 1)}\n`;
  });
  return out;
}

// Every fixture in normal mode; pages saved after "Prüfen" (*-geprueft.html)
// also in feedback mode ("Lösung extrahieren")
const cases = [];
for (const file of fs.readdirSync(FIXTURES).filter(f => f.endsWith('.html'))) {
  cases.push({ file, opts: {}, expected: file.replace(/\.html$/, '.txt') });
  if (/-geprueft\.html$/.test(file)) {
    cases.push({ file, opts: { feedback: true }, expected: file.replace(/\.html$/, '.loesung.txt') });
  }
}

for (const { file, opts, expected } of cases) {
  test(expected, () => {
    const actual = format(runExtractor(fs.readFileSync(path.join(FIXTURES, file), 'utf8'), opts));
    const expPath = path.join(EXPECTED, expected);
    if (process.env.UPDATE || !fs.existsSync(expPath)) {
      fs.mkdirSync(EXPECTED, { recursive: true });
      fs.writeFileSync(expPath, actual);
      return;
    }
    assert.strictEqual(actual, fs.readFileSync(expPath, 'utf8').replace(/\r\n/g, '\n'));
  });
}
