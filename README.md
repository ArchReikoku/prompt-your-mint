<div align="center">
  <img src="icons/icon128.png" width="80" alt="PromptYourMint logo" />
  <h1>PromptYourMint</h1>
  <p>A Chrome extension that turns <a href="https://mintsh.de">mintsh.de</a> math exercises into structured AI prompts — instantly.</p>

  ![Chrome](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)
  ![Manifest V3](https://img.shields.io/badge/Manifest-V3-0e8f63)
  ![License](https://img.shields.io/badge/License-MIT-e8927c)
</div>

---

## What it does

Open any exercise on mintsh.de, click the extension, hit **Aufgabe extrahieren** — and you get a complete, copy-ready prompt for any AI assistant.

The prompt includes:
- The full exercise text with clean LaTeX (`$...$`) instead of raw MathJax HTML
- Every answer field numbered as `[Box N …]` (input box, dropdown, single/multiple choice, matrix), so the AI's answers map 1:1 to the fields on the page
- Matrix input grids rendered as structured `n×m` grids
- Interactive JSXGraph graphs decoded into human-readable line/point descriptions
- Static STACK plots decoded from their alt-text formula lists
- AI instructions: a table of what to type into every box first, then the big picture, then each step with what and why, then the formulas — all math in LaTeX, plus the mintsh.de input commands for distributions (`Phi`, `QT`, `QC`, …)

The AI rules are **never shown to you** — they're silently prepended when you copy or save, so the preview stays clean.

### Customizable (⚙️ Settings)

Click the gear icon to open **Einstellungen**, where you can:
- **Darstellung** — `System` (follows your operating system, default), `Hell` or `Dunkel` (dark mode).
- **Set the output language** — type any language (`Deutsch`, `English`, `Français`, …); it's inserted into the prompt via the `[SPRACHE]` token.
- **Edit the prompt template** — change the rules and structure however you like. Placeholders in square brackets are highlighted as you type and replaced when you copy/save:

  | Token | Replaced with |
  |---|---|
  | `[AUFGABE]` | the exercise extracted from the page (questions, input fields, options, graphs) |
  | `[TITEL]` | the auto-generated exercise title |
  | `[SPRACHE]` | the output language set above |

- **Standardvorlage laden** — puts the current default template into the editor, ready to adjust. Your own template is kept as a backup: **Wiederherstellen** brings it back.
- **Alles zurücksetzen** — default template and default language.

A status line above the editor says whether you use the current default or your own template.
Your settings are saved automatically and persist across sessions (`chrome.storage`).
The template is only stored once you actually edit it — otherwise you always get the
latest default. Old defaults are recognized and replaced automatically (also if only
spaces or line breaks were changed). If you use your own template and a newer default
comes out, a dot on the gear and a notice in the settings tell you.

---

## Screenshots

### Popup on a mintsh.de exercise page
![Popup UI](screenshots/popup.png)

### Extracted exercise preview
![Extracted preview](screenshots/preview.png)

### Settings — language, editable template with highlighted tokens, reset
![Settings panel](screenshots/settings.png)

### AI output example — with formula, substitution, result, graph check
![AI output](screenshots/ai_output.png)

---

## Installation

> No build step. No npm. Just load it directly.

1. Clone or download this repo
   ```bash
   git clone https://github.com/christianptc/prompt-your-mint.git
   ```
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in the top-right corner)
4. Click **Load unpacked** and select the repo folder
5. The PromptYourMint icon appears in your toolbar

---

## Usage

1. Open any exercise on **mintsh.de**
2. Click the **PromptYourMint** icon in the toolbar
3. Click one of the two buttons:
   - **Aufgabe extrahieren** — copies only the exercise (no AI instructions)
   - **Aufgabe extrahieren mit Prompt** — copies the exercise together with the prompt template
   - **Lösung extrahieren** — after you clicked **Prüfen** on mintsh.de: copies your answers with the feedback per box (`→ ✓ Richtig.`, `→ ◐ Ungenau …`, `→ ✗ …`), the rating, the right answer and the sample solution (Musterlösung)
4. The exercise is shown in the preview box and already in your clipboard
5. **Kopieren** copies it again, **Als .md speichern** downloads it as a Markdown file (both use the mode of the button you clicked)
6. Paste into any AI assistant (Claude, ChatGPT, etc.)

The extension is **inactive on all other sites** — the icon only becomes functional on mintsh.de.
Even there, nothing runs in the page until you click **Aufgabe extrahieren**: only then
the popup injects `content.js` into the tab (`chrome.scripting`) and reads the exercise.

---

## What gets extracted

Each question on the page (Moodle `.que`) becomes one entry — also questions without any formula. Sidebar blocks such as "Hinweise" are ignored.

| Element | How it's handled |
|---|---|
| LaTeX math | Extracted from `<script type="math/tex">` — clean source, not rendered HTML |
| Text input boxes | `[Box N: ___]` |
| Dropdowns | `[Box N – Auswahl: a \| b \| c]`, in place |
| Radio buttons / checkboxes | `[Box N – Einfachauswahl]` / `[Box N – Mehrfachauswahl …]` with the options listed in place; inline inside formula tables |
| Tables | One line per row, cells separated by `\|` |
| Matrix input grids | `[Box N – Matrix n×m]` with one placeholder per cell |
| Answers already entered | Kept: `[Box N: ___ (eingegeben: 2.19)]`, `(gewählt: …)` for dropdowns, `← gewählt` for ticked options, values in matrix cells — the AI checks them (✓ / ✗) |

**Aufgabe vs. Gefragt:** everything before the first answer box is the exercise text;
the prompt for that first box (on the same line or the line directly above) and
everything after it is what is asked.
| JSXGraph interactive graphs | Decoded from the iframe `srcdoc` — lines, points, colors, input bindings |
| Static STACK plot images | Decoded from alt-text — function list with legend labels and axis ranges |
| "Diese Felder bitte ignorieren" blocks | Automatically suppressed |

---

## AI prompt structure

By default, every copied/saved prompt follows this format (fully editable in ⚙️ Settings):

```
# Task: Help a student solve AND understand a MINT.SH exercise — Test 10. Übung (Hypothesentests) Aufgabe 2
## Your answer — a title line, then exactly these four sections, in this order
...

## Exercise: Test 10. Übung (Hypothesentests) Aufgabe 2

### Exercise
[exercise text]

### What is asked
[questions with [Box N …] fields]
```

The AI is instructed to respond with:

- **Title line** — `# Test 10 – Aufgabe 2 · Hypothesentest`, so you find the chat again in the chat list
- **## Eintragen** — a table right below: `Box | Eintragen | Was ist das?`. The Eintragen column holds the answer: what you type as code — computed values as an input expression like `(55.4-50.8)/7.6*sqrt(14)` (the approximate result next to it), mintsh.de commands like `QT(0.88, 24)`, symbols you select in LaTeX ($\mu_0$), words as plain text; answers you already entered get a ✓ / ✗ check column
- **## Worum geht's?** — 2–4 sentences: what the exercise is about and the idea behind the method
- **## Schritt für Schritt** — per box: **Was** is computed, **Warum** (the reasoning), **Rechnung** (formula → numbers inserted → result)
- **## Formeln & Merke** — the general formulas with what the symbols mean, plus 1–3 tips for similar exercises
- LaTeX for all math in the explanations, simple language

---

## File structure

```
prompt-your-mint/
├── manifest.json       # Chrome extension manifest (MV3)
├── content.js          # Page scraper — injected into the mintsh.de tab on click
├── popup.html          # Extension popup UI
├── popup.css           # Styling
├── popup.js            # Popup logic + prompt builder
├── theme.js            # Light / dark theme, applied before the popup is drawn
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── tests/              # Snapshot + settings tests (Node, jsdom)
│   ├── fixtures/       # Saved / hand-written question pages
│   └── expected/       # Expected extraction output per fixture
└── screenshots/        # README screenshots
```

---

## Tests

The extension itself needs no build step. The tests need Node.js:

```bash
npm install
npm test
```

Every page in `tests/fixtures/` is run through the extractor and compared with
`tests/expected/<name>.txt`. After a deliberate change to the output, review the
new output and accept it with `UPDATE=1 npm test` (PowerShell: `$env:UPDATE=1; npm test`).
To cover a new question type, save the page into `tests/fixtures/` — keep only the
question block (`.que`) and remove session keys and personal data first.

---

## License

MIT — do whatever you want with it.
