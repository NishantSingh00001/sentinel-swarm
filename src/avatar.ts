import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/** Clip metadata written by tools/blender/retarget.py (speeds are the metres/second the captured clip really travels). */
export interface ClipMeta { Walk: { speed: number }; Run: { speed: number }; Jump: { duration: number; takeoff: number; land: number } }
let template: THREE.Group | null = null, clips: THREE.AnimationClip[] = [], meta: ClipMeta;
export async function loadOperator(url = '/models/jason.glb') {
  const [g, m] = await Promise.all([new GLTFLoader().loadAsync(url), fetch('/models/jason_clips.json').then((r) => r.json())]);
  template = g.scene; clips = g.animations; meta = m; return template;
}

/** One animated character: CMU mocap clips (Idle, Walk, Run, Jump) blended by speed, with the playback rate matched to the
 *  ground speed so feet do not slide. Above the run clip's own speed the cadence is scaled up, which is the one compromise. */
export class Operator {
  root = new THREE.Group(); private mixer: THREE.AnimationMixer; private a: Record<string, THREE.AnimationAction> = {};
  private speed = 0; private airborne = false;
  constructor(tint = 0xffffff) {
    if (!template) throw new Error('loadOperator first');
    const m = SkeletonUtils.clone(template); this.root.add(m);
    m.traverse((o) => { const me = o as THREE.SkinnedMesh; if (me.isMesh) { me.castShadow = true; me.frustumCulled = false; if (me.name === 'cap' && tint !== 0xffffff) { const mt = (me.material as THREE.MeshStandardMaterial).clone(); mt.color.setHex(tint); me.material = mt; } } });
    this.mixer = new THREE.AnimationMixer(m);
    for (const c of clips) { const n = c.name.replace(/\.\d+$/, ''); const act = this.mixer.clipAction(c); act.setEffectiveWeight(n === 'Idle' ? 1 : 0); act.play(); this.a[n] = act; }
    this.a.Jump.stop(); this.a.Jump.setLoop(THREE.LoopOnce, 1); this.a.Jump.clampWhenFinished = true;
  }
  jump() { const j = this.a.Jump; j.reset(); j.time = Math.max(0, meta.Jump.takeoff - 0.12); j.timeScale = 0.85; j.setEffectiveWeight(1); j.fadeIn(0.06).play(); this.airborne = true; }
  update(dt: number, speed: number, _running: boolean, grounded = true) {
    this.speed += (speed - this.speed) * Math.min(1, 12 * dt);
    const s = this.speed, w = Math.min(1, s / 0.6);                       // idle to moving
    const r = Math.min(1, Math.max(0, (s - 1.6) / 1.6));                  // walk to run blend between 1.6 and 3.2 m/s
    if (this.airborne && grounded && this.a.Jump.time > meta.Jump.land - 0.15) { this.airborne = false; this.a.Jump.fadeOut(0.15); }
    else if (this.airborne && !this.a.Jump.isRunning()) { this.airborne = false; this.a.Jump.fadeOut(0.1); }
    const k = this.airborne ? 0.15 : 1;
    this.a.Idle.setEffectiveWeight((1 - w) * k);
    this.a.Walk.setEffectiveWeight(w * (1 - r) * k); this.a.Run.setEffectiveWeight(w * r * k);
    this.a.Walk.timeScale = Math.min(1.5, Math.max(0.3, s / meta.Walk.speed)); this.a.Run.timeScale = Math.min(1.7, Math.max(0.6, s / meta.Run.speed));
    this.mixer.update(dt);
  }
}
