import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { sb, signIn, api } from './net.ts';
import { ROOM_IDS } from './core/rooms.ts';
import { loadOperator, Operator } from './avatar.ts';
import { Sound } from './audio.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const $ = (id: string) => document.getElementById(id)!;
const canvas = $('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const PRESETS: Record<string, { pr: number; shadow: boolean }> = { low: { pr: 0.75, shadow: false }, medium: { pr: 1, shadow: true }, high: { pr: 1.5, shadow: true }, ultra: { pr: 2, shadow: true } };
const preset = PRESETS[new URLSearchParams(location.search).get('q') || 'medium'] || PRESETS.medium;
renderer.setPixelRatio(Math.min(devicePixelRatio, preset.pr)); renderer.shadowMap.enabled = preset.shadow;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b12); scene.fog = new THREE.FogExp2(0x0a1220, 0.011);
const cam = new THREE.PerspectiveCamera(65, 1, 0.1, 220);

const ROOMS: Record<string, { label: string; color: number }> = {
  'ghost-vault': { label: 'GHOST VAULT', color: 0x35e0ff }, 'access-breach': { label: 'ACCESS BREACH', color: 0xff3d8b },
  'payload-lab': { label: 'PAYLOAD LAB', color: 0xffc14d }, 'phantom-premium': { label: 'PHANTOM PREMIUM', color: 0xb26bff }, 'neural-overload': { label: 'NEURAL OVERLOAD', color: 0x4dff9a },
};
const LIVE = new Set(ROOM_IDS);

function label(text: string, color: number) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d')!;
  g.fillStyle = '#070b12'; g.fillRect(0, 0, 512, 96); g.strokeStyle = '#' + color.toString(16).padStart(6, '0'); g.lineWidth = 4; g.strokeRect(4, 4, 504, 88);
  g.fillStyle = g.strokeStyle; g.font = 'bold 44px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---- hub blockout: octagonal hall, five doors. Placeholder geometry, no Blender assets yet. ---- */
