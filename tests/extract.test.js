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

function runExtractor(html) {
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window;
  w.chrome = { runtime: { onMessage: { addListener(fn) { w.__listener = fn; } } } };
  w.eval(contentJs);
  let result;
  w.__listener({ action: 'extract' }, null, r => { result = r; });
  return result;
}

function format(result) {
  if (result.error) return `ERROR\n${result.error}\n`;
  let out = `meta: ${JSON.stringify(result.meta)}\n`;
  if (!result.data) return out + 'data: null\n';
  result.data.forEach((d, i) => {
    out += `\n===== ${i + 1} | Aufgabe =====\n${d.exercise}\n----- Gefragt -----\n${d.asked}\n`;
  });
  return out;
}

for (const file of fs.readdirSync(FIXTURES).filter(f => f.endsWith('.html'))) {
  test(file, () => {
    const actual = format(runExtractor(fs.readFileSync(path.join(FIXTURES, file), 'utf8')));
    const expPath = path.join(EXPECTED, file.replace(/\.html$/, '.txt'));
    if (process.env.UPDATE || !fs.existsSync(expPath)) {
      fs.mkdirSync(EXPECTED, { recursive: true });
      fs.writeFileSync(expPath, actual);
      return;
    }
    assert.strictEqual(actual, fs.readFileSync(expPath, 'utf8').replace(/\r\n/g, '\n'));
  });
}
