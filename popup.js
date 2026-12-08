// Default prompt template. Tokens in [BRACKETS] are replaced at copy/save time:
//   [AUFGABE]  → the exercise body extracted from the page (buildExerciseBody)
//   [TITEL]    → the auto-generated title
//   [SPRACHE]  → the output language chosen in settings
const DEFAULT_TEMPLATE = `# Task: Solve a MINT.SH exercise — solutions first
## Rules (follow strictly)

### Order of the answer (exactly these three sections, in this order)
1. **## Lösungen** — at the very top, BEFORE any explanation. Every answer field in the exercise is marked as [Box N …] (input box, dropdown, single choice, multiple choice or matrix). List the final answer for EVERY box, one line per box, in this numbering, so the student can enter them directly:
   - Add the page's label if there is one, e.g. **Box 11 (linker Wert):** $-1.175$
   - Dropdown / single choice: the exact option text, e.g. **Box 1:** linksseitiger
   - Multiple choice (Mehrfachauswahl): ALL correct options.
   - Matrix: the full matrix in LaTeX.
   - If a question has several Fragen, prefix the box with the Frage, e.g. **Frage 2, Box 1:**
   - Give numeric results with the precision the exercise expects (default: 3 decimal places), with a decimal point (.) because the input boxes expect it.
   - No explanations in this section — only the answers.
   - Boxes marked "(eingegeben: …)", "(gewählt: …)" or "← gewählt" show what the student already entered. Check each one: if correct, add ✓; if wrong, add ✗ and the correct answer. Never reuse a wrong entered value for later boxes — always compute with the correct value.

2. **## Rechenweg** — the solution path step by step, in the same order as the Lösungen:
   - One short step per box (name it "Box N"): what is computed, the formula with the given numbers inserted, the result.
   - At most 1–2 short sentences of explanation per step (why this step / why this option).
   - For multiple-choice / dropdowns: one sentence why this option is correct.
   - If a step uses the result of an earlier box, say so briefly (e.g. "mit Prüfwert aus Box 13").

3. **## Benötigte Formeln** — at the end, a compact list of all general formulas needed for this exercise type, each with a one-line description of its variables. Formulas in general form (variables, not the numbers of this exercise).

### Eingabebefehle für Verteilungen (mintsh.de)
The input boxes accept the following commands instead of table values (exact spelling!). Whenever a box needs a value from the standard normal, T, chi-square or binomial distribution, give in **## Lösungen** the command to type in as code (e.g. \`QT(0.88, 24)\`) AND the approximate numeric value in LaTeX next to it. In **## Rechenweg** explain which command is used and why (which $p$, which degrees of freedom $m$).

1. Left-cumulative probabilities:
   - Standard normal: $P(Z \\le c)$ = \`Phi(c)\`
   - T distribution ($m$ = degrees of freedom): $P(T \\le c)$ = \`T(c, m)\`
   - Chi-square ($m$ = degrees of freedom): $P(\\chi^2 \\le c)$ = \`Ch(c, m)\`
   - Binomial ($n$ = sample size, $b = p_{B,0}$): $P(X \\le c)$ = \`B(c, n, b)\`
2. Critical values (quantiles) $k$ for a given left-cumulative probability $p$, i.e. $p = P(Z \\le k)$, $p = P(T \\le k)$, $p = P(\\chi^2 \\le k)$, $p = P(X \\le k)$:
   - Standard normal: $k$ = \`Q(p)\`
   - T distribution: $k$ = \`QT(p, m)\`
   - Chi-square: $k$ = \`QC(p, m)\`
   - Binomial: $k$ = \`QB(p, n, b)\` — for this integer $k$: $P(X \\le k) > p$ and $P(X \\le k-1) \\le p$

Remember: all commands work with LEFT-cumulative probabilities. For a right-sided critical value use $p = 1 - \\alpha$, for a left-sided one $p = \\alpha$, for two-sided $p = \\alpha/2$ and $p = 1 - \\alpha/2$.

### LaTeX
4. Write ALL numbers, variables and formulas in LaTeX: inline with $...$, longer or important formulas as display math with $$...$$. This includes single numbers in the text (e.g. $n = 25$, $\\alpha = 0{,}12$).
5. Use correct LaTeX notation: \\frac, \\sqrt, \\bar{x}, \\mu_0, \\sigma, \\le, \\ge, \\neq, \\cdot.

### Style
6. Be short and precise. No introduction, no repetition of the exercise, no closing remarks.
7. Output language: [SPRACHE].

[AUFGABE]`;