const R = 14;
scene.add(new THREE.HemisphereLight(0x8fb0ff, 0x1a2438, 1.5));
const sun = new THREE.DirectionalLight(0xdff0ff, 2.2); sun.position.set(6, 14, 4); sun.castShadow = preset.shadow; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 }); scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 2, 64), new THREE.MeshStandardMaterial({ color: 0x16243a, roughness: 0.5, metalness: 0.3 })); floor.visible = false;
const grid = new THREE.GridHelper(R * 2, 28, 0x35e0ff, 0x16324a); (grid.material as THREE.Material).opacity = 0.35; (grid.material as THREE.Material).transparent = true; grid.visible = false;
const wallMat = new THREE.MeshStandardMaterial({ color: 0x111c2c, roughness: 0.6, metalness: 0.4 });
const doors: { id: string; pos: THREE.Vector3 }[] = [];
const world = await (async () => { await RAPIER.init(); return new RAPIER.World({ x: 0, y: -20, z: 0 }); })();
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -0.5, 0));
ROOM_IDS.forEach((id, i) => {
  const a = (i / 5) * Math.PI * 2 - Math.PI / 2, cx = Math.cos(a) * R, cz = Math.sin(a) * R, info = ROOMS[id];
  const seg = (Math.PI * 2 * R) / 5 * 0.62;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(seg, 5, 0.6), wallMat); wall.position.set(cx, 2.5, cz); wall.rotation.y = -a + Math.PI / 2; wall.castShadow = wall.receiveShadow = true; scene.add(wall);
  world.createCollider(RAPIER.ColliderDesc.cuboid(seg / 2, 2.5, 0.3).setTranslation(cx, 2.5, cz).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, 0)) as any));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshBasicMaterial({ map: label(info.label, info.color) })); sign.position.set(cx * 0.97, 3.6, cz * 0.97); sign.lookAt(0, 3.6, 0); scene.add(sign);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3, 0.2), new THREE.MeshStandardMaterial({ color: info.color, emissive: info.color, emissiveIntensity: LIVE.has(id) ? 1.4 : 0.15 })); door.position.set(cx * 0.96, 1.5, cz * 0.96); door.rotation.y = wall.rotation.y; scene.add(door);
  const pl = new THREE.PointLight(info.color, LIVE.has(id) ? 18 : 3, 9); pl.position.set(cx * 0.8, 2.6, cz * 0.8); scene.add(pl);
  doors.push({ id, pos: new THREE.Vector3(cx * 0.9, 0, cz * 0.9) });
});
try { // modelled hall from tools/blender/build_env.py (walls, windows, ceiling ring lights, workstations, racks, props)
  const envm = (await new GLTFLoader().loadAsync('/models/env.glb')).scene;
  envm.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.receiveShadow = true; const mt = m.material as THREE.MeshStandardMaterial; if (mt.emissiveMap || mt.emissiveIntensity > 0) { mt.toneMapped = false; } if (mt.name.startsWith('view')) { mt.fog = false; } if (mt.name.startsWith('shaft')) { mt.blending = THREE.AdditiveBlending; mt.depthWrite = false; mt.transparent = true; mt.toneMapped = false; m.renderOrder = 5; } });
  scene.add(envm);
  const rl = (c: number, r: number, y: number, i: number) => { const l = new THREE.PointLight(c, i, 40, 1.6); l.position.set(0, y, 0); scene.add(l); };
  rl(0xcfeaff, 0, 12, 260); rl(0xff8a2a, 0, 6, 90);
} catch (e) { console.warn('env.glb failed', e); }
try {
  const hub = (await new GLTFLoader().loadAsync('/models/hub.glb')).scene;
  hub.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true;
    const fr = /^(frame|screen)_(\d)/.exec(o.name); const glow = fr || /pillar_light/.test(o.name);
    const c = fr ? ROOMS[ROOM_IDS[+fr[2]]].color : 0x35e0ff;
    m.material = new THREE.MeshStandardMaterial({ vertexColors: !glow, color: glow ? c : 0xffffff, emissive: glow ? c : 0x000000, emissiveIntensity: glow ? 1.6 : 0, roughness: 0.55, metalness: 0.35 }); });
  scene.add(hub);
} catch { /* blockout stays */ }
/* ---- traversal test rig: stairs, a climbable ramp and a too-steep ramp, with Rapier colliders that match the visuals ---- */
{
  const g = new THREE.Group(), a = (162 / 180) * Math.PI, cx = Math.cos(a) * 7.5, cz = Math.sin(a) * 7.5; g.position.set(cx, 0, cz); g.rotation.y = Math.atan2(-cx, -cz) + Math.PI; scene.add(g);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b2638, roughness: 0.45, metalness: 0.55 }), edge = new THREE.MeshStandardMaterial({ color: 0x35e0ff, emissive: 0x35e0ff, emissiveIntensity: 1.4 });
  const q = new THREE.Quaternion();
  const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number, rz = 0, trim = true) => {
    const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); me.position.set(x, y, z); me.rotation.z = rz; me.castShadow = me.receiveShadow = true; g.add(me);
    if (trim) { const t = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.03, 0.05), edge); t.position.set(0, sy / 2, sz / 2); me.add(t); }
    g.updateMatrixWorld(true); const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); me.getWorldPosition(wp); me.getWorldQuaternion(wq);
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setTranslation(wp.x, wp.y, wp.z).setRotation(wq as any)); return me;
  };
  add(4, 1.0, 3, 0, 0.5, 0);                                              // platform, top at 1.0 m
  for (let i = 0; i < 4; i++) add(2.2, 0.2 * (i + 1), 0.4, 0, 0.1 * (i + 1), 1.7 + 0.4 * (3 - i) * 1);   // four 0.2 m risers, 0.4 m treads
  const th = (20 * Math.PI) / 180, L = Math.hypot(2.75, 1.0); add(L, 0.2, 2.2, -(2 + 1.375) - 0.0, 0.5 - 0.1 * Math.cos(th), 0, th, false);   // 20 degree ramp, climbable
  const th2 = (58 * Math.PI) / 180, L2 = Math.hypot(0.62, 1.0); add(L2, 0.2, 2.2, 2 + 0.31 + 0.0, 0.5 - 0.1 * Math.cos(th2), 0, -th2, false);   // 58 degree ramp, should not be climbable
  q.identity();
}
const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), new THREE.MeshStandardMaterial({ color: 0x35e0ff, emissive: 0x35e0ff, emissiveIntensity: 0.8, wireframe: true })); core.position.y = 2.2; scene.add(core);

