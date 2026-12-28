// Apply the saved preference before the browser paints the first page.
(() => {
  const root = document.documentElement;
  const key = 'yunchuan.notes.theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const icons = {
    light: ['浅色模式', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'],
    system: ['跟随系统', '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>'],
    dark: ['深色模式', '<path d="M21 13.3A9 9 0 0 1 10.7 3 9.2 9.2 0 1 0 21 13.3Z"/>']
  };
  let choice = 'system';
  function restore() {
    try {
      const saved = localStorage.getItem(key);
      choice = saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch { /* Storage may be blocked. Keep the current in-page choice. */ }
    apply();
  }
  function apply() {
    root.dataset.theme = choice === 'system' ? (system.matches ? 'dark' : 'light') : choice;
    document.querySelectorAll('[data-scheme]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.scheme === choice));
    });
  }
  restore();
  if (system.addEventListener) system.addEventListener('change', apply);
  else system.addListener(apply);
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) restore();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });

  document.addEventListener('DOMContentLoaded', () => {
    const group = document.querySelector('.theme-picker');
    if (!group) return;
    for (const [mode, [name, drawing]] of Object.entries(icons)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = name;
      button.setAttribute('aria-label', name);
      button.dataset.scheme = mode;
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + drawing + '</svg>';
      button.onclick = () => {
        choice = mode;
        apply();
        try { localStorage.setItem(key, choice); } catch { /* Optional persistence. */ }
      };
      group.append(button);
    }
    apply();
  });
})();
