// mobile.js — fullscreen, блокировка ландшафта, wake lock, вибрация, видимость
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

  let lastImmersiveAttempt = 0;
  let wakeLock = null;

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* ignore */ }
  }

  function requestWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        const p = navigator.wakeLock.request('screen');
        if (p && p.then) p.then(function (wl) { wakeLock = wl; }).catch(function () {});
      }
    } catch (e) { /* ignore */ }
  }

  // Полноэкранный режим + ландшафт + wake lock на первом тапе (всё в try/catch)
  function requestImmersive() {
    const now = Date.now();
    if (now - lastImmersiveAttempt < 1200) return;
    lastImmersiveAttempt = now;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      try {
        const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* ignore */ }
    }
    try {
      if (screen.orientation && screen.orientation.lock) {
        const p = screen.orientation.lock('landscape');
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) { /* ignore */ }
    requestWakeLock();
  }

  function bindVisibility(onHidden, onVisible) {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (onHidden) onHidden();
      } else {
        requestWakeLock();
        if (onVisible) onVisible();
      }
    });
  }

  R.Mobile = {
    isMobile: isMobile,
    vibrate: vibrate,
    requestImmersive: requestImmersive,
    requestWakeLock: requestWakeLock,
    bindVisibility: bindVisibility
  };
})();
