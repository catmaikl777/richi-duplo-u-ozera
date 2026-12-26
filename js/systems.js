// systems.js — потребности, время, погода, сезоны, события, крафт, достижения, сохранение
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const N = C.NEEDS;
  const T = C.TIME;
  const W = C.WORLD;

  function createProfile() {
    return {
      nights: 0,
      winters: 0,
      carry: {},
      storage: {},
      items: { traps: 0 },
      upgrades: {},
      achievements: {},
      poi: { types: {}, discovered: [] },
      stats: { shinies: 0, hawkEscapes: 0, deaths: 0, martenSteals: 0, crafted: 0, collected: 0 }
    };
  }

  function normalizeProfile(p) {
    const base = createProfile();
    if (!p || typeof p !== 'object') return base;
    const out = Object.assign(base, p);
    out.carry = out.carry && typeof out.carry === 'object' ? out.carry : {};
    out.storage = out.storage && typeof out.storage === 'object' ? out.storage : {};
    out.items = Object.assign({ traps: 0 }, out.items || {});
    out.upgrades = out.upgrades && typeof out.upgrades === 'object' ? out.upgrades : {};
    out.achievements = out.achievements && typeof out.achievements === 'object' ? out.achievements : {};
    out.poi = out.poi && typeof out.poi === 'object' ? out.poi : { types: {}, discovered: [] };
    out.poi.types = out.poi.types || {};
    out.poi.discovered = Array.isArray(out.poi.discovered) ? out.poi.discovered : [];
    out.stats = Object.assign({ shinies: 0, hawkEscapes: 0, deaths: 0, martenSteals: 0, crafted: 0, collected: 0 }, out.stats || {});
    out.nights = out.nights || 0;
    out.winters = out.winters || 0;
    return out;
  }

  class Systems {
    constructor(game) {
      this.game = game;
      this.needs = { hunger: 100, energy: 100, warmth: 100, health: 100 };
      this.time = { timeOfDay: W.START_TIME };
      this.seasonIdx = 0;
      this.seasonTimer = 0;
      this.weatherId = 'clear';
      this.weatherTimer = 90;
      this.eventTimer = 170;
      this.lastEvent = null;
      this.eventWeatherLock = false;
      this.eventWeatherTimer = 0;
      this.sleeping = false;
      this.thunderTimer = 0;
      this.eatTimer = 0;
      this.spoilTimer = 0;
      this.achTimer = 0;
      this.saveTimer = 0;
      this.storageUnavailable = false;
      this._fullWarned = false;
    }

    get season() { return C.SEASONS[this.seasonIdx] || C.SEASONS[0]; }
    get weather() { return C.WEATHERS[this.weatherId] || C.WEATHERS.clear; }
    get phase() {
      const t = this.time.timeOfDay;
      if (t >= 0.33 && t < 0.68) return 'day';
      if (t >= 0.68 && t < 0.80) return 'dusk';
      if (t >= 0.21 && t < 0.33) return 'dawn';
      return 'night';
    }
    get isNight() { return this.phase === 'night'; }
    get isDay() { return this.phase === 'day'; }

    // Яркость солнца 0..1 (плавно в сумерках)
    get lightFactor() {
      const elev = Math.sin((this.time.timeOfDay - 0.25) * Math.PI * 2);
      let x = (elev + 0.18) / 0.40;
      x = Math.max(0, Math.min(1, x));
      return x * x * (3 - 2 * x);
    }

    clockText() {
      const totalMin = Math.floor(this.time.timeOfDay * 24 * 60);
      const h = Math.floor(totalMin / 60) % 24;
      const m = totalMin % 60;
      return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    }

    // ---------- Еда и кладовая ----------
    foodTotal(prof) {
      let t = 0;
      for (let i = 0; i < C.FOOD_ORDER.length; i++) t += prof.storage[C.FOOD_ORDER[i]] || 0;
      return t;
    }
    foodCapacity(prof) {
      const lvl = Math.min(C.STORAGE_CAPS.length - 1, prof.upgrades.storage || 0);
      return C.STORAGE_CAPS[lvl];
    }
    removeFromStorage(prof, type, n) {
      if ((prof.storage[type] || 0) < n) return false;
      prof.storage[type] -= n;
      if (prof.storage[type] <= 0) delete prof.storage[type];
      return true;
    }
    addFoodDirect(prof, type, n) {
      const cap = this.foodCapacity(prof);
      const total = this.foodTotal(prof);
      const add = Math.max(0, Math.min(n, cap - total));
      if (add > 0) prof.storage[type] = (prof.storage[type] || 0) + add;
      return add;
    }

    autoDeposit(game) {
      const prof = game.profile;
      const p = game.player.pos;
      const d = Math.hypot(p.x - W.TREE.x, p.z - W.TREE.z);
      if (d > C.PLAYER.NEAR_HOLLOW) return;
      let moved = 0, foodLeft = 0;
      for (const type in prof.carry) {
        let n = prof.carry[type];
        if (!n || n <= 0) { delete prof.carry[type]; continue; }
        const item = C.ITEMS[type];
        if (item && item.food) {
          const can = Math.max(0, this.foodCapacity(prof) - this.foodTotal(prof));
          const put = Math.min(n, can);
          if (put > 0) {
            prof.storage[type] = (prof.storage[type] || 0) + put;
            n -= put; moved += put;
          }
          if (n > 0) { prof.carry[type] = n; foodLeft++; } else delete prof.carry[type];
        } else {
          prof.storage[type] = (prof.storage[type] || 0) + n;
          moved += n;
          delete prof.carry[type];
        }
      }
      if (moved > 0) {
        game.audio.play('deposit');
        game.ui.toast('Добыча убрана в кладовую: +' + moved, 'ok');
        game.ui.updateHUD(game);
      }
      if (foodLeft > 0 && !this._fullWarned) {
        this._fullWarned = true;
        game.ui.toast('Кладовая полна еды — расширьте её или съешьте запас', 'warn');
        const self = this;
        setTimeout(function () { self._fullWarned = false; }, 4000);
      }
    }

    autoEat(game) {
      const prof = game.profile;
      for (let i = 0; i < C.FOOD_ORDER.length; i++) {
        const type = C.FOOD_ORDER[i];
        if ((prof.storage[type] || 0) > 0) {
          this.removeFromStorage(prof, type, 1);
          const item = C.ITEMS[type];
          this.needs.hunger = Math.min(100, this.needs.hunger + item.nutrition);
          game.ui.toast('Ричи подкрепился: ' + item.name.toLowerCase(), 'ok');
          game.audio.play('crunch');
          return true;
        }
      }
      return false;
    }

    spoilFood(prof) {
      // портится только свежая еда (не сушёная)
      const freshOrder = ['seeds', 'berries', 'bugs', 'acorns'];
      for (let i = 0; i < freshOrder.length; i++) {
        const type = freshOrder[i];
        if ((prof.storage[type] || 0) > 0) {
          prof.storage[type]--;
          if (prof.storage[type] <= 0) delete prof.storage[type];
          return type;
        }
      }
      return null;
    }

    stealFood(n) {
      const prof = this.game.profile;
      let stolen = 0;
      for (let i = 0; i < C.FOOD_ORDER.length && stolen < n; i++) {
        const type = C.FOOD_ORDER[i];
        while (stolen < n && (prof.storage[type] || 0) > 0) {
          prof.storage[type]--;
          if (prof.storage[type] <= 0) delete prof.storage[type];
          stolen++;
        }
      }
      if (stolen === 0) {
        for (const type in prof.carry) {
          if (stolen >= n) break;
          if (!C.ITEMS[type] || !C.ITEMS[type].food) continue;
          while (stolen < n && (prof.carry[type] || 0) > 0) {
            prof.carry[type]--;
            if (prof.carry[type] <= 0) delete prof.carry[type];
            stolen++;
          }
        }
      }
      prof.stats.martenSteals = (prof.stats.martenSteals || 0) + (stolen > 0 ? 1 : 0);
      this.game.ui.refreshHollowContent && this.game.ui.refreshHollowContent();
      return stolen;
    }

    // ---------- Урон, смерть, достижения ----------
    applyHit(damage, sourcePos, kind) {
      const game = this.game;
      const player = game.player;
      if (player.invuln > 0 || this.sleeping) return false;
      this.needs.health = Math.max(0, this.needs.health - damage);
      player.invuln = 1.2;
      const dx = player.pos.x - sourcePos.x, dz = player.pos.z - sourcePos.z;
      const d = Math.hypot(dx, dz) || 1;
      player.vel.x += dx / d * 6.5;
      player.vel.z += dz / d * 6.5;
      player.target = null;
      game.audio.play('hit');
      game.ui.flashDamage();
      R.Mobile.vibrate([30, 30, 30]);
      if (this.needs.health <= 0) this.softDeath(game);
      return true;
    }

    softDeath(game) {
      const prof = game.profile;
      const n = this.needs;
      n.health = N.DEATH_HEALTH;
      n.hunger = N.DEATH_HUNGER;
      n.warmth = N.DEATH_WARMTH;
      n.energy = N.DEATH_ENERGY;
      let lost = 0;
      for (const type in prof.carry) {
        const cnt = prof.carry[type] || 0;
        const keep = Math.floor(cnt * (1 - N.DEATH_CARRY_LOSS));
        lost += cnt - keep;
        if (keep > 0) prof.carry[type] = keep; else delete prof.carry[type];
      }
      prof.stats.deaths = (prof.stats.deaths || 0) + 1;
      this.sleeping = false;
      game.ui.showSleep(false);
      game.player.reset(W.START_X, W.START_Z);
      game.ui.banner('Ричи очнулся в дупле' + (lost > 0 ? ' и потерял часть добычи в клюве' : ''), 3600);
      game.ui.flashDamage();
      game.audio.play('splash');
      R.Mobile.vibrate(50);
      this.save(game);
    }

    registerHawkEscape() {
      const prof = this.game.profile;
      prof.stats.hawkEscapes = (prof.stats.hawkEscapes || 0) + 1;
    }

    checkAchievements(game) {
      const prof = game.profile;
      const stats = prof.stats;
      for (let i = 0; i < C.ACHIEVEMENTS.length; i++) {
        const a = C.ACHIEVEMENTS[i];
        if (prof.achievements[a.id]) continue;
        let ok = false;
        switch (a.id) {
          case 'firstNight': ok = prof.nights >= 1; break;
          case 'tenNights': ok = prof.nights >= 10; break;
          case 'fiftyNights': ok = prof.nights >= 50; break;
          case 'firstStorage': ok = (prof.upgrades.storage || 0) >= 1; break;
          case 'storage3': ok = (prof.upgrades.storage || 0) >= 3; break;
          case 'firstWinter': ok = (prof.winters || 0) >= 1; break;
          case 'threeWinters': ok = (prof.winters || 0) >= 3; break;
          case 'allPOI': ok = Object.keys(prof.poi.types || {}).length >= C.POI_TYPES.length; break;
          case 'shinies100': ok = (stats.shinies || 0) >= 100; break;
          case 'shinies500': ok = (stats.shinies || 0) >= 500; break;
          case 'hawk10': ok = (stats.hawkEscapes || 0) >= 10; break;
          case 'bridge': ok = (prof.upgrades.bridge || 0) >= 1; break;
        }
        if (ok) {
          prof.achievements[a.id] = true;
          game.ui.toast('Достижение: ' + a.name, 'achievement');
          game.audio.play('achievement');
        }
      }
    }

    // ---------- Крафт ----------
    getRecipeStatus(recipe) {
      const prof = this.game.profile;
      const up = prof.upgrades;
      if (recipe.upgrade) {
        const lvl = up[recipe.upgrade] || 0;
        if (lvl >= (recipe.max || 1)) return { maxed: true, can: false, missing: {} };
      }
      const missing = {};
      let can = true;
      for (const k in recipe.cost) {
        const need = recipe.cost[k];
        const have = prof.storage[k] || 0;
        if (have < need) { can = false; missing[k] = need - have; }
      }
      let full = false;
      if (can && recipe.result && recipe.result.item) {
        const item = C.ITEMS[recipe.result.item];
        if (item && item.food) {
          if (this.foodTotal(prof) + recipe.result.count > this.foodCapacity(prof)) {
            can = false; full = true;
          }
        }
      }
      return { maxed: false, can, missing, full };
    }

    craft(recipeId) {
      const game = this.game;
      const recipe = C.RECIPES.find(function (r) { return r.id === recipeId; });
      if (!recipe) return { ok: false, msg: 'Рецепт не найден' };
      const prof = game.profile;
      const st = this.getRecipeStatus(recipe);
      if (st.maxed) return { ok: false, msg: 'Уже готово' };
      if (st.full) return { ok: false, msg: 'Кладовая полна еды' };
      if (!st.can) return { ok: false, msg: 'Не хватает материалов' };

      for (const k in recipe.cost) {
        prof.storage[k] -= recipe.cost[k];
        if (prof.storage[k] <= 0) delete prof.storage[k];
      }
      if (recipe.result) {
        prof.storage[recipe.result.item] = (prof.storage[recipe.result.item] || 0) + recipe.result.count;
      } else if (recipe.item) {
        prof.items[recipe.item] = (prof.items[recipe.item] || 0) + 1;
      } else if (recipe.upgrade) {
        prof.upgrades[recipe.upgrade] = (prof.upgrades[recipe.upgrade] || 0) + 1;
        game.world.refreshHollow(prof);
        if (recipe.upgrade === 'storage') {
          // при расширении кладовой ничего дополнительно делать не нужно
        }
      }
      prof.stats.crafted = (prof.stats.crafted || 0) + 1;
      game.audio.play('craft');
      if (recipe.upgrade && (recipe.max || 1) > 1) {
        game.ui.toast('Готово: ' + recipe.name + ' (ур. ' + prof.upgrades[recipe.upgrade] + ')', 'ok');
      } else {
        game.ui.toast('Готово: ' + recipe.name, 'ok');
      }
      this.checkAchievements(game);
      game.ui.refreshHollowContent();
      game.ui.updateHUD(game);
      this.save(game);
      return { ok: true, msg: 'Готово' };
    }

    // ---------- Сон ----------
    canSleep() {
      const g = this.game;
      if (this.sleeping) return { ok: false, msg: '' };
      if (this.phase !== 'night') return { ok: false, msg: 'Спать можно только ночью' };
      const d = Math.hypot(g.player.pos.x - W.TREE.x, g.player.pos.z - W.TREE.z);
      if (d > C.PLAYER.NEAR_HOLLOW + 1.2) return { ok: false, msg: 'Нужно быть у дупла' };
      return { ok: true, msg: '' };
    }

    sleep() {
      const game = this.game;
      const c = this.canSleep();
      if (!c.ok) {
        if (c.msg) game.ui.toast(c.msg, 'warn');
        return false;
      }
      this.sleeping = true;
      game.player.target = null;
      game.player.vel.set(0, 0, 0);
      game.ui.closeHollow();
      game.ui.showSleep(true);
      game.audio.play('sleep');
      return true;
    }

    wakeUp(game) {
      this.sleeping = false;
      if (this.time.timeOfDay < N.WAKE_TIME) this.time.timeOfDay = N.WAKE_TIME;
      game.ui.showSleep(false);
      game.ui.banner('Новое утро!', 2200);
      game.audio.play('chime');
      this.save(game);
    }

    // ---------- Погода и события ----------
    setWeather(id, duration) {
      if (!C.WEATHERS[id]) id = 'clear';
      this.weatherId = id;
      this.weatherTimer = duration;
      if (id === 'storm') this.thunderTimer = 2 + Math.random() * 3;
    }

    rollWeather(game) {
      const weights = C.WEATHER_WEIGHTS[this.season.id] || C.WEATHER_WEIGHTS.summer;
      let total = 0;
      for (const k in weights) total += weights[k];
      let roll = Math.random() * total;
      let chosen = 'clear';
      for (const k in weights) {
        roll -= weights[k];
        if (roll <= 0) { chosen = k; break; }
      }
      const dur = T.WEATHER_MIN + Math.random() * (T.WEATHER_MAX - T.WEATHER_MIN);
      this.setWeather(chosen, dur);
    }

    updateWeather(dt, game) {
      if (this.eventWeatherLock) {
        this.eventWeatherTimer -= dt;
        if (this.eventWeatherTimer <= 0) {
          this.eventWeatherLock = false;
          this.rollWeather(game);
        }
      } else {
        this.weatherTimer -= dt;
        if (this.weatherTimer <= 0) this.rollWeather(game);
      }
      if (this.weatherId === 'storm') {
        this.thunderTimer -= dt;
        if (this.thunderTimer <= 0) {
          this.thunderTimer = 3 + Math.random() * 5;
          game.renderer.flashLightning();
          game.audio.play('thunder');
        }
      }
    }

    triggerRandomEvent(game) {
      const phase = this.phase;
      const pool = ['birdFlock', 'thunderstorm'];
      if (phase === 'day') pool.push('bugMigration');
      if (phase === 'night') pool.push('nightRaid');
      if (phase === 'dawn') pool.push('morningFog');
      let valid = pool.filter((id) => id !== this.lastEvent);
      if (!valid.length) valid = pool;
      const id = valid[Math.floor(Math.random() * valid.length)];
      this.lastEvent = id;
      const ev = C.EVENTS.find(function (e) { return e.id === id; });
      game.ui.banner(ev.name + ': ' + ev.desc, 4200);
      game.audio.play('event');

      if (id === 'birdFlock') {
        game.ai.distractAll(10);
      } else if (id === 'bugMigration') {
        game.world.spawnBurst('bugs', 26, 45, game.player.pos);
        game.world.spawnBurst('bugs', 10, 45, { x: game.player.pos.x + 4, z: game.player.pos.z + 5 });
      } else if (id === 'thunderstorm') {
        this.eventWeatherLock = true;
        this.eventWeatherTimer = 50;
        this.setWeather('storm', 50);
      } else if (id === 'nightRaid') {
        game.ai.spawnNightRaid();
      } else if (id === 'morningFog') {
        this.eventWeatherLock = true;
        this.eventWeatherTimer = 55;
        this.setWeather('fog', 55);
      }
    }

    updateEvents(dt, game) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.triggerRandomEvent(game);
        this.eventTimer = T.EVENT_MIN + Math.random() * (T.EVENT_MAX - T.EVENT_MIN);
      }
    }

    onMidnight(game) {
      const prof = game.profile;
      prof.nights = (prof.nights || 0) + 1;
      prof.stats.bestNights = Math.max(prof.stats.bestNights || 0, prof.nights);
      if (prof.upgrades.feeder) this.addFoodDirect(prof, 'seeds', 1);
      game.ui.toast('Пережита ночь №' + prof.nights, 'achievement');
      game.audio.play('chime');
      this.checkAchievements(game);
    }

    // ---------- Потребности ----------
    updateNeeds(dt, game) {
      const n = this.needs;
      const season = this.season;
      const prof = game.profile;
      const up = prof.upgrades;
      const phase = this.phase;
      const player = game.player;
      const dTree = Math.hypot(player.pos.x - W.TREE.x, player.pos.z - W.TREE.z);
      const nearHollow = dTree < C.PLAYER.NEAR_HOLLOW + 1.0;

      // Голод
      let hungerRate = N.HUNGER_DRAIN * (season.hungerMul || 1);
      if (this.sleeping) hungerRate *= 0.3;
      n.hunger = Math.max(0, n.hunger - hungerRate * dt);
      if (n.hunger <= 0) n.health -= 0.8 * dt;

      // Энергия
      if (this.sleeping) {
        const mul = 1 + (up.nest || 0) * 0.2 + (up.downPillow ? 0.2 : 0);
        n.energy = Math.min(100, n.energy + N.ENERGY_SLEEP * mul * dt);
      } else if (player.resting) {
        n.energy = Math.min(100, n.energy + (N.ENERGY_REST + (up.nest || 0) * 2.5) * dt);
      } else {
        const fly = player.speed > 0.6;
        n.energy = Math.max(0, n.energy - (fly ? N.ENERGY_FLY : N.ENERGY_HOVER) * dt);
      }

      // Тепло
      let warmthDelta = 0;
      if (this.sleeping) {
        warmthDelta += N.WARMTH_REGEN_SLEEP;
      } else {
        if (phase === 'night') warmthDelta -= N.WARMTH_NIGHT;
        if (this.weatherId === 'rain') warmthDelta -= N.WARMTH_RAIN;
        else if (this.weatherId === 'storm') warmthDelta -= N.WARMTH_STORM;
        else if (this.weatherId === 'wind') warmthDelta -= N.WARMTH_WIND;
        if (warmthDelta < 0) {
          warmthDelta *= season.warmthMul || 1;
          warmthDelta *= Math.max(0.4, 1 - (up.insulation || 0) * 0.08);
          if (up.warmBedding) warmthDelta *= 0.85;
          if (nearHollow) warmthDelta *= 0.6;
          if ((this.weatherId === 'rain' || this.weatherId === 'storm') && up.rainCanopy) warmthDelta *= C.RAIN_CANOPY_FACTOR;
          if (season.id === 'winter' && up.snowShield) warmthDelta *= C.SNOW_SHIELD_FACTOR;
        }
        if (phase === 'day' && (this.weatherId === 'clear' || this.weatherId === 'wind')) {
          warmthDelta += N.WARMTH_REGEN_CLEAR_DAY * (season.id === 'winter' ? 0.4 : 1);
        }
        if (nearHollow) warmthDelta += N.WARMTH_REGEN_HOLLOW;
      }
      n.warmth = Math.max(0, Math.min(100, n.warmth + warmthDelta * dt));
      if (n.warmth <= 0) n.health -= N.COLD_HEALTH_DRAIN * dt;

      // Здоровье
      if (n.hunger > N.HEALTH_REGEN_HUNGER && n.warmth > N.HEALTH_REGEN_WARMTH && n.health > 0 && n.health < 100 && player.invuln <= 0) {
        n.health = Math.min(100, n.health + N.HEALTH_REGEN * dt);
      }
      n.health = Math.max(0, Math.min(100, n.health));

      if (n.health <= 0) {
        this.softDeath(game);
        return;
      }

      // Авто-еда
      if (n.hunger < N.HUNGER_AUTO_EAT && !this.sleeping) {
        this.eatTimer -= dt;
        if (this.eatTimer <= 0) {
          this.eatTimer = 1.2;
          this.autoEat(game);
        }
      }

      // Порча свежей еды
      this.spoilTimer += dt;
      if (this.spoilTimer >= N.SPOIL_INTERVAL) {
        this.spoilTimer = 0;
        const spoiled = this.spoilFood(prof);
        if (spoiled) game.ui.toast('Свежая еда начала портиться (−1)', 'warn');
      }

      // Добыча в кладовую, когда Ричи у дупла
      this.autoDeposit(game);
    }

    // ---------- Главное обновление ----------
    update(dt, game) {
      const prof = game.profile;

      // Время суток
      const speed = this.sleeping ? N.SLEEP_SPEED : 1;
      const advance = (dt * speed) / T.DAY_LENGTH;
      let newT = this.time.timeOfDay + advance;
      if (newT >= 1) {
        const wraps = Math.floor(newT);
        newT -= wraps;
        for (let i = 0; i < wraps; i++) this.onMidnight(game);
      }
      this.time.timeOfDay = newT;

      // Сезоны
      this.seasonTimer += dt * speed;
      if (this.seasonTimer >= T.SEASON_DURATION) {
        this.seasonTimer -= T.SEASON_DURATION;
        const prevIdx = this.seasonIdx;
        this.seasonIdx = (this.seasonIdx + 1) % C.SEASONS.length;
        if (prevIdx === 2) prof.winters = (prof.winters || 0) + 1;
        game.world.setSeason(this.season);
        game.ui.banner('Наступила ' + this.season.name.toLowerCase() + '!', 3400);
        game.audio.play('chime');
        this.checkAchievements(game);
      }

      // Погода
      this.updateWeather(dt, game);

      // События (только пока не спит)
      if (!this.sleeping) this.updateEvents(dt, game);

      // Потребности
      this.updateNeeds(dt, game);
      if (this.needs.health <= 0) return;

      // Пробуждение ото сна
      if (this.sleeping) {
        const t = this.time.timeOfDay;
        if (t >= N.WAKE_TIME && t < 0.6) this.wakeUp(game);
      }

      // Достижения
      this.achTimer += dt;
      if (this.achTimer >= 0.7) {
        this.achTimer = 0;
        this.checkAchievements(game);
      }

      // Автосохранение
      this.saveTimer += dt;
      if (this.saveTimer >= T.AUTOSAVE_INTERVAL) {
        this.saveTimer = 0;
        this.save(game);
      }
    }

    // ---------- Сохранение ----------
    newGameState() {
      Object.assign(this.needs, { hunger: 100, energy: 100, warmth: 100, health: 100 });
      this.time.timeOfDay = W.START_TIME;
      this.seasonIdx = 0;
      this.seasonTimer = 0;
      this.weatherId = 'clear';
      this.weatherTimer = 90;
      this.eventTimer = 170;
      this.lastEvent = null;
      this.eventWeatherLock = false;
      this.eventWeatherTimer = 0;
      this.sleeping = false;
      this.thunderTimer = 0;
      this.eatTimer = 0;
      this.spoilTimer = 0;
      this.achTimer = 0;
      this.saveTimer = 0;
    }

    restoreFromSave(data) {
      if (!data) return;
      if (data.systems) {
        const s = data.systems;
        if (typeof s.timeOfDay === 'number') this.time.timeOfDay = s.timeOfDay;
        if (typeof s.seasonIdx === 'number') this.seasonIdx = Math.max(0, Math.min(C.SEASONS.length - 1, s.seasonIdx | 0));
        if (typeof s.seasonTimer === 'number') this.seasonTimer = s.seasonTimer;
        if (s.weatherId && C.WEATHERS[s.weatherId]) this.weatherId = s.weatherId;
        if (typeof s.weatherTimer === 'number') this.weatherTimer = s.weatherTimer;
        if (typeof s.eventTimer === 'number') this.eventTimer = s.eventTimer;
      }
      if (data.needs && typeof data.needs === 'object') {
        this.needs.hunger = Number(data.needs.hunger);
        this.needs.energy = Number(data.needs.energy);
        this.needs.warmth = Number(data.needs.warmth);
        this.needs.health = Number(data.needs.health);
        for (const k of ['hunger', 'energy', 'warmth', 'health']) {
          if (!isFinite(this.needs[k])) this.needs[k] = 100;
          this.needs[k] = Math.max(0, Math.min(100, this.needs[k]));
        }
        if (this.needs.health <= 0) this.needs.health = N.DEATH_HEALTH;
      }
      this.sleeping = false;
      this.eventWeatherLock = false;
      this.eventWeatherTimer = 0;
      this.thunderTimer = 0;
      this.achTimer = 0;
      this.saveTimer = 0;
    }

    serialize(game) {
      return {
        version: C.VERSION,
        seed: game.seed,
        pos: { x: +game.player.pos.x.toFixed(2), z: +game.player.pos.z.toFixed(2) },
        profile: game.profile,
        systems: {
          timeOfDay: this.time.timeOfDay,
          seasonIdx: this.seasonIdx,
          seasonTimer: this.seasonTimer,
          weatherId: this.weatherId,
          weatherTimer: this.weatherTimer,
          eventTimer: this.eventTimer
        },
        needs: {
          hunger: this.needs.hunger, energy: this.needs.energy,
          warmth: this.needs.warmth, health: this.needs.health
        },
        settings: { muted: !!game.settings.muted },
        onboardingDone: !!game.onboardingDone,
        savedAt: Date.now()
      };
    }

    save(game) {
      if (!game || !game.player || !game.profile) return false;
      try {
        const json = JSON.stringify(this.serialize(game));
        window.localStorage.setItem(C.SAVE_KEY, json);
        this.storageUnavailable = false;
        return true;
      } catch (e) {
        this.storageUnavailable = true;
        if (game.ui && game.ui.showStorageBanner) game.ui.showStorageBanner();
        return false;
      }
    }

    hasSave() {
      try {
        return !!window.localStorage.getItem(C.SAVE_KEY);
      } catch (e) {
        this.storageUnavailable = true;
        return false;
      }
    }

    loadSave() {
      try {
        const raw = window.localStorage.getItem(C.SAVE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object') return null;
        return data;
      } catch (e) {
        return null;
      }
    }

    deleteSave() {
      try { window.localStorage.removeItem(C.SAVE_KEY); } catch (e) { /* ignore */ }
    }
  }

  R.Systems = Systems;
  R.createProfile = createProfile;
  R.normalizeProfile = normalizeProfile;
})();
