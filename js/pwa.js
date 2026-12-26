// pwa.js — регистрация service worker (только по http/https; с file:// не регистрируется)
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  function register() {
    try {
      if (!('serviceWorker' in navigator)) return;
      const proto = location.protocol;
      if (proto !== 'http:' && proto !== 'https:') return;
      const doRegister = function () {
        navigator.serviceWorker.register('./sw.js').catch(function (err) {
          // тихо игнорируем: PWA-режим необязателен для игры
          console.warn('SW не зарегистрирован:', err && err.message ? err.message : err);
        });
      };
      if (document.readyState === 'complete') doRegister();
      else window.addEventListener('load', doRegister);
    } catch (e) { /* ignore */ }
  }

  R.PWA = { register: register };
})();
