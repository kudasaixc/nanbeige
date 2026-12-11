// Nanbeige! start-gate canvas FX + Web Audio launch synthesizer: xc softworks (kudasaixc)
// Self-contained (zero external assets, CSP-safe) and choreographed to blend seamlessly into osu!lazer's IntroTriangles.

const COLORS = ['#E3C9A0', '#F5EBDD', '#c4a476', '#a38252', '#F5EBDD'];

function createReverbBuffer(ctx, duration = 1.15) {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * duration));
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.75);
      // 1-pole lowpass smooths raw noise into a warm, silky shimmer tail
      lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
      data[i] = lp * env;
    }
  }
  return buf;
}

/**
 * Plays a layered rhythm-game launch impact inside the user's click/key gesture:
 * tactile osu! crystal snap -> warm sub drop -> open 5th/9th shimmer bloom -> airy warp sweep.
 * Decays cleanly around ~0.65-0.95 s so it crossfades harmoniously into IntroTriangles.
 */
export function playGateLaunchSound() {
  try {
    if (new URLSearchParams(location.search).has('mute')) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    const t = ctx.currentTime + 0.004;

    // Gentle mastering limiter so layered transients stay punchy and never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-10, t);
    comp.knee.setValueAtTime(14, t);
    comp.ratio.setValueAtTime(4, t);
    comp.attack.setValueAtTime(0.003, t);
    comp.release.setValueAtTime(0.16, t);
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.36, t);
    master.connect(comp);

    // Stereo shimmer reverb bus
    const reverbBus = ctx.createGain();
    reverbBus.gain.setValueAtTime(1, t);
    const conv = ctx.createConvolver();
    conv.buffer = createReverbBuffer(ctx, 1.15);
    const revLP = ctx.createBiquadFilter();
    revLP.type = 'lowpass';
    revLP.frequency.setValueAtTime(5200, t);
    const revWet = ctx.createGain();
    revWet.gain.setValueAtTime(0.34, t);
    reverbBus.connect(conv).connect(revLP).connect(revWet).connect(master);

    // ---- 1. Crisp osu! hit-circle crystal transient (instant tactile snap)
    {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2250, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.036);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.34, t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(g);
      g.connect(master);
      const send = ctx.createGain();
      send.gain.value = 0.25;
      g.connect(send).connect(reverbBus);
      osc.start(t);
      osc.stop(t + 0.09);

      // High glassy bell ping (A7)
      const hi = ctx.createOscillator();
      const hg = ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(3520, t);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.linearRampToValueAtTime(0.13, t + 0.003);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      hi.connect(hg);
      hg.connect(master);
      hg.connect(reverbBus);
      hi.start(t);
      hi.stop(t + 0.13);

      // Micro air-click tick
      const nLen = Math.max(1, Math.floor(ctx.sampleRate * 0.032));
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nLen, 2.2);
      const ns = ctx.createBufferSource();
      ns.buffer = nBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3000, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.16, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      ns.connect(hp).connect(ng).connect(master);
      ns.start(t);
    }

    // ---- 2. Cinema sub-bass impact drop (+ harmonic warmth for laptop/mobile speakers)
    {
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(134, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.28);
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.linearRampToValueAtTime(0.50, t + 0.007);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      sub.connect(sg).connect(master);
      sub.start(t);
      sub.stop(t + 0.56);

      const warm = ctx.createOscillator();
      const wl = ctx.createBiquadFilter();
      wl.type = 'lowpass';
      wl.frequency.setValueAtTime(420, t);
      const wg = ctx.createGain();
      warm.type = 'triangle';
      warm.frequency.setValueAtTime(268, t);
      warm.frequency.exponentialRampToValueAtTime(84, t + 0.22);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.15, t + 0.006);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      warm.connect(wl).connect(wg).connect(master);
      warm.start(t);
      warm.stop(t + 0.29);
    }

    // ---- 3. Luminous open-5th/9th crystal chord bloom (no 3rd, so it never clashes with any intro key)
    {
      const chordFilter = ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.Q.setValueAtTime(1.4, t);
      chordFilter.frequency.setValueAtTime(680, t);
      chordFilter.frequency.exponentialRampToValueAtTime(7200, t + 0.11);
      chordFilter.frequency.exponentialRampToValueAtTime(1500, t + 0.88);

      const chordDry = ctx.createGain();
      chordDry.gain.setValueAtTime(0.46, t);
      const chordWet = ctx.createGain();
      chordWet.gain.setValueAtTime(0.72, t);
      chordFilter.connect(chordDry).connect(master);
      chordFilter.connect(chordWet).connect(reverbBus);

      // D4, A4, E5, A5, D6, E6 — pure bright fifth/ninth shimmer, micro-arpeggiated
      const voices = [
        { f: 293.66, delay: 0.010, amp: 0.14, pan: -0.25, dur: 0.86, type: 'triangle' },
        { f: 440.00, delay: 0.018, amp: 0.16, pan:  0.22, dur: 0.88, type: 'triangle' },
        { f: 659.25, delay: 0.028, amp: 0.15, pan: -0.45, dur: 0.84, type: 'sine' },
        { f: 880.00, delay: 0.042, amp: 0.13, pan:  0.48, dur: 0.82, type: 'sine' },
        { f: 1174.66, delay: 0.056, amp: 0.10, pan: -0.60, dur: 0.78, type: 'sine' },
        { f: 1318.51, delay: 0.072, amp: 0.08, pan:  0.60, dur: 0.74, type: 'sine' },
      ];
      for (const v of voices) {
        const vt = t + v.delay;
        for (const detune of [-4.5, 4.5]) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = v.type;
          o.frequency.setValueAtTime(v.f, vt);
          o.detune.setValueAtTime(detune, vt);
          g.gain.setValueAtTime(0.0001, vt);
          g.gain.linearRampToValueAtTime(v.amp * 0.55, vt + 0.022);
          g.gain.exponentialRampToValueAtTime(0.0001, vt + v.dur);
          if (typeof ctx.createStereoPanner === 'function') {
            const pan = ctx.createStereoPanner();
            pan.pan.setValueAtTime(Math.max(-1, Math.min(1, v.pan + (detune > 0 ? 0.15 : -0.15))), vt);
            o.connect(g).connect(pan).connect(chordFilter);
          } else {
            o.connect(g).connect(chordFilter);
          }
          o.start(vt);
          o.stop(vt + v.dur + 0.04);
        }
      }
    }

    // ---- 4. Airy stereo warp sweep synced to the expanding shockwaves & light flare
    {
      const wLen = Math.max(1, Math.floor(ctx.sampleRate * 0.62));
      const wBuf = ctx.createBuffer(2, wLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = wBuf.getChannelData(ch);
        for (let i = 0; i < wLen; i++) d[i] = Math.random() * 2 - 1;
      }
      const ws = ctx.createBufferSource();
      ws.buffer = wBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.8, t);
      bp.frequency.setValueAtTime(340, t + 0.004);
      bp.frequency.exponentialRampToValueAtTime(3400, t + 0.22);
      bp.frequency.exponentialRampToValueAtTime(980, t + 0.58);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.18, t + 0.09);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
      ws.connect(bp).connect(wg);
      wg.connect(master);
      const send = ctx.createGain();
      send.gain.value = 0.3;
      wg.connect(send).connect(reverbBus);
      ws.start(t + 0.004);
    }

    // Release temporary AudioContext cleanly after reverb tail completes
    setTimeout(() => { ctx.close().catch(() => { }); }, 1850);
  } catch {
    // Audio must never block launching the game
  }
}

