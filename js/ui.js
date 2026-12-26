// ui.js — HUD, стартовый экран, оверлей дупла (4 вкладки), пауза, подсказки, баннеры, тосты
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;

  class UI {
    constructor(game) {
      this.game = game;
      this.el = {};
      this.tab = 'storage';
      this.menuOpen = false;
      this.tooltipTimer = null;
      this.bannerTimer = null;
      this.onboardingQueue = [];
      this.onboardingIdx = 0;
      this.onboardingTimer = null;
      this._hudTimer = 0;
      this.storageBannerShown = false;
      this.confirmNewTimer = null;
      this.confirmNewActive = false;
    }

    init() {
      const ids = [
        'hud', 'btn-pause', 'bar-hunger', 'bar-energy', 'bar-warmth', 'bar-health', 'carry-badge',
        'status-day', 'status-time', 'status-season', 'status-weather',
        'btn-echo', 'btn-dash', 'btn-hollow', 'cd-echo', 'cd-dash',
        'banner', 'toasts', 'tooltip', 'onboarding', 'onboarding-text',
        'damage-flash', 'sleep-fade',
        'screen-loading', 'loading-fill', 'loading-text',
        'screen-start', 'btn-continue', 'btn-new', 'btn-mute-start',
        'overlay-hollow', 'hollow-content', 'btn-hollow-close', 'btn-sleep',
        'overlay-pause', 'btn-resume', 'btn-mute-pause', 'btn-new-pause'
      ];
      for (let i = 0; i < ids.length; i++) this.el[ids[i]] = document.getElementById(ids[i]);

      const self = this;
      const g = this.game;
      const press = function (id, fn) {
        const el = self.el[id];
        if (!el) return;
        el.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          fn();
        });
      };

      press('btn-pause', function () { g.actions.pause(); });
      press('btn-echo', function () { g.actions.echo(); });
      press('btn-dash', function () { g.actions.dash(); });
      press('btn-hollow', function () { g.actions.openHollow(); });
      press('btn-continue', function () { g.actions.continueGame(); });
      press('btn-new', function () { g.actions.requestNewGame(); });
      press('btn-new-pause', function () { g.actions.requestNewGame(); });
      press('btn-mute-start', function () { g.actions.toggleMute(); });
      press('btn-mute-pause', function () { g.actions.toggleMute(); });
      press('btn-hollow-close', function () { g.actions.closeHollow(); });
      press('btn-sleep', function () { g.actions.sleep(); });
      press('btn-resume', function () { g.actions.resume(); });

      const tabBtns = document.querySelectorAll('.tab-btn');
      for (let i = 0; i < tabBtns.length; i++) {
        const btn = tabBtns[i];
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          self.tab = btn.getAttribute('data-tab') || 'storage';
          self._syncTabs();
          self.refreshHollowContent();
          const c = self.el['hollow-content'];
          if (c) c.scrollTop = 0;
          g.audio.play('ui');
        });
      }

      if (this.el['hollow-content']) {
        this.el['hollow-content'].addEventListener('click', function (e) {
          const t = e.target;
          const btn = t && t.closest ? t.closest('.craft-btn') : null;
          if (!btn || btn.disabled) return;
          const recipeId = btn.getAttribute('data-recipe');
          const res = g.systems.craft(recipeId);
          if (res && !res.ok) self.toast(res.msg, 'warn');
          self.refreshHollowContent();
          self.updateHUD(g);
        });
      }

      if (this.el['overlay-hollow']) {
        this.el['overlay-hollow'].addEventListener('click', function (e) {
          if (e.target === self.el['overlay-hollow']) g.actions.closeHollow();
        });
      }
      if (this.el['overlay-pause']) {
        this.el['overlay-pause'].addEventListener('click', function (e) {
          if (e.target === self.el['overlay-pause']) g.actions.resume();
        });
      }

      // Плашка «поверните телефон горизонтально» создаётся динамически
      let rh = document.getElementById('rotate-hint');
      if (!rh) {
        rh = document.createElement('div');
        rh.id = 'rotate-hint';
        rh.textContent = 'Поверните телефон горизонтально';
        document.body.appendChild(rh);
      }
    }

    // ---------- Загрузка и старт ----------
    showLoading(progress, text) {
      const fill = this.el['loading-fill'];
      if (fill) fill.style.width = Math.round(Math.max(0, Math.min(1, progress)) * 100) + '%';
      if (text && this.el['loading-text']) this.el['loading-text'].textContent = text;
    }

    showStart(hasSave) {
      if (this.el['screen-loading']) this.el['screen-loading'].classList.add('hidden');
      if (this.el['screen-start']) this.el['screen-start'].classList.remove('hidden');
      if (this.el['btn-continue']) this.el['btn-continue'].classList.toggle('hidden', !hasSave);
      this.updateMuteButtons();
      this.menuOpen = true;
    }

    closeStart() {
      if (this.el['screen-start']) this.el['screen-start'].classList.add('hidden');
      this.menuOpen = false;
    }

    showHUD(show) {
      if (this.el['hud']) this.el['hud'].classList.toggle('hidden', !show);
    }

    updateMuteButtons() {
      const txt = 'ЗВУК: ' + (this.game.settings.muted ? 'ВЫКЛ' : 'ВКЛ');
      if (this.el['btn-mute-start']) this.el['btn-mute-start'].textContent = txt;
      if (this.el['btn-mute-pause']) this.el['btn-mute-pause'].textContent = txt;
    }

    // ---------- HUD ----------
    _setBar(id, value) {
      const bar = document.getElementById(id);
      if (!bar) return;
      const v = Math.max(0, Math.min(100, value));
      bar.style.width = v + '%';
      const need = bar.parentElement && bar.parentElement.parentElement;
      if (need) need.classList.toggle('low', v < 25);
    }

    _carryTotal(prof) {
      let total = 0;
      for (const k in prof.carry) total += prof.carry[k] || 0;
      return total;
    }

    updateHUD(game) {
      if (!game.systems || !game.profile) return;
      const n = game.systems.needs;
      this._setBar('bar-hunger', n.hunger);
      this._setBar('bar-energy', n.energy);
      this._setBar('bar-warmth', n.warmth);
      this._setBar('bar-health', n.health);

      const prof = game.profile;
      if (this.el['carry-badge']) {
        this.el['carry-badge'].textContent = 'В клюве: ' + this._carryTotal(prof) + ' / ' + game.getCarryCapacity();
      }
      const sys = game.systems;
      if (this.el['status-day']) this.el['status-day'].textContent = 'День ' + ((prof.nights || 0) + 1);
      if (this.el['status-time']) this.el['status-time'].textContent = sys.clockText();
      if (this.el['status-season']) this.el['status-season'].textContent = sys.season.name;
      if (this.el['status-weather']) this.el['status-weather'].textContent = sys.weather.name;
      if (this.el['btn-hollow']) this.el['btn-hollow'].classList.toggle('near', game.isNearHollow() && !game.hollowOpen);
    }

    updateHUDThrottled(game) {
      this._hudTimer -= 1 / 60;
      if (this._hudTimer <= 0) {
        this._hudTimer = 0.12;
        this.updateHUD(game);
      }
    }

    updateCooldowns(game) {
      const p = game.player;
      if (!p) return;
      const echoMax = C.PLAYER.ECHO_COOLDOWN * (game.profile.upgrades.windChime ? 0.8 : 1);
      if (this.el['cd-echo']) this.el['cd-echo'].style.height = Math.round(Math.min(1, p.echoCooldown / echoMax) * 100) + '%';
      if (this.el['cd-dash']) this.el['cd-dash'].style.height = Math.round(Math.min(1, p.dashCooldown / C.PLAYER.DASH_COOLDOWN) * 100) + '%';
    }

    // ---------- Баннеры, тосты, тултип ----------
    banner(text, ms) {
      const el = this.el['banner'];
      if (!el) return;
      el.textContent = text;
      el.classList.remove('hidden');
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 3000);
    }

    toast(text, kind) {
      const box = this.el['toasts'];
      if (!box) return;
      const d = document.createElement('div');
      d.className = 'toast' + (kind ? ' ' + kind : '');
      d.textContent = text;
      box.appendChild(d);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 3800);
    }

    showTooltip(x, y, text) {
      const el = this.el['tooltip'];
      if (!el) return;
      el.textContent = text;
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';
      el.classList.remove('hidden');
      clearTimeout(this.tooltipTimer);
      this.tooltipTimer = setTimeout(() => this.hideTooltip(), 2000);
    }

    hideTooltip() {
      if (this.el['tooltip']) this.el['tooltip'].classList.add('hidden');
    }

    // ---------- Онбординг ----------
    showOnboarding(texts) {
      this.hideOnboarding();
      this.onboardingQueue = texts.slice();
      this.onboardingIdx = 0;
      this._showOnboardingStep();
    }

    _showOnboardingStep() {
      const box = this.el['onboarding'];
      const txt = this.el['onboarding-text'];
      if (!box || !txt) return;
      if (this.onboardingIdx >= this.onboardingQueue.length) {
        box.classList.add('hidden');
        if (this.game.onOnboardingDone) this.game.onOnboardingDone();
        return;
      }
      txt.textContent = this.onboardingQueue[this.onboardingIdx];
      box.classList.remove('hidden');
      clearTimeout(this.onboardingTimer);
      this.onboardingTimer = setTimeout(() => {
        this.onboardingIdx++;
        this._showOnboardingStep();
      }, 4200);
    }

    hideOnboarding() {
      clearTimeout(this.onboardingTimer);
      this.onboardingQueue = [];
      this.onboardingIdx = 0;
      if (this.el['onboarding']) this.el['onboarding'].classList.add('hidden');
    }

    // ---------- Эффекты ----------
    flashDamage() {
      const el = this.el['damage-flash'];
      if (!el) return;
      el.classList.add('show');
      setTimeout(function () { el.classList.remove('show'); }, 70);
    }

    showSleep(show) {
      const el = this.el['sleep-fade'];
      if (!el) return;
      if (show) {
        el.textContent = 'Сон в дупле...';
        el.classList.add('show');
      } else {
        el.classList.remove('show');
      }
    }

    showStorageBanner() {
      if (this.storageBannerShown) return;
      this.storageBannerShown = true;
      this.banner('Сохранение недоступно: игра продолжается без записи', 4500);
    }

    // ---------- Пауза ----------
    openPause() {
      if (this.el['overlay-pause']) this.el['overlay-pause'].classList.remove('hidden');
      this.menuOpen = true;
      this.updateMuteButtons();
    }

    closePause() {
      if (this.el['overlay-pause']) this.el['overlay-pause'].classList.add('hidden');
      this.menuOpen = this.isHollowOpen();
    }

    isPauseOpen() {
      return this.el['overlay-pause'] && !this.el['overlay-pause'].classList.contains('hidden');
    }

    isHollowOpen() {
      return this.el['overlay-hollow'] && !this.el['overlay-hollow'].classList.contains('hidden');
    }

    isMenuOpen() { return this.menuOpen; }

    setNewGameConfirm(active) {
      this.confirmNewActive = active;
      const b1 = this.el['btn-new'];
      const b2 = this.el['btn-new-pause'];
      if (b1) b1.textContent = active ? 'ТОЧНО? НАЖМИТЕ ЕЩЁ РАЗ' : 'НОВАЯ ИГРА';
      if (b2) b2.textContent = active ? 'ТОЧНО НАЧАТЬ ЗАНОВО?' : 'НОВАЯ ИГРА';
      clearTimeout(this.confirmNewTimer);
      if (active) {
        this.confirmNewTimer = setTimeout(() => {
          this.confirmNewActive = false;
          if (b1) b1.textContent = 'НОВАЯ ИГРА';
          if (b2) b2.textContent = 'НОВАЯ ИГРА';
        }, 3500);
      }
    }

    // ---------- Оверлей дупла ----------
    openHollow() {
      if (this.el['overlay-hollow']) this.el['overlay-hollow'].classList.remove('hidden');
      this.menuOpen = true;
      this.tab = 'storage';
      this._syncTabs();
      this.updateSleepButton();
      this.refreshHollowContent();
      const c = this.el['hollow-content'];
      if (c) c.scrollTop = 0;
    }

    closeHollow() {
      if (this.el['overlay-hollow']) this.el['overlay-hollow'].classList.add('hidden');
      this.menuOpen = this.isPauseOpen();
    }

    _syncTabs() {
      const btns = document.querySelectorAll('.tab-btn');
      for (let i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-tab') === this.tab);
      }
    }

    updateSleepButton() {
      const btn = this.el['btn-sleep'];
      if (!btn || !this.game.systems) return;
      const sys = this.game.systems;
      if (sys.phase === 'night') {
        const c = sys.canSleep();
        btn.disabled = !c.ok;
        btn.textContent = c.ok ? 'СПАТЬ ДО УТРА' : 'СПАТЬ (ПОДЛЕТИТЕ К ДУПЛУ)';
      } else {
        btn.disabled = true;
        btn.textContent = 'СПАТЬ (ТОЛЬКО НОЧЬЮ)';
      }
    }

    refreshHollowContent() {
      const box = this.el['hollow-content'];
      if (!box || !this.game.profile || !this.game.systems) return;
      this.updateSleepButton();
      const prof = this.game.profile;
      const sys = this.game.systems;
      if (this.tab === 'storage') box.innerHTML = this._buildStorage(prof, sys);
      else if (this.tab === 'craft') box.innerHTML = this._buildCraft(prof, sys);
      else if (this.tab === 'interior') box.innerHTML = this._buildInterior(prof);
      else box.innerHTML = this._buildInfo(prof, sys);
    }

    _buildStorage(prof, sys) {
      let h = '';
      const total = sys.foodTotal(prof), cap = sys.foodCapacity(prof);
      h += '<div class="section-title">ЕДА В КЛАДОВОЙ (' + total + ' / ' + cap + ')</div>';
      h += '<div class="capacity-bar"><i style="width:' + Math.min(100, Math.round(total / Math.max(1, cap) * 100)) + '%"></i></div>';
      let anyFood = false;
      h += '<div class="storage-grid">';
      for (let i = 0; i < C.FOOD_ORDER.length; i++) {
        const type = C.FOOD_ORDER[i];
        const cnt = prof.storage[type] || 0;
        if (cnt > 0) {
          anyFood = true;
          h += '<div class="storage-item">' + C.ITEMS[type].name + ': <span class="gold">' + cnt + '</span></div>';
        }
      }
      h += '</div>';
      if (!anyFood) h += '<div class="muted">Пусто. Собирайте ягоды, семечки и жуков или готовьте сушёные ягоды в «Крафте».</div>';
      h += '<div class="muted" style="margin-top:6px">Свежая еда портится: −1 шт. каждые ' + Math.round(C.NEEDS.SPOIL_INTERVAL / 60) + ' мин. Сушёные ягоды хранятся вечно. Авто-еда включается при голоде ниже ' + C.NEEDS.HUNGER_AUTO_EAT + '.</div>';

      h += '<div class="section-title">МАТЕРИАЛЫ</div>';
      let anyMat = false;
      h += '<div class="storage-grid">';
      for (let i = 0; i < C.ITEM_ORDER.length; i++) {
        const type = C.ITEM_ORDER[i];
        if (C.ITEMS[type].food) continue;
        const cnt = prof.storage[type] || 0;
        if (cnt > 0) {
          anyMat = true;
          h += '<div class="storage-item">' + C.ITEMS[type].name + ': <span class="cyan">' + cnt + '</span></div>';
        }
      }
      h += '</div>';
      if (!anyMat) h += '<div class="muted">Материалов пока нет.</div>';

      h += '<div class="section-title">ЛОВУШКИ И ЗАЩИТА</div>';
      h += '<div class="row"><span>Ловушки у входа</span><span class="gold">' + (prof.items.traps || 0) + ' шт.</span></div>';
      h += '<div class="row"><span>Сигнальная нить</span><span>' + (prof.upgrades.signalThread ? '<span class="ok">установлена</span>' : '<span class="muted">нет</span>') + '</span></div>';
      h += '<div class="row"><span>Дождевой навес</span><span>' + (prof.upgrades.rainCanopy ? '<span class="ok">есть</span>' : '<span class="muted">нет</span>') + '</span></div>';
      h += '<div class="row"><span>Снежный щит</span><span>' + (prof.upgrades.snowShield ? '<span class="ok">есть</span>' : '<span class="muted">нет</span>') + '</span></div>';

      let carryHtml = '';
      let carryTotal = 0;
      for (const type in prof.carry) {
        const cnt = prof.carry[type] || 0;
        if (cnt > 0) {
          carryTotal += cnt;
          carryHtml += '<span>' + C.ITEMS[type].name + ': ' + cnt + '</span>';
        }
      }
      h += '<div class="section-title">В КЛЮВЕ (' + carryTotal + ' / ' + this.game.getCarryCapacity() + ')</div>';
      if (carryTotal) h += '<div class="craft-cost">' + carryHtml + '</div>';
      else h += '<div class="muted">Клюв пуст. Подлетите к дуплу — добыча сама уберётся в кладовую.</div>';
      return h;
    }

    _buildCraft(prof, sys) {
      let h = '<div class="muted" style="margin-bottom:6px">Кнопка «Создать» активна, когда в кладовой хватает материалов. Рецепты видны всегда — красным отмечена нехватка.</div>';
      for (let i = 0; i < C.RECIPES.length; i++) {
        const r = C.RECIPES[i];
        const st = sys.getRecipeStatus(r);
        let costHtml = '';
        for (const k in r.cost) {
          const have = prof.storage[k] || 0;
          const need = r.cost[k];
          const ok = have >= need;
          costHtml += '<span class="' + (ok ? 'ok' : 'bad') + '">' + C.ITEMS[k].name + ' ' + have + '/' + need + '</span>';
        }
        let nameExtra = '';
        if (r.upgrade && (r.max || 1) > 1) {
          nameExtra = ' <span class="muted">ур. ' + (prof.upgrades[r.upgrade] || 0) + '/' + r.max + '</span>';
        } else if (r.upgrade && prof.upgrades[r.upgrade]) {
          nameExtra = ' <span class="ok">готово</span>';
        }
        let label = 'СОЗДАТЬ';
        if (st.maxed) label = 'ГОТОВО';
        else if (st.full) label = 'ПОЛНО';
        const disabled = (st.maxed || !st.can) ? ' disabled' : '';
        h += '<div class="craft-card">' +
          '<div class="craft-info">' +
            '<div class="craft-name">' + r.name + nameExtra + '</div>' +
            '<div class="craft-desc">' + r.desc + '</div>' +
            '<div class="craft-cost">' + costHtml + '</div>' +
          '</div>' +
          '<button class="ui-btn small craft-btn" data-recipe="' + r.id + '"' + disabled + '>' + label + '</button>' +
        '</div>';
      }
      return h;
    }

    _buildInterior(prof) {
      const rdesc = {};
      for (let i = 0; i < C.RECIPES.length; i++) {
        if (C.RECIPES[i].upgrade) rdesc[C.RECIPES[i].upgrade] = C.RECIPES[i].desc;
      }
      let h = '<div class="section-title">УСТРОЙСТВО ДУПЛА</div>';
      for (const key in C.UPGRADES) {
        if (key === 'traps') continue;
        const meta = C.UPGRADES[key];
        const lvl = prof.upgrades[key] || 0;
        let dots = '';
        if (meta.max > 1) {
          dots = ' ';
          for (let i = 0; i < meta.max; i++) dots += (i < lvl ? '●' : '○');
        }
        h += '<div class="row"><span>' + meta.name + dots +
          '<div class="muted">' + (rdesc[key] || '') + '</div></span>' +
          '<span class="' + (lvl > 0 ? 'ok' : 'muted') + '">' + (lvl > 0 ? 'ур. ' + lvl + '/' + meta.max : 'не построено') + '</span></div>';
      }
      h += '<div class="muted" style="margin-top:8px">Все апгрейды создаются во вкладке «Крафт» и сразу появляются на 3D-модели дупла.</div>';
      return h;
    }

    _buildInfo(prof, sys) {
      const best = Math.max(prof.nights || 0, prof.stats.bestNights || 0);
      let h = '<div class="section-title">ЖИЗНЬ В ДУПЛЕ</div>';
      h += '<div class="row"><span>Пережито ночей</span><span class="gold">' + (prof.nights || 0) + '</span></div>';
      h += '<div class="row"><span>Рекорд ночей</span><span>' + best + '</span></div>';
      h += '<div class="row"><span>Пережито зим</span><span>' + (prof.winters || 0) + '</span></div>';
      h += '<div class="row"><span>Сейчас</span><span>' + sys.season.name + ', день ' + ((prof.nights || 0) + 1) + ', ' + sys.clockText() + ' (' + sys.weather.name.toLowerCase() + ')</span></div>';
      h += '<div class="row"><span>Статистика</span><span class="muted">собрано: ' + (prof.stats.collected || 0) +
        ' · блестяшек: ' + (prof.stats.shinies || 0) +
        ' · побегов от ястреба: ' + (prof.stats.hawkEscapes || 0) +
        ' · смертей: ' + (prof.stats.deaths || 0) + '</span></div>';

      const foundTypes = Object.keys(prof.poi.types || {}).length;
      h += '<div class="section-title">КОЛЛЕКЦИЯ МЕСТ (' + foundTypes + ' / ' + C.POI_TYPES.length + ' типов, всего найдено: ' + (prof.poi.discovered || []).length + ')</div>';
      for (let i = 0; i < C.POI_TYPES.length; i++) {
        const t = C.POI_TYPES[i];
        const cnt = prof.poi.types[t.id] || 0;
        h += '<div class="row"><span>' + (cnt > 0 ? '<span class="ok">✓</span> ' : '<span class="muted">·</span> ') + t.name +
          '<div class="muted">' + t.desc + '</div></span>' +
          '<span class="' + (cnt > 0 ? 'cyan' : 'muted') + '">' + (cnt > 0 ? 'найдено: ' + cnt : 'не найдено') + '</span></div>';
      }

      let got = 0;
      for (const k in prof.achievements) if (prof.achievements[k]) got++;
      h += '<div class="section-title">ДОСТИЖЕНИЯ (' + got + ' / ' + C.ACHIEVEMENTS.length + ')</div>';
      for (let i = 0; i < C.ACHIEVEMENTS.length; i++) {
        const a = C.ACHIEVEMENTS[i];
        const ok = !!prof.achievements[a.id];
        h += '<div class="row"><span>' + (ok ? '<span class="ok">✓</span> ' : '<span class="muted">·</span> ') + a.name +
          '<div class="muted">' + a.desc + '</div></span>' +
          '<span class="' + (ok ? 'gold' : 'muted') + '">' + (ok ? 'получено' : '—') + '</span></div>';
      }
      return h;
    }
  }

  R.UI = UI;
})();