const DEFAULT_LANGUAGE = 'German';

// Bump whenever DEFAULT_TEMPLATE changes, and add the old default's
// templateHash() to LEGACY_DEFAULT_HASHES.
const TEMPLATE_VERSION = 5;
// Fingerprints of earlier default templates. A stored template that matches one of
// these was never edited by the user, so it is dropped and the current default is used.
const LEGACY_DEFAULT_HASHES = [
  'ea7f8d2d',   // v1: original "Universal formulas" template
  '08366ef4',   // v2: solutions first
  '6ba02a60',   // v3: + mintsh.de input commands
  'e0f64821',   // v4: answers per Box N
];

// FNV-1a fingerprint of a template. All whitespace is ignored, so an old default
// where only spaces or line breaks were touched still counts as unedited.
function templateHash(s) {
  s = s.replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// Live settings (loaded from chrome.storage.local, falling back to defaults).
// The template is only stored when the user customized it, so default updates
// reach everyone else automatically. templateBase: the default version a custom
// template was written for; below TEMPLATE_VERSION a notice is shown until reset.
// backup: the own template that "Standardvorlage laden" replaced ({ template, base }),
// so it can be restored.
const settings = {
  template: DEFAULT_TEMPLATE, language: DEFAULT_LANGUAGE, templateBase: TEMPLATE_VERSION, backup: null,
};
const isDefaultTemplate = () => templateHash(settings.template) === templateHash(DEFAULT_TEMPLATE);
const templateOutdated = () => !isDefaultTemplate() && settings.templateBase < TEMPLATE_VERSION;

// Builds the exercise body that the user sees in the preview box (no rules)
function buildExerciseBody(title, exercises) {
  const taskTitle = title.trim() || 'Aufgabe';
  let md = `## Exercise: ${taskTitle}\n`;

  exercises.forEach((ex, i) => {
    if (exercises.length > 1) md += `\n---\n### Frage ${ex.qno || i + 1}\n`;
    md += `\n### Exercise\n\n${ex.exercise.trim()}\n`;
    if (ex.asked.trim()) md += `\n### What is asked\n\n${ex.asked.trim()}\n`;
  });

  return md;
}

// Builds the full prompt that gets copied/saved by substituting the template tokens.
// Order matters: replace the scalar tokens first, then [AUFGABE] last so bracketed
// markers inside the extracted body (e.g. [Graph …], [Auswahloptionen]) are left intact.
function buildFullPrompt(title, exercises) {
  const taskTitle = title.trim() || 'Aufgabe';
  return settings.template
    .split('[SPRACHE]').join(settings.language)
    .split('[TITEL]').join(taskTitle)
    .split('[AUFGABE]').join(buildExerciseBody(title, exercises));
}

// Builds the solution text ("Lösung extrahieren"): the questions with your answers
// and Moodle's feedback per box, then rating and sample solution per question
function buildSolutionBody(title, exercises) {
  const taskTitle = title.trim() || 'Aufgabe';
  let md = `## Lösung: ${taskTitle}\n`;

  exercises.forEach((ex, i) => {
    const fb = ex.feedback || {};
    if (exercises.length > 1) md += `\n---\n### Frage ${ex.qno || i + 1}\n`;
    const rating = [fb.state, fb.grade].filter(Boolean).join(' · ');
    if (rating) md += `\n**Bewertung:** ${rating}\n`;
    if (ex.exercise.trim()) md += `\n### Aufgabe\n\n${ex.exercise.trim()}\n`;
    if (ex.asked.trim()) {
      md += `\n### Deine Antworten mit Rückmeldung\n\n${ex.asked.trim()}\n`;
      md += '\n(✓ richtig · ◐ teilweise richtig · ✗ falsch)\n';
    }
    if (fb.right)    md += `\n### Richtige Antwort\n\n${fb.right}\n`;
    if (fb.general)  md += `\n### Musterlösung\n\n${fb.general}\n`;
    const extra = [fb.specific, fb.parts].filter(Boolean).join('\n');
    if (extra)       md += `\n### Rückmeldung\n\n${extra}\n`;
  });

  return md;
}

// Inject content.js into the tab (only now, on click) and run the extraction.
// Injecting again on every click is fine: it only (re)defines functions.
// opts.feedback: also read the feedback / sample solution shown after "Prüfen".
async function extractFromTab(tabId, opts = {}) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (o) => globalThis.__pymExtract(o),
    args: [opts],
  });
  return injection?.result;
}

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// ── Settings persistence ──
async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(
      ['pym_template', 'pym_template_version', 'pym_template_backup', 'pym_language']);
    if (typeof stored.pym_language === 'string') settings.language = stored.pym_language;
    const b = stored.pym_template_backup;
    if (b && typeof b.template === 'string') settings.backup = { template: b.template, base: b.base || 0 };

    const tpl = stored.pym_template;
    if (typeof tpl === 'string') {
      const hash = templateHash(tpl);
      if (hash === templateHash(DEFAULT_TEMPLATE) || LEGACY_DEFAULT_HASHES.includes(hash)) {
        // An unedited (old) default → forget it, use the current default
        await chrome.storage.local.remove(['pym_template', 'pym_template_version']);
      } else {
        settings.template = tpl;
        settings.templateBase = stored.pym_template_version || 0;
      }
    }
  } catch (e) { /* storage unavailable — keep defaults */ }
}

