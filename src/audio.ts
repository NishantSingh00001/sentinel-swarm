import * as THREE from 'three';
/** Spatial audio with WebAudio only (no asset files): a low synth hum per door, panned in 3D, plus UI cues. Starts on first input. */
export class Sound {
  ctx: AudioContext | null = null; master: GainNode | null = null; muted = false;
  start(sources: { pos: THREE.Vector3; freq: number }[]) {
    if (this.ctx) return; const Ctx = window.AudioContext || (window as any).webkitAudioContext; if (!Ctx) return;
    this.ctx = new Ctx(); this.master = this.ctx.createGain(); this.master.gain.value = 0.35; this.master.connect(this.ctx.destination);
    for (const s of sources) {
      const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = 1.4; p.positionX.value = s.pos.x; p.positionY.value = 2; p.positionZ.value = s.pos.z;
      const g = this.ctx.createGain(); g.gain.value = 0.18; const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = s.freq;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; o.connect(f).connect(g).connect(p).connect(this.master); o.start();
      const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = 0.25 + Math.random() * 0.3; lg.gain.value = 0.06; lfo.connect(lg).connect(g.gain); lfo.start();
    }
  }
  listen(pos: THREE.Vector3, yaw: number) {
    const l = this.ctx?.listener; if (!l) return; const t = this.ctx!.currentTime;
    l.positionX.setValueAtTime(pos.x, t); l.positionY.setValueAtTime(pos.y, t); l.positionZ.setValueAtTime(pos.z, t);
    l.forwardX.setValueAtTime(-Math.sin(yaw), t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(-Math.cos(yaw), t); l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
  }
  blip(ok: boolean) {
    if (!this.ctx || !this.master || this.muted) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(); const t = this.ctx.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(ok ? 520 : 180, t); if (ok) o.frequency.exponentialRampToValueAtTime(900, t + 0.18);
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.32);
  }
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.35; return this.muted; }
}
