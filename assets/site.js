(() => {
  'use strict';
  for (const select of document.querySelectorAll('[data-language]')) {
    select.addEventListener('change', () => location.assign(select.value + location.hash));
  }
  const actions = document.querySelector('.hero-actions');
  const preferred = actions?.querySelector(`[data-platform="${document.documentElement.dataset.preferredPlatform}"]`);
  if (preferred) actions.prepend(preferred);
})();
