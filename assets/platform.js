(() => {
  const appleTouchDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  document.documentElement.dataset.preferredPlatform = appleTouchDevice ? 'iOS' :
    /Macintosh/.test(navigator.userAgent) ? 'macOS' : 'chrome';
})();
