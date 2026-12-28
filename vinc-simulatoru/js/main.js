// Ana döngü: sahne, kameralar, gösterge paneli, mini harita, görev akışı
import * as THREE from 'three';
import { makeTextures } from './textures.js';
import { makeMaterials, V, clamp } from './helpers.js';
import { World, BUILDING, DIG, PIT, TOWER } from './world.js';
import { PlanView, drawGuide } from './plan.js';
import { TowerCrane, CRANE, loadChart } from './crane.js';
import { Excavator, DumpTruck, EX } from './excavator.js';
import { Missions, TRENCH } from './missions.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
const store = { get(k, d) { try { return localStorage.getItem('vs_' + k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('vs_' + k, v); } catch (e) { } } };

const coarse = matchMedia('(pointer:coarse)').matches;
let quality = store.get('q', coarse ? 'low' : 'high');
$('oQ').value = quality;
$('oWind').value = store.get('wind', '5');

// ---------- Kurulum ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 6000);

const T = makeTextures(); const M = makeMaterials(T);
const world = new World(scene, renderer, M, T, quality);
const crane = new TowerCrane(scene, world, M);
const missions = new Missions(world, scene, M);
const ex = new Excavator(scene, world, M, { x: -40, z: 16.5, yaw: -Math.PI / 2 });
const truck = new DumpTruck(scene, M, { x: -33.2, z: 20, yaw: Math.PI / 2 });
// İkinci kule vinç (B blok, daha yüksek: vinçler arası kot farkı) ve temel çukurundaki ekskavatör – otomatik çalışır
const crane2 = new TowerCrane(scene, world, M, { pos: V(62, 0, 34), H: 62, jibTip: 45.5, rMax: 43, cjEnd: -15.3, label: ['VT-400 FLAT-TOP', '6 t · 45 m'] });
crane2.slew = 0.8; crane2.r = 25; crane2.updateTransforms();
const ex2 = new Excavator(scene, world, M, { x: 46, z: -39, yaw: 0.3 });
world.design = (x, z) => missions.design(x, z);
world.terrain.designFn = world.design;
const input = new Input(canvas);
const snd = new Sound();
world.wind.base = parseFloat($('oWind').value);

// Egzoz dumanı ve toz parçacıkları
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const puffs = [];
for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3() }); }
let puffI = 0;
function emit(pos, vel, color, size, life, opacity) {
  const p = puffs[puffI++ % puffs.length]; p.s.visible = true; p.s.position.copy(pos); p.v.copy(vel); p.life = 0; p.max = life; p.size = size; p.op = opacity; p.s.material.color.set(color);
}
function updatePuffs(dt) {
  for (const p of puffs) {
    if (!p.s.visible) continue; p.life += dt; const t = p.life / p.max;
    if (t >= 1) { p.s.visible = false; continue; }
    p.s.position.addScaledVector(p.v, dt); p.v.x += world.wind.dir.x * world.wind.speed * 0.15 * dt; p.v.z += world.wind.dir.y * world.wind.speed * 0.15 * dt;
    const sc = p.size * (0.4 + t * 1.6); p.s.scale.set(sc, sc, sc); p.s.material.opacity = p.op * (1 - t) * Math.min(1, t * 6);
  }
}

// ---------- Durum ----------
const state = { vehicle: 'crane', cam: 0, paused: true, started: false, look: { yaw: 0, pitch: -0.32 }, orbit: { yaw: 0.8, pitch: 0.35, dist: 30 }, fov: 62, hookFov: 50 };
const CAMS = { crane: ['Kabin', 'Kanca kamerası', 'Dış görünüm', 'Yer · işaretçi'], ex: ['Kabin', 'Dış görünüm', 'Kova yakın'] };
const camQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();