/* ---- player: Rapier kinematic character controller; simple capsule avatar ---- */
const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 0));
const col = world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), body);
const kcc = world.createCharacterController(0.02); kcc.enableAutostep(0.4, 0.2, true); kcc.enableSnapToGround(0.3); kcc.setMaxSlopeClimbAngle((45 * Math.PI) / 180); kcc.setMinSlopeSlideAngle((50 * Math.PI) / 180);
const mkAvatar = (c: number) => { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1, 6, 12), m); b.position.y = 0.85; b.castShadow = true; g.add(b);
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: 0x35e0ff })); v.position.set(0, 1.35, 0.3); g.add(v); return g; };
let haveModel = false; try { await loadOperator(); haveModel = true; } catch { /* falls back to capsule */ }
const mkPlayer = (c: number) => { if (!haveModel) return { g: mkAvatar(c), op: null as Operator | null }; const op = new Operator(c); return { g: op.root, op }; };
const meP = mkPlayer(0xffffff); const me = meP.g; scene.add(me);
const snd = new Sound(); const wake = () => snd.start(doors.map((d, i) => ({ pos: d.pos, freq: 55 * Math.pow(1.26, i) })));
addEventListener('pointerdown', wake, { once: true }); addEventListener('keydown', wake, { once: true });
const keys: Record<string, boolean> = {}; let yaw = 0, pitch = 0.35, vy = 0, termOpen = false, grounded = true, land = 0, coyote = 0, jumpBuf = 0, spacePrev = false; const vel = { x: 0, z: 0 };
addEventListener('keydown', (e) => { if (termOpen && e.key !== 'Escape') return; keys[e.code] = true; if (e.code === 'KeyE') interact(); if (e.code === 'KeyM') toast(snd.toggle() ? 'Sound off' : 'Sound on'); if (e.key === 'Escape') closeTerm(); });
addEventListener('keyup', (e) => (keys[e.code] = false));
canvas.addEventListener('click', () => { if (!termOpen) canvas.requestPointerLock?.(); });
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { yaw -= e.movementX * 0.0025; pitch = Math.max(-0.2, Math.min(1.1, pitch + e.movementY * 0.0022)); } });

/* ---- presence + movement: Supabase Realtime broadcast on the lobby topic (cosmetic only) ---- */
const others = new Map<string, { g: THREE.Group; op: Operator | null; t: number; x: number; z: number; ry: number; v: number }>();
let myId = '', myName = '';
function startLobby() {
  let ok = false;
  const ch = sb.channel('swarm:lobby', { config: { broadcast: { self: false }, private: true } });
  ch.on('broadcast', { event: 'pos' }, ({ payload }) => {
    if (!payload || payload.id === myId) return; let o = others.get(payload.id);
    if (!o) { const pl = mkPlayer(0xb04a8a); o = { g: pl.g, op: pl.op, t: 0, x: 0, z: 0, ry: 0, v: 0 }; scene.add(o.g); others.set(payload.id, o); }
    o.x = +payload.x || 0; o.z = +payload.z || 0; o.ry = +payload.ry || 0; o.t = performance.now();
  }).subscribe((st) => { ok = st === 'SUBSCRIBED'; });
  setInterval(() => { if (!ok) return; const p = body.translation(); ch.send({ type: 'broadcast', event: 'pos', payload: { id: myId, x: p.x, z: p.z, ry: me.rotation.y } }); }, 100);
}

/* ---- challenge terminal ---- */
let round = '', ended = false;
function toast(t: string) { const e = $('toast'); e.textContent = t; e.hidden = false; setTimeout(() => (e.hidden = true), 3200); }
async function openTerm(id: string) {
  if (!LIVE.has(id)) { toast(ROOMS[id].label + ' is still being built'); return; }
  const r = await api({ action: 'create_round', room: id, name: myName }); if (!r.round_id) return toast(r.error || 'Could not start');
  round = r.round_id; const c = await api({ action: 'get_challenge', round_id: round, name: myName }); if (!c.files) return toast(c.error || 'Could not load');
  termOpen = true; document.exitPointerLock?.();
  $('tt').textContent = c.title; $('tv').textContent = c.vuln; $('tp').textContent = c.prompt; $('th').textContent = 'Hint: ' + c.hint; $('tr').textContent = ''; $('po').textContent = c.probe_help || ''; ($('pi') as HTMLInputElement).value = '';
  const tc = $('tc'); tc.textContent = ''; c.files[0].content.split('\n').forEach((ln: string, i: number) => { const s = document.createElement('span'); s.textContent = (i + 1 === c.line ? '> ' : '  ') + ln + '\n'; if (i + 1 === c.line) s.className = 'hit'; tc.appendChild(s); });
  $('term').hidden = false; ended = false;
}
function closeTerm() { termOpen = false; $('term').hidden = true; }
async function submit(kind: 'exploit' | 'fix', el: HTMLInputElement) {
  const v = await api({ action: 'submit', round_id: round, kind, payload: el.value, name: myName });
  snd.blip(!!v.ok);
  $('tr').textContent = (v.ok ? 'OK: ' : 'No: ') + (v.reason || v.error) + (v.complete ? ` Round complete. +${v.points} pts, rank ${v.rank}.` : '');
}
$('sp').onclick = async () => { const v = await api({ action: 'probe', round_id: round, input: ($('pi') as HTMLInputElement).value, name: myName }); $('po').textContent = v.out || v.error; };
$('tx').onclick = closeTerm; $('se').onclick = () => submit('exploit', $('ev') as HTMLInputElement); $('sf').onclick = () => submit('fix', $('fx') as HTMLInputElement);
function interact() { const p = body.translation(); const d = doors.find((d) => Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < 3.2); if (d) openTerm(d.id); }

