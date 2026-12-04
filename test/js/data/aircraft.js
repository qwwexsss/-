// SKYFRONT — самолётный парк.
// vmax — км/ч (индикаторная), thr — тяговооружённость (ускорение u/s² на максимале),
// turn — макс. угловая скорость тангажа (°/с), roll — крен (°/с), hp — прочность,
// radar — дальность РЛС (u), fuel — секунд полёта на максимале, stall — км/ч,
// load — макс. боевая нагрузка (кг), slots — число разных типов вооружения,
// arm — доступные виды вооружения: {id: максимум}, rcs — заметность (1 — обычная),
// tier — уровень (стоимость модернизаций), unlock — 'start' либо id миссии.
// m — модель: архетип + параметры.
var SF = window.SF || (window.SF = {});

SF.CLASSES = {
  fighter: 'Истребитель', multirole: 'Многоцелевой', interceptor: 'Перехватчик', attacker: 'Штурмовик',
  tactical: 'Тактический бомбардировщик', medium: 'Средний бомбардировщик', strategic: 'Стратегический бомбардировщик',
  stealthb: 'Малозаметный бомбардировщик', special: 'Специализированный'
};
SF.NATIONS = {
  us: { name: 'США', flag: '🇺🇸' }, ru: { name: 'Россия', flag: '🇷🇺' }, eu: { name: 'Европа', flag: '🇪🇺' },
  cn: { name: 'Китай', flag: '🇨🇳' }, tr: { name: 'Турция', flag: '🇹🇷' }, jp: { name: 'Япония', flag: '🇯🇵' },
  kr: { name: 'Южная Корея', flag: '🇰🇷' }, il: { name: 'Израиль', flag: '🇮🇱' }
};

