// Every sound is synthesised with WebAudio — no audio files, no network.
// Granite clacks, brush swishes, the low rumble of a stone on pebbled ice,
// and a small northern-lights chime when an end is scored.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideNodes = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, type = 'sine', gain = 0.18, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  noise(seconds, filterFreq, gain = 0.2, when = 0, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.9;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(t);
  }

  release() {
    this.noise(0.35, 900, 0.1, 0, 'lowpass');
    this.tone(180, 0.25, 'triangle', 0.05, 0, 120);
  }

  clack(strength = 0.5) {
    const s = Math.min(1, strength);
    this.noise(0.07, 2600, 0.12 + s * 0.3);
    this.tone(1180 + s * 500, 0.09, 'sine', 0.05 + s * 0.12);
    this.tone(640, 0.12, 'triangle', 0.04 + s * 0.08);
  }

  sweep() {
    this.noise(0.16, 1500 + Math.random() * 700, 0.07);
  }

  chargeTick(power) {
    this.tone(320 + power * 520, 0.05, 'square', 0.025);
  }

  score(points) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < Math.min(notes.length, 1 + points); i++) {
      this.tone(notes[i], 0.5, 'sine', 0.14, i * 0.13);
      this.tone(notes[i] * 2, 0.3, 'sine', 0.04, i * 0.13);
    }
  }

  blank() {
    this.tone(392, 0.4, 'sine', 0.1);
    this.tone(329.63, 0.55, 'sine', 0.1, 0.16);
  }

  fanfare() {
    [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      this.tone(freq, 0.7, 'triangle', 0.15, i * 0.14);
    });
    this.noise(0.8, 5000, 0.05, 0.2, 'highpass');
  }

  click() {
    this.tone(740, 0.06, 'triangle', 0.08);
  }

  // The travelling rumble: filtered noise whose pitch follows stone speed.
  setSlide(speed) {
    if (!this.ctx) return;
    if (speed < 12) {
      if (this.slideNodes) {
        this.slideNodes.amp.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.15);
        const nodes = this.slideNodes;
        setTimeout(() => nodes.source.stop(), 220);
        this.slideNodes = null;
      }
      return;
    }
    if (this.muted) return;
    if (!this.slideNodes) {
      const length = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i++) {
        last = last * 0.82 + (Math.random() * 2 - 1) * 0.18;
        data[i] = last;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const amp = this.ctx.createGain();
      amp.gain.value = 0;
      source.connect(filter).connect(amp).connect(this.master);
      source.start();
      this.slideNodes = { source, filter, amp };
    }
    this.slideNodes.filter.frequency.value = 240 + speed * 1.5;
    this.slideNodes.amp.gain.linearRampToValueAtTime(
      Math.min(0.16, speed / 2600),
      this.ctx.currentTime + 0.08,
    );
  }
}