function drawTriangle(ctx, x, y, r, rot, fill, stroke, lw = 1.5) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function easeOutQuart(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4); }
function easeOutCubic(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3); }
function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

/**
 * Full-viewport high-DPI canvas engine for the Start Gate:
 * - Idle: floating osu!lazer triangles, cursor micro-trail, precision orbital HUD arcs, rhythmic approach circle.
 * - Launch burst: anticipation snap -> core flash + anamorphic flare + triple shockwaves + radial streaks &
 *   triangle explosion that smoothly drifts over IntroTriangles as the backdrop dissolves into pure black.
 */
export class GateFx {
  constructor(canvas, root, coreEl) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.root = root;
    this.coreEl = coreEl;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.disposed = false;
    this.mode = 'idle'; // 'idle' | 'burst' | 'hold'
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.cx = 0;
    this.cy = 0;
    this.coreR = 62;
    this.bx = 0.5;
    this.by = 0.46;

    this.ptrX = 0;
    this.ptrY = 0;
    this.spx = 0;
    this.spy = 0;
    this.hasPtr = false;
    this.hover = 0;
    this.lastTrailAt = 0;

    this.startedAt = performance.now();
    this.lastFrame = this.startedAt;
    this.burstT0 = 0;
    this.onBurstDone = null;
    this.burstCallbackFired = false;
    this.lastCycle = -1;

