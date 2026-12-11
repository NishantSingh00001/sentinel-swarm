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
  private speed = 0; private airborne = false; private bones: Record<string, THREE.Object3D> = {}; private meshes: THREE.Mesh[] = []; private act: Record<string, number> = {};
  constructor(tint = 0xffffff) {
    if (!template) throw new Error('loadOperator first');
    const m = SkeletonUtils.clone(template); this.root.add(m);
    m.traverse((o) => { const me = o as THREE.SkinnedMesh; if (me.isMesh) { me.castShadow = true; me.frustumCulled = false; if (me.name === 'cap' && tint !== 0xffffff) { const mt = (me.material as THREE.MeshStandardMaterial).clone(); mt.color.setHex(tint); me.material = mt; } } });
    m.traverse((o) => { if ((o as THREE.Bone).isBone) this.bones[o.name] = o; const me = o as THREE.Mesh; if (me.isMesh && me.morphTargetDictionary) this.meshes.push(me); });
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
    this.mixer.update(dt); this.muscles(dt, grounded);
  }
  /** Muscle activation from joint mechanics (flexion angles, load, speed) drives the muscle morph targets; smoothed like real activation. */
  private ang(n: string) { const b = this.bones[n]; return b ? 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) : 0; }
  private muscles(dt: number, grounded: boolean) {
    const v = Math.min(1, this.speed / 6.4), load = grounded ? 1 : 0.35, c = (x: number) => Math.max(0, Math.min(1, x));
    const t: Record<string, number> = { m_glute: c(0.15 + v * 0.7 + (this.airborne ? 0.4 : 0)), m_core: c(0.2 + v * 0.7), m_back: c(0.2 + v * 0.6), m_chest: 0 };
    for (const s of ['L', 'R']) {
      const elbow = c(this.ang('radius_' + s) / 2.4), knee = c(this.ang('tibia_' + s) / 1.8), ank = c(this.ang('talus_' + s) / 0.8), arm = c(this.ang('humerus_' + s) / 1.1);
      t['m_biceps_' + s] = c(elbow * 0.9 + 0.1 * v); t['m_triceps_' + s] = c((1 - elbow) * 0.3 + v * 0.4); t['m_quad_' + s] = c((0.25 + knee * 0.75) * load * (0.4 + v * 0.6));
      t['m_hamstring_' + s] = c(knee * 0.7 + v * 0.3); t['m_calf_' + s] = c(ank * 0.8 + v * 0.4 * load); t['m_deltoid_' + s] = c(arm * 0.8 + v * 0.2); t.m_chest = Math.max(t.m_chest, arm * 0.5);
    }
    const k = Math.min(1, 14 * dt);
    for (const n in t) { const a = (this.act[n] ??= 0); this.act[n] = a + (t[n] - a) * k; }
    for (const me of this.meshes) for (const n in this.act) { const i = me.morphTargetDictionary![n]; if (i !== undefined) me.morphTargetInfluences![i] = this.act[n]; }
  }
}
