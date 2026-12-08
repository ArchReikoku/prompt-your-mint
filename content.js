// Injected into the mintsh.de tab by the popup on click — reads the exercise from
// the page and returns it to the popup (see __pymExtract at the end)

// Walk the DOM and produce text that respects block-element line breaks
function domToText(node) {
  const BLOCK = new Set(['P', 'DIV', 'BR', 'LI', 'H1', 'H2', 'H3', 'H4']);
  let out = '';

  function walk(n) {
    if (n.nodeType === Node.TEXT_NODE) { out += n.textContent; return; }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const tag = n.tagName;
    if (tag === 'BR') { out += '\n'; return; }
    // Table rows → one line, non-empty cells joined with " | "
    if (tag === 'TR') {
      const cells = Array.from(n.children)
        .filter(c => c.tagName === 'TD' || c.tagName === 'TH')
        .map(c => domToText(c).replace(/\s+/g, ' ').trim())
        .filter(t => t.length > 0);
      if (cells.length) out += '\n' + cells.join(' | ') + '\n';
      return;
    }
    if (BLOCK.has(tag)) out += '\n';
    for (const child of n.childNodes) walk(child);
    if (BLOCK.has(tag)) out += '\n';
  }

  walk(node);
  return out;
}

// Parse a JSXGraph srcdoc attribute string → human-readable line description
function parseJSXGraphSrcdoc(encoded) {
  // Decode HTML entities embedded in the srcdoc attribute
  const src = encoded
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

  // Bounding box: boundingbox: [xmin, ymax, xmax, ymin]
  const bbM = src.match(/boundingbox:\s*\[([^\]]+)\]/);
  const bb  = bbM ? bbM[1].split(',').map(s => parseFloat(s.trim())) : null;

  // Points: var pN = b.create('point', [x, y], {name:'...', Color:'...'})
  const ptMatches = [...src.matchAll(/var\s+(p\w+)\s*=\s*b\.create\s*\(\s*'point'\s*,\s*\[([^\]]+)\]\s*,\s*\{([^}]*)\}/g)];
  const pts = {};
  for (const m of ptMatches) {
    const [x, y] = m[2].split(',').map(s => parseFloat(s.trim()));
    const nmM = m[3].match(/name:\s*['"]([^'"]*)['"]/);
    const clM = m[3].match(/Color:\s*['"]([^'"]+)['"]/);
    pts[m[1]] = { x, y, name: (nmM?.[1] ?? '').trim(), color: clM?.[1] ?? '' };
  }

  // Lines: b.create('line', [pA, pB], {strokeColor:'...'})
  const liMatches = [...src.matchAll(/b\.create\s*\(\s*'line'\s*,\s*\[(\w+)\s*,\s*(\w+)\]\s*,\s*\{([^}]*)\}/g)];
  const lines = liMatches.map(m => {
    const clM   = m[3].match(/strokeColor:\s*['"]([^'"]+)['"]/);
    const ptA   = pts[m[1]], ptB = pts[m[2]];
    // Use the point whose name is not blank or a space as the line label
    const label = ptB?.name && ptB.name !== ' ' ? ptB.name
                : ptA?.name && ptA.name !== ' ' ? ptA.name : '?';
    return { varA: m[1], varB: m[2], color: clM?.[1] ?? '', label };
  });

  // Input bindings: stack_jxg.bind_point(anspNRef, pN)
  const bindMatches = [...src.matchAll(/bind_point\s*\(\s*(\w+?)Ref\s*,\s*(\w+)\s*\)/g)];
  const bindings = {}; // point-var → input-name
  for (const m of bindMatches) bindings[m[2]] = m[1];

  // Polygon (feasible region preview drawn in the iframe)
  const polyM = src.match(/b\.create\s*\(\s*'polygon'\s*,\s*\[([^\]]+)\]/);
  const polyVars = polyM ? polyM[1].split(',').map(s => s.trim()) : [];

  // --- Build description ---
  const xRange = bb ? `${bb[0]} bis ${bb[2]}` : '?';
  const yRange = bb ? `${bb[3]} bis ${bb[1]}` : '?';

  let out = `[JSXGraph Interaktiv — x1: ${xRange}, x2: ${yRange}\n`;
  out += `Jede Linie wird durch 2 Punkte definiert (per Drag positionieren):\n`;

  for (const li of lines) {
    const a = pts[li.varA], b = pts[li.varB];
    if (!a || !b) continue;
    const inA = bindings[li.varA] ? ` → Eingabe ${bindings[li.varA]}` : '';
    const inB = bindings[li.varB] ? ` → Eingabe ${bindings[li.varB]}` : '';
    out += `  • ${li.label} (${li.color}): Punkt A [${a.x}, ${a.y}]${inA}  |  Punkt B [${b.x}, ${b.y}]${inB}\n`;
  }

  if (polyVars.length) {
    const coords = polyVars.filter(v => pts[v]).map(v => `[${pts[v].x}, ${pts[v].y}]`).join(', ');
    out += `  Lösungsbereich-Polygon (grün, nur zur Orientierung): ${coords}\n`;
  }

  out += `Tipp: Platziere Punkt A am Y-Achsenabschnitt (x1=0) und Punkt B an einem weiteren Punkt der berechneten Gerade.]`;
  return out;
}

