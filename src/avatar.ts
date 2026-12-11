import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

let template: THREE.Group | null = null;
export async function loadOperator(url = '/models/operator.glb') {
  const g = await new GLTFLoader().loadAsync(url); template = g.scene; return template;
}
const TINTED: Record<string, (c: number) => number> = { jacket: (c) => c, accent: () => 0x35e0ff, skin: () => 0xffffff, hair: () => 0xffffff };

/** One animated operator. Procedural gait: swing bones about the world X axis, so no baked clips are needed. */
export class Operator {
  root = new THREE.Group(); private bones: Record<string, THREE.Bone> = {}; private rest: Record<string, THREE.Quaternion> = {}; private axis: Record<string, THREE.Vector3> = {};
  private phase = 0; speed = 0;
  constructor(jacket: number) {
    if (!template) throw new Error('loadOperator first');
    const m = SkeletonUtils.clone(template); this.root.add(m);
    m.traverse((o) => {
      if ((o as THREE.Bone).isBone) { this.bones[o.name] = o as THREE.Bone; this.rest[o.name] = o.quaternion.clone(); }
      const me = o as THREE.SkinnedMesh;
      if (me.isMesh) {
        const tint = TINTED[me.name]; const col = tint ? tint(jacket) : 0xffffff;
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: me.name === 'skin' ? 0.62 : 0.5, metalness: me.name === 'accent' ? 0.2 : 0.05, color: me.name === 'jacket' ? jacket : col });
        if (me.name === 'accent') { mat.emissive = new THREE.Color(0x35e0ff); mat.emissiveIntensity = 1.1; }
        if (me.name === 'skin') mat.color.setHex(0xe9b48f);
        if (me.name === 'hair') mat.color.setHex(0x14110f);
        me.material = mat; me.castShadow = true; me.frustumCulled = false;
      }
    });
    m.updateMatrixWorld(true);
    // axis in each bone's own frame that corresponds to world X (side to side)
    for (const n of Object.keys(this.bones)) {
      const b = this.bones[n]; const pw = new THREE.Quaternion(); b.parent?.getWorldQuaternion(pw);
      this.axis[n] = new THREE.Vector3(1, 0, 0).applyQuaternion(pw.multiply(this.rest[n]).invert()).normalize();
    }
  }
  private swing(n: string, a: number) { const b = this.bones[n]; if (!b) return; b.quaternion.copy(this.rest[n]).multiply(new THREE.Quaternion().setFromAxisAngle(this.axis[n], a)); }
  update(dt: number, speed: number, running: boolean) {
    this.speed += (speed - this.speed) * Math.min(1, 10 * dt);
    const s = Math.min(1, this.speed / 5), f = running ? 1.35 : 1;
    this.phase += dt * (2 + this.speed * 0.9);
    const p = this.phase, A = 0.75 * s * f, t = performance.now() * 0.001;
    this.swing('ThighL', Math.sin(p) * A); this.swing('ThighR', -Math.sin(p) * A);
    this.swing('ShinL', Math.max(0, -Math.sin(p + 0.9)) * 1.1 * s); this.swing('ShinR', Math.max(0, Math.sin(p + 0.9)) * 1.1 * s);
    this.swing('ArmL', -Math.sin(p) * 0.65 * s * f); this.swing('ArmR', Math.sin(p) * 0.65 * s * f);
    this.swing('ForeL', -0.25 - 0.5 * s * f); this.swing('ForeR', -0.25 - 0.5 * s * f);
    this.swing('Spine', 0.05 + 0.08 * s * f + Math.sin(t * 1.6) * 0.01); this.swing('Chest', Math.sin(t * 1.6) * 0.012);
    const h = this.bones['Hips']; if (h) h.position.y = (h.userData.y0 ??= h.position.y) + Math.abs(Math.sin(p)) * 0.035 * s;
  }
}