/* ---- leaderboard (read-only via RLS) ---- */
async function refreshBoard() {
  const { data } = await sb.from('ss_progress').select('display_name,points,completed_at').not('completed_at', 'is', null).order('points', { ascending: false }).limit(8);
  const b = $('board'); b.textContent = ''; (data || []).forEach((r: any) => { const d = document.createElement('div'); const a = document.createElement('span'), p = document.createElement('span'); a.textContent = r.display_name; p.textContent = String(r.points); d.append(a, p); b.appendChild(d); });
}

/* ---- loop ---- */
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const clock = new THREE.Clock(); const prompt = $('prompt');
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!termOpen) {
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), sp = keys.ShiftLeft ? 8.0 : keys.ControlLeft ? 2.0 : 5.0;
    const dir = new THREE.Vector3(s, 0, -f).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); if (dir.lengthSq() > 1) dir.normalize();
    if (keys.Space && !spacePrev) jumpBuf = 0.12; spacePrev = !!keys.Space; jumpBuf -= dt; coyote = grounded ? 0.1 : coyote - dt;   // jump buffering and coyote time
    if (jumpBuf > 0 && coyote > 0) { vy = 4.2; grounded = false; coyote = 0; jumpBuf = 0; meP.op?.jump(); }   // real jump: 0.9 m apex, 0.86 s air time
    vy -= 9.81 * dt;
    const ax = (grounded ? 32 : 4) * dt, tx = dir.x * sp, tz = dir.z * sp; const dvx = tx - vel.x, dvz = tz - vel.z, dl = Math.hypot(dvx, dvz);   // finite acceleration, momentum in the air
    if (dl > 1e-6) { const k = Math.min(1, ax / dl); vel.x += dvx * k; vel.z += dvz * k; }
    const want = { x: vel.x * dt, y: vy * dt, z: vel.z * dt };
    kcc.computeColliderMovement(col, want); const m = kcc.computedMovement(); const was = grounded; grounded = kcc.computedGrounded(); if (grounded && vy < -1) land = Math.min(0.22, -vy * 0.035); if (grounded && vy < 0) vy = 0;
    const p = body.translation(); body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }); world.step();
    if (Math.hypot(vel.x, vel.z) > 0.4) me.rotation.y = Math.atan2(vel.x, vel.z); me.rotation.order = 'YXZ'; const fa = (tx * Math.sin(me.rotation.y) + tz * Math.cos(me.rotation.y) - (vel.x * Math.sin(me.rotation.y) + vel.z * Math.cos(me.rotation.y))); me.rotation.x += ((grounded ? Math.max(-0.12, Math.min(0.2, fa * 0.03 + Math.hypot(vel.x, vel.z) * 0.012)) : 0.04) - me.rotation.x) * Math.min(1, 8 * dt); land *= Math.max(0, 1 - 8 * dt);
    meP.op?.update(dt, Math.hypot(vel.x, vel.z), !!keys.ShiftLeft, grounded, vy);
  }
  const p = body.translation(); me.position.set(p.x, p.y - 0.85 - land, p.z);
  const cd = 5.2; cam.position.set(p.x + Math.sin(yaw) * cd * Math.cos(pitch), p.y + 1 + Math.sin(pitch) * cd, p.z + Math.cos(yaw) * cd * Math.cos(pitch)); cam.lookAt(p.x, p.y + 0.8, p.z);
  core.rotation.y += dt * 0.6; snd.listen(cam.position, yaw);
  const near = doors.find((d) => Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < 3.2); prompt.hidden = !near || termOpen; if (near) prompt.textContent = `[E] ${ROOMS[near.id].label}`;
  const now = performance.now(); others.forEach((o, k) => { const dx = (o.x - o.g.position.x) * 0.2, dz = (o.z - o.g.position.z) * 0.2; o.g.position.x += dx; o.g.position.z += dz; o.g.rotation.y = o.ry; o.op?.update(dt, Math.hypot(dx, dz) / Math.max(dt, 1e-3), false); if (now - o.t > 4000) { scene.remove(o.g); others.delete(k); } });
  renderer.render(scene, cam); requestAnimationFrame(frame);
}
(window as any).__swarm = { cam, scene, get pos() { return body.translation(); }, doors, openTerm, others };
const wantRoom = new URLSearchParams(location.search).get('room'); if (wantRoom && ROOMS[wantRoom]) setTimeout(() => toast('Round open: walk to ' + ROOMS[wantRoom].label), 1500);
try { const u = await signIn(); myId = u.id; myName = u.name; $('who').textContent = 'SENTINEL SWARM  |  ' + myName; startLobby(); refreshBoard(); setInterval(refreshBoard, 8000); }
catch { $('who').textContent = 'SENTINEL SWARM  |  offline (sign-in failed)'; }
frame();