// Unrendered MathJax delimiters \( … \) / \[ … \] → $ … $ / $$ … $$
function normalizeLatex(text) {
  return text
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m.replace(/\s+/g, ' ').trim()}$`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m.replace(/\s+/g, ' ').trim()}$$`);
}

// Text of the label that belongs to a radio/checkbox input (inside `root`)
function optionLabel(input, root) {
  let label = null;
  if (input.nextElementSibling?.tagName === 'LABEL') label = input.nextElementSibling;
  if (!label && input.id) {
    label = Array.from(root.querySelectorAll('label')).find(l => l.getAttribute('for') === input.id) || null;
  }
  const labelledBy = input.getAttribute('aria-labelledby');
  if (!label && labelledBy) {
    label = Array.from(root.querySelectorAll('[id]')).find(e => e.id === labelledBy) || null;
  }
  if (!label) label = input.closest('label') || input.parentElement;
  return label ? label.textContent.replace(/\s+/g, ' ').trim() : '';
}

// Number every answer box of one question in page order. Radio buttons with the
// same name, checkboxes of one group and all cells of a matrix share one number.
function numberBoxes(root) {
  const boxOf = new Map();
  let next = 0, single = 0;
  root.querySelectorAll('input, select, textarea').forEach(el => {
    if (el.tagName === 'INPUT' && /^(hidden|submit|button|image|reset)$/.test(el.type)) return;
    let key;
    const matrix = el.closest('table.matrixtable');
    if (matrix)                     key = 'm:' + (matrix.id || el.name.replace(/_sub_.*$/, ''));
    else if (el.type === 'radio')    key = 'r:' + el.name;
    else if (el.type === 'checkbox') key = 'c:' + el.name.replace(/_?\d+$/, '');
    else                             key = 's:' + (++single);
    if (!boxOf.has(key)) boxOf.set(key, ++next);
    el.dataset.pymBox = String(boxOf.get(key));
  });
}

// Steps shared by question text and feedback (in place, on a clone):
// math → raw LaTeX, then strip MathJax rendering, screen-reader text and buttons
function cleanMathAndNoise(clone) {
  const tex = s => s.replace(/\s+/g, ' ').trim();
  clone.querySelectorAll('.nolink').forEach(nl => {
    const script = nl.querySelector('script[type^="math/tex"]');
    nl.replaceWith(document.createTextNode(
      script ? `$${tex(script.textContent)}$` : nl.textContent
    ));
  });
  clone.querySelectorAll('script[type^="math/tex"]').forEach(s => {
    const d = /mode=display/.test(s.type) ? '$$' : '$';
    s.replaceWith(document.createTextNode(`${d}${tex(s.textContent)}${d}`));
  });
  clone.querySelectorAll([
    '.MathJax_Preview', '.MathJax', '.MathJax_Display', '.MJX_Assistive_MathML',
    '.stackinputfeedback', '.validationerror', '.accesshide', '.sr-only',
    '.im-controls', 'input[type="hidden"]', 'input[type="submit"]',
    'script', 'style', 'button'
  ].join(',')).forEach(el => el.remove());
}

