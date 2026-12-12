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
    for (const c of clips) { const n = c.name.replace(/\.\d+$/, ''); if (n !== 'Idle') continue; const act = this.mixer.clipAction(c); act.play(); this.a[n] = act; }
    for (const n in this.bones) this.rest[n] = this.bones[n].quaternion.clone();
    this.gait = new Gait(m, this.bones, (this.root as THREE.Object3D));
  }
  private gait!: Gait; private prevS = 0; private landT = 9; private lastVy = 0; private wasGrounded = true;
  jump() { this.airborne = true; }
  update(dt: number, speed: number, _running: boolean, grounded = true, vy = 0) {
    dt = Math.min(dt, 0.05); this.speed += (speed - this.speed) * Math.min(1, 12 * dt);
    const acc = (speed - this.prevS) / Math.max(dt, 1e-3); this.prevS = speed;
    if (grounded && !this.wasGrounded) { this.landT = 0; this.impact = Math.max(0, -this.lastVy); }
    this.wasGrounded = grounded; this.lastVy = vy; this.landT += dt; if (grounded) this.airborne = false;
    this.mixer.update(dt);
    this.gait.pose(dt, { speed, acc, grounded, vy, landT: this.landT, landDur: 0.35, impact: this.impact });
    this.limits(); this.muscles(dt, grounded);
  }
  private impact = 0; private st = { y: 0, v: 0 }; private lastHy = 0; private rest: Record<string, THREE.Quaternion> = {};
  /** Joint limits cannot travel in glTF, so they are enforced here: a bone may not rotate further from its rest orientation than the human range of motion. */
  private static LIM: Record<string, number> = { tibia: 2.5, radius: 2.5, femur: 2.2, humerus: 3.0, talus: 0.9, clavicle: 0.6, frontal: 1.1 };
  private limits() {
    for (const n in this.bones) { const k = n.replace(/_[LR]$/, ''), lim = Operator.LIM[k]; if (lim === undefined || n === k) continue; const b = this.bones[n]; const r = (this.rest[n] ??= b.quaternion.clone());
      const rel = r.clone().invert().multiply(b.quaternion); if (rel.w < 0) { rel.x = -rel.x; rel.y = -rel.y; rel.z = -rel.z; rel.w = -rel.w; } const ang = 2 * Math.acos(Math.min(1, rel.w));
      if (ang > lim) { const id = new THREE.Quaternion(); b.quaternion.copy(r).multiply(id.slerp(rel, lim / ang)); } }
  }
  /** Soft tissue: a damped spring driven by the pelvis's vertical acceleration; chest, belly and glutes overshoot and settle like real tissue. */
  private tissue(dt: number): number {
    const hy = this.gait.hipHeight; const acc = (hy - 2 * this.lastHy + (this.lastHy2 ?? hy)) / Math.max(dt * dt, 1e-4); this.lastHy2 = this.lastHy; this.lastHy = hy;
    const s = this.st, input = Math.max(-40, Math.min(40, acc)) * 0.012; s.v += (-170 * s.y - 9 * s.v - input * 170) * dt; s.y += s.v * dt; s.y = Math.max(-0.5, Math.min(0.5, s.y)); return s.y;
  }
  private lastHy2: number | undefined;
  /** Muscle activation from joint mechanics (flexion angles, load, speed) drives the muscle morph targets; smoothed like real activation. */
  private ang(n: string) { const b = this.bones[n]; return b ? 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) : 0; }
  private muscles(dt: number, grounded: boolean) {
    const v = Math.min(1, this.speed / 8.0), load = grounded ? 1 : 0.35, c = (x: number) => Math.max(0, Math.min(1, x));
    const t: Record<string, number> = { m_glute: c(0.15 + v * 0.7 + (this.airborne ? 0.4 : 0)), m_core: c(0.2 + v * 0.7), m_back: c(0.2 + v * 0.6), m_chest: 0 };
    for (const s of ['L', 'R']) {
      const elbow = c(this.ang('radius_' + s) / 2.4), knee = c(this.ang('tibia_' + s) / 1.8), ank = c(this.ang('talus_' + s) / 0.8), arm = c(this.ang('humerus_' + s) / 1.1);
      t['m_biceps_' + s] = c(elbow * 0.9 + 0.1 * v); t['m_triceps_' + s] = c((1 - elbow) * 0.3 + v * 0.4); t['m_quad_' + s] = c((0.25 + knee * 0.75) * load * (0.4 + v * 0.6));
      t['m_hamstring_' + s] = c(knee * 0.7 + v * 0.3); t['m_calf_' + s] = c(ank * 0.8 + v * 0.4 * load); t['m_deltoid_' + s] = c(arm * 0.8 + v * 0.2); t.m_chest = Math.max(t.m_chest, arm * 0.5);
    }
    for (const s of ['L', 'R']) { t['c_elbow_' + s] = c(this.ang('radius_' + s) / 2.2); t['c_knee_' + s] = c(this.ang('tibia_' + s) / 1.8); t['c_shoulder_' + s] = c(this.ang('humerus_' + s) / 1.5); }
    const jig = this.tissue(dt); t.m_chest = c(t.m_chest + jig); t.m_core = c(t.m_core + jig * 0.8); t.m_glute = c(t.m_glute - jig * 0.9);
    const k = Math.min(1, 14 * dt);
    for (const n in t) { const a = (this.act[n] ??= 0); this.act[n] = a + (t[n] - a) * k; }
    for (const me of this.meshes) for (const n in this.act) { const i = me.morphTargetDictionary![n]; if (i !== undefined) me.morphTargetInfluences![i] = this.act[n]; }
  }
}


