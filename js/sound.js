// Простые режимы звука вместо сложного эквалайзера.
import { engine } from './audio.js';
import { settings, saveSettings } from './store.js';

export const SOUND_MODES = [
  { id: 'normal', name: 'Обычный', hint: 'как записано', col: ['#5b6270', '#2c3038'], eq: [0, 0, 0, 0, 0, 0, 0, 0], pre: 0, rate: 1, pitch: true, echo: 0 },
  { id: 'bass', name: 'Бас', hint: 'низы в грудь', col: ['#7b2ff7', '#3b0fa0'], eq: [8, 6, 3, 1, 0, 0, 0, 0], pre: -1, rate: 1, pitch: true, echo: 0 },
  { id: 'louder', name: 'Громче', hint: 'плотно и громко', col: ['#ff6b3d', '#b8331a'], eq: [2, 1, 0, 0, 1, 1, 1, 0], pre: 6, rate: 1, pitch: true, echo: 0 },
  { id: 'speedup', name: 'Speed up', hint: 'быстрее и выше', col: ['#ff3df2', '#8f1fd1'], eq: [1, 0, 0, 0, 0, 1, 1, 1], pre: 0, rate: 1.25, pitch: false, echo: 0 },
  { id: 'slowed', name: 'Slowed', hint: 'медленнее, ниже', col: ['#3d6bff', '#1b2f8f'], eq: [3, 2, 1, 0, -1, -2, -3, -3], pre: 0, rate: 0.85, pitch: false, echo: 0.12 },
  { id: 'slowedrev', name: 'Slowed + reverb', hint: 'медленно, с залом', col: ['#2a4a7a', '#0d1630'], eq: [4, 3, 1, 0, -1, -2, -3, -4], pre: 0, rate: 0.82, pitch: false, echo: 0.42 },
  { id: 'nightcore', name: 'Nightcore', hint: 'очень быстро и высоко', col: ['#ffd23d', '#ff7a1a'], eq: [0, 0, 0, 0, 1, 2, 2, 2], pre: 0, rate: 1.35, pitch: false, echo: 0 },
  { id: 'lofi', name: 'Lo-fi', hint: 'тёплый, мягкий, глухой', col: ['#c2a27a', '#6b5238'], eq: [3, 2, 1, 0, -1, -4, -7, -9], pre: 1, rate: 0.97, pitch: false, echo: 0.06 },
  { id: 'vocal', name: 'Голос', hint: 'слова чётче', col: ['#2ec4b6', '#13807a'], eq: [-2, -1, 0, 3, 4, 3, 1, 0], pre: 0, rate: 1, pitch: true, echo: 0 },
  { id: 'phones', name: 'Наушники', hint: 'объёмнее и мягче', col: ['#4d96ff', '#2457c5'], eq: [3, 2, 0, -1, 0, 2, 3, 2], pre: 0, rate: 1, pitch: true, echo: 0.08 },
  { id: 'echo', name: 'Концерт', hint: 'как в большом зале', col: ['#f15bb5', '#9b2c83'], eq: [1, 0, 0, 0, 0, 0, 1, 1], pre: 0, rate: 1, pitch: true, echo: 0.38 },
  { id: 'night', name: 'Ночь', hint: 'тише бас, мягче верх', col: ['#1c1c2e', '#08080f'], eq: [-3, -2, 0, 1, 1, 0, -2, -3], pre: -2, rate: 1, pitch: true, echo: 0.05 },
];

export function applySound(id = settings.soundMode || 'normal', save = true) {
  const m = SOUND_MODES.find((x) => x.id === id) || SOUND_MODES[0];
  settings.soundMode = m.id;
  settings.eqGains = m.eq.slice(); settings.eqPreset = 'custom';
  settings.preamp = m.pre; settings.rate = m.rate;
  m.eq.forEach((g, i) => engine.setGain(i, g));
  engine.setPreamp(m.pre);
  engine.setPitchLock(m.pitch);
  engine.setRate(m.rate);
  engine.setEcho(m.echo, m.id === 'slowed' ? 0.34 : 0.28, m.id === 'echo' ? 0.42 : 0.3);
  if (save) saveSettings();
  return m;
}
