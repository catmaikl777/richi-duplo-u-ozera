// textures.js — генерация пиксельных текстур 16×16 / 32×32 через canvas 2D
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};
  const cache = {};

  function makeCanvas(size) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    return c;
  }

  function finish(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // Пиксельный шум: заливка + случайные точки
  function speckle(ctx, size, rng, base, colors, count, maxBlock) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colors[Math.floor(rng() * colors.length) % colors.length];
      const b = maxBlock || 1;
      const w = 1 + Math.floor(rng() * b);
      const h = 1 + Math.floor(rng() * b);
      ctx.fillRect(Math.floor(rng() * size), Math.floor(rng() * size), w, h);
    }
  }

  const builders = {
    // Земля: почти нейтральная, цвет задаётся вершинными цветами чанка
    ground(ctx, size, rng) {
      speckle(ctx, size, rng, 'rgb(198,200,190)', ['rgb(178,182,168)', 'rgb(214,216,204)', 'rgb(164,170,154)', 'rgb(222,224,210)', 'rgb(188,196,176)'], 520, 2);
      // травинки
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = rng() < 0.5 ? 'rgb(160,176,148)' : 'rgb(224,228,212)';
        const x = Math.floor(rng() * size), y = Math.floor(rng() * size);
        ctx.fillRect(x, y, 1, 2);
      }
    },

    // Листва: светлая нейтральная, умножается на сезонный цвет материала
    leaf(ctx, size, rng) {
      speckle(ctx, size, rng, 'rgb(202,216,186)', ['rgb(170,190,150)', 'rgb(226,236,210)', 'rgb(148,172,128)', 'rgb(238,244,222)'], 460, 2);
    },

    // Кора: вертикальные полосы и трещины
    bark(ctx, size, rng) {
      ctx.fillStyle = 'rgb(160,132,100)';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 70; i++) {
        const colors = ['rgb(110,84,60)', 'rgb(126,98,70)', 'rgb(184,158,122)', 'rgb(88,66,46)', 'rgb(144,116,86)'];
        ctx.fillStyle = colors[Math.floor(rng() * colors.length) % colors.length];
        const x = Math.floor(rng() * size);
        const y = Math.floor(rng() * size);
        const h = 3 + Math.floor(rng() * 9);
        const w = 1 + Math.floor(rng() * 3);
        ctx.fillRect(x, y, w, h);
      }
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = 'rgb(84,62,44)';
        ctx.fillRect(0, Math.floor(rng() * size), size, 1);
      }
    },

    // Дерево (доски): горизонтальные половицы
    wood(ctx, size, rng) {
      ctx.fillStyle = 'rgb(184,146,98)';
      ctx.fillRect(0, 0, size, size);
      for (let row = 0; row < size; row += 8) {
        ctx.fillStyle = 'rgb(104,78,50)';
        ctx.fillRect(0, row, size, 1);
        ctx.fillStyle = 'rgb(206,170,120)';
        ctx.fillRect(0, row + 1, size, 1);
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = rng() < 0.5 ? 'rgb(160,124,82)' : 'rgb(198,160,112)';
          ctx.fillRect(Math.floor(rng() * size), row + 2 + Math.floor(rng() * 5), 1 + Math.floor(rng() * 4), 1);
        }
        ctx.fillStyle = 'rgb(70,54,38)';
        ctx.fillRect(Math.floor(rng() * size), row + 3, 1, 1);
      }
    },

    // Вода: волнистые полосы
    water(ctx, size, rng) {
      ctx.fillStyle = 'rgb(110,158,178)';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 44; i++) {
        const colors = ['rgb(84,136,158)', 'rgb(140,186,204)', 'rgb(72,118,138)', 'rgb(174,212,226)', 'rgb(98,146,166)'];
        ctx.fillStyle = colors[Math.floor(rng() * colors.length) % colors.length];
        const y = Math.floor(rng() * size);
        const x = Math.floor(rng() * size);
        const w = 2 + Math.floor(rng() * 7);
        ctx.fillRect(x, y, w, 1);
      }
    },

    // Мох: пушистый зелёный шум
    moss(ctx, size, rng) {
      speckle(ctx, size, rng, 'rgb(140,168,108)', ['rgb(100,130,74)', 'rgb(170,198,134)', 'rgb(84,112,62)', 'rgb(188,212,152)'], 380, 2);
    }
  };

  function build(name) {
    const size = 32;
    const canvas = makeCanvas(size);
    const ctx = canvas.getContext('2d');
    const rng = R.RNG.mulberry32(R.RNG.hashString('tex_' + name));
    builders[name](ctx, size, rng);
    cache[name] = finish(canvas);
  }

  const Textures = {
    init() {
      const names = Object.keys(builders);
      for (let i = 0; i < names.length; i++) {
        if (!cache[names[i]]) build(names[i]);
      }
    },
    get(name) {
      if (!cache[name]) build(name);
      return cache[name];
    },
    disposeAll() {
      for (const k in cache) { if (cache[k].dispose) cache[k].dispose(); delete cache[k]; }
    }
  };

  R.Textures = Textures;
})();
