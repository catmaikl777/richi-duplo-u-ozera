// render.js — рендер с низким внутренним буфером, камера-диорама, свет, туман, дождь, молнии
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const W = C.WORLD;

  let _t1 = null, _t2 = null, _t3 = null, _sky = null;

  class RenderSystem {
    constructor(canvas) {
      this.canvas = canvas;
      this.isMobile = !!(R.Mobile && R.Mobile.isMobile);
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false
      });
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      if (!this.isMobile) {
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      } else {
        this.renderer.shadowMap.enabled = false;
      }

      if (!_t1) { _t1 = new THREE.Color(); _t2 = new THREE.Color(); _t3 = new THREE.Color(); _sky = new THREE.Color(); }

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x9fc0cf);
      this.fog = new THREE.FogExp2(0x9fc0cf, 0.018);
      this.scene.fog = this.fog;

      this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 240);
      this.camera.position.set(0, 16, 16);

      this.ambient = new THREE.AmbientLight(0xffffff, 0.7);
      this.scene.add(this.ambient);

      this.sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
      this.sun.position.set(18, 30, 14);
      this.scene.add(this.sun);
      this.scene.add(this.sun.target);
      if (!this.isMobile) {
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(256, 256);
        const cam = this.sun.shadow.camera;
        cam.left = -22; cam.right = 22; cam.top = 22; cam.bottom = -22;
        cam.near = 1; cam.far = 100;
        this.sun.shadow.bias = -0.002;
      }

      // Второй разрешённый PointLight — ночник дупла (включается после постройки фонаря)
      this.hollowLight = new THREE.PointLight(0xd8ff8a, 0, 11, 2);
      this.hollowLight.position.set(W.TREE.x + 1.4, 3.4, W.TREE.z + 1.4);
      this.hollowLight.visible = false;
      this.scene.add(this.hollowLight);

      // Дождь: Points, ≤ 200 частиц
      this.rain = R.Models.createRain(160);
      this.scene.add(this.rain);

      this.lightning = 0;
      this.camTarget = new THREE.Vector3();
      this.camInitialized = false;
      this.lowW = 320;
      this.lowH = 180;
      this.resize();
    }

    // Пересчёт низкого буфера и камеры
    resize() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const aspect = w / h;
      const lowH = 180;
      const lowW = Math.max(200, Math.round(lowH * aspect));
      this.lowW = lowW;
      this.lowH = lowH;
      this.lastW = w;
      this.lastH = h;
      this.renderer.setSize(lowW, lowH, false);
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    flashLightning() {
      this.lightning = 1;
    }

    updateCamera(dt, game, menuT) {
      const p = game.player ? game.player.pos : { x: 0, y: 3, z: 3 };
      let cx, cy, cz;
      let lx = p.x, ly = p.y + 0.3, lz = p.z;
      if (game.state === 'menu' || game.state === 'loading') {
        const a = (menuT || 0) * 0.12;
        cx = p.x + Math.sin(a) * 13;
        cz = p.z + Math.cos(a) * 13;
        cy = p.y + 10;
      } else {
        cx = p.x;
        cz = p.z + 10.6;
        cy = p.y + 12.2;
      }
      const k = this.camInitialized ? Math.min(1, dt * 4.5) : 1;
      this.camera.position.x += (cx - this.camera.position.x) * k;
      this.camera.position.y += (cy - this.camera.position.y) * k;
      this.camera.position.z += (cz - this.camera.position.z) * k;

      if (!this.camInitialized) {
        this.camTarget.set(lx, ly, lz);
        this.camInitialized = true;
      }
      const ck = Math.min(1, dt * 6);
      this.camTarget.x += (lx - this.camTarget.x) * ck;
      this.camTarget.y += (ly - this.camTarget.y) * ck;
      this.camTarget.z += (lz - this.camTarget.z) * ck;
      this.camera.lookAt(this.camTarget);
    }

    updateEnvironment(dt, game) {
      const sys = game.systems;
      const light = sys ? sys.lightFactor : 1;
      const weather = sys ? sys.weather : C.WEATHERS.clear;
      const season = sys ? sys.season : C.SEASONS[0];
      const t = sys ? sys.time.timeOfDay : 0.5;
      const p = game.player ? game.player.pos : { x: 0, y: 2, z: 0 };

      // ----- Небо и туман -----
      const nightSky = _t1.setHex(0x17263a);
      const daySky = _t2.setHex(0xa9c8d6);
      const twilightSky = _t3.setHex(0xdb9a68);
      const sky = _sky.copy(nightSky).lerp(daySky, light);
      const twilightAmt = Math.max(0, 1 - Math.abs(light - 0.30) / 0.30);
      sky.lerp(twilightSky, twilightAmt * 0.65);
      if (weather.skyMixAmt > 0) {
        _t1.setHex(weather.skyMix);
        sky.lerp(_t1, weather.skyMixAmt * (0.45 + 0.55 * light));
      }
      this.scene.background.copy(sky);
      this.fog.color.copy(sky);
      const fogScale = this.isMobile ? 1.12 : 1.0;
      this.fog.density = weather.fog * fogScale + (1 - light) * 0.004;

      // ----- Свет -----
      const moonCol = _t1.setHex(0x8aa8d8);
      const dayCol = _t2.setHex(0xfff1d0);
      const setCol = _t3.setHex(0xffa860);
      this.sun.color.copy(moonCol).lerp(dayCol, light).lerp(setCol, twilightAmt * 0.55);
      this.sun.intensity = (0.10 + 1.45 * light) * weather.sunMul;

      const ambNight = _t1.setHex(0x33405c);
      const ambDay = _t2.setHex(0xffffff);
      const ambWarm = _t3.setHex(0xffc8a0);
      this.ambient.color.copy(ambNight).lerp(ambDay, light).lerp(ambWarm, twilightAmt * 0.35);
      this.ambient.intensity = (0.36 + 0.5 * light) * weather.ambientMul;

      const ang = (t - 0.25) * Math.PI * 2;
      const sunX = p.x + Math.cos(ang) * 22;
      const sunY = Math.max(7, Math.abs(Math.sin(ang)) * 34 + 6);
      this.sun.position.set(sunX, sunY, p.z + 14);
      this.sun.target.position.set(p.x, 0, p.z);

      // Вспышка молнии в грозу
      if (this.lightning > 0) {
        this.lightning = Math.max(0, this.lightning - dt * 3.2);
        const f = this.lightning;
        this.ambient.intensity += f * 1.6;
        const white = _t1.setHex(0xdce8ff);
        this.scene.background.lerp(white, f * 0.65);
        this.fog.color.lerp(white, f * 0.55);
      }

      // ----- Точечные источники (ровно 2) -----
      const pl = game.player ? game.player.light : null;
      if (pl) {
        const sleeping = sys && sys.sleeping;
        pl.intensity = (1 - light) * 0.95 * (sleeping ? 0 : 1);
      }
      const up = game.profile ? game.profile.upgrades : null;
      const hasLamp = !!(up && up.fireflyLamp);
      this.hollowLight.visible = hasLamp;
      this.hollowLight.intensity = hasLamp ? (1 - light) * 1.5 : 0;

      // ----- Дождь -----
      const showRain = weather.rain > 0 && !game.lowFpsMode;
      this.rain.visible = showRain;
      if (showRain) {
        const arr = this.rain.geometry.attributes.position.array;
        const step = Math.min(0.05, dt || 0.016);
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] -= 17 * step;
          if (arr[i + 1] < -1) {
            arr[i + 1] += 14;
            arr[i] = (Math.random() - 0.5) * 26;
            arr[i + 2] = (Math.random() - 0.5) * 22;
          }
        }
        this.rain.position.set(p.x, p.y + 6.5, p.z + 1.5);
        this.rain.geometry.attributes.position.needsUpdate = true;
      }

      // Сезонный оттенок воды
      // (цвет воды обновляется в world.setSeason)
    }

    render() {
      this.renderer.render(this.scene, this.camera);
    }
  }

  R.RenderSystem = RenderSystem;
})();
