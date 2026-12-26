// world.js — процедурные чанки 16×16, ресурсы (InstancedMesh), POI, сезоны, выгрузка
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const C = R.CONFIG;
  const W = C.WORLD;

  // ---------- Пул InstancedMesh ----------
  class InstPool {
    constructor(scene, geometry, material, capacity, name) {
      this.capacity = capacity;
      this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.name = name || 'pool';
      this.free = [];
      this.dummy = new THREE.Object3D();
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      for (let i = 0; i < capacity; i++) {
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        this.free.push(i);
      }
      this.free.reverse();
      this.mesh.instanceMatrix.needsUpdate = true;
      scene.add(this.mesh);
    }
    // reserve — сколько слотов оставить свободными (например, под событие «Миграция жуков»)
    alloc(reserve) {
      reserve = reserve || 0;
      if (this.free.length <= reserve) return -1;
      return this.free.pop();
    }
    set(slot, x, y, z, scale, rotY, tilt) {
      if (slot < 0 || slot >= this.capacity) return;
      const d = this.dummy;
      d.position.set(x, y, z);
      d.rotation.set(0, rotY || 0, tilt || 0);
      d.scale.setScalar(scale === undefined ? 1 : scale);
      d.updateMatrix();
      this.mesh.setMatrixAt(slot, d.matrix);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    hide(slot) {
      if (slot < 0 || slot >= this.capacity) return;
      const d = this.dummy;
      d.position.set(0, -999, 0);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(0);
      d.updateMatrix();
      this.mesh.setMatrixAt(slot, d.matrix);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    release(slot) {
      if (slot < 0) return;
      this.hide(slot);
      this.free.push(slot);
    }
  }

  // ---------- Палитра биомов ----------
  const BIOME_COLORS = {
    shore: 0xcdbb8a,
    marsh: 0x627c4a,
    deepForest: 0x3e6a34,
    clearing: 0x7fae4a,
    lightForest: 0x5f9440
  };

  // Веса ресурсов по биомам (ключи = ключи ITEMS)
  const RES_WEIGHTS = {
    shore:       { grass: 18, seeds: 14, branches: 15, clay: 16, moss: 8, bark: 6, shinies: 3, leaves: 6, feathers: 3, berries: 4, bugs: 2, fireflies: 2 },
    marsh:       { grass: 16, seeds: 8, branches: 12, clay: 12, moss: 16, bark: 6, leaves: 8, berries: 4, bugs: 14, fireflies: 6, feathers: 3 },
    deepForest:  { grass: 10, seeds: 8, branches: 16, moss: 16, bark: 12, leaves: 18, berries: 10, bugs: 12, clay: 2, feathers: 2 },
    clearing:    { grass: 26, seeds: 22, branches: 8, berries: 12, bugs: 6, leaves: 8, moss: 4, feathers: 4, clay: 4 },
    lightForest: { grass: 16, seeds: 14, branches: 14, moss: 10, bark: 8, leaves: 14, berries: 10, bugs: 8, clay: 3, feathers: 3, shinies: 1 }
  };

  const RES_POOL_CAPS = {
    seeds: 340, berries: 260, bugs: 330, branches: 400, moss: 340, grass: 460,
    clay: 200, bark: 280, leaves: 380, feathers: 110, shinies: 140, fireflies: 120,
    acorns: 70, driedBerry: 60
  };
  // Запас слотов, который обычные чанки не занимают (нужен для событий-бурстов)
  function reserveFor(item) { return item === 'bugs' ? 90 : 30; }

  function weightedPick(weights, rng) {
    let total = 0;
    for (const k in weights) total += weights[k];
    let roll = rng() * total;
    for (const k in weights) {
      roll -= weights[k];
      if (roll <= 0) return k;
    }
    return Object.keys(weights)[0];
  }

  // Временные цвета создаются после загрузки Three.js (в конструкторе World)
  let _col = null;
  let _mix = null;

  class World {
    constructor(scene, game) {
      this.scene = scene;
      this.game = game;
      this.seed = W.SEED_DEFAULT;
      this.root = new THREE.Group();
      this.root.name = 'world-root';
      scene.add(this.root);

      this.chunks = new Map();
      this.pois = new Map();
      this.poiLoaded = new Map();
      this.activeDescs = new Set();
      this.bursts = [];
      this.now = 0;
      this.chunkTimer = 0;
      this.respawnTimer = 0;
      this.poiTimer = 0;
      this.burstTimer = 0;
      // Дистанция рендера адаптивная: тип устройства, ядра CPU и DPR
      const isMobile = !!(R.Mobile && R.Mobile.isMobile);
      let dist = isMobile ? W.RENDER_DIST_MOBILE : W.RENDER_DIST_DESKTOP;
      const cores = (navigator.hardwareConcurrency || 4);
      const dpr = window.devicePixelRatio || 1;
      if (cores <= 4) dist = Math.min(dist, isMobile ? 36 : 72);
      if (cores <= 2) dist = Math.min(dist, 32);
      if (dpr >= 3) dist = Math.min(dist, isMobile ? 36 : 72);
      this.renderDist = dist;
      this.baseRenderDist = this.renderDist;
      this.lowFps = false;
      this.seasonInfo = C.SEASONS[0];
      if (!_col) { _col = new THREE.Color(); _mix = new THREE.Color(); }

      this.groundMat = new THREE.MeshLambertMaterial({
        map: R.Textures.get('ground'),
        vertexColors: true
      });

      // Вода озера — один круг
      const waterGeo = new THREE.CircleGeometry(W.LAKE.r + 1.6, 22);
      waterGeo.rotateX(-Math.PI / 2);
      this.waterMat = new THREE.MeshLambertMaterial({ color: this.seasonInfo.waterColor, transparent: true, opacity: 0.88, flatShading: true });
      this.water = new THREE.Mesh(waterGeo, this.waterMat);
      this.water.position.set(W.LAKE.x, W.WATER_LEVEL, W.LAKE.z);
      this.root.add(this.water);

      // Особое дерево с дуплом
      this.hollow = R.Models.createHollow();
      this.hollow.position.set(W.TREE.x, this.heightAt(W.TREE.x, W.TREE.z), W.TREE.z);
      this.root.add(this.hollow);

      // Террейн — одна большая низкополигональная сетка вокруг игрока
      this.terrainMesh = null;
      this.terrainSnapX = 1e9;
      this.terrainSnapZ = 1e9;
      this.terrainSize = 0;
      this.terrainSeg = 0;
      this._buildTerrain(0, 0, true);

      this._initPools();
    }

    // ======================================================
    //  Геометрия и биомы
    // ======================================================
    heightAt(x, z) {
      const seed = this.seed;
      let h = (R.RNG.fbm(x * 0.045 + 100, z * 0.045 - 50, seed + 11, 3) - 0.5) * 1.5;
      // лёгкая приподнятость под дуплом
      const dt = Math.hypot(x - W.TREE.x, z - W.TREE.z);
      if (dt < 6) h += (1 - dt / 6) * 0.35;
      // озёрная чаша
      const dl = Math.hypot(x - W.LAKE.x, z - W.LAKE.z);
      const inner = W.LAKE.r - 1.2;
      const outer = W.LAKE.r + 1.6;
      if (dl < outer) {
        if (dl < inner) {
          h = W.WATER_LEVEL - 0.65;
        } else {
          const t = (dl - inner) / (outer - inner);
          const bottom = W.WATER_LEVEL - 0.65;
          const bank = Math.max(h, W.WATER_LEVEL + 0.10) + 0.16;
          h = bottom * (1 - t) + bank * t;
        }
      }
      return h;
    }

    surfaceAt(x, z) {
      return Math.max(this.heightAt(x, z), W.WATER_LEVEL);
    }

    isWater(x, z) {
      return Math.hypot(x - W.LAKE.x, z - W.LAKE.z) < W.LAKE.r - 0.6;
    }

    biomeAt(x, z) {
      const dl = Math.hypot(x - W.LAKE.x, z - W.LAKE.z);
      if (dl < W.LAKE.r + 2.4) return 'shore';
      const marsh = R.RNG.fbm(x * 0.035 + 30, z * 0.035 - 17, this.seed + 101, 2);
      if (marsh > 0.60) return 'marsh';
      const forest = R.RNG.fbm(x * 0.03 - 50, z * 0.03 + 70, this.seed + 202, 2);
      if (forest > 0.57) return 'deepForest';
      if (forest < 0.38) return 'clearing';
      return 'lightForest';
    }

    groundColorAt(wx, wz, target) {
      const biome = this.biomeAt(wx, wz);
      target.setHex(BIOME_COLORS[biome]);
      const s = this.seasonInfo;
      if (s && s.groundMixAmt > 0) {
        _mix.setHex(s.groundMix);
        target.lerp(_mix, s.groundMixAmt);
      }
      if (this.isWater(wx, wz)) target.multiplyScalar(0.72);
      const n = (R.RNG.hash01(Math.floor(wx * 4), Math.floor(wz * 4), this.seed + 77) - 0.5) * 0.14;
      target.multiplyScalar(1 + n);
      return target;
    }

    // ======================================================
    //  Террейн (низкое разрешение, flat shading, vertex colors)
    // ======================================================
    _buildTerrain(snapX, snapZ, force) {
      const dist = this.renderDist;
      const size = Math.ceil((dist * 2 + 56) / 16) * 16;
      const seg = dist > 50 ? 36 : 24;
      if (!force && snapX === this.terrainSnapX && snapZ === this.terrainSnapZ && size === this.terrainSize && seg === this.terrainSeg) return;

      const step = size / seg;
      const half = size / 2;
      const triCount = seg * seg * 6;
      const positions = new Float32Array(triCount * 3);
      const colors = new Float32Array(triCount * 3);
      const uvs = new Float32Array(triCount * 2);
      let p = 0, c = 0, u = 0;

      // Высоты сетки (общие для вершин)
      const grid = new Float32Array((seg + 1) * (seg + 1));
      for (let iz = 0; iz <= seg; iz++) {
        for (let ix = 0; ix <= seg; ix++) {
          const wx = snapX - half + ix * step;
          const wz = snapZ - half + iz * step;
          grid[iz * (seg + 1) + ix] = this.heightAt(wx, wz);
        }
      }

      const pushVert = (ix, iz) => {
        const wx = snapX - half + ix * step;
        const wz = snapZ - half + iz * step;
        positions[p++] = ix * step - half;
        positions[p++] = grid[iz * (seg + 1) + ix];
        positions[p++] = iz * step - half;
        this.groundColorAt(wx, wz, _col);
        colors[c++] = _col.r; colors[c++] = _col.g; colors[c++] = _col.b;
        uvs[u++] = wx * 0.28;
        uvs[u++] = wz * 0.28;
      };

      for (let iz = 0; iz < seg; iz++) {
        for (let ix = 0; ix < seg; ix++) {
          // два треугольника с одинаковой ориентацией нормали вверх
          pushVert(ix, iz); pushVert(ix, iz + 1); pushVert(ix + 1, iz);
          pushVert(ix + 1, iz); pushVert(ix, iz + 1); pushVert(ix + 1, iz + 1);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.computeVertexNormals();

      if (this.terrainMesh) {
        this.root.remove(this.terrainMesh);
        if (this.terrainMesh.geometry) this.terrainMesh.geometry.dispose();
      }
      this.terrainMesh = new THREE.Mesh(geo, this.groundMat);
      this.terrainMesh.position.set(snapX, 0, snapZ);
      this.terrainMesh.receiveShadow = true;
      this.terrainMesh.frustumCulled = false;
      this.terrainMesh.matrixAutoUpdate = false;
      this.terrainMesh.updateMatrix();
      this.root.add(this.terrainMesh);

      this.terrainSnapX = snapX;
      this.terrainSnapZ = snapZ;
      this.terrainSize = size;
      this.terrainSeg = seg;
    }

    _updateTerrain(pos) {
      const sx = Math.round(pos.x / W.CHUNK) * W.CHUNK;
      const sz = Math.round(pos.z / W.CHUNK) * W.CHUNK;
      this._buildTerrain(sx, sz, false);
    }

    // ======================================================
    //  Пулы InstancedMesh
    // ======================================================
    _initPools() {
      const scene = this.root;
      const trunkGeo = new THREE.CylinderGeometry(0.34, 0.52, 3.4, 5);
      const canopyGeo = new THREE.ConeGeometry(1.8, 3.1, 6);
      const bushGeo = new THREE.DodecahedronGeometry(0.55, 0);
      const reedGeo = new THREE.ConeGeometry(0.075, 1.45, 4);
      const logGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.5, 4);
      const mats = R.Models.materials;

      this.pools = {
        trunk: new InstPool(scene, trunkGeo, mats.trunkMat, 1000, 'trees-trunk'),
        canopy: new InstPool(scene, canopyGeo, mats.treeLeaf, 1000, 'trees-canopy'),
        bush: new InstPool(scene, bushGeo, mats.bushMat, 820, 'bushes'),
        reed: new InstPool(scene, reedGeo, mats.reedMat, 1050, 'reeds'),
        log: new InstPool(scene, logGeo, mats.driftwoodMat, 340, 'logs')
      };
      this.pools.trunk.mesh.castShadow = true;
      this.pools.canopy.mesh.castShadow = true;

      this.resPools = {};
      for (const type in RES_POOL_CAPS) {
        const def = R.Models.getResourceDef(type);
        const pool = new InstPool(scene, def.geometry, def.material, RES_POOL_CAPS[type], 'res-' + type);
        this.resPools[type] = pool;
      }
    }

    // ======================================================
    //  Ресурсы и чанки
    // ======================================================
    setResourceInstance(desc) {
      const def = R.Models.getResourceDef(desc.item);
      const y = this.surfaceAt(desc.x, desc.z) + def.yOff;
      const pool = this.resPools[desc.item];
      if (pool) pool.set(desc.slot, desc.x, y, desc.z, def.scale || 1, desc.rot, def.tilt);
    }

    createResource(list, item, x, z, rot, opts) {
      opts = opts || {};
      const pool = this.resPools[item];
      if (!pool) return null;
      const slot = pool.alloc(opts.burst ? 0 : reserveFor(item));
      if (slot < 0) return null;
      const def = R.Models.getResourceDef(item);
      const desc = {
        id: (opts.idPrefix || 'r') + ':' + (this._descId = (this._descId || 0) + 1),
        item, x, z, rot: rot || 0, slot, alive: true, released: false,
        respawnAt: 0,
        chunk: opts.chunk || null,
        poiId: opts.poiId || null,
        baseRespawn: opts.baseRespawn || 0,
        burst: !!opts.burst
      };
      pool.set(slot, x, this.surfaceAt(x, z) + def.yOff, z, def.scale || 1, desc.rot, def.tilt);
      list.push(desc);
      this.activeDescs.add(desc);
      return desc;
    }

    releaseDesc(desc) {
      if (!desc || desc.released) return;
      desc.released = true;
      desc.alive = false;
      const pool = this.resPools[desc.item];
      if (pool) pool.release(desc.slot);
      this.activeDescs.delete(desc);
    }

    respawnTimeFor(desc) {
      const season = this.seasonInfo || C.SEASONS[0];
      const item = C.ITEMS[desc.item] || {};
      const base = desc.baseRespawn || (item.food ? 70 : 85);
      let mul = season.respawnMul;
      if (item.food) mul *= season.foodMul;
      if (desc.item === 'berries') mul *= season.berriesMul;
      return Math.max(W.RESOURCE_MIN_RESPAWN, Math.min(600, base / Math.max(0.1, mul)));
    }

    collectResource(desc) {
      if (!desc || desc.released || !desc.alive) return null;
      desc.alive = false;
      const pool = this.resPools[desc.item];
      if (pool) pool.hide(desc.slot);
      if (desc.burst) {
        desc.respawnAt = Infinity;
      } else {
        desc.respawnAt = this.now + this.respawnTimeFor(desc);
      }
      return desc.item;
    }

    loadChunk(cx, cz) {
      const key = cx + ',' + cz;
      if (this.chunks.has(key)) return;
      const chunk = {
        cx, cz, key,
        resources: [],
        decor: { trunk: [], canopy: [], bush: [], reed: [], log: [] }
      };
      this.chunks.set(key, chunk);

      const rng = R.RNG.cellRng(this.seed, cx, cz, 1);
      const size = W.CHUNK;
      const ox = cx * size, oz = cz * size;
      const season = this.seasonInfo;
      const randPos = () => ({ x: ox + (rng() * size - size / 2), z: oz + (rng() * size - size / 2) });
      const pools = this.pools;

      // ---- Деревья ----
      for (let i = 0; i < 16; i++) {
        const p = randPos();
        const biome = this.biomeAt(p.x, p.z);
        const dens = W.TREE_DENSITY[biome] || 0;
        if (rng() * 10 >= dens) continue;
        if (this.isWater(p.x, p.z)) continue;
        if (Math.hypot(p.x - W.TREE.x, p.z - W.TREE.z) < 6.5) continue;
        const ts = 0.8 + rng() * 0.55;
        const tilt = (rng() - 0.5) * 0.12;
        const rotY = rng() * Math.PI * 2;
        const g = this.heightAt(p.x, p.z);
        const trunkSlot = pools.trunk.alloc();
        if (trunkSlot < 0) continue;
        pools.trunk.set(trunkSlot, p.x, g + 1.7 * ts, p.z, ts, rotY, tilt);
        chunk.decor.trunk.push(trunkSlot);
        const canopySlot = pools.canopy.alloc();
        if (canopySlot >= 0) {
          pools.canopy.set(canopySlot, p.x + tilt * 0.5, g + 4.5 * ts, p.z, ts, rotY, tilt);
          chunk.decor.canopy.push(canopySlot);
        }
      }

      // ---- Кусты ----
      for (let i = 0; i < 10; i++) {
        const p = randPos();
        const biome = this.biomeAt(p.x, p.z);
        const dens = W.BUSH_DENSITY[biome] || 0;
        if (rng() * 6 >= dens) continue;
        if (this.isWater(p.x, p.z)) continue;
        if (Math.hypot(p.x - W.TREE.x, p.z - W.TREE.z) < 4.2) continue;
        const s = 0.75 + rng() * 0.5;
        const slot = pools.bush.alloc();
        if (slot < 0) continue;
        pools.bush.set(slot, p.x, this.heightAt(p.x, p.z) + 0.36 * s, p.z, s, rng() * 6.28, 0);
        chunk.decor.bush.push(slot);
      }

      // ---- Камыши ----
      for (let i = 0; i < 12; i++) {
        const p = randPos();
        const biome = this.biomeAt(p.x, p.z);
        const dens = W.REED_DENSITY[biome] || 0;
        if (rng() * 12 >= dens) continue;
        for (let k = 0; k < 3; k++) {
          const rx = p.x + (rng() - 0.5) * 0.7;
          const rz = p.z + (rng() - 0.5) * 0.7;
          const rs = 0.75 + rng() * 0.55;
          const slot = pools.reed.alloc();
          if (slot < 0) break;
          pools.reed.set(slot, rx, this.surfaceAt(rx, rz) + 0.72 * rs, rz, rs, rng() * 6.28, (rng() - 0.5) * 0.18);
          chunk.decor.reed.push(slot);
        }
      }

      // ---- Коряги-брёвна ----
      for (let i = 0; i < 6; i++) {
        const p = randPos();
        const biome = this.biomeAt(p.x, p.z);
        const dens = W.LOG_DENSITY[biome] || 0;
        if (rng() * 6 >= dens) continue;
        if (this.isWater(p.x, p.z)) continue;
        const s = 0.8 + rng() * 0.5;
        const slot = pools.log.alloc();
        if (slot < 0) continue;
        pools.log.set(slot, p.x, this.surfaceAt(p.x, p.z) + 0.14, p.z, s, rng() * 6.28, Math.PI / 2);
        chunk.decor.log.push(slot);
      }

      // ---- Ресурсы ----
      const candidates = 30;
      for (let i = 0; i < candidates; i++) {
        const p = randPos();
        if (this.isWater(p.x, p.z)) continue;
        if (Math.hypot(p.x - W.TREE.x, p.z - W.TREE.z) < 2.1) continue;
        if (rng() > 0.55) continue;
        const biome = this.biomeAt(p.x, p.z);
        const weights = RES_WEIGHTS[biome];
        if (!weights) continue;
        let type = weightedPick(weights, rng);
        const itemDef = C.ITEMS[type];
        if (itemDef && itemDef.food) {
          let chance = Math.min(1, season.foodMul || 1);
          if (type === 'berries') chance = Math.min(1, chance * (season.berriesMul || 1));
          if (rng() > chance) continue;
        }
        this.createResource(chunk.resources, type, p.x, p.z, rng() * Math.PI * 2, { chunk });
      }

      // ---- Стартовые гарантированные находки рядом с дуплом ----
      if (cx === 0 && cz === 0) {
        const starters = [
          ['seeds', 2.4, 2.6], ['branches', -2.7, 2.1], ['moss', -2.1, -2.4],
          ['berries', 3.3, 1.1], ['grass', 2.0, -2.0], ['seeds', 4.1, 3.4]
        ];
        for (let i = 0; i < starters.length; i++) {
          const s = starters[i];
          if (this.isWater(s[1], s[2])) continue;
          this.createResource(chunk.resources, s[0], s[1], s[2], rng() * 6.28, { chunk });
        }
      }
    }

    unloadChunk(key) {
      const chunk = this.chunks.get(key);
      if (!chunk) return;
      for (let i = 0; i < chunk.resources.length; i++) this.releaseDesc(chunk.resources[i]);
      const d = chunk.decor;
      for (const k in d) {
        const pool = this.pools[k];
        for (let i = 0; i < d[k].length; i++) pool.release(d[k][i]);
      }
      this.chunks.delete(key);
    }

    updateChunks(pos, budget) {
      const cx = Math.round(pos.x / W.CHUNK);
      const cz = Math.round(pos.z / W.CHUNK);
      const r = Math.max(1, Math.ceil(this.renderDist / W.CHUNK) - 1);
      let loads = 0;
      const maxLoads = budget === undefined ? 2 : budget;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const key = (cx + dx) + ',' + (cz + dz);
          if (this.chunks.has(key)) continue;
          if (loads >= maxLoads) break;
          this.loadChunk(cx + dx, cz + dz);
          loads++;
        }
        if (loads >= maxLoads) break;
      }
      // Выгрузка чанков дальше 2× дистанции рендера
      const unloadDist = this.renderDist * W.UNLOAD_FACTOR + W.CHUNK;
      const toRemove = [];
      for (const [key, chunk] of this.chunks) {
        const dist = Math.hypot(chunk.cx * W.CHUNK - pos.x, chunk.cz * W.CHUNK - pos.z);
        if (dist > unloadDist) toRemove.push(key);
      }
      for (let i = 0; i < toRemove.length; i++) this.unloadChunk(toRemove[i]);

      // Ограничиваем число «запасных» чанков вне радиуса рендера, чтобы не переполнять пулы InstancedMesh
      const core = (2 * r + 1) * (2 * r + 1);
      const maxLoaded = core + (2 * r + 1) * 2 + 4;
      if (this.chunks.size > maxLoaded) {
        const extra = [];
        for (const [key, chunk] of this.chunks) {
          const ddx = Math.abs(chunk.cx - cx), ddz = Math.abs(chunk.cz - cz);
          if (ddx <= r && ddz <= r) continue;
          const dist = Math.hypot(chunk.cx * W.CHUNK - pos.x, chunk.cz * W.CHUNK - pos.z);
          extra.push({ key, dist });
        }
        extra.sort(function (a, b) { return b.dist - a.dist; });
        let excess = this.chunks.size - maxLoaded;
        for (let i = 0; i < extra.length && excess > 0; i++) {
          this.unloadChunk(extra[i].key);
          excess--;
        }
      }
    }

    updateRespawns() {
      for (const desc of this.activeDescs) {
        if (desc.alive || desc.released || !desc.respawnAt || desc.respawnAt === Infinity) continue;
        if (this.now < desc.respawnAt) continue;
        if (desc.poiId) {
          if (!this.poiLoaded.has(desc.poiId)) continue;
        } else if (desc.chunk && !this.chunks.has(desc.chunk.key)) {
          continue;
        }
        desc.alive = true;
        desc.respawnAt = 0;
        this.setResourceInstance(desc);
      }
    }

    // ======================================================
    //  POI
    // ======================================================
    getPoiDef(pcx, pcz) {
      const key = pcx + ',' + pcz;
      if (this.pois.has(key)) return this.pois.get(key);
      let poi = null;
      // Возле старта всегда есть «Старый дуб»
      if (pcx === 0 && pcz === 0) {
        const type = C.POI_TYPES[0];
        poi = { id: '0_0', cellX: 0, cellZ: 0, typeId: type.id, type, x: 19, z: -13, key };
        this.pois.set(key, poi);
        return poi;
      }
      const rng = R.RNG.cellRng(this.seed, pcx, pcz, 5);
      if (rng() < W.POI_CHANCE) {
        const type = C.POI_TYPES[Math.floor(rng() * C.POI_TYPES.length) % C.POI_TYPES.length];
        for (let attempt = 0; attempt < 4; attempt++) {
          const x = pcx * W.POI_CELL + (rng() * 48 - 24);
          const z = pcz * W.POI_CELL + (rng() * 48 - 24);
          if (Math.hypot(x, z) < 26) continue;
          if (Math.hypot(x - W.LAKE.x, z - W.LAKE.z) < 15) continue;
          if (this.isWater(x, z)) continue;
          poi = { id: pcx + '_' + pcz, cellX: pcx, cellZ: pcz, typeId: type.id, type, x, z, key };
          break;
        }
      }
      this.pois.set(key, poi);
      return poi;
    }

    loadPoi(poi) {
      if (this.poiLoaded.has(poi.id)) return;
      const group = R.Models.createPoiModel(poi.typeId);
      const gy = this.surfaceAt(poi.x, poi.z);
      group.position.set(poi.x, gy, poi.z);
      const ry = R.RNG.hash01(poi.cellX, poi.cellZ, this.seed + 9) * Math.PI * 2;
      group.rotation.y = ry;
      this.root.add(group);

      const entry = { poi, group, resources: [], hazard: null };
      const rng = R.RNG.cellRng(this.seed, poi.cellX, poi.cellZ, 9);
      const specs = poi.type.resources || [];
      for (let s = 0; s < specs.length; s++) {
        const spec = specs[s];
        for (let n = 0; n < spec.n; n++) {
          const ang = rng() * Math.PI * 2;
          const rad = 1.9 + rng() * 4.0;
          const x = poi.x + Math.cos(ang) * rad;
          const z = poi.z + Math.sin(ang) * rad;
          if (this.isWater(x, z)) continue;
          this.createResource(entry.resources, spec.type, x, z, rng() * Math.PI * 2, {
            poiId: poi.id,
            baseRespawn: W.POI_RESOURCE_BASE_RESPAWN
          });
        }
      }
      if (poi.typeId === 'snag') {
        // лужа у коряги — в ней охотится щука
        const hx = poi.x + Math.cos(ry) * 0.3 + Math.sin(ry) * 1.6;
        const hz = poi.z - Math.sin(ry) * 0.3 + Math.cos(ry) * 1.6;
        entry.hazard = { x: hx, z: hz, r: 2.2 };
      }
      this.poiLoaded.set(poi.id, entry);
    }

    unloadPoi(id) {
      const entry = this.poiLoaded.get(id);
      if (!entry) return;
      for (let i = 0; i < entry.resources.length; i++) this.releaseDesc(entry.resources[i]);
      this.root.remove(entry.group);
      this.poiLoaded.delete(id);
    }

    updatePois(game) {
      const pos = game.player.pos;
      const loadDist = this.renderDist + W.POI_LOAD_PAD;
      const unloadDist = loadDist + 26;
      const pcx = Math.round(pos.x / W.POI_CELL);
      const pcz = Math.round(pos.z / W.POI_CELL);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const poi = this.getPoiDef(pcx + dx, pcz + dz);
          if (!poi) continue;
          const d = Math.hypot(poi.x - pos.x, poi.z - pos.z);
          if (d < loadDist && !this.poiLoaded.has(poi.id)) this.loadPoi(poi);
          if (d < W.POI_DISCOVER_RADIUS) this.checkPoiDiscovery(poi, game);
        }
      }
      const toUnload = [];
      for (const [id, entry] of this.poiLoaded) {
        const d = Math.hypot(entry.poi.x - pos.x, entry.poi.z - pos.z);
        if (d > unloadDist) toUnload.push(id);
      }
      for (let i = 0; i < toUnload.length; i++) this.unloadPoi(toUnload[i]);
    }

    checkPoiDiscovery(poi, game) {
      const prof = game.profile;
      if (!prof || !prof.poi) return;
      if (prof.poi.discovered.indexOf(poi.id) !== -1) return;
      prof.poi.discovered.push(poi.id);
      const isNewType = !prof.poi.types[poi.typeId];
      prof.poi.types[poi.typeId] = (prof.poi.types[poi.typeId] || 0) + 1;
      if (game.onPoiDiscovered) game.onPoiDiscovered(poi, isNewType);
    }

    getPikeHazards() {
      const list = [];
      for (const [, entry] of this.poiLoaded) {
        if (entry.hazard) list.push(entry.hazard);
      }
      return list;
    }

    // ======================================================
    //  Временные скопления ресурсов (событие «Миграция жуков»)
    // ======================================================
    spawnBurst(item, count, ttl, centerPos) {
      const list = [];
      const rng = R.RNG.mulberry32((this.seed + Math.floor(this.now * 997)) | 0);
      const pos = centerPos || (this.game && this.game.player ? this.game.player.pos : { x: 0, z: 0 });
      for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = 3 + rng() * 11;
        const x = pos.x + Math.cos(ang) * rad;
        const z = pos.z + Math.sin(ang) * rad;
        if (this.isWater(x, z)) continue;
        const desc = this.createResource(list, item, x, z, rng() * Math.PI * 2, { burst: true, baseRespawn: 0 });
        if (desc) desc.respawnAt = Infinity;
      }
      if (list.length) {
        this.bursts.push({ list, expiresAt: this.now + ttl });
      }
      return list.length;
    }

    updateBursts() {
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        if (this.now < b.expiresAt) continue;
        for (let k = 0; k < b.list.length; k++) this.releaseDesc(b.list[k]);
        this.bursts.splice(i, 1);
      }
    }

    // ======================================================
    //  Поиск и обновление
    // ======================================================
    findNearestResource(x, z, radius) {
      let best = null;
      let bestD = radius;
      for (const desc of this.activeDescs) {
        if (!desc.alive || desc.released) continue;
        const d = Math.hypot(desc.x - x, desc.z - z);
        if (d <= bestD) { bestD = d; best = desc; }
      }
      return best;
    }

    findNearestPoi(x, z, radius) {
      let best = null, bestD = radius;
      for (const [, entry] of this.poiLoaded) {
        const d = Math.hypot(entry.poi.x - x, entry.poi.z - z);
        if (d <= bestD) { bestD = d; best = entry.poi; }
      }
      return best;
    }

    setRenderDistance(d) {
      if (Math.abs(d - this.renderDist) < 0.5) return;
      this.renderDist = d;
      this.terrainSnapX = 1e9; // форсируем перестройку террейна
    }

    setLowFps(low) {
      if (this.lowFps === low) return;
      this.lowFps = low;
      this.renderDist = low ? Math.max(24, Math.round(this.baseRenderDist * 0.7)) : this.baseRenderDist;
      this.terrainSnapX = 1e9;
    }

    setSeason(season) {
      this.seasonInfo = season;
      R.Models.updateSeason(season);
      if (this.waterMat) this.waterMat.color.setHex(season.waterColor);
      // Перекрашиваем террейн под новый сезон
      const pos = this.terrainSnapX === 1e9 ? { x: 0, z: 0 } : { x: this.terrainSnapX, z: this.terrainSnapZ };
      this._buildTerrain(Math.round(pos.x / W.CHUNK) * W.CHUNK, Math.round(pos.z / W.CHUNK) * W.CHUNK, true);
    }

    refreshHollow(profile) {
      R.Models.refreshHollow(this.hollow, profile ? profile.upgrades : {});
    }

    reset(seed, pos) {
      this.seed = seed | 0;
      for (const key of Array.from(this.chunks.keys())) this.unloadChunk(key);
      for (const id of Array.from(this.poiLoaded.keys())) this.unloadPoi(id);
      for (let i = 0; i < this.bursts.length; i++) {
        for (let k = 0; k < this.bursts[i].list.length; k++) this.releaseDesc(this.bursts[i].list[k]);
      }
      this.bursts.length = 0;
      this.pois.clear();
      this.activeDescs.clear();
      this.now = 0;
      this.chunkTimer = 0;
      this.respawnTimer = 0;
      this.poiTimer = 0;
      this.seasonInfo = C.SEASONS[0];
      R.Models.updateSeason(this.seasonInfo);
      if (this.waterMat) this.waterMat.color.setHex(this.seasonInfo.waterColor);
      this.hollow.position.set(W.TREE.x, this.heightAt(W.TREE.x, W.TREE.z), W.TREE.z);
      this.hollow.visible = true;
      this.terrainSnapX = 1e9;
      const p = pos || { x: W.START_X, z: W.START_Z };
      this._updateTerrain(p);
      this.updateChunks(p, 9999);
      this.updatePois(this.game || { player: { pos: p }, profile: null });
    }

    update(dt, game) {
      this.now += dt;
      const pos = game.player.pos;
      if (game.systems) this.seasonInfo = game.systems.season;
      this._updateTerrain(pos);

      this.chunkTimer -= dt;
      if (this.chunkTimer <= 0) {
        this.chunkTimer = 0.25;
        this.updateChunks(pos);
      }
      this.poiTimer -= dt;
      if (this.poiTimer <= 0) {
        this.poiTimer = 0.5;
        this.updatePois(game);
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawnTimer = 0.5;
        this.updateRespawns();
      }
      this.updateBursts();
      this.hollow.visible = Math.hypot(pos.x - W.TREE.x, pos.z - W.TREE.z) < this.renderDist + 44;
    }
  }

  R.World = World;
})();
