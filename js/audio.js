// audio.js — синтез звуков через WebAudio API без файлов, разблокировка по первому тапу
(function () {
  'use strict';
  const R = window.Richi = window.Richi || {};

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.unlocked = false;
      this.noiseBuffer = null;
      this.ambient = { nightGain: null, rainGain: null, nightSrc: null, rainSrc: null };
      this.lastPlay = {};
      this.heartbeat = 0;
    }

    init() {
      // Контекст создаётся лениво при первом жесте
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        try { this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03); } catch (e) { /* ignore */ }
      }
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === 'suspended') {
          try { this.ctx.resume(); } catch (e) { /* ignore */ }
        }
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.noiseBuffer = this.makeNoiseBuffer(2.0);
        this.setupAmbient();
        this.unlocked = true;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.onVisibility();
      } catch (e) {
        this.unlocked = false;
      }
    }

    onVisibility() {
      if (!this.ctx) return;
      try {
        if (document.hidden) this.ctx.suspend();
        else if (this.unlocked) this.ctx.resume();
      } catch (e) { /* ignore */ }
    }

    makeNoiseBuffer(seconds) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * seconds), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    setupAmbient() {
      // Ночной низкочастотный гул
      const nightGain = this.ctx.createGain();
      nightGain.gain.value = 0;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 160;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = 58;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine'; osc2.frequency.value = 87;
      const g2 = this.ctx.createGain(); g2.gain.value = 0.35;
      osc.connect(lp); osc2.connect(g2); g2.connect(lp);
      lp.connect(nightGain); nightGain.connect(this.master);
      osc.start(); osc2.start();
      this.ambient.nightGain = nightGain;

      // Дождь: зацикленный фильтрованный шум
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 0.5;
      const rainGain = this.ctx.createGain();
      rainGain.gain.value = 0;
      src.connect(bp); bp.connect(rainGain); rainGain.connect(this.master);
      src.start();
      this.ambient.rainGain = rainGain;
      this.ambient.rainSrc = src;
    }

    updateAmbient(dt, env) {
      if (!this.unlocked || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const nightTarget = (env && env.isNight) ? 0.10 : 0.0;
        const rainTarget = (env && env.rain) ? 0.16 : 0.0;
        if (this.ambient.nightGain) this.ambient.nightGain.gain.setTargetAtTime(nightTarget, now, 0.6);
        if (this.ambient.rainGain) this.ambient.rainGain.gain.setTargetAtTime(rainTarget, now, 0.5);
      } catch (e) { /* ignore */ }
    }

    // Короткий тон с огибающей
    tone(freq, dur, type, gainVal, slideTo, delay) {
      if (!this.unlocked || !this.ctx) return;
      const now = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainVal || 0.1), now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(now); osc.stop(now + dur + 0.03);
    }

    // Шумовой всплеск через фильтр
    noise(dur, filterType, freq, gainVal, delay, q) {
      if (!this.unlocked || !this.ctx) return;
      const now = this.ctx.currentTime + (delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = filterType || 'lowpass';
      f.frequency.setValueAtTime(freq || 800, now);
      if (q) f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainVal || 0.1), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(now); src.stop(now + dur + 0.03);
    }

    play(name) {
      if (!this.unlocked || !this.ctx) return;
      // защита от спама одинаковыми звуками
      const now = performance.now();
      if (this.lastPlay[name] && now - this.lastPlay[name] < 35) return;
      this.lastPlay[name] = now;
      try {
        switch (name) {
          case 'pickup': this.tone(620, 0.08, 'square', 0.06, 880); break;
          case 'crunch': this.noise(0.08, 'highpass', 1400, 0.09); this.tone(220, 0.06, 'square', 0.035, 140); break;
          case 'call': this.tone(880, 0.28, 'sawtooth', 0.05, 520); this.tone(1320, 0.22, 'sine', 0.04, 990, 0.04); break;
          case 'echo': this.tone(760, 0.55, 'sine', 0.09, 300); this.tone(1140, 0.5, 'triangle', 0.05, 480, 0.03); this.noise(0.4, 'bandpass', 900, 0.04, 0, 2); break;
          case 'splash': this.noise(0.28, 'bandpass', 700, 0.12, 0, 1.2); this.tone(180, 0.16, 'sine', 0.04, 90); break;
          case 'moss': this.noise(0.12, 'lowpass', 500, 0.05); break;
          case 'hit': this.tone(110, 0.26, 'sine', 0.22, 55); this.noise(0.12, 'lowpass', 300, 0.12); break;
          case 'dash': this.noise(0.2, 'highpass', 600, 0.08); this.tone(420, 0.18, 'sawtooth', 0.04, 900); break;
          case 'deposit': this.tone(520, 0.09, 'triangle', 0.07, 700); this.tone(700, 0.11, 'triangle', 0.06, 900, 0.08); break;
          case 'craft': this.tone(440, 0.09, 'square', 0.06, 520); this.tone(660, 0.12, 'square', 0.05, 780, 0.09); break;
          case 'ui': this.tone(540, 0.05, 'square', 0.04, 620); break;
          case 'alert': this.tone(1200, 0.18, 'sawtooth', 0.07, 1500); this.tone(1500, 0.2, 'sawtooth', 0.05, 1100, 0.16); break;
          case 'trap': this.noise(0.08, 'highpass', 1800, 0.12); this.tone(160, 0.14, 'square', 0.08, 90); break;
          case 'gnaw': this.noise(0.22, 'bandpass', 420, 0.07, 0, 2); this.noise(0.16, 'bandpass', 520, 0.05, 0.24, 2); break;
          case 'thunder': this.noise(1.1, 'lowpass', 180, 0.3); this.tone(48, 0.8, 'sine', 0.16, 30); this.noise(0.5, 'bandpass', 500, 0.12, 0.08); break;
          case 'chime': this.tone(880, 0.35, 'sine', 0.07, 880); this.tone(1320, 0.45, 'sine', 0.05, 1320, 0.05); break;
          case 'achievement': this.tone(660, 0.14, 'triangle', 0.08, 660); this.tone(880, 0.14, 'triangle', 0.08, 880, 0.13); this.tone(1100, 0.3, 'triangle', 0.08, 1100, 0.26); break;
          case 'event': this.tone(330, 0.2, 'triangle', 0.07, 440); this.tone(440, 0.3, 'triangle', 0.06, 550, 0.18); break;
          case 'sleep': this.tone(330, 0.5, 'sine', 0.06, 180); this.tone(220, 0.7, 'sine', 0.05, 120, 0.25); break;
          case 'death': this.tone(240, 0.5, 'sine', 0.1, 80); break;
          default: this.tone(500, 0.06, 'square', 0.04, 500); break;
        }
      } catch (e) { /* ignore */ }
    }
  }

  R.AudioEngine = AudioEngine;
})();