function applyCamera(dt) {
  const m = input.mouse; const mode = CAMS[state.vehicle][state.cam];
  const lookDrag = () => { state.look.yaw = clamp(state.look.yaw - m.dx * 0.004, -2.6, 2.6); state.look.pitch = clamp(state.look.pitch - m.dy * 0.004, -1.45, 0.8); };
  camera.up.set(0, 1, 0);
  if (mode === 'Kabin') {
    lookDrag();
    state.fov = clamp(state.fov + m.wheel * 3, 30, 80);
    const cab = state.vehicle === 'crane' ? crane.cab : ex.cab;
    const eye = state.vehicle === 'crane' ? crane.cabEye : ex.eye;
    cab.updateMatrixWorld(true);
    camera.position.copy(eye).applyMatrix4(cab.matrixWorld);
    cab.getWorldQuaternion(camQ);
    tmpE.set(state.look.pitch, -Math.PI / 2 + state.look.yaw, 0, 'YXZ');
    camera.quaternion.copy(camQ).multiply(new THREE.Quaternion().setFromEuler(tmpE));
    camera.fov = state.fov;
  } else if (mode === 'Kanca kamerası') {
    state.hookFov = clamp(state.hookFov + m.wheel * 3, 12, 75);
    const p = crane.slewG.localToWorld(V(crane.r, CRANE.JY - 0.45, -0.75));
    const jibDir = crane.slewG.localToWorld(V(1, 0, 0)).sub(crane.slewG.localToWorld(V(0, 0, 0)));
    camera.position.copy(p); camera.up.copy(jibDir); camera.lookAt(p.x, p.y - 10, p.z);
    camera.fov = state.hookFov;
  } else if (mode === 'Dış görünüm') {
    const o = state.orbit; o.yaw -= m.dx * 0.005; o.pitch = clamp(o.pitch + m.dy * 0.004, -0.05, 1.45); o.dist = clamp(o.dist * (1 + m.wheel * 0.08), 6, 160);
    const tgt = state.vehicle === 'crane' ? crane.hook.position.clone().lerp(crane.slewG.localToWorld(V(crane.r * 0.5, 0, 0)), 0.2) : ex.root.position.clone().add(V(0, 2.5, 0));
    camera.position.set(tgt.x + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist, tgt.y + Math.sin(o.pitch) * o.dist, tgt.z + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist);
    camera.position.y = Math.max(camera.position.y, world.ground(camera.position.x, camera.position.z) + 1.2);
    camera.lookAt(tgt); camera.fov = 55;
  } else if (mode === 'Yer · işaretçi') {
    state.fov = clamp(state.fov + m.wheel * 3, 20, 80);
    const j = missions.current('crane'); const l = j?.obj;
    const base = l && !l.attached ? l.pos : crane.hook.position;
    const dir = tmpV.set(base.x, 0, base.z).normalize();
    camera.position.set(base.x + dir.x * 9 + 4, Math.max(world.heightAt(base.x + dir.x * 9 + 4, base.z + dir.z * 9) + 1.7, 1.7), base.z + dir.z * 9);
    camera.lookAt(crane.hook.position.x * 0.5 + base.x * 0.5, crane.hook.position.y * 0.5 + base.y * 0.5, crane.hook.position.z * 0.5 + base.z * 0.5);
    camera.fov = state.fov;
  } else if (mode === 'Kova yakın') {
    const tip = ex.tip(tmpV2);
    const p = ex.upper.localToWorld(V(4.5, 3.2, 5.5));
    camera.position.lerp(p, Math.min(1, dt * 4)); camera.lookAt(tip); camera.fov = 55;
  }
  camera.updateProjectionMatrix();
}

