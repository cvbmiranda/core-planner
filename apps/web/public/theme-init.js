(function () {
  try {
    var stored = localStorage.getItem('core-planner-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
})();
