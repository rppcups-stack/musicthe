// Plays provider streams and user-owned local files through one EQ/analyser graph.

const NOTE = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88 };
const CHORDS = {
  Chill: [['A', 'min'], ['F', 'maj'], ['C', 'maj'], ['G', 'maj']],
  LoFi: [['D', 'min'], ['G', 'maj'], ['B', 'min'], ['C', 'maj']],
  Pop: [['C', 'maj'], ['G', 'maj'], ['A', 'min'], ['F', 'maj']],
  Electronic: [['E', 'min'], ['C', 'maj'], ['D', 'maj'], ['A', 'min']],
  Rock: [['E', 'min'], ['G', 'maj'], ['D', 'maj'], ['A', 'maj']],
  Classical: [['F', 'maj'], ['D', 'min'], ['B', 'maj'], ['C', 'maj']],
  'Hip-Hop': [['A', 'min'], ['A', 'min'], ['F', 'maj'], ['G', 'maj']],
  Instrumental: [['D', 'maj'], ['A', 'maj'], ['B', 'min'], ['G', 'maj']],
  Ambient: [['C', 'maj'], ['A', 'min'], ['F', 'maj'], ['G', 'maj']],
  Jazz: [['D', 'min'], ['G', 'min'], ['C', 'maj'], ['F', 'maj']],
};

export const EQ_BANDS = [60, 230, 910, 3600, 14000];
export const EQ_PRESETS = {
  normal: [0, 0, 0, 0, 0], pop: [-1, 1, 2, 2, 0], rock: [4, 2, -1, 2, 3],
  jazz: [2, 1, -1, 1, 2], classical: [3, 0, -1, 0, 2], electronic: [4, 1, 0, 2, 4],
  bass: [7, 4, 0, -1, 1], vocal: [-2, -1, 3, 3, 0],
};

const SCALE = { maj: [0, 4, 7, 12, 16, 19, 24, 28], min: [0, 3, 7, 12, 15, 19, 24, 27] };
const semi = (root, n) => root * Math.pow(2, n / 12);