// ---------- Arayüz ----------
const helpHTML = `
<h3>Kule vinç</h3>
<div><span>Dönüş sol / sağ</span><span><kbd>A</kbd> <kbd>D</kbd></span></div>
<div><span>Araba dışarı / içeri</span><span><kbd>W</kbd> <kbd>S</kbd></span></div>
<div><span>Kaldır / indir</span><span><kbd>↑</kbd> <kbd>↓</kbd></span></div>
<div><span>Yükü bağla / çöz</span><span><kbd>B</kbd></span></div>
<div><span>Kılavuz halatla döndür</span><span><kbd>Z</kbd> <kbd>X</kbd></span></div>
<div><span>Hassas mod (×0,3)</span><span><kbd>Shift</kbd> basılı</span></div>
<h3>Ekskavatör (ISO)</h3>
<div><span>Kule dönüşü</span><span><kbd>A</kbd> <kbd>D</kbd></span></div>
<div><span>Arm dışarı / içeri</span><span><kbd>W</kbd> <kbd>S</kbd></span></div>
<div><span>Bom kaldır / indir</span><span><kbd>↑</kbd> <kbd>↓</kbd></span></div>
<div><span>Kova kapat / boşalt</span><span><kbd>←</kbd> <kbd>→</kbd></span></div>
<div><span>Kazı / yürüyüş modu</span><span><kbd>M</kbd></span></div>
<div><span>Güç / eko motor modu</span><span><kbd>E</kbd></span></div>
<div><span>Makine kontrol renkleri</span><span><kbd>K</kbd></span></div>
<div><span>Yürüyüşte ileri, dönüş</span><span><kbd>W</kbd><kbd>S</kbd> <kbd>A</kbd><kbd>D</kbd></span></div>
<h3>Genel</h3>
<div><span>Kamera değiştir</span><span><kbd>C</kbd> · fareyle sürükle, tekerlek</span></div>
<div><span>Araç değiştir</span><span><kbd>Tab</kbd></span></div>
<div><span>Görevler</span><span><kbd>G</kbd></span></div>
<div><span>Proje paftaları (kazı alanı çiz)</span><span><kbd>J</kbd></span></div>
<div><span>Korna</span><span><kbd>H</kbd></span></div>
<div><span>Duraklat</span><span><kbd>P</kbd> / <kbd>Esc</kbd></span></div>
<div><span>Oyun kolu</span><span>sol/sağ çubuk · A bağla · Y kamera · LB hassas</span></div>`;
$('helpBox').innerHTML = helpHTML; $('helpBox2').innerHTML = helpHTML;
$('showHelp').onclick = () => $('helpBox').classList.toggle('hidden');
let startVehicle = 'crane';
$('pCraneB').onclick = () => { startVehicle = 'crane'; $('pCraneB').classList.add('sel'); $('pExB').classList.remove('sel'); };
$('pExB').onclick = () => { startVehicle = 'ex'; $('pExB').classList.add('sel'); $('pCraneB').classList.remove('sel'); };
$('oWind').onchange = e => { world.wind.base = parseFloat(e.target.value); store.set('wind', e.target.value); };
$('oQ').onchange = e => { store.set('q', e.target.value); toast('Grafik ayarı sayfa yenilenince uygulanır'); };
$('go').onclick = () => {
  snd.start(); $('start').classList.add('hidden'); document.body.classList.add('run'); state.started = true; state.paused = false;
  setVehicle(startVehicle); missions.select('crane', missions.active.crane); missions.select('ex', missions.active.ex); missions.showMarkers(state.vehicle);
  toast(startVehicle === 'crane' ? 'Kabindesiniz · kancayı yükün üstüne getirip B ile bağlayın' : 'Ekskavatör kabinindesiniz · hendeği kazın');
};
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('.ov').classList.add('hidden'); state.paused = false; });
$('bJobs').onclick = () => openJobs();
$('bPlan').onclick = () => openPlan();
const plan = new PlanView($('planC'), { world, missions, crane, crane2, ex, truck });
plan.onPending = d => { $('pAdd').disabled = false; $('pInfo').textContent = `${fmt(Math.abs(d.x1 - d.x0), 1)} × ${fmt(Math.abs(d.z1 - d.z0), 1)} m · ${fmt(Math.abs(d.x1 - d.x0) * Math.abs(d.z1 - d.z0) * parseFloat($('pDepth').value))} m³`; };
function setPlanView(v) { plan.view = v; $('pvSite').classList.toggle('pri', v === 'site'); $('pvDig').classList.toggle('pri', v === 'dig'); plan.fit(); plan.draw(); }
function zoneList() {
  $('zoneList').innerHTML = missions.zones.map((z, i) => `<span>${z.name} · ${fmt(z.x1 - z.x0)}×${fmt(z.z1 - z.z0)} m · −${fmt(z.depth, 2)}${z.done ? ' ✓' : ''}${i ? `<button data-z="${i}" aria-label="${z.name} alanını sil">Sil</button>` : ''}</span>`).join('');
  $('zoneList').querySelectorAll('[data-z]').forEach(b => b.onclick = () => { missions.removeZone(missions.zones[+b.dataset.z]); zoneList(); plan.draw(); });
}
function openPlan() { state.paused = true; $('planOv').classList.remove('hidden'); requestAnimationFrame(() => { setPlanView(plan.view); zoneList(); }); }
$('pvSite').onclick = () => setPlanView('site');
$('pvDig').onclick = () => setPlanView('dig');
$('pDraw').onclick = () => { if (plan.view !== 'dig') setPlanView('dig'); plan.drawMode = !plan.drawMode; $('pDraw').classList.toggle('pri', plan.drawMode); $('pDraw').textContent = plan.drawMode ? 'Çizim açık · sürükleyin' : 'Kazı alanı çiz'; };
$('pDepth').onchange = () => plan.pending && plan.onPending(plan.pending);
$('pAdd').onclick = () => {
  const d = plan.pending; if (!d) return;
  const job = missions.addZone(d.x0, d.z0, d.x1, d.z1, parseFloat($('pDepth').value));
  plan.pending = null; $('pAdd').disabled = true; $('pInfo').textContent = `${job.zone.name} projeye eklendi`;
  setVehicle('ex'); missions.select('ex', missions.ex.indexOf(job)); zoneList(); plan.draw();
};
addEventListener('resize', () => { if (!$('planOv').classList.contains('hidden')) { plan.fit(); plan.draw(); } });
$('bCam').onclick = () => nextCam();
$('bVeh').onclick = () => setVehicle(state.vehicle === 'crane' ? 'ex' : 'crane');
$('bHelp').onclick = () => { $('helpOv').classList.remove('hidden'); state.paused = true; };
let muted = store.get('mute', '0') === '1';
const sndLabel = () => $('bSnd').textContent = muted ? 'Ses kapalı' : 'Ses';
sndLabel();
$('bSnd').onclick = () => { muted = !muted; store.set('mute', muted ? '1' : '0'); sndLabel(); snd.start(); };
$('nextJob').onclick = () => {
  const list = state.vehicle === 'crane' ? missions.crane : missions.ex;
  const i = list.findIndex(j => !j.done);
  if (i >= 0) missions.select(state.vehicle, i);
  else if (state.vehicle === 'crane' && missions.ex.some(j => !j.done)) { setVehicle('ex'); missions.select('ex', missions.ex.findIndex(j => !j.done)); }
  else if (state.vehicle === 'ex' && missions.crane.some(j => !j.done)) { setVehicle('crane'); missions.select('crane', missions.crane.findIndex(j => !j.done)); }
  $('doneOv').classList.add('hidden'); state.paused = false;
};

function openJobs() {
  state.paused = true; $('jobsOv').classList.remove('hidden');
  const row = (j, kind, i) => `<button data-k="${kind}" data-i="${i}" class="${missions.active[kind] === i && state.vehicle === kind ? 'act' : ''}"><div><b>${kind === 'crane' ? 'Vinç' : 'Ekskavatör'} · ${j.title}</b><span>${j.brief}</span></div>${j.done ? `<em>${j.score} puan</em>` : ''}</button>`;
  $('jobList').innerHTML = missions.crane.map((j, i) => row(j, 'crane', i)).join('') + missions.ex.map((j, i) => row(j, 'ex', i)).join('');
  $('total').textContent = `Toplam ${missions.total()} puan`;
  $('jobList').querySelectorAll('button').forEach(b => b.onclick = () => {
    const k = b.dataset.k, i = +b.dataset.i;
    setVehicle(k); missions.select(k, i); $('jobsOv').classList.add('hidden'); state.paused = false; saveState();
  });
}

