(() => {
  const appleTouchDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const androidDevice = /\bAndroid\b/i.test(navigator.userAgent);
  const windowsDevice = /\bWindows\b/i.test(navigator.userAgent);
  document.documentElement.dataset.preferredPlatform = appleTouchDevice ? 'iOS' :
    androidDevice ? 'android' :
    windowsDevice ? 'windows' :
    /Macintosh/.test(navigator.userAgent) ? 'macOS' : 'chrome';
})();