    this.ambient = [];
    this.ripples = [];
    this.trail = [];
    this.shards = [];
    this.streaks = [];
    this.motes = [];

    this.resize();
    this.seedAmbient();

    this.onResize = () => this.resize();
    this.onMove = (e) => {
      const r = this.root.getBoundingClientRect();
      this.ptrX = e.clientX - r.left;
      this.ptrY = e.clientY - r.top;
      if (!this.hasPtr) { this.spx = this.ptrX; this.spy = this.ptrY; this.hasPtr = true; }
      if (this.mode === 'idle' && !this.reduced) {
        const now = performance.now();
        if (now - this.lastTrailAt > 24) {
          this.lastTrailAt = now;
          this.trail.push({
            x: this.ptrX + (Math.random() - 0.5) * 6,
            y: this.ptrY + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 26,
            vy: -14 - Math.random() * 24,
            r: 2.2 + Math.random() * 3.2,
            rot: Math.random() * Math.PI * 2,
            tri: Math.random() < 0.45,
            color: Math.random() < 0.65 ? '#e3c9a0' : (Math.random() < 0.6 ? '#faf5ec' : '#c49e68'),
            t: now,
            life: 280 + Math.random() * 140,
          });
          if (this.trail.length > 28) this.trail.shift();
        }
      }
    };
    this.onLeave = () => { this.hasPtr = false; };

    addEventListener('resize', this.onResize);
    this.root.addEventListener('pointermove', this.onMove, { passive: true });
    this.root.addEventListener('pointerleave', this.onLeave, { passive: true });