class Engine {
  constructor() {
    this.ctx = null;
    this.master = null; this.analyser = null;
    this.eqNodes = []; this.preamp = null;
    this.source = null; this.stopLoop = null; this.rendering = null;
    this.el = new Audio(); this.el.crossOrigin = 'anonymous';
    this.mode = 'none';
    this.volume = 0.85;
    this.onEnded = null; this.onTick = null; this.onState = null;
    this.duration = 0; this.paused = true;
    this._anim = null; this._raf = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.preamp = this.ctx.createGain();
      this.eqNodes = EQ_BANDS.map((f, i) => {
        const q = this.ctx.createBiquadFilter();
        q.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        q.frequency.value = f; q.Q.value = 0.9;
        return q;
      });
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      let prev = this.preamp;
      this.eqNodes.forEach((n) => { prev.connect(n); prev = n; });
      prev.connect(this.master);
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.applyVolume();
      this.el.addEventListener('ended', () => this.onEnded && this.onEnded());
      this.el.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(this.el.duration)) this.duration = this.el.duration;
        this._emit();
      });
      this.el.addEventListener('timeupdate', () => this.onTick && this.onTick());
      this.el.addEventListener('play', () => { this.paused = false; this._emit(); });
      this.el.addEventListener('pause', () => { this.paused = true; this._emit(); });
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  applyEQ(eq) {
    if (!this.ctx) return;
    this.preamp.gain.value = eq.preamp || 1;
    EQ_BANDS.forEach((_, i) => { this.eqNodes[i].gain.value = eq.bands[i] || 0; });
  }

  applyVolume() {
    const v = this.volume;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    this.el.volume = 1;
  }

  _emit() { this.onState && this.onState(); }

  currentTime() {
    return this.mode === 'file' ? this.el.currentTime : this._pos;
  }

  // ---------- procedural tracks ----------
  async load(song) {
    this.ensure();
    if (this.mode === 'file') { this.el.pause(); }
    await this._stop();
    this.mode = 'proc';
    this.song = song;
    this.duration = song.duration;
    this._pos = 0;
    this.paused = false;
    this._startLoop();
    this._emit();
  }

  async loadFile(blob, duration) {
    return this.loadURL(URL.createObjectURL(blob), duration, true);
  }

  async loadURL(url, duration, ownsUrl = false) {
    this.ensure();
    await this._stop();
    if (this._fileUrl) URL.revokeObjectURL(this._fileUrl);
    this._fileUrl = ownsUrl ? url : null;
    this.mode = 'file';
    this.el.src = url;
    this.duration = duration || 0;
    this._connectFile();
    await this.el.play();
    this.paused = false;
    this._emit();
  }

  _connectFile() {
    if (!this._fileSrc || this._fileSrc.mediaElement !== this.el) {
      try { if (this._fileSrc) this._fileSrc.disconnect(); } catch { }
      this._fileSrc = this.ctx.createMediaElementSource(this.el);
      this._fileSrc.connect(this.preamp);
    }
  }

  _startLoop() {
    let last = performance.now();
    const loop = () => {
      if (this.mode !== 'proc' || this.paused) return;
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      this._pos += dt;
      if (this._pos >= this.duration) { this._pos = this.duration; this.paused = true; this._stopLoopFn && this._stopLoopFn(); this._emit(); this.onEnded && this.onEnded(); return; }
      this.onTick && this.onTick();
      this._raf = requestAnimationFrame(loop);
    };
    this._stopLoopFn = () => { cancelAnimationFrame(this._raf); this._stopLoopFn = null; };
    this._raf = requestAnimationFrame(loop);
  }

  scheduleSong(song, startPos = 0) {
    const ctx = this.ctx;
    const chords = CHORDS[song.genre] || CHORDS.Chill;
    const bpm = 76 + (song.plays % 40);
    const beat = 60 / bpm;
    const rootHz = 220;
    const t0 = ctx.currentTime + 0.05;
    const nodes = [];
    const total = song.duration - startPos;
    const barLen = beat * 4;
    const nBars = Math.ceil(total / barLen);

    const master = ctx.createGain(); master.gain.value = 0.9; master.connect(this.preamp);
    nodes.push(master);

    for (let b = 0; b < nBars; b++) {
      const tb = t0 + b * barLen - startPos;
      if (tb > t0 + total + 0.2) break;
      const [deg, mod] = chords[b % chords.length];
      const root = rootHz * Math.pow(2, NOTE[deg] ? (NOTE[deg] - 261.63) / 261.63 * 12 / 12 * (0) : 0, 0);
      const base = semi(rootHz * Math.pow(2, (NOTE[deg] / NOTE.C - 1) * 12 / 12), 0);
      const chordRoot = 261.63 * Math.pow(2, (NOTE[deg] - 261.63) / 261.63 * 12 / 12);
      const rHz = NOTE.C * Math.pow(chordRoot / NOTE.C, 0) * (chordRoot / 261.63);
      const freq = rHz;
      const intervals = SCALE[mod];
      // chord pad
      [0, 2, 4].forEach((iv, k) => {
        const o = this._osc(master, freq * Math.pow(2, intervals[iv] / 12), tb, barLen * 0.96, 0.045, 'triangle', 0.6);
        nodes.push(o);
      });
      // bass
      nodes.push(this._osc(master, freq / 2, tb, beat * 0.9, 0.14, 'sine', 0.3));
      nodes.push(this._osc(master, freq / 2, tb + beat * 2, beat * 0.9, 0.14, 'sine', 0.3));
      // arp melody
      for (let s = 0; s < 8; s++) {
        if ((b + s) % 3 === 2) continue;
        const iv = intervals[(b * 3 + s * 2) % intervals.length];
        nodes.push(this._osc(master, freq * Math.pow(2, iv / 12) * 2, tb + s * beat / 2, beat * 0.42, 0.05, 'sine', 0.25));
      }
      // hat pulse
      for (let s = 0; s < 4; s++) {
        nodes.push(this._noise(master, tb + s * beat + beat / 2, 0.05, 0.03));
      }
    }
    return () => { nodes.forEach((n) => { try { n.stop ? n.stop() : n.disconnect(); } catch { } }); try { master.disconnect(); } catch { } };
  }

  _osc(dest, freq, t, dur, vol, type, a) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * a, t + 0.03);
    g.gain.setTargetAtTime(0, t + dur * 0.7, 0.12);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.6);
    return o;
  }

  _noise(dest, t, dur, vol) {
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = vol;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    src.connect(hp); hp.connect(g); g.connect(dest);
    src.start(t);
    return src;
  }

  async _stop() {
    if (this.stopLoop) { this.stopLoop(); this.stopLoop = null; }
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    if (this.rendering) { this.rendering.cancelled = true; this.rendering = null; }
    this._pos = this._pos || 0;
    if (this.stopLoop === null && this._stopLoopFn) { this._stopLoopFn(); this._stopLoopFn = null; }
    if (this._fade) { try { this._fade.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); } catch { } }
    const old = this._fade;
    if (old) setTimeout(() => { try { old.nodes(); } catch { } old.gain.disconnect(); }, 400);
    this._fade = null;
    this._pos = 0;
    if (this.mode === 'file') this.el.pause();
  }

  play() {
    this.ensure();
    if (this.mode === 'file') { this.el.play().catch(() => {}); }
    else if (this.paused && this.song) {
      this.paused = false;
      if (this._pos >= this.duration) this._pos = 0;
      this._beginProc(this.song, this._pos);
      this._startLoop();
    }
    this._emit();
  }

  pause() {
    if (this.mode === 'file') this.el.pause();
    else {
      this.paused = true;
      this._stopLoopFn && this._stopLoopFn(); this._stopLoopFn = null;
      if (this._fade) { try { this._fade.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); } catch { } }
      const f = this._fade; this._fade = null;
      if (f) setTimeout(() => { try { f.nodes(); } catch { } try { f.gain.disconnect(); } catch { } }, 300);
    }
    this._emit();
  }

  seek(t) {
    if (this.mode === 'file') { this.el.currentTime = t; return; }
    this._pos = Math.max(0, Math.min(t, this.duration));
    if (!this.paused && this.song) { this._beginProc(this.song, this._pos); }
    this._emit();
  }

  _beginProc(song, pos) {
    if (this._fade) { const f = this._fade; this._fade = null; try { f.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); } catch { } setTimeout(() => { try { f.nodes(); } catch { } try { f.gain.disconnect(); } catch { } }, 250); }
    const ctx = this.ctx;
    const gain = ctx.createGain(); gain.gain.value = 0;
    gain.connect(this.preamp);
    const stop = this.scheduleSong(song, pos);
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.08);
    this._fade = { gain, nodes: stop };
    this.stopLoop = () => { try { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); } catch { } setTimeout(() => { try { stop(); } catch { } try { gain.disconnect(); } catch { } }, 250); };
  }

  setSpeed(x) { this.el.playbackRate = x; }

  async getFreqData() {
    if (!this.analyser) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }
}

export const engine = new Engine();
