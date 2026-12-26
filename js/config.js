// config.js — весь баланс и константы игры «Ричи: Дупло у озера»
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  const CONFIG = {
    VERSION: 1,
    SAVE_KEY: 'richi_duplo_save_v1',
    SETTINGS_KEY: 'richi_duplo_settings_v1',

    // ---------------- Мир ----------------
    WORLD: {
      CHUNK: 16,
      RENDER_DIST_MOBILE: 40,
      RENDER_DIST_DESKTOP: 80,
      UNLOAD_FACTOR: 2,
      FLIGHT_HEIGHT: 1.8,
      LAKE: { x: 12, z: 7, r: 8.5 },
      TREE: { x: 0, z: 0, r: 2.6 },
      WATER_LEVEL: -0.35,
      POI_CELL: 64,
      POI_LOAD_PAD: 6,
      POI_DISCOVER_RADIUS: 5.5,
      START_X: 0,
      START_Z: 2.9,
      START_TIME: 0.30,
      SEED_DEFAULT: 20261226,
      RESOURCE_MIN_RESPAWN: 22,
      RESOURCE_BASE_RESPAWN: 70,
      POI_RESOURCE_BASE_RESPAWN: 170,
      POI_CHANCE: 0.5,
      TREE_DENSITY: { deepForest: 9, lightForest: 4, clearing: 1, marsh: 1, shore: 0 },
      BUSH_DENSITY: { deepForest: 4, lightForest: 3, clearing: 2, marsh: 3, shore: 1 },
      REED_DENSITY: { deepForest: 0, lightForest: 0, clearing: 0, marsh: 7, shore: 4 },
      LOG_DENSITY: { deepForest: 2, lightForest: 1, clearing: 0, marsh: 2, shore: 2 }
    },

    // ---------------- Игрок ----------------
    PLAYER: {
      ACCEL: 20,
      MAX_SPEED: 5.4,
      MAX_SPEED_TIRED: 3.0,
      DRAG: 4.2,
      ARRIVE_RADIUS: 0.28,
      DASH_SPEED: 11,
      DASH_COST: 10,
      DASH_COOLDOWN: 1.1,
      ECHO_COOLDOWN: 5,
      ECHO_RADIUS: 18,
      ECHO_DISTRACT: 3,
      PICKUP_RADIUS: 2.0,
      BASE_CARRY: 10,
      CARRY_BAG: 8,
      CARRY_BASKET: 4,
      NEAR_HOLLOW: 3.4,
      SAFE_HOLLOW: 3.4,
      MODEL_SCALE: 1.05
    },

    // ---------------- Потребности ----------------
    NEEDS: {
      HUNGER_DRAIN: 0.30,
      HUNGER_AUTO_EAT: 30,
      ENERGY_FLY: 0.85,
      ENERGY_HOVER: 0.32,
      ENERGY_REST: 8,
      ENERGY_SLEEP: 35,
      WARMTH_NIGHT: 0.22,
      WARMTH_RAIN: 0.22,
      WARMTH_STORM: 0.32,
      WARMTH_WIND: 0.07,
      WARMTH_REGEN_CLEAR_DAY: 0.25,
      WARMTH_REGEN_SLEEP: 0.40,
      WARMTH_REGEN_HOLLOW: 0.12,
      COLD_HEALTH_DRAIN: 1.4,
      HEALTH_REGEN: 0.25,
      HEALTH_REGEN_HUNGER: 65,
      HEALTH_REGEN_WARMTH: 45,
      DEATH_HEALTH: 60,
      DEATH_HUNGER: 55,
      DEATH_WARMTH: 55,
      DEATH_ENERGY: 50,
      DEATH_CARRY_LOSS: 0.5,
      SPOIL_INTERVAL: 180,
      SLEEP_SPEED: 30,
      WAKE_TIME: 0.265
    },

    // ---------------- Время, сезоны, погода ----------------
    TIME: {
      DAY_LENGTH: 300,          // секунд на полные сутки (5 минут)
      SEASON_DURATION: 900,     // ~15 минут на сезон
      WEATHER_MIN: 55,
      WEATHER_MAX: 150,
      EVENT_MIN: 180,
      EVENT_MAX: 420,
      AUTOSAVE_INTERVAL: 10
    },

    SEASONS: [
      { id: 'summer', name: 'ЛЕТО', leaf: 0x4f923c, bush: 0x4a8438, reed: 0x9aa85a, tint: 0x7fae4e, groundMix: 0x000000, groundMixAmt: 0.00,
        foodMul: 1.25, respawnMul: 1.0, warmthMul: 0.85, hungerMul: 1.0, berriesMul: 1.0, waterColor: 0x4a7d92 },
      { id: 'autumn', name: 'ОСЕНЬ', leaf: 0xc27a2a, bush: 0xa86a2a, reed: 0xb09a52, tint: 0xb08a3c, groundMix: 0x9a6a2a, groundMixAmt: 0.34,
        foodMul: 1.1, respawnMul: 0.95, warmthMul: 1.0, hungerMul: 0.95, berriesMul: 1.7, waterColor: 0x4a6f84 },
      { id: 'winter', name: 'ЗИМА', leaf: 0x8a9a8e, bush: 0x8a9a90, reed: 0x9a9a84, tint: 0xdfe7ea, groundMix: 0xdfe7ea, groundMixAmt: 0.78,
        foodMul: 0.5, respawnMul: 0.75, warmthMul: 1.6, hungerMul: 1.12, berriesMul: 0.4, waterColor: 0x9ab8c6 },
      { id: 'spring', name: 'ВЕСНА', leaf: 0x6cae4c, bush: 0x5f9c44, reed: 0x8fb05a, tint: 0x9fd06a, groundMix: 0x9fd06a, groundMixAmt: 0.14,
        foodMul: 1.05, respawnMul: 1.5, warmthMul: 0.95, hungerMul: 1.0, berriesMul: 0.9, waterColor: 0x4f8a9c }
    ],

    WEATHERS: {
      clear: { id: 'clear', name: 'ЯСНО', fog: 0.018, sunMul: 1.0, ambientMul: 1.0, rain: 0, skyMix: 0x000000, skyMixAmt: 0 },
      wind: { id: 'wind', name: 'ВЕТЕР', fog: 0.019, sunMul: 0.92, ambientMul: 0.95, rain: 0, skyMix: 0x8a9498, skyMixAmt: 0.15 },
      rain: { id: 'rain', name: 'ДОЖДЬ', fog: 0.028, sunMul: 0.62, ambientMul: 0.85, rain: 1, skyMix: 0x5a6870, skyMixAmt: 0.55 },
      fog: { id: 'fog', name: 'ТУМАН', fog: 0.050, sunMul: 0.72, ambientMul: 0.95, rain: 0, skyMix: 0xc8d0d0, skyMixAmt: 0.65 },
      storm: { id: 'storm', name: 'ГРОЗА', fog: 0.036, sunMul: 0.48, ambientMul: 0.75, rain: 1, skyMix: 0x3a444c, skyMixAmt: 0.75 }
    },
    WEATHER_WEIGHTS: {
      summer: { clear: 34, wind: 16, rain: 20, fog: 12, storm: 18 },
      autumn: { clear: 22, wind: 24, rain: 26, fog: 16, storm: 12 },
      winter: { clear: 28, wind: 20, rain: 8, fog: 18, storm: 6 },
      spring: { clear: 28, wind: 20, rain: 26, fog: 14, storm: 12 }
    },

    // ---------------- Предметы ----------------
    ITEMS: {
      seeds: { name: 'Семечки', food: true, nutrition: 12, fresh: true },
      berries: { name: 'Ягоды', food: true, nutrition: 18, fresh: true },
      bugs: { name: 'Жуки', food: true, nutrition: 22, fresh: true },
      acorns: { name: 'Жёлуди', food: true, nutrition: 28, fresh: true },
      driedBerry: { name: 'Сушёные ягоды', food: true, nutrition: 34, fresh: false, dried: true },
      branches: { name: 'Ветки' },
      moss: { name: 'Мох' },
      grass: { name: 'Трава' },
      clay: { name: 'Глина' },
      bark: { name: 'Кора' },
      leaves: { name: 'Листья' },
      feathers: { name: 'Перья' },
      shinies: { name: 'Блестяшки' },
      fireflies: { name: 'Светлячки' }
    },
    ITEM_ORDER: ['seeds', 'berries', 'bugs', 'acorns', 'driedBerry', 'branches', 'moss', 'grass', 'clay', 'bark', 'leaves', 'feathers', 'shinies', 'fireflies'],
    FOOD_ORDER: ['driedBerry', 'acorns', 'bugs', 'berries', 'seeds'],

    // Вместимость кладовой еды по уровням апгрейда «Кладовая» (0..3)
    STORAGE_CAPS: [30, 80, 180, 380],
    RAIN_CANOPY_FACTOR: 0.5,
    SNOW_SHIELD_FACTOR: 0.5,

    // ---------------- Рецепты (23) ----------------
    RECIPES: [
      { id: 'driedBerry', name: 'Сушёная ягода', cost: { berries: 2 }, result: { item: 'driedBerry', count: 1 }, desc: 'Сушёные ягоды не портятся и сытнее свежих.' },
      { id: 'nest', name: 'Гнездо', cost: { branches: 5, moss: 3 }, upgrade: 'nest', max: 3, desc: 'Ур. +1: восстановление энергии во сне и в дупле быстрее.' },
      { id: 'insulation', name: 'Утепление', cost: { moss: 3, grass: 2 }, upgrade: 'insulation', max: 3, desc: 'Ур. +1: потери тепла −8% за каждый уровень.' },
      { id: 'camouflage', name: 'Маскировка входа', cost: { leaves: 4, branches: 2 }, upgrade: 'camouflage', max: 2, desc: 'Ур. +1: шанс, что куница не найдёт вход в дупло.' },
      { id: 'storage', name: 'Расширение кладовой', cost: { branches: 5, clay: 3 }, upgrade: 'storage', max: 3, desc: 'Вместимость еды: 30 → 80 → 180 → 380.' },
      { id: 'trap', name: 'Ловушка-прутик', cost: { branches: 3 }, item: 'traps', desc: 'Останавливает куницу на 10 секунд у дупла.' },
      { id: 'fireflyLamp', name: 'Фонарь-светлячок', cost: { fireflies: 1, branches: 1 }, upgrade: 'fireflyLamp', max: 1, desc: 'Светлячок-ночник освещает дупло ночью.' },
      { id: 'bridge', name: 'Мостик', cost: { branches: 4, bark: 2 }, upgrade: 'bridge', max: 1, desc: 'Мостик на соседнее дерево и дополнительная точка сохранения.' },
      { id: 'perch', name: 'Жёрдочка', cost: { branches: 2 }, upgrade: 'perch', max: 1, desc: 'Уютная жёрдочка у входа.' },
      { id: 'featherGarland', name: 'Перьевая гирлянда', cost: { feathers: 3, branches: 1 }, upgrade: 'featherGarland', max: 1, desc: 'Косметика: разноцветные пёрышки над входом.' },
      { id: 'leafCurtain', name: 'Листья-занавеска', cost: { leaves: 3, branches: 1 }, upgrade: 'leafCurtain', max: 1, desc: 'Косметика: занавеска из листьев.' },
      { id: 'wallShiny', name: 'Блестяшка на стену', cost: { shinies: 2 }, upgrade: 'wallShiny', max: 1, desc: 'Косметика: блестящий талисман на стволе.' },
      { id: 'feeder', name: 'Кормушка', cost: { branches: 3, clay: 2 }, upgrade: 'feeder', max: 1, desc: 'Каждое утро в кладовой появляется +1 семечко.' },
      { id: 'warmBedding', name: 'Тёплая подстилка', cost: { grass: 4, feathers: 2 }, upgrade: 'warmBedding', max: 1, desc: 'Тепло расходуется на 15% медленнее.' },
      { id: 'thornBranch', name: 'Колючая ветка', cost: { branches: 3, clay: 2 }, item: 'traps', desc: 'Колючая преграда: ещё одна ловушка для куницы.' },
      { id: 'bag', name: 'Сумка-зоб', cost: { feathers: 4, branches: 2 }, upgrade: 'bag', max: 1, desc: '+8 к переносу добычи в клюве.' },
      { id: 'signalThread', name: 'Сигнальная нить', cost: { feathers: 2, branches: 1 }, upgrade: 'signalThread', max: 1, desc: 'Звенит и предупреждает, когда хищник рядом с дуплом.' },
      { id: 'rainCanopy', name: 'Дождевой навес', cost: { leaves: 3, branches: 2 }, upgrade: 'rainCanopy', max: 1, desc: 'Под дождём и грозой тепло расходуется на 50% медленнее.' },
      { id: 'snowShield', name: 'Снежный щит', cost: { branches: 4, moss: 3 }, upgrade: 'snowShield', max: 1, desc: 'Зимой тепло расходуется на 50% медленнее.' },
      { id: 'basket', name: 'Плетёная корзина', cost: { grass: 5, branches: 2 }, upgrade: 'basket', max: 1, desc: '+4 к переносу добычи в клюве.' },
      { id: 'glowingMoss', name: 'Светящийся мох', cost: { moss: 3, fireflies: 1 }, upgrade: 'glowingMoss', max: 1, desc: 'Светящиеся пятна мха на стволе дупла.' },
      { id: 'windChime', name: 'Ветряной колокольчик', cost: { branches: 2, shinies: 1 }, upgrade: 'windChime', max: 1, desc: 'Перезарядка «Эха» быстрее на 20%.' },
      { id: 'downPillow', name: 'Подушка из пуха', cost: { feathers: 4, grass: 2 }, upgrade: 'downPillow', max: 1, desc: 'Сон восстанавливает энергию заметно быстрее.' }
    ],

    // Названия апгрейдов для вкладки «Интерьер»
    UPGRADES: {
      storage: { name: 'Кладовая', max: 3 },
      nest: { name: 'Гнездо', max: 3 },
      insulation: { name: 'Утепление', max: 3 },
      camouflage: { name: 'Маскировка входа', max: 2 },
      fireflyLamp: { name: 'Фонарь-светлячок', max: 1 },
      bridge: { name: 'Мостик', max: 1 },
      perch: { name: 'Жёрдочка', max: 1 },
      featherGarland: { name: 'Перьевая гирлянда', max: 1 },
      leafCurtain: { name: 'Листья-занавеска', max: 1 },
      wallShiny: { name: 'Блестяшка на стену', max: 1 },
      feeder: { name: 'Кормушка', max: 1 },
      warmBedding: { name: 'Тёплая подстилка', max: 1 },
      bag: { name: 'Сумка-зоб', max: 1 },
      signalThread: { name: 'Сигнальная нить', max: 1 },
      rainCanopy: { name: 'Дождевой навес', max: 1 },
      snowShield: { name: 'Снежный щит', max: 1 },
      basket: { name: 'Плетёная корзина', max: 1 },
      glowingMoss: { name: 'Светящийся мох', max: 1 },
      windChime: { name: 'Ветряной колокольчик', max: 1 },
      downPillow: { name: 'Подушка из пуха', max: 1 },
      traps: { name: 'Ловушки', max: 99 }
    },

    // ---------------- POI ----------------
    POI_TYPES: [
      { id: 'oldOak', name: 'Старый дуб', desc: 'Великан с жёлудями и крупными ветками.',
        resources: [{ type: 'acorns', n: 5 }, { type: 'branches', n: 3 }, { type: 'moss', n: 1 }] },
      { id: 'beaverDam', name: 'Бобровая плотина', desc: 'Поваленные стволы, глина и блестящие находки.',
        resources: [{ type: 'clay', n: 4 }, { type: 'bark', n: 3 }, { type: 'shinies', n: 2 }, { type: 'branches', n: 2 }] },
      { id: 'mistIsland', name: 'Туманный остров', desc: 'Клочок тумана с редкими перьями и светлячками.',
        resources: [{ type: 'feathers', n: 3 }, { type: 'fireflies', n: 4 }, { type: 'shinies', n: 2 }] },
      { id: 'oldNest', name: 'Заброшенное гнездо', desc: 'Здесь остались сушёные ягоды, перья и кора.',
        resources: [{ type: 'driedBerry', n: 3 }, { type: 'feathers', n: 2 }, { type: 'bark', n: 2 }, { type: 'bugs', n: 2 }] },
      { id: 'snag', name: 'Коряга с блестяшками', desc: 'Много блестяшек... но рядом щука.',
        resources: [{ type: 'shinies', n: 6 }, { type: 'bark', n: 2 }] }
    ],

    // ---------------- События ----------------
    EVENTS: [
      { id: 'birdFlock', name: 'Стая птиц', desc: 'Птицы отвлекли хищников на 10 секунд.' },
      { id: 'bugMigration', name: 'Миграция жуков', desc: 'Вокруг полно жуков — успей собрать!' },
      { id: 'thunderstorm', name: 'Гроза', desc: 'Сильный дождь и гром, хищники прячутся.' },
      { id: 'nightRaid', name: 'Ночной налёт', desc: 'К дуплу идёт ещё одна куница!' },
      { id: 'morningFog', name: 'Утренний туман', desc: 'Видимость сильно снижена.' }
    ],

    // ---------------- Достижения ----------------
    ACHIEVEMENTS: [
      { id: 'firstNight', name: 'Первая ночь', desc: 'Пережить первую ночь' },
      { id: 'tenNights', name: '10 ночей', desc: 'Пережить 10 ночей' },
      { id: 'fiftyNights', name: '50 ночей', desc: 'Пережить 50 ночей' },
      { id: 'firstStorage', name: 'Первая кладовая', desc: 'Построить кладовую 1 уровня' },
      { id: 'storage3', name: 'Кладовая 3 ур.', desc: 'Расширить кладовую до 3 уровня' },
      { id: 'firstWinter', name: 'Пережил первую зиму', desc: 'Дожить до весны после первой зимы' },
      { id: 'threeWinters', name: 'Пережил 3 зимы', desc: 'Пережить три зимы' },
      { id: 'allPOI', name: 'Нашёл все POI', desc: 'Открыть все 5 типов редких мест' },
      { id: 'shinies100', name: 'Собрал 100 блестяшек', desc: 'Собрать 100 блестяшек за всё время' },
      { id: 'shinies500', name: 'Собрал 500 блестяшек', desc: 'Собрать 500 блестяшек за всё время' },
      { id: 'hawk10', name: 'Спасся от ястреба 10 раз', desc: 'Уйти от 10 ястребиных атак' },
      { id: 'bridge', name: 'Построил мостик', desc: 'Построить мостик на соседнее дерево' }
    ],

    // ---------------- Хищники ----------------
    PREDATORS: {
      hawk: { damage: 30, detect: 8.5, detectNoise: 5, detectMoving: 2, detectCamo: 2.5, diveSpeed: 9.5, patrolSpeed: 4.2, diveTime: 4.5, hitRadius: 1.3, cooldown: 14 },
      owl: { damage: 22, detect: 12, detectNoise: 4, detectCamo: 3, diveSpeed: 5.5, patrolSpeed: 2.6, diveTime: 5.5, hitRadius: 1.3, cooldown: 16 },
      heron: { damage: 24, detect: 3.4, strikeRadius: 2.6, windup: 0.55, cooldown: 2.5 },
      pike: { damage: 16, detect: 2.0, speed: 1.5, windup: 0.35, cooldown: 3.5, waterHeight: 2.2 },
      marten: { speed: 2.5, gnawTime: 25, trapStun: 10, stealFood: 8, scareRadius: 2.2, camoChancePerLevel: 0.2 }
    },

    RANDOM_NAMES_COLOR: {
      day: '#ffe27a', night: '#9ab8e8', warn: '#ff9a7a'
    }
  };

  R.CONFIG = CONFIG;
})();
