import { engine, EQ_BANDS, EQ_PRESETS } from './audio-engine.js';

const styles = {
  bars: { label: 'Frequency Bars' },
  circular: { label: 'Circular Waveform' },
  waves: { label: 'Sound Waves' },
  spectrum: { label: 'Spectrum Analyzer' },
  equalizer: { label: 'Equalizer Bars' },
  particles: { label: 'Dynamic Particles' },
  rings: { label: 'Neon Audio Rings' },
};

export function initVisualizer(canvas, getColor) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, raf = null, running = false, style = 'bars', particles = [];
  let data = new Uint8Array(128);
  let smooth = new Array(64).fill(0);

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const raw = engine.getFreqData ? engine.analyser : null;
    if (raw) raw.getByteFrequencyData(data);
    else data.fill(0);
    ctx.clearRect(0, 0, w, h);
    const c1 = getColor();
    for (let i = 0; i < 64; i++) smooth[i] += ((data[i] || 0) - smooth[i]) * 0.35;

    if (style === 'bars' || style === 'spectrum') {
      const n = style === 'spectrum' ? 32 : 48;
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = smooth[Math.floor(i * 64 / n)] / 255;
        const bh = Math.max(2, v * h * 0.85);
        const grad = ctx.createLinearGradient(0, h - bh, 0, h);
        grad.addColorStop(0, c1);
        grad.addColorStop(1, c1 + '22');
        ctx.fillStyle = grad;
        const x = i * bw + bw * 0.15;
        ctx.beginPath();
        ctx.roundRect(x, h - bh, bw * 0.7, bh, 3);
        ctx.fill();
        if (style === 'spectrum') {
          ctx.fillStyle = c1;
          ctx.beginPath(); ctx.arc(x + bw * 0.35, h - bh - 3, 2, 0, 7); ctx.fill();
        }
      }
    } else if (style === 'circular') {
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.28;
      const n = 72;
      ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const v = smooth[i % 64] / 255;
        const r1 = R, r2 = R + 8 + v * Math.min(w, h) * 0.22;
        ctx.strokeStyle = i % 8 === 0 ? c1 : c1 + '99';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.strokeStyle = c1 + '55';
      ctx.beginPath(); ctx.arc(cx, cy, R - 6, 0, 7); ctx.stroke();
    } else if (style === 'waves') {
      const n = 3;
      for (let k = 0; k < n; k++) {
        ctx.beginPath();
        const amp = h * (0.08 + k * 0.05);
        for (let x = 0; x <= w; x += 6) {
          const i = Math.floor(x / w * 60);
          const v = smooth[i] / 255;
          const y = h / 2 + Math.sin(x * 0.02 + performance.now() * 0.002 + k * 2) * amp * (0.3 + v * 1.4);
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = c1 + (k === 0 ? 'dd' : '77');
        ctx.lineWidth = 2 - k * 0.5;
        ctx.stroke();
      }
    } else if (style === 'equalizer') {
      const n = 24;
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = smooth[i * 2] / 255;
        const bh = Math.max(4, v * h);
        const grad = ctx.createLinearGradient(0, h, 0, h - bh);
        grad.addColorStop(0, c1 + '44');
        grad.addColorStop(1, c1);
        ctx.fillStyle = grad;
        ctx.fillRect(i * bw + 2, h - bh, bw - 4, bh);
        ctx.fillRect(i * bw + 2, h - bh - 4, bw - 4, 2);
      }
    } else if (style === 'particles') {
      if (particles.length < 60 && Math.random() < 0.4) {
        particles.push({ x: Math.random() * w, y: h + 10, r: 1 + Math.random() * 3, v: 0.4 + Math.random(), o: Math.random() * 0.6 + 0.3 });
      }
      const avg = smooth.reduce((a, b) => a + b, 0) / (64 * 255);
      particles = particles.filter((p) => p.y > -12);
      for (const p of particles) {
        p.y -= p.v * (0.5 + avg * 6);
        p.x += Math.sin(p.y * 0.02) * 0.4;
        ctx.globalAlpha = p.o;
        ctx.fillStyle = c1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + avg), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (style === 'rings') {
      const cx = w / 2, cy = h / 2;
      const avg = smooth.reduce((a, b) => a + b, 0) / (64 * 255);
      for (let k = 0; k < 4; k++) {
        const i = k * 16 + 2;
        const v = smooth[i] / 255;
        const R = Math.min(w, h) * (0.12 + k * 0.1) + v * Math.min(w, h) * 0.12;
        ctx.strokeStyle = c1 + (k % 2 ? 'aa' : '66');
        ctx.lineWidth = 1.5 + v * 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, R, R * (0.6 + avg * 0.6), performance.now() * 0.0004 * (k % 2 ? 1 : -1), 0, 7);
        ctx.stroke();
      }
    }
  }

  return {
    setStyle(s) { style = s; },
    styles: Object.keys(styles),
    styleLabels: styles,
    start() {
      if (reduced) { resize(); return; }
      if (running) return;
      running = true;
      frame();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h);
    },
    destroy() { this.stop(); ro.disconnect(); },
  };
}
