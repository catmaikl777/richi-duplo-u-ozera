// main.js — загрузка, игровой цикл с фиксированным timestep, склейка модулей
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const STEP = 1 / 60;

  let game = null;
  let booted = false;
  let rafId = null;
  let running = false;
  let lastTs = 0;
  let acc = 0;
  let fpsTime = 0;
  let fpsFrames = 0;
  let renderToggle = false;
  let autoPaused = false;

  function createGame() {
    return {
      state: 'loading',
      seed: C.WORLD.SEED_DEFAULT,
      profile: R.createProfile(),
      settings: { muted: false },
      onboardingDone: false,
      needs: null,
      scene: null,
      renderer: null,
      world: null,
      player: null,
      ai: null,
      systems: null,
      audio: null,
      input: null,
      ui: null,
      timeSec: 0,
      menuTime: 0,
      hollowOpen: false,
      lowFpsMode: false,
      transitioning: false,
      actions: {}
    };
  }

  // ======================================================
  //  Склейка интерфейсов game для остальных модулей
  // ======================================================
  function wireGame(g) {
    g.save = function () {
      if (!g.systems || !g.player || !g.profile) return false;
      return g.systems.save(g);
    };

    g.getCarryCapacity = function () {
      const up = g.profile.upgrades || {};
      return C.PLAYER.BASE_CARRY +
        (up.bag ? C.PLAYER.CARRY_BAG : 0) +
        (up.basket ? C.PLAYER.CARRY_BASKET : 0);
    };

    g.isNearHollow = function () {
      if (!g.player) return false;
      const p = g.player.pos;
      return Math.hypot(p.x - C.WORLD.TREE.x, p.z - C.WORLD.TREE.z) <= C.PLAYER.NEAR_HOLLOW;
    };

    g.applyHit = function (damage, sourcePos, kind) {
      return g.systems.applyHit(damage, sourcePos, kind);
    };

    g.registerHawkEscape = function () {
      g.systems.registerHawkEscape();
    };

    g.stealFood = function (n) {
      const r = g.systems.stealFood(n);
      g.ui.updateHUD(g);
      if (g.ui.isHollowOpen()) g.ui.refreshHollowContent();
      return r;
    };

    g.onPoiDiscovered = function (poi) {
      g.ui.banner('Найдено: ' + poi.type.name, 3000);
      g.ui.toast(poi.type.desc + ' Записано в коллекцию (вкладка «Инфо» в дупле).', 'poi');
      g.audio.play('chime');
      g.systems.checkAchievements(g);
      g.save();
    };

    g.onOnboardingDone = function () {
      g.onboardingDone = true;
      g.save();
    };

    g.tryPickup = function (desc) {
      if (!desc || !desc.alive || desc.released) return false;
      if (g.systems.sleeping) return false;
      const prof = g.profile;
      const p = g.player.pos;
      if (Math.hypot(desc.x - p.x, desc.z - p.z) > C.PLAYER.PICKUP_RADIUS) return false;

      let total = 0;
      for (const k in prof.carry) total += prof.carry[k] || 0;
      if (total >= g.getCarryCapacity()) {
        g.ui.toast('Клюв полон — отнесите добычу в дупло', 'warn');
        return false;
      }

      const item = g.world.collectResource(desc);
      if (!item) return false;
      prof.carry[item] = (prof.carry[item] || 0) + 1;
      prof.stats.collected = (prof.stats.collected || 0) + 1;
      if (item === 'shinies') prof.stats.shinies = (prof.stats.shinies || 0) + 1;

      const food = C.ITEMS[item] && C.ITEMS[item].food;
      let snd = 'pickup';
      if (item === 'moss' || item === 'leaves') snd = 'moss';
      else if (food) snd = 'crunch';
      g.audio.play(snd);
      R.Mobile.vibrate(20);
      g.ui.updateHUD(g);
      g.systems.checkAchievements(g);
      g.systems.autoDeposit(g);
      return true;
    };

    // ---------------- Действия ----------------
    g.actions.pause = function () {
      if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
      g.state = 'paused';
      g.ui.openPause();
      g.audio.play('ui');
      g.save();
    };

    g.actions.resume = function () {
      if (g.state !== 'paused') return;
      g.state = 'playing';
      g.ui.closePause();
      lastTs = 0; acc = 0;
      g.audio.play('ui');
    };

    g.actions.echo = function () {
      if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
      g.player.echo();
    };

    g.actions.dash = function (dx, dz) {
      if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
      g.player.dash(dx || 0, dz || 0);
    };

    g.actions.openHollow = function () {
      if (g.state !== 'playing' || g.systems.sleeping) return;
      const p = g.player.pos;
      const d = Math.hypot(p.x - C.WORLD.TREE.x, p.z - C.WORLD.TREE.z);
      if (d > C.PLAYER.NEAR_HOLLOW + 0.9) {
        g.ui.toast('Подлетите к дуплу', 'warn');
        return;
      }
      g.hollowOpen = true;
      g.player.clearTarget();
      g.player.vel.set(0, 0, 0);
      g.audio.play('ui');
      g.ui.openHollow();
    };

    g.actions.closeHollow = function () {
      if (!g.hollowOpen) {
        g.ui.closeHollow();
        return;
      }
      g.hollowOpen = false;
      g.ui.closeHollow();
      lastTs = 0; acc = 0;
      g.save();
    };

    g.actions.sleep = function () {
      if (g.state !== 'playing') return;
      if (g.systems.sleep()) {
        g.hollowOpen = false;
        g.ui.closeHollow();
        lastTs = 0; acc = 0;
      }
    };

    g.actions.toggleMute = function () {
      g.settings.muted = !g.settings.muted;
      g.audio.unlock();
      g.audio.setMuted(g.settings.muted);
      g.ui.updateMuteButtons();
      try { localStorage.setItem(C.SETTINGS_KEY, JSON.stringify({ muted: g.settings.muted })); } catch (e) { /* ignore */ }
      g.audio.play('ui');
    };

    g.actions.requestNewGame = function () {
      const hasSave = g.systems.hasSave();
      if (hasSave && !g.ui.confirmNewActive) {
        g.ui.setNewGameConfirm(true);
        g.ui.toast('Нажмите ещё раз, чтобы начать заново — сохранение будет перезаписано', 'warn');
        return;
      }
      g.ui.setNewGameConfirm(false);
      g.actions.newGame();
    };

    g.actions.newGame = function () {
      if (g.transitioning) return;
      g.transitioning = true;
      try {
        g.systems.deleteSave();
        let seed = ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
        if (!seed) seed = C.WORLD.SEED_DEFAULT;
        g.seed = seed;
        g.profile = R.createProfile();
        g.profile.stats.bestNights = 0;
        g.systems.newGameState();
        g.onboardingDone = false;
        g.hollowOpen = false;
        g.renderer.camInitialized = false;
        g.world.reset(g.seed, { x: C.WORLD.START_X, z: C.WORLD.START_Z });
        g.world.setSeason(g.systems.season);
        g.world.refreshHollow(g.profile);
        g.player.reset(C.WORLD.START_X, C.WORLD.START_Z);
        g.ai.reset();
        g.ui.setNewGameConfirm(false);
        g.ui.closeStart();
        g.ui.closePause();
        g.ui.closeHollow();
        g.ui.showSleep(false);
        g.ui.showHUD(true);
        g.state = 'playing';
        g.timeSec = 0;
        lastTs = 0; acc = 0; fpsTime = 0; fpsFrames = 0; renderToggle = false;
        g.save();
        g.audio.play('event');
        g.ui.updateHUD(g);
        g.ui.showOnboarding([
          'Веди пальцем — Ричи летит',
          'Тапни по семечке — схватить',
          'Кнопка справа — крик «Эхо»'
        ]);
      } catch (err) {
        console.error('newGame:', err);
      } finally {
        g.transitioning = false;
      }
    };

    g.actions.continueGame = function () {
      if (g.transitioning) return;
      const data = g.systems.loadSave();
      if (!data) {
        g.actions.newGame();
        return;
      }
      g.transitioning = true;
      try {
        g.profile = R.normalizeProfile(data.profile);
        g.seed = (data.seed | 0) || C.WORLD.SEED_DEFAULT;
        g.systems.restoreFromSave(data);
        if (data.settings) {
          g.settings.muted = !!data.settings.muted;
          g.audio.setMuted(g.settings.muted);
          g.ui.updateMuteButtons();
        }
        g.onboardingDone = data.onboardingDone !== false;
        g.hollowOpen = false;
        g.renderer.camInitialized = false;
        const pos = data.pos || {};
        const px = isFinite(pos.x) ? Number(pos.x) : C.WORLD.START_X;
        const pz = isFinite(pos.z) ? Number(pos.z) : C.WORLD.START_Z;
        g.world.reset(g.seed, { x: px, z: pz });
        g.world.setSeason(g.systems.season);
        g.world.refreshHollow(g.profile);
        g.player.reset(px, pz);
        g.ai.reset();
        g.ui.hideOnboarding();
        g.ui.setNewGameConfirm(false);
        g.ui.closeStart();
        g.ui.closePause();
        g.ui.closeHollow();
        g.ui.showSleep(false);
        g.ui.showHUD(true);
        g.state = 'playing';
        g.timeSec = 0;
        lastTs = 0; acc = 0; fpsTime = 0; fpsFrames = 0; renderToggle = false;
        g.renderer.updateEnvironment(0.016, g);
        g.ui.updateHUD(g);
        g.ui.toast('С возвращением!', 'ok');
      } catch (err) {
        console.error('continueGame:', err);
      } finally {
        g.transitioning = false;
      }
    };
  }

  // ======================================================
  //  Игровой цикл
  // ======================================================
  function enableLowFps() {
    if (game.lowFpsMode) return;
    game.lowFpsMode = true;
    game.world.setLowFps(true);
    game.ui.toast('Режим экономии: 30 FPS, дистанция рендера меньше, дождь отключён', 'warn');
  }

  function update(dt) {
    if (!game || game.state !== 'playing' || game.hollowOpen) return;
    game.timeSec += dt;
    game.systems.update(dt, game);
    game.player.update(dt, game);
    if (!game.systems.sleeping) game.ai.update(dt, game);
    game.world.update(dt, game);
    game.ui.updateHUDThrottled(game);
  }

  function loop(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(loop);
    const now = ts / 1000;
    if (!lastTs) lastTs = now;
    let delta = now - lastTs;
    lastTs = now;
    if (delta > 0.25) delta = 0.25;
    game.menuTime += delta;

    // Страховка от пропущенного resize/orientationchange
    if (game.renderer.lastW !== window.innerWidth || game.renderer.lastH !== window.innerHeight) {
      game.renderer.resize();
    }

    if (game.state === 'playing') {
      if (!game.lowFpsMode) {
        fpsTime += delta;
        fpsFrames++;
        if (fpsTime >= 2.0) {
          const fps = fpsFrames / fpsTime;
          fpsTime = 0;
          fpsFrames = 0;
          if (fps < 45 && game.timeSec > 3) enableLowFps();
        }
      }
      acc += Math.min(0.05, delta);
      let steps = 0;
      while (acc >= STEP && steps < 3) {
        update(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps >= 3) acc = 0;
    }

    game.renderer.updateCamera(delta, game, game.menuTime);
    game.renderer.updateEnvironment(delta, game);
    if (game.systems) {
      game.audio.updateAmbient(delta, {
        isNight: game.systems.phase === 'night',
        rain: game.systems.weather.rain > 0
      });
    }
    if (!game.lowFpsMode) {
      game.renderer.render();
    } else {
      renderToggle = !renderToggle;
      if (renderToggle) game.renderer.render();
    }
    if (game.state === 'playing') game.ui.updateCooldowns(game);
  }

  function startLoop() {
    if (running) return;
    running = true;
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function onHidden() {
    if (game.audio) game.audio.onVisibility();
    if (game.state === 'playing' && !game.hollowOpen) {
      autoPaused = true;
      game.state = 'paused';
    }
    if (game.state === 'playing' || game.state === 'paused') game.save();
    stopLoop();
  }

  function onVisible() {
    if (game.audio) game.audio.onVisibility();
    if (game.state === 'playing' || game.state === 'paused' || game.state === 'menu') startLoop();
    if (autoPaused) {
      autoPaused = false;
      if (game.state === 'paused' && !game.ui.isPauseOpen()) game.state = 'playing';
    }
    lastTs = 0;
    acc = 0;
  }

  function onResize() {
    if (game && game.renderer) game.renderer.resize();
  }

  // ======================================================
  //  Загрузка
  // ======================================================
  function runSteps(steps) {
    return new Promise(function (resolve) {
      let i = 0;
      function next() {
        if (i >= steps.length) {
          if (game.ui) game.ui.showLoading(1, 'Готово!');
          resolve();
          return;
        }
        const step = steps[i];
        game.ui.showLoading(i / steps.length, step[0]);
        setTimeout(function () {
          try {
            step[1]();
          } catch (err) {
            console.error('Ошибка шага загрузки:', step[0], err);
            game.ui.showLoading(i / steps.length, 'Ошибка: ' + (err && err.message ? err.message : err));
          }
          i++;
          next();
        }, 70);
      }
      next();
    });
  }

  function boot() {
    if (booted || !window.THREE) return;
    booted = true;
    game = createGame();
    R.game = game;
    window.RichiGame = game;
    wireGame(game);

    // настройки звука
    try {
      const s = JSON.parse(localStorage.getItem(C.SETTINGS_KEY) || 'null');
      if (s) game.settings.muted = !!s.muted;
    } catch (e) { /* ignore */ }

    game.systems = new R.Systems(game);
    game.needs = game.systems.needs;
    game.audio = new R.AudioEngine();
    game.audio.muted = game.settings.muted;
    game.ui = new R.UI(game);
    game.ui.init();
    game.ui.updateMuteButtons();

    const steps = [
      ['Генерация пиксельных текстур...', function () {
        R.Textures.init();
        R.Models.init();
      }],
      ['Сборка движка и мира...', function () {
        game.renderer = new R.RenderSystem(document.getElementById('game-canvas'));
        game.scene = game.renderer.scene;
        game.world = new R.World(game.scene, game);
        game.player = new R.Player(game, game.scene);
        game.ai = new R.AI(game);
        game.world.refreshHollow(game.profile);
      }],
      ['Подготовка дупла у озера...', function () {
        const save = game.systems.loadSave();
        const seed = (save && save.seed) ? (save.seed | 0) : C.WORLD.SEED_DEFAULT;
        game.seed = seed || C.WORLD.SEED_DEFAULT;
        game.world.reset(game.seed, { x: C.WORLD.START_X, z: C.WORLD.START_Z });
        game.systems.setWeather('clear', 90);
        game.world.setSeason(game.systems.season);
        game.world.refreshHollow(game.profile);
        game.player.reset(C.WORLD.START_X, C.WORLD.START_Z);
      }],
      ['Звук, ввод и PWA...', function () {
        game.input = new R.Input(game, document.getElementById('game-canvas'));
        game.audio.setMuted(game.settings.muted);
        game.audio.init();
        R.Mobile.bindVisibility(onHidden, onVisible);
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);
        R.PWA.register();
        game.renderer.updateEnvironment(0.016, game);
      }]
    ];

    runSteps(steps).then(function () {
      const hasSave = !!game.systems.loadSave();
      game.state = 'menu';
      game.menuTime = 0;
      game.renderer.camInitialized = false;
      game.ui.showStart(hasSave);
      startLoop();
    });
  }

  function whenThreeReady() {
    if (window.THREE) boot();
  }

  if (window.THREE) {
    whenThreeReady();
  } else {
    window.addEventListener('three-ready', whenThreeReady);
  }
  window.addEventListener('three-error', function (e) {
    const el = document.getElementById('loading-text');
    if (el) {
      el.textContent = 'Не удалось загрузить Three.js с CDN. Нужен интернет при первом запуске. ' + (e && e.detail ? e.detail : '');
    }
  });
  setTimeout(function () {
    if (!booted) {
      const el = document.getElementById('loading-text');
      if (el) el.textContent = 'Загрузка Three.js задерживается... Проверьте подключение к интернету.';
    }
  }, 9000);
})();