let toastT = 0;
function toast(msg, t = 2.6) { $('toast').textContent = msg; $('toast').classList.add('on'); toastT = t; }

function setVehicle(v) {
  state.vehicle = v; state.cam = 0; state.look.yaw = 0; state.look.pitch = v === 'crane' ? -0.32 : -0.12; state.orbit.dist = v === 'crane' ? 34 : 16;
  $('pCrane').classList.toggle('hidden', v !== 'crane'); $('pEx').classList.toggle('hidden', v !== 'ex');
  $('bVeh').textContent = v === 'crane' ? 'Ekskavatör' : 'Kule vinç';
  $('sLlab').textContent = v === 'crane' ? 'Dönüş · Araba' : 'Dönüş · Arm';
  $('sRlab').textContent = v === 'crane' ? 'Kaldır / İndir' : 'Bom · Kova';
  $('tB').classList.toggle('hidden', v !== 'crane'); $('tM').classList.toggle('hidden', v !== 'ex');
  missions.showMarkers(v);
  $('hint').innerHTML = v === 'crane'
    ? '<kbd>A</kbd><kbd>D</kbd> dönüş · <kbd>W</kbd><kbd>S</kbd> araba · <kbd>↑</kbd><kbd>↓</kbd> kanca · <kbd>B</kbd> bağla · <kbd>Shift</kbd> hassas · <kbd>C</kbd> kamera'
    : '<kbd>A</kbd><kbd>D</kbd> dönüş · <kbd>W</kbd><kbd>S</kbd> arm · <kbd>↑</kbd><kbd>↓</kbd> bom · <kbd>←</kbd><kbd>→</kbd> kova · <kbd>M</kbd> yürüyüş · <kbd>C</kbd> kamera';
}
function nextCam() { state.cam = (state.cam + 1) % CAMS[state.vehicle].length; state.look.yaw = 0; toast(CAMS[state.vehicle][state.cam], 1.2); }

// Yük diyagramı grafiği
const chart = $('chart'), cx = chart.getContext('2d');
function drawChart() {
  const W = chart.width, H = chart.height; cx.clearRect(0, 0, W, H);
  const px = r => 30 + r / 58 * (W - 40), py = t => H - 22 - t / 9 * (H - 36);
  cx.strokeStyle = 'rgba(255,255,255,.12)'; cx.lineWidth = 1; cx.font = '18px Barlow'; cx.fillStyle = '#8d949b';
  for (const r of [0, 10, 20, 30, 40, 50]) { cx.beginPath(); cx.moveTo(px(r), 8); cx.lineTo(px(r), H - 22); cx.stroke(); cx.fillText(r + ' m', px(r) - 10, H - 3); }
  for (const t of [2, 4, 6, 8]) { cx.beginPath(); cx.moveTo(30, py(t)); cx.lineTo(W - 10, py(t)); cx.stroke(); cx.fillText(t, 6, py(t) + 6); }
  cx.strokeStyle = '#f2b705'; cx.lineWidth = 3; cx.beginPath();
  for (let r = CRANE.rMin; r <= CRANE.rMax; r += 0.5) { const x = px(r), y = py(loadChart(r)); r === CRANE.rMin ? cx.moveTo(x, y) : cx.lineTo(x, y); } cx.stroke();
  const pct = crane.loadPct(); const lm = crane.load ? crane.load.mass : 0;
  cx.fillStyle = pct > 100 ? '#ff3b2f' : pct > 90 ? '#ffae00' : '#34d67a';
  cx.beginPath(); cx.arc(px(crane.r), py(lm), 7, 0, 7); cx.fill();
  cx.strokeStyle = 'rgba(255,255,255,.5)'; cx.setLineDash([4, 4]); cx.beginPath(); cx.moveTo(px(crane.r), 8); cx.lineTo(px(crane.r), H - 22); cx.stroke(); cx.setLineDash([]);
}