function saveSettings() {
  try {
    chrome.storage.local.set({ pym_language: settings.language });
    if (settings.backup) chrome.storage.local.set({ pym_template_backup: settings.backup });
    else chrome.storage.local.remove(['pym_template_backup']);
    if (isDefaultTemplate()) {
      chrome.storage.local.remove(['pym_template', 'pym_template_version']);
    } else {
      chrome.storage.local.set({ pym_template: settings.template, pym_template_version: settings.templateBase });
    }
  } catch (e) { /* ignore */ }
}

// ── Bracket highlighting for the template editor ──
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Wrap every [ … ] token in <mark> so the brackets and their text stand out.
function highlightBrackets(text) {
  const safe = escapeHtml(text).replace(/\[[^\]\n]*\]/g, m => `<mark>${m}</mark>`);
  return safe + '\n';   // trailing newline keeps the backdrop in step with the textarea
}

// ── Settings panel wiring ──
// onChange() is invoked whenever language/template change, so an already-extracted
// preview rebuilds with the new settings.
function initSettingsPanel(onChange) {
  const gear     = document.getElementById('settings-btn');
  const back     = document.getElementById('settings-back');
  const mainView = document.getElementById('main-view');
  const setView  = document.getElementById('settings-view');
  const langSel  = document.getElementById('lang-select');
  const tplInput = document.getElementById('tpl-input');
  const tplHi    = document.getElementById('tpl-highlights');
  const resetBtn = document.getElementById('reset-tpl-btn');
  const savedMsg = document.getElementById('settings-saved');

  function renderHighlights() {
    tplHi.innerHTML = highlightBrackets(tplInput.value);
    syncScroll();
  }
  function syncScroll() {
    tplHi.parentElement.scrollTop  = tplInput.scrollTop;
    tplHi.parentElement.scrollLeft = tplInput.scrollLeft;
  }
  let savedTimer;
  function flashSaved() {
    savedMsg.classList.add('show');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => savedMsg.classList.remove('show'), 1100);
  }

  // Template status line, "new default" notice (+ dot on the gear) and the
  // "Standardvorlage laden" / "Wiederherstellen" buttons
  const notice     = document.getElementById('tpl-outdated');
  const statusEl   = document.getElementById('tpl-status');
  const loadDefBtn = document.getElementById('load-default-btn');
  const restoreBtn = document.getElementById('restore-tpl-btn');
  function updateNotice() {
    const outdated  = templateOutdated();
    const isDefault = isDefaultTemplate();
    notice.classList.toggle('hidden', !outdated);
    gear.classList.toggle('has-notice', outdated);
    statusEl.textContent = isDefault
      ? `Du nutzt die aktuelle Standardvorlage (Version ${TEMPLATE_VERSION}). Änderungen im Feld werden als eigene Vorlage gespeichert.`
      : outdated
        ? 'Du nutzt eine eigene Vorlage – es gibt eine neuere Standardvorlage.'
        : 'Du nutzt eine eigene Vorlage.';
    statusEl.classList.toggle('is-custom', !isDefault);
    loadDefBtn.disabled = isDefault;
    const canRestore = settings.backup && settings.backup.template !== settings.template;
    restoreBtn.classList.toggle('hidden', !canRestore);
  }

  // Put a template into the editor and save it
  function setTemplate(template, base) {
    settings.template = template;
    settings.templateBase = base;
    tplInput.value = template;
    renderHighlights();
    tplInput.scrollTop = 0;
    saveSettings(); flashSaved(); onChange(); updateNotice();
  }

  // Load the current default; an own template is kept as backup for "Wiederherstellen"
  loadDefBtn.addEventListener('click', () => {
    if (!isDefaultTemplate()) settings.backup = { template: settings.template, base: settings.templateBase };
    setTemplate(DEFAULT_TEMPLATE, TEMPLATE_VERSION);
  });
  restoreBtn.addEventListener('click', () => {
    if (!settings.backup) return;
    const { template, base } = settings.backup;
    settings.backup = isDefaultTemplate() ? null : { template: settings.template, base: settings.templateBase };
    setTemplate(template, base);
  });

  // Darstellung: System / Hell / Dunkel (theme.js applies it and keeps it in localStorage)
  const themeButtons = Array.from(document.querySelectorAll('[data-theme-pref]'));
  function showThemePref() {
    const pref = window.pymTheme ? window.pymTheme.get() : 'system';
    themeButtons.forEach(b => b.setAttribute('aria-checked', String(b.dataset.themePref === pref)));
  }
  themeButtons.forEach(b => b.addEventListener('click', () => {
    if (window.pymTheme) window.pymTheme.set(b.dataset.themePref);
    showThemePref();
  }));
  showThemePref();

  // Reflect current settings into the controls
  langSel.value  = settings.language;
  tplInput.value = settings.template;
  renderHighlights();
  updateNotice();

  gear.addEventListener('click', () => {
    mainView.classList.add('hidden');
    setView.classList.remove('hidden');
    renderHighlights();   // backdrop metrics are correct once visible
  });
  back.addEventListener('click', () => {
    setView.classList.add('hidden');
    mainView.classList.remove('hidden');
  });

  langSel.addEventListener('input', () => {
    settings.language = langSel.value;
    saveSettings(); flashSaved(); onChange();
  });

  tplInput.addEventListener('input', () => {
    settings.template = tplInput.value;
    renderHighlights();
    saveSettings(); flashSaved(); onChange(); updateNotice();
  });
  tplInput.addEventListener('scroll', syncScroll);

  // Everything back to default (template + language); an own template is backed up too
  resetBtn.addEventListener('click', () => {
    if (!isDefaultTemplate()) settings.backup = { template: settings.template, base: settings.templateBase };
    settings.language = DEFAULT_LANGUAGE;
    langSel.value  = DEFAULT_LANGUAGE;
    setTemplate(DEFAULT_TEMPLATE, TEMPLATE_VERSION);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  // mode: which button was clicked last — copy / .md use it
  //   'aufgabe' → the exercise alone
  //   'prompt'  → prompt template + exercise (preview shows only the exercise)
  //   'loesung' → answers with feedback + sample solution
  const MODES = {
    aufgabe: { feedback: false, file: '',
      hint: 'Nur die Aufgabe, ohne Anweisungen für die KI – so wird sie auch kopiert und gespeichert.' },
    prompt:  { feedback: false, file: '_prompt',
      hint: 'Die Vorschau zeigt nur die Aufgabe. Beim Kopieren und Speichern werden die Anweisungen für die KI automatisch vorangestellt.' },
    loesung: { feedback: true,  file: '_loesung',
      hint: 'Deine Antworten mit der Rückmeldung von mintsh.de und die Musterlösung – so wird es auch kopiert und gespeichert.' },
  };
  let mode      = 'prompt';
  let preview   = '';    // text in the preview box
  let copyText  = '';    // text that is copied / saved
  let lastData  = null;
  let lastTitle = '';

  function rebuild() {
    if (!lastData) return;
    if (mode === 'loesung') {
      preview = copyText = buildSolutionBody(lastTitle, lastData);
    } else {
      preview  = buildExerciseBody(lastTitle, lastData);
      copyText = mode === 'prompt' ? buildFullPrompt(lastTitle, lastData) : preview;
    }
    document.getElementById('output').value = preview;
    document.getElementById('mode-hint').textContent = MODES[mode].hint;
  }

  // Settings are available on every page, not just mintsh.de
  await loadSettings();
  initSettingsPanel(rebuild);

  const tab = await getCurrentTab();
  const isMint = tab.url && tab.url.includes('mintsh.de');

  if (!isMint) {
    document.getElementById('not-on-mint').classList.remove('hidden');
    return;
  }

  document.getElementById('on-mint').classList.remove('hidden');

  function autoTitle(meta) {
    if (!meta) return 'Aufgabe';
    const parts = ['Test'];
    if (meta.course) parts.push(meta.course);
    if (meta.qno)    parts.push('Aufgabe', meta.qno);
    return parts.join(' ');
  }

  const extractButtons = [
    { btn: document.getElementById('extract-btn'),          mode: 'aufgabe' },
    { btn: document.getElementById('extract-prompt-btn'),   mode: 'prompt'  },
    { btn: document.getElementById('extract-solution-btn'), mode: 'loesung' },
  ];
  extractButtons.forEach(b => b.btn.addEventListener('click', () => extract(b.btn, b.mode)));

  // Read the exercise from the tab and copy it in the button's mode
  async function extract(btn, newMode) {
    const btnLabel = btn.innerHTML;
    btn.textContent = 'Extrahiere…';
    extractButtons.forEach(b => { b.btn.disabled = true; });

    try {
      const response = await extractFromTab(tab.id, { feedback: MODES[newMode].feedback });
      const data = response?.data;
      const meta = response?.meta;
      if (response?.error) console.error('PromptYourMint extract error:', response.error);

      if (!data || data.length === 0) {
        showNoExercise(response?.error);
        document.getElementById('output-area').classList.add('hidden');
      } else if (newMode === 'loesung' && !data.some(d => d.feedback)) {
        // Not checked yet: Moodle shows no feedback / sample solution before "Prüfen"
        showNoExercise(null, 'Noch keine Lösung auf dieser Seite. Klicke zuerst bei der Aufgabe auf „Prüfen“.');
        document.getElementById('output-area').classList.add('hidden');
      } else {
        lastData  = data;
        lastTitle = autoTitle(meta);
        mode      = newMode;
        rebuild();
        document.getElementById('output-area').classList.remove('hidden');
        document.getElementById('no-exercise').classList.add('hidden');
        await copyToClipboard(copyText);
      }
    } catch (e) {
      console.error('PromptYourMint:', e);
      showNoExercise(String(e && e.message || e));
      document.getElementById('output-area').classList.add('hidden');
    } finally {
      btn.innerHTML = btnLabel;
      extractButtons.forEach(b => { b.btn.disabled = false; });
    }
  }

  document.getElementById('copy-btn').addEventListener('click', () => copyToClipboard(copyText));

  document.getElementById('md-btn').addEventListener('click', () => {
    const text = copyText;
    if (!text) return;
    const title = lastTitle.toLowerCase().replace(/\s+/g, '_').replace(/[^\w-]/g, '') || 'aufgabe';
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}${MODES[mode].file}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);   // revoking at once can cancel the download
  });
});

// Show the "no exercise" state; if there was a technical error, show it below
// message: replaces the default "Keine Aufgabe …" text (e.g. not checked yet)
function showNoExercise(detail, message = 'Keine Aufgabe auf dieser Seite gefunden.') {
  document.getElementById('no-exercise').classList.remove('hidden');
  document.getElementById('no-exercise-msg').textContent = message;
  const el = document.getElementById('no-exercise-detail');
  if (detail) {
    el.textContent = 'Fehler: ' + String(detail).split('\n')[0];
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

async function copyToClipboard(text) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast();
  } catch (_) { /* clipboard may be unavailable; ignore */ }
}

function showToast() {
  const toast = document.getElementById('copy-toast');
  toast.classList.remove('hidden', 'fade');
  setTimeout(() => {
    toast.classList.add('fade');
    setTimeout(() => toast.classList.add('hidden'), 400);
  }, 1200);
}
