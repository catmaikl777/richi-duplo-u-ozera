// input.js — единый обработчик pointer-событий: полёт за пальцем, тап-подбор, свайпы, ПКМ/клавиатура
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;

  let _raycaster = null, _plane = null, _hit = null, _proj = null;

  class Input {
    constructor(game, canvas) {
      this.game = game;
      this.canvas = canvas;
      if (!_raycaster) {
        _raycaster = new THREE.Raycaster();
        _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        _hit = new THREE.Vector3();
        _proj = new THREE.Vector3();
      }
      this.raycaster = _raycaster;
      this.plane = _plane;
      this.pointerId = null;
      this.downX = 0; this.downY = 0; this.lastX = 0; this.lastY = 0;
      this.downTime = 0; this.lastMoveTime = 0;
      this.moved = false;
      this.dragStarted = false;
      this.gesture = null;

      this.bind();
    }

    bind() {
      const self = this;
      const canvas = this.canvas;

      // первый жест в любом месте: звук + погружение
      window.addEventListener('pointerdown', function () {
        const g = self.game;
        if (g.audio) g.audio.unlock();
        if (g.state === 'playing') R.Mobile.requestImmersive();
      }, { capture: true, passive: true });

      canvas.addEventListener('pointerdown', function (e) { self.onPointerDown(e); }, { passive: false });
      canvas.addEventListener('pointermove', function (e) { self.onPointerMove(e); }, { passive: false });
      canvas.addEventListener('pointerup', function (e) { self.onPointerUp(e); }, { passive: false });
      canvas.addEventListener('pointercancel', function (e) { self.onPointerCancel(e); }, { passive: false });
      canvas.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'mouse' && self.pointerId === e.pointerId) self.onPointerUp(e);
      });
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // ПКМ = «Эхо»
      canvas.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button === 2) {
          e.preventDefault();
          if (self.game.state === 'playing' && !self.game.hollowOpen) self.game.actions.echo();
        }
      });

      // Клавиатура (десктоп-фолбэк)
      window.addEventListener('keydown', function (e) {
        const g = self.game;
        if (!g || !g.player) return;
        if (e.code === 'Escape') {
          if (g.state === 'playing') {
            if (g.hollowOpen) g.actions.closeHollow();
            else if (!g.systems.sleeping) g.actions.pause();
          } else if (g.state === 'paused') {
            g.actions.resume();
          }
          return;
        }
        if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
        if (e.code === 'Space') { e.preventDefault(); g.actions.dash(); }
        else if (e.code === 'KeyE') { e.preventDefault(); g.actions.openHollow(); }
      });
    }

    screenToWorldTarget(clientX, clientY) {
      const g = this.game;
      if (!g.player || !g.renderer) return null;
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera({ x: nx, y: ny }, g.renderer.camera);
      this.plane.constant = -g.player.pos.y;
      const hit = this.raycaster.ray.intersectPlane(this.plane, _hit);
      if (!hit) return null;
      // ограничим дальность цели, чтобы палец у горизонта не уводил Ричи бесконечно
      const p = g.player.pos;
      let dx = hit.x - p.x, dz = hit.z - p.z;
      const d = Math.hypot(dx, dz);
      const maxD = 26;
      if (d > maxD) { dx = dx / d * maxD; dz = dz / d * maxD; }
      return { x: p.x + dx, z: p.z + dz };
    }

    projectToScreen(x, y, z) {
      const cam = this.game.renderer.camera;
      _proj.set(x, y, z).project(cam);
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: rect.left + (_proj.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-_proj.y * 0.5 + 0.5) * rect.height
      };
    }

    onPointerDown(e) {
      const g = this.game;
      if (e.pointerType === 'mouse' && e.button === 2) return;
      if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
      if (this.pointerId !== null) return;

      this.pointerId = e.pointerId;
      this.downX = this.lastX = e.clientX;
      this.downY = this.lastY = e.clientY;
      this.downTime = this.lastMoveTime = performance.now();
      this.moved = false;
      this.dragStarted = false;
      this.gesture = null;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const t = this.screenToWorldTarget(e.clientX, e.clientY);
      if (t) g.player.setTarget(t.x, t.z);
    }

    onPointerMove(e) {
      const g = this.game;
      if (e.pointerId !== this.pointerId) return;
      if (g.state !== 'playing' || g.hollowOpen || g.systems.sleeping) return;
      const now = performance.now();
      const dt = Math.max(1, now - this.lastMoveTime);
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      const totalDx = e.clientX - this.downX, totalDy = e.clientY - this.downY;
      const totalDist = Math.hypot(totalDx, totalDy);
      const speed = Math.hypot(dx, dy) / dt; // px/ms
      this.lastX = e.clientX; this.lastY = e.clientY; this.lastMoveTime = now;
      if (totalDist > 12) this.moved = true;

      if (!this.gesture) {
        // 1) Свайп вверх = «Эхо»
        if (totalDist > 65 && now - this.downTime < 380 && Math.abs(totalDy) > Math.abs(totalDx) * 1.6 && totalDy < -65) {
          this.gesture = 'echo';
          g.player.clearTarget();
          g.actions.echo();
        } else if (this.dragStarted && Math.hypot(dx, dy) > 42 && speed > 0.9) {
          // 2) Быстрый свайп вперёд во время полёта = «Рывок»
          this.gesture = 'dash';
          const ang = Math.atan2(dx, -dy);
          g.player.clearTarget();
          g.actions.dash(Math.sin(ang), -Math.cos(ang));
        } else if (totalDist > 16) {
          this.dragStarted = true;
        }
      }
      if (this.gesture) return;

      const t = this.screenToWorldTarget(e.clientX, e.clientY);
      if (t) g.player.setTarget(t.x, t.z);
    }

    onPointerUp(e) {
      const g = this.game;
      if (e.pointerId !== this.pointerId) return;
      const now = performance.now();
      const dur = now - this.downTime;
      const totalDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      this.pointerId = null;
      if (g.player) g.player.clearTarget();
      if (g.state === 'playing' && !this.gesture && !this.moved && dur < 340 && !g.hollowOpen && !g.systems.sleeping) {
        this.handleTap(e.clientX, e.clientY);
      }
      if (g.state === 'paused') g.save();
      this.gesture = null;
      this.moved = false;
      this.dragStarted = false;
    }

    onPointerCancel(e) {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      if (this.game.player) this.game.player.clearTarget();
      this.gesture = null;
      this.moved = false;
      this.dragStarted = false;
    }

    handleTap(clientX, clientY) {
      const g = this.game;
      const t = this.screenToWorldTarget(clientX, clientY);
      if (!t) return;
      const p = g.player.pos;
      const res = g.world.findNearestResource(t.x, t.z, 1.9);
      if (res) {
        const item = C.ITEMS[res.item];
        const dPlayer = Math.hypot(res.x - p.x, res.z - p.z);
        if (dPlayer <= C.PLAYER.PICKUP_RADIUS) {
          g.tryPickup(res);
        } else {
          const s = this.projectToScreen(res.x, g.world.surfaceAt(res.x, res.z) + 0.45, res.z);
          g.ui.showTooltip(s.x, s.y, item.name + ' — подлетите ближе');
        }
        return;
      }
      const poi = g.world.findNearestPoi(t.x, t.z, 3.2);
      if (poi) {
        const s = this.projectToScreen(poi.x, g.world.surfaceAt(poi.x, poi.z) + 1.2, poi.z);
        g.ui.showTooltip(s.x, s.y, poi.type.name);
        return;
      }
      // тултип-подсказка про дупло
      if (Math.hypot(t.x - C.WORLD.TREE.x, t.z - C.WORLD.TREE.z) < 3.5) {
        const s = this.projectToScreen(C.WORLD.TREE.x, g.world.surfaceAt(0, 0) + 2.4, C.WORLD.TREE.z);
        g.ui.showTooltip(s.x, s.y, 'Дупло — нажмите кнопку «ДУПЛО»');
      }
    }
  }

  R.Input = Input;
})();