// Mini harita (kuşbakışı)
const mini = $('mini'), mx = mini.getContext('2d');
function drawMini() {
  const W = mini.width, S = state.vehicle === 'crane' ? 2.6 : 5.0;
  const c = state.vehicle === 'crane' ? { x: 0, z: 0 } : { x: ex.pos.x, z: ex.pos.z };
  const P = (x, z) => [W / 2 + (x - c.x) * S, W / 2 + (z - c.z) * S];
  mx.clearRect(0, 0, W, W); mx.save();
  mx.beginPath(); mx.roundRect(0, 0, W, W, 18); mx.clip();
  mx.fillStyle = '#3b3328'; mx.fillRect(0, 0, W, W);
  const rect = (x0, z0, x1, z1, col) => { const [a, b] = P(x0, z0), [e, f] = P(x1, z1); mx.fillStyle = col; mx.fillRect(a, b, e - a, f - b); };
  rect(DIG.x0, DIG.z0, DIG.x0 + DIG.size, DIG.z0 + DIG.size, '#4a3a2a');
  rect(BUILDING.x0, BUILDING.z0, BUILDING.x1, BUILDING.z1, '#9c9a94'); rect(BUILDING.x0, BUILDING.z0, BUILDING.x0 + 12, BUILDING.z1, '#b9b7b0');
  for (const z of missions.zones) rect(z.x0, z.z0, z.x1, z.z1, z.done ? '#5be38d' : '#e8e2d0');
  rect(TOWER.x0, TOWER.z0, TOWER.x1, TOWER.z1, '#6f8796'); rect(PIT.x0, PIT.z0, PIT.x1, PIT.z1, '#2a2219');
  { const [ox2, oz2] = P(crane2.root.position.x, crane2.root.position.z), ca2 = Math.cos(crane2.slew), sa2 = -Math.sin(crane2.slew); mx.strokeStyle = 'rgba(242,183,5,.6)'; mx.lineWidth = 4; mx.beginPath(); mx.moveTo(ox2 + ca2 * 15 * S * -1, oz2 + sa2 * 15 * S * -1); mx.lineTo(ox2 + ca2 * 45.5 * S, oz2 + sa2 * 45.5 * S); mx.stroke(); }
  // Vinç: çalışma çemberi, bom
  const [ox, oz] = P(0, 0);
  mx.strokeStyle = 'rgba(242,183,5,.35)'; mx.lineWidth = 2; mx.setLineDash([8, 8]); mx.beginPath(); mx.arc(ox, oz, CRANE.rMax * S, 0, 7); mx.stroke(); mx.setLineDash([]);
  // izin verilen yarıçap (asılı yüke göre)
  if (crane.load) { const rr = Math.min(CRANE.rMax, CRANE.maxLoad * 16 / crane.load.mass); mx.strokeStyle = 'rgba(255,59,47,.7)'; mx.beginPath(); mx.arc(ox, oz, rr * S, 0, 7); mx.stroke(); }
  const ca = Math.cos(crane.slew), sa = -Math.sin(crane.slew);
  mx.strokeStyle = '#f2b705'; mx.lineWidth = 6; mx.beginPath(); mx.moveTo(ox - ca * 18 * S, oz - sa * 18 * S); mx.lineTo(ox + ca * CRANE.jibTip * S, oz + sa * CRANE.jibTip * S); mx.stroke();
  // Görev yükü ve hedefi
  const j = missions.current('crane');
  if (j && !j.done) {
    const t = j.target; const [tx, tz] = P(t.x, t.z); mx.strokeStyle = '#ffd000'; mx.lineWidth = 3; mx.strokeRect(tx - 9, tz - 9, 18, 18);
    const [lx, lz] = P(j.obj.pos.x, j.obj.pos.z); mx.fillStyle = '#4aa8ff'; mx.beginPath(); mx.arc(lx, lz, 7, 0, 7); mx.fill();
  }
  const [hx, hz] = P(crane.hook.position.x, crane.hook.position.z); mx.fillStyle = '#ff3b2f'; mx.beginPath(); mx.arc(hx, hz, 5, 0, 7); mx.fill();
  // Ekskavatör + kamyon
  const drawBox = (x, z, yaw, l, w, col) => { const [a, b] = P(x, z); mx.save(); mx.translate(a, b); mx.rotate(-yaw); mx.fillStyle = col; mx.fillRect(-l / 2 * S, -w / 2 * S, l * S, w * S); mx.restore(); };
  drawBox(truck.pos.x, truck.pos.z, truck.yaw, 9, 2.5, '#b3261e');
  drawBox(ex.pos.x, ex.pos.z, ex.yaw, 4.4, 2.8, '#222');
  const [ex1, ez1] = P(ex.pos.x, ex.pos.z); const ta = ex.yaw + ex.swing;
  mx.strokeStyle = '#f0a800'; mx.lineWidth = 5; mx.beginPath(); mx.moveTo(ex1, ez1); mx.lineTo(ex1 + Math.cos(ta) * 8 * S, ez1 - Math.sin(ta) * 8 * S); mx.stroke();
  // Rüzgar oku
  const wd = world.wind.dir; mx.save(); mx.translate(W - 36, 36); mx.rotate(Math.atan2(wd.y, wd.x));
  mx.fillStyle = '#cfe3ff'; mx.beginPath(); mx.moveTo(18, 0); mx.lineTo(-12, -9); mx.lineTo(-6, 0); mx.lineTo(-12, 9); mx.fill(); mx.restore();
  mx.fillStyle = '#cfe3ff'; mx.font = '600 20px Barlow'; mx.fillText('rüzgar', W - 70, 74);
  mx.restore();
}

// Uyarılar
let warnKey = '';
function setWarn(list) {
  const k = list.map(w => w[0]).join('|'); if (k === warnKey) return; warnKey = k;
  $('warn').innerHTML = list.map(([t, c]) => `<span class="${c || ''}">${t}</span>`).join('');
}

