// SKYFRONT — сохранение, прогрессия, модернизации.
var SF = window.SF || (window.SF = {});

SF.UPGRADES = [
  { id: 'engine', name: 'Двигатель', desc: 'Тяга и максимальная скорость', max: 3, fx: function (l) { return { thr: 1 + 0.07 * l, vmax: 1 + 0.035 * l }; } },
  { id: 'aero', name: 'Управляемость', desc: 'Угловые скорости тангажа и крена', max: 3, fx: function (l) { return { turn: 1 + 0.07 * l, roll: 1 + 0.08 * l }; } },
  { id: 'airframe', name: 'Прочность планера', desc: 'Запас прочности и живучесть', max: 3, fx: function (l) { return { hp: 1 + 0.13 * l }; } },
  { id: 'radar', name: 'Радар и обнаружение', desc: 'Дальность РЛС и скорость захвата', max: 3, fx: function (l) { return { radar: 1 + 0.15 * l, lock: 1 - 0.15 * l }; } },
  { id: 'ew', name: 'Средства защиты', desc: 'Ловушки, диполи и РЭБ', max: 3, fx: function (l) { return { cm: 1 + 0.35 * l, ecm: 0.07 * l }; } },
  { id: 'guidance', name: 'Системы наведения', desc: 'Манёвренность ракет и точность бомб', max: 2, fx: function (l) { return { mturn: 1 + 0.12 * l, bombAcc: 1 + 0.25 * l }; } },
  { id: 'fuel', name: 'Топливная система', desc: 'Запас топлива', max: 2, fx: function (l) { return { fuel: 1 + 0.18 * l }; } },
  { id: 'arms', name: 'Расширенное вооружение', desc: 'Доступ к особым боеприпасам (★)', max: 1, fx: function () { return {}; } }
];
SF.ADV_WEAPONS = { gbu57: 1, fab3000: 1, lrasm: 1, r37m: 1, upab: 1, kab1500: 1, storm: 1, aim54: 1, meteor: 1, pl15: 1 };
SF.RANKS = [
  { xp: 0, name: 'Лейтенант' }, { xp: 1200, name: 'Старший лейтенант' }, { xp: 3000, name: 'Капитан' }, { xp: 6000, name: 'Майор' },
  { xp: 10000, name: 'Подполковник' }, { xp: 16000, name: 'Полковник' }, { xp: 25000, name: 'Генерал-майор' }, { xp: 38000, name: 'Генерал-лейтенант' }, { xp: 55000, name: 'Генерал-полковник' }
];

SF.upgradeCost = function (spec, upId, level) {
  var base = { engine: 900, aero: 800, airframe: 700, radar: 750, ew: 600, guidance: 850, fuel: 500, arms: 2500 }[upId] || 800;
  return Math.round(base * (0.6 + spec.tier * 0.45) * (level === 1 ? 1 : level === 2 ? 1.8 : 3) / 50) * 50;
};
SF.upgradeReq = function (spec, upId, level) {
  // уровень 3 требует звания; «расширенное вооружение» — тоже
  if (upId === 'arms') return { rank: Math.min(4, spec.tier) };
  if (level >= 3) return { rank: Math.min(5, spec.tier + 1) };
  return null;
};

// тестовая версия: всё открыто, отдельное сохранение (основной прогресс не трогается)
SF.TEST = /[?&]test\b/.test(location.search) || /\/test\//.test(location.pathname);

