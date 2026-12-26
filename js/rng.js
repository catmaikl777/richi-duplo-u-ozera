// rng.js — сид, детерминированный ГПСЧ и простой value noise
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  // Mulberry32: быстрый детерминированный ГПСЧ
  function mulberry32(a) {
    a = a | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Целочисленный хэш от координат и сида
  function hashInt(x, y, seed) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 144665)) | 0;
    h = h ^ (h >>> 13);
    h = Math.imul(h, 1274126177);
    h = h ^ (h >>> 16);
    return h >>> 0;
  }

  function hash01(x, y, seed) {
    return hashInt(x, y, seed) / 4294967296;
  }

  // ГПСЧ для конкретной ячейки/чанка
  function cellRng(seed, cx, cz, salt) {
    salt = salt || 0;
    return mulberry32(hashInt(cx + salt * 7919, cz + salt * 104729, seed));
  }

  // Гладкий value noise 0..1
  function valueNoise(x, z, seed) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const fx = x - x0, fz = z - z0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fz * fz * (3 - 2 * fz);
    const a = hash01(x0, z0, seed);
    const b = hash01(x0 + 1, z0, seed);
    const c = hash01(x0, z0 + 1, seed);
    const d = hash01(x0 + 1, z0 + 1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  // Фрактальный шум (несколько октав)
  function fbm(x, z, seed, octaves) {
    octaves = octaves || 3;
    let sum = 0, amp = 0.5, norm = 0;
    let fx = x, fz = z;
    for (let i = 0; i < octaves; i++) {
      sum += valueNoise(fx, fz, (seed + i * 1013) | 0) * amp;
      norm += amp;
      amp *= 0.5;
      fx *= 2; fz *= 2;
    }
    return sum / norm;
  }

  function randRange(rng, a, b) { return a + (b - a) * rng(); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  R.RNG = { mulberry32, hashInt, hash01, cellRng, valueNoise, fbm, randRange, pick, hashString };
})();