function updateHUD() {
  const w = world.wind;
  if (state.vehicle === 'crane') {
    const pct = crane.loadPct(); const hm = crane.hangingMass();
    $('vLoad').textContent = fmt(hm, 2) + ' t'; $('vR').textContent = fmt(crane.r) + ' m';
    $('vH').textContent = fmt(crane.hook.position.y) + ' m';
    $('vS').textContent = ((crane.slew * 180 / Math.PI % 360 + 360) % 360).toFixed(0) + '°';
    $('vW').textContent = (w.speed * 3.6).toFixed(0) + ' km/s';
    const A = crane.anchor(tmpV); const sw = Math.atan2(Math.hypot(crane.Q.x - A.x, crane.Q.z - A.z), A.y - crane.Q.y) * 180 / Math.PI;
    $('vSw').textContent = fmt(crane.slack ? 0 : sw) + '°';
    $('vMax').textContent = fmt(loadChart(crane.r)) + ' t'; $('vPct').textContent = '%' + pct.toFixed(0);
    const bar = $('lmiBar'); bar.style.width = Math.min(100, pct / 110 * 100) + '%'; bar.style.background = pct > 100 ? 'var(--red)' : pct > 90 ? 'var(--amb)' : 'var(--grn)';
    $('lHook').textContent = crane.load ? 'YÜK BAĞLI' : 'KANCA BOŞ'; $('lHook').classList.toggle('on', !!crane.load);
    $('lSlack').classList.toggle('on', crane.slack); $('lFine').classList.toggle('on', input.out.fine);
    $('camName').textContent = CAMS.crane[state.cam];
    drawChart();
    const ws = [];
    if (crane.limit.overload) ws.push(['AŞIRI YÜK · KALDIRMA VE ARABA DIŞARI KİLİTLİ']);
    else if (crane.limit.pre) ws.push(['%90 MOMENT ÖN UYARI', 'amb']);
    if (crane.limit.wind) ws.push(['RÜZGAR LİMİTİ AŞILDI']); else if (w.speed > 14) ws.push(['RÜZGAR ' + (w.speed * 3.6).toFixed(0) + ' km/s', 'amb']);
    if (crane.L <= 2.7) ws.push(['KANCA ÜST LİMİT', 'amb']);
    if (crane.r >= CRANE.rMax - 0.1) ws.push(['ARABA DIŞ LİMİT', 'amb']);
    setWarn(ws);
  } else {
    $('eRpm').textContent = ex.rpm.toFixed(0) + ' d/d'; $('eP').textContent = ex.pressure.toFixed(0) + ' bar';
    $('eMode').textContent = (ex.mode === 'kazi' ? 'Kazı' : 'Yürüyüş') + ' · ' + (ex.power === 'eko' ? 'E' : 'G');
    $('eFuel').textContent = '%' + (ex.fuel ?? 0).toFixed(0); $('eTemp').textContent = (ex.coolant ?? 0).toFixed(0) + ' °C'; $('eHours').textContent = fmt(ex.hours ?? 0) + ' s';
    $('eLoadT').textContent = fmt(ex.payload || 0) + ' t';
    $('lIdle').classList.toggle('on', ex.autoIdle); $('lShare').classList.toggle('on', ex.share < 0.98); $('lLift').classList.toggle('r', (ex.lift || 0) > 0.02);
    drawGuide($('guide'), ex, world);
    $('eFill').textContent = fmt(ex.fill, 2) + ' m³';
    const tip = ex.tip(tmpV); $('eDepth').textContent = fmt(tip.y) + ' m';
    $('eTruck').textContent = fmt(truck.vol) + ' m³';
    $('eFillP').textContent = '%' + (ex.fill / EX.bucketCap * 100).toFixed(0); $('fillBar').style.width = (ex.fill / EX.bucketCap * 100) + '%';
    $('lMode').textContent = ex.mode === 'kazi' ? 'KAZI MODU' : 'YÜRÜYÜŞ MODU'; $('lMode').classList.toggle('on', true);
    $('lDig').classList.toggle('on', ex.digging); $('lFine2').classList.toggle('on', input.out.fine);
    $('camName2').textContent = CAMS.ex[state.cam];
    const ws = [];
    if (ex.fill >= EX.bucketCap - 0.02) ws.push(['KOVA DOLU', 'amb']);
    if (ex.stalled) ws.push(['SERT ZEMİN · EMNİYET VALFİ', 'amb']);
    if ((ex.lift || 0) > 0.06) ws.push(['MAKİNE ÖNDEN KALKTI']);
    if (truck.state !== 'bekle') ws.push([truck.state === 'cik' ? 'KAMYON ÇIKIYOR' : 'KAMYON GERİ GELİYOR', 'amb']);
    setWarn(ws);
  }
  // Görev kartı
  const j = missions.current(state.vehicle);
  if (j) {
    $('jobT').textContent = j.title; $('jobB').textContent = j.brief;
    let live = '', prog = 0;
    if (state.vehicle === 'crane') {
      const L = j.live;
      if (j.done) live = `Tamamlandı · ${j.score} puan`;
      else if (L) {
        const att = j.obj.attached;
        live = `<span>${att ? 'Yük kancada' : (crane.load ? 'Başka yük kancada' : 'Yükü bağlayın')}</span><span>Hedefe ${fmt(Math.hypot(j.obj.pos.x - j.target.x, j.obj.pos.z - j.target.z))} m</span>${j.target.yaw != null ? `<span>Açı hatası ${L.yawErr.toFixed(0)}°</span>` : ''}<span style="color:${L.ok ? 'var(--grn)' : 'var(--mut)'}">${L.ok ? 'Konum uygun · indirip çözün' : ''}</span>`;
        prog = L.ok ? 1 : Math.max(0, 1 - L.dist / 40);
      }
    } else {
      prog = j.progress || 0;
      live = j.done ? `Tamamlandı · ${j.score} puan` : j.kind === 'zone' ? `<span>Hedef derinliğe kazılan alan %${(prog * 100).toFixed(0)}</span><span>Kazılan ${fmt(ex.dug)} m³</span>` : `<span>Kamyonda ${fmt(truck.vol)} / ${j.target} m³</span>`;
    }
    $('jobL').innerHTML = live; $('jobP').style.width = (prog * 100) + '%';
  }
}

