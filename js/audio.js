// Аудио-движок: <audio> → предусилитель → 8-полосный эквалайзер → лимитер → анализаторы → громкость.
import { bus, settings } from './store.js';
import { clamp } from './util.js';

export const BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000];
export const BAND_LABELS = ['60', '170', '310', '600', '1k', '3k', '6k', '12k'];
export const PRESETS = {
  flat: { name: 'Плоский', g: [0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { name: 'Бас', g: [7, 5, 3, 1, 0, 0, 0, 0] },
  vocal: { name: 'Вокал', g: [-2, -1, 0, 2, 4, 4, 2, 0] },
  electro: { name: 'Электро', g: [5, 3, 0, -2, -1, 2, 4, 5] },
  acoustic: { name: 'Акустика', g: [3, 3, 2, 1, 1, 2, 3, 2] },
  soft: { name: 'Мягкий', g: [2, 1, 0, 0, -1, -2, -3, -4] },
  club: { name: 'Клуб', g: [6, 4, 1, 0, 0, 1, 3, 4] },
};

class Engine {
  constructor() {
    const el = (this.el = new Audio());
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    this.ctx = null;
    this.graph = false;
    this._playing = false;
    this.mode = 'audio';   // 'audio' — свой звук; 'yt' — проигрыватель YouTube
    this.ytb = null;
    this.levels = { bass: 0, mid: 0, high: 0, all: 0 };
    this.beat = 0;       // 1 в момент бита, затем затухает
    this.bpm = 0;
    this.spectrum = new Float32Array(64);
    this._lastBeat = 0;
    this._hist = [];
    this._intervals = [];
    this._phase = 0;

    const on = () => this.mode === 'audio';
    const fire = (name) => () => { if (on()) bus.emit('audio:' + name); };
    el.addEventListener('play', () => { this._playing = true; if (on()) bus.emit('audio:state'); });
    el.addEventListener('pause', () => { this._playing = false; if (on()) bus.emit('audio:state'); });
    el.addEventListener('ended', () => { this._playing = false; if (on()) bus.emit('audio:ended'); });
    el.addEventListener('waiting', fire('waiting'));
    el.addEventListener('playing', () => { this._playing = true; if (on()) bus.emit('audio:playing'); });
    el.addEventListener('canplay', fire('canplay'));
    el.addEventListener('error', () => { if (on()) bus.emit('audio:error', el.error); });
    el.addEventListener('durationchange', fire('duration'));
  }

  // Должно вызываться из жеста пользователя (требование iOS).
  unlock() {
    if (!this.ctx && settings.fx !== false) this._initGraph();
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  _initGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const c = (this.ctx = new AC());
      this.src = c.createMediaElementSource(this.el);
      this.pre = c.createGain();
      this.filters = BANDS.map((f, i) => {
        const b = c.createBiquadFilter();
        b.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking';
        b.frequency.value = f;
        b.Q.value = 1.05;
        b.gain.value = settings.eqGains[i] || 0;
        return b;
      });
      this.limiter = c.createDynamicsCompressor();
      this.limiter.threshold.value = -4;
      this.limiter.knee.value = 8;
      this.limiter.ratio.value = 14;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.2;
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;
      this.beatAn = c.createAnalyser();
      this.beatAn.fftSize = 1024;
      this.beatAn.smoothingTimeConstant = 0;
      this.master = c.createGain();

      let node = this.src;
      node.connect(this.pre); node = this.pre;
      for (const f of this.filters) { node.connect(f); node = f; }
      node.connect(this.limiter);
      // эхо: задержка с обратной связью, подмешивается к сухому звуку
      this.delay = c.createDelay(1.5); this.delay.delayTime.value = 0.28;
      this.fb = c.createGain(); this.fb.gain.value = 0.35;
      this.wet = c.createGain(); this.wet.gain.value = 0;
      node.connect(this.delay); this.delay.connect(this.fb); this.fb.connect(this.delay);
      this.delay.connect(this.wet); this.wet.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.limiter.connect(this.beatAn);
      this.limiter.connect(this.master);
      this.master.connect(c.destination);

      this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.bfreq = new Uint8Array(this.beatAn.frequencyBinCount);
      this.pre.gain.value = Math.pow(10, (settings.preamp || 0) / 20);
      this.master.gain.value = settings.volume;
      this.graph = true;
      bus.emit('audio:graph');
      // iOS приостанавливает звук после звонка/блокировки — возобновляем сами
      const revive = () => { if (this.ctx.state !== 'running' && !this.el.paused) this.ctx.resume().catch(() => {}); };
      this.ctx.onstatechange = revive;
      document.addEventListener('visibilitychange', revive);
      addEventListener('focus', revive);
    } catch (e) {
      console.warn('WebAudio graph failed', e);
      this.graph = false;
    }
  }

  setGain(i, db) { if (this.filters) this.filters[i].gain.setTargetAtTime(db, this.ctx.currentTime, 0.02); }
  setPreamp(db) { if (this.pre) this.pre.gain.setTargetAtTime(Math.pow(10, db / 20), this.ctx.currentTime, 0.02); }
  get playing() { return this.mode === 'yt' ? !!this.ytb?.playing : this._playing; }
  set playing(v) { this._playing = v; }
  setYT(b) { this.ytb = this.ytbYT = b; }
  setSC(b) { this.scb = b; }
  // SoundCloud — тот же «внешний» режим, что и YouTube (общий интерфейс плееров)
  async loadSC(url, autoplay = true, opts = {}) {
    this.resetBeat(); this.el.pause(); this.ytbYT?.stop();
    this.ytb = this.scb; this.mode = 'yt';
    this.scb.setVolume(settings.volume);
    await this.scb.load(url, autoplay, opts);
  }
  async loadYT(ids, autoplay = true, key = null) {
    this.scb?.stop(); this.ytb = this.ytbYT;
    this.resetBeat();
    this.el.pause();
    this.mode = 'yt';
    this.ytb.setVolume(settings.volume);
    this.ytb.setRate(settings.rate || 1);
    await this.ytb.load(ids, autoplay, key);
  }
  setVolume(v) {
    this.ytb?.setVolume(v);
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
    else this.el.volume = v;
  }
  setPitchLock(v) { const el = this.el; el.preservesPitch = v; el.webkitPreservesPitch = v; el.mozPreservesPitch = v; }
  setEcho(wet, time = 0.28, fb = 0.35) {
    if (!this.wet) return;
    const t = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(wet, t, 0.05); this.delay.delayTime.setTargetAtTime(time, t, 0.05); this.fb.gain.setTargetAtTime(fb, t, 0.05);
  }
  // плавные переходы между песнями
  rampVolume(to, sec) {
    if (this.master) { const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(to, t + sec); }
  }
  setRate(r) { this.el.playbackRate = r; this.el.defaultPlaybackRate = r; this.ytb?.setRate(r); }

  load(url) {
    if (this.mode === 'yt') { this.ytbYT?.stop(); this.scb?.stop(); }
    this.mode = 'audio';
    this.resetBeat();
    this.el.src = url;
    this.el.load();
    this.setRate(settings.rate || 1);
  }
  async play() {
    this.unlock();
    if (this.mode === 'yt') { this.ytb.play(); return true; }
    try { await this.el.play(); return true; } catch (e) { if (e?.name !== 'AbortError') console.warn('play()', e); return false; }
  }
  pause() { if (this.mode === 'yt') this.ytb.pause(); else this.el.pause(); }
  seek(t) { if (!isFinite(t)) return; if (this.mode === 'yt') this.ytb.seek(Math.max(0, t)); else this.el.currentTime = clamp(t, 0, this.duration || t); }
  get time() { return this.mode === 'yt' ? this.ytb.time : this.el.currentTime || 0; }
  get duration() { if (this.mode === 'yt') return this.ytb.duration; return isFinite(this.el.duration) ? this.el.duration : 0; }
  get buffered() { if (this.mode === 'yt') return this.ytb.loaded; try { const b = this.el.buffered; return b.length ? b.end(b.length - 1) : 0; } catch { return 0; } }

  fadeOut(ms = 4000) {
    if (this.mode === 'yt') return new Promise((res) => setTimeout(() => { this.pause(); res(); }, Math.min(ms, 1500)));
    return new Promise((res) => {
      const done = () => { this.pause(); this.setVolume(settings.volume); res(); };
      if (this.master) { this.master.gain.setTargetAtTime(0, this.ctx.currentTime, ms / 3500); setTimeout(done, ms); }
      else {
        let v = this.el.volume; const step = v / (ms / 100);
        const t = setInterval(() => { v -= step; if (v <= 0) { clearInterval(t); done(); } else this.el.volume = v; }, 100);
      }
    });
  }

  resetBeat() { this._hist = []; this._intervals = []; this.bpm = 0; this._lastBeat = 0; this.beat = 0; }

  // Вызывается каждый кадр. dt — мс.
  analyse(now, dt) {
    const L = this.levels;
    const decay = Math.pow(0.9, dt / 16);
    this.beat *= Math.pow(0.88, dt / 16);

    if (this.graph && this.mode === 'audio' && this.playing && this.ctx.state === 'running') {
      this.analyser.getByteFrequencyData(this.freq);
      this.beatAn.getByteFrequencyData(this.bfreq);
      const bw = this.ctx.sampleRate / 2 / this.freq.length;
      const avg = (a, lo, hi) => { let s = 0, n = 0; for (let i = Math.max(1, Math.round(lo / bw)); i <= Math.round(hi / bw) && i < a.length; i++) { s += a[i]; n++; } return n ? s / n / 255 : 0; };
      const bass = avg(this.freq, 30, 150), mid = avg(this.freq, 250, 2000), high = avg(this.freq, 4000, 12000);
      const k = 1 - Math.pow(0.6, dt / 16);
      L.bass += (bass - L.bass) * k; L.mid += (mid - L.mid) * k; L.high += (high - L.high) * k;
      L.all = (L.bass * 1.2 + L.mid + L.high) / 3.2;

      // 64 лог-полосы 40 Гц … 14 кГц для визуализатора
      const lo = Math.log(40), hi = Math.log(14000);
      for (let b = 0; b < 64; b++) {
        const f0 = Math.exp(lo + (hi - lo) * (b / 64)), f1 = Math.exp(lo + (hi - lo) * ((b + 1) / 64));
        const v = avg(this.freq, f0, Math.max(f1, f0 + bw));
        this.spectrum[b] += (v - this.spectrum[b]) * 0.55;
      }

      // детектор бита по энергии низов
      const bw2 = this.ctx.sampleRate / 2 / this.bfreq.length;
      let e = 0, n = 0;
      for (let i = Math.max(1, Math.round(40 / bw2)); i <= Math.round(140 / bw2); i++) { e += this.bfreq[i]; n++; }
      e = n ? e / n / 255 : 0;
      this._hist.push(e);
      if (this._hist.length > 70) this._hist.shift();
      const mean = this._hist.reduce((a, b) => a + b, 0) / this._hist.length;
      if (this._hist.length > 20 && e > mean * 1.28 && e > 0.28 && now - this._lastBeat > 270) {
        if (this._lastBeat) {
          const iv = now - this._lastBeat;
          if (iv < 1500) { this._intervals.push(iv); if (this._intervals.length > 24) this._intervals.shift(); }
        }
        this._lastBeat = now;
        this.beat = 1;
        if (this._intervals.length >= 6) {
          const s = this._intervals.slice().sort((a, b) => a - b);
          let bpm = 60000 / s[Math.floor(s.length / 2)];
          while (bpm < 70) bpm *= 2;
          while (bpm > 180) bpm /= 2;
          this.bpm = this.bpm ? this.bpm * 0.7 + bpm * 0.3 : bpm;
        }
        bus.emit('audio:beat');
      }
    } else {
      // нет звука — всё плавно затухает; «дыхание» для живости
      this._phase += dt / 1000;
      const idle = this.playing ? 0.12 + 0.06 * Math.sin(this._phase * 2) : 0;
      L.bass += (idle - L.bass) * 0.08; L.mid += (idle * 0.7 - L.mid) * 0.08; L.high += (idle * 0.5 - L.high) * 0.08;
      L.all = (L.bass + L.mid + L.high) / 3;
      if (this.playing && (!this.graph || this.mode === 'yt')) {
        // анализатор выключен (режим «фон»): рисуем мягкую имитацию, чтобы визуал не замирал
        const t = this._phase;
        for (let b = 0; b < 64; b++) {
          const v = 0.22 + 0.16 * Math.sin(t * 2.1 + b * 0.35) + 0.1 * Math.sin(t * 3.7 - b * 0.8);
          this.spectrum[b] += (Math.max(0, v) - this.spectrum[b]) * 0.1;
        }
      } else for (let b = 0; b < 64; b++) this.spectrum[b] *= decay;
    }
  }
}

export const engine = new Engine();
