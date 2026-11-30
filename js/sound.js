// Простые режимы звука вместо сложного эквалайзера.
import { engine } from './audio.js';
import { settings, saveSettings } from './store.js';

export const SOUND_MODES = [
  { id: 'normal', name: 'Обычный', hint: 'как записано', eq: [0, 0, 0, 0, 0, 0, 0, 0], pre: 0, rate: 1, pitch: true, echo: 0 },
  { id: 'louder', name: 'Громче', hint: 'плотнее и громче', eq: [2, 1, 0, 0, 1, 1, 1, 0], pre: 6, rate: 1, pitch: true, echo: 0 },
  { id: 'bass', name: 'Бас', hint: 'больше низов', eq: [7, 5, 3, 1, 0, 0, 0, 0], pre: 0, rate: 1, pitch: true, echo: 0 },
  { id: 'speedup', name: 'Speed up', hint: 'быстрее и выше', eq: [1, 0, 0, 0, 0, 1, 1, 1], pre: 0, rate: 1.25, pitch: false, echo: 0 },
  { id: 'slowed', name: 'Slowed', hint: 'медленнее, ниже, с эхом', eq: [3, 2, 1, 0, -1, -2, -3, -3], pre: 0, rate: 0.85, pitch: false, echo: 0.28 },
  { id: 'echo', name: 'Эхо', hint: 'как в большом зале', eq: [1, 0, 0, 0, 0, 0, 1, 1], pre: 0, rate: 1, pitch: true, echo: 0.38 },
  { id: 'phones', name: 'Наушники', hint: 'объёмнее и мягче', eq: [3, 2, 0, -1, 0, 2, 3, 2], pre: 0, rate: 1, pitch: true, echo: 0.08 },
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