    this.raf = requestAnimationFrame((now) => this.loop(now));
  }

  resize() {
    const w = this.root.clientWidth || innerWidth;
    const h = this.root.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      if (this.w > 0 && this.h > 0 && (w !== this.w || h !== this.h)) {
        const sx = w / this.w, sy = h / this.h;
        for (const list of [this.ambient, this.ripples, this.motes, this.trail]) {
          for (const p of list) { p.x *= sx; p.y *= sy; }
        }
      }
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.cv.width = Math.max(1, Math.round(w * dpr));
      this.cv.height = Math.max(1, Math.round(h * dpr));
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.syncCenter();
  }

  syncCenter() {
    if (this.mode === 'idle' && this.coreEl && this.coreEl.isConnected) {
      const rr = this.root.getBoundingClientRect();
      const cr = this.coreEl.getBoundingClientRect();
      if (cr.width > 10 && rr.width > 10) {
        this.cx = cr.left - rr.left + cr.width * 0.5;
        this.cy = cr.top - rr.top + cr.height * 0.5;
        this.coreR = cr.width * 0.5;
        this.bx = this.cx / rr.width;
        this.by = this.cy / rr.height;
        return;
      }
    }
    if (this.mode === 'idle') {
      this.cx = this.w * 0.5;
      this.cy = this.h * 0.44;
    }
  }

  seedAmbient() {
    const count = this.reduced ? 14 : 34;
    this.ambient = [];
    for (let i = 0; i < count; i++) {
      this.ambient.push(this.makeAmbientTri(Math.random()));
    }
  }

  makeAmbientTri(yFrac = 1.08) {
    const depth = 0.3 + Math.random() * 0.7;
    return {
      x: Math.random() * (this.w || 1280),
      y: yFrac * (this.h || 720),
      vx: (Math.random() - 0.5) * 8 * depth,
      vy: -(11 + Math.random() * 24) * depth,
      r: (9 + Math.random() * 26) * (0.65 + depth * 0.55),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.35,
      depth,
      wire: Math.random() < 0.56,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: (0.06 + Math.random() * 0.14) * depth,
    };
  }

  /** Fires the click/keypress explosion centered on the emblem, with optional click-point ripple. */
  trigger(clientX, clientY, onDone) {
    if (this.mode !== 'idle') return;
    this.syncCenter();
    this.mode = 'burst';
    this.burstT0 = performance.now();
    this.onBurstDone = onDone;

    if (this.reduced) {
      return;
    }

    const rr = this.root.getBoundingClientRect();
    if (clientX != null && clientY != null) {
      const px = clientX - rr.left;
      const py = clientY - rr.top;
      const d = Math.hypot(px - this.cx, py - this.cy);
      if (d > this.coreR * 0.85) {
        this.ripples.push({ x: px, y: py, r0: 6, r1: 86, t: this.burstT0, dur: 340, color: '#f2dec0', lw: 2.5 });
        for (let i = 0; i < 8; i++) {
          const ang = Math.atan2(this.cy - py, this.cx - px) + (Math.random() - 0.5) * 0.7;
          const spd = 280 + Math.random() * 340;
          this.motes.push({
            x: px, y: py,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            r: 2.2 + Math.random() * 2.4,
            color: i % 2 === 0 ? '#faf5ec' : '#e3c9a0',
            life: 240 + Math.random() * 140,
          });
        }
      }
    }

    // Blast-wave kick on existing floating triangles so the whole field responds to impact
    const diag = Math.hypot(this.w, this.h);
    for (const tri of this.ambient) {
      const dx = tri.x - this.cx;
      const dy = tri.y - this.cy;
      const dist = Math.max(40, Math.hypot(dx, dy));
      const kick = (420 + 680 * tri.depth) / Math.pow(dist / 160 + 0.65, 0.7);
      tri.vx += (dx / dist) * kick;
      tri.vy += (dy / dist) * kick;
      tri.vrot += (Math.random() - 0.5) * 4.5;
      tri.alpha = Math.min(0.62, tri.alpha * 2.4);
    }

    // 56 signature osu! triangles bursting analytically from (cx, cy) — 100% framerate- and fullscreen-resize-independent
    const nShards = 56;
    for (let i = 0; i < nShards; i++) {
      const ang = (i / nShards) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
      const fast = i < 24;
      const cPick = Math.random();
      const color = cPick < 0.36 ? '#e3c9a0' : cPick < 0.60 ? '#faf5ec' : cPick < 0.82 ? '#c49e68' : '#f2dec0';
      this.shards.push({
        ang,
        r0: this.coreR * (0.45 + Math.random() * 0.45),
        // Express travel distance as fraction of screen half-diagonal so fullscreen resize mid-burst stays seamless
        travelFrac: fast ? (0.42 + Math.random() * 0.46) : (0.28 + Math.random() * 0.42),
        swirl: (Math.random() - 0.5) * (fast ? 0.14 : 0.22),
        r: fast ? (6 + Math.random() * 14) : (9 + Math.random() * 22),
        rot0: ang + Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * (fast ? 5.2 : 2.8),
        wire: Math.random() < 0.46,
        color,
        delay: 0.036 + Math.random() * 0.034,
        life: fast ? (0.50 + Math.random() * 0.24) : (0.76 + Math.random() * 0.26),
        maxAlpha: fast ? (0.78 + Math.random() * 0.22) : (0.48 + Math.random() * 0.36),
      });
    }

    // 28 high-velocity radial light streaks
    const nStreaks = 28;
    for (let i = 0; i < nStreaks; i++) {
      const ang = (i / nStreaks) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      this.streaks.push({
        ang,
        r0: this.coreR * (0.6 + Math.random() * 0.35),
        spd: diag * (0.78 + Math.random() * 0.72),
        len: 42 + Math.random() * 115,
        lw: 1.1 + Math.random() * 2.1,
        color: i % 3 === 0 ? '#faf5ec' : i % 3 === 1 ? '#e3c9a0' : '#c49e68',
        delay: 0.035 + Math.random() * 0.03,
        life: 0.34 + Math.random() * 0.18,
      });
    }
  }

  loop(now) {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    if (!document.hidden) {
      this.resize();
      if (this.mode === 'idle') this.renderIdle(now, dt);
      else this.renderBurst(now, dt);
    }

    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  renderIdle(now, dt) {
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.clearRect(0, 0, w, h);

    // Smooth pointer interpolation & hover proximity energy
    const tx = this.hasPtr ? this.ptrX : this.cx;
    const ty = this.hasPtr ? this.ptrY : this.cy;
    const k = 1 - Math.pow(0.001, dt);
    this.spx += (tx - this.spx) * k;
    this.spy += (ty - this.spy) * k;
    const dist = this.hasPtr ? Math.hypot(this.spx - this.cx, this.spy - this.cy) : 9999;
    const targetHover = this.hasPtr ? Math.max(0, 1 - Math.max(0, dist - this.coreR * 0.7) / (this.coreR * 2.6)) : 0;
    this.hover += (targetHover - this.hover) * Math.min(1, dt * 8);

    // Subtle magnetic tilt & hover glow on the HTML emblem
    if (this.coreEl && !this.reduced) {
      const nx = Math.max(-1, Math.min(1, (this.spx - this.cx) / Math.max(160, w * 0.35)));
      const ny = Math.max(-1, Math.min(1, (this.spy - this.cy) / Math.max(160, h * 0.35)));
      this.root.style.setProperty('--gx', (nx * 10 * this.hover).toFixed(2) + 'px');
      this.root.style.setProperty('--gy', (ny * 10 * this.hover).toFixed(2) + 'px');
      this.root.classList.toggle('hot', this.hover > 0.25);
    }

    const elapsed = (now - this.startedAt) / 1000;
    const CYCLE = 1.85; // musical approach circle cycle
    const cycleIdx = Math.floor(elapsed / CYCLE);
    const phase = (elapsed % CYCLE) / CYCLE;
    const beatPulse = Math.pow(1 - phase, 4);

    if (!this.reduced && cycleIdx > this.lastCycle) {
      if (this.lastCycle >= 0) {
        this.ripples.push({
          x: this.cx, y: this.cy,
          r0: this.coreR + 1, r1: this.coreR * 2.15,
          t: now, dur: 760, color: '#f2dec0', lw: 2.2,
        });
      }
      this.lastCycle = cycleIdx;
    }

    // 1. Soft breathing radial nebula behind the emblem
    const auraR = this.coreR * (3.6 + 0.35 * beatPulse + 0.55 * this.hover);
    const aura = ctx.createRadialGradient(this.cx, this.cy, this.coreR * 0.35, this.cx, this.cy, auraR);
    aura.addColorStop(0, `rgba(227, 201, 160, ${(0.24 + 0.10 * beatPulse + 0.14 * this.hover).toFixed(3)})`);
    aura.addColorStop(0.42, `rgba(196, 158, 104, ${(0.12 + 0.06 * this.hover).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Ambient floating osu! triangles with subtle cursor parallax
    const pxOff = this.hasPtr ? ((this.spx / Math.max(1, w)) - 0.5) * -28 : 0;
    const pyOff = this.hasPtr ? ((this.spy / Math.max(1, h)) - 0.5) * -20 : 0;
    for (let i = 0; i < this.ambient.length; i++) {
      const tr = this.ambient[i];
      if (!this.reduced) {
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        tr.rot += tr.vrot * dt;
        if (tr.y < -tr.r * 2.5) this.ambient[i] = this.makeAmbientTri(1.06);
        if (tr.x < -tr.r * 2) tr.x = w + tr.r * 2;
        if (tr.x > w + tr.r * 2) tr.x = -tr.r * 2;
      }
      const edgeFade = Math.min(1, Math.min(tr.y / 90, (h - tr.y) / 90));
      const a = Math.max(0, tr.alpha * Math.max(0.15, edgeFade));
      ctx.globalAlpha = a;
      drawTriangle(
        ctx,
        tr.x + pxOff * tr.depth,
        tr.y + pyOff * tr.depth,
        tr.r,
        tr.rot,
        tr.wire ? null : tr.color,
        tr.wire ? tr.color : null,
        1.25
      );
    }
    ctx.globalAlpha = 1;

    // 3. Precision counter-rotating lazer HUD orbital arcs around emblem
    const orbitSpeed = 1 + this.hover * 1.4;
    const a1 = this.reduced ? 0.4 : elapsed * 0.42 * orbitSpeed;
    const a2 = this.reduced ? -0.6 : -elapsed * 0.28 * orbitSpeed;

    ctx.save();
    ctx.translate(this.cx, this.cy);

    // Subtle hairline guide ring
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.07 + 0.05 * this.hover).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, this.coreR + 24, 0, Math.PI * 2);
    ctx.stroke();

    // Inner pink/white broken arcs
    ctx.save();
    ctx.rotate(a1);
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = `rgba(227, 201, 160, ${(0.48 + 0.34 * this.hover).toFixed(3)})`;
    for (let s = 0; s < 3; s++) {
      const start = s * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.arc(0, 0, this.coreR + 15, start, start + 0.72);
      ctx.stroke();
    }
    ctx.restore();

    // Outer violet/white delicate arcs
    ctx.save();
    ctx.rotate(a2);
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = `rgba(242, 222, 192, ${(0.34 + 0.28 * this.hover).toFixed(3)})`;
    for (let s = 0; s < 2; s++) {
      const start = s * Math.PI + 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, this.coreR + 32, start, start + 1.05);
      ctx.stroke();
    }
    ctx.restore();

    // 4 directional micro-triangle pips (N/E/S/W) breathing with approach beat
    const pipR = this.coreR + 36 + beatPulse * 4 + this.hover * 3;
    ctx.globalAlpha = 0.34 + 0.30 * beatPulse + 0.25 * this.hover;
    for (let i = 0; i < 4; i++) {
      const pa = i * Math.PI / 2;
      drawTriangle(ctx, Math.cos(pa) * pipR, Math.sin(pa) * pipR, 3.4, pa - Math.PI / 2, '#ffffff', null);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 4. Signature osu! Approach Circle closing rhythmically onto the emblem rim
    if (!this.reduced) {
      const ap = easeInOutQuad(phase);
      const apR = this.coreR * (2.55 - 1.53 * ap);
      const apAlpha = Math.sin(Math.min(1, phase * 1.15) * Math.PI * 0.5) * (phase > 0.94 ? (1 - phase) / 0.06 : 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = phase > 0.82 ? '#faf5ec' : '#e3c9a0';
      ctx.globalAlpha = Math.max(0, Math.min(1, apAlpha * (0.58 + 0.28 * this.hover)));
      ctx.lineWidth = 2.6 - 0.8 * ap;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, apR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Resonance ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      const p = (now - rp.t) / rp.dur;
      if (p >= 1) { this.ripples.splice(i, 1); continue; }
      const e = easeOutCubic(p);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - p) * (1 - p) * 0.45;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.lw * (1 - 0.7 * e);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r0 + (rp.r1 - rp.r0) * e, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Subtle osu! cursor trail sparks
    if (this.trail.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.trail.length - 1; i >= 0; i--) {
        const pt = this.trail[i];
        const p = (now - pt.t) / pt.life;
        if (p >= 1) { this.trail.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += 2.2 * dt;
        const a = (1 - p) * (1 - p) * 0.65;
        ctx.globalAlpha = a;
        if (pt.tri) {
          drawTriangle(ctx, pt.x, pt.y, pt.r * (1 - 0.4 * p), pt.rot, pt.color, null);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * (1 - 0.5 * p), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  renderBurst(now, dt) {
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.clearRect(0, 0, w, h);

    const el = (now - this.burstT0) / 1000;
    const totalDur = this.reduced ? 0.34 : 1.06;

    // Smoothly pull focal center from emblem position to dead screen center (where IntroTriangles prints "welcome to Nanbeige!")
    const pull = easeOutCubic(Math.min(1, el / 0.32));
    const cx = w * (this.bx + (0.5 - this.bx) * pull);
    const cy = h * (this.by + (0.5 - this.by) * pull);
    const maxR = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));

    if (this.reduced) {
      const a = Math.max(0, 1 - el / totalDur) * 0.25;
      if (a > 0.002) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, this.coreR * 3);
        g.addColorStop(0, `rgba(227, 201, 160, ${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      if (el >= totalDur && !this.burstCallbackFired) {
        this.burstCallbackFired = true;
        this.onBurstDone?.();
      }
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Pre-impact anticipation ring compression (0.00 -> 0.055 s)
    if (el < 0.065) {
      const p = Math.min(1, el / 0.055);
      const r = this.coreR * (1.12 - 0.32 * p);
      ctx.globalAlpha = 0.85 * (1 - p * 0.25);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5 + 3.5 * p;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Center radiant flash + soft lingering stardust halo (clears center cleanly by 0.62 s for "wel... welcome...")
    if (el >= 0.032 && el < 0.68) {
      const ft = (el - 0.032) / 0.648;
      const peak = ft < 0.07 ? ft / 0.07 : Math.pow(1 - (ft - 0.07) / 0.93, 2.5);
      const rad = this.coreR * (1.6 + 8.5 * easeOutCubic(ft));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(250, 245, 236, ${(0.62 * peak).toFixed(3)})`);
      g.addColorStop(0.22, `rgba(227, 201, 160, ${(0.42 * peak).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(196, 158, 104, ${(0.18 * peak).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Anamorphic horizontal cinema light flare (0.038 -> 0.44 s)
    if (el >= 0.038 && el < 0.45) {
      const p = (el - 0.038) / 0.412;
      const spread = easeOutQuart(Math.min(1, p * 1.45));
      const fade = p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 2.1);
      const halfW = w * (0.14 + 0.62 * spread);
      const beamH = (18 * (1 - 0.88 * easeOutCubic(p))) + 1;

      const lg = ctx.createLinearGradient(cx - halfW, cy, cx + halfW, cy);
      lg.addColorStop(0, 'rgba(196, 158, 104, 0)');
      lg.addColorStop(0.22, `rgba(227, 201, 160, ${(0.48 * fade).toFixed(3)})`);
      lg.addColorStop(0.5, `rgba(250, 245, 236, ${(0.95 * fade).toFixed(3)})`);
      lg.addColorStop(0.78, `rgba(242, 222, 192, ${(0.42 * fade).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(196, 158, 104, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = lg;
      ctx.fillRect(cx - halfW, cy - beamH * 0.5, halfW * 2, beamH);

      // Crisp inner white razor core
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.75 * fade).toFixed(3)})`;
      ctx.fillRect(cx - halfW * 0.72, cy - 0.8, halfW * 1.44, 1.6);
    }

    // 4. Triple chromatic shockwaves
    const rings = [
      { delay: 0.040, dur: 0.50, lw0: 6.0, lw1: 0.5, color: '#faf5ec', alpha: 0.92, scale: 1.12 },
      { delay: 0.065, dur: 0.62, lw0: 14.0, lw1: 0.8, color: '#e3c9a0', alpha: 0.78, scale: 1.15 },
      { delay: 0.105, dur: 0.76, lw0: 4.5, lw1: 0.4, color: '#c49e68', alpha: 0.52, scale: 1.08 },
    ];
    for (const rg of rings) {
      if (el < rg.delay) continue;
      const p = (el - rg.delay) / rg.dur;
      if (p >= 1) continue;
      const e = easeOutQuart(p);
      const r = this.coreR * 0.85 + (maxR * rg.scale - this.coreR * 0.85) * e;
      ctx.globalAlpha = rg.alpha * Math.pow(1 - p, 1.75);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = rg.lw0 + (rg.lw1 - rg.lw0) * e;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Click-point ripple & energizing motes (when user clicked away from center)
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      const p = (now - rp.t) / rp.dur;
      if (p >= 1) { this.ripples.splice(i, 1); continue; }
      const e = easeOutCubic(p);
      ctx.globalAlpha = (1 - p) * (1 - p) * 0.65;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.lw * (1 - 0.7 * e);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r0 + (rp.r1 - rp.r0) * e, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      const p = (now - this.burstT0) / m.life;
      if (p >= 1) { this.motes.splice(i, 1); continue; }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * (1 - 0.5 * p), 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. High-speed radial light streaks
    for (const st of this.streaks) {
      if (el < st.delay) continue;
      const p = (el - st.delay) / st.life;
      if (p >= 1) continue;
      const e = easeOutCubic(p);
      const dist = st.r0 + st.spd * e * st.life;
      const tail = Math.max(4, st.len * (1 - p * 0.75));
      const x1 = cx + Math.cos(st.ang) * dist;
      const y1 = cy + Math.sin(st.ang) * dist;
      const x0 = cx + Math.cos(st.ang) * Math.max(st.r0 * 0.5, dist - tail);
      const y0 = cy + Math.sin(st.ang) * Math.max(st.r0 * 0.5, dist - tail);
      ctx.globalAlpha = Math.pow(1 - p, 1.5) * 0.85;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.lw * (1 - 0.5 * p);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // 7. Blast-kicked ambient triangles fading out cleanly
    const ambFade = Math.max(0, 1 - el / 0.85);
    if (ambFade > 0.005) {
      const drag = Math.pow(0.14, dt);
      for (const tr of this.ambient) {
        tr.vx *= drag;
        tr.vy *= drag;
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        tr.rot += tr.vrot * dt;
        ctx.globalAlpha = tr.alpha * ambFade * ambFade;
        drawTriangle(ctx, tr.x, tr.y, tr.r, tr.rot, tr.wire ? null : tr.color, tr.wire ? tr.color : null, 1.4);
      }
    }

    // 8. 56 signature osu! explosion triangles (analytical easing: 100% concentric & smooth even across fullscreen toggle)
    for (const sh of this.shards) {
      if (el < sh.delay) continue;
      const p = (el - sh.delay) / sh.life;
      if (p >= 1) continue;
      const e = easeOutQuart(p);
      const dist = sh.r0 + maxR * sh.travelFrac * e;
      const ang = sh.ang + sh.swirl * e;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist;
      const rot = sh.rot0 + sh.spin * easeOutCubic(p);

      const fadeIn = Math.min(1, p * 14);
      const fadeOut = Math.pow(1 - p, 1.75);
      const r = sh.r * (0.65 + 0.45 * easeOutCubic(Math.min(1, p * 2.5))) * (1 - 0.22 * p);
      ctx.globalAlpha = sh.maxAlpha * fadeIn * fadeOut;
      drawTriangle(
        ctx, sx, sy, r, rot,
        sh.wire ? null : sh.color,
        sh.wire ? sh.color : null,
        1.7
      );
    }

    ctx.restore();

    if (el >= totalDur && !this.burstCallbackFired) {
      this.burstCallbackFired = true;
      this.onBurstDone?.();
    }
    // If the engine takes >1.1s on a very slow device before entering Intro, keep a gentle pinpoint pulse on black
    if (el > totalDur && !this.disposed && !this.root.classList.contains('revealing')) {
      const wait = el - totalDur;
      const pulse = 0.5 + 0.5 * Math.sin(wait * 4.5);
      const a = Math.min(1, wait * 2) * (0.14 + 0.12 * pulse);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26 + 10 * pulse);
      g.addColorStop(0, `rgba(227, 201, 160, ${a.toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.onResize);
    this.root.removeEventListener('pointermove', this.onMove);
    this.root.removeEventListener('pointerleave', this.onLeave);
    this.root.classList.remove('hot');
    this.root.style.removeProperty('--gx');
    this.root.style.removeProperty('--gy');
  }
}