(function () {
  var A = [];
  function add(o) { A.push(o); }

  // ========================= США =========================
  add({ id: 'f16c', name: 'F-16C Fighting Falcon', nation: 'us', cls: 'multirole', tier: 1, unlock: 'start',
    vmax: 2120, thr: 30, ab: 1, turn: 24, roll: 220, hp: 100, radar: 26000, fuel: 420, stall: 230,
    gun: { name: 'M61A1 20 мм', ammo: 510 }, flares: 30, chaff: 30, load: 7700, slots: 4, rcs: 1,
    arm: { aim9x: 4, aim120: 6, mk82: 6, mk84: 2, gbu12: 4, gbu31: 2, agm65: 4, agm88: 2, harpoon: 2, cbu97: 2, hydra: 2, tank: 2, ecm: 1, tpod: 1 },
    m: { a: 'f16', L: 15, span: 9.4, col: 0x8f9aa5 } });
  add({ id: 'f15c', name: 'F-15C Eagle', nation: 'us', cls: 'fighter', tier: 2, unlock: 'escort1',
    vmax: 2650, thr: 33, ab: 1, turn: 22, roll: 190, hp: 120, radar: 34000, fuel: 520, stall: 240,
    gun: { name: 'M61A1 20 мм', ammo: 940 }, flares: 30, chaff: 30, load: 7200, slots: 3, rcs: 1.2,
    arm: { aim9x: 4, aim120: 8, aim7: 4, tank: 3 },
    m: { a: 'eagle', L: 19.4, span: 13, col: 0x8d99a6 } });
  add({ id: 'f15e', name: 'F-15E Strike Eagle', nation: 'us', cls: 'tactical', tier: 2, unlock: 'sup1',
    vmax: 2650, thr: 30, ab: 1, turn: 19, roll: 170, hp: 140, radar: 32000, fuel: 620, stall: 250,
    gun: { name: 'M61A1 20 мм', ammo: 510 }, flares: 40, chaff: 40, load: 10400, slots: 4, rcs: 1.2,
    arm: { aim9x: 2, aim120: 4, mk82: 12, mk84: 5, gbu12: 8, gbu31: 4, gbu39: 8, agm65: 4, jassm: 2, cbu97: 4, agm88: 2, tank: 2, tpod: 1 },
    m: { a: 'eagle', L: 19.4, span: 13, col: 0x5f6a72, cft: 1, tandem: 1 } });
  add({ id: 'f15ex', name: 'F-15EX Eagle II', nation: 'us', cls: 'multirole', tier: 3, unlock: 'strike1',
    vmax: 2650, thr: 34, ab: 1, turn: 21, roll: 185, hp: 150, radar: 40000, fuel: 640, stall: 245,
    gun: { name: 'M61A1 20 мм', ammo: 510 }, flares: 50, chaff: 50, load: 13000, slots: 5, rcs: 1.2,
    arm: { aim9x: 4, aim120: 12, mk84: 6, gbu31: 6, gbu39: 12, jassm: 2, lrasm: 2, agm88: 4, tank: 3, tpod: 1, ecm: 1 },
    m: { a: 'eagle', L: 19.4, span: 13, col: 0x7c8894, cft: 1, tandem: 1 } });
  add({ id: 'fa18e', name: 'F/A-18E Super Hornet', nation: 'us', cls: 'multirole', tier: 1, unlock: 'start', carrier: 1,
    vmax: 1910, thr: 28, ab: 1, turn: 24, roll: 200, hp: 115, radar: 28000, fuel: 480, stall: 210,
    gun: { name: 'M61A2 20 мм', ammo: 412 }, flares: 40, chaff: 40, load: 8000, slots: 4, rcs: 0.9,
    arm: { aim9x: 2, aim120: 8, mk82: 6, mk84: 2, gbu12: 4, gbu31: 4, agm65: 4, harpoon: 4, agm88: 2, jassm: 2, hydra: 2, tank: 3, tpod: 1 },
    m: { a: 'hornet', L: 18.3, span: 13.6, col: 0x9aa4ad } });
  add({ id: 'fa18f', name: 'F/A-18F Super Hornet', nation: 'us', cls: 'multirole', tier: 2, unlock: 'nav1', carrier: 1,
    vmax: 1910, thr: 28, ab: 1, turn: 23, roll: 195, hp: 120, radar: 30000, fuel: 470, stall: 210,
    gun: { name: 'M61A2 20 мм', ammo: 412 }, flares: 45, chaff: 45, load: 8000, slots: 5, rcs: 0.9,
    arm: { aim9x: 2, aim120: 8, mk82: 6, mk84: 2, gbu12: 4, gbu31: 4, agm65: 4, harpoon: 4, lrasm: 2, agm88: 2, jassm: 2, tank: 3, tpod: 1 },
    m: { a: 'hornet', L: 18.3, span: 13.6, col: 0x8b96a0, tandem: 1 } });
  add({ id: 'f22', name: 'F-22 Raptor', nation: 'us', cls: 'fighter', tier: 4, unlock: 'escort2',
    vmax: 2410, thr: 38, ab: 1, turn: 27, roll: 230, hp: 120, radar: 40000, fuel: 560, stall: 220,
    gun: { name: 'M61A2 20 мм', ammo: 480 }, flares: 30, chaff: 30, load: 3000, slots: 3, rcs: 0.2, bayInt: 1,
    arm: { aim9x: 2, aim120: 6, gbu39: 8, gbu31: 2 },
    m: { a: 'raptor', L: 18.9, span: 13.6, col: 0x7d858c } });
  add({ id: 'f35a', name: 'F-35A Lightning II', nation: 'us', cls: 'multirole', tier: 3, unlock: 'sead1',
    vmax: 1930, thr: 30, ab: 1, turn: 22, roll: 200, hp: 115, radar: 36000, fuel: 600, stall: 230,
    gun: { name: 'GAU-22/A 25 мм', ammo: 180 }, flares: 30, chaff: 30, load: 8100, slots: 4, rcs: 0.25, bayInt: 1,
    arm: { aim9x: 2, aim120: 6, gbu12: 4, gbu31: 2, gbu39: 8, jsm: 2, agm88: 2, jassm: 2 },
    m: { a: 'f35', L: 15.7, span: 10.7, col: 0x6f777e } });
  add({ id: 'f14d', name: 'F-14D Tomcat', nation: 'us', cls: 'interceptor', tier: 3, unlock: 'nav2', carrier: 1,
    vmax: 2480, thr: 30, ab: 1, turn: 21, roll: 170, hp: 130, radar: 45000, fuel: 560, stall: 200,
    gun: { name: 'M61A1 20 мм', ammo: 675 }, flares: 40, chaff: 40, load: 6600, slots: 3, rcs: 1.3,
    arm: { aim9x: 2, aim7: 4, aim54: 6, aim120: 4, mk82: 4, gbu12: 4, tank: 2, tpod: 1 },
    m: { a: 'vg', vgSub: 'f14', L: 19.1, span: 13, col: 0xa6aeb5, tandem: 1 } });
  add({ id: 'ea18g', name: 'EA-18G Growler', nation: 'us', cls: 'special', tier: 3, unlock: 'nav3', carrier: 1,
    vmax: 1910, thr: 27, ab: 1, turn: 22, roll: 190, hp: 120, radar: 32000, fuel: 470, stall: 210,
    gun: null, flares: 60, chaff: 80, load: 7000, slots: 4, rcs: 0.9, ecmBase: 0.35,
    arm: { aim120: 2, agm88: 4, harpoon: 2, ecm: 3, tank: 2 },
    m: { a: 'hornet', L: 18.3, span: 13.6, col: 0x7b8792, tandem: 1, pods: 1 } });
  add({ id: 'av8b', name: 'AV-8B Harrier II', nation: 'us', cls: 'attacker', tier: 2, unlock: 'cas2', carrier: 1, vtol: 1,
    vmax: 1080, thr: 24, ab: 0, turn: 20, roll: 170, hp: 95, radar: 18000, fuel: 420, stall: 130,
    gun: { name: 'GAU-12 25 мм', ammo: 300 }, flares: 30, chaff: 30, load: 4100, slots: 4, rcs: 1,
    arm: { aim9x: 2, aim120: 2, mk82: 6, gbu12: 4, agm65: 4, hydra: 4, harpoon: 2, cbu97: 4, tpod: 1 },
    m: { a: 'harrier', L: 14.1, span: 9.25, col: 0x7c858c } });
  add({ id: 'a10c', name: 'A-10C Thunderbolt II', nation: 'us', cls: 'attacker', tier: 1, unlock: 'start',
    vmax: 706, thr: 14, ab: 0, turn: 18, roll: 120, hp: 220, radar: 12000, fuel: 700, stall: 180,
    gun: { name: 'GAU-8/A 30 мм', ammo: 1150, heavy: 1 }, flares: 60, chaff: 30, load: 7200, slots: 5, rcs: 1.2,
    arm: { aim9x: 2, mk82: 8, gbu12: 4, gbu31: 2, agm65: 6, hydra: 4, cbu97: 4, ecm: 1, tpod: 1 },
    m: { a: 'a10', L: 16.3, span: 17.5, col: 0x6c7479 } });
  add({ id: 'ac130j', name: 'AC-130J Ghostrider', nation: 'us', cls: 'special', tier: 3, unlock: 'cas1', gunship: 1,
    vmax: 670, thr: 7, ab: 0, turn: 8, roll: 40, hp: 300, radar: 15000, fuel: 1500, stall: 220,
    gun: null, flares: 120, chaff: 60, load: 5000, slots: 2, rcs: 2,
    arm: { g105: 1, g30: 1 },
    m: { a: 'herc', L: 29.8, span: 40.4, col: 0x4f5961, gunship: 1 } });
  add({ id: 'c130', name: 'C-130H Hercules', nation: 'us', cls: 'special', tier: 2, unlock: 'escort3',
    vmax: 590, thr: 7, ab: 0, turn: 8, roll: 40, hp: 260, radar: 8000, fuel: 1800, stall: 200,
    gun: null, flares: 90, chaff: 60, load: 19000, slots: 1, rcs: 2,
    arm: { cargo: 8 },
    m: { a: 'herc', L: 29.8, span: 40.4, col: 0x5c6650 } });
  add({ id: 'f111', name: 'F-111F Aardvark', nation: 'us', cls: 'tactical', tier: 3, unlock: 'h91a',
    vmax: 2650, thr: 26, ab: 1, turn: 16, roll: 140, hp: 150, radar: 26000, fuel: 750, stall: 250,
    gun: null, flares: 30, chaff: 40, load: 11300, slots: 3, rcs: 1.3,
    arm: { aim9x: 2, mk82: 24, mk84: 4, gbu12: 4, gbu31: 4, agm88: 2, tpod: 1 },
    m: { a: 'vg', L: 22.4, span: 19.2, col: 0x5f6b5b, vgSub: 'f111' } });
  add({ id: 'f117', name: 'F-117 Nighthawk', nation: 'us', cls: 'special', tier: 3, unlock: 'night1',
    vmax: 993, thr: 18, ab: 0, turn: 14, roll: 120, hp: 90, radar: 0, fuel: 700, stall: 260,
    gun: null, flares: 0, chaff: 0, load: 2300, slots: 1, rcs: 0.08, bayInt: 1,
    arm: { gbu12: 2, gbu31: 2 },
    m: { a: 'f117', L: 20.1, span: 13.2, col: 0x24272b } });
  add({ id: 'b52h', name: 'B-52H Stratofortress', nation: 'us', cls: 'strategic', tier: 2, unlock: 'start', bay: 1,
    vmax: 1000, thr: 8, ab: 0, turn: 7, roll: 38, hp: 420, radar: 20000, fuel: 2400, stall: 260,
    gun: null, flares: 120, chaff: 120, load: 31500, slots: 3, rcs: 3, ecmBase: 0.25,
    arm: { mk82: 51, m117: 51, mk84: 18, gbu31: 20, agm86: 20, jassm: 12, cbu97: 16, harpoon: 8 },
    m: { a: 'b52', L: 48.5, span: 56.4, col: 0x6b737a } });
  add({ id: 'b1b', name: 'B-1B Lancer', nation: 'us', cls: 'medium', tier: 3, unlock: 'b1', bay: 1,
    vmax: 1530, thr: 12, ab: 1, turn: 10, roll: 60, hp: 340, radar: 26000, fuel: 2000, stall: 280,
    gun: null, flares: 120, chaff: 120, load: 34000, slots: 3, rcs: 1.5, ecmBase: 0.3,
    arm: { mk82: 84, mk84: 24, gbu31: 24, gbu39: 48, jassm: 24, lrasm: 24, cbu97: 30 },
    m: { a: 'vg', L: 44.5, span: 41.8, col: 0x464c52, vgSub: 'b1' } });
  add({ id: 'b2', name: 'B-2 Spirit', nation: 'us', cls: 'stealthb', tier: 4, unlock: 'b2', bay: 1,
    vmax: 1010, thr: 9, ab: 0, turn: 8, roll: 45, hp: 320, radar: 22000, fuel: 2600, stall: 250,
    gun: null, flares: 0, chaff: 0, load: 23000, slots: 2, rcs: 0.04,
    arm: { mk82: 80, mk84: 16, gbu31: 16, gbu39: 64, gbu57: 2, jassm: 16 },
    m: { a: 'b2', L: 21, span: 52.4, col: 0x2d3136 } });
  add({ id: 'b21', name: 'B-21 Raider', nation: 'us', cls: 'stealthb', tier: 4, unlock: 'b3', bay: 1,
    vmax: 1050, thr: 10, ab: 0, turn: 9, roll: 50, hp: 320, radar: 30000, fuel: 2600, stall: 250,
    gun: null, flares: 0, chaff: 0, load: 15000, slots: 2, rcs: 0.02,
    arm: { mk84: 8, gbu31: 8, gbu39: 48, gbu57: 1, jassm: 8, lrasm: 8 },
    m: { a: 'b21', L: 16, span: 40, col: 0x3a3f45 } });
  add({ id: 'xb70', name: 'XB-70 Valkyrie', nation: 'us', cls: 'strategic', tier: 4, unlock: 'cw2', bay: 1, hist: 'Экспериментальный',
    vmax: 3300, thr: 17, ab: 1, turn: 7, roll: 40, hp: 300, radar: 26000, fuel: 1400, stall: 320,
    gun: null, flares: 40, chaff: 40, load: 14000, slots: 2, rcs: 2.5,
    arm: { mk84: 12, m117: 24 },
    m: { a: 'xb70', L: 56.4, span: 32, col: 0xe8ecee } });
  add({ id: 'b47', name: 'B-47 Stratojet', nation: 'us', cls: 'medium', tier: 2, unlock: 'b1', bay: 1, hist: 'Исторический',
    vmax: 975, thr: 8, ab: 0, turn: 9, roll: 55, hp: 240, radar: 12000, fuel: 1800, stall: 250,
    gun: { name: 'Кормовые 20 мм', ammo: 350, tail: 1 }, flares: 20, chaff: 40, load: 11000, slots: 2, rcs: 2,
    arm: { m117: 28, mk84: 6, mk82: 30 },
    m: { a: 'b47', L: 33.5, span: 35.4, col: 0xc9ced2 } });
  add({ id: 'b36', name: 'B-36 Peacemaker', nation: 'us', cls: 'strategic', tier: 3, unlock: 'cw1', bay: 1, hist: 'Исторический',
    vmax: 670, thr: 6, ab: 0, turn: 6, roll: 30, hp: 520, radar: 12000, fuel: 3200, stall: 220,
    gun: { name: 'Оборонительные 20 мм', ammo: 900, tail: 1 }, flares: 20, chaff: 40, load: 39000, slots: 2, rcs: 3.5,
    arm: { m117: 86, mk84: 20, mk82: 80 },
    m: { a: 'b36', L: 49.4, span: 70.1, col: 0xcfd4d8 } });

  // ========================= РОССИЯ =========================
  add({ id: 'su27sm', name: 'Су-27СМ', nation: 'ru', cls: 'fighter', tier: 1, unlock: 'start',
    vmax: 2500, thr: 32, ab: 1, turn: 24, roll: 200, hp: 125, radar: 30000, fuel: 640, stall: 230,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 48, chaff: 48, load: 6000, slots: 3, rcs: 1.3,
    arm: { r73: 6, r27er: 4, r77: 6, fab250: 8, fab500: 6, s8: 4, kab500: 2 },
    m: { a: 'flanker', L: 21.9, span: 14.7, col: 0x9fb2c3, col2: 0x7d93a8 , camo: 4 } });
  add({ id: 'su30sm2', name: 'Су-30СМ2', nation: 'ru', cls: 'multirole', tier: 2, unlock: 'r_sup1',
    vmax: 2125, thr: 31, ab: 1, turn: 25, roll: 210, hp: 135, radar: 34000, fuel: 620, stall: 220,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 64, chaff: 64, load: 8000, slots: 4, rcs: 1.3,
    arm: { r73: 6, r77: 6, r27er: 4, fab250: 8, fab500: 8, kab500: 4, kh29: 4, kh38: 4, kh31p: 4, kh31a: 4, kh35: 4, kh59: 2, s8: 4 },
    m: { a: 'flanker', L: 21.9, span: 14.7, col: 0x8aa0b4, col2: 0x5f7489, canard: 1, tandem: 1 , camo: 4 } });
  add({ id: 'su35s', name: 'Су-35С', nation: 'ru', cls: 'multirole', tier: 3, unlock: 'r_sup2',
    vmax: 2500, thr: 35, ab: 1, turn: 27, roll: 230, hp: 140, radar: 40000, fuel: 700, stall: 210,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 64, chaff: 64, load: 8000, slots: 4, rcs: 1.2,
    arm: { r73: 6, r77: 8, r37m: 2, r27er: 4, fab500: 8, kab500: 4, kab1500: 2, kh29: 4, kh38: 4, kh31p: 4, kh31a: 4, kh59: 2, ecm: 1 },
    m: { a: 'flanker', L: 21.9, span: 15.3, col: 0x9aa9b8, col2: 0x66798c, su35: 1 , camo: 5 } });
  add({ id: 'su57', name: 'Су-57', nation: 'ru', cls: 'multirole', tier: 4, unlock: 'r_esc1',
    vmax: 2600, thr: 38, ab: 1, turn: 28, roll: 240, hp: 130, radar: 42000, fuel: 640, stall: 210,
    gun: { name: '9-А1-4071К 30 мм', ammo: 150 }, flares: 48, chaff: 48, load: 7500, slots: 4, rcs: 0.3, bayInt: 1,
    arm: { r73: 2, r77: 6, r37m: 2, kab500: 4, kh38: 4, kh59: 2, kh31p: 2, kh35: 2 },
    m: { a: 'su57', L: 20.1, span: 14.1, col: 0x8b97a2, col2: 0x5a6875 } });
  add({ id: 'su33', name: 'Су-33', nation: 'ru', cls: 'fighter', tier: 3, unlock: 'r_nav0', carrier: 1,
    vmax: 2300, thr: 31, ab: 1, turn: 23, roll: 190, hp: 130, radar: 30000, fuel: 620, stall: 200,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 48, chaff: 48, load: 6500, slots: 3, rcs: 1.3,
    arm: { r73: 6, r27er: 6, fab250: 8, fab500: 6, s8: 4, kh35: 2 },
    m: { a: 'flanker', L: 21.2, span: 14.7, col: 0xa3b3c0, col2: 0x6d8aa1, canard: 1 , camo: 4 } });
  add({ id: 'mig29smt', name: 'МиГ-29СМТ', nation: 'ru', cls: 'fighter', tier: 1, unlock: 'start',
    vmax: 2400, thr: 34, ab: 1, turn: 26, roll: 230, hp: 105, radar: 24000, fuel: 420, stall: 220,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 30, chaff: 30, load: 4500, slots: 3, rcs: 1.1,
    arm: { r73: 4, r77: 4, r27er: 2, fab250: 4, fab500: 4, kab500: 2, kh29: 2, kh31a: 2, s8: 4, tank: 1 },
    m: { a: 'fulcrum', L: 17.3, span: 11.4, col: 0x98a8b6, col2: 0x6f8093 , camo: 5 } });
  add({ id: 'mig35', name: 'МиГ-35', nation: 'ru', cls: 'multirole', tier: 3, unlock: 'r_def1',
    vmax: 2400, thr: 35, ab: 1, turn: 27, roll: 235, hp: 110, radar: 32000, fuel: 480, stall: 210,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 150 }, flares: 40, chaff: 40, load: 6500, slots: 4, rcs: 1,
    arm: { r73: 4, r77: 6, fab250: 6, fab500: 4, kab500: 4, kh29: 4, kh38: 2, kh31p: 2, kh31a: 2, kh35: 2, s8: 4, tank: 2 },
    m: { a: 'fulcrum', L: 17.3, span: 12, col: 0x9cabba, col2: 0x5d7286, tandem: 1 , camo: 5 } });
  add({ id: 'mig31bm', name: 'МиГ-31БМ', nation: 'ru', cls: 'interceptor', tier: 3, unlock: 'r_int1',
    vmax: 3000, thr: 36, ab: 1, turn: 15, roll: 120, hp: 160, radar: 52000, fuel: 700, stall: 270,
    gun: { name: 'ГШ-6-23 23 мм', ammo: 260 }, flares: 24, chaff: 24, load: 3000, slots: 2, rcs: 1.6,
    arm: { r33: 4, r37m: 4, r77: 4, r73: 4, tank: 2 },
    m: { a: 'mig25', L: 22.7, span: 13.5, col: 0xa9b3bb, col2: 0x7d8a95, m31: 1 } });
  add({ id: 'mig31k', name: 'МиГ-31К', nation: 'ru', cls: 'interceptor', tier: 4, unlock: 'r_int2',
    vmax: 3000, thr: 36, ab: 1, turn: 15, roll: 120, hp: 160, radar: 48000, fuel: 650, stall: 270,
    gun: { name: 'ГШ-6-23 23 мм', ammo: 260 }, flares: 24, chaff: 24, load: 4500, slots: 2, rcs: 1.6,
    arm: { kinzhal: 1, r73: 2, r77: 2 },
    m: { a: 'mig25', L: 22.7, span: 13.5, col: 0x8e989f, col2: 0x5f6a74, m31: 1 } });
  add({ id: 'mig25bm', name: 'МиГ-25БМ', nation: 'ru', cls: 'interceptor', tier: 3, unlock: 'hcw1', hist: 'Исторический',
    vmax: 3000, thr: 33, ab: 1, turn: 12, roll: 100, hp: 140, radar: 30000, fuel: 520, stall: 290,
    gun: null, flares: 12, chaff: 12, load: 4000, slots: 2, rcs: 1.8,
    arm: { r40: 4, kh31p: 4, fab500: 4 },
    m: { a: 'mig25', L: 23.8, span: 14, col: 0xb6bcc0, col2: 0x8a9196 } });
  add({ id: 'su25sm3', name: 'Су-25СМ3', nation: 'ru', cls: 'attacker', tier: 1, unlock: 'start',
    vmax: 950, thr: 17, ab: 0, turn: 20, roll: 150, hp: 200, radar: 12000, fuel: 520, stall: 210,
    gun: { name: 'ГШ-30-2 30 мм', ammo: 250, heavy: 1 }, flares: 192, chaff: 64, load: 4400, slots: 5, rcs: 1.1,
    arm: { r73: 2, fab250: 8, fab500: 4, kab500: 2, kh29: 4, kh38: 2, s8: 4, s13: 4, rbk500: 4, ecm: 1 },
    m: { a: 'su25', L: 15.5, span: 14.4, col: 0x7d8b6e, col2: 0x5d6b51, camo: 1 } });
  add({ id: 'mig27', name: 'МиГ-27К', nation: 'ru', cls: 'attacker', tier: 2, unlock: 'r_cas1', hist: 'Исторический',
    vmax: 1885, thr: 24, ab: 1, turn: 17, roll: 150, hp: 140, radar: 10000, fuel: 480, stall: 260,
    gun: { name: 'ГШ-6-30 30 мм', ammo: 260, heavy: 1 }, flares: 32, chaff: 32, load: 4000, slots: 4, rcs: 1.2,
    arm: { r73: 2, fab250: 8, fab500: 4, kab500: 2, kh29: 2, s8: 4, rbk500: 4 },
    m: { a: 'vg', L: 17.1, span: 13.9, col: 0x7f8a6c, col2: 0x5a6446, vgSub: 'mig27', camo: 1 } });
  add({ id: 'su34', name: 'Су-34', nation: 'ru', cls: 'tactical', tier: 3, unlock: 'r_tac1',
    vmax: 1900, thr: 27, ab: 1, turn: 18, roll: 160, hp: 190, radar: 32000, fuel: 900, stall: 240,
    gun: { name: 'ГШ-30-1 30 мм', ammo: 180 }, flares: 64, chaff: 64, load: 12000, slots: 5, rcs: 1.4,
    arm: { r73: 2, r77: 2, fab250: 16, fab500: 10, fab3000: 1, kab500: 6, kab1500: 3, upab: 3, kh29: 4, kh38: 4, kh31p: 4, kh31a: 4, kh35: 4, kh59: 3, rbk500: 6, ecm: 1 },
    m: { a: 'flanker', L: 23.3, span: 14.7, col: 0x7f93a6, col2: 0x556b80, su34: 1, canard: 1 } });
  add({ id: 'su24m', name: 'Су-24М', nation: 'ru', cls: 'tactical', tier: 1, unlock: 'start',
    vmax: 1700, thr: 24, ab: 1, turn: 16, roll: 140, hp: 160, radar: 22000, fuel: 700, stall: 260,
    gun: { name: 'ГШ-6-23 23 мм', ammo: 500 }, flares: 32, chaff: 32, load: 7500, slots: 4, rcs: 1.4,
    arm: { r73: 2, fab250: 12, fab500: 8, kab500: 4, kab1500: 2, kh29: 2, kh31p: 2, kh31a: 2, kh59: 2, rbk500: 4, s8: 4 },
    m: { a: 'vg', L: 22.7, span: 17.6, col: 0x9ba4a3, col2: 0x6b7574, vgSub: 'su24' } });
  add({ id: 'tu22m3', name: 'Ту-22М3', nation: 'ru', cls: 'medium', tier: 3, unlock: 'rb1', bay: 1,
    vmax: 2000, thr: 13, ab: 1, turn: 9, roll: 55, hp: 340, radar: 30000, fuel: 2000, stall: 290,
    gun: { name: 'ГШ-23 (корм.)', ammo: 400, tail: 1 }, flares: 96, chaff: 96, load: 24000, slots: 2, rcs: 2, ecmBase: 0.3,
    arm: { fab250: 69, fab500: 42, fab3000: 8, kh32: 3, kh22: 0, kh22b: 0 },
    m: { a: 'vg', L: 42.5, span: 34.3, col: 0xb9c1c6, col2: 0x8d979e, vgSub: 'tu22' } });
  add({ id: 'tu95ms', name: 'Ту-95МС', nation: 'ru', cls: 'strategic', tier: 2, unlock: 'start', bay: 1,
    vmax: 830, thr: 8, ab: 0, turn: 7, roll: 36, hp: 440, radar: 22000, fuel: 3000, stall: 260,
    gun: { name: 'ГШ-23 (корм.)', ammo: 600, tail: 1 }, flares: 96, chaff: 96, load: 21000, slots: 2, rcs: 4, ecmBase: 0.2,
    arm: { kh101: 8, kh555: 8, fab500: 24, fab250: 40 },
    m: { a: 'tu95', L: 49.5, span: 50, col: 0xbfc6cb } });
  add({ id: 'tu160m', name: 'Ту-160М', nation: 'ru', cls: 'strategic', tier: 4, unlock: 'rb2', bay: 1,
    vmax: 2200, thr: 14, ab: 1, turn: 9, roll: 55, hp: 420, radar: 32000, fuel: 2600, stall: 290,
    gun: null, flares: 120, chaff: 120, load: 40000, slots: 2, rcs: 2.2, ecmBase: 0.35,
    arm: { kh101: 12, kh555: 12, fab500: 40, fab250: 80, kab1500: 12, upab: 12 },
    m: { a: 'vg', L: 54.1, span: 55.7, col: 0xf1f3f4, col2: 0xd8dde0, vgSub: 'tu160' } });
  add({ id: 'pakda', name: 'ПАК ДА (концепт)', nation: 'ru', cls: 'stealthb', tier: 4, unlock: 'rb3', bay: 1, hist: 'Перспективный',
    vmax: 1050, thr: 10, ab: 0, turn: 8, roll: 45, hp: 360, radar: 30000, fuel: 2800, stall: 250,
    gun: null, flares: 60, chaff: 60, load: 30000, slots: 2, rcs: 0.05,
    arm: { kh101: 12, kab1500: 12, upab: 12, fab500: 30 },
    m: { a: 'b2', L: 23, span: 50, col: 0x3c444c, pakda: 1 } });
  add({ id: 'm50', name: 'М-50', nation: 'ru', cls: 'strategic', tier: 4, unlock: 'rb3', bay: 1, hist: 'Экспериментальный',
    vmax: 1950, thr: 13, ab: 1, turn: 8, roll: 45, hp: 300, radar: 20000, fuel: 1500, stall: 310,
    gun: null, flares: 40, chaff: 40, load: 20000, slots: 2, rcs: 2.5,
    arm: { fab500: 30, fab3000: 6, fab250: 40 },
    m: { a: 'm50', L: 57.5, span: 35.1, col: 0xd7dcdf } });

  // ========================= ЕВРОПА =========================
  add({ id: 'typhoon', name: 'Eurofighter Typhoon', nation: 'eu', cls: 'multirole', tier: 3, unlock: 'e_int1',
    vmax: 2495, thr: 36, ab: 1, turn: 27, roll: 240, hp: 115, radar: 34000, fuel: 520, stall: 210,
    gun: { name: 'BK-27 27 мм', ammo: 150 }, flares: 40, chaff: 40, load: 9000, slots: 4, rcs: 0.8,
    arm: { iris: 4, meteor: 6, aim120: 4, gbu12: 4, brim: 6, storm: 2, alarm: 2, tank: 3, tpod: 1 },
    m: { a: 'delta', L: 15.96, span: 10.95, col: 0x8a959e, canard: 1, chin: 1, twin: 1 } });
  add({ id: 'rafale', name: 'Dassault Rafale', nation: 'eu', cls: 'multirole', tier: 3, unlock: 'e_sup1',
    vmax: 2220, thr: 34, ab: 1, turn: 27, roll: 240, hp: 115, radar: 32000, fuel: 560, stall: 200,
    gun: { name: 'GIAT 30 мм', ammo: 125 }, flares: 40, chaff: 40, load: 9500, slots: 5, rcs: 0.8,
    arm: { micair: 2, micaem: 4, meteor: 4, aasm: 6, gbu12: 4, storm: 2, exocet: 1, tank: 3, tpod: 1 },
    m: { a: 'delta', L: 15.27, span: 10.9, col: 0x8f979c, canard: 1, twin: 1, sideIntake: 1 } });
  add({ id: 'rafalem', name: 'Dassault Rafale M', nation: 'eu', cls: 'multirole', tier: 3, unlock: 'e_nav1', carrier: 1,
    vmax: 2220, thr: 33, ab: 1, turn: 26, roll: 235, hp: 120, radar: 32000, fuel: 540, stall: 195,
    gun: { name: 'GIAT 30 мм', ammo: 125 }, flares: 40, chaff: 40, load: 9500, slots: 5, rcs: 0.8,
    arm: { micair: 2, micaem: 4, meteor: 4, aasm: 6, gbu12: 4, exocet: 2, storm: 2, tank: 3 },
    m: { a: 'delta', L: 15.3, span: 10.9, col: 0x7f8a92, canard: 1, twin: 1, sideIntake: 1 } });
  add({ id: 'gripen', name: 'Saab JAS 39 Gripen E', nation: 'eu', cls: 'multirole', tier: 2, unlock: 'e_def1',
    vmax: 2200, thr: 33, ab: 1, turn: 27, roll: 250, hp: 95, radar: 30000, fuel: 480, stall: 200,
    gun: { name: 'BK-27 27 мм', ammo: 120 }, flares: 40, chaff: 40, load: 6000, slots: 4, rcs: 0.6,
    arm: { iris: 4, meteor: 6, aim120: 4, gbu12: 4, gbu39: 8, brim: 6, tank: 3, ecm: 1, tpod: 1 },
    m: { a: 'delta', L: 15.2, span: 8.6, col: 0x7c878f, canard: 1, sideIntake: 1 } });
  add({ id: 'm2000', name: 'Mirage 2000-5', nation: 'eu', cls: 'fighter', tier: 1, unlock: 'start',
    vmax: 2530, thr: 31, ab: 1, turn: 25, roll: 250, hp: 100, radar: 28000, fuel: 430, stall: 220,
    gun: { name: 'DEFA 554 30 мм', ammo: 250 }, flares: 32, chaff: 32, load: 6300, slots: 3, rcs: 0.9,
    arm: { micair: 2, micaem: 4, gbu12: 2, mk82: 6, tank: 2 },
    m: { a: 'delta', L: 14.36, span: 9.13, col: 0x8b9aa8, sideIntake: 1 } });
  add({ id: 'tornado', name: 'Panavia Tornado IDS', nation: 'eu', cls: 'tactical', tier: 1, unlock: 'start',
    vmax: 2400, thr: 26, ab: 1, turn: 17, roll: 160, hp: 145, radar: 22000, fuel: 620, stall: 230,
    gun: { name: 'Mauser BK-27', ammo: 360 }, flares: 40, chaff: 40, load: 9000, slots: 4, rcs: 1.1,
    arm: { iris: 2, mk82: 8, mk84: 2, gbu12: 4, brim: 6, storm: 2, alarm: 2, tank: 2, ecm: 1, tpod: 1 },
    m: { a: 'vg', L: 16.7, span: 13.9, col: 0x6e7a6a, col2: 0x4e5a4a, vgSub: 'tornado', camo: 1 } });
  add({ id: 'tornadoecr', name: 'Panavia Tornado ECR', nation: 'eu', cls: 'special', tier: 2, unlock: 'e_str1',
    vmax: 2400, thr: 26, ab: 1, turn: 17, roll: 160, hp: 145, radar: 26000, fuel: 620, stall: 230,
    gun: null, flares: 60, chaff: 80, load: 8000, slots: 3, rcs: 1.1, ecmBase: 0.3,
    arm: { iris: 2, agm88: 4, alarm: 4, ecm: 2, tank: 2 },
    m: { a: 'vg', L: 16.7, span: 13.9, col: 0x7d8790, col2: 0x5a646d, vgSub: 'tornado' } });

  // ========================= КИТАЙ =========================
  add({ id: 'j20', name: 'Chengdu J-20', nation: 'cn', cls: 'fighter', tier: 4, unlock: 'c_int1',
    vmax: 2400, thr: 35, ab: 1, turn: 24, roll: 210, hp: 130, radar: 42000, fuel: 640, stall: 220,
    gun: null, flares: 40, chaff: 40, load: 6000, slots: 3, rcs: 0.3, bayInt: 1,
    arm: { pl10: 2, pl15: 6, gbu12: 2, yj83: 2 },
    m: { a: 'j20', L: 20.4, span: 13.5, col: 0x5d656e } });
  add({ id: 'j16', name: 'Shenyang J-16', nation: 'cn', cls: 'multirole', tier: 3, unlock: 'c_sup1',
    vmax: 2450, thr: 31, ab: 1, turn: 23, roll: 200, hp: 140, radar: 36000, fuel: 660, stall: 225,
    gun: { name: '30 мм', ammo: 150 }, flares: 48, chaff: 48, load: 12000, slots: 5, rcs: 1.3,
    arm: { pl10: 4, pl15: 6, fab500: 8, kab500: 4, yj83: 4, s8: 4, ecm: 1 },
    m: { a: 'flanker', L: 21.9, span: 14.7, col: 0x6a7682, col2: 0x4f5a66, tandem: 1 } });
  add({ id: 'j10c', name: 'Chengdu J-10C', nation: 'cn', cls: 'multirole', tier: 1, unlock: 'start',
    vmax: 2340, thr: 32, ab: 1, turn: 26, roll: 230, hp: 100, radar: 30000, fuel: 450, stall: 215,
    gun: { name: '23 мм', ammo: 200 }, flares: 32, chaff: 32, load: 6000, slots: 4, rcs: 0.9,
    arm: { pl10: 4, pl15: 4, gbu12: 4, fab250: 6, yj83: 2, tank: 2 },
    m: { a: 'delta', L: 16.9, span: 9.75, col: 0x9aa6b0, canard: 1, chin: 1 } });
  add({ id: 'j35a', name: 'Shenyang J-35A', nation: 'cn', cls: 'multirole', tier: 4, unlock: 'c_nav1',
    vmax: 2200, thr: 34, ab: 1, turn: 25, roll: 220, hp: 120, radar: 38000, fuel: 560, stall: 215,
    gun: null, flares: 40, chaff: 40, load: 8000, slots: 4, rcs: 0.25, bayInt: 1,
    arm: { pl10: 2, pl15: 6, gbu12: 4, yj83: 2 },
    m: { a: 'f35', L: 17.3, span: 11.5, col: 0x6b737b, twinEng: 1 } });

  // ========================= ПРОЧИЕ =========================
  add({ id: 'kaan', name: 'TAI KAAN', nation: 'tr', cls: 'multirole', tier: 4, unlock: 'x_tr',
    vmax: 2200, thr: 35, ab: 1, turn: 26, roll: 220, hp: 125, radar: 38000, fuel: 600, stall: 215,
    gun: { name: '20 мм', ammo: 400 }, flares: 40, chaff: 40, load: 7000, slots: 4, rcs: 0.3, bayInt: 1,
    arm: { aim9x: 2, aim120: 6, gbu12: 4, gbu31: 2, gbu39: 8 },
    m: { a: 'raptor', L: 21, span: 14, col: 0x6f7880 } });
  add({ id: 'f2', name: 'Mitsubishi F-2', nation: 'jp', cls: 'multirole', tier: 3, unlock: 'x_jp',
    vmax: 2470, thr: 30, ab: 1, turn: 24, roll: 220, hp: 105, radar: 28000, fuel: 480, stall: 225,
    gun: { name: 'JM61A1 20 мм', ammo: 510 }, flares: 30, chaff: 30, load: 8000, slots: 4, rcs: 1,
    arm: { aam5: 4, aam4: 4, asm2: 4, mk82: 8, gbu12: 4, tank: 3 },
    m: { a: 'f16', L: 15.5, span: 11.1, col: 0x3f6f9e, col2: 0x2c4f78, camo: 2 } });
  add({ id: 'kf21', name: 'KAI KF-21 Boramae', nation: 'kr', cls: 'multirole', tier: 4, unlock: 'x_kr',
    vmax: 2200, thr: 34, ab: 1, turn: 26, roll: 220, hp: 120, radar: 36000, fuel: 560, stall: 215,
    gun: { name: 'M61A2 20 мм', ammo: 500 }, flares: 40, chaff: 40, load: 7700, slots: 4, rcs: 0.6,
    arm: { iris: 4, meteor: 4, aim120: 4, gbu12: 4, gbu31: 2, tank: 3 },
    m: { a: 'raptor', L: 16.9, span: 11.2, col: 0x7a858e, kf21: 1 } });
  add({ id: 'f15i', name: 'F-15I Ra’am', nation: 'il', cls: 'tactical', tier: 3, unlock: 'x_il',
    vmax: 2650, thr: 31, ab: 1, turn: 20, roll: 175, hp: 140, radar: 32000, fuel: 700, stall: 250,
    gun: { name: 'M61A1 20 мм', ammo: 510 }, flares: 40, chaff: 40, load: 11000, slots: 4, rcs: 1.2,
    arm: { python5: 4, aim120: 4, mk82: 12, mk84: 4, gbu12: 6, gbu31: 4, gbu39: 8, agm65: 4, tank: 3, tpod: 1 },
    m: { a: 'eagle', L: 19.4, span: 13, col: 0xb8a684, col2: 0x8e7a57, cft: 1, tandem: 1, camo: 3 } });

  // Подтягиваем: удаляем пустые записи вооружения
  A.forEach(function (p) {
    Object.keys(p.arm).forEach(function (k) { if (!p.arm[k] || !SF.WEAPONS[k]) delete p.arm[k]; });
  });
  SF.AIRCRAFT = A;
  SF.AC = {};
  A.forEach(function (p) { SF.AC[p.id] = p; });

  // Самолёты только для ИИ (заправщики, мишени) — не входят в ангар
  SF.AI_ONLY = {
    kc135: { id: 'kc135', name: 'KC-135 Stratotanker', nation: 'us', cls: 'special', vmax: 900, thr: 8, turn: 6, roll: 30, hp: 300, m: { a: 'b707', L: 41.5, span: 39.9, col: 0x9ea6ad } },
    il78: { id: 'il78', name: 'Ил-78М', nation: 'ru', cls: 'special', vmax: 850, thr: 8, turn: 6, roll: 30, hp: 300, m: { a: 'il76', L: 46.6, span: 50.5, col: 0xc7ccd0 } },
    drone: { id: 'drone', name: 'Беспилотник', nation: 'xx', cls: 'special', vmax: 420, thr: 8, turn: 10, roll: 60, hp: 40, arm: { agm65: 2 }, radar: 12000, m: { a: 'drone', L: 8, span: 14, col: 0xb0b6ba } },
    cruiseT: { id: 'cruiseT', name: 'Крылатая ракета', nation: 'xx', cls: 'special', vmax: 850, thr: 10, turn: 4, roll: 40, hp: 20, m: { a: 'cruise', L: 6, span: 3, col: 0x9a9fa3 } },
    recon: { id: 'recon', name: 'Высотный разведчик', nation: 'xx', cls: 'special', vmax: 3200, thr: 20, turn: 4, roll: 40, hp: 120, m: { a: 'xb70', L: 32, span: 17, col: 0x1e2226 } },
    balloon: { id: 'balloon', name: 'Аэростат', nation: 'xx', cls: 'special', vmax: 60, thr: 1, turn: 1, roll: 1, hp: 30, m: { a: 'balloon', L: 20, span: 20, col: 0xeeeeee } }
  };
})();