function saveState() { /* yeniden yüklemede görev ilerlemesi */ }
const hot = window.claude?.hot;
window.__sim = { crane, crane2, ex, ex2, truck, missions, state, world, camera, renderer, plan };
hot?.snapshot?.(() => ({ v: state.vehicle, c: missions.crane.map(j => j.done ? j.score : 0), e: missions.ex.map(j => j.done ? j.score : 0), z: missions.zones.slice(1).map(z => [z.x0, z.z0, z.x1, z.z1, z.depth]) }));

// ---------- Döngü ----------
let autoT = 0, last = performance.now(), acc = 0, chartT = 0, clank = [0, 0], impactCool = 0, prevOver = false, smokeT = 0, screenT = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  const inp = input.update(dt);
  // Tuşlar
  if (input.was('Escape') || input.was('KeyP')) { if (state.started) { state.paused = !state.paused; $('pauseOv').classList.toggle('hidden', !state.paused); } }
  if (state.started && !state.paused) {
    if (input.was('KeyC')) nextCam();
    if (input.was('Tab')) setVehicle(state.vehicle === 'crane' ? 'ex' : 'crane');
    if (input.was('KeyG')) openJobs();
    if (input.was('F1')) { $('helpOv').classList.remove('hidden'); state.paused = true; }
    if (input.was('KeyN')) $('bSnd').click();
    if (input.was('KeyJ')) openPlan();
    if (input.was('KeyK')) { world.terrain.showDesign = !world.terrain.showDesign; world.terrain.refreshAll(); toast(world.terrain.showDesign ? 'Makine kontrol renkleri açık · kırmızı: kazılacak, yeşil: kotta, mavi: fazla kazı' : 'Makine kontrol renkleri kapalı', 2.4); }
    if (input.was('KeyE') && state.vehicle === 'ex') { ex.power = ex.power === 'eko' ? 'guc' : 'eko'; toast(ex.power === 'eko' ? 'Eko mod · 1700 d/d' : 'Güç modu · 2000 d/d', 1.4); }
    if (input.was('KeyM') && state.vehicle === 'ex') { ex.mode = ex.mode === 'kazi' ? 'yuruyus' : 'kazi'; toast(ex.mode === 'kazi' ? 'Kazı modu' : 'Yürüyüş modu · W/S ileri-geri, A/D dönüş', 1.6); }
    if (input.was('KeyB') && state.vehicle === 'crane') {
      const r = crane.tryAttach(missions.loads); toast(r.msg, 2);
      if (r.ok) snd.click(0.3, 900);
      if (r.detached) { const j = missions.current('crane'); if (j && j.obj === r.detached && !j.live?.ok) toast(`${r.detached.name} hedef dışında bırakıldı – yeniden bağlayabilirsiniz`, 2.6); }
    }
  }
  const run = state.started && !state.paused;
  const zero = { lx: 0, ly: 0, rx: 0, ry: 0, rot: 0 };
  const ci = run && state.vehicle === 'crane' ? inp : zero, ei = run && state.vehicle === 'ex' ? inp : zero;
  if (run || !state.started) {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 6) {
      world.update(STEP);
      crane.update(STEP, { slew: -ci.lx, trolley: ci.ly, hoist: ci.ry, rotate: ci.rot }, inp.fine && state.vehicle === 'crane');
      autoT += STEP;
      { // KV-2 otomatik çalışma döngüsü
        const ts = 0.8 + Math.sin(autoT * 0.035) * 0.55, tr = 24 + Math.sin(autoT * 0.05 + 1) * 14, tl = 34 + Math.sin(autoT * 0.045) * 16;
        crane2.update(STEP, { slew: clamp((ts - crane2.slew) * 4, -1, 1) * 0.7, trolley: clamp((tr - crane2.r) * 0.5, -1, 1) * 0.6, hoist: clamp((crane2.L - tl) * 0.3, -1, 1) * 0.6, rotate: 0 }, false);
        const k = autoT * 0.6; ex2.update(STEP, { lx: Math.sin(k * 0.21) * 0.35, ly: Math.sin(k * 0.5) * 0.8, rx: Math.sin(k * 0.5 + 1.2) * 0.7, ry: Math.sin(k * 0.37 + 0.4) * 0.7 }, false, null);
      }
      for (const l of missions.loads) if (!l.attached) { l.updateFree(STEP); l.sync(null); }
      ex.update(STEP, ei, inp.fine && state.vehicle === 'ex', truck);
      truck.update(STEP);
      acc -= STEP; n++;
    }
    if (n === 6) acc = 0;
    // Görev olayları
    if (run) {
      for (const e of missions.update(dt, state.vehicle, crane, ex, truck)) {
        if (e.event === 'done') {
          snd.click(0.4, 1200);
          const s = e.job.score; const stars = s > 850 ? 3 : s > 600 ? 2 : 1;
          $('stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
          $('doneT').textContent = e.job.title; $('doneB').textContent = `${s} puan · süre ${Math.floor(e.job.time / 60)} dk ${Math.round(e.job.time % 60)} sn · toplam ${missions.total()} puan`;
          $('doneOv').classList.remove('hidden'); state.paused = true;
        }
      }
      // Sert temas ve aşırı yük olayları
      impactCool -= dt;
      if (crane.load && crane.impact > 0.7 && impactCool <= 0) { missions.stats.impacts++; impactCool = 1.2; toast(`Sert indirme! ${fmt(crane.impact)} m/s – daha yavaş indirin`, 2.2); snd.thud(0.6); }
      else if (crane.load && crane.impact > 0.25 && impactCool <= 0) { snd.thud(0.25); impactCool = 0.6; }
      if (crane.limit.overload && !prevOver) { missions.stats.overloads++; toast('Aşırı yük! Arabayı içeri alın veya yükü indirin', 2.4); }
      prevOver = crane.limit.overload;
    }
  }
  // Başlangıç ekranında yavaş dönen kamera
  if (!state.started) {
    const t = now / 1000 * 0.04;
    camera.position.set(Math.cos(t) * 75 - 5, 32 + Math.sin(t * 0.7) * 6, Math.sin(t) * 75 + 5);
    camera.lookAt(5, 18, 5); camera.fov = 55; camera.updateProjectionMatrix();
  } else applyCamera(dt);
  // Parçacıklar: egzoz, toz
  smokeT -= dt;
  if (smokeT <= 0) {
    smokeT = 0.12 - ex.load * 0.07;
    emit(ex.exhaustWorld(tmpV), V(0, 1.6 + ex.load * 2, 0), ex.load > 0.6 ? 0x2a2a2a : 0x6e6e6e, 0.35 + ex.load * 0.4, 2.2, 0.25 + ex.load * 0.45);
    if (ex.spilling && ex.spillPos) for (let i = 0; i < 2; i++) emit(ex.spillPos.clone().add(V((Math.random() - .5), -0.6, (Math.random() - .5))), V((Math.random() - .5), -1.2, (Math.random() - .5)), 0x8a7357, 1.0, 1.4, 0.55);
    if (ex.digging) emit(ex.tip(tmpV).clone(), V(0, 0.6, 0), 0x9a8466, 0.8, 1.2, 0.4);
  }
  updatePuffs(dt);
  // İkaz lambaları yanıp söner
  const blink = (now / 1000) % 1.5 < 0.25;
  crane.lights.forEach(l => l.material.emissiveIntensity = blink ? 4 : 0.2);
  // Ses
  const dC = camera.position.distanceTo(crane.cab.getWorldPosition(tmpV)), dE = camera.position.distanceTo(ex.root.position);
  const trackMove = Math.abs(ex.trackL) + Math.abs(ex.trackR);
  clank[0] += trackMove * dt; if (clank[0] > 0.19) { clank[0] = 0; snd.click(0.12 * Math.max(0.2, 1 / (1 + dE / 12)), 1400 + Math.random() * 400); }
  snd.update({
    muted: muted || !state.started || state.paused, wind: world.wind.speed, inCab: state.cam === 0, height: camera.position.y,
    crane: [crane.slewVel / CRANE.slewMax, crane.rVel / CRANE.trolleyMax, crane.Lvel / CRANE.hoistMax], craneVol: 1 / (1 + dC / 25),
    rpm: ex.rpm, exLoad: ex.load, exFlow: ex.flow, exVol: 1 / (1 + dE / 10),
    overload: crane.limit.overload && state.vehicle === 'crane', pre: crane.limit.pre && state.vehicle === 'crane',
    reverse: (ex.trackL + ex.trackR < -0.05 && dE < 40) || (truck.reversing && dE < 60), horn: inp.horn && run,
  });
  // Arayüz
  chartT -= dt; if (chartT <= 0 && state.started) { chartT = 0.1; updateHUD(); drawMini(); }
  screenT -= dt; if (screenT <= 0) { screenT = 0.25; crane.drawScreen(world.wind); }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
  renderer.render(scene, camera);
  input.endFrame();
}

function start(data) {
  if (data?.c) data.c.forEach((s, i) => { if (s) { const j = missions.crane[i]; j.done = true; j.score = s; j.obj.done = true; } });
  if (Array.isArray(data?.z)) data.z.forEach(z => missions.addZone(...z));
  if (data?.e) data.e.forEach((s, i) => { const j = missions.ex[i]; if (s && j) { j.done = true; j.score = s; if (j.zone) j.zone.done = true; } });
  if (data?.v) startVehicle = data.v;
  missions.active.crane = Math.max(0, missions.crane.findIndex(j => !j.done));
  missions.active.ex = Math.max(0, missions.ex.findIndex(j => !j.done));
  $('loading').classList.add('hidden');
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
