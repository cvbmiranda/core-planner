(function () {
  try {
    var stored = localStorage.getItem('core-planner-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var preset = 'paper';

    if (stored === 'paper' || stored === 'light') {
      preset = 'paper';
    } else if (stored === 'sage') {
      preset = 'sage';
    } else if (stored === 'midnight' || stored === 'dark') {
      preset = 'midnight';
    } else if (stored === 'espresso') {
      preset = 'espresso';
    } else {
      preset = prefersDark ? 'midnight' : 'paper';
    }

    var isDark = preset === 'midnight' || preset === 'espresso';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', preset);
  } catch {
    // Ignore storage access errors in restricted contexts
  }
})();