/** Procedural gait, ported from the Quorum break-room walker. Gait phase advances with distance travelled so the planted foot moves back at exactly
 *  body speed (no sliding); legs are two-bone IK onto the floor; the pelvis height follows from leg reach; the torso leans with acceleration and speed with hips and
 *  shoulders counter-rotating; arms swing opposite the legs. It writes world-space deltas from the rest pose onto the driver bones of the 206-bone skeleton. */
const CFG = { strideBase: 1.4, strideGain: 0.2, dutyBase: 0.64, dutyGain: 0.05, liftBase: 0.03, liftGain: 0.02, leanAccel: 0.005, leanSpeed: 0.012, leanMax: 0.28, hipsRate: 16, blendRate: 10 };
const sat = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a))), sm = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
interface GaitState { speed: number; acc: number; grounded: boolean; vy: number; landT: number; landDur: number; impact: number }
class Gait {
  private Q0: Record<string, THREE.Quaternion> = {}; private P0: Record<string, THREE.Vector3> = {}; private want: Record<string, THREE.Quaternion> = {};
  private order: string[] = []; private mq = new THREE.Quaternion(); private mInv = new THREE.Matrix4();
  private S = { ph: 0, s: 0, gw: 0, air: 0, lean: 0, hipY: 0, sway: 0, t: 0, crouch: 0 };
  get hipHeight() { return this.S.hipY; }
  private leg: { sd: string; i: number; hip: THREE.Vector3; a: number; b: number; dirT: THREE.Vector3; dirS: THREE.Vector3; ay: number; lx: number }[] = [];
  private LONG = ''; private rootPos = new THREE.Vector3(); private rootLocal = new THREE.Vector3(); private Lt = 0;
  constructor(private m: THREE.Object3D, private b: Record<string, THREE.Object3D>, _r: THREE.Object3D) {
    const ch = (arr: string[]) => arr.filter((n) => b[n]);
    this.order = ch(['sacrum', ...[5, 4, 3, 2, 1].map((i) => 'vert_L' + i), ...[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((i) => 'vert_T' + i), 'clavicle_L', 'clavicle_R',
      ...[7, 6, 5, 4, 3, 2, 1].map((i) => 'vert_C' + i), 'frontal']);
    for (const s of ['L', 'R']) this.order.push(...ch(['humerus_' + s, 'radius_' + s, 'capitate_' + s, 'femur_' + s, 'tibia_' + s, 'talus_' + s]));
    m.updateMatrixWorld(true); this.capture();
    for (const [i, sd] of ['L', 'R'].entries()) {
      const th = this.P0['femur_' + sd], sh = this.P0['tibia_' + sd], ft = this.P0['talus_' + sd];
      this.leg.push({ sd, i, hip: th.clone(), a: th.distanceTo(sh), b: sh.distanceTo(ft), dirT: sh.clone().sub(th).normalize(), dirS: ft.clone().sub(sh).normalize(), ay: ft.y, lx: ft.x });
    }
    this.Lt = this.leg[0].a + this.leg[0].b; this.S.hipY = this.P0.sacrum.y;
    this.rootLocal.copy(this.b.sacrum.position);
  }
  private capture() {
    const q = new THREE.Quaternion(), p = new THREE.Vector3(); this.m.getWorldQuaternion(this.mq); const inv = this.mq.clone().invert(); this.mInv.copy(this.m.matrixWorld).invert();
    for (const n of this.order) { const o = this.b[n]; o.getWorldQuaternion(q); this.Q0[n] = inv.clone().multiply(q); o.getWorldPosition(p); this.P0[n] = p.clone().applyMatrix4(this.mInv); }
  }
  private rot(n: string, x = 0, y = 0, z = 0) { const q = (this.want[n] ??= new THREE.Quaternion()); q.setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); return q; }
  private ik(leg: Gait['leg'][0], hip: THREE.Vector3, ank: THREE.Vector3) {
    const v1 = ank.clone().sub(hip), a = leg.a, bb = leg.b; let d = v1.length(); d = Math.min(Math.max(d, Math.abs(a - bb) + 0.02), (a + bb) * 0.999); v1.normalize();
    const x = (a * a - bb * bb + d * d) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x));
    const v2 = Z.clone().addScaledVector(v1, -Z.dot(v1)); if (v2.lengthSq() < 1e-4) v2.set(0, 0, 1); v2.normalize();
    const k = hip.clone().addScaledVector(v1, x).addScaledVector(v2, y);
    const tq = new THREE.Quaternion().setFromUnitVectors(leg.dirT, k.clone().sub(hip).normalize());
    ank.copy(hip).addScaledVector(v1, d);
    const sq = new THREE.Quaternion().setFromUnitVectors(leg.dirS, ank.clone().sub(k).normalize());
    return [tq, sq];
  }
  pose(dt: number, st: GaitState) {
    const S = this.S, sp = st.speed, k = Math.min(1, dt * CFG.blendRate), air = st.grounded ? 0 : 1;
    S.t += dt; S.s += (sp - S.s) * Math.min(1, dt * 12); S.air += (air - S.air) * Math.min(1, dt * (air ? 14 : 18)); S.gw += (sm(sat(sp, 0.18, 0.9)) - S.gw) * k;
    const C = CFG.strideBase + CFG.strideGain * S.s, D = Math.min(0.64, Math.max(0.24, CFG.dutyBase - CFG.dutyGain * S.s)), half = D * C / 2;
    if (st.grounded && sp > 0.15) S.ph = (S.ph + sp * dt / C) % 1;
    const tgt: THREE.Vector3[] = [], pitch: number[] = [], fwd = [0, 0], P0h = this.P0.sacrum.y;
    for (const lg of this.leg) {
      const p = (S.ph + (lg.i ? 0.5 : 0)) % 1; let u: number, lift = 0, ft = 0;
      if (p < D) { const q = p / D; u = half - q * 2 * half; ft = q; } else { const w = (p - D) / (1 - D); u = -half + sm(w) * 2 * half; lift = Math.sin(Math.PI * w) * Math.min(0.3, CFG.liftBase + CFG.liftGain * S.s); ft = 1 + w; }
      fwd[lg.i] = (u / Math.max(0.01, half)) * S.gw;
      let fx = mix(lg.lx, lg.lx, S.gw), fz = mix(0.02, u, S.gw), fy = mix(0, lift, S.gw);
      const kd = sm(sat(-st.vy, -1.2, 2.2)); fx = mix(fx, lg.lx * 1.05, S.air); fz = mix(fz, mix(-0.06, 0.08, kd), S.air); fy = mix(fy, mix(0.24, 0.03, kd), S.air);
      tgt.push(new THREE.Vector3(fx, lg.ay + fy, fz));
      let pt = 0; if (p < D) pt = ft < 0.12 ? -0.25 * (1 - ft / 0.12) : ft > 0.72 ? 0.3 * sat(ft, 0.72, 1) : 0; else { const w = (p - D) / (1 - D); pt = -0.2 * Math.sin(Math.PI * w) + 0.3 * (1 - sat(w, 0, 0.25)); }
      pitch.push(mix(pt * S.gw, mix(0.5, -0.1, kd), S.air));
    }
    let lt = 0; if (st.grounded && st.landT < st.landDur) { const x = st.landT / st.landDur, env = x < 0.3 ? x / 0.3 : Math.max(0, 1 - (x - 0.3) / 0.7); lt = Math.min(0.28, 0.05 + st.impact * 0.04) * env; }
    S.crouch += (lt - S.crouch) * Math.min(1, dt * (lt > S.crouch ? 22 : 9));
    let hy = 9; for (const lg of this.leg) { const t = tgt[lg.i], hz = Math.hypot(t.x - lg.hip.x, t.z - lg.hip.z); hy = Math.min(hy, t.y + Math.sqrt(Math.max(0.0004, (0.975 * this.Lt) ** 2 - hz * hz)) + (lg.hip.y - P0h)); }
    const bob = Math.cos(S.ph * Math.PI * 4) * 0.012 * S.gw * Math.min(1, S.s / 3);
    let target = Math.min(Math.max(mix(hy, P0h - 0.02, S.air), P0h - 0.09) - S.crouch + bob, P0h + 0.04);   // a runner's pelvis dips a few cm, never a squat
    S.hipY = target < S.hipY ? target : S.hipY + (target - S.hipY) * Math.min(1, dt * CFG.hipsRate);
    const idle = 1 - S.gw, br = Math.sin(S.t * 1.7) * idle; S.sway += (Math.sin(S.t * 0.55) * idle * 0.012 - S.sway) * Math.min(1, dt * 3);
    const lean0 = Math.max(-CFG.leanMax * 0.6, Math.min(CFG.leanMax, CFG.leanAccel * st.acc + CFG.leanSpeed * S.s + S.crouch * 0.6)); S.lean += (lean0 - S.lean) * Math.min(1, dt * 8);
    const L = S.lean, fl = fwd[0], fr = fwd[1], hipYaw = -0.1 * fl * S.gw + 0.1 * fr * S.gw, chYaw = 0.2 * (fl - fr) * 0.5 * S.gw, sw2 = S.sway * 1.5;
    const W = { Hips: this.rot('_Hips', 0.2 * L, hipYaw * 0.5, sw2 * 0.5 + (fl - fr) * 0.025 * S.gw), Spine: this.rot('_Spine', 0.5 * L + br * 0.01, hipYaw * 0.2 + chYaw * 0.4, 0),
      Chest: this.rot('_Chest', 0.8 * L + br * 0.018, chYaw, -sw2 * 0.4), Neck: this.rot('_Neck', 0.4 * L - br * 0.01, -chYaw * 0.4, 0), Head: this.rot('_Head', 0.12 * L, -chYaw * 0.55, 0) };
    const amp = Math.min(1.2, 0.08 + 0.12 * S.s) * S.gw, flex = 0.12 + Math.min(0.9, 0.09 * S.s) * S.gw, up = S.air * sm(sat(st.vy, -0.5, 2.2)), dn = S.air * (1 - sm(sat(st.vy, -0.5, 2.2)));
    let al = -amp * fr, ar = -amp * fl; al = mix(al, up * -1.1 + dn * -0.2, S.air); ar = mix(ar, up * -1.1 + dn * -0.2, S.air);
    const open = 0.1 + S.air * 0.3, fb = flex + up * 0.4 + dn * 0.3, lean8 = 0.8 * L;
    const arm = (s: string, a: number, z: number) => { this.rot('_Arm' + s, a + lean8, 0, z); this.rot('_Fore' + s, a + lean8 - fb * (1 + (a < 0 ? -a * 0.4 : 0)), 0, z * 0.8); this.rot('_Hand' + s, a + lean8 - fb, 0, z * 0.8); };
    arm('L', al, open); arm('R', ar, -open);
    const offY = S.hipY - P0h, q1 = new THREE.Quaternion(), qx = new THREE.Quaternion();
    for (const lg of this.leg) {
      const H = lg.hip.clone(); H.y += offY; H.x += S.sway; const [tq, sq] = this.ik(lg, H, tgt[lg.i].clone());
      this.want['femur_' + lg.sd] = tq; this.want['tibia_' + lg.sd] = sq; this.want['talus_' + lg.sd] = q1.clone().setFromAxisAngle(X, pitch[lg.i]);
    }
    this.apply(offY);
  }
  private tgtFor(n: string): THREE.Quaternion {
    const w = this.want; const id = new THREE.Quaternion(), sl = (a: string, b2: string, t: number) => w[a].clone().slerp(w[b2], t);
    let m = /^vert_L(\d)$/.exec(n); if (m) return sl('_Hips', '_Spine', (6 - +m[1]) / 5);
    m = /^vert_T(\d+)$/.exec(n); if (m) return sl('_Spine', '_Chest', (13 - +m[1]) / 12);
    m = /^vert_C(\d)$/.exec(n); if (m) return sl('_Chest', '_Neck', (8 - +m[1]) / 7);
    if (n === 'sacrum') return w._Hips.clone(); if (n === 'frontal') return w._Head.clone(); if (n.startsWith('clavicle')) return w._Chest.clone();
    m = /^(humerus|radius|capitate)_([LR])$/.exec(n); if (m) return w['_' + ({ humerus: 'Arm', radius: 'Fore', capitate: 'Hand' } as Record<string, string>)[m[1]] + m[2]].clone();
    return w[n] ? w[n].clone() : id;
  }
  private apply(offY: number) {
    this.m.getWorldQuaternion(this.mq); const mi = this.mq.clone().invert(), pq = new THREE.Quaternion(), cur = new THREE.Quaternion();
    for (const n of this.order) {
      const o = this.b[n]; cur.copy(this.tgtFor(n)).multiply(this.Q0[n]); // world delta applied to rest orientation, in the model's frame
      if (o.parent) { o.parent.getWorldQuaternion(pq); pq.premultiply(mi); } else pq.identity();
      o.quaternion.copy(pq).invert().multiply(cur);
      if (n === 'sacrum') { const wp = this.P0.sacrum.clone(); wp.y += offY; wp.x += this.S.sway; if (o.parent) { o.parent.updateWorldMatrix(true, false); o.position.copy(wp.applyMatrix4(this.m.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(o.parent.matrixWorld).invert())); } }
    }
  }
}