SF.Save = {
  key: SF.TEST ? 'skyfront_save_test' : 'skyfront_save_v1',
  data: null,
  defaults: function () {
    var unl = SF.AIRCRAFT.filter(function (a) { return a.unlock === 'start'; }).map(function (a) { return a.id; });
    return {
      v: 1, credits: 6000, xp: 0, unlocked: unl, newUnlocks: [], done: {}, upgrades: {}, installed: {}, skins: {}, skinSel: {}, tail: {}, loadouts: {},
      selected: 'f16c', lastMission: null,
      settings: { quality: 'medium', volume: 0.7, voice: true, sens: 1, invert: false, hud: 1, keys: {}, mouse: false, touch: 'auto', difficulty: 'normal', realism: 'real', tctl: 'stick', fm: 'real' },
      stats: { flights: 0, wins: 0, airKills: 0, groundKills: 0, shipKills: 0, bombs: 0, bombHits: 0, missiles: 0, deaths: 0, ejects: 0, friendly: 0, time: 0, landings: 0, carrierLandings: 0 }
    };
  },
  load: function () {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { d = null; }
    var def = this.defaults();
    if (!d || d.v !== 1) d = def;
    // дополнение недостающих полей
    Object.keys(def).forEach(function (k) { if (d[k] == null) d[k] = def[k]; });
    Object.keys(def.settings).forEach(function (k) { if (d.settings[k] == null) d.settings[k] = def.settings[k]; });
    Object.keys(def.stats).forEach(function (k) { if (d.stats[k] == null) d.stats[k] = def.stats[k]; });
    def.unlocked.forEach(function (id) { if (d.unlocked.indexOf(id) < 0) d.unlocked.push(id); });
    if (SF.TEST) { SF.AIRCRAFT.forEach(function (a) { if (d.unlocked.indexOf(a.id) < 0) d.unlocked.push(a.id); }); d.newUnlocks = []; if (d.credits < 500000) d.credits = 999999; if (d.xp < 55000) d.xp = 55000; }
    this.data = d;
    return d;
  },
  save: function () { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { } },
  reset: function () { this.data = this.defaults(); this.save(); },
  isUnlocked: function (id) { return SF.TEST || this.data.unlocked.indexOf(id) >= 0; },
  missionDone: function (mid) { return !!this.data.done[mid]; },
  rank: function () {
    var xp = this.data.xp, r = 0;
    for (var i = 0; i < SF.RANKS.length; i++) if (xp >= SF.RANKS[i].xp) r = i;
    return r;
  },
  upLevel: function (acId, upId) { var u = this.data.upgrades[acId]; return u && u[upId] || 0; },
  upInstalled: function (acId, upId) {
    var i = this.data.installed[acId];
    if (i && i[upId] != null) return Math.min(i[upId], this.upLevel(acId, upId));
    return this.upLevel(acId, upId);
  },
  buyUpgrade: function (acId, upId) {
    var spec = SF.AC[acId]; var lvl = this.upLevel(acId, upId) + 1;
    var up = SF.UPGRADES.filter(function (u) { return u.id === upId; })[0];
    if (!up || lvl > up.max) return { ok: false, msg: 'Максимальный уровень' };
    if (!this.isUnlocked(acId)) return { ok: false, msg: 'Самолёт не разблокирован' };
    var req = SF.upgradeReq(spec, upId, lvl);
    if (req && req.rank && this.rank() < req.rank) return { ok: false, msg: 'Требуется звание: ' + SF.RANKS[req.rank].name };
    var cost = SF.upgradeCost(spec, upId, lvl);
    if (this.data.credits < cost) return { ok: false, msg: 'Недостаточно кредитов' };
    this.data.credits -= cost;
    (this.data.upgrades[acId] = this.data.upgrades[acId] || {})[upId] = lvl;
    (this.data.installed[acId] = this.data.installed[acId] || {})[upId] = lvl;
    this.save();
    return { ok: true };
  },
  setInstalled: function (acId, upId, lvl) {
    (this.data.installed[acId] = this.data.installed[acId] || {})[upId] = Math.max(0, Math.min(lvl, this.upLevel(acId, upId)));
    this.save();
  },
  // итоговые модификаторы самолёта
  mods: function (acId) {
    var r = { thr: 1, vmax: 1, turn: 1, roll: 1, hp: 1, radar: 1, lock: 1, cm: 1, ecm: 0, mturn: 1, bombAcc: 1, fuel: 1 };
    var self = this;
    SF.UPGRADES.forEach(function (u) {
      var l = self.upInstalled(acId, u.id); if (!l) return;
      var fx = u.fx(l); Object.keys(fx).forEach(function (k) { if (k === 'ecm') r[k] += fx[k]; else r[k] *= fx[k]; });
    });
    return r;
  },
  weaponAllowed: function (acId, wid) {
    if (SF.TEST || !SF.ADV_WEAPONS[wid]) return true;
    return this.upInstalled(acId, 'arms') >= 1;
  },
  ownsSkin: function (acId, skin) { if (skin === 'factory' || SF.TEST) return true; var s = this.data.skins[acId]; return s && s.indexOf(skin) >= 0; },
  buySkin: function (acId, skin) {
    var sk = SF.SKINS.filter(function (s) { return s.id === skin; })[0]; if (!sk) return { ok: false };
    if (this.ownsSkin(acId, skin)) return { ok: true };
    if (this.data.credits < sk.price) return { ok: false, msg: 'Недостаточно кредитов' };
    this.data.credits -= sk.price;
    (this.data.skins[acId] = this.data.skins[acId] || []).push(skin);
    this.save(); return { ok: true };
  },
  // разблокировка по итогам миссии
  completeMission: function (mid, grade, score) {
    var d = this.data, newly = [];
    var prev = d.done[mid];
    var order = 'DCBAS';
    if (!prev || order.indexOf(grade) > order.indexOf(prev.grade)) d.done[mid] = { grade: grade, score: score, n: prev ? prev.n + 1 : 1 };
    else prev.n++;
    SF.AIRCRAFT.forEach(function (a) {
      if (a.unlock === mid && d.unlocked.indexOf(a.id) < 0) { d.unlocked.push(a.id); newly.push(a.id); }
    });
    d.newUnlocks = d.newUnlocks.concat(newly);
    this.save();
    return newly;
  }
};
