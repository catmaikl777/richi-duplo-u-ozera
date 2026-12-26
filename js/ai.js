// ai.js — хищники (state machine): ястреб, цапля, щука, куница, сова
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const P = C.PREDATORS;
  const W = C.WORLD;

  function dist2(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

  class AI {
    constructor(game) {
      this.game = game;
      this.enemies = [];
      this.timers = { hawk: 6, owl: 6, heron: 5, marten: 12 };
      this.signalCooldown = 0;
    }

    reset() {
      for (let i = 0; i < this.enemies.length; i++) this.removeModel(this.enemies[i]);
      this.enemies.length = 0;
      this.timers = { hawk: 6, owl: 6, heron: 5, marten: 12 };
      this.signalCooldown = 0;
    }

    removeModel(e) {
      if (e.group && e.group.parent) e.group.parent.remove(e.group);
    }

    has(kind) { return this.enemies.some(e => e.kind === kind); }
    count(kind) { return this.enemies.filter(e => e.kind === kind).length; }

    makeEnemy(kind, group, x, y, z) {
      const e = {
        kind, group,
        pos: new THREE.Vector3(x, y, z),
        state: 'patrol',
        timer: 0,
        angle: 0,
        radius: 10,
        center: { x, z },
        spotted: false,
        distracted: 0,
        cooldown: 0,
        seed: Math.random() * 10,
        hitDone: false,
        counted: false
      };
      group.position.copy(e.pos);
      this.game.scene.add(group);
      this.enemies.push(e);
      return e;
    }

    // ======================================================
    //  Спавн
    // ======================================================
    spawnHawk() {
      const g = this.game;
      const p = g.player.pos;
      const a = Math.random() * Math.PI * 2;
      const r = 15 + Math.random() * 7;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const y = g.world.surfaceAt(p.x, p.z) + 7.5;
      const e = this.makeEnemy('hawk', R.Models.createHawk(), x, y, z);
      e.center = { x: p.x, z: p.z };
      e.radius = 2.6 + Math.random() * 2.2;
      e.angle = a;
      e.baseDetect = P.hawk.detect;
      e.detectNoise = P.hawk.detectNoise;
      e.detectMoving = P.hawk.detectMoving;
      e.detectCamo = P.hawk.detectCamo;
      e.group.rotation.y = -a;
      return e;
    }

    spawnOwl() {
      const g = this.game;
      const p = g.player.pos;
      const a = Math.random() * Math.PI * 2;
      const r = 13 + Math.random() * 6;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const y = g.world.surfaceAt(p.x, p.z) + 6.2;
      const e = this.makeEnemy('owl', R.Models.createOwl(), x, y, z);
      e.center = { x: p.x, z: p.z };
      e.radius = 3.0 + Math.random() * 2.2;
      e.angle = a;
      e.baseDetect = P.owl.detect;
      e.detectNoise = P.owl.detectNoise;
      e.detectMoving = 0;
      e.detectCamo = P.owl.detectCamo;
      e.group.rotation.y = -a;
      return e;
    }

    spawnHeron() {
      const g = this.game;
      const p = g.player.pos;
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 10 + Math.random() * 14;
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        const biome = g.world.biomeAt(x, z);
        if (biome !== 'marsh' && biome !== 'shore') continue;
        if (g.world.isWater(x, z)) continue;
        if (Math.hypot(x, z) < 6) continue;
        const y = g.world.surfaceAt(x, z);
        const e = this.makeEnemy('heron', R.Models.createHeron(), x, y, z);
        e.state = 'idle';
        e.baseDetect = P.heron.detect;
        e.detectNoise = 3;
        e.detectMoving = 1;
        e.detectCamo = 1;
        return e;
      }
      return null;
    }

    spawnPike(hz) {
      const g = this.game;
      const a = Math.random() * Math.PI * 2;
      const rr = Math.min(hz.r * 0.55, 2.2);
      const x = hz.x + Math.cos(a) * rr;
      const z = hz.z + Math.sin(a) * rr;
      const e = this.makeEnemy('pike', R.Models.createPike(), x, W.WATER_LEVEL + 0.03, z);
      e.hazard = hz;
      e.lake = !!hz.lake;
      e.state = 'swim';
      e.hitDone = false;
      return e;
    }

    spawnMarten() {
      const g = this.game;
      const a = Math.random() * Math.PI * 2;
      const r = 19 + Math.random() * 4;
      const x = W.TREE.x + Math.cos(a) * r;
      const z = W.TREE.z + Math.sin(a) * r;
      const y = g.world.surfaceAt(x, z);
      const e = this.makeEnemy('marten', R.Models.createMarten(), x, y, z);
      e.state = 'approach';
      e.timer = 0;
      return e;
    }

    spawnNightRaid() {
      return this.spawnMarten();
    }

    // ======================================================
    //  Вспомогательное
    // ======================================================
    effectiveDetect(e, game) {
      const p = game.player;
      let r = e.baseDetect || 8;
      if (p.echoNoise > 0) r += (e.detectNoise || 0);
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (sp > 1.2) r += (e.detectMoving || 0);
      const dTree = Math.hypot(p.pos.x - W.TREE.x, p.pos.z - W.TREE.z);
      const camo = game.profile.upgrades.camouflage || 0;
      if (dTree < 9 && camo > 0) r -= (e.detectCamo || 0) * camo;
      const biome = game.world.biomeAt(p.pos.x, p.pos.z);
      if (biome === 'marsh' || biome === 'shore') r *= 0.6;
      return Math.max(1.5, r);
    }

    flap(e, t, speed, amp) {
      const ud = e.group.userData;
      if (ud.wingL) {
        const a = 0.15 + amp * Math.sin(t * speed + e.seed);
        ud.wingL.rotation.z = a;
        if (ud.wingR) ud.wingR.rotation.z = -a;
      }
    }

    abortDive(e, game) {
      if (e.spotted && !e.hitDone && !e.counted) {
        e.counted = true;
        if (e.kind === 'hawk') game.registerHawkEscape();
      }
      e.spotted = false;
      e.state = 'return';
      e.timer = 0;
      e.group.rotation.z = 0;
    }

    echo() {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        e.distracted = Math.max(e.distracted || 0, C.PLAYER.ECHO_DISTRACT);
      }
    }

    distractAll(sec) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        e.distracted = Math.max(e.distracted || 0, sec);
      }
    }

    hawkCfg() {
      return {
        patrolSpeed: P.hawk.patrolSpeed, diveSpeed: P.hawk.diveSpeed, diveTime: P.hawk.diveTime,
        hitRadius: P.hawk.hitRadius, damage: P.hawk.damage, alt: 7.5, returnTime: 4.5
      };
    }
    owlCfg() {
      return {
        patrolSpeed: P.owl.patrolSpeed, diveSpeed: P.owl.diveSpeed, diveTime: P.owl.diveTime,
        hitRadius: P.owl.hitRadius, damage: P.owl.damage, alt: 6.2, returnTime: 5.0
      };
    }

    // ======================================================
    //  Спавн по расписанию
    // ======================================================
    trySpawns(dt, game) {
      const sys = game.systems;
      const phase = sys.phase;
      const weather = sys.weatherId;
      for (const k in this.timers) this.timers[k] -= dt;

      if (weather !== 'storm') {
        if (phase === 'day' && this.timers.hawk <= 0 && !this.has('hawk')) {
          this.spawnHawk();
          this.timers.hawk = P.hawk.cooldown + Math.random() * 5;
        }
        if ((phase === 'dusk' || phase === 'night') && this.timers.owl <= 0 && !this.has('owl')) {
          this.spawnOwl();
          this.timers.owl = P.owl.cooldown + Math.random() * 5;
        }
        if ((phase === 'day' || phase === 'dawn' || phase === 'dusk') && this.timers.heron <= 0 && !this.has('heron')) {
          const h = this.spawnHeron();
          this.timers.heron = h ? 14 + Math.random() * 8 : 5;
        }
      }
      if (phase === 'night' && this.timers.marten <= 0 && this.count('marten') === 0) {
        this.spawnMarten();
        this.timers.marten = 22 + Math.random() * 8;
      }
    }

    // ======================================================
    //  Ястреб и сова — общий «воздушный» хищник
    // ======================================================
    updateFlyer(e, dt, game, cfg) {
      const p = game.player;
      const pos = e.pos;
      const t = game.timeSec;
      const distP = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);

      if (e.distracted > 0 && e.state === 'dive') this.abortDive(e, game);

      if (e.state === 'patrol') {
        // патрульный круг следует за игроком
        e.center.x += (p.pos.x - e.center.x) * Math.min(1, dt * 0.5);
        e.center.z += (p.pos.z - e.center.z) * Math.min(1, dt * 0.5);
        e.angle += dt * (cfg.patrolSpeed / Math.max(4, e.radius));
        const tx = e.center.x + Math.cos(e.angle) * e.radius;
        const tz = e.center.z + Math.sin(e.angle) * e.radius;
        pos.x += (tx - pos.x) * Math.min(1, dt * 3.0);
        pos.z += (tz - pos.z) * Math.min(1, dt * 3.0);
        pos.y = game.world.surfaceAt(pos.x, pos.z) + cfg.alt + Math.sin(t * 1.5 + e.seed) * 0.4;
        e.group.rotation.y = -e.angle;
        e.group.rotation.z = Math.sin(t * 2 + e.seed) * 0.12;
        this.flap(e, t, 5.5, 0.45);

        if (e.distracted <= 0) {
          const detect = this.effectiveDetect(e, game);
          if (distP < detect) {
            e.state = 'dive';
            e.timer = 0;
            e.spotted = true;
            e.hitDone = false;
            e.counted = false;
            game.audio.play('alert');
            if (game.player.invuln <= 0) {
              game.ui.toast(e.kind === 'hawk'
                ? 'Ястреб заметил вас! Прячьтесь в камышах или у дупла.'
                : 'Сова пикирует! Уходите к дуплу или в камыши.', 'warn');
            }
          }
        }
        if (distP > 38) return false;
        return true;
      }

      if (e.state === 'dive') {
        e.timer += dt;
        const dx = p.pos.x - pos.x, dy = p.pos.y - pos.y, dz = p.pos.z - pos.z;
        const dist = Math.hypot(dx, dy, dz) || 0.001;
        const dTree = Math.hypot(p.pos.x - W.TREE.x, p.pos.z - W.TREE.z);
        const pBiome = game.world.biomeAt(p.pos.x, p.pos.z);
        const inReeds = (pBiome === 'marsh' || pBiome === 'shore');
        const safeTree = dTree < C.PLAYER.SAFE_HOLLOW;
        const safeReeds = inReeds && e.timer > 0.3;
        if (safeTree || safeReeds || e.timer > cfg.diveTime || e.distracted > 0) {
          this.abortDive(e, game);
          return true;
        }
        pos.x += dx / dist * cfg.diveSpeed * dt;
        pos.y += dy / dist * cfg.diveSpeed * dt;
        pos.z += dz / dist * cfg.diveSpeed * dt;
        e.group.rotation.y = Math.atan2(dx, dz);
        e.group.rotation.z = Math.sin(t * 22) * 0.08;
        this.flap(e, t, 10, 0.32);
        if (dist < cfg.hitRadius && !e.hitDone) {
          e.hitDone = true;
          game.applyHit(cfg.damage, pos, e.kind);
          e.spotted = false;
          e.state = 'return';
          e.timer = 0;
          e.group.rotation.z = 0;
        }
        return true;
      }

      // return — улетает
      e.timer += dt;
      pos.y += dt * 5;
      pos.x += Math.sin(e.angle + 1.2) * dt * 4;
      pos.z += Math.cos(e.angle + 1.2) * dt * 4;
      this.flap(e, t, 8, 0.5);
      return e.timer < cfg.returnTime;
    }

    // ======================================================
    //  Цапля — стоит в камышах, бьёт клювом
    // ======================================================
    updateHeron(e, dt, game) {
      const p = game.player;
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz);
      const phase = game.systems.phase;
      if (phase === 'night') {
        e.timer += dt;
        if (e.timer > 2.5) return false;
      }
      if (dist > 28) return false;
      if (dist < 10) e.group.rotation.y = Math.atan2(dx, dz);
      const neck = e.group.userData.neck;

      if (e.state === 'idle') {
        if (neck) neck.rotation.x = Math.sin(game.timeSec * 1.5 + e.seed) * 0.05;
        if (e.cooldown <= 0 && e.distracted <= 0 && dist < P.heron.detect) {
          e.state = 'windup';
          e.timer = 0;
        }
      } else if (e.state === 'windup') {
        e.timer += dt;
        if (neck) neck.rotation.x = -0.25 + (e.timer / P.heron.windup) * 0.65;
        if (e.timer >= P.heron.windup) {
          e.state = 'strike';
          e.timer = 0;
          if (dist < P.heron.strikeRadius && p.invuln <= 0) {
            game.applyHit(P.heron.damage, e.pos, 'heron');
          }
        }
      } else if (e.state === 'strike') {
        e.timer += dt;
        if (neck) neck.rotation.x = 1.05;
        if (e.timer > 0.25) {
          e.state = 'idle';
          e.cooldown = P.heron.cooldown;
          if (neck) neck.rotation.x = 0;
        }
      }
      return true;
    }

    // ======================================================
    //  Щука — плавает у поверхности и хватает при низком полёте
    // ======================================================
    updatePike(e, dt, game) {
      const p = game.player;
      const hz = e.hazard;
      if (!hz) return false;
      const cx = hz.x, cz = hz.z;
      const pd = dist2(p.pos.x, p.pos.z, cx, cz);
      if (pd > hz.r + 26) return false;

      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      const distP = Math.hypot(dx, dz);
      const waterY = W.WATER_LEVEL;

      // цель — игрок, но не выходя из водоёма
      let tx = p.pos.x, tz = p.pos.z;
      const rx = tx - cx, rz = tz - cz;
      const rr = Math.hypot(rx, rz);
      if (rr > hz.r - 0.3) { tx = cx + rx / rr * (hz.r - 0.3); tz = cz + rz / rr * (hz.r - 0.3); }
      const sdx = tx - e.pos.x, sdz = tz - e.pos.z;
      const sd = Math.hypot(sdx, sdz);
      if (sd > 0.15 && e.state !== 'lunge') {
        e.pos.x += sdx / sd * P.pike.speed * dt;
        e.pos.z += sdz / sd * P.pike.speed * dt;
        e.group.rotation.y = Math.atan2(sdx, sdz);
      }
      e.pos.y = waterY + 0.03;
      const tail = e.group.userData.tail;
      if (tail) tail.rotation.y = Math.sin(game.timeSec * 8 + e.seed) * 0.5;

      const overWater = pd < hz.r + 0.25;
      const alt = p.pos.y - waterY;

      if (e.state === 'lunge') {
        e.timer += dt;
        e.pos.y = waterY + 0.3 + Math.sin(Math.min(1, e.timer / 0.3) * Math.PI) * 0.55;
        if (e.timer >= 0.18 && !e.hitDone) {
          e.hitDone = true;
          if (distP < 2.2 && alt < 2.6 && p.invuln <= 0) {
            game.applyHit(P.pike.damage, e.pos, 'pike');
          }
        }
        if (e.timer > 0.5) {
          e.state = 'swim';
          e.cooldown = P.pike.cooldown;
          e.pos.y = waterY + 0.03;
        }
      } else if (e.cooldown <= 0 && e.distracted <= 0 && overWater && distP < P.pike.detect && alt < P.pike.waterHeight) {
        e.state = 'lunge';
        e.timer = 0;
        e.hitDone = false;
        game.audio.play('splash');
      }
      return true;
    }

    updatePikes(dt, game) {
      const p = game.player.pos;
      const hazards = [{ x: W.LAKE.x, z: W.LAKE.z, r: W.LAKE.r - 1.0, lake: true }].concat(game.world.getPikeHazards());
      for (let i = 0; i < hazards.length; i++) {
        const hz = hazards[i];
        if (dist2(p.x, p.z, hz.x, hz.z) > hz.r + 22) continue;
        let exists = false;
        for (let k = 0; k < this.enemies.length; k++) {
          const e = this.enemies[k];
          if (e.kind === 'pike' && e.hazard && Math.abs(e.hazard.x - hz.x) < 0.5 && Math.abs(e.hazard.z - hz.z) < 0.5) {
            exists = true;
            e.hazard = hz;
            break;
          }
        }
        if (!exists) this.spawnPike(hz);
      }
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.kind !== 'pike' || !e.hazard) continue;
        if (dist2(p.x, p.z, e.hazard.x, e.hazard.z) > e.hazard.r + 36) {
          this.removeModel(e);
          this.enemies.splice(i, 1);
        }
      }
    }

    // ======================================================
    //  Куница — ночью идёт к дуплу, грызёт вход
    // ======================================================
    updateMarten(e, dt, game) {
      const p = game.player;
      const phase = game.systems.phase;
      if (phase !== 'night' && e.state !== 'leave') {
        e.state = 'leave';
        e.timer = 0;
      }
      if (e.distracted > 0 && e.state !== 'leave' && e.state !== 'stunned' && e.state !== 'confused') {
        return true;
      }

      if (e.state === 'approach') {
        const dx = W.TREE.x - e.pos.x, dz = W.TREE.z - e.pos.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d < 2.0) {
          const camo = game.profile.upgrades.camouflage || 0;
          const roll = Math.random();
          if (camo > 0 && roll < camo * P.marten.camoChancePerLevel) {
            e.state = 'confused';
            e.timer = 2.2;
            game.ui.toast('Куница не нашла вход в дупло!', 'poi');
            return true;
          }
          if ((game.profile.items.traps || 0) > 0) {
            game.profile.items.traps--;
            e.state = 'stunned';
            e.timer = P.marten.trapStun;
            game.ui.toast('Ловушка сработала: куница застряла на 10 с!', 'ok');
            game.audio.play('trap');
            return true;
          }
          e.state = 'gnaw';
          e.timer = P.marten.gnawTime;
          game.audio.play('gnaw');
          if (!game.profile.upgrades.signalThread) game.ui.toast('Куница грызёт вход в дупло! Отвлеките её «Эхом».', 'warn');
          return true;
        }
        e.pos.x += dx / d * P.marten.speed * dt;
        e.pos.z += dz / d * P.marten.speed * dt;
        e.pos.y = game.world.surfaceAt(e.pos.x, e.pos.z);
        e.group.rotation.y = Math.atan2(dx, dz);
        e.group.position.y = e.pos.y + Math.abs(Math.sin(game.timeSec * 14 + e.seed)) * 0.08;
        const tail = e.group.userData.tail;
        if (tail) tail.rotation.y = Math.sin(game.timeSec * 12 + e.seed) * 0.4;
        return true;
      }

      if (e.state === 'gnaw') {
        const dp = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
        if (dp < P.marten.scareRadius) {
          e.state = 'leave';
          e.timer = 0;
          game.ui.toast('Куница испугалась и убежала!', 'poi');
          return true;
        }
        if (e.distracted <= 0) e.timer -= dt;
        e.group.position.y = game.world.surfaceAt(e.pos.x, e.pos.z) + Math.sin(game.timeSec * 20) * 0.025;
        if (e.timer <= 0) {
          const stolen = game.stealFood(P.marten.stealFood);
          if (stolen > 0) game.ui.toast('Куница утащила ' + stolen + ' ед. еды из кладовой!', 'warn');
          game.audio.play('hit');
          e.state = 'leave';
          e.timer = 0;
        }
        return true;
      }

      if (e.state === 'stunned' || e.state === 'confused') {
        e.timer -= dt;
        e.group.rotation.z = (e.state === 'stunned') ? Math.sin(game.timeSec * 30 + e.seed) * 0.12 : 0;
        if (e.timer <= 0) {
          e.group.rotation.z = 0;
          e.state = 'approach';
        }
        return true;
      }

      // leave — убегает от дупла
      e.timer += dt;
      const dx = e.pos.x - W.TREE.x, dz = e.pos.z - W.TREE.z;
      const d = Math.hypot(dx, dz) || 1;
      e.pos.x += dx / d * P.marten.speed * 1.6 * dt;
      e.pos.z += dz / d * P.marten.speed * 1.6 * dt;
      e.pos.y = game.world.surfaceAt(e.pos.x, e.pos.z);
      e.group.rotation.y = Math.atan2(dx, dz);
      return e.timer < 6 && d < 32;
    }

    // ======================================================
    //  Обновление
    // ======================================================
    update(dt, game) {
      if (game.systems.sleeping) return;
      this.signalCooldown = Math.max(0, this.signalCooldown - dt);

      this.updatePikes(dt, game);
      this.trySpawns(dt, game);

      const phase = game.systems.phase;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.distracted = Math.max(0, (e.distracted || 0) - dt);
        e.cooldown = Math.max(0, (e.cooldown || 0) - dt);

        // время активности
        if (e.kind === 'hawk' && phase !== 'day') { this.removeModel(e); this.enemies.splice(i, 1); continue; }
        if (e.kind === 'owl' && phase !== 'dusk' && phase !== 'night') { this.removeModel(e); this.enemies.splice(i, 1); continue; }

        let alive = true;
        if (e.kind === 'hawk') alive = this.updateFlyer(e, dt, game, this.hawkCfg());
        else if (e.kind === 'owl') alive = this.updateFlyer(e, dt, game, this.owlCfg());
        else if (e.kind === 'heron') alive = this.updateHeron(e, dt, game);
        else if (e.kind === 'pike') alive = this.updatePike(e, dt, game);
        else if (e.kind === 'marten') alive = this.updateMarten(e, dt, game);

        if (!alive) {
          this.removeModel(e);
          this.enemies.splice(i, 1);
          continue;
        }
        e.group.position.copy(e.pos);
      }

      // В грозу летающие хищники прячутся
      if (game.systems.weatherId === 'storm') {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (e.kind === 'hawk' || e.kind === 'owl' || e.kind === 'heron') {
            this.removeModel(e);
            this.enemies.splice(i, 1);
          }
        }
      }

      // Сигнальная нить: предупреждает о хищнике рядом с дуплом или игроком
      if (game.profile.upgrades.signalThread && this.signalCooldown <= 0) {
        let danger = false;
        const pp = game.player.pos;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.kind === 'marten' && Math.hypot(e.pos.x - W.TREE.x, e.pos.z - W.TREE.z) < 11) danger = true;
          else if ((e.kind === 'hawk' || e.kind === 'owl') && e.state === 'dive') danger = true;
          else if (e.kind === 'heron' && e.state === 'windup' && Math.hypot(e.pos.x - pp.x, e.pos.z - pp.z) < 5) danger = true;
          else if (e.kind === 'pike' && e.state === 'lunge') danger = true;
          if (danger) break;
        }
        if (danger) {
          this.signalCooldown = 12;
          game.ui.toast('Сигнальная нить звенит: хищник рядом!', 'warn');
          game.audio.play('alert');
        }
      }
    }
  }

  R.AI = AI;
})();
