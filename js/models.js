// models.js — low-poly фабрики: Ричи, хищники, дупло, POI, ресурсы, дождь и кольцо «Эха»
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  let mats = {};
  let geos = {};
  const resCache = {};

  function m(geoKey, geoFactory, matName, opts) {
    opts = opts || {};
    if (!geos[geoKey]) geos[geoKey] = geoFactory();
    const mesh = new THREE.Mesh(geos[geoKey], mats[matName]);
    if (opts.p) mesh.position.set(opts.p[0], opts.p[1], opts.p[2]);
    if (opts.r) mesh.rotation.set(opts.r[0], opts.r[1], opts.r[2]);
    if (opts.s) {
      if (typeof opts.s === 'number') mesh.scale.setScalar(opts.s);
      else mesh.scale.set(opts.s[0], opts.s[1], opts.s[2]);
    }
    mesh.castShadow = true;
    return mesh;
  }

  function defMat(name, params) {
    mats[name] = new THREE.MeshLambertMaterial(Object.assign({ flatShading: true }, params));
  }

  // ---------- Ресурсы (InstancedMesh) ----------
  const RESOURCE_DEFS = {
    seeds:        { geo: ['res_seed', () => new THREE.BoxGeometry(0.22, 0.07, 0.3)], color: 0x4a3624, emissive: 0x1a1208, yOff: 0.08, scale: 1 },
    berries:      { geo: ['res_berry', () => new THREE.IcosahedronGeometry(0.17, 0)], color: 0xd83a4a, emissive: 0x3a0810, yOff: 0.17 },
    bugs:         { geo: ['res_bug', () => new THREE.BoxGeometry(0.26, 0.11, 0.17)], color: 0x5a4632, emissive: 0x120c06, yOff: 0.09 },
    branches:     { geo: ['res_branch', () => new THREE.CylinderGeometry(0.035, 0.055, 0.62, 4)], color: 0x8a5e36, yOff: 0.12, tilt: 1.25 },
    moss:         { geo: ['res_moss', () => new THREE.BoxGeometry(0.38, 0.13, 0.38)], color: 0x5f8a44, yOff: 0.07 },
    grass:        { geo: ['res_grass', () => new THREE.ConeGeometry(0.12, 0.42, 4)], color: 0x7fbb50, yOff: 0.21 },
    clay:         { geo: ['res_clay', () => new THREE.IcosahedronGeometry(0.2, 0)], color: 0xa86a3a, yOff: 0.15 },
    bark:         { geo: ['res_bark', () => new THREE.BoxGeometry(0.36, 0.1, 0.24)], color: 0x7a5434, yOff: 0.09 },
    leaves:       { geo: ['res_leaf', () => new THREE.BoxGeometry(0.3, 0.05, 0.22)], color: 0x6aa844, emissive: 0x0c1608, yOff: 0.08 },
    feathers:     { geo: ['res_feather', () => new THREE.BoxGeometry(0.07, 0.03, 0.38)], color: 0xf2f2e4, emissive: 0x262622, yOff: 0.07 },
    shinies:      { geo: ['res_shiny', () => new THREE.OctahedronGeometry(0.17, 0)], color: 0xbfe8ff, emissive: 0x3a6a88, yOff: 0.2 },
    fireflies:    { geo: ['res_firefly', () => new THREE.SphereGeometry(0.09, 5, 3)], color: 0xfff0a0, emissive: 0x9a8a30, yOff: 0.3 },
    acorns:       { geo: ['res_acorn', () => new THREE.SphereGeometry(0.16, 5, 4)], color: 0xb8863a, emissive: 0x1a1004, yOff: 0.15 },
    driedBerry:   { geo: ['res_dried', () => new THREE.IcosahedronGeometry(0.15, 0)], color: 0x6a2a2a, emissive: 0x1a0505, yOff: 0.15 }
  };

  function getResourceDef(type) {
    if (resCache[type]) return resCache[type];
    const d = RESOURCE_DEFS[type] || RESOURCE_DEFS.seeds;
    if (!geos[d.geo[0]]) geos[d.geo[0]] = d.geo[1]();
    const mat = new THREE.MeshLambertMaterial({
      color: d.color, emissive: d.emissive || 0x000000, flatShading: true
    });
    resCache[type] = { geometry: geos[d.geo[0]], material: mat, yOff: d.yOff || 0.1, tilt: d.tilt || 0, scale: d.scale || 1 };
    return resCache[type];
  }

  // ---------- Материалы ----------
  function initMaterials() {
    const leafTex = R.Textures.get('leaf');
    const barkTex = R.Textures.get('bark');
    const mossTex = R.Textures.get('moss');
    const woodTex = R.Textures.get('wood');

    // Ричи
    defMat('richiBody', { color: 0x4fa83c });
    defMat('richiHead', { color: 0x62c04a });
    defMat('richiWing', { color: 0x3d9236 });
    defMat('richiRing', { color: 0xff5a22, emissive: 0x6a1c00 });
    defMat('richiBeak', { color: 0xf0a030 });
    defMat('richiEye', { color: 0x0c0c0c });

    // Ястреб
    defMat('hawkBody', { color: 0x6b4a30 });
    defMat('hawkWing', { color: 0x573a24 });
    defMat('hawkHead', { color: 0x8a6a48 });
    defMat('beakYellow', { color: 0xe8c040 });

    // Сова
    defMat('owlBody', { color: 0x7c6c5a });
    defMat('owlWing', { color: 0x5f5142 });
    defMat('owlEye', { color: 0xffc040, emissive: 0x5a3a00 });
    defMat('owlBeak', { color: 0x3a2a1c });

    // Цапля
    defMat('heronBody', { color: 0x8aa2b0 });
    defMat('heronWing', { color: 0x6a8290 });
    defMat('heronBeak', { color: 0xe8c040 });
    defMat('heronLeg', { color: 0x5a4a3a });

    // Щука
    defMat('pikeBody', { color: 0x4a6a48 });
    defMat('pikeFin', { color: 0x354a30 });

    // Куница
    defMat('martenBody', { color: 0x6a4528 });
    defMat('martenHead', { color: 0x8a6038 });
    defMat('martenTail', { color: 0x5a3a22 });

    // Мир
    defMat('trunkMat', { color: 0xb08a68, map: barkTex });
    defMat('driftwoodMat', { color: 0xa08060, map: barkTex });
    defMat('treeLeaf', { color: 0x4f923c, map: leafTex });
    defMat('bushMat', { color: 0x4a8438, map: leafTex });
    defMat('reedMat', { color: 0x9aa85a });
    defMat('camoLeaf', { color: 0x5a8a3a, map: leafTex });

    // Дупло
    defMat('hollowBark', { color: 0x9a7a58, map: barkTex });
    defMat('hollowDark', { color: 0x120d0a });
    defMat('nestMat', { color: 0x9a7440 });
    defMat('insulationMat', { color: 0x9ec07a, map: mossTex, side: THREE.DoubleSide });
    defMat('lampMat', { color: 0xfff2a0, emissive: 0xb8a020 });
    defMat('plankMat', { color: 0xc8a878, map: woodTex });
    defMat('shinyMat', { color: 0xbfe8ff, emissive: 0x3a6a88 });
    defMat('garlandA', { color: 0xffe9a0 });
    defMat('garlandB', { color: 0x7fc8ff });
    defMat('curtainMat', { color: 0x6a9a44, map: leafTex });
    defMat('feederMat', { color: 0xc8a878, map: woodTex });
    defMat('beddingMat', { color: 0xe2c07a });
    defMat('glowMossMat', { color: 0x9ad060, emissive: 0x3a5a20 });
    defMat('pillowMat', { color: 0xf4eedc });

    // POI
    defMat('poiLog', { color: 0x9a7a58, map: barkTex });
    defMat('poiClayMound', { color: 0x9a7a50 });
    defMat('mistGround', { color: 0xd8e8ea });
    defMat('fogPuff', { color: 0xe8f4f6, transparent: true, opacity: 0.28, depthWrite: false });
    defMat('poiNest', { color: 0x8a6a3a });
    defMat('nestInner', { color: 0x3a2a1c });
    defMat('puddleMat', { color: 0x3f6a7c, transparent: true, opacity: 0.85 });
  }

  function init() {
    mats = {};
    geos = {};
    initMaterials();
  }

  // ======================================================
  //  РИЧИ
  // ======================================================
  function createRichie() {
    const g = new THREE.Group();
    const body = m('richi_body', () => new THREE.IcosahedronGeometry(0.3, 0), 'richiBody', { p: [0, 0, 0], s: [0.9, 0.85, 1.4] });
    const head = m('richi_head', () => new THREE.IcosahedronGeometry(0.2, 0), 'richiHead', { p: [0, 0.16, 0.4] });
    const ring = m('richi_ring', () => new THREE.TorusGeometry(0.155, 0.045, 4, 8), 'richiRing', { p: [0, 0.1, 0.23] });
    const beak = m('richi_beak', () => new THREE.ConeGeometry(0.075, 0.22, 4), 'richiBeak', { p: [0, 0.15, 0.62], r: [Math.PI / 2, 0, 0] });
    const eyeL = m('richi_eye', () => new THREE.BoxGeometry(0.05, 0.05, 0.03), 'richiEye', { p: [-0.11, 0.22, 0.51] });
    const eyeR = m('richi_eye', () => new THREE.BoxGeometry(0.05, 0.05, 0.03), 'richiEye', { p: [0.11, 0.22, 0.51] });

    const wingL = new THREE.Group();
    wingL.position.set(-0.17, 0.08, 0.02);
    wingL.add(m('richi_wing', () => new THREE.BoxGeometry(0.52, 0.045, 0.3), 'richiWing', { p: [-0.26, 0, 0] }));
    const wingR = new THREE.Group();
    wingR.position.set(0.17, 0.08, 0.02);
    wingR.add(m('richi_wing2', () => new THREE.BoxGeometry(0.52, 0.045, 0.3), 'richiWing', { p: [0.26, 0, 0] }));

    const tail = m('richi_tail', () => new THREE.ConeGeometry(0.12, 0.52, 4), 'richiWing', { p: [0, 0.02, -0.44], r: [-Math.PI / 2, 0, 0] });

    g.add(body, head, ring, beak, eyeL, eyeR, wingL, wingR, tail);
    g.scale.setScalar(R.CONFIG.PLAYER.MODEL_SCALE);
    g.userData = { wingL, wingR, tail, body, head };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  // ======================================================
  //  ХИЩНИКИ
  // ======================================================
  function createHawk() {
    const g = new THREE.Group();
    g.add(m('hawk_body', () => new THREE.BoxGeometry(0.3, 0.22, 0.62), 'hawkBody'));
    g.add(m('hawk_head', () => new THREE.IcosahedronGeometry(0.17, 0), 'hawkHead', { p: [0, 0.07, 0.37] }));
    g.add(m('hawk_beak', () => new THREE.ConeGeometry(0.055, 0.18, 4), 'beakYellow', { p: [0, 0.04, 0.55], r: [Math.PI / 2, 0, 0] }));
    const wingL = new THREE.Group();
    wingL.position.set(-0.15, 0.06, 0.02);
    wingL.add(m('hawk_wing', () => new THREE.BoxGeometry(0.86, 0.04, 0.34), 'hawkWing', { p: [-0.43, 0, 0] }));
    const wingR = new THREE.Group();
    wingR.position.set(0.15, 0.06, 0.02);
    wingR.add(m('hawk_wing2', () => new THREE.BoxGeometry(0.86, 0.04, 0.34), 'hawkWing', { p: [0.43, 0, 0] }));
    const tail = m('hawk_tail', () => new THREE.BoxGeometry(0.24, 0.035, 0.38), 'hawkWing', { p: [0, 0, -0.46] });
    g.add(wingL, wingR, tail);
    g.userData = { wingL, wingR, tail };
    g.scale.setScalar(1.25);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function createOwl() {
    const g = new THREE.Group();
    g.add(m('owl_body', () => new THREE.IcosahedronGeometry(0.3, 0), 'owlBody', { s: [1, 1.1, 0.9] }));
    g.add(m('owl_head', () => new THREE.IcosahedronGeometry(0.24, 0), 'owlBody', { p: [0, 0.22, 0.1] }));
    g.add(m('owl_eye', () => new THREE.SphereGeometry(0.065, 5, 4), 'owlEye', { p: [-0.1, 0.26, 0.3] }));
    g.add(m('owl_eye2', () => new THREE.SphereGeometry(0.065, 5, 4), 'owlEye', { p: [0.1, 0.26, 0.3] }));
    g.add(m('owl_beak', () => new THREE.ConeGeometry(0.04, 0.13, 4), 'owlBeak', { p: [0, 0.17, 0.38], r: [Math.PI / 2, 0, 0] }));
    g.add(m('owl_ear', () => new THREE.ConeGeometry(0.05, 0.16, 4), 'owlWing', { p: [-0.13, 0.46, 0.08] }));
    g.add(m('owl_ear2', () => new THREE.ConeGeometry(0.05, 0.16, 4), 'owlWing', { p: [0.13, 0.46, 0.08] }));
    const wingL = new THREE.Group();
    wingL.position.set(-0.2, 0.06, 0);
    wingL.add(m('owl_wing', () => new THREE.BoxGeometry(0.72, 0.05, 0.38), 'owlWing', { p: [-0.36, 0, 0] }));
    const wingR = new THREE.Group();
    wingR.position.set(0.2, 0.06, 0);
    wingR.add(m('owl_wing2', () => new THREE.BoxGeometry(0.72, 0.05, 0.38), 'owlWing', { p: [0.36, 0, 0] }));
    g.add(wingL, wingR);
    g.userData = { wingL, wingR };
    g.scale.setScalar(1.2);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function createHeron() {
    const g = new THREE.Group();
    // ноги
    g.add(m('heron_leg', () => new THREE.CylinderGeometry(0.025, 0.025, 0.75, 4), 'heronLeg', { p: [-0.08, 0.37, 0] }));
    g.add(m('heron_leg2', () => new THREE.CylinderGeometry(0.025, 0.025, 0.75, 4), 'heronLeg', { p: [0.08, 0.37, 0] }));
    // тело
    g.add(m('heron_body', () => new THREE.IcosahedronGeometry(0.26, 0), 'heronBody', { p: [0, 0.9, 0], s: [0.85, 0.9, 1.35] }));
    g.add(m('heron_wing', () => new THREE.BoxGeometry(0.07, 0.3, 0.46), 'heronWing', { p: [-0.22, 0.92, -0.02] }));
    g.add(m('heron_wing2', () => new THREE.BoxGeometry(0.07, 0.3, 0.46), 'heronWing', { p: [0.22, 0.92, -0.02] }));
    // шея + голова + клюв в отдельной группе для клевка
    const neck = new THREE.Group();
    neck.position.set(0, 1.0, 0.08);
    neck.add(m('heron_neck', () => new THREE.CylinderGeometry(0.05, 0.075, 0.55, 5), 'heronBody', { p: [0, 0.26, 0.12], r: [-0.35, 0, 0] }));
    neck.add(m('heron_head', () => new THREE.IcosahedronGeometry(0.115, 0), 'heronBody', { p: [0, 0.53, 0.24] }));
    neck.add(m('heron_beak', () => new THREE.ConeGeometry(0.045, 0.42, 4), 'heronBeak', { p: [0, 0.52, 0.52], r: [Math.PI / 2, 0, 0] }));
    neck.add(m('heron_eye', () => new THREE.BoxGeometry(0.035, 0.035, 0.03), 'richiEye', { p: [-0.08, 0.57, 0.32] }));
    neck.add(m('heron_eye2', () => new THREE.BoxGeometry(0.035, 0.035, 0.03), 'richiEye', { p: [0.08, 0.57, 0.32] }));
    g.add(neck);
    g.userData = { neck };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function createPike() {
    const g = new THREE.Group();
    g.add(m('pike_body', () => new THREE.BoxGeometry(0.22, 0.18, 1.05), 'pikeBody'));
    g.add(m('pike_head', () => new THREE.IcosahedronGeometry(0.16, 0), 'pikeBody', { p: [0, 0, 0.55], s: [1, 0.9, 1.15] }));
    g.add(m('pike_fin', () => new THREE.BoxGeometry(0.04, 0.16, 0.3), 'pikeFin', { p: [0, 0.16, -0.1] }));
    g.add(m('pike_eye', () => new THREE.BoxGeometry(0.04, 0.04, 0.03), 'owlEye', { p: [-0.12, 0.06, 0.6] }));
    g.add(m('pike_eye2', () => new THREE.BoxGeometry(0.04, 0.04, 0.03), 'owlEye', { p: [0.12, 0.06, 0.6] }));
    const tail = new THREE.Group();
    tail.position.set(0, 0, -0.52);
    tail.add(m('pike_tail', () => new THREE.BoxGeometry(0.06, 0.26, 0.34), 'pikeFin', { p: [0, 0, -0.16] }));
    g.add(tail);
    g.userData = { tail };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function createMarten() {
    const g = new THREE.Group();
    g.add(m('marten_body', () => new THREE.IcosahedronGeometry(0.2, 0), 'martenBody', { s: [0.85, 0.8, 1.95] }));
    g.add(m('marten_head', () => new THREE.IcosahedronGeometry(0.15, 0), 'martenHead', { p: [0, 0.04, 0.42], s: [1, 0.9, 1.05] }));
    g.add(m('marten_ear', () => new THREE.ConeGeometry(0.05, 0.12, 4), 'martenHead', { p: [-0.09, 0.17, 0.38] }));
    g.add(m('marten_ear2', () => new THREE.ConeGeometry(0.05, 0.12, 4), 'martenHead', { p: [0.09, 0.17, 0.38] }));
    g.add(m('marten_eye', () => new THREE.BoxGeometry(0.035, 0.035, 0.03), 'richiEye', { p: [-0.1, 0.08, 0.53] }));
    g.add(m('marten_eye2', () => new THREE.BoxGeometry(0.035, 0.035, 0.03), 'richiEye', { p: [0.1, 0.08, 0.53] }));
    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.36);
    tail.add(m('marten_tail', () => new THREE.ConeGeometry(0.11, 0.6, 4), 'martenTail', { p: [0, 0, -0.3], r: [-Math.PI / 2, 0, 0] }));
    g.add(tail);
    g.userData = { tail };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  // ======================================================
  //  ДУПЛО (база)
  // ======================================================
  function createHollow() {
    const g = new THREE.Group();
    const parts = {};

    // Ствол
    g.add(m('hollow_trunk', () => new THREE.CylinderGeometry(1.3, 1.8, 6.2, 6), 'hollowBark', { p: [0, 3.1, 0] }));
    // Пара сучьев
    g.add(m('hollow_branch1', () => new THREE.CylinderGeometry(0.22, 0.38, 2.0, 5), 'hollowBark', { p: [-1.5, 4.3, 0.2], r: [0, 0, 1.05] }));
    g.add(m('hollow_branch2', () => new THREE.CylinderGeometry(0.2, 0.34, 1.8, 5), 'hollowBark', { p: [1.45, 4.5, -0.3], r: [0, 0, -1.0] }));
    // Крона (3 конуса)
    g.add(m('hollow_canopy', () => new THREE.ConeGeometry(2.9, 3.6, 6), 'treeLeaf', { p: [0, 7.6, 0] }));
    g.add(m('hollow_canopy2', () => new THREE.ConeGeometry(2.9, 3.6, 6), 'treeLeaf', { p: [-1.7, 6.3, 0.4], s: 0.62 }));
    g.add(m('hollow_canopy3', () => new THREE.ConeGeometry(2.9, 3.6, 6), 'treeLeaf', { p: [1.7, 6.6, -0.4], s: 0.58 }));
    // Вход (вынесен за поверхность ствола, чтобы не перекрывался им)
    g.add(m('hollow_frame', () => new THREE.BoxGeometry(1.3, 1.7, 0.16), 'hollowBark', { p: [0, 2.25, 1.62] }));
    g.add(m('hollow_opening', () => new THREE.BoxGeometry(0.95, 1.35, 0.16), 'hollowDark', { p: [0, 2.2, 1.72] }));

    // ---------- Апгрейды (скрыты, пока не построены) ----------
    // Гнездо
    parts.nest = new THREE.Group();
    parts.nest.add(m('nest_ring', () => new THREE.TorusGeometry(0.52, 0.2, 4, 7), 'nestMat', { p: [1.55, 4.65, 0.5], r: [Math.PI / 2, 0, 0] }));
    parts.nest.add(m('nest_twig', () => new THREE.CylinderGeometry(0.04, 0.05, 1.1, 4), 'nestMat', { p: [1.45, 4.5, 0.2], r: [0, 0, 1.4] }));
    g.add(parts.nest);

    // Утепление (моховой поясок)
    parts.insulation = new THREE.Group();
    parts.insulation.add(m('insulation_band', () => new THREE.CylinderGeometry(1.86, 1.98, 1.05, 6, 1, true), 'insulationMat', { p: [0, 1.0, 0] }));
    parts.insulation.add(m('insulation_moss1', () => new THREE.BoxGeometry(0.5, 0.25, 0.3), 'insulationMat', { p: [0.9, 1.35, 1.35] }));
    parts.insulation.add(m('insulation_moss2', () => new THREE.BoxGeometry(0.45, 0.22, 0.3), 'insulationMat', { p: [-1.2, 0.9, 1.1] }));
    g.add(parts.insulation);

    // Маскировка входа
    parts.camouflage = new THREE.Group();
    parts.camouflage.add(m('camo_panel', () => new THREE.BoxGeometry(1.12, 1.58, 0.1), 'camoLeaf', { p: [0, 2.2, 1.84] }));
    parts.camouflage.add(m('camo_leaf1', () => new THREE.BoxGeometry(0.42, 0.5, 0.08), 'camoLeaf', { p: [-0.35, 2.8, 1.9], r: [0, 0, 0.35] }));
    parts.camouflage.add(m('camo_leaf2', () => new THREE.BoxGeometry(0.4, 0.46, 0.08), 'camoLeaf', { p: [0.38, 1.7, 1.9], r: [0, 0, -0.4] }));
    g.add(parts.camouflage);

    // Фонарь-светлячок
    parts.fireflyLamp = new THREE.Group();
    parts.fireflyLamp.add(m('lamp_rod', () => new THREE.BoxGeometry(0.06, 0.7, 0.06), 'plankMat', { p: [1.2, 3.4, 1.15], r: [0, 0, -0.5] }));
    parts.fireflyLamp.add(m('lamp_bulb', () => new THREE.SphereGeometry(0.15, 5, 4), 'lampMat', { p: [1.42, 3.06, 1.15] }));
    g.add(parts.fireflyLamp);

    // Мостик + соседнее дерево
    parts.bridge = new THREE.Group();
    parts.bridge.add(m('neighbor_trunk', () => new THREE.CylinderGeometry(0.65, 0.95, 5.2, 6), 'hollowBark', { p: [-5.6, 2.6, -2.6] }));
    parts.bridge.add(m('neighbor_canopy', () => new THREE.ConeGeometry(2.0, 2.7, 6), 'treeLeaf', { p: [-5.6, 6.0, -2.6] }));
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const px = -1.35 - t * 3.75;
      const py = 4.35 - t * 0.35 + Math.sin(t * Math.PI) * 0.08;
      const pz = -0.35 - t * 2.05;
      parts.bridge.add(m('bridge_plank' + (i % 2), () => new THREE.BoxGeometry(0.7, 0.09, 0.62), 'plankMat', { p: [px, py, pz], r: [0, -0.5, 0] }));
    }
    g.add(parts.bridge);

    // Жёрдочка
    parts.perch = new THREE.Group();
    parts.perch.add(m('perch_stick', () => new THREE.CylinderGeometry(0.045, 0.045, 1.1, 4), 'plankMat', { p: [0.95, 2.12, 1.98], r: [0, 0, Math.PI / 2] }));
    parts.perch.add(m('perch_post', () => new THREE.BoxGeometry(0.08, 0.5, 0.08), 'plankMat', { p: [1.42, 1.88, 1.92] }));
    g.add(parts.perch);

    // Перьевая гирлянда
    parts.featherGarland = new THREE.Group();
    parts.featherGarland.add(m('garland_rod', () => new THREE.CylinderGeometry(0.025, 0.025, 1.65, 4), 'plankMat', { p: [0, 3.32, 1.86], r: [0, 0, Math.PI / 2] }));
    for (let i = 0; i < 5; i++) {
      const matName = i % 2 === 0 ? 'garlandA' : 'garlandB';
      parts.featherGarland.add(m('garland_flag' + (i % 2), () => new THREE.BoxGeometry(0.09, 0.26, 0.04), matName, { p: [-0.64 + i * 0.32, 3.16, 1.88] }));
    }
    g.add(parts.featherGarland);

    // Листья-занавеска
    parts.leafCurtain = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      parts.leafCurtain.add(m('curtain_leaf' + (i % 2), () => new THREE.BoxGeometry(0.22, 0.62 + (i % 2) * 0.12, 0.05), 'curtainMat', { p: [-0.46 + i * 0.23, 2.95, 1.9], r: [0, 0, (i - 2) * 0.05] }));
    }
    g.add(parts.leafCurtain);

    // Блестяшка на стену
    parts.wallShiny = new THREE.Group();
    parts.wallShiny.add(m('wall_shiny', () => new THREE.OctahedronGeometry(0.15, 0), 'shinyMat', { p: [-0.95, 2.6, 1.36] }));
    g.add(parts.wallShiny);

    // Кормушка
    parts.feeder = new THREE.Group();
    parts.feeder.add(m('feeder_box', () => new THREE.BoxGeometry(0.62, 0.18, 0.42), 'feederMat', { p: [2.05, 1.55, 1.8] }));
    parts.feeder.add(m('feeder_post', () => new THREE.BoxGeometry(0.1, 1.0, 0.1), 'plankMat', { p: [2.05, 1.05, 1.65] }));
    g.add(parts.feeder);

    // Тёплая подстилка
    parts.warmBedding = new THREE.Group();
    parts.warmBedding.add(m('bedding', () => new THREE.BoxGeometry(0.98, 0.12, 0.58), 'beddingMat', { p: [0, 1.6, 1.74] }));
    g.add(parts.warmBedding);

    // Светящийся мох
    parts.glowingMoss = new THREE.Group();
    parts.glowingMoss.add(m('glow_moss1', () => new THREE.BoxGeometry(0.3, 0.12, 0.08), 'glowMossMat', { p: [0.95, 3.7, 1.25] }));
    parts.glowingMoss.add(m('glow_moss2', () => new THREE.BoxGeometry(0.26, 0.1, 0.08), 'glowMossMat', { p: [-1.05, 1.9, 1.25] }));
    parts.glowingMoss.add(m('glow_moss3', () => new THREE.BoxGeometry(0.28, 0.1, 0.08), 'glowMossMat', { p: [0.7, 2.95, 1.38] }));
    g.add(parts.glowingMoss);

    // Ветряной колокольчик
    parts.windChime = new THREE.Group();
    parts.windChime.add(m('chime_rod', () => new THREE.BoxGeometry(0.05, 0.5, 0.05), 'plankMat', { p: [1.45, 3.15, 1.62], r: [0, 0, 0.3] }));
    parts.windChime.add(m('chime_1', () => new THREE.BoxGeometry(0.06, 0.18, 0.06), 'shinyMat', { p: [1.56, 2.86, 1.62] }));
    parts.windChime.add(m('chime_2', () => new THREE.BoxGeometry(0.06, 0.14, 0.06), 'shinyMat', { p: [1.68, 2.94, 1.55] }));
    g.add(parts.windChime);

    // Подушка из пуха
    parts.downPillow = new THREE.Group();
    parts.downPillow.add(m('pillow', () => new THREE.BoxGeometry(0.48, 0.13, 0.36), 'pillowMat', { p: [0.08, 1.75, 1.84] }));
    g.add(parts.downPillow);

    for (const k in parts) {
      parts[k].visible = false;
      const ud = parts[k].userData;
      parts[k].traverse(o => { if (o.isMesh) o.castShadow = true; });
    }

    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData = { parts };
    return g;
  }

  function refreshHollow(hollowGroup, upgrades) {
    if (!hollowGroup) return;
    const parts = hollowGroup.userData.parts || {};
    for (const k in parts) {
      const lvl = (upgrades && upgrades[k]) || 0;
      parts[k].visible = lvl > 0;
    }
  }

  // ======================================================
  //  POI
  // ======================================================
  function createPoiModel(type) {
    const g = new THREE.Group();
    if (type === 'oldOak') {
      g.add(m('poi_oak_trunk', () => new THREE.CylinderGeometry(1.15, 1.65, 6.4, 6), 'hollowBark', { p: [0, 3.2, 0] }));
      g.add(m('poi_oak_canopy', () => new THREE.ConeGeometry(3.1, 3.9, 6), 'treeLeaf', { p: [0, 8.1, 0] }));
      g.add(m('poi_oak_canopy2', () => new THREE.ConeGeometry(3.1, 3.9, 6), 'treeLeaf', { p: [-1.9, 6.6, 0.5], s: 0.6 }));
      g.add(m('poi_oak_canopy3', () => new THREE.ConeGeometry(3.1, 3.9, 6), 'treeLeaf', { p: [1.9, 6.9, -0.5], s: 0.58 }));
      g.add(m('poi_oak_hole', () => new THREE.BoxGeometry(0.5, 0.7, 0.12), 'hollowDark', { p: [0, 2.4, 1.52] }));
    } else if (type === 'beaverDam') {
      for (let i = 0; i < 6; i++) {
        g.add(m('poi_log' + (i % 3), () => new THREE.CylinderGeometry(0.16, 0.2, 2.8, 5), 'poiLog', {
          p: [(i - 2.5) * 0.28, 0.22 + (i % 2) * 0.32, (i % 3 - 1) * 0.35],
          r: [0, 0.15 * (i - 2), Math.PI / 2]
        }));
      }
      g.add(m('poi_mound', () => new THREE.DodecahedronGeometry(0.75, 0), 'poiClayMound', { p: [0.9, 0.35, 0.8], s: [1.2, 0.7, 1.2] }));
      g.add(m('poi_stick', () => new THREE.BoxGeometry(0.08, 0.08, 1.4), 'poiLog', { p: [-1.0, 0.5, -0.6], r: [0.3, 0.6, 0.2] }));
    } else if (type === 'mistIsland') {
      const disc = m('poi_mist_disc', () => new THREE.CircleGeometry(3.8, 8), 'mistGround', { p: [0, 0.05, 0], r: [-Math.PI / 2, 0, 0] });
      disc.receiveShadow = true;
      g.add(disc);
      const puffs = [[0, 0.9, 0, 1.5], [-1.4, 0.7, 0.6, 1.0], [1.2, 0.8, -0.7, 1.1], [0.4, 1.4, 0.8, 0.8]];
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        g.add(m('poi_fog_puff', () => new THREE.IcosahedronGeometry(0.9, 0), 'fogPuff', { p: [p[0], p[1], p[2]], s: [p[3] * 1.5, p[3] * 0.42, p[3] * 1.25] }));
      }
      g.add(m('poi_mist_stone', () => new THREE.DodecahedronGeometry(0.35, 0), 'poiClayMound', { p: [-0.8, 0.3, -0.5] }));
    } else if (type === 'oldNest') {
      const t = m('poi_nest_torus', () => new THREE.TorusGeometry(1.05, 0.36, 4, 8), 'poiNest', { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0] });
      g.add(t);
      g.add(m('poi_nest_inner', () => new THREE.CylinderGeometry(0.78, 0.78, 0.08, 8), 'nestInner', { p: [0, 0.56, 0] }));
      g.add(m('poi_nest_twig', () => new THREE.BoxGeometry(1.8, 0.07, 0.07), 'poiLog', { p: [0.2, 0.25, 0.8], r: [0, 0.5, 0] }));
      g.add(m('poi_nest_twig2', () => new THREE.BoxGeometry(1.5, 0.07, 0.07), 'poiLog', { p: [-0.4, 0.2, -0.8], r: [0, -0.6, 0] }));
    } else if (type === 'snag') {
      g.add(m('poi_snag_trunk', () => new THREE.CylinderGeometry(0.42, 0.78, 4.4, 5), 'hollowBark', { p: [0, 2.0, 0], r: [0, 0, 0.22] }));
      g.add(m('poi_snag_branch', () => new THREE.CylinderGeometry(0.14, 0.22, 1.8, 4), 'hollowBark', { p: [0.95, 3.0, 0], r: [0, 0, -1.0] }));
      g.add(m('poi_snag_branch2', () => new THREE.CylinderGeometry(0.1, 0.16, 1.3, 4), 'hollowBark', { p: [-0.9, 2.4, 0.2], r: [0, 0, 1.15] }));
      const puddle = m('poi_puddle', () => new THREE.CircleGeometry(2.4, 10), 'puddleMat', { p: [0.3, 0.06, 1.6], r: [-Math.PI / 2, 0, 0] });
      g.add(puddle);
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  // ======================================================
  //  ДОЖДЬ, КОЛЬЦО ЭХА
  // ======================================================
  function createRain(count) {
    const positions = new Float32Array(count * 3);
    const rng = R.RNG.mulberry32(4242);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 26;
      positions[i * 3 + 1] = rng() * 14;
      positions[i * 3 + 2] = (rng() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xb8d8f0, size: 0.1, sizeAttenuation: true, transparent: true, opacity: 0.65, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    return pts;
  }

  function createEchoRing() {
    if (!geos.echo_ring) geos.echo_ring = new THREE.RingGeometry(0.62, 0.88, 20);
    const mat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(geos.echo_ring, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    return mesh;
  }

  function updateSeason(season) {
    if (!mats.treeLeaf) return;
    mats.treeLeaf.color.setHex(season.leaf);
    mats.bushMat.color.setHex(season.bush);
    mats.reedMat.color.setHex(season.reed);
    // маскировка чуть темнее листвы
    mats.camoLeaf.color.setHex(season.leaf).multiplyScalar(0.85);
  }

  R.Models = {
    init,
    createRichie,
    createHawk,
    createOwl,
    createHeron,
    createPike,
    createMarten,
    createHollow,
    refreshHollow,
    createPoiModel,
    createRain,
    createEchoRing,
    getResourceDef,
    updateSeason,
    get materials() { return mats; }
  };
})();
