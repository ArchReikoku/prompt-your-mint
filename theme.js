// Applies the color theme before the popup is drawn (loaded in <head>, so there is
// no light flash in dark mode). Setting in localStorage "pym_theme":
//   "system" (default) → follows the operating system, "light", "dark".
(function () {
  const KEY = 'pym_theme';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getPref() {
    try { return localStorage.getItem(KEY) || 'system'; } catch (_) { return 'system'; }
  }

  function apply() {
    const pref = getPref();
    const dark = pref === 'dark' || (pref === 'system' && !!(mq && mq.matches));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  apply();
  if (mq && mq.addEventListener) mq.addEventListener('change', apply);

  // Used by the settings panel (popup.js)
  window.pymTheme = {
    get: getPref,
    set(pref) {
      try { localStorage.setItem(KEY, pref); } catch (_) { /* ignore */ }
      apply();
    },
  };
})();