// DOM → tidy text (line breaks kept, LaTeX normalized)
function tidyText(node) {
  return normalizeLatex(domToText(node))
    .replace(/[^\S\n]+/g, ' ')          // incl. &nbsp;
    .replace(/\n /g, '\n')
    .replace(/ \n/g, '\n')
    .replace(/\] ([,.;:])/g, ']$1')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

// Plain text of a feedback element (Musterlösung, Rückmeldung, …)
function feedbackText(el) {
  if (!el) return '';
  const clone = el.cloneNode(true);
  cleanMathAndNoise(clone);
  return tidyText(clone);
}

// ✓ / ◐ / ✗ from Moodle's correctness classes inside (or on) an element
function correctnessMark(el) {
  if (el.querySelector('.incorrect') || el.classList.contains('incorrect')) return '✗';
  if (el.querySelector('.partiallycorrect') || el.classList.contains('partiallycorrect')) return '◐';
  if (el.querySelector('.correct') || el.classList.contains('correct')) return '✓';
  return '';
}

// STACK feedback per answer ("potential response tree", .stackprtfeedback-prtXYZ)
// → Map(box number → "✓ Richtig. …"). PRT and input names usually share their
// suffix (prt1bed ↔ ans1bed, prtkl ↔ anskl); a looser match catches typos such
// as pr1tseite ↔ ans1seite. Unmatched feedback is returned separately.
function mapStackFeedback(clone) {
  const inputs = Array.from(clone.querySelectorAll('[data-pym-box]'))
    .map(el => ({ box: el.dataset.pymBox, suffix: ((el.name || '').match(/_ans(\w+?)(?:_sub_.*|_\d+)?$/) || [])[1] }))
    .filter(i => i.suffix);
  const split = s => ({ digits: s.replace(/\D/g, ''), letters: s.replace(/[^a-z]/gi, '') });

  const prts = Array.from(clone.querySelectorAll('.stackprtfeedback')).map(el => {
    const cls = Array.from(el.classList).find(c => c.startsWith('stackprtfeedback-')) || '';
    const suffix = cls.replace(/^stackprtfeedback-pr(t)?/, '');
    const text = `${correctnessMark(el)} ${feedbackText(el)}`.trim();
    return { el, suffix, text, box: null };
  });

  const taken = new Set();
  const assign = (match) => prts.forEach(p => {
    if (p.box) return;
    const hit = inputs.find(i => !taken.has(i.box) && match(p.suffix, i.suffix));
    if (hit) { p.box = hit.box; taken.add(hit.box); }
  });
  assign((p, i) => p === i);
  assign((p, i) => {
    const a = split(p), b = split(i);
    return a.digits === b.digits && b.letters.length > 2 && a.letters.endsWith(b.letters);
  });

  const byBox = new Map();
  prts.forEach(p => { if (p.box) byBox.set(p.box, p.text); });
  const unmatched = prts.filter(p => !p.box);
  return { byBox, prts, unmatched };
}

