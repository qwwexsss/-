// SKYFRONT — база вооружения.
// Все расстояния в игровых единицах (u), скорости — u/s. 1 u/s ≈ 7.2 км/ч на индикаторе.
// kind:
//  ir     — ракета ближнего боя с ИК-ГСН (захват в конусе, ловушки)
//  radar  — ракета средней/большой дальности (нужен радарный захват, диполи)
//  arm    — противорадиолокационная (наводится только на РЛС ПВО)
//  agm    — ракета воздух-поверхность (наземные цели)
//  ship   — противокорабельная
//  cruise — крылатая ракета (большая дальность, медленная)
//  bomb   — свободнопадающая бомба
//  gbomb  — управляемая бомба (планирует на захваченную цель)
//  cluster— кассетная (большой радиус, слабее по укреплённым)
//  rocket — НАР (неуправляемые, залпом)
//  tank   — подвесной топливный бак
//  pod    — подвесной контейнер (РЭБ / прицельный)
var SF = window.SF || (window.SF = {});

SF.WEAPONS = {
  // --- воздух-воздух, ИК
  aim9x:  { name: 'AIM-9X', kind: 'ir', irccm: 0.6, range: 4200, speed: 620, turn: 2.6, dmg: 75, mass: 85, cone: 35, life: 9 },
  r73:    { name: 'Р-73', kind: 'ir', irccm: 0.8, range: 4000, speed: 600, turn: 2.8, dmg: 75, mass: 105, cone: 40, life: 9 },
  iris:   { name: 'IRIS-T', kind: 'ir', range: 4300, speed: 640, turn: 2.7, dmg: 75, mass: 87, cone: 38, life: 9 },
  micair: { name: 'MICA IR', kind: 'ir', range: 5000, speed: 640, turn: 2.4, dmg: 72, mass: 112, cone: 33, life: 10 },
  pl10:   { name: 'PL-10', kind: 'ir', range: 4300, speed: 630, turn: 2.8, dmg: 75, mass: 89, cone: 40, life: 9 },
  aam5:   { name: 'AAM-5', kind: 'ir', range: 4100, speed: 610, turn: 2.6, dmg: 74, mass: 95, cone: 36, life: 9 },
  python5:{ name: 'Python-5', kind: 'ir', range: 4300, speed: 630, turn: 2.8, dmg: 75, mass: 105, cone: 40, life: 9 },
  // --- воздух-воздух, радиолокационные
  aim120: { name: 'AIM-120D', kind: 'radar', range: 17000, speed: 700, turn: 1.6, dmg: 80, mass: 160, cone: 60, life: 32 },
  aim7:   { name: 'AIM-7M', kind: 'radar', range: 12000, speed: 620, turn: 1.3, dmg: 85, mass: 230, cone: 50, life: 26 },
  aim54:  { name: 'AIM-54 Phoenix', kind: 'radar', range: 30000, speed: 760, turn: 0.9, dmg: 100, mass: 450, cone: 60, life: 50 },
  r77:    { name: 'Р-77-1', kind: 'radar', range: 16000, speed: 690, turn: 1.6, dmg: 80, mass: 190, cone: 60, life: 32 },
  r27er:  { name: 'Р-27ЭР', kind: 'radar', range: 14000, speed: 650, turn: 1.3, dmg: 90, mass: 350, cone: 50, life: 30 },
  r37m:   { name: 'Р-37М', kind: 'radar', range: 34000, speed: 820, turn: 0.9, dmg: 110, mass: 510, cone: 60, life: 55 },
  r33:    { name: 'Р-33С', kind: 'radar', range: 26000, speed: 760, turn: 0.9, dmg: 100, mass: 490, cone: 60, life: 46 },
  r40:    { name: 'Р-40РД', kind: 'radar', range: 15000, speed: 650, turn: 0.8, dmg: 110, mass: 475, cone: 45, life: 32 },
  meteor: { name: 'Meteor', kind: 'radar', range: 24000, speed: 720, turn: 1.4, dmg: 85, mass: 190, cone: 60, life: 44 },
  micaem: { name: 'MICA EM', kind: 'radar', range: 13000, speed: 680, turn: 1.8, dmg: 72, mass: 112, cone: 60, life: 26 },
  pl15:   { name: 'PL-15', kind: 'radar', range: 22000, speed: 720, turn: 1.5, dmg: 82, mass: 210, cone: 60, life: 40 },
  aam4:   { name: 'AAM-4B', kind: 'radar', range: 16000, speed: 690, turn: 1.5, dmg: 80, mass: 220, cone: 60, life: 32 },
  // --- ПРР
  agm88:  { name: 'AGM-88 HARM', kind: 'arm', range: 22000, speed: 640, turn: 1.0, dmg: 140, mass: 360, cone: 45, life: 50 },
  kh31p:  { name: 'Х-31П', kind: 'arm', range: 22000, speed: 700, turn: 1.0, dmg: 140, mass: 600, cone: 45, life: 50 },
  alarm:  { name: 'ALARM', kind: 'arm', range: 18000, speed: 600, turn: 1.0, dmg: 130, mass: 265, cone: 45, life: 50 },
  // --- воздух-поверхность
  agm65:  { name: 'AGM-65 Maverick', kind: 'agm', range: 9000, speed: 330, turn: 1.1, dmg: 180, mass: 300, cone: 30, life: 45 },
  kh29:   { name: 'Х-29Т', kind: 'agm', range: 8000, speed: 340, turn: 1.0, dmg: 260, mass: 680, cone: 30, life: 45 },
  kh38:   { name: 'Х-38МЭ', kind: 'agm', range: 12000, speed: 360, turn: 1.1, dmg: 230, mass: 520, cone: 30, life: 50 },
  brim:   { name: 'Brimstone', kind: 'agm', range: 9000, speed: 330, turn: 1.3, dmg: 170, mass: 50, cone: 35, life: 45 },
  aasm:   { name: 'AASM Hammer', kind: 'agm', range: 11000, speed: 280, turn: 1.0, dmg: 220, mass: 340, cone: 35, life: 60 },
  jsm:    { name: 'JSM', kind: 'agm', range: 15000, speed: 300, turn: 1.0, dmg: 240, mass: 410, cone: 35, life: 70 },
  // --- противокорабельные
  harpoon:{ name: 'AGM-84 Harpoon', kind: 'ship', range: 26000, speed: 240, turn: 0.8, dmg: 420, mass: 520, cone: 50, life: 140 },
  lrasm:  { name: 'AGM-158C LRASM', kind: 'ship', range: 34000, speed: 250, turn: 0.8, dmg: 480, mass: 1100, cone: 60, life: 160 },
  kh35:   { name: 'Х-35У', kind: 'ship', range: 26000, speed: 250, turn: 0.8, dmg: 400, mass: 520, cone: 50, life: 140 },
  kh31a:  { name: 'Х-31АД', kind: 'ship', range: 22000, speed: 480, turn: 0.8, dmg: 380, mass: 650, cone: 45, life: 70 },
  kh32:   { name: 'Х-32', kind: 'ship', range: 38000, speed: 560, turn: 0.7, dmg: 650, mass: 5800, cone: 60, life: 90 },
  exocet: { name: 'AM39 Exocet', kind: 'ship', range: 24000, speed: 250, turn: 0.8, dmg: 400, mass: 670, cone: 45, life: 130 },
  asm2:   { name: 'ASM-2', kind: 'ship', range: 24000, speed: 250, turn: 0.8, dmg: 400, mass: 530, cone: 45, life: 130 },
  yj83:   { name: 'YJ-83K', kind: 'ship', range: 24000, speed: 260, turn: 0.8, dmg: 410, mass: 715, cone: 45, life: 130 },
  kinzhal:{ name: 'Х-47М2 (игровая)', kind: 'ship', range: 40000, speed: 900, turn: 0.6, dmg: 700, mass: 4300, cone: 60, life: 60 },
  // --- крылатые ракеты
  agm86:  { name: 'AGM-86B ALCM', kind: 'cruise', range: 60000, speed: 200, turn: 0.6, dmg: 600, mass: 1450, cone: 180, life: 400 },
  jassm:  { name: 'AGM-158 JASSM', kind: 'cruise', range: 45000, speed: 200, turn: 0.7, dmg: 520, mass: 1020, cone: 180, life: 300 },
  kh101:  { name: 'Х-101', kind: 'cruise', range: 60000, speed: 200, turn: 0.6, dmg: 600, mass: 2400, cone: 180, life: 400 },
  kh555:  { name: 'Х-555', kind: 'cruise', range: 55000, speed: 200, turn: 0.6, dmg: 520, mass: 1280, cone: 180, life: 380 },
  kh59:   { name: 'Х-59МК2', kind: 'cruise', range: 35000, speed: 190, turn: 0.7, dmg: 420, mass: 770, cone: 180, life: 260 },
  storm:  { name: 'Storm Shadow', kind: 'cruise', range: 40000, speed: 200, turn: 0.7, dmg: 520, mass: 1300, cone: 180, life: 300 },
  // --- свободнопадающие бомбы
  mk82:   { name: 'Mk 82', kind: 'bomb', dmg: 180, radius: 55, mass: 227 },
  mk84:   { name: 'Mk 84', kind: 'bomb', dmg: 420, radius: 95, mass: 907 },
  m117:   { name: 'M117', kind: 'bomb', dmg: 260, radius: 70, mass: 340 },
  fab250: { name: 'ФАБ-250', kind: 'bomb', dmg: 190, radius: 58, mass: 250 },
  fab500: { name: 'ФАБ-500', kind: 'bomb', dmg: 300, radius: 75, mass: 500 },
  fab3000:{ name: 'ФАБ-3000', kind: 'bomb', dmg: 900, radius: 150, mass: 3000 },
  // --- управляемые бомбы
  gbu12:  { name: 'GBU-12 Paveway II', kind: 'gbomb', dmg: 200, radius: 50, mass: 227, cone: 70, glide: 1.0 },
  gbu31:  { name: 'GBU-31 JDAM', kind: 'gbomb', dmg: 440, radius: 95, mass: 934, cone: 80, glide: 1.0 },
  gbu39:  { name: 'GBU-39 SDB', kind: 'gbomb', dmg: 150, radius: 35, mass: 129, cone: 85, glide: 2.2 },
  gbu57:  { name: 'GBU-57 MOP', kind: 'gbomb', dmg: 2200, radius: 110, mass: 13600, cone: 70, glide: 0.8, bunker: true },
  kab500: { name: 'КАБ-500Кр', kind: 'gbomb', dmg: 320, radius: 70, mass: 520, cone: 70, glide: 1.0 },
  kab1500:{ name: 'КАБ-1500Л', kind: 'gbomb', dmg: 700, radius: 110, mass: 1525, cone: 70, glide: 0.9, bunker: true },
  upab:   { name: 'УПАБ-1500Б', kind: 'gbomb', dmg: 650, radius: 105, mass: 1500, cone: 85, glide: 2.0 },
  // --- кассетные (только в соответствующих сценариях — тип поражения по площади)
  cbu97:  { name: 'CBU-97', kind: 'cluster', dmg: 120, radius: 160, mass: 420 },
  rbk500: { name: 'РБК-500', kind: 'cluster', dmg: 120, radius: 150, mass: 500 },
  // --- НАР
  hydra:  { name: 'Hydra 70 (блок)', kind: 'rocket', dmg: 55, radius: 18, mass: 280, salvo: 19, speed: 520 },
  s8:     { name: 'С-8 (блок)', kind: 'rocket', dmg: 55, radius: 18, mass: 380, salvo: 20, speed: 520 },
  s13:    { name: 'С-13 (блок)', kind: 'rocket', dmg: 110, radius: 25, mass: 500, salvo: 5, speed: 500 },
  // --- прочее
  tank:   { name: 'Подвесной топливный бак', kind: 'tank', mass: 1100, fuel: 0.35 },
  ecm:    { name: 'Контейнер РЭБ', kind: 'pod', mass: 400, ecm: 0.45 },
  tpod:   { name: 'Прицельный контейнер', kind: 'pod', mass: 200, tpod: true },
  // --- специальное (AC-130J, C-130)
  g105:   { name: 'Гаубица 105 мм', kind: 'gunship', dmg: 160, radius: 30, rate: 0.25, ammo: 60, speed: 700 },
  g30:    { name: 'Пушка 30 мм', kind: 'gunship', dmg: 30, radius: 10, rate: 3, ammo: 600, speed: 900 },
  cargo:  { name: 'Груз (поддоны)', kind: 'cargo', mass: 2000 },
};

// Человекочитаемые названия типов
SF.WKIND = {
  ir: 'Р-ВВ ближняя (ИК)', radar: 'Р-ВВ средняя/большая', arm: 'Противорадиолокационная', agm: 'Воздух-поверхность',
  ship: 'Противокорабельная', cruise: 'Крылатая ракета', bomb: 'Свободнопадающая бомба', gbomb: 'Управляемая бомба',
  cluster: 'Кассетная', rocket: 'НАР', tank: 'Топливный бак', pod: 'Контейнер', gunship: 'Бортовое орудие', cargo: 'Груз'
};

// Какие типы считаются воздух-воздух / воздух-земля
SF.isAA = function (k) { return k === 'ir' || k === 'radar'; };
SF.isAG = function (k) { return k === 'agm' || k === 'arm' || k === 'bomb' || k === 'gbomb' || k === 'cluster' || k === 'rocket' || k === 'cruise'; };
SF.isBombKind = function (k) { return k === 'bomb' || k === 'gbomb' || k === 'cluster'; };
SF.isMissileKind = function (k) { return k === 'ir' || k === 'radar' || k === 'arm' || k === 'agm' || k === 'ship' || k === 'cruise'; };
