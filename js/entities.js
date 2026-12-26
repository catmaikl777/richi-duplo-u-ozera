// entities.js — игрок Ричи: полёт за пальцем, инерция, рывок, «Эхо», анимация
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const P = C.PLAYER;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  class Player {
    constructor(game, scene) {
      this.game = game;
      this.scene = scene;
      this.pos = new THREE.Vector3(C.WORLD.START_X, 2, C.WORLD.START_Z);
      this.vel = new THREE.Vector3();
      this.target = null;
      this.speed = 0;
      this.yaw = Math.PI;
      this.dashCooldown = 0;
      this.dashTime = 0;
      this.echoCooldown = 0;
      this.echoNoise = 0;
      this.echoFx = 0;
      this.invuln = 0;
      this.resting = false;

      this.model = R.Models.createRichie();
      scene.add(this.model);

      // Светлячок Ричи — один из двух разрешённых PointLight
      this.light = new THREE.PointLight(0xfff2a0, 0, 7, 2);
      this.light.position.set(0, 0.5, 0.35);
      this.model.add(this.light);

      this.echoRing = R.Models.createEchoRing();
      scene.add(this.echoRing);
    }

    reset(x, z) {
      const y = this.game.world.surfaceAt(x, z) + C.WORLD.FLIGHT_HEIGHT;
      this.pos.set(x, y, z);
      this.vel.set(0, 0, 0);
      this.target = null;
      this.speed = 0;
      this.yaw = Math.PI;
      this.dashCooldown = 0;
      this.dashTime = 0;
      this.echoCooldown = 0;
      this.echoNoise = 0;
      this.echoFx = 0;
      this.invuln = 0;
      this.model.visible = true;
      this.model.position.copy(this.pos);
      this.model.rotation.set(0, this.yaw, 0);
      this.echoRing.visible = false;
      this.echoRing.material.opacity = 0;
    }

    setTarget(x, z) {
      if (!this.target) this.target = { x: x, z: z };
      else { this.target.x = x; this.target.z = z; }
    }

    clearTarget() {
      this.target = null;
    }

    dash(dirX, dirZ) {
      const game = this.game;
      if (this.dashCooldown > 0 || game.systems.sleeping) return false;
      if (game.needs.energy < P.DASH_COST) {
        game.ui.toast('Мало энергии для рывка', 'warn');
        return false;
      }
      let len = Math.hypot(dirX, dirZ);
      if (!len || len < 0.001) {
        if (Math.hypot(this.vel.x, this.vel.z) > 0.25) {
          dirX = this.vel.x; dirZ = this.vel.z; len = Math.hypot(dirX, dirZ);
        } else {
          dirX = Math.sin(this.yaw); dirZ = Math.cos(this.yaw); len = 1;
        }
      }
      dirX /= len; dirZ /= len;
      const tired = game.needs.energy <= 0.5;
      const base = tired ? P.MAX_SPEED_TIRED : P.MAX_SPEED;
      this.vel.x = dirX * (base + 5.6);
      this.vel.z = dirZ * (base + 5.6);
      this.dashTime = 0.45;
      this.dashCooldown = P.DASH_COOLDOWN;
      game.needs.energy = Math.max(0, game.needs.energy - P.DASH_COST);
      game.audio.play('dash');
      R.Mobile.vibrate(12);
      return true;
    }

    echo() {
      const game = this.game;
      if (this.echoCooldown > 0 || game.systems.sleeping) return false;
      const cd = P.ECHO_COOLDOWN * (game.profile.upgrades.windChime ? 0.8 : 1);
      this.echoCooldown = cd;
      this.echoNoise = 3.0;
      if (game.ai) game.ai.echo();
      this.echoFx = 0.7;
      this.echoRing.visible = true;
      this.echoRing.position.set(this.pos.x, this.pos.y - 0.6, this.pos.z);
      this.echoRing.scale.setScalar(1);
      this.echoRing.material.opacity = 0.8;
      game.audio.play('echo');
      R.Mobile.vibrate(15);
      return true;
    }

    update(dt, game) {
      const sys = game.systems;
      const sleeping = sys.sleeping;
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.echoCooldown = Math.max(0, this.echoCooldown - dt);
      this.echoNoise = Math.max(0, this.echoNoise - dt);
      this.invuln = Math.max(0, this.invuln - dt);

      const pos = this.pos, vel = this.vel;
      const needs = game.needs;
      const tired = needs.energy <= 0.5;
      const maxSpeed = tired ? P.MAX_SPEED_TIRED : P.MAX_SPEED;

      if (sleeping) {
        // во сне Ричи сидит в дупле
        this.target = null;
        vel.set(0, 0, 0);
        this.speed = 0;
      } else {
        let dist = 0;
        if (this.target) {
          const dx = this.target.x - pos.x, dz = this.target.z - pos.z;
          dist = Math.hypot(dx, dz);
          if (dist < P.ARRIVE_RADIUS) {
            this.target = null;
          } else {
            const inv = 1 / dist;
            vel.x += dx * inv * P.ACCEL * dt;
            vel.z += dz * inv * P.ACCEL * dt;
          }
        }
        // сопротивление среды
        const drag = this.dashTime > 0 ? 1.1 : (this.target ? 0.9 : P.DRAG);
        const damp = Math.exp(-drag * dt);
        vel.x *= damp; vel.z *= damp;

        const sp = Math.hypot(vel.x, vel.z);
        if (this.dashTime > 0) {
          this.dashTime = Math.max(0, this.dashTime - dt);
          const cap = maxSpeed + 6;
          if (sp > cap) { vel.x = vel.x / sp * cap; vel.z = vel.z / sp * cap; }
        } else if (sp > maxSpeed) {
          vel.x = vel.x / sp * maxSpeed;
          vel.z = vel.z / sp * maxSpeed;
        }
        pos.x += vel.x * dt;
        pos.z += vel.z * dt;
        this.speed = Math.hypot(vel.x, vel.z);
      }

      // Высота полёта над поверхностью
      const surface = game.world.surfaceAt(pos.x, pos.z);
      const t = game.timeSec;
      const bob = Math.sin(t * 2.4) * 0.05 + (this.speed > 0.8 ? Math.sin(t * 9) * 0.03 : 0);
      const targetY = surface + C.WORLD.FLIGHT_HEIGHT + bob;
      pos.y += (targetY - pos.y) * Math.min(1, dt * 6);

      // Отдых у дупла
      const dTree = Math.hypot(pos.x - C.WORLD.TREE.x, pos.z - C.WORLD.TREE.z);
      this.resting = dTree < P.NEAR_HOLLOW && this.speed < 0.5 && !sleeping;

      // ------- Визуал -------
      this.model.visible = !sleeping;
      if (!sleeping) {
        let wantYaw = this.yaw;
        if (this.speed > 0.35) wantYaw = Math.atan2(vel.x, vel.z);
        else if (this.target) wantYaw = Math.atan2(this.target.x - pos.x, this.target.z - pos.z);
        // плавный поворот по кратчайшей дуге
        let diff = wantYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += clamp(diff, -8 * dt, 8 * dt);

        this.model.position.copy(pos);
        this.model.rotation.y = this.yaw;
        const lean = Math.min(0.32, this.speed * 0.055);
        this.model.rotation.x = lerp(this.model.rotation.x, lean, Math.min(1, dt * 8));
        this.model.rotation.z = lerp(this.model.rotation.z, clamp(-diff * 0.6, -0.3, 0.3), Math.min(1, dt * 8));

        const ud = this.model.userData;
        const flapSpeed = this.speed > 0.5 ? 17 : 6;
        const flapAmp = this.speed > 0.5 ? 0.62 : 0.26;
        const a = 0.16 + flapAmp * Math.sin(t * flapSpeed);
        if (ud.wingL) ud.wingL.rotation.z = a;
        if (ud.wingR) ud.wingR.rotation.z = -a;
        if (ud.tail) ud.tail.rotation.x = -Math.PI / 2 + Math.sin(t * 3) * 0.08;
      }

      // Кольцо «Эха»
      if (this.echoFx > 0) {
        this.echoFx = Math.max(0, this.echoFx - dt);
        const k = 1 - this.echoFx / 0.7;
        const sc = 1 + k * (P.ECHO_RADIUS / 0.75);
        this.echoRing.scale.setScalar(sc);
        this.echoRing.material.opacity = (1 - k) * 0.8;
        if (this.echoFx <= 0) this.echoRing.visible = false;
      }
    }
  }

  R.Player = Player;
})();
