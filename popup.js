// Default prompt template. Tokens in [BRACKETS] are replaced at copy/save time:
//   [AUFGABE]  → the exercise body extracted from the page (buildExerciseBody)
//   [TITEL]    → the auto-generated title
//   [SPRACHE]  → the output language chosen in settings
const DEFAULT_TEMPLATE = `# Task: Solve a MINT.SH exercise — solutions first
## Rules (follow strictly)

### Order of the answer (exactly these three sections, in this order)
1. **## Lösungen** — at the very top, BEFORE any explanation. List the final answer for EVERY box, dropdown and multiple-choice question, in the order they appear on the page, so the student can enter them directly:
   - Dropdown / Auswahl: the exact option text, e.g. **Box 1:** linksseitiger
   - Input box: the final value in LaTeX, e.g. **Linker Wert:** $-1.175$
   - Use the labels from the page (e.g. "linker Wert", "Prüfwert") or number them Box 1, Box 2, … if there is no label.
   - Give numeric results with the precision the exercise expects (default: 3 decimal places), with a decimal point (.) because the input boxes expect it.
   - No explanations in this section — only the answers.

2. **## Rechenweg** — the solution path step by step, in the same order as the Lösungen:
   - One short step per box: what is computed, the formula with the given numbers inserted, the result.
   - At most 1–2 short sentences of explanation per step (why this step / why this option).
   - For multiple-choice / dropdowns: one sentence why this option is correct.
   - If a step uses the result of an earlier box, say so briefly (e.g. "mit Prüfwert aus Schritt 3").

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

// Live settings (loaded from chrome.storage.local, falling back to defaults)
const settings = { template: DEFAULT_TEMPLATE, language: DEFAULT_LANGUAGE };

// Builds the exercise body that the user sees in the preview box (no rules)
function buildExerciseBody(title, exercises) {
  const taskTitle = title.trim() || 'Aufgabe';
  let md = `## Exercise: ${taskTitle}\n`;

  exercises.forEach((ex, i) => {
    if (exercises.length > 1) md += `\n---\n### Teilaufgabe ${i + 1}\n`;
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

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// ── Settings persistence ──
async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(['pym_template', 'pym_language']);
    if (typeof stored.pym_template === 'string') settings.template = stored.pym_template;
    if (typeof stored.pym_language === 'string') settings.language = stored.pym_language;
  } catch (e) { /* storage unavailable — keep defaults */ }
}

function saveSettings() {
  try {
    chrome.storage.local.set({ pym_template: settings.template, pym_language: settings.language });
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

  // Reflect current settings into the controls
  langSel.value  = settings.language;
  tplInput.value = settings.template;
  renderHighlights();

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
    saveSettings(); flashSaved(); onChange();
  });
  tplInput.addEventListener('scroll', syncScroll);

  resetBtn.addEventListener('click', () => {
    settings.template = DEFAULT_TEMPLATE;
    settings.language = DEFAULT_LANGUAGE;
    tplInput.value = DEFAULT_TEMPLATE;
    langSel.value  = DEFAULT_LANGUAGE;
    renderHighlights();
    saveSettings(); flashSaved(); onChange();
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  // Holds the full prompt (rules + exercise) — copied/saved but never shown
  let fullPrompt = '';
  let lastData   = null;
  let lastTitle  = '';

  function rebuild() {
    if (!lastData) return;
    document.getElementById('output').value = buildExerciseBody(lastTitle, lastData);
    fullPrompt = buildFullPrompt(lastTitle, lastData);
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

  document.getElementById('extract-btn').addEventListener('click', async () => {
    const btn = document.getElementById('extract-btn');
    btn.textContent = 'Extrahiere…';
    btn.disabled = true;

    try {
      let response;
      try {
        response = await chrome.tabs.sendMessage(tab.id, { action: 'extract' });
      } catch (_) {
        // Content script not running in this tab (e.g. extension reloaded without
        // refreshing the page) → inject it now and retry once
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        response = await chrome.tabs.sendMessage(tab.id, { action: 'extract' });
      }
      const data = response?.data;
      const meta = response?.meta;
      if (response?.error) console.error('PromptYourMint extract error:', response.error);

      if (!data || data.length === 0) {
        showNoExercise(response?.error);
        document.getElementById('output-area').classList.add('hidden');
      } else {
        lastData  = data;
        lastTitle = autoTitle(meta);
        rebuild();
        document.getElementById('output-area').classList.remove('hidden');
        document.getElementById('no-exercise').classList.add('hidden');
        if (fullPrompt) {
          try {
            await navigator.clipboard.writeText(fullPrompt);
            showToast();
          } catch (_) { /* clipboard may be unavailable; ignore */ }
        }
      }
    } catch (e) {
      console.error('PromptYourMint:', e);
      showNoExercise(String(e && e.message || e));
      document.getElementById('output-area').classList.add('hidden');
    } finally {
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="margin-right:6px;vertical-align:-2px"><path d="M2 8 L6 12 L14 4" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Aufgabe extrahieren`;
      btn.disabled = false;
    }
  });

  document.getElementById('copy-btn').addEventListener('click', async () => {
    if (!fullPrompt) return;
    await navigator.clipboard.writeText(fullPrompt);
    showToast();
  });

  document.getElementById('md-btn').addEventListener('click', () => {
    if (!fullPrompt) return;
    const title = lastTitle.toLowerCase().replace(/\s+/g, '_').replace(/[^\w-]/g, '') || 'aufgabe';
    const blob = new Blob([fullPrompt], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}_prompt.md`;
    a.click();
    URL.revokeObjectURL(url);
  });
});

// Show the "no exercise" state; if there was a technical error, show it below
function showNoExercise(detail) {
  document.getElementById('no-exercise').classList.remove('hidden');
  const el = document.getElementById('no-exercise-detail');
  if (detail) {
    el.textContent = 'Fehler: ' + String(detail).split('\n')[0];
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

function showToast() {
  const toast = document.getElementById('copy-toast');
  toast.classList.remove('hidden', 'fade');
  setTimeout(() => {
    toast.classList.add('fade');
    setTimeout(() => toast.classList.add('hidden'), 400);
  }, 1200);
}