SF.kmh = function (u) { return u * 7.2; };
SF.toU = function (kmh) { return kmh / 7.2; };

// Особенности конкретных машин (настоящие конструктивные решения) — влияют на лётную модель.
// tvc — управляемый вектор тяги, vg — крыло изменяемой стреловидности, sc — сверхзвук без форсажа (суперкруиз),
// can — ПГО (переднее горизонтальное оперение), arm — бронирование кабины и агрегатов, fbw — быстрый крен (ЭДСУ),
// aoa — высокие углы атаки (наплывы), alt — двигатели для больших высот и скоростей, viff — поворотные сопла (СВВП),
// rng — увеличенная дальность (конформные/большие баки), gun — тяжёлая пушка, ew — мощная РЭБ
SF.FEATS = {
  tvc: { n: 'Управляемый вектор тяги', s: 'УВТ', d: 'Сопла отклоняются: на малой скорости нос слушается, можно «кобру» — ручка полностью на себя на скорости ниже ~600 км/ч. Нет сваливания на крыло.' },
  vg: { n: 'Изменяемая стреловидность', s: 'КИС', d: 'На малой скорости крыло раскрыто — больше подъёмной силы, меньше скорость сваливания. На большой — сложено, меньше сопротивление. Работает автоматически.' },
  sc: { n: 'Суперкруиз', s: 'СК', d: 'Сверхзвук без форсажа: тяга на максимале выше, звуковой барьер проходится легче, топливо экономится.' },
  can: { n: 'ПГО (утки)', s: 'ПГО', d: 'Переднее оперение: нос быстрее реагирует на ручку, чуть больше располагаемая перегрузка.' },
  arm: { n: 'Бронирование', s: 'БРОНЯ', d: 'Бронированная кабина и агрегаты: попадания наносят на 40% меньше урона.' },
  fbw: { n: 'Электродистанционное управление', s: 'ЭДСУ', d: 'Очень быстрый крен и чёткий отклик.' },
  aoa: { n: 'Большие углы атаки', s: 'УА+', d: 'Наплывы крыла: выше критический угол атаки — круче вираж на малой скорости.' },
  alt: { n: 'Высотный перехватчик', s: 'ВЫС', d: 'Двигатели почти не теряют тягу на высоте; мощная РЛС.' },
  viff: { n: 'Поворотные сопла', s: 'СВВП', d: 'Кнопка закрылков поворачивает сопла вниз: висение, вертикальные взлёт и посадка, в том числе на палубу.' },
  rng: { n: 'Большая дальность', s: 'ДАЛЬН', d: 'Увеличенный запас топлива.' },
  gun: { n: 'Тяжёлая пушка', s: 'ПУШКА', d: 'Тяжёлая 30-мм пушка: высокий темп, мощный снаряд, заметная отдача.' }
};
SF.FEAT = {
  su30sm2: { tvc: 1, can: 1 }, su35s: { tvc: 1 }, su57: { tvc: 1, sc: 1 }, f22: { tvc: 1, sc: 1 }, mig35: { tvc: 1, aoa: 1 },
  f14d: { vg: 1 }, f111: { vg: 1, rng: 1 }, b1b: { vg: 1 }, su24m: { vg: 1 }, mig27: { vg: 1, gun: 1 }, tu22m3: { vg: 1 }, tu160m: { vg: 1, sc: 1 },
  tornado: { vg: 1 }, tornadoecr: { vg: 1 },
  typhoon: { sc: 1, can: 1 }, rafale: { sc: 1, can: 1 }, rafalem: { can: 1 }, gripen: { sc: 1, can: 1 }, j20: { sc: 1, can: 1 }, j10c: { can: 1, fbw: 1 },
  su33: { can: 1 }, su34: { can: 1, arm: 1, rng: 1 }, xb70: { can: 1, sc: 1, alt: 1 },
  su25sm3: { arm: 1, gun: 1 }, a10c: { arm: 1, gun: 1 },
  f16c: { fbw: 1 }, f2: { fbw: 1 }, kf21: { fbw: 1 }, fa18e: { aoa: 1 }, fa18f: { aoa: 1 }, ea18g: { aoa: 1 }, mig29smt: { aoa: 1 }, su27sm: { aoa: 1 },
  mig25bm: { alt: 1 }, mig31bm: { alt: 1 }, mig31k: { alt: 1 },
  av8b: { viff: 1 }, f15e: { rng: 1 }, f15ex: { rng: 1 }, f15i: { rng: 1 }, b52h: { rng: 1 }, tu95ms: { rng: 1 }
};