// Turn one question (.formulation, or a MathJax container on non-quiz pages)
// into { exercise, asked }. opts.feedback: attach the feedback Moodle shows
// after "Prüfen" to the boxes (otherwise it is removed).
function extractQuestion(root, opts = {}) {
  const clone = root.cloneNode(true);

  // 1.–2. Math → LaTeX, strip MathJax rendering / screen-reader text / buttons
  cleanMathAndNoise(clone);

  // 3. JSXGraph interactive iframes → structured description parsed from srcdoc JS
  clone.querySelectorAll('div[id^="stack-iframe-holder"]').forEach(holder => {
    const iframe = holder.querySelector('iframe[srcdoc]');
    if (!iframe) { holder.remove(); return; }
    const desc = parseJSXGraphSrcdoc(iframe.getAttribute('srcdoc'));
    holder.replaceWith(document.createTextNode('\n' + desc + '\n'));
  });

  // Remove "Diese Felder bitte ignorieren" blocks — these are ansp* inputs that are
  // coordinate pass-throughs bound to the JSXGraph iframe, not real answer boxes
  // (names are "ansp1", "ansp2", … with Moodle's "q123:4_" prefix; NOT e.g. "anspr")
  const isPointInput = el => /(^|_)ansp\d+$/.test(el.name || '');
  // Only the innermost matching element — its ancestors (up to the whole question)
  // also "contain" the text and must stay
  const ignoreBlocks = Array.from(clone.querySelectorAll('p, div, span')).filter(el =>
    /ignorier/i.test(el.textContent) && Array.from(el.querySelectorAll('input')).some(isPointInput));
  ignoreBlocks
    .filter(el => !ignoreBlocks.some(other => other !== el && el.contains(other)))
    .forEach(el => el.remove());
  clone.querySelectorAll('input').forEach(el => { if (isPointInput(el)) el.remove(); });

  // 4. Static STACK plot images → formula list extracted from alt text
  clone.querySelectorAll('img[src*="stackplot"], img[src*="plot.php"]').forEach(img => {
    const alt = img.alt || '';
    const fnMatch     = alt.match(/plot of \[([^\]]+)\]/);
    const legendMatch = alt.match(/legend,([^\]]+)\]/);
    const xMatch      = alt.match(/\[x[\w\d]+,([^,]+),([^\]]+)\]/);
    const yMatch      = alt.match(/\[y,([^,]+),([^\]]+)\]/);

    let desc = '[Graph';
    if (fnMatch) {
      const fns    = fnMatch[1].split(',').map(s => s.trim());
      const labels = legendMatch
        ? legendMatch[1].replace(/"/g, '').split(',').map(s => s.trim())
        : fns.map((_, i) => String(i + 1));
      desc += ` — Funktionen: ${fns.map((f, i) => `${labels[i] ?? i}: ${f}`).join(', ')}`;
    }
    if (xMatch) desc += ` | x-Achse: ${xMatch[1]}–${xMatch[2]}`;
    if (yMatch) desc += ` | y-Achse: ${yMatch[1]}–${yMatch[2]}`;
    desc += ']';
    img.replaceWith(document.createTextNode('\n' + desc + '\n'));
  });

  // 5. Give every remaining answer box its number ([Box N …])
  numberBoxes(clone);

  // 5b. Feedback after "Prüfen": attach to its box (feedback mode) or drop it.
  //     Moodle also marks options/fields with correct / incorrect classes.
  const fb = opts.feedback ? mapStackFeedback(clone) : { byBox: new Map(), prts: [], unmatched: [] };
  const fbNote = box => (fb.byBox.has(box) ? ` → ${fb.byBox.get(box)}` : '');
  if (opts.feedback) {
    fb.prts.forEach(p => {
      if (p.box) p.el.remove();
      else p.el.replaceWith(document.createTextNode(` [Rückmeldung: ${p.text}] `));
    });
  } else {
    clone.querySelectorAll('.stackprtfeedback, .specificfeedback').forEach(el => el.remove());
  }
  // Mark of a single option / field from Moodle's classes (feedback mode only)
  const optionMark = input => {
    if (!opts.feedback) return '';
    const holder = input.closest('.correct, .incorrect, .partiallycorrect');
    return holder ? correctnessMark(holder) : '';
  };

  // Answers the student already entered (the clone keeps values / selections)
  const filled = v => (v ?? '').replace(/\s+/g, ' ').trim();

  // 6. Matrix input tables → one box with a grid of placeholders / entered values
  clone.querySelectorAll('table.matrixtable').forEach(table => {
    const grid = Array.from(table.querySelectorAll('tr'))
      .map(tr => Array.from(tr.querySelectorAll('input')))
      .filter(row => row.length > 0);
    if (!grid.length) return;
    const box  = grid[0][0].dataset.pymBox;
    const cols = Math.max(...grid.map(r => r.length));
    const cells = grid.flat();
    const nFilled = cells.filter(i => filled(i.value)).length;
    const state = nFilled === 0 ? '' : nFilled === cells.length ? ', eingegeben' : ', teilweise eingegeben';
    const rows = grid.map((row, r) =>
      `Zeile ${r + 1}: ` + row.map(i => filled(i.value) || '___').join('  ')).join('\n');
    const target = table.closest('.matrixnobrackets') || table;
    target.replaceWith(document.createTextNode(
      `\n[Box ${box} – Matrix ${grid.length}×${cols}${state}${fbNote(box)}]\n${rows}\n`
    ));
  });

  // 7. Radio / checkbox groups. Inside a table cell they are part of a formula
  //    row (e.g. "H0: [μ|σ²] [≤|≥] [μ0] mit … = ___") → inline; otherwise a list
  //    in place of the options. Chosen options are marked.
  const groups = new Map();
  clone.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach(input => {
    const box = input.dataset.pymBox;
    if (!groups.has(box)) groups.set(box, []);
    groups.get(box).push(input);
  });
  groups.forEach((inputs, box) => {
    const options = inputs
      .map(i => ({ text: normalizeLatex(optionLabel(i, clone)), chosen: i.checked, mark: optionMark(i) }))
      .filter(o => o.text);
    const chosen = options.filter(o => o.chosen).map(o => o.text);
    const multi = inputs[0].type === 'checkbox';
    const holder = inputs[0].closest('.answer');
    const holderOk = holder && inputs.every(i => holder.contains(i));

    if (inputs[0].closest('td')) {
      const sel = chosen.length ? ` (gewählt: ${chosen.join(', ')})` : '';
      const text = ` [Box ${box} – Auswahl: ${options.map(o => o.text).join(' | ')}${sel}${fbNote(box)}] `;
      (holderOk ? holder : inputs[0].closest('td')).replaceWith(document.createTextNode(text));
      return;
    }
    const kind = multi ? 'Mehrfachauswahl, alle richtigen ankreuzen' : 'Einfachauswahl';
    const text = `\n[Box ${box} – ${kind}${fbNote(box)}]\n`
      + options.map(o => `- ${o.text}${o.chosen ? ' ← gewählt' : ''}${o.mark ? ' ' + o.mark : ''}`).join('\n') + '\n';
    if (holderOk) { holder.replaceWith(document.createTextNode(text)); return; }
    inputs.forEach((input, i) => {
      const wrapper = input.parentElement && input.parentElement !== clone ? input.parentElement : input;
      if (i === 0) wrapper.replaceWith(document.createTextNode(text));
      else wrapper.remove();
    });
  });

  // 8. Dropdowns → inline choice (+ the chosen option, if any)
  clone.querySelectorAll('select').forEach(sel => {
    const options = Array.from(sel.options).map(o => o.text.trim()).filter(t => t);
    const cur = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
    const chosen = cur && cur.value !== '' ? cur.text.trim() : '';
    const note = chosen ? ` (gewählt: ${chosen})` : '';
    const box = sel.dataset.pymBox;
    sel.replaceWith(document.createTextNode(` [Box ${box} – Auswahl: ${options.join(' | ')}${note}${fbNote(box)}] `));
  });

  // 9. Remaining text inputs / text areas → placeholder (+ the entered value)
  clone.querySelectorAll('input, textarea').forEach(input => {
    const box = input.dataset.pymBox;
    if (!box) { input.remove(); return; }
    const v = filled(input.value);
    const mark = optionMark(input);
    const note = v ? ` (eingegeben: ${v}${mark ? ' ' + mark : ''})` : '';
    input.replaceWith(document.createTextNode(` [Box ${box}: ___${note}${fbNote(box)}] `));
  });

  // 10. Walk DOM → text with proper line breaks
  const rawText = tidyText(clone);

  // 11. Split exercise body vs "what is asked" by structure: the exercise is the
  //     text before the first answer box. The prompt for that box ("Welche Art von
  //     Test …?") belongs to the questions — it is either on the box's own line or
  //     the text line directly above it.
  const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const first = lines.findIndex(l => /\[Box \d+/.test(l));
  let start = first < 0 ? lines.length : first;   // no boxes → all text is the exercise
  if (first > 0) {
    const textBeforeBox = lines[first].slice(0, lines[first].search(/\[Box \d+/)).trim();
    const prev = lines[first - 1];
    if (!textBeforeBox && !prev.startsWith('[') && !prev.startsWith('- ')) start = first - 1;
  }

  const exercise = lines.slice(0, start).join('\n').trim();
  const asked    = lines.slice(start).join('\n').trim();
  if (!exercise && !asked) return null;
  return { exercise, asked };
}

// What Moodle shows for a question after "Prüfen" (outside the question text):
// state, points, sample solution, right answer, overall feedback. null if none.
function extractOutcome(que) {
  if (!que) return null;
  const outcome = que.querySelector('.outcome');
  const text = sel => feedbackText(outcome?.querySelector(sel));
  const result = {
    state:    que.querySelector('.info .state')?.textContent.replace(/\s+/g, ' ').trim() || '',
    grade:    que.querySelector('.info .grade')?.textContent.replace(/\s+/g, ' ').trim() || '',
    specific: text('.specificfeedback'),
    parts:    text('.numpartscorrect'),
    right:    text('.rightanswer'),
    general:  text('.generalfeedback'),
  };
  const hasFeedback = outcome && (result.specific || result.parts || result.right || result.general);
  const checkedState = /richtig|falsch|correct|incorrect/i.test(result.state);
  return hasFeedback || checkedState || que.querySelector('.stackprtfeedback') ? result : null;
}

// opts.feedback: also return the feedback / sample solution shown after "Prüfen"
function extractExercise(opts = {}) {
  // Quiz pages: one entry per question (.que), read from its question text only.
  // This also skips sidebar blocks such as "Hinweise" and works for questions
  // without any formula (the MathJax filter does not wrap those).
  const formulations = Array.from(document.querySelectorAll('.que .formulation'));

  let roots = formulations;
  if (!roots.length) {
    // Other pages: fall back to the outermost MathJax filter containers
    roots = Array.from(document.querySelectorAll('.filter_mathjaxloader_equation'))
      .filter(el => !el.parentElement.closest('.filter_mathjaxloader_equation'));
  }

  const results = roots.map(root => {
    const q = extractQuestion(root, opts);
    if (!q) return null;
    const que = root.closest('.que');
    const qno = que?.querySelector('.qno')?.textContent.trim();
    if (qno) q.qno = qno;
    if (opts.feedback) q.feedback = extractOutcome(que);
    return q;
  }).filter(Boolean);

  return results.length ? results : null;
}

// Pull the page metadata used to auto-name the prompt
function extractMeta() {
  const courseEl = document.querySelector('h1.h2.mb-0');
  const qnos = Array.from(document.querySelectorAll('.que .qno'))
    .map(el => el.textContent.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const course = courseEl ? courseEl.textContent.replace(/\s+/g, ' ').trim() : '';
  return { course, qno: qnos.join(', ') };
}

// Entry point. The popup injects this file only when "Aufgabe extrahieren" is
// clicked (chrome.scripting.executeScript) and then calls __pymExtract(opts) in
// the same isolated world; nothing runs on the page otherwise.
// opts.feedback: include the feedback and sample solution after "Prüfen".
globalThis.__pymExtract = function (opts = {}) {
  try {
    return { data: extractExercise(opts), meta: extractMeta() };
  } catch (e) {
    return { data: null, meta: null, error: String(e && e.stack || e) };
  }
};
