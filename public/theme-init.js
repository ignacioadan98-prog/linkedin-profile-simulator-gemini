(() => {
  try {
    const stored = localStorage.getItem('color-scheme');
    if (stored === 'light' || stored === 'dark') {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute('content', stored);
    }
  } catch {
    // Storage may be unavailable in restricted contexts; fall back to system preference.
  }
})();
