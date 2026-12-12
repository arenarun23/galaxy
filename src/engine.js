/* 빅뱅 시뮬레이터 공용 엔진 — 세 시안이 함께 쓰는 3D 렌더링·시간·멸망 시나리오 로직 */
function BigBangApp(CFG) {
  const $ = id => document.getElementById(id);
  const log = msg => { const l = $('debug-log'); if (l) { l.hidden = false; l.insertAdjacentHTML('beforeend', '<div>' + msg + '</div>'); } };
  window.addEventListener('error', e => log('[시스템 에러] ' + e.message));
  try { run(); } catch (err) { log('[초기화 에러] ' + err.message); console.error(err); }

  function run() {
    if (CFG.gasObs == null) CFG.gasObs = 1;
    if (typeof THREE === 'undefined') throw new Error('Three.js 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const V3 = THREE.Vector3, D2R = Math.PI / 180;

    /* ---------- 난수 (세 시안이 같은 우주를 보도록 고정 시드) ---------- */
    let seed = 20261211;
    const R = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (!u) u = R(); v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); };
    const randDir = () => { const u = R() * 2 - 1, a = R() * 6.2831853, s = Math.sqrt(1 - u * u); return new V3(s * Math.cos(a), u, s * Math.sin(a)); };
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const clamp01 = x => Math.min(1, Math.max(0, x));

    const PERM = new Uint8Array(512);
    { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
    function vn2(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), X = xi & 255, Y = yi & 255;
      const a = PERM[PERM[X] + Y], b = PERM[PERM[X + 1] + Y], c = PERM[PERM[X] + Y + 1], d = PERM[PERM[X + 1] + Y + 1];
      return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) / 255;
    }
    function fbm2(x, y, o) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vn2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }
    function vn3(x, y, z) {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), X = xi & 255, Y = yi & 255, Z = zi & 255;
      const h = (i, j, k) => PERM[PERM[PERM[X + i] + Y + j] + Z + k];
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w) / 255;
    }

    /* ---------- 우주론: 척도인자 a(t) (평탄 ΛCDM, Ωm=0.31) ---------- */
    const aRaw = g => 0.766 * Math.pow(Math.sinh(0.0863 * g), 2 / 3);
    const A_NOW = aRaw(13.8);
    const scaleA = t => t <= 0 ? 0 : aRaw(t / 10) / A_NOW;           // t: 억 년
    const sfr = t => { if (t < 1) return 0; const z = 1 / scaleA(t) - 1; return Math.pow(1 + z, 2.7) / (1 + Math.pow((1 + z) / 2.9, 5.6)); };
    let SFR_MAX = 0; for (let t = 1; t <= 138; t += 0.5) SFR_MAX = Math.max(SFR_MAX, sfr(t));
    const T_REC = 0.0038, MAX_T = 138;

    /* 슬라이더(0~1000)와 시간 사이: 세제곱 눈금 → 초기 우주도 자세히 볼 수 있게 */
    const sToT = s => MAX_T * Math.pow(s / 1000, 3);
    const tToS = t => 1000 * Math.cbrt(Math.max(0, t) / MAX_T);

    function fmtAge(t) {
      const y = t * 1e8;
      if (y <= 0) return ['0', '년'];
      if (y < 1e4) return [Math.round(y).toLocaleString(), '년'];
      if (y < 1e8) return [Math.round(y / 1e4).toLocaleString(), '만 년'];
      return [t.toFixed(t < 10 ? 2 : 1), '억 년'];
    }

    const ERAS = [
      { t: 0, short: '빅뱅', name: '빅뱅', text: '모든 것이 아주 작은 한 점에 모여 있던 순간이에요. 상상할 수 없을 만큼 뜨겁고 빽빽했어요.' },
      { t: 1e-12, short: '급팽창', name: '급팽창 (인플레이션)', text: '빅뱅 직후 10⁻³⁶초에서 10⁻³²초 사이, 우주가 눈 깜짝할 새보다 훨씬 짧은 순간에 엄청나게(10²⁶배 이상) 부풀었어요. 실제로는 아주 짧지만 여기서는 잘 보이게 늘여서 보여 줘요.' },
      { t: 0.00004, short: '플라즈마', name: '빛이 갇힌 우주', text: '너무 뜨거워 원자가 생기지 못했어요. 빛이 전자에 계속 부딪혀서 우주는 뿌연 안개처럼 불투명했어요.' },
      { t: T_REC, short: '우주가 투명', when: '38만 년', name: '우주가 투명해지다', text: '빅뱅 후 약 38만 년, 온도가 3000 K로 내려가 원자가 생겼어요. 이때 풀려난 빛이 지금의 우주배경복사(CMB)예요.' },
      { t: 0.05, short: '암흑 시대', name: '암흑 시대', text: '아직 별이 하나도 없어서 우주는 캄캄했어요. 수소와 헬륨 가스가 중력으로 조금씩 뭉쳐 갔어요.' },
      { t: 1.0, short: '첫 별', when: '1억~2.5억 년', name: '최초의 별', text: '빅뱅 후 약 1억~2억 5천만 년 무렵(추정), 뭉친 가스에서 아주 크고 밝은 첫 별들이 태어났어요. 아직 직접 관측되지는 않았어요.' },
      { t: 2.8, short: '첫 은하', when: '2.8억 년', name: '첫 은하와 블랙홀', text: '지금까지 관측된 가장 이른 은하는 빅뱅 후 약 2억 8천만 년의 모습이에요(제임스웹 망원경, MoM-z14). 이 무렵부터 작은 은하들이 생기고 중심에서 블랙홀이 자라기 시작했어요.' },
      { t: 35, short: '별 탄생 절정', when: '35억 년', name: '별이 가장 많이 태어난 시기', text: '빅뱅 후 약 35억 년(지금부터 약 100억 년 전) 무렵 별이 가장 활발하게 태어났어요. 그 뒤로 별 탄생은 점점 줄고 있어요. 블랙홀이 밝게 빛나는 퀘이사도 이때 많았어요.' },
      { t: 80, short: '가속 팽창', name: '팽창이 빨라지다', text: '약 80억 년 무렵부터 암흑 에너지 때문에 우주가 점점 더 빠르게 팽창하기 시작했어요.' },
      { t: 92, short: '태양계', when: '92억 년', name: '태양과 지구의 탄생', text: '빅뱅 후 약 92억 년(지금부터 약 46억 년 전), 우리 은하 한쪽에서 태양과 지구가 태어났어요.' },
      { t: 138, short: '현재', name: '지금의 우주', text: '수천억 개의 은하가 거미줄 같은 거대 구조를 이루고 있어요. 대부분의 큰 은하 중심에는 블랙홀이 있어요.' }
    ];
    const eraAt = t => { let e = ERAS[0]; for (const x of ERAS) if (t >= x.t) e = x; return e; };

    /* ---------- 렌더러 ---------- */
    const container = $('canvas-container');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 600000);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!CFG.capture });
    const DPR = Math.min(window.devicePixelRatio || 1, CFG.maxDpr || 2);
    renderer.setPixelRatio(DPR);
    renderer.setClearColor(0x000000, 1);
    container.appendChild(renderer.domElement);

    let composer = null, bloomPass = null;
    if (THREE.EffectComposer && THREE.UnrealBloomPass && CFG.bloom) {
      composer = new THREE.EffectComposer(renderer);
      composer.setPixelRatio(DPR);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(512, 512), CFG.bloom.strength, CFG.bloom.radius, CFG.bloom.threshold);
      composer.addPass(bloomPass);
    }

    let currentRatio = 'auto';
    let viewH = 1;
    function resize() {
      const W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
      let w = W, h = H;
      const r = { '9:16': 9 / 16, '16:9': 16 / 9, '4:3': 4 / 3 }[currentRatio];
      if (r) { w = H * r; h = H; if (w > W) { w = W; h = W / r; } }
      w = Math.floor(w); h = Math.floor(h); viewH = h;
      camera.aspect = w / h; if (CFG.viewOffset) camera.setViewOffset(w, h, 0, Math.round(h * CFG.viewOffset), w, h); camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      partMat.uniforms.uScale.value = h * DPR * 0.5 / Math.tan(30 * D2R);
      partMat.uniforms.uMaxPt.value = 64 * DPR; partMat.uniforms.uStarMax.value = (CFG.starMax || 4) * DPR;
    }
    const ratioSelect = $('ratio-select');
    if (ratioSelect) ratioSelect.addEventListener('change', e => { currentRatio = e.target.value; resize(); });

    /* 카메라 조작: 좌우·위아래 모두 끝없이 360° 돌 수 있는 자체 궤도 카메라 */
    function makeRig(cam, dom) {
      const rig = { target: new V3(), az: 0, el: 0, dist: 100, vAz: 0, vEl: 0, pAz: 0, pEl: 0, autoRotate: false, autoRotateSpeed: 0.18, minDistance: 0.01, maxDistance: 1e6, onStart: null, onPan: null, q: new THREE.Quaternion(), eu: new THREE.Euler(0, 0, 0, 'YXZ') };
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      rig.wrap = wrap;
      rig.syncFromCamera = () => { const o = cam.position.clone().sub(rig.target); rig.dist = Math.max(1e-6, o.length()); rig.el = Math.asin(Math.max(-1, Math.min(1, o.y / rig.dist))); rig.az = Math.atan2(o.x, o.z); };
      rig.getAzimuthalAngle = () => wrap(rig.az);
      rig.getElevation = () => wrap(rig.el);
      const pts = new Map(); let pinch0 = 0, mid0 = null;
      rig.update = (dt = 1 / 60) => {
        const dragging = pts.size > 0;
        if (rig.autoRotate && !dragging) rig.az += dt * 0.1047 * rig.autoRotateSpeed;
        if (dragging) { rig.az += rig.pAz; rig.el += rig.pEl; rig.vAz = rig.pAz; rig.vEl = rig.pEl; }
        else { rig.az += rig.vAz; rig.el += rig.vEl; rig.vAz *= 0.9; rig.vEl *= 0.9; }
        rig.pAz = rig.pEl = 0;
        rig.dist = Math.min(rig.maxDistance, Math.max(rig.minDistance, rig.dist));
        rig.eu.set(-rig.el, rig.az, 0); rig.q.setFromEuler(rig.eu);
        cam.position.set(0, 0, rig.dist).applyQuaternion(rig.q).add(rig.target);
        cam.quaternion.copy(rig.q);
      };
      function pan(dx, dy) {
        if (rig.onPan) rig.onPan();
        const sc = rig.dist * 2 * Math.tan(cam.fov * D2R / 2) / Math.max(1, dom.clientHeight);
        rig.target.addScaledVector(new V3(1, 0, 0).applyQuaternion(rig.q), -dx * sc).addScaledVector(new V3(0, 1, 0).applyQuaternion(rig.q), dy * sc);
      }
      dom.addEventListener('pointerdown', e => {
        try { dom.setPointerCapture(e.pointerId); } catch (_) {}
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey });
        rig.vAz = rig.vEl = 0; if (rig.onStart) rig.onStart();
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); mid0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
      });
      dom.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
        if (pts.size === 1) {
          if (p.b === 2 || p.sh) pan(dx, dy);
          else { const k = 2 * Math.PI / Math.max(1, dom.clientHeight) * 0.55; rig.pAz -= dx * k; rig.pEl += dy * k; }
        } else if (pts.size === 2) {
          const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch0 > 0 && d > 0) rig.dist *= pinch0 / d; pinch0 = d;
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (mid0) pan(m.x - mid0.x, m.y - mid0.y); mid0 = m;
        }
      });
      const up = e => { pts.delete(e.pointerId); pinch0 = 0; mid0 = null; if (pts.size === 1) { const [p] = [...pts.values()]; p.b = 0; } };
      dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
      dom.addEventListener('wheel', e => { e.preventDefault(); if (rig.onStart) rig.onStart(); rig.dist *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0015); }, { passive: false });
      dom.addEventListener('contextmenu', e => e.preventDefault());
      return rig;
    }
    const controls = makeRig(camera, renderer.domElement);
    controls.autoRotate = !!CFG.autoRotate; controls.autoRotateSpeed = 0.18;
    const MAX_ZOOM = 100;
    let zoomMode = null;
    const HOME_POS = new V3(4000, 1500, 4000);
    camera.position.copy(HOME_POS);
    const ZOOMS = {};
    function setZoomMode(kind) { zoomMode = ZOOMS[kind]; zoomMode.kind = kind; controls.minDistance = zoomMode.min; controls.maxDistance = zoomMode.max; }
    function freeZoom() { controls.minDistance = 0.01; controls.maxDistance = 1e6; }

    /* ---------- 우주 거대 구조 (초은하단 노드 + 가까운 노드끼리 잇는 필라멘트) ---------- */
    const BASE = 3500;
    const NODE_N = 70, GAL_N = CFG.galaxies || 1500;
    const nodes = []; for (let i = 0; i < NODE_N; i++) nodes.push(randDir().multiplyScalar(Math.cbrt(R()) * 0.95));
    const edges = [], seen = new Set();
    nodes.forEach((a, i) => {
      const d = nodes.map((b, j) => [a.distanceToSquared(b), j]).filter(x => x[1] !== i).sort((p, q) => p[0] - q[0]);
      for (let k = 0; k < 3; k++) { const j = d[k][1], key = i < j ? i + '-' + j : j + '-' + i; if (!seen.has(key)) { seen.add(key); edges.push([i, j]); } }
    });
    // 실제 필라멘트처럼: 곧은 선 대신 휘어진 곡선, 큰 실에서 갈라지는 작은 실
    const fils = edges.map(([i, j]) => { const a = nodes[i], b = nodes[j], L = a.distanceTo(b); return { a, b, c: a.clone().lerp(b, 0.5).add(randDir().multiplyScalar(L * 0.28)), w: 1 }; });
    const filPoint = (f, u, out) => { const v = 1 - u; return out.set(0, 0, 0).addScaledVector(f.a, v * v).addScaledVector(f.c, 2 * u * v).addScaledVector(f.b, u * u); };
    { const n0 = fils.length; for (let k = 0; k < 110; k++) { const f = fils[Math.floor(R() * n0)]; const a = filPoint(f, 0.15 + R() * 0.7, new V3()); const b = a.clone().add(randDir().multiplyScalar(0.06 + R() * 0.12)); if (b.length() > 0.97) b.setLength(0.97); fils.push({ a, b, c: a.clone().lerp(b, 0.5).add(randDir().multiplyScalar(0.03)), w: 0.5 }); } }
    const pickFil = () => { for (;;) { const f = fils[Math.floor(R() * fils.length)]; if (R() < f.w) return f; } };

    /* 은하 텍스처 칸: 0 나선(대칭팔) 1 솜털 나선 2 막대 나선 3 타원 E0 4 타원 E4 5 렌즈형 6 불규칙 7 Sa 나선 */
    const SP = {
      0: { m: 2, tp: Math.tan(14 * D2R), r0: 0.12, bulge: 0.12, bb: 1.4, dust: 0.7, sharp: 2.4, noise: 0.9, h: 0.27 },
      1: { m: 3, tp: Math.tan(24 * D2R), r0: 0.09, bulge: 0.08, bb: 0.9, dust: 0.45, sharp: 1.4, noise: 2.4, h: 0.3 },
      2: { m: 2, tp: Math.tan(17 * D2R), r0: 0.3, bulge: 0.1, bb: 1.1, dust: 0.6, sharp: 2.4, noise: 0.9, h: 0.3, bar: 0.3 },
      7: { m: 2, tp: Math.tan(9 * D2R), r0: 0.16, bulge: 0.19, bb: 1.9, dust: 0.75, sharp: 1.8, noise: 0.7, h: 0.24 }
    };
    const SIZE_K = 2.3; // 은하 그림판 한 변 = 반지름 × 2.3

    function basisOf(n) {
      const ref = Math.abs(n.y) < 0.99 ? new V3(0, 1, 0) : new V3(1, 0, 0);
      const t = new V3().crossVectors(n, ref).normalize();
      const b = new V3().crossVectors(n, t);
      return [t, b];
    }

    const galaxies = [];
    for (let i = 0; i < GAL_N; i++) {
      let pos, env;
      const u = R();
      if (i === 0) { pos = filPoint(fils[0], 0.5, new V3()); if (pos.length() < 0.25) pos.setLength(0.4); env = 'field'; }
      else if (u < 0.34) { pos = nodes[Math.floor(R() * NODE_N)].clone().add(randDir().multiplyScalar(Math.pow(R(), 2) * 0.12)); env = 'cluster'; }
      else if (u < 0.8) { pos = filPoint(pickFil(), R(), new V3()).add(randDir().multiplyScalar(Math.pow(R(), 1.2) * 0.055)); env = 'fil'; }
      else { pos = randDir().multiplyScalar(Math.cbrt(R())); env = 'field'; }
      if (pos.length() > 0.98) pos.setLength(0.98);
      const v = R();
      // 형태-밀도 관계: 은하단 안쪽은 타원·렌즈형, 바깥은 나선이 많음
      let type = env === 'cluster' ? (v < 0.45 ? 'elliptical' : v < 0.7 ? 'lenticular' : v < 0.92 ? 'spiral' : 'barred')
        : (v < 0.12 ? 'elliptical' : v < 0.2 ? 'lenticular' : v < 0.6 ? 'spiral' : v < 0.88 ? 'barred' : 'irregular');
      if (i === 0) type = 'spiral';
      let radius = i === 0 ? 26 : type === 'irregular' ? 4 + R() * 6 : type === 'elliptical' ? 6 + R() * 20 : 7 + R() * 16;
      const axis = i === 0 ? new V3(0.25, 1, 0.35).normalize() : randDir();
      const pk = a => a[Math.floor(R() * a.length)];
      let atlas = i === 0 ? 0 : type === 'spiral' ? pk([0, 1, 7, 0, 1, 7, 8, 8, 8, 11, 10]) : type === 'barred' ? 2
        : type === 'elliptical' ? (env === 'cluster' && R() < 0.22 ? 14 : pk([3, 4, 3, 4, 13])) : type === 'lenticular' ? pk([5, 5, 9]) : pk([6, 12, 15]);
      // 실제 은하 종류: 0 나선 1 솜털 나선 2 막대 나선 3 타원 4 길쭉한 타원 5 렌즈형 6 불규칙 7 Sa 나선
      // 8 옆에서 본 나선 9 솜브레로형 10 고리 11 충돌 은하 12 마젤란형 13 왜소 타원 14 거대 타원(cD) 15 폭발적 별 탄생
      if (atlas === 14) radius *= 1.5; else if (atlas === 13) radius *= 0.45; else if (atlas === 11) radius *= 1.2;
      const warm = type === 'elliptical' || type === 'lenticular';
      galaxies.push({
        type, pos, radius, axis, atlas, env,
        bill: [3, 4, 6, 8, 9, 13, 14, 15].includes(atlas) ? 1 : 0,
        ptype: (SP[atlas] || atlas === 11) ? 'spiral' : [8, 9, 10, 5].includes(atlas) ? 'lenticular' : [3, 4, 13, 14].includes(atlas) ? 'elliptical' : 'irregular',
        rot0: R() * Math.PI * 2,
        spin: (0.02 + R() * 0.05) * (R() < 0.5 ? -1 : 1),
        ell: 0.55 + R() * 0.4,
        quasar: (i === 0 || R() < 0.1) ? 1 : 0,
        tint: warm ? [1.0, 0.9 + R() * 0.08, 0.78 + R() * 0.1] : [0.88 + R() * 0.12, 0.92 + R() * 0.08, 0.95 + R() * 0.1],
        basis: basisOf(axis),
        clumps: [6, 12, 15].includes(atlas) ? [0, 1, 2, 3].map(() => new V3(gauss() * 0.35, gauss() * 0.35, gauss() * 0.1)) : null
      });
    }
    const home = galaxies[0];
    /* ---------- 실제 천체 지정 (천체 도감용): 위치는 예시, 크기·거리 수치는 카드에 실제 값 ---------- */
    function makeSpecial(g, atlas, radius, label) {
      g.atlas = atlas; g.radius = radius; g.label = label;
      g.bill = [3, 4, 6, 8, 9, 13, 14, 15].includes(atlas) ? 1 : 0;
      g.ptype = (SP[atlas] || atlas === 11) ? 'spiral' : [8, 9, 10, 5].includes(atlas) ? 'lenticular' : [3, 4, 13, 14].includes(atlas) ? 'elliptical' : 'irregular';
      g.type = { 0: 'spiral', 1: 'spiral', 2: 'barred', 7: 'spiral', 3: 'elliptical', 4: 'elliptical', 14: 'elliptical', 13: 'elliptical', 5: 'lenticular', 9: 'lenticular' }[atlas] || 'irregular';
      if (g.ptype === 'irregular' && !g.clumps) g.clumps = [0, 1, 2, 3].map(() => new V3(gauss() * 0.35, gauss() * 0.35, gauss() * 0.1));
      g.tint = [1, 0.96, 0.92]; return g;
    }
    makeSpecial(home, 2, 26, '우리 은하');
    const used = new Set([home]);
    const byNear = galaxies.slice(1).sort((a, b) => a.pos.distanceTo(home.pos) - b.pos.distanceTo(home.pos));
    const takeNear = () => { const g = byNear.find(x => !used.has(x)); used.add(g); return g; };
    const takeAtlas = (atl, far) => { let list = galaxies.filter(x => !used.has(x) && atl.includes(x.atlas)); if (far) list = list.filter(x => x.pos.length() > far); const g = list.length ? list[Math.floor(R() * list.length)] : galaxies.find(x => !used.has(x)); used.add(g); return g; };
    const SPECIAL = {
      andromeda: makeSpecial(takeNear(), 7, 30, '안드로메다 은하'),
      lmc: makeSpecial(takeNear(), 12, 9, '대마젤란 은하'),
      m51: makeSpecial(takeAtlas([11, 0, 1]), 11, 22, '소용돌이 은하 (M51)'),
      m104: makeSpecial(takeAtlas([9, 5]), 9, 18, '솜브레로 은하 (M104)'),
      m82: makeSpecial(takeAtlas([15, 6]), 15, 14, '시가 은하 (M82)'),
      hoag: makeSpecial(takeAtlas([10, 0]), 10, 16, '호그 천체'),
      m87: makeSpecial(takeAtlas([3, 14]), 3, 28, 'M87 은하'),
      ic1101: makeSpecial(takeAtlas([14, 3, 4]), 14, 42, 'IC 1101'),
      alcyoneus: makeSpecial(takeAtlas([4, 3, 5]), 4, 16, '알키오네우스'),
      phoenix: makeSpecial(takeAtlas([14, 3, 4]), 14, 34, '피닉스 은하단 중심 은하'),
      ton618: makeSpecial(takeAtlas([3, 4, 0, 1, 7], 0.75), 4, 12, 'TON 618 (퀘이사)')
    };
    SPECIAL.ton618.quasar = 1; SPECIAL.m87.quasar = 0;
    // 국부 은하군을 실제 비율로: 우리 은하 지름 10만 광년 기준
    const MW_D = home.radius * 2;                       // 우리 은하 지름(장면 단위)
    const SEP_AND = 25 * MW_D / BASE;                   // 안드로메다까지 250만 광년 = 우리 은하 지름의 25배
    SPECIAL.andromeda.radius = home.radius * 2.2;       // 지름 22만 광년 = 우리 은하의 2.2배
    { const d = home.pos.clone().negate().normalize().add(randDir().multiplyScalar(0.5)).normalize(); SPECIAL.andromeda.pos.copy(home.pos).addScaledVector(d, SEP_AND); }
    { const A = SPECIAL.andromeda, ax = A.pos.clone().sub(home.pos).normalize(), side = new V3().crossVectors(ax, new V3(0, 1, 0)).normalize();
      const camDir = side.multiplyScalar(0.9).add(new V3(0, 0.45, 0)).normalize();
      A.axis = camDir.multiplyScalar(0.85).addScaledVector(ax, 0.3).normalize(); A.basis = basisOf(A.axis); }
    SPECIAL.lmc.radius = home.radius * 0.3;             // 지름 3만 광년
    SPECIAL.lmc.pos.copy(home.pos).addScaledVector(randDir(), 1.6 * MW_D / BASE); // 16만 광년
    // 국부 은하군 안에 다른 큰 은하가 끼어들지 않게 밀어내기
    { const clear = SEP_AND * 1.3; const sp = new Set(Object.values(SPECIAL));
      for (const g of galaxies) { if (g === home || sp.has(g)) continue; const v = g.pos.clone().sub(home.pos), d = v.length();
        if (d < clear) { g.pos.copy(home.pos).addScaledVector(d > 1e-4 ? v.normalize() : randDir(), clear + R() * 0.12); if (g.pos.length() > 0.98) g.pos.setLength(0.98); } }
      if (SPECIAL.andromeda.pos.length() > 0.98) SPECIAL.andromeda.pos.setLength(0.98); }

    /* ---------- 별·가스 입자 (GPU에서 위치 계산) ---------- */
    const STAR_N = CFG.stars || 80000, GAS_N = CFG.gas || 40000, N = STAR_N + GAS_N;
    const aPlasma = new Float32Array(N * 3), aLocal = new Float32Array(N * 3), aGal = new Float32Array(N * 4), aAxis = new Float32Array(N * 3);
    const aColor = new Float32Array(N * 3), aSize = new Float32Array(N), aSeed = new Float32Array(N);
    const tmp = new V3(), tmp2 = new V3();
    const C_CORE = [1.0, 0.84, 0.6], C_ARM = [0.62, 0.76, 1.0], C_HII = [1.0, 0.45, 0.62], C_OLD = [1.0, 0.8, 0.58];

    function setStar(i, g, lp, col, size) {
      const unit = g.pos;
      const pr = Math.cbrt(R()) * 0.85 * BASE;
      tmp2.copy(randDir()).multiplyScalar(pr).lerp(tmp.copy(unit).multiplyScalar(BASE * 0.85), 0.18); // 초기 밀도 요동 = 은하의 씨앗
      aPlasma.set([tmp2.x, tmp2.y, tmp2.z], i * 3);
      aLocal.set([lp.x, lp.y, lp.z], i * 3);
      aGal.set([unit.x, unit.y, unit.z, g.spin], i * 4);
      aAxis.set([g.axis.x, g.axis.y, g.axis.z], i * 3);
      aColor.set(col, i * 3);
      aSize[i] = size; aSeed[i] = R() * 1000;
    }
    const lp = new V3();
    function diskPoint(g, X, Y, Z) { const [t, b] = g.basis; const c = Math.cos(g.rot0), s = Math.sin(g.rot0); return lp.copy(t).multiplyScalar(X * c - Y * s).addScaledVector(b, X * s + Y * c).addScaledVector(g.axis, Z); }
    const jitter = (c, k) => [c[0] * (1 - k + R() * 2 * k), c[1] * (1 - k + R() * 2 * k), c[2] * (1 - k + R() * 2 * k)];
    const PT = CFG.starSize || 1;

    for (let i = 0; i < STAR_N; i++) {
      const g = i < 3000 ? home : galaxies[Math.floor(R() * GAL_N)];
      const H = g.radius * SIZE_K / 2;
      let col, size = (0.22 + R() * 0.5) * PT;
      const P = SP[g.atlas === 11 ? 0 : g.atlas];
      if (P) {
        const k = R();
        if (k < 0.22) { // 팽대부
          const r = Math.pow(R(), 2.2) * P.bulge * 2.2 * H; const d = randDir().multiplyScalar(r);
          diskPoint(g, d.x, d.y, d.z * 0.7); col = jitter(C_CORE, 0.08);
        } else if (k < 0.34) { // 원반의 늙은 별
          const r = Math.min(0.9, -Math.log(1 - R() * 0.95) * P.h) * H, a = R() * 6.2831853;
          diskPoint(g, r * Math.cos(a), r * Math.sin(a), gauss() * 0.02 * H); col = jitter([0.95, 0.88, 0.78], 0.08);
        } else if (P.bar && k < 0.44) { // 막대
          diskPoint(g, (R() * 2 - 1) * P.bar * H, gauss() * 0.045 * H, gauss() * 0.03 * H); col = jitter(C_CORE, 0.08);
        } else { // 나선팔 (그림판과 같은 로그 나선)
          const rt = P.r0 + Math.min(0.78, -Math.log(1 - R() * 0.93) * P.h * 0.9);
          const arm = Math.floor(R() * P.m);
          const th = Math.log(rt / P.r0) / P.tp + arm * 6.2831853 / P.m + gauss() * 0.16;
          const r = rt * H * (1 + gauss() * 0.04);
          diskPoint(g, r * Math.cos(th), r * Math.sin(th), gauss() * 0.015 * H);
          col = R() < 0.06 ? C_HII : jitter(C_ARM, 0.1);
          if (col === C_HII) size *= 1.3;
        }
      } else if (g.ptype === 'elliptical') {
        const r = Math.pow(R(), 2.4) * g.radius * 0.9; const d = randDir().multiplyScalar(r);
        lp.copy(d).addScaledVector(g.axis, -d.dot(g.axis) * (1 - g.ell)); col = jitter(C_OLD, 0.06);
      } else if (g.ptype === 'lenticular') {
        if (R() < 0.45) { const d = randDir().multiplyScalar(Math.pow(R(), 2.2) * 0.3 * H); diskPoint(g, d.x, d.y, d.z * 0.6); col = jitter(C_CORE, 0.06); }
        else { const r = Math.min(0.85, -Math.log(1 - R() * 0.95) * 0.22) * H, a = R() * 6.2831853; diskPoint(g, r * Math.cos(a), r * Math.sin(a), gauss() * 0.02 * H); col = jitter([1.0, 0.88, 0.72], 0.06); }
      } else { // 불규칙
        const c = g.clumps[Math.floor(R() * g.clumps.length)];
        const d = randDir().multiplyScalar(Math.pow(R(), 1.6) * 0.25 * H);
        diskPoint(g, c.x * H + d.x, c.y * H + d.y, c.z * H + d.z * 0.5); col = R() < 0.15 ? C_HII : jitter([0.7, 0.82, 1.0], 0.1);
      }
      if (R() > 0.985) col = [1.25, 1.2, 1.15];
      setStar(i, g, lp, col, size);
    }
    // 은하 사이 가스 (우주 거미줄 필라멘트)
    const GC = CFG.gasColor || [0.32, 0.42, 0.9];
    const gasG = { spin: 0, axis: new V3(0, 1, 0), pos: new V3() };
    for (let j = 0; j < GAS_N; j++) {
      const i = STAR_N + j;
      if (R() < 0.25) { gasG.pos.copy(nodes[Math.floor(R() * NODE_N)]).add(randDir().multiplyScalar(Math.abs(gauss()) * 0.05)); }
      else { filPoint(pickFil(), R(), gasG.pos).add(randDir().multiplyScalar(Math.abs(gauss()) * 0.022)); }
      if (gasG.pos.length() > 0.99) gasG.pos.setLength(0.99);
      const b = (0.4 + R() * 0.6) * (CFG.gasBright || 0.3);
      setStar(i, gasG, lp.set(0, 0, 0), [GC[0] * b, GC[1] * b, GC[2] * b], (30 + R() * 55) * (CFG.gasSize || 1));
    }

    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(aPlasma, 3));
    partGeo.setAttribute('aPlasma', new THREE.BufferAttribute(aPlasma, 3));
    partGeo.setAttribute('aLocal', new THREE.BufferAttribute(aLocal, 3));
    partGeo.setAttribute('aGal', new THREE.BufferAttribute(aGal, 4));
    partGeo.setAttribute('aAxis', new THREE.BufferAttribute(aAxis, 3));
    partGeo.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
    partGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    partGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));

    const GLSL_COMMON = `
      vec3 rotA(vec3 v, vec3 k, float a){ float c=cos(a), s=sin(a); return v*c + cross(k,v)*s + k*dot(k,v)*(1.0-c); }
      vec3 h3(float n){ return fract(sin(vec3(n*12.9898, n*78.233, n*37.719))*43758.5453)-0.5; }`;

    const partMat = new THREE.ShaderMaterial({
      uniforms: {
        uExp: { value: 0 }, uBase: { value: BASE }, uForm: { value: 0 }, uT: { value: 0 }, uScale: { value: 500 }, uSizeMul: { value: 1 },
        uGlow: { value: 1 }, uHotMix: { value: 1 }, uHot: { value: new V3(1, 0.85, 0.6) }, uTint: { value: new V3(1, 1, 1) }, uAdd: { value: new V3() },
        uScatter: { value: 0 }, uLocalScale: { value: 1 }, uVoid: { value: 0 }, uMaxPt: { value: 64 }, uGasFade: { value: 1 },
        uClear: { value: new THREE.Vector4(0, 0, 0, 0) }, uHome: { value: new V3() }, uHorizon: { value: 1e9 }, uVoidC: { value: new V3() }, uStarCount: { value: STAR_N }, uFarA: { value: CFG.farA || 0.3 }, uStarMax: { value: 4 }
      },
      vertexShader: `
        attribute vec3 aPlasma; attribute vec3 aLocal; attribute vec4 aGal; attribute vec3 aAxis; attribute vec3 aColor; attribute float aSize; attribute float aSeed;
        uniform float uExp,uBase,uForm,uT,uScale,uSizeMul,uGlow,uHotMix,uScatter,uLocalScale,uVoid,uMaxPt,uGasFade,uStarCount,uFarA,uStarMax;
        uniform vec3 uHot,uTint,uAdd; uniform vec4 uClear; uniform vec3 uHome, uVoidC; uniform float uHorizon;
        varying vec3 vCol; varying float vA;
        ${GLSL_COMMON}
        void main(){
          vec3 plasma = aPlasma*uExp;
          vec3 center = aGal.xyz*uExp*uBase;
          vec3 local = rotA(aLocal, aAxis, aGal.w*uT)*uLocalScale;
          vec3 pos = mix(plasma, center+local, uForm) + h3(aSeed)*uScatter;
          bool gas = float(gl_VertexID) >= uStarCount;
          vec3 col = mix(aColor, uHot, uHotMix)*uGlow*uTint + uAdd;
          float size = aSize*uSizeMul;
          float a = 1.0;
          if(gas){ a *= mix(0.25, 1.0, uForm)*uGasFade; }
          float r = distance(pos, uVoidC);
          if(uVoid > 0.0){ if(r < uVoid){ a = 0.0; } else if(r < uVoid + max(60.0, uVoid*0.05)){ col = vec3(0.35,1.0,1.0)*1.4; size *= 2.0; } }
          a *= 1.0 - smoothstep(uHorizon*0.8, uHorizon, distance(pos, uHome));
          if(uClear.w > 0.0 && distance(pos, uClear.xyz) < uClear.w) a = 0.0;
          vec4 mv = modelViewMatrix*vec4(pos,1.0);
          float dist = -mv.z;
          float ps = size*uScale/max(dist,0.001);
          if(gas){ if(ps < 1.5){ a *= ps*ps/2.25; ps = 1.5; } ps = min(ps, uMaxPt); }
          else { if(ps < 1.3){ a *= max(ps/1.3, uFarA); ps = 1.3; } ps = min(ps, uStarMax); }
          a *= smoothstep(0.3, 3.0, dist);
          gl_PointSize = ps; gl_Position = projectionMatrix*mv;
          vCol = col; vA = a;
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vA;
        void main(){ vec2 c = gl_PointCoord-0.5; float d = dot(c,c)*4.0; if(d>1.0 || vA<0.002) discard; gl_FragColor = vec4(vCol*exp(-d*4.5)*vA, 1.0); }`,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
    });
    // gl_VertexID 는 WebGL2 전용 → WebGL1이면 가스 구분을 속성으로 대체
    if (!renderer.capabilities.isWebGL2) {
      const isGas = new Float32Array(N); for (let i = STAR_N; i < N; i++) isGas[i] = 1;
      partGeo.setAttribute('aGas', new THREE.BufferAttribute(isGas, 1));
      partMat.vertexShader = partMat.vertexShader.replace('attribute float aSeed;', 'attribute float aSeed; attribute float aGas;').replace('float(gl_VertexID) >= uStarCount', 'aGas > 0.5');
    }
    const particles = new THREE.Points(partGeo, partMat);
    particles.frustumCulled = false; particles.renderOrder = 1;
    scene.add(particles);

    /* ---------- 은하 그림판 (실제 사진처럼 보이게 픽셀 단위로 그린 아틀라스) ---------- */
    function makeAtlas() {
      const C = CFG.atlasCell || 320, W = C * 4, Hh = C * 4;
      const cvs = document.createElement('canvas'); cvs.width = W; cvs.height = Hh;
      const ctx = cvs.getContext('2d');
      const img = ctx.createImageData(W, Hh); const px = img.data;
      const tone = v => Math.round(255 * (1 - Math.exp(-v * 1.7)));
      const sersic = (r, re, Ie) => Ie * Math.exp(-7.67 * (Math.pow(r / re + 1e-4, 0.25) - 1));
      // 나선 은하 한 장 (P: 팔 개수·감김·먼지 등). 좌표 x,y는 -1~1
      function spiral(P, x, y, cell) {
        const r = Math.hypot(x, y) + 1e-4, th = Math.atan2(y, x);
        const n = fbm2(x * 2.2 + cell * 7, y * 2.2 + 3, 3) - 0.5;
        const ph = P.m * (th - Math.log(Math.max(r, P.r0 * 0.5) / P.r0) / P.tp) + n * P.noise * 2.2;
        const inner = smooth(P.r0 * 0.6, P.r0 * 1.4, r);
        const arm = Math.pow(0.5 + 0.5 * Math.cos(ph), P.sharp) * inner;
        const lane = Math.pow(0.5 + 0.5 * Math.cos(ph + 0.8), P.sharp * 3) * inner;
        const disk = Math.exp(-r / P.h) * (1 - smooth(0.68, 0.95, r));
        const clump = 0.55 + 0.9 * fbm2(x * 7 + cell, y * 7, 3);
        const knots = Math.pow(fbm2(x * 13 + 1 + cell, y * 13 + 5, 3), 6) * 14 * arm * disk;
        const dust = Math.max(0, 1 - P.dust * lane * smooth(0.04, 0.22, r) * (1 - smooth(0.55, 0.9, r)) * (0.7 + 0.6 * fbm2(x * 12, y * 12 + cell, 2)));
        const d0 = disk * 0.5, a0 = disk * arm * 1.7 * clump;
        let cr = (d0 * 0.95 + a0 * 0.6 + knots) * dust, cg = (d0 * 0.86 + a0 * 0.74 + knots * 0.42) * dust, cb = (d0 * 0.76 + a0 * 1.0 + knots * 0.62) * dust * 0.97;
        let w = P.bb * Math.exp(-Math.pow(r / P.bulge, 0.9) * 2.3);
        if (P.bar) w += 0.9 * Math.exp(-Math.pow(Math.abs(x) / P.bar, 3) - Math.pow(y / 0.05, 2)) * (0.6 + 0.4 * dust);
        return [cr + w, cg + w * 0.84, cb + w * 0.6];
      }
      function pix(cell, x, y) {
        const r = Math.hypot(x, y) + 1e-4;
        if (SP[cell]) return spiral(SP[cell], x, y, cell);
        switch (cell) {
          case 3: case 4: { // 타원 은하 E0 / E4
            const q = cell === 3 ? 0.95 : 0.6, rr = Math.hypot(x, y / q);
            const I = sersic(rr, cell === 3 ? 0.22 : 0.2, 0.26) * (1 - smooth(0.7, 0.98, rr)), k = smooth(0, 0.5, rr);
            let c = [I, I * (0.88 - 0.12 * k), I * (0.7 - 0.18 * k)];
            if (vn2(x * 60 + cell * 9, y * 60) > 0.985 && rr < 0.8) c = [c[0] + 0.25, c[1] + 0.22, c[2] + 0.18];
            return c;
          }
          case 5: { // 렌즈형 S0
            const b = Math.min(3, sersic(r, 0.11, 0.009)), d = 0.75 * Math.exp(-r / 0.2) * (1 - smooth(0.6, 0.92, r));
            const v = (b + d) * (1 - 0.35 * Math.exp(-Math.pow((r - 0.34) / 0.03, 2))); return [v, v * 0.86, v * 0.68];
          }
          case 6: { // 불규칙
            const f = Math.pow(fbm2(x * 2.2 + 11, y * 2.2 + 4, 5), 2.0) * 2.6 * Math.exp(-r * r * 5.5);
            const kn = Math.pow(fbm2(x * 9 + 2, y * 9 + 8, 3), 7) * 22 * Math.exp(-r * r * 6);
            return [f * 0.7 + kn, f * 0.82 + kn * 0.45, f + kn * 0.65];
          }
          case 8: { // 옆에서 본 나선 은하 (먼지 띠)
            const disk = Math.exp(-Math.abs(x) / 0.28) * Math.exp(-Math.abs(y) / 0.06) * (1 - smooth(0.75, 0.95, Math.abs(x)));
            const bul = sersic(Math.hypot(x, y / 0.62), 0.09, 0.09);
            const lane = 1 - 0.88 * Math.exp(-Math.pow((y - 0.006) / 0.022, 2)) * smooth(0.95, 0.4, Math.abs(x)) * (0.75 + 0.5 * fbm2(x * 20, y * 40, 2));
            return [(disk * 1.3 * 0.8 + bul) * lane, (disk * 1.3 * 0.86 + bul * 0.85) * lane, (disk * 1.3 + bul * 0.6) * lane];
          }
          case 9: { // 솜브레로형: 큰 팽대부 + 앞을 가로지르는 먼지 고리
            const bul = sersic(Math.hypot(x, y / 0.7), 0.17, 0.55) * (1 - smooth(0.62, 0.92, r)) + 0.35 * Math.exp(-Math.pow(Math.hypot(x / 0.75, y / 0.4) / 0.45, 2));
            const e = Math.hypot(x / 0.8, y / 0.15);
            const ring = 0.38 * Math.exp(-Math.pow((e - 0.82) / 0.1, 2));
            const front = y < 0.01 ? 1 : 0.25;
            const dust = 1 - 0.9 * Math.exp(-Math.pow((e - 0.72) / 0.09, 2)) * front * smooth(0.95, 0.5, Math.abs(x) / 0.8);
            const v = bul * dust + ring; return [v, v * 0.85, v * 0.66];
          }
          case 10: { // 고리 은하 (호그 천체형)
            const core = sersic(r, 0.07, 0.12);
            const ring = 0.9 * Math.exp(-Math.pow((r - 0.6) / 0.06, 2)) * (0.6 + 0.8 * fbm2(x * 9, y * 9, 3));
            const kn = Math.pow(fbm2(x * 16 + 3, y * 16, 2), 6) * 14 * Math.exp(-Math.pow((r - 0.6) / 0.07, 2));
            return [core + ring * 0.62 + kn, core * 0.85 + ring * 0.75 + kn * 0.45, core * 0.6 + ring + kn * 0.65];
          }
          case 11: { // 충돌·상호작용 은하 (소용돌이 은하와 동반 은하)
            const s = spiral(SP[0], (x + 0.2) / 0.72, (y - 0.15) / 0.72, 11);
            const cx = x - 0.5, cy = y + 0.45, comp = sersic(Math.hypot(cx, cy / 0.8), 0.07, 0.14);
            const t = clamp01((x + 0.05) / 0.55), by = -0.1 - 0.35 * t * t + 0.05 * Math.sin(t * 3);
            const bridge = 0.45 * Math.exp(-Math.pow((y - by) / 0.04, 2)) * smooth(-0.1, 0.1, x) * (1 - smooth(0.45, 0.55, x)) * (0.5 + fbm2(x * 10, y * 10, 2));
            return [s[0] + comp + bridge * 0.65, s[1] + comp * 0.84 + bridge * 0.76, s[2] + comp * 0.6 + bridge];
          }
          case 12: { // 마젤란형 막대 불규칙 은하 (대마젤란 은하): 치우친 막대 + 넓고 흐린 원반 + 짧은 팔 하나
            const xr = x * 0.94 - y * 0.34, yr = x * 0.34 + y * 0.94;
            const bar = Math.exp(-Math.pow((xr + 0.1) / 0.3, 2) - Math.pow(yr / 0.075, 2));
            const disk = Math.exp(-Math.pow(Math.hypot(x * 0.9, y) / 0.5, 2)) * (0.5 + 0.7 * fbm2(x * 4 + 3, y * 4, 4));
            const ang = Math.atan2(yr - 0.05, xr + 0.1), rr = Math.hypot(xr + 0.1, yr - 0.05);
            const arm = Math.exp(-Math.pow((rr - 0.32) / 0.07, 2)) * smooth(0.2, 1.3, ang) * (1 - smooth(2.2, 2.9, ang));
            const f = (bar * 1.3 + disk * 0.55 + arm * 0.6) * (0.6 + 0.8 * fbm2(x * 7, y * 7, 3));
            const kn = Math.pow(fbm2(x * 12 + 7, y * 12, 2), 6) * 14 * (bar * 0.5 + arm + disk * 0.3);
            const tar = 1.2 * Math.exp(-(Math.pow(x - 0.28, 2) + Math.pow(y - 0.12, 2)) / 0.004); // 타란툴라 성운 자리
            return [f * 0.85 + kn + tar, f * 0.85 + kn * 0.45 + tar * 0.35, f + kn * 0.65 + tar * 0.6];
          }
          case 13: { // 왜소 타원(구형) 은하: 희미하고 별 하나하나가 보임
            const I = 0.35 * Math.exp(-Math.pow(r / 0.42, 1.6)) * (1 - smooth(0.75, 0.98, r));
            const st = vn2(x * 90, y * 90) > 0.93 ? 0.5 * Math.exp(-r * 2) : 0;
            return [I + st, (I + st) * 0.9, (I + st) * 0.76];
          }
          case 14: { // 은하단 중심의 거대 타원 은하 (cD) + 주변 작은 은하
            let v = sersic(r, 0.12, 0.3) + 0.25 * Math.exp(-r / 0.35) * (1 - smooth(0.8, 0.98, r));
            const sats = [[0.42, 0.3, 0.03], [-0.5, 0.15, 0.025], [0.15, -0.55, 0.035], [-0.3, -0.4, 0.02], [0.6, -0.2, 0.02]];
            for (const [a, b, s] of sats) v += 0.9 * Math.exp(-(Math.pow(x - a, 2) + Math.pow(y - b, 2)) / (s * s));
            if (vn2(x * 70 + 5, y * 70) > 0.988 && r < 0.85) v += 0.3;
            return [v, v * 0.84, v * 0.62];
          }
          case 15: { // 폭발적 별 탄생 은하 (시가 은하형): 푸른 원반 + 붉은 수소 바람
            const disk = Math.exp(-Math.abs(x) / 0.28) * Math.exp(-Math.abs(y) / 0.07) * (1 - smooth(0.7, 0.95, Math.abs(x))) * (0.5 + fbm2(x * 8, y * 14, 3));
            const dust = 1 - 0.75 * Math.pow(fbm2(x * 7 + 4, y * 12, 3), 3) * 2.2 * Math.exp(-Math.abs(y) / 0.05);
            const wind = 0.32 * Math.exp(-Math.pow(x / (0.08 + Math.abs(y) * 0.45), 2)) * smooth(0.04, 0.12, Math.abs(y)) * (1 - smooth(0.4, 0.85, Math.abs(y))) * Math.pow(fbm2(x * 18, y * 6, 3), 2) * 2.5;
            const core = 0.6 * Math.exp(-r * r / 0.004);
            return [(disk * 1.5 + core) * dust + wind, (disk * 1.55 + core * 0.9) * dust + wind * 0.18, (disk * 1.6 + core * 0.8) * dust + wind * 0.25];
          }
        }
        return [0, 0, 0];
      }
      for (let cell = 0; cell < 16; cell++) {
        const ox = (cell % 4) * C, oy = Math.floor(cell / 4) * C;
        for (let py = 0; py < C; py++) for (let qx = 0; qx < C; qx++) {
          const x = (qx + 0.5) / C * 2 - 1, y = 1 - (py + 0.5) / C * 2;
          const c = pix(cell, x, y);
          const edge = 1 - smooth(0.88, 1.0, Math.hypot(x, y));
          const o = ((oy + py) * W + ox + qx) * 4;
          px[o] = tone(c[0] * edge); px[o + 1] = tone(c[1] * edge); px[o + 2] = tone(c[2] * edge); px[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cvs);
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
      return tex;
    }

    const sprGeo = new THREE.InstancedBufferGeometry();
    { const pl = new THREE.PlaneGeometry(1, 1); sprGeo.index = pl.index; sprGeo.setAttribute('position', pl.attributes.position); sprGeo.setAttribute('uv', pl.attributes.uv); }
    const iGal = new Float32Array(GAL_N * 4), iAxis = new Float32Array(GAL_N * 3), iInfo = new Float32Array(GAL_N * 4), iTint = new Float32Array(GAL_N * 4);
    galaxies.forEach((g, i) => {
      iGal.set([g.pos.x, g.pos.y, g.pos.z, g.spin], i * 4);
      iAxis.set([g.axis.x, g.axis.y, g.axis.z], i * 3);
      iInfo.set([g.radius * SIZE_K * (g.bill ? 0.85 : 1), g.atlas, g.bill, g.rot0], i * 4);
      iTint.set([...g.tint, g.quasar], i * 4);
    });
    sprGeo.setAttribute('iGal', new THREE.InstancedBufferAttribute(iGal, 4));
    sprGeo.setAttribute('iAxis', new THREE.InstancedBufferAttribute(iAxis, 3));
    sprGeo.setAttribute('iInfo', new THREE.InstancedBufferAttribute(iInfo, 4));
    sprGeo.setAttribute('iTint', new THREE.InstancedBufferAttribute(iTint, 4));
    sprGeo.instanceCount = GAL_N;

    const sprMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: null }, uExp: { value: 0 }, uBase: { value: BASE }, uT: { value: 0 }, uFade: { value: 0 }, uLocalScale: { value: 1 }, uQuasar: { value: 0 }, uScatter: { value: 0 }, uTint: { value: new V3(1, 1, 1) }, uAdd: { value: new V3() }, uVoid: { value: 0 }, uBright: { value: CFG.sprite || 1 }, uHome: { value: new V3() }, uHorizon: { value: 1e9 }, uVoidC: { value: new V3() } },
      vertexShader: `
        attribute vec4 iGal; attribute vec3 iAxis; attribute vec4 iInfo; attribute vec4 iTint;
        uniform float uExp,uBase,uT,uFade,uLocalScale,uScatter,uQuasar,uVoid,uHorizon; uniform vec3 uTint, uHome, uVoidC;
        varying vec2 vUv; varying vec2 vL; varying vec3 vTint; varying float vA; varying float vQ;
        ${GLSL_COMMON}
        void main(){
          vec3 center = iGal.xyz*uExp*uBase + h3(iGal.x*517.0+iGal.y*91.0)*uScatter;
          float size = iInfo.x*uLocalScale;
          vec3 right, up;
          if(iInfo.z > 0.5){
            vec3 cr = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
            vec3 cu = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
            float a = iInfo.w; right = cr*cos(a)+cu*sin(a); up = -cr*sin(a)+cu*cos(a);
          } else {
            vec3 n = iAxis; vec3 t = normalize(cross(n, abs(n.y)<0.99 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0))); vec3 b = cross(n,t);
            float a = iInfo.w + iGal.w*uT; right = t*cos(a)+b*sin(a); up = cross(n,right);
          }
          vec3 wp = center + (right*position.x + up*position.y)*size;
          gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.0);
          float camD = length(cameraPosition - center);
          vA = uFade*smoothstep(size*0.12, size*0.8, camD);
          if(uVoid > 0.0 && distance(center, uVoidC) < uVoid) vA = 0.0;
          vA *= 1.0 - smoothstep(uHorizon*0.8, uHorizon, distance(center, uHome));
          float cell = iInfo.y;
          vUv = vec2((mod(cell,4.0)+uv.x)/4.0, (uv.y + 3.0 - floor(cell/4.0))/4.0);
          vL = uv-0.5; vTint = iTint.rgb*uTint; vQ = iTint.a*uQuasar*smoothstep(size*0.5, size*3.0, camD);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform vec3 uAdd; uniform float uBright;
        varying vec2 vUv; varying vec2 vL; varying vec3 vTint; varying float vA; varying float vQ;
        void main(){
          vec3 tx = texture2D(uMap, vUv).rgb;
          float lum = max(tx.r, max(tx.g, tx.b));
          vec3 c = tx*vTint*uBright + uAdd*lum;
          float q = vQ*exp(-dot(vL,vL)*900.0)*3.0;
          c += vec3(0.75,0.85,1.0)*q;
          gl_FragColor = vec4(c*vA, 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
    });
    const sprites = new THREE.Mesh(sprGeo, sprMat);
    sprites.frustumCulled = false; sprites.renderOrder = 2;
    scene.add(sprites);

    /* ---------- 초대질량 블랙홀 (중력 렌즈를 광선 추적으로 계산) ---------- */
    const RS = 0.05, R0 = 30.0; // 슈바르츠실트 반지름(월드 단위), 계산 구 반지름(Rs 단위)
    const bhN = new V3(0, 1, 0); const [bhT, bhB] = basisOf(bhN);
    const bhRot = new THREE.Matrix3().set(bhT.x, bhT.y, bhT.z, bhN.x, bhN.y, bhN.z, bhB.x, bhB.y, bhB.z);
    const bhMat = new THREE.ShaderMaterial({
      uniforms: { uCenter: { value: new V3() }, uSize: { value: 1 }, uFull: { value: 0 }, uTan: { value: new THREE.Vector2(1, 1) }, uOff: { value: CFG.viewOffset || 0 }, uRot: { value: bhRot }, uRs: { value: RS }, uTime: { value: 0 }, uOpacity: { value: 0 }, uBright: { value: CFG.bhBright || 1.6 } },
      vertexShader: `
        uniform vec3 uCenter; uniform float uSize, uFull; uniform vec2 uTan; uniform float uOff; varying vec3 vD;
        void main(){
          vec3 cr = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
          vec3 cu = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 cf = -vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
          if(uFull > 0.5){ vec2 ndc = position.xy*2.0; gl_Position = vec4(ndc, 0.0, 1.0); vD = cf + cr*ndc.x*uTan.x + cu*(ndc.y - 2.0*uOff)*uTan.y; }
          else {
            vec3 off = (cr*position.x + cu*position.y)*2.0*uSize;
            vD = (uCenter - cameraPosition) + off;
            gl_Position = projectionMatrix*viewMatrix*vec4(uCenter + off, 1.0);
          }
        }`,
      fragmentShader: `
        uniform vec3 uCenter; uniform mat3 uRot; uniform float uRs, uTime, uOpacity, uBright; varying vec3 vD;
        float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        vec4 disk(vec3 q, vec3 dir){
          float r = length(q.xz);
          float a = atan(q.z, q.x) - uTime*7.0/pow(r,1.5);
          vec3 s = vec3(cos(a), sin(a), 0.0);
          float n = 0.45*noise(vec3(s.xy*3.0, r*1.6)) + 0.35*noise(vec3(s.xy*7.0, r*3.4)) + 0.2*noise(vec3(s.xy*14.0, r*7.0));
          float arms = 0.5+0.5*sin(atan(s.y,s.x)*2.0 + log(r)*4.0);
          n = clamp(n*0.8 + arms*0.25, 0.0, 1.0);
          float prof = smoothstep(2.4, 3.1, r)*(1.0-smoothstep(8.0, 12.5, r))*pow(3.0/r, 1.6);
          vec3 vdir = normalize(vec3(-q.z, 0.0, q.x));
          float beta = sqrt(0.5/r), gam = 1.0/sqrt(1.0-beta*beta);
          float dop = 1.0/(gam*(1.0-beta*dot(vdir, -dir)));
          float g = dop*sqrt(max(0.0, 1.0-1.0/r));
          float spots = 0.0;
          for(int k=0;k<4;k++){ float rk = 3.8 + float(k)*1.9; float ak = uTime*7.0/pow(rk,1.5) + float(k)*1.7; vec2 c = vec2(cos(ak), sin(ak))*rk; vec2 dd = q.xz - c; spots += exp(-dot(dd,dd)/(0.35+0.08*float(k)))*(1.4-0.2*float(k)); }
          float I = prof*pow(g, 3.5)*(0.15+1.5*n*n) + pow(g,3.5)*spots*1.3*smoothstep(2.4,3.1,r);
          float temp = pow(3.0/r, 0.75)*g;
          vec3 col = mix(vec3(1.0,0.28,0.04), vec3(1.0,0.78,0.45), clamp(temp,0.0,1.0));
          col = mix(col, vec3(0.82,0.9,1.0), clamp(temp-1.0, 0.0, 1.0));
          return vec4(col*I*uBright, clamp(prof*(0.55+0.5*n)*1.2, 0.0, 0.95));
        }
        void main(){
          vec3 ro = uRot*(cameraPosition-uCenter)/uRs;
          vec3 rd = normalize(uRot*vD);
          float b = dot(ro,rd), c = dot(ro,ro)-R0SQ, h = b*b-c;
          if(h < 0.0) discard;
          float t0 = max(0.0, -b-sqrt(h));
          vec3 p = ro+rd*t0, v = rd;
          vec3 cp = cross(p,v); float h2 = dot(cp,cp);
          vec3 col = vec3(0.0); float al = 0.0; bool hit = false;
          for(int i=0;i<170;i++){
            float r = length(p);
            float dt = clamp(0.09*(r-0.8), 0.015, 0.9);
            v += -1.5*h2*p/pow(r,5.0)*dt;
            vec3 pn = p + normalize(v)*dt;
            if(p.y*pn.y < 0.0){
              vec3 q = mix(p, pn, p.y/(p.y-pn.y));
              float rq = length(q.xz);
              if(rq > 2.3 && rq < 13.0){ vec4 d = disk(q, normalize(v)); col += (1.0-al)*d.rgb; al += (1.0-al)*d.a; }
            }
            p = pn;
            if(length(p) < 1.0){ hit = true; break; }
            if(length(p) > R0+1.0 && dot(p,v) > 0.0) break;
            if(al > 0.985) break;
          }
          if(hit) al = 1.0;
          gl_FragColor = vec4(col*uOpacity, al*uOpacity);
        }`.replace('R0SQ', (R0 * R0).toFixed(1) + '').replace(/R0\+1\.0/g, (R0 + 1).toFixed(1)),
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    });
    ZOOMS.home = { min: 900, max: 9000 };
    ZOOMS.galaxy = { min: home.radius * 1.0, max: home.radius * 10 };
    ZOOMS.bh = { min: RS * 12, max: RS * 120 };
    setZoomMode('home'); controls.syncFromCamera(); controls.update(0);
    const bhMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bhMat);
    bhMesh.frustumCulled = false; bhMesh.renderOrder = 10; bhMesh.visible = false;
    scene.add(bhMesh);

    /* ---------- 관측 가능 우주 경계 + 우주배경복사 (플랑크 위성 지도 색) ---------- */
    const obsGroup = new THREE.Group();
    const obsGeo = new THREE.IcosahedronGeometry(1, 4);
    const obsWire = new THREE.MeshBasicMaterial({ color: 0x9fc3ff, wireframe: true, transparent: true, opacity: 0.05, fog: false, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    obsGroup.add(new THREE.Mesh(obsGeo, obsWire));
    // 경계 테두리: 가장자리만 또렷하게 빛나고 가운데는 비쳐 보임
    const rimMat = new THREE.ShaderMaterial({
      uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(CFG.rimColor || 0xbfd4ff) }, uPow: { value: CFG.rimPow || 5 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uOp, uPow; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0-abs(dot(normalize(vN), normalize(vV))); float a = pow(f, uPow)*uOp + smoothstep(0.985, 1.0, f)*uOp*0.8; gl_FragColor = vec4(uCol*a, 1.0); }`,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.FrontSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
    });
    const rimMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), rimMat); rimMesh.renderOrder = 3;
    const waveMat = rimMat.clone(); waveMat.uniforms = { uOp: { value: 0 }, uCol: { value: new THREE.Color(0xdfe8ff) }, uPow: { value: 2.5 } };
    const waveMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), waveMat); waveMesh.renderOrder = 4; waveMesh.visible = false;
    scene.add(waveMesh);
    obsGroup.add(rimMesh);
    scene.add(obsGroup);

    function makeCMB() {
      const W = 1024, H = 512, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
      const ctx = cvs.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
      const stops = [[-1, [0, 0, 120]], [-0.55, [20, 90, 230]], [-0.2, [120, 190, 255]], [0, [250, 245, 225]], [0.2, [255, 190, 90]], [0.55, [235, 90, 30]], [1, [150, 10, 20]]];
      const cmap = v => { for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i]; const k = (v - a) / (b - a); return ca.map((c, j) => c + (cb[j] - c) * k); } return stops[stops.length - 1][1]; };
      for (let y = 0; y < H; y++) {
        const th = (y + 0.5) / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
        for (let x = 0; x < W; x++) {
          const ph = (x + 0.5) / W * Math.PI * 2;
          const X = st * Math.cos(ph) * 9, Y = ct * 9, Z = st * Math.sin(ph) * 9;
          let s = 0, a = 0.5, f = 1;
          for (let o = 0; o < 4; o++) { s += a * vn3(X * f + 31, Y * f, Z * f); a *= 0.55; f *= 2.1; }
          const v = Math.max(-1, Math.min(1, (s / 0.92 - 0.5) * 3.4));
          const c = cmap(v), o = (y * W + x) * 4;
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return new THREE.CanvasTexture(cvs);
    }
    const cmbMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
    const cmbMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), cmbMat);
    cmbMesh.visible = false; scene.add(cmbMesh);

    const gridGroup = new THREE.Group(); gridGroup.visible = false;
    { const gs = 12000, gd = 120; const mk = () => { const g = new THREE.GridHelper(gs, gd, 0x3b82f6, 0x1e293b); g.material.transparent = true; g.material.opacity = 0.55; return g; };
      gridGroup.add(mk()); const g2 = mk(); g2.rotation.x = Math.PI / 2; gridGroup.add(g2); const g3 = mk(); g3.rotation.z = Math.PI / 2; gridGroup.add(g3); }
    scene.add(gridGroup);
    const GRID_CELL = 100;

    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
    const centerGlow = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), glowMat);
    scene.add(centerGlow);

    /* ---------- 상태 ---------- */
    let isPlaying = false, currentTime = 0, sliderS = 0;
    let activeDoom = null, doomProg = 0, hasShownModal = false;
    let lastState = { radius: 0, exp: 0 };
    const S = { t: 0 };

    const el = id => $(id);
    const setHTML = (id, h) => { const e = el(id); if (e && e.innerHTML !== h) e.innerHTML = h; };
    const setText = (id, h) => { const e = el(id); if (e && e.textContent !== h) e.textContent = h; };
    const timeSlider = el('time-slider');
    const playBtn = el('play-btn');
    const setPlayIcon = p => { const a = el('icon-play'), b = el('icon-pause'); if (a) a.style.display = p ? 'none' : 'block'; if (b) b.style.display = p ? 'block' : 'none'; if (playBtn) playBtn.setAttribute('aria-label', p ? '일시정지' : '재생'); };
    const cmbToggle = el('cmb-toggle'), gridToggle = el('grid-toggle'), graphToggle = el('graph-toggle'), graphPanel = el('graph-panel');

    const DOOMS = {
      freeze: { name: '빅 프리즈', en: 'Big Freeze', cls: 'freeze', info: '별들이 하나둘 빛을 잃고 우주가 점점 차갑게 식어 갑니다.', a: '우주가 끝없이 팽창하며 별들이 하나둘 꺼져 갑니다.', b: '열적 죽음: 절대 영도에 가까운 어둠만 남았습니다.', temp: ['0 K에 가까워짐', '열적 죽음'], size: ['끝없이 팽창', '엔트로피 최대'] },
      rip: { name: '빅 립', en: 'Big Rip', cls: 'rip', info: '암흑 에너지가 점점 강해져 시공간을 갈기갈기 찢어 버립니다.', a: '암흑 에너지가 은하와 별을 서로 떼어 놓고 있습니다.', b: '마지막에는 원자까지 찢어지며 모든 구조가 사라집니다.', temp: ['측정 불가', '시공간 찢어짐'], size: ['분해됨', '원자 단위 붕괴'] },
      crunch: { name: '빅 크런치', en: 'Big Crunch', cls: 'crunch', info: '팽창이 멈추고 거꾸로 수축해 뜨거운 한 점으로 모입니다.', a: '팽창이 거꾸로 바뀌어 모든 물질이 빠르게 모이고 있습니다.', b: '특이점 도달: 엄청나게 뜨거운 한 점으로 압축됩니다.', temp: ['한없이 뜨거워짐', '초고온 압축'], size: ['0에 가까워짐', '특이점'] },
      bounce: { name: '빅 바운스', en: 'Big Bounce', cls: 'bounce', info: '모든 것이 수축한 뒤 그 반동으로 새로운 빅뱅이 일어납니다.', a: '우주가 한계까지 수축하며 한 점을 향해 붕괴합니다.', b: '수축의 반동으로 두 번째 빅뱅이 시작됩니다!', temp: ['재점화', '새로운 빅뱅'], size: ['다시 팽창', '끝없는 순환'] },
      slurp: { name: '빅 슬러프', en: 'Big Slurp', cls: 'slurp', info: '진공 붕괴 거품이 퍼지며 물리 법칙 자체가 바뀌어 버립니다.', a: '우주 어딘가에서 진공이 붕괴해 거품이 생겼습니다.', b: '거품이 빛의 속도로 퍼지며 그 안의 모든 것을 지워 버립니다.', temp: ['의미 없음', '물리 법칙 변화'], size: ['지워짐', '우주 소멸'] }
    };

    let structOn = false, structK = 0, lastFx = null;
    const btnWeb = el('btn-web');
    function setStruct(on) { structOn = on; if (btnWeb) { btnWeb.classList.toggle('on', on); btnWeb.setAttribute('aria-pressed', on); } if (on) showFocus('web'); else { const c = el('focus-card'); if (c && c.dataset.kind === 'web') c.classList.add('hidden'); } }
    const T_INF = 2e-5, R_INF = 0.11, E_INF = 4; // 급팽창: 아주 짧은 순간에 지수적으로 부풂 (보기 쉽게 늘인 시간)
    function expBase(t) {
      if (t <= 0) return 0;
      if (t < T_INF) return R_INF * (Math.exp(E_INF * t / T_INF) - 1) / (Math.exp(E_INF) - 1);
      if (t < 0.05) return R_INF + (0.2 - R_INF) * Math.pow((t - T_INF) / (0.05 - T_INF), 0.6);
      return 0.2 + Math.pow((t - 0.05) / (MAX_T - 0.05), 0.65) * 0.8;
    }

    /* ---------- 통계 그래프 (SVG로 직접 그림) ---------- */
    const chartSvg = el('stats-chart');
    function drawChart() {
      if (!chartSvg || !graphPanel || graphPanel.classList.contains('hidden') || !chartSvg.clientWidth) return;
      const W = chartSvg.clientWidth, H = chartSvg.clientHeight, L = 8, Rr = 8, T = 10, B = 22;
      const X = t => L + t / MAX_T * (W - L - Rr), Y = v => T + (1 - v / 100) * (H - T - B);
      let p1 = '', p2 = '';
      for (let t = 0; t <= MAX_T + 0.01; t += 1) { p1 += (t ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(sfr(t) / SFR_MAX * 100).toFixed(1); p2 += (t ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(scaleA(t) * 100).toFixed(1); }
      const ticks = [0, 30, 60, 90, 120].map(t => `<text x="${X(t)}" y="${H - 6}" class="ct">${t}</text>`).join('');
      const tx = X(Math.min(currentTime, MAX_T));
      chartSvg.innerHTML = `<line x1="${L}" x2="${W - Rr}" y1="${H - B}" y2="${H - B}" class="cax"/>${ticks}
        <path d="${p2}" class="cl2"/><path d="${p1}" class="cl1"/>
        <line x1="${tx}" x2="${tx}" y1="${T - 4}" y2="${H - B}" class="cnow"/>`;
    }
    if (chartSvg) { const ro = new ResizeObserver(drawChart); ro.observe(chartSvg); }

    /* ---------- 우주의 끝: 이론에 따라 단계별로 보여 주기 ---------- */
    const DOOM_STAGES = {
      freeze: [
        [0, '팽창이 계속 빨라지며 먼 은하들이 시야 밖으로 사라져요', '약 1,000억 년 뒤', 'home'],
        [0.2, '가스가 바닥나 새 별이 더 이상 태어나지 않아요', '약 1조~100조 년 뒤', 'local'],
        [0.4, '마지막 별까지 꺼지고 은하가 어두워져요', '약 100조 년 뒤', 'galaxy'],
        [0.58, '빛나는 별은 없고 블랙홀만 남은 시대예요', '약 10⁴⁰년 뒤', 'bh'],
        [0.76, '블랙홀마저 호킹 복사로 아주 천천히 증발해요', '약 10¹⁰⁰년 뒤', null],
        [0.92, '열적 죽음: 아무 일도 일어나지 않는 차가운 어둠만 남아요', '그 뒤 영원히', null]],
      rip: [
        [0, '암흑 에너지가 점점 강해져 팽창이 폭주해요', '종말 약 10억 년 전', 'home'],
        [0.18, '은하단이 흩어지고 다른 은하들이 시야에서 사라져요', '종말 약 2억 년 전', 'local'],
        [0.36, '우리 은하가 찢어져 별들이 흩어져요', '종말 약 6천만 년 전', 'galaxy'],
        [0.58, '태양계가 풀려나 행성들이 태양에서 떨어져 나가요', '종말 약 3개월 전', 'solar'],
        [0.8, '별과 지구가 터져요', '종말 약 30분 전', null],
        [0.92, '원자까지 찢어지며 시공간이 끝나요', '종말 10⁻¹⁹초 전', null]],
      crunch: [
        [0, '팽창이 점점 느려지다가 멈춰요', '먼 미래 (중력이 이길 때)', 'home'],
        [0.18, '우주가 거꾸로 수축하기 시작해요', '수축 시작', null],
        [0.38, '은하들이 서로 다가와 부딪히고 합쳐져요', '은하 충돌', null],
        [0.58, '우주배경복사가 뜨거워져 밤하늘 전체가 별보다 밝게 빛나요', '하늘이 별 표면보다 뜨거워짐', null],
        [0.8, '별이 녹아 버리고 원자도 부서져요', '수백만~수십억 도', null],
        [0.93, '모든 것이 한 점으로 모여요 (특이점)', '끝', null]],
      bounce: [
        [0, '빅 크런치처럼 우주가 수축해요', '수축', 'home'],
        [0.25, '점점 뜨거워지며 한 점을 향해 모여요', '아주 뜨겁고 빽빽해짐', null],
        [0.45, '가장 작아진 순간, 무너지지 않고 튕겨 나와요 (바운스)', '되튀는 순간', null],
        [0.55, '새로운 빅뱅: 뜨거운 우주가 다시 팽창해요', '새 우주의 시작', null],
        [0.78, '새 우주가 식으면서 원자와 별의 씨앗이 생겨요', '새 우주의 역사가 다시 시작', null]],
      slurp: [
        [0, '우주 어딘가에서 우연히 진공 붕괴 거품이 생겨요', '언제 어디서 생길지 아무도 몰라요', 'home'],
        [0.14, '거품이 거의 빛의 속도로 커지며 닿는 모든 것을 바꿔요', '거품 확장', null],
        [0.55, '거품 벽이 다가와요. 빛과 같은 속도라 미리 볼 수 없어요', '경고 없이 다가옴', 'galaxy'],
        [0.8, '우리 은하가 거품에 삼켜져요', '거품 도착', null],
        [0.9, '거품 안은 물리 법칙이 달라져 원자가 존재할 수 없어요', '새로운 진공', null]]
    };
    const stageOf = (type, p) => { const st = DOOM_STAGES[type]; let k = 0; for (let i = 0; i < st.length; i++) if (p >= st[i][0]) k = i; return k; };
    // 진공 붕괴 거품 중심: 우리 은하에서 멀리 떨어진 아무 곳
    const VOID_C = (() => { let best = null, bd = 0; for (let k = 0; k < 40; k++) { const c = randDir().multiplyScalar(0.3 + R() * 0.5); const d = c.distanceTo(home.pos); if (d > bd && d < 0.95) { bd = d; best = c; } } return best; })();
    function doomFx(type, p) {
      const f = { exp: 1, form: 1, glow: 1, hotMix: 0, hot: [1, 0.85, 0.6], tint: [1, 1, 1], add: [0, 0, 0], sizeMul: 1, scatter: 0, localScale: 1, voidR: 0, gasFade: 1, sprFade: 1, bhOp: 1, horizon: 1e9, cmbOp: 1, cmbHeat: 0, glowS: 0, glowOp: 0, glowCol: 0xffffff, solarRip: 1, flash: 0, wave: 0, rimOp: 1 };
      const hd = () => galCenter(home);
      if (type === 'freeze') {
        f.exp = 1 + 4 * smooth(0, 0.45, p) + 6 * smooth(0.45, 1, p);
        f.horizon = BASE * 3 * (1 - smooth(0, 0.22, p)) + home.radius * 60 * smooth(0, 0.22, p);
        f.gasFade = 1 - smooth(0, 0.25, p);
        const k = smooth(0.2, 0.55, p); f.tint = [1 - 0.25 * k, 1 - 0.65 * k, 1 - 0.85 * k];
        f.glow = 1 - 0.97 * smooth(0.38, 0.6, p); f.sprFade = 1 - smooth(0.3, 0.58, p); f.sizeMul = 1 - 0.5 * smooth(0.4, 0.6, p);
        f.bhOp = 1 - smooth(0.76, 0.92, p); f.cmbOp = 1 - smooth(0, 0.3, p); f.rimOp = 1 - smooth(0.6, 0.9, p);
      } else if (type === 'rip') {
        f.exp = 1 + 40 * Math.pow(p, 3);
        f.horizon = BASE * 3 * (1 - smooth(0.05, 0.36, p)) + home.radius * 4 * smooth(0.05, 0.36, p);
        f.gasFade = 1 - smooth(0.05, 0.3, p);
        const tear = smooth(0.38, 0.6, p); f.localScale = 1 + 5 * tear; f.scatter = Math.pow(tear, 1.5) * home.radius * 3; f.sprFade = 1 - smooth(0.38, 0.52, p);
        f.solarRip = 1 + 9 * smooth(0.62, 0.8, p);
        f.sizeMul = 1 - smooth(0.8, 0.92, p) * 0.7; f.add = [0.4 * smooth(0.8, 0.92, p), 0.3 * smooth(0.8, 0.92, p), 0.6 * smooth(0.8, 0.92, p)];
        if (p > 0.8 && p < 0.93) { const k = (p - 0.8) / 0.12; f.glowPos = mwPoint(SUN_MW[0], SUN_MW[1]); f.glowS = 0.05 + 2.5 * k; f.glowOp = Math.sin(k * Math.PI) * 0.9; f.glowCol = 0xffe2b0; }
        f.flash = smooth(0.9, 0.95, p) * (1 - smooth(0.96, 1, p)); if (p > 0.95) { f.glow = 0; f.sprFade = 0; f.bhOp = 0; }
        f.bhOp *= 1 - smooth(0.36, 0.5, p); f.cmbOp = 1 - smooth(0.1, 0.4, p); f.rimOp = 1 - smooth(0.2, 0.5, p);
      } else if (type === 'crunch' || type === 'bounce') {
        const q = type === 'crunch' ? p : Math.min(1, p / 0.45);
        f.exp = q < 0.18 ? 1 + 0.12 * smooth(0, 0.18, q) : 1.12 * Math.pow(1 - smooth(0.18, 1, q), 1.5) + 0.004;
        const blue = smooth(0.25, 0.7, q); f.add = [0.15 * blue, 0.35 * blue, 0.8 * blue];
        f.sprFade = 1 - smooth(0.42, 0.75, q); f.sizeMul = 1 + 2 * smooth(0.4, 0.9, q);
        f.cmbHeat = smooth(0.4, 0.85, q); f.cmbOp = 1 + 4 * f.cmbHeat;
        f.glow = 1 + 1.5 * smooth(0.6, 0.95, q); f.hotMix = smooth(0.7, 0.95, q); f.hot = [1, 0.9, 0.8];
        f.glowS = f.exp * BASE * 1.1; f.glowOp = smooth(0.75, 0.97, q); f.glowCol = 0xfff4e6;
        f.bhOp = 1 - smooth(0.3, 0.6, q);
        if (type === 'crunch') { if (p > 0.97) { const z = smooth(0.97, 1, p); f.glowS *= 1 - z; f.glowOp *= 1 - z; f.flash = 0; } }
        else if (p >= 0.45) {
          const b = clamp01((p - 0.55) / 0.45), bounce = 1 - smooth(0.45, 0.55, p) * 0 ;
          f.bhOp = 0; f.sprFade = 0; f.add = [0, 0, 0];
          if (p < 0.55) { const k = (p - 0.45) / 0.1; f.exp = 0.004; f.glowS = 30 + 60 * Math.sin(k * Math.PI); f.glowOp = 1; f.flash = 0.6 * Math.sin(k * Math.PI); f.wave = k; f.form = 0; f.hotMix = 1; f.glow = 1.5; f.cmbOp = 0; }
          else { f.form = 0.35 * smooth(0.55, 1, b); f.exp = 0.004 + 0.95 * Math.pow(b, 0.7); f.hotMix = 1 - smooth(0.45, 0.95, b); f.hot = [1, 0.85 - 0.35 * b, 0.6 - 0.45 * b]; f.glow = 1.5 - 0.9 * smooth(0, 0.6, b) + 0.5 * smooth(0.6, 1, b); f.sizeMul = 1 + 1.5 * (1 - b); f.glowS = f.exp * BASE * 0.9; f.glowOp = 0.9 * (1 - smooth(0, 0.5, b)); f.glowCol = 0xffd9a8; f.cmbOp = 0; f.gasFade = 0.4; f.rimOp = smooth(0.3, 1, b); }
        }
      } else if (type === 'slurp') {
        const vc = VOID_C.clone().multiplyScalar(BASE), dh = vc.distanceTo(hd());
        f.voidC = vc; f.voidR = Math.max(0, (p - 0.04) / 0.8) * dh;   // 일정한 속도(빛의 속도)로 커짐 → p≈0.84에 우리 은하 도착
        f.wave = 2; f.bhOp = p > 0.84 ? 0 : 1; f.cmbOp = 1 - smooth(0.85, 1, p);
        f.flash = smooth(0.82, 0.86, p) * (1 - smooth(0.86, 0.95, p)) * 0.5;
      }
      return f;
    }

    /* ---------- 메인 업데이트 ---------- */
    function updateUniverse(t, doom = null, p = 0) {
      const T = doom ? MAX_T : t;
      S.t = T;
      const U = partMat.uniforms, G = sprMat.uniforms;
      const era = eraAt(T);

      // --- 글자 정보 ---
      const sub = el('scenario-subtitle');
      if (doom) {
        const d = DOOMS[doom];
        if (sub) { sub.classList.remove('hidden'); sub.dataset.doom = d.cls; const bp = el('bottom-panel'); sub.style.top = 'auto'; sub.style.bottom = ((bp && bp.offsetParent ? bp.offsetHeight + 26 : 30)) + 'px'; }
        const stg = DOOM_STAGES[doom][stageOf(doom, p)];
        setText('scenario-title', d.name);
        setText('scenario-desc', stg[1]); setText('scenario-time', stg[2]);
        setHTML('info-desc-display', '<b class="doom-tag">' + stg[2] + '</b> ' + stg[1]);
        setHTML('time-display', '<span class="lbl">우주 운명</span> <span class="big">' + d.name + '</span> <span class="unit">' + d.en + '</span>');
        setHTML('temp-display', '<span class="lbl">우주 온도</span> <b>' + d.temp[0] + '</b> <span class="note">' + d.temp[1] + '</span>');
        setHTML('size-display', '<span class="lbl">우주 크기</span> <b>' + d.size[0] + '</b> <span class="note">' + d.size[1] + '</span>');
        setText('era-name', d.name); setText('era-text', stg[1]); setText('z-display', '—');
      } else {
        if (sub) sub.classList.add('hidden');
        let [num, unit] = fmtAge(t);
        if (t > 0 && t < T_INF) { num = '10⁻³⁶~10⁻³²'; unit = '초'; }
        setHTML('info-desc-display', era.text);
        setText('era-name', era.name); setText('era-text', era.text);
        setHTML('time-display', '<span class="lbl">우주 나이</span> <span class="big">' + num + '</span> <span class="unit">' + unit + '</span>');
        let tempH;
        const a = scaleA(t);
        if (t === 0) tempH = '<b>10<sup>32</sup> K</b> <span class="note">상상할 수 없이 뜨거움</span>';
        else if (t < T_REC) tempH = '<b>3,000 K 이상</b> <span class="note">빛나는 플라즈마</span>';
        else { const k = Math.min(3000, 2.725 / a); tempH = '<b>' + (k >= 100 ? Math.round(k).toLocaleString() : k.toFixed(k < 10 ? 2 : 1)) + ' K</b> <span class="note">' + (k > 2.73 ? '우주배경복사 온도' : '지금의 우주배경복사') + '</span>'; }
        setHTML('temp-display', '<span class="lbl">우주 온도</span> ' + tempH);
        let sizeH;
        if (t === 0) sizeH = '<b>한 점</b> <span class="note">크기를 잴 수 없음</span>';
        else { const dd = 930 * a; sizeH = '<b>' + (dd < 1 ? Math.round(dd * 10000).toLocaleString() + '만 광년' : dd.toFixed(dd < 100 ? 1 : 0) + '억 광년') + '</b> <span class="note">지금 보이는 영역의 그때 지름</span>'; }
        setHTML('size-display', '<span class="lbl">우주 크기</span> ' + sizeH);
        setText('z-display', t === 0 ? '∞' : (1 / a - 1 < 0.005 ? '0' : (1 / a - 1 >= 100 ? Math.round(1 / a - 1).toLocaleString() : (1 / a - 1).toFixed(2))));
        document.querySelectorAll('[data-era-t]').forEach(b => b.classList.toggle('on', eraAt(t) === ERAS[+b.dataset.eraIdx]));
      }
      drawChart();

      // --- 팽창 ---
      const eb = expBase(T);
      let exp = eb, form = clamp01((T - 2) / 6);
      let glow = 1, hotMix = 0, hot = [1, 0.85, 0.6];
      if (T < T_REC) { glow = 1.3; hotMix = 1; hot = [1, 0.82, 0.55]; }
      else if (T < 1.0) { const k = smooth(T_REC, 0.06, T); glow = 1.3 - 1.18 * k; hotMix = 1; hot = [1 - 0.45 * k, 0.82 - 0.7 * k, 0.55 - 0.52 * k]; }
      else if (T < 3) { const k = smooth(1, 3, T); glow = 0.12 + 0.88 * k; hotMix = 1 - k; hot = [0.55, 0.12, 0.03]; }
      let sizeMul = 1, tint = [1, 1, 1], add = [0, 0, 0], scatter = 0, localScale = 1, voidR = 0, gasFade = 1;
      let sprFade = smooth(3, 10, T), quasar = Math.exp(-Math.pow((T - 28) / 16, 2)) * (T > 6 ? 1 : 0);
      let bhOp = smooth(5, 10, T);

      let fx = null, horizon = 1e9, voidC = null, sprScatter = 0;
      if (doom) {
        fx = doomFx(doom, p); quasar = 0;
        exp = fx.exp; form = fx.form; glow = fx.glow; hotMix = fx.hotMix; hot = fx.hot; tint = fx.tint; add = fx.add; sizeMul = fx.sizeMul;
        scatter = fx.scatter; localScale = fx.localScale; voidR = fx.voidR; voidC = fx.voidC || null; gasFade = fx.gasFade; sprFade = fx.sprFade; bhOp = fx.bhOp; horizon = fx.horizon;
        lastFx = fx;
      } else lastFx = null;
      const radius = exp * BASE;
      lastState.radius = radius; lastState.exp = exp; lastState.scatter = sprScatter; lastState.gasFade = gasFade; lastState.localScale = localScale;
      U.uExp.value = exp; U.uForm.value = form; U.uT.value = T; U.uSizeMul.value = sizeMul * (CFG.ptScale || 1); U.uGlow.value = glow; U.uHotMix.value = hotMix;
      U.uHot.value.set(...hot); U.uTint.value.set(...tint); U.uAdd.value.set(...add); U.uScatter.value = scatter; U.uLocalScale.value = localScale; U.uVoid.value = voidR; U.uHorizon.value = horizon; U.uHome.value.copy(galCenter(home)); if (voidC) U.uVoidC.value.copy(voidC); U.uGasFade.value = gasFade * (CFG.gasObs + (1 - CFG.gasObs) * structK);
      G.uExp.value = exp; G.uT.value = T; G.uFade.value = sprFade; G.uLocalScale.value = localScale; G.uQuasar.value = quasar; G.uScatter.value = sprScatter; G.uTint.value.set(...tint); G.uAdd.value.set(...add); G.uVoid.value = voidR; G.uHorizon.value = horizon; G.uHome.value.copy(U.uHome.value); if (voidC) G.uVoidC.value.copy(voidC);
      bhMat.uniforms.uOpacity.value = bhOp;

      // --- 관측 우주 경계와 CMB ---
      const showCmb = cmbToggle ? cmbToggle.checked : true;
      if (T > 0 && !(fx && fx.cmbOp <= 0.001 && fx.rimOp <= 0.001)) {
        obsGroup.visible = true;
        obsGroup.scale.setScalar(Math.max(0.001, radius * 1.15));
        obsWire.opacity = (CFG.wire || 0) * Math.min(1, T / 5);
        rimMat.uniforms.uOp.value = (CFG.rim || 0.9) * Math.min(1, T / 3 + 0.2) * (fx ? fx.rimOp : 1);
        cmbMesh.scale.setScalar(Math.max(0.001, radius * 1.14));
        if (showCmb) {
          cmbMesh.visible = true;
          let k = T < T_REC ? 3000 : Math.min(3000, 2.725 / scaleA(T));
          if (fx && fx.cmbHeat > 0) k = 2.725 + Math.pow(fx.cmbHeat, 2) * 3000;
          if (T < T_REC) { cmbMat.map = null; cmbMat.color.setRGB(1, 0.72, 0.42); cmbMat.opacity = 0.5; }
          else {
            cmbMat.map = cmbTex;
            if (k >= 1000) { const h = Math.min(1, (k - 1000) / 2000); cmbMat.color.setRGB(1, 0.55 + 0.4 * h, 0.15 + 0.45 * h); cmbMat.opacity = 0.55 + 0.25 * h; }
            else if (k >= 60) { const h = (k - 60) / 940; cmbMat.color.setRGB(0.5 + 0.5 * h, 0.12 + 0.43 * h, 0.06 + 0.09 * h); cmbMat.opacity = 0.18 + 0.37 * h; }
            else { const c = Math.min(1, k / 60); cmbMat.color.setRGB(0.55 + 0.45 * c, 0.6 - 0.48 * c, 0.65 - 0.59 * c); cmbMat.opacity = (CFG.cmbNow || 0.12) + 0.06 * c; }
          }
          cmbMat.needsUpdate = true;
          if (fx) cmbMat.opacity = Math.min(0.95, cmbMat.opacity * fx.cmbOp); cmbMesh.visible = cmbMat.opacity > 0.002;
        } else cmbMesh.visible = false;
      } else { obsGroup.visible = false; cmbMesh.visible = false; }

      // --- 급팽창 파동 ---
      if (fx && fx.wave === 2 && fx.voidR > 0) { waveMesh.visible = true; waveMesh.position.copy(fx.voidC); waveMesh.scale.setScalar(Math.max(1, fx.voidR)); waveMat.uniforms.uCol.value.setHex(0xaaffff); waveMat.uniforms.uOp.value = 1.8; }
      else if (fx && fx.wave > 0 && fx.wave <= 1) { waveMesh.visible = true; waveMesh.position.set(0, 0, 0); waveMesh.scale.setScalar(20 + fx.wave * 400); waveMat.uniforms.uCol.value.setHex(0xffffff); waveMat.uniforms.uOp.value = 1.6 * (1 - fx.wave); }
      else if (!doom && T > 0 && T < T_INF * 6) { waveMesh.position.set(0, 0, 0); waveMat.uniforms.uCol.value.setHex(0xdfe8ff);
        const k = T / T_INF; waveMesh.visible = true;
        waveMesh.scale.setScalar(Math.max(1, BASE * R_INF * (k < 1 ? (Math.exp(E_INF * k) - 1) / (Math.exp(E_INF) - 1) * 1.5 : 1.5 + (k - 1) * 0.7)));
        waveMat.uniforms.uOp.value = k < 1 ? 1.6 * Math.min(1, k * 3) : 1.6 * Math.max(0, 1 - (k - 1) / 5);
      } else waveMesh.visible = false;

      // --- 격자 축척 ---
      if (T > 0 && !doom) {
        const ly = 930e8 * scaleA(T) / (2 * radius * 1.15) * GRID_CELL;
        setText('grid-info', '1칸 ≈ ' + (ly >= 1e8 ? (ly / 1e8).toFixed(ly >= 1e9 ? 0 : 1) + '억 광년' : ly >= 1e4 ? Math.round(ly / 1e4).toLocaleString() + '만 광년' : Math.round(ly).toLocaleString() + '광년'));
      }

      // --- 중심 빛 ---
      centerGlow.visible = true;
      centerGlow.position.set(0, 0, 0);
      if (fx) { if (fx.glowPos) centerGlow.position.copy(fx.glowPos); centerGlow.visible = fx.glowOp > 0.002; centerGlow.scale.setScalar(Math.max(0.01, fx.glowS)); glowMat.opacity = fx.glowOp; glowMat.color.setHex(fx.glowCol); }
      else if (t > 0 && t < T_INF * 4) {
        const k = t / T_INF;
        centerGlow.scale.setScalar(Math.max(6, radius * (k < 1 ? 0.9 : 0.9 + (k - 1) * 0.05))); glowMat.opacity = k < 1 ? 1 : Math.max(0.35, 1 - (k - 1) * 0.25); glowMat.color.setHex(0xffffff);
      }
      else if (t === 0) { centerGlow.scale.setScalar(14); glowMat.opacity = 1; glowMat.color.setHex(0xffffff); }
      else if (t < 0.05) { const it = 1 - t / 0.05; centerGlow.scale.setScalar(4 + (1 - it) * 46); glowMat.opacity = 0.8 + it * 0.2; glowMat.color.setHex(0xfff2dd); }
      else if (t < 4) { centerGlow.scale.setScalar(50 + t * 40); glowMat.opacity = (1 - (t - 0.05) / 3.95) * 0.3; glowMat.color.setHex(0xff8844); }
      else centerGlow.visible = false;

      { const fl = el('flash'); if (fl) fl.style.opacity = fx ? fx.flash : 0; }
      if (timeSlider && !doom) { const sv = tToS(t); if (Math.abs(+timeSlider.value - sv) > 0.4) timeSlider.value = sv; }
      if (typeof CFG.onUpdate === 'function') CFG.onUpdate({ t: T, doom, p, era });
    }

    function homeCenter() { return galCenter(home); }
    function galCenter(g) {
      const c = g.pos.clone().multiplyScalar(lastState.exp * BASE);
      if (lastState.scatter) { const n = g.pos.x * 517 + g.pos.y * 91; const f = v => { const s = Math.sin(v) * 43758.5453; return s - Math.floor(s) - 0.5; }; c.add(new V3(f(n * 12.9898), f(n * 78.233), f(n * 37.719)).multiplyScalar(lastState.scatter)); }
      return c;
    }

    /* ---------- 카메라 이동 (은하·블랙홀로 날아가기) ---------- */
    let follow = null, tween = null;
    let focusGal = home, bhHost = home;
    function flyTo(kind, dur = 2.6, g, opt) {
      if (kind === 'obj') ZOOMS.obj = { min: opt.dist * 0.3, max: opt.dist * 8 };
      if (kind === 'galaxy') { focusGal = g || home; ZOOMS.galaxy = { min: focusGal.radius * 1.0, max: focusGal.radius * 10 }; }
      const fromTarget = controls.target.clone(), fromOff = camera.position.clone().sub(controls.target);
      let getT, toOff;
      if (kind === 'home') { getT = () => new V3(); toOff = HOME_POS.clone(); follow = null; }
      else if (kind === 'galaxy') { const fg = focusGal; getT = () => galCenter(fg); toOff = fg.axis.clone().multiplyScalar(0.8).add(fg.basis[0].clone().multiplyScalar(0.6)).setLength(fg.radius * 3.2); }
      else if (kind === 'obj') { getT = opt.getT; toOff = opt.dir.clone().setLength(opt.dist); }
      else { const bh0 = bhHost; getT = () => galCenter(bh0); const e = 9 * D2R; toOff = bhN.clone().multiplyScalar(Math.sin(e)).addScaledVector(bhT, Math.cos(e)).setLength(RS * 30); }
      tween = { t0: performance.now(), dur: dur * 1000, fromTarget, fromOff, getT, toOff, kind }; freeZoom();
      controls.autoRotate = false;
      showFocus(kind);
    }
    function showFocus(kind) {
      const card = el('focus-card'); if (!card) return;
      const GT = {
        spiral: ['나선 은하', '가운데 노란 팽대부에는 늙은 별, 푸른 나선팔에는 젊은 별이 많아요. 분홍 점은 별이 태어나는 가스 구름, 어두운 줄은 먼지 띠예요.'],
        barred: ['막대 나선 은하', '가운데에 막대 모양으로 별이 모여 있고, 막대 양 끝에서 나선팔이 뻗어 나와요. 우리 은하도 이런 모양이에요.'],
        elliptical: ['타원 은하', '늙은 별이 많아 노르스름하게 보이고, 새 별은 거의 태어나지 않아요. 은하가 많이 모인 은하단 한가운데에 흔해요.'],
        lenticular: ['렌즈형 은하', '원반은 있지만 나선팔이 없어요. 나선 은하와 타원 은하의 중간쯤 되는 모습이에요.'],
        irregular: ['불규칙 은하', '정해진 모양이 없고 젊은 별과 가스가 많아요. 우리 은하 옆의 마젤란 은하가 이런 은하예요.']
      };
      const GA = {
        1: ['솜털 나선 은하', '나선팔이 뚜렷한 두 줄이 아니라 솜털처럼 여러 갈래로 흩어져 있어요. 젊고 푸른 별이 많아요.'],
        4: ['길쭉한 타원 은하', '럭비공처럼 길쭉한 타원 은하예요. 늙은 별이 대부분이라 노르스름해요.'],
        7: ['팔이 촘촘한 나선 은하', '팽대부가 크고 나선팔이 단단히 감겨 있어요. 안드로메다 은하가 비슷한 모습이에요.'],
        8: ['옆에서 본 나선 은하', '나선 은하를 옆에서 보면 얇은 원반처럼 보여요. 가운데를 가로지르는 어두운 줄은 먼지 띠예요.'],
        9: ['솜브레로형 은하', '아주 큰 팽대부를 먼지 고리가 둘러싸서 챙 넓은 모자처럼 보여요. 실제 솜브레로 은하(M104)를 닮았어요.'],
        10: ['고리 은하', '가운데 노란 핵을 푸른 별 고리가 둘러싸고 있어요. 호그 천체가 대표적이에요.'],
        11: ['충돌하는 은하', '큰 나선 은하가 작은 은하와 서로 끌어당기며 별의 다리가 생겼어요. 소용돌이 은하(M51)가 이런 모습이에요.'],
        12: ['마젤란형 은하', '한쪽으로 치우친 막대와 팔 하나를 가진 작은 은하예요. 우리 은하 옆의 대마젤란 은하가 이런 모양이에요.'],
        13: ['왜소 타원 은하', '작고 희미해서 별 하나하나가 흩어져 보여요. 큰 은하 주변을 도는 경우가 많아요.'],
        14: ['거대 타원 은하', '은하단 한가운데에 있는 아주 큰 타원 은하예요. 주변의 작은 은하들을 삼키며 자랐어요.'],
        15: ['폭발적 별 탄생 은하', '별이 아주 빠르게 태어나는 은하예요. 위아래로 뿜어져 나오는 붉은 줄기는 수소 가스 바람이에요. 시가 은하(M82)가 대표적이에요.']
      };
      const info = {
        galaxy: focusGal.label ? [focusGal.label, (GA[focusGal.atlas] || GT[focusGal.type])[1]] : (GA[focusGal.atlas] || GT[focusGal.type]),
        web: ['우주 거대 구조 (구조 보기)', '실제 망원경 사진에서는 은하 점들만 보여요. 과학자들은 수백만 개 은하의 거리를 재서 3D 지도를 만들고, 그 속에서 이런 거미줄 구조를 찾아냈어요. 빛나는 실은 눈에 보이지 않는 암흑물질과 옅은 가스를 일부러 그려 넣은 거예요.'],
        bh: ['초대질량 블랙홀', '검은 원은 빛조차 빠져나오지 못하는 그림자예요. 위아래로 휘어 보이는 빛의 띠는 블랙홀 뒤쪽 원반의 빛이 중력 때문에 휘어서 보이는 거예요. 한쪽이 더 밝은 건 원반이 우리 쪽으로 돌기 때문이에요.']
      }[kind];
      if (!info) { card.classList.add('hidden'); return; }
      setText('focus-title', info[0]); setText('focus-text', info[1]); card.dataset.kind = kind; card.classList.remove('hidden');
    }
    const ray = new THREE.Raycaster();
    function focusNearest(nx = 0, ny = 0) {
      if (activeDoom || tween) return false;
      if (S.t < 5) { toast('아직 은하가 생기기 전이에요. 시간을 앞으로 옮겨 보세요.'); return false; }
      ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const o = ray.ray.origin, d = ray.ray.direction; let best = null, bs = Infinity;
      for (const g of galaxies) {
        const c = galCenter(g), v = c.sub(o), t = v.dot(d); if (t <= g.radius) continue;
        const perp = v.addScaledVector(d, -t).length(); const ang = perp / t; if (ang > 0.12) continue;
        const sc = ang + t / 30000 - Math.min(g.radius, 25) / 2500; if (sc < bs) { bs = sc; best = g; }
      }
      if (!best) { toast('그쪽에는 가까운 은하가 없어요. 다른 곳을 두 번 눌러 보세요.'); return false; }
      flyTo('galaxy', 2.2, best); return true;
    }
    renderer.domElement.addEventListener('dblclick', e => {
      const r = renderer.domElement.getBoundingClientRect();
      clearObj(); if (focusNearest((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)) toast('그 방향의 은하로 다가가요.');
    });
    function toast(msg) { const t = el('toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2800); }
    function needGalaxies(kind) {
      if (activeDoom) { stopDoom(); }
      stopTour(); if (currentTime < 10) { setPlaying(false); hasShownModal = true; setTime(MAX_T); toast('은하와 블랙홀이 충분히 자란 지금의 우주로 이동했어요.'); }
      flyTo(kind);
    }
    const bind = (id, fn) => { const e = el(id); if (e) e.addEventListener('click', fn); };
    bind('btn-fly-galaxy', () => { clearObj(); needGalaxies('galaxy'); });
    bind('btn-fly-bh', () => { clearObj(); bhHost = home; needGalaxies('bh'); });
    bind('btn-fly-home', () => { clearObj(); flyTo('home'); controls.autoRotate = !!CFG.autoRotate; });
    bind('btn-web', () => setStruct(!structOn));

    /* ---------- 천체 도감: 영상 속 실존 천체를 지금의 우주에서 찾아가기 ---------- */
    // 별·성운 그림판 (4×4 칸, 픽셀 단위로 그림)
    function makeObjAtlas() {
      const C = 256, W = C * 4, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = W;
      const ctx = cvs.getContext('2d'), img = ctx.createImageData(W, W), px = img.data;
      const tone = v => Math.round(255 * (1 - Math.exp(-Math.max(0, v) * 1.6)));
      const star = (x, y, col, mott, glow) => { const r = Math.hypot(x, y) / 0.42; if (r < 1) { const limb = 0.45 + 0.55 * Math.sqrt(1 - r * r); const g = 1 + mott * (fbm2(x * 9, y * 9, 4) - 0.5) * 2.2; return col.map(c => c * limb * g * 1.6); } const h = glow * Math.exp(-(r - 1) * 5) + glow * 0.25 * Math.exp(-(r - 1) * 1.2); return col.map(c => c * h); };
      function pix(cell, x, y) {
        const r = Math.hypot(x, y);
        switch (cell) {
          case 0: return star(x, y, [1, 0.86, 0.6], 0.15, 0.6);            // 태양
          case 1: return star(x, y, [0.75, 0.85, 1.1], 0.05, 0.9);          // 시리우스 A
          case 2: return star(x, y, [1.1, 0.5, 0.2], 0.9, 0.5);             // 베텔게우스 (큰 대류 무늬)
          case 3: return star(x, y, [1.05, 0.42, 0.18], 0.7, 0.45);         // 방패자리 UY
          case 4: return star(x, y, [1.0, 0.35, 0.15], 0.75, 0.55);         // 스티븐슨 2-18
          case 5: { // 오리온 성운
            const f = Math.pow(fbm2(x * 2.5 + 3, y * 2.5, 5), 1.6) * 2.2 * Math.exp(-r * r * 2.5);
            const core = 1.4 * Math.exp(-((x + 0.05) ** 2 + (y - 0.05) ** 2) / 0.012);
            const bay = 1 - 0.7 * Math.exp(-((x - 0.25) ** 2 + (y + 0.15) ** 2) / 0.03);
            return [(f * 1.0 + core * 0.8) * bay, (f * 0.35 + core * 0.95) * bay, (f * 0.55 + core) * bay];
          }
          case 6: { // 독수리 성운 '창조의 기둥'
            const bg = (0.4 + 0.9 * fbm2(x * 3, y * 3 + 2, 4)) * Math.exp(-r * r * 4.5);
            let pillar = 0;
            for (const [cx, w, top] of [[-0.35, 0.12, 0.35], [0.02, 0.08, 0.1], [0.32, 0.07, -0.05]]) {
              const wob = 0.03 * Math.sin(y * 9 + cx * 5) + (fbm2(x * 12, y * 12, 2) - 0.5) * 0.06;
              const ww = w * (0.6 + 0.6 * (1 - (y + 0.9) / (top + 0.9)));
              if (y < top && Math.abs(x - cx - wob) < ww) pillar = Math.max(pillar, smooth(ww, ww * 0.55, Math.abs(x - cx - wob)) * smooth(top, top - 0.08, y));
            }
            const rim = pillar > 0 && pillar < 0.6 ? 0.8 : 0;
            const d = 1 - pillar * 0.85;
            return [(bg * 0.55 + rim) * d + rim * 0.5, (bg * 0.75 + rim * 0.6) * d, (bg * 0.7) * d * (1 - pillar * 0.5)];
          }
          case 7: { // 고리 성운
            const e = Math.hypot(x / 0.9, y / 0.75);
            const ring = Math.exp(-Math.pow((e - 0.45) / 0.12, 2)) * (0.7 + 0.6 * fbm2(x * 10, y * 10, 3));
            const inner = 0.5 * Math.exp(-Math.pow(e / 0.35, 2));
            const outer = 0.5 * Math.exp(-Math.pow((e - 0.62) / 0.1, 2)) * (0.6 + fbm2(x * 14, y * 14, 2));
            const cs = 0.9 * Math.exp(-r * r / 0.0006);
            return [ring * 0.9 + outer * 1.1 + cs, ring * 0.85 + inner * 0.7 + outer * 0.35 + cs, inner * 1.1 + ring * 0.25 + cs];
          }
          case 8: { // 용골자리 성운
            const f = Math.pow(fbm2(x * 2.2 + 9, y * 2.2, 5), 1.4) * 2.0 * Math.exp(-r * r * 4.0);
            const dust = 1 - 0.8 * Math.pow(fbm2(x * 4 + 1, y * 4 + 7, 4), 3) * 3;
            const st = vn2(x * 70, y * 70) > 0.985 ? 1.2 * Math.exp(-r * r * 3) : 0;
            return [Math.max(0, f * 1.0 * dust) + st, Math.max(0, f * 0.6 * dust) + st, Math.max(0, f * 0.55 * dust + f * 0.3) + st];
          }
          case 9: { // 타란툴라 성운
            const th = Math.atan2(y, x);
            const fil = Math.pow(0.5 + 0.5 * Math.sin(th * 7 + fbm2(x * 3, y * 3, 3) * 6), 3) * Math.exp(-r * 2.2) * (0.6 + fbm2(x * 6, y * 6, 3));
            const core = 1.5 * Math.exp(-r * r / 0.004);
            const f = fil * 1.6 + 0.4 * fbm2(x * 3 + 5, y * 3, 4) * Math.exp(-r * r * 3);
            return [f * 1.0 + core * 0.8, f * 0.35 + core * 0.9, f * 0.55 + core];
          }
          case 10: { // 전파 로브 (알키오네우스)
            const lobe = s => Math.exp(-Math.pow((x - s * 0.62) / 0.26, 2) - Math.pow(y / (0.16 + 0.12 * Math.abs(x)), 2)) * (0.6 + 0.8 * fbm2(x * 6 + s, y * 6, 3));
            const jet = 0.6 * Math.exp(-Math.pow(y / 0.012, 2)) * smooth(0.5, 0.05, Math.abs(x));
            const v = (lobe(1) + lobe(-1)) * 2.4 + jet; return [v * 0.95, v * 0.45, v * 1.0];
          }
          case 11: { // 퀘이사의 눈부신 빛과 제트
            const core = 2.5 * Math.exp(-r * r / 0.002) + 0.6 * Math.exp(-r * 6);
            const spikes = 0.25 * (Math.exp(-Math.abs(y) * 120) + Math.exp(-Math.abs(x) * 120)) * Math.exp(-r * 3);
            const jet = 0.7 * Math.exp(-Math.pow(x / (0.01 + Math.abs(y) * 0.05), 2)) * smooth(0.95, 0.1, Math.abs(y));
            return [core * 0.8 + spikes + jet * 0.6, core * 0.9 + spikes + jet * 0.7, core + spikes + jet];
          }
        }
        return [0, 0, 0];
      }
      for (let cell = 0; cell < 12; cell++) {
        const ox = (cell % 4) * C, oy = Math.floor(cell / 4) * C;
        for (let py = 0; py < C; py++) for (let qx = 0; qx < C; qx++) {
          const x = (qx + 0.5) / C * 2 - 1, y = 1 - (py + 0.5) / C * 2, c = pix(cell, x, y), ed = 1 - smooth(0.9, 1.0, Math.hypot(x, y)), o = ((oy + py) * W + ox + qx) * 4;
          px[o] = tone(c[0] * ed); px[o + 1] = tone(c[1] * ed); px[o + 2] = tone(c[2] * ed); px[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cvs); tex.minFilter = THREE.LinearMipmapLinearFilter; return tex;
    }
    const objMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: null }, uCell: { value: 0 }, uCenter: { value: new V3() }, uSize: { value: 1 }, uOp: { value: 0 } },
      vertexShader: `uniform vec3 uCenter; uniform float uSize, uCell; varying vec2 vUv;
        void main(){ vec3 cr = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 cu = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 wp = uCenter + (cr*position.x + cu*position.y)*uSize; gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.0);
          vUv = vec2((mod(uCell,4.0)+uv.x)/4.0, (uv.y + 3.0 - floor(uCell/4.0))/4.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uOp; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uMap, vUv).rgb*uOp, 1.0); }`,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
    });
    const objSprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), objMat); objSprite.frustumCulled = false; objSprite.renderOrder = 6; objSprite.visible = false; scene.add(objSprite);

    // 거대 구조 표시 (실제 크기 비율: 관측 가능 우주 반지름 465억 광년 = 1)
    const GLY = 1 / 46.5;
    const structGroup = new THREE.Group(); scene.add(structGroup);
    const structMats = [];
    // 둥글게 빛나는 점 무늬 (네모 점 대신)
    const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const flareTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(230,240,255,0.95)'); g.addColorStop(0.25, 'rgba(160,190,255,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.globalCompositeOperation = 'lighter'; for (const [w, h] of [[128, 3], [3, 128]]) { const lg = x.createLinearGradient(64 - w / 2, 64 - h / 2, 64 + w / 2, 64 + h / 2); lg.addColorStop(0, 'rgba(200,220,255,0)'); lg.addColorStop(0.5, 'rgba(220,235,255,0.7)'); lg.addColorStop(1, 'rgba(200,220,255,0)'); x.fillStyle = lg; x.fillRect(64 - w / 2, 64 - h / 2, w, h); } return new THREE.CanvasTexture(c); })();
    function structPoints(pts, color, size, map = dotTex) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const m = new THREE.PointsMaterial({ color, size: size * 2.2 * DPR, map, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; structGroup.add(p); structMats.push(m); return p;
    }
    function structSphere(color) { // 공동: 은하가 거의 없는 속 + 벽을 따라 늘어선 은하들 + 은은한 경계
      const grp = new THREE.Group(); grp.visible = false;
      const m = new THREE.ShaderMaterial({ uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(color) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform float uOp; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0-abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uCol*(pow(f,4.0)*0.9 + 0.04)*uOp, 1.0); }`,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      m.isRim = true; grp.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), m));
      const wp = []; for (let i = 0; i < 900; i++) { const d = randDir().multiplyScalar(1 + Math.abs(gauss()) * 0.12); wp.push(d.x, d.y, d.z); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
      const pm = new THREE.PointsMaterial({ color: 0xdfe6ff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; grp.add(pts);
      structGroup.add(grp); return grp;
    }
    const farDir = () => randDir().multiplyScalar(0.35 + R() * 0.35);
    function emptiest(rad) { let best = null, bc = 1e9; for (let k = 0; k < 300; k++) { const c = randDir().multiplyScalar(0.2 + R() * 0.6); let n = 0; for (const g of galaxies) if (g.pos.distanceTo(c) < rad) n++; if (n < bc) { bc = n; best = c; } } return best; }
    function sheet(center, len, wid, curve, n, jitter) { // 휘어진 판 모양 은하 띠
      const a = randDir(), b = new V3().crossVectors(a, randDir()).normalize(), nrm = new V3().crossVectors(a, b), out = [];
      for (let i = 0; i < n; i++) { const u = R() * 2 - 1, v = (R() * 2 - 1) * Math.pow(R(), 0.5); const p = center.clone().addScaledVector(a, u * len / 2).addScaledVector(b, v * wid / 2).addScaledVector(nrm, curve * (u * u - 0.33) * len + gauss() * jitter); out.push(p.x, p.y, p.z); }
      return { pts: out, center, n: nrm, a };
    }
    function arc(center, radius, span, n, jitter) {
      const a = randDir(), b = new V3().crossVectors(a, randDir()).normalize(), out = [];
      for (let i = 0; i < n; i++) { const t = (R() - 0.5) * span; const p = center.clone().addScaledVector(a, Math.cos(t) * radius).addScaledVector(b, Math.sin(t) * radius).add(randDir().multiplyScalar(Math.abs(gauss()) * jitter)); out.push(p.x, p.y, p.z); }
      return { pts: out, center: center.clone().addScaledVector(a, radius), n: new V3().crossVectors(a, b).normalize() };
    }
    function blob(center, len, n) { const a = randDir(), out = []; for (let i = 0; i < n; i++) { const p = center.clone().addScaledVector(a, (R() - 0.5) * len).add(randDir().multiplyScalar(Math.abs(gauss()) * len * 0.18)); out.push(p.x, p.y, p.z); } return { pts: out, center }; }
    const STR = {};
    { const s = sheet(farDir(), 1.38 * GLY, 0.5 * GLY, 0.12, 900, 0.02 * GLY); STR.sgw = { obj: structPoints(s.pts, 0xffd27a, 2.4), c: s.center, size: 1.38 * GLY, dir: s.n.clone().multiplyScalar(0.8).addScaledVector(s.a, 0.35).normalize() }; }
    { const s = sheet(farDir().setLength(0.62), 10 * GLY, 7.2 * GLY, 0.08, 2600, 0.3 * GLY); STR.hcb = { obj: structPoints(s.pts, 0xffb067, 2.0), c: s.center, size: 10 * GLY, dir: s.n.clone().multiplyScalar(0.8).addScaledVector(s.a, 0.35).normalize() }; }
    { const s = arc(farDir().setLength(0.55), 1.6 * GLY, 2.1, 700, 0.05 * GLY); STR.arc = { obj: structPoints(s.pts, 0x9fe3ff, 2.4), c: s.center, size: 3.3 * GLY, dir: s.n.clone() }; }
    { // 거대 퀘이사군: 퀘이사 73개(눈부신 점) + 그 주변 은하들의 희미한 무리
      const s = blob(farDir().setLength(0.6), 4 * GLY, 73), grp = new THREE.Group(); grp.visible = false;
      const q = structPoints(s.pts, 0xe6efff, 7, flareTex); structGroup.remove(q); q.visible = true; grp.add(q);
      const hz = []; for (let i = 0; i < s.pts.length; i += 3) for (let k = 0; k < 14; k++) { const d = randDir().multiplyScalar(Math.abs(gauss()) * 0.09 * GLY); hz.push(s.pts[i] + d.x, s.pts[i + 1] + d.y, s.pts[i + 2] + d.z); }
      const h = structPoints(hz, 0x8fa8ff, 1.6); structGroup.remove(h); h.visible = true; grp.add(h);
      structGroup.add(grp); STR.lqg = { obj: grp, c: s.center, size: 4 * GLY };
    }
    for (const [k, d, col] of [['bootes', 0.33, 0x8fd3ff], ['eridanus', 1.8, 0xb7a6ff]]) { const c = emptiest(Math.max(d, 0.6) * GLY); const m = structSphere(col); m.position.copy(c); m.scale.setScalar(d / 2 * GLY); STR[k] = { obj: m, c, size: d * GLY, sphere: true }; }
    { const m = structSphere(0x9fffd0); STR.kbc = { obj: m, c: null, size: 2 * GLY, around: home, sphere: true }; }
    { // 라니아케아: 은하 약 10만 개의 무리 + 거대 인력체(Great Attractor)로 모이는 은하 흐름선
      const Rl = 0.26 * GLY, grp = new THREE.Group(); grp.visible = false;
      const ga = new V3(0.35, -0.1, 0.25).multiplyScalar(Rl);
      const subs = [[ga, 0.32], [new V3(-0.45, 0.2, -0.1).multiplyScalar(Rl), 0.22], [new V3(0.1, 0.5, -0.4).multiplyScalar(Rl), 0.2], [new V3(-0.2, -0.5, 0.45).multiplyScalar(Rl), 0.22], [new V3(0.55, 0.35, -0.3).multiplyScalar(Rl), 0.18], [new V3(-0.6, -0.25, -0.35).multiplyScalar(Rl), 0.17]];
      const gp = [];
      for (let i = 0; i < 3200; i++) { const [c, w] = subs[Math.floor(R() * subs.length)]; const q = c.clone().add(randDir().multiplyScalar(Math.pow(R(), 0.8) * w * Rl * 1.6)); if (q.length() > Rl) q.setLength(Rl * (0.85 + R() * 0.15)); gp.push(q.x, q.y, q.z); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
      const pm = new THREE.PointsMaterial({ color: 0xffe3a0, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; grp.add(pts); structMats.push(pm);
      const lp2 = [];
      for (let k = 0; k < 70; k++) { let q = randDir().multiplyScalar(Rl * (0.55 + R() * 0.45)); for (let st = 0; st < 14; st++) { const to = ga.clone().sub(q); const nq = q.clone().addScaledVector(to, 0.16).add(randDir().multiplyScalar(Rl * 0.02)); lp2.push(q.x, q.y, q.z, nq.x, nq.y, nq.z); q = nq; } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp2, 3));
      const lm = new THREE.LineBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const lines = new THREE.LineSegments(lg, lm); lines.frustumCulled = false; grp.add(lines); structMats.push(lm);
      structGroup.add(grp);
      STR.laniakea = { obj: grp, c: null, size: 0.52 * GLY, around: home, ga, maxOp: 0.9 };
    }

    // 태양계 모형: 태양 + 8개 행성 (크기·거리는 보기 쉽게 바꿈, 공전 속도는 케플러 법칙 비율)
    const PLANETS = [['수성', 0.39, 0xb8b0a8, 3], ['금성', 0.72, 0xf0d9a0, 4], ['지구', 1.0, 0x5fa8ff, 4.5], ['화성', 1.52, 0xff7a4a, 3.5], ['목성', 5.2, 0xe8c79a, 8], ['토성', 9.58, 0xf3dfa6, 7], ['천왕성', 19.2, 0x9fe8f0, 5.5], ['해왕성', 30.1, 0x6f8cff, 5.5]];
    const solarGroup = new THREE.Group(); solarGroup.visible = false; scene.add(solarGroup);
    const pr = a => 0.1 + 0.5 * Math.sqrt(a / 30.1);
    const planetDots = PLANETS.map(([n, a, col, sz]) => {
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([...Array(96)].map((_, i) => new V3(Math.cos(i / 96 * 6.2832) * pr(a), 0, Math.sin(i / 96 * 6.2832) * pr(a)))), new THREE.LineBasicMaterial({ color: 0x8fa6ff, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }));
      ring.renderOrder = 7; solarGroup.add(ring);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); // 위치는 pt.position으로만 정함
      const m = new THREE.PointsMaterial({ color: col, size: sz * DPR, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true });
      const pt = new THREE.Points(g, m); pt.renderOrder = 8; pt.frustumCulled = false; solarGroup.add(pt);
      const lab = document.createElement('div'); lab.className = 'plab hidden'; lab.textContent = n; document.body.appendChild(lab);
      return { pt, a, lab, ph: R() * 6.2832 };
    });
    // 카이퍼 벨트 (30~55 AU, 도넛 모양 원반) + 명왕성
    const kuiper = new THREE.Group(); solarGroup.add(kuiper);
    { const kp = []; for (let i = 0; i < 2600; i++) { const a = 30 + Math.pow(R(), 0.8) * 25, th = R() * 6.2832, r = pr(a), y = r * Math.tan(gauss() * 0.09); kp.push(Math.cos(th) * r, y, Math.sin(th) * r); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 1.6 * DPR, sizeAttenuation: false, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.frustumCulled = false; pts.renderOrder = 8; kuiper.add(pts); }
    const pluto = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial({ color: 0xe8d2b8, size: 3.5 * DPR, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true }));
    pluto.frustumCulled = false; pluto.renderOrder = 8; solarGroup.add(pluto);
    // 오르트 구름 (약 2,000~100,000 AU): 안쪽은 납작한 도넛, 바깥은 공 모양 — 거리는 크게 줄여 그림
    const po = a => 0.6 * (1 + 0.7 * Math.log10(a / 30));
    const oort = new THREE.Group(); oort.visible = false; solarGroup.add(oort);
    { const op = []; for (let i = 0; i < 6000; i++) { const inner = R() < 0.35; const a = inner ? 2000 * Math.pow(10, R()) : 20000 * Math.pow(5, R()); const d = randDir(); if (inner) d.y *= 0.35; d.normalize().multiplyScalar(po(a) * (inner ? Math.hypot(d.x, d.z) * 0.15 + 0.92 : 1)); op.push(d.x, d.y, d.z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(op, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xa9c4ff, size: 1.5 * DPR, sizeAttenuation: false, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.frustumCulled = false; pts.renderOrder = 8; oort.add(pts); }
    // 보이저 1·2호 (2026년 말 추정 위치) + 태양권 경계(약 120 AU)
    const voy = new THREE.Group(); voy.visible = false; solarGroup.add(voy);
    const VOY = [{ name: '보이저 1호 (약 173 AU)', au: 173, el: 35, az: 0.9, col: 0xfff0a0 }, { name: '보이저 2호 (약 145 AU)', au: 145, el: -32, az: 2.5, col: 0xa0ffd8 }];
    VOY.forEach(v => {
      const d = new V3(Math.cos(v.el * D2R) * Math.cos(v.az), Math.sin(v.el * D2R), Math.cos(v.el * D2R) * Math.sin(v.az));
      v.pos = d.clone().multiplyScalar(pr(v.au));
      const path = []; for (let i = 0; i <= 40; i++) { const k = i / 40, a = 1 + (v.au - 1) * k; const bend = (1 - k) * 0.25; path.push(d.clone().multiplyScalar(pr(a)).add(new V3(0, -Math.sign(v.el) * bend * pr(a) * 0.3, 0))); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineDashedMaterial({ color: v.col, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
      line.computeLineDistances(); line.renderOrder = 8; voy.add(line);
      const pt = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([v.pos.x, v.pos.y, v.pos.z], 3)), new THREE.PointsMaterial({ color: v.col, size: 12 * DPR, map: dotTex, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
      pt.frustumCulled = false; pt.renderOrder = 9; voy.add(pt);
    });
    { const hm = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(0xff9ec8) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0-abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uCol*(pow(f,3.0)*0.55 + 0.03), 1.0); }`,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      const hp = new THREE.Mesh(new THREE.SphereGeometry(pr(120), 64, 32), hm); hp.scale.set(1, 1, 1.25); hp.position.z = -pr(120) * 0.2; hp.renderOrder = 7; voy.add(hp); } // 태양풍에 밀려 한쪽으로 길쭉한 거품
    const xLabs = ['명왕성', '카이퍼 벨트', '오르트 구름', VOY[0].name, VOY[1].name, '태양권 경계 (약 120 AU)'].map(n => { const l = document.createElement('div'); l.className = 'plab hidden'; l.textContent = n; document.body.appendChild(l); return l; });
    function solarNormal() { return home.axis.clone().applyAxisAngle(home.basis[0], 60 * D2R).applyAxisAngle(home.axis, home.spin * S.t); } // 태양계 궤도면은 은하 원반과 약 60° 기울어 있음
    const qTmp = new THREE.Quaternion();
    function updateSolar(on, now, rip = 1, mode = '') {
      const showOort = mode === 'oort', showVoy = mode === 'voyager' || mode === 'oort';
      solarGroup.visible = !!on; solarGroup.children.forEach(c => { if (c.isLine) c.material.opacity = 0.35 / rip; });
      if (!on) { planetDots.forEach(d => d.lab.classList.add('hidden')); xLabs.forEach(l => l.classList.add('hidden')); return; }
      solarGroup.position.copy(mwPoint(SUN_MW[0], SUN_MW[1]));
      solarGroup.quaternion.copy(qTmp.setFromUnitVectors(new V3(0, 1, 0), solarNormal()));
      const close = camera.position.distanceTo(solarGroup.position) < 12;
      for (const d of planetDots) {
        const ang = d.ph + now / 1000 * (6.2832 / 8) / Math.pow(d.a, 1.5);
        const r = pr(d.a) * Math.pow(rip, 0.6 + d.a / 60); d.pt.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        if (close && rip < 1.3 && !showOort) placeLabel(d.lab, d.pt.position.clone().applyQuaternion(solarGroup.quaternion).add(solarGroup.position)); else d.lab.classList.add('hidden');
      }
      const toW = v => v.clone().applyQuaternion(solarGroup.quaternion).add(solarGroup.position);
      kuiper.rotation.y = -now / 1000 * (6.2832 / 8) / Math.pow(42, 1.5); kuiper.scale.setScalar(Math.pow(rip, 1.4));
      { const e = 0.25, a = 39.5, th = 1.3 + now / 1000 * (6.2832 / 8) / Math.pow(a, 1.5), rr = pr(a * (1 - e * e) / (1 + e * Math.cos(th))) * Math.pow(rip, 1.4), inc = 17 * D2R;
        pluto.position.set(Math.cos(th) * rr, Math.sin(th) * rr * Math.sin(inc), Math.sin(th) * rr * Math.cos(inc)); }
      oort.visible = showOort; oort.rotation.y = -now / 1000 * 0.004; voy.visible = showVoy;
      for (let i = 3; i < 6; i++) xLabs[i].classList.add('hidden');
      if (close && rip < 1.3 && mode === 'voyager') { placeLabel(xLabs[3], toW(VOY[0].pos)); placeLabel(xLabs[4], toW(VOY[1].pos)); placeLabel(xLabs[5], toW(new V3(0, 0, pr(120) * 1.05))); }
      if (close && rip < 1.3) {
        if (!showOort) { placeLabel(xLabs[0], toW(pluto.position)); placeLabel(xLabs[1], toW(new V3(pr(55), 0, 0))); xLabs[2].classList.add('hidden'); }
        else { xLabs[0].classList.add('hidden'); placeLabel(xLabs[1], toW(new V3(pr(55), 0, 0))); placeLabel(xLabs[2], solarGroup.position.clone().add(new V3(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(po(60000)))); }
      } else xLabs.forEach(l => l.classList.add('hidden'));
    }
    // 태양계 위치: 은하 중심에서 약 2만 6천 광년 = 우리 은하 반지름(5만 광년)의 약 0.52, 두 큰 나선팔 사이(오리온 팔)
    const SUN_RT = 0.52 / (SIZE_K / 2), SUN_TH = Math.log(SUN_RT / SP[2].r0) / SP[2].tp + Math.PI / 2 * 0.85;
    const SUN_MW = [SUN_RT, SUN_TH];
    const CAT = [
      { cat: '별', items: [
        { id: 'sun', name: '태양', size: '지름 약 139만 km', dist: '지구에서 약 1억 5천만 km', text: '우리 태양계의 중심별이에요. 다른 별의 크기를 잴 때 기준이 돼요. 우리 은하 중심(궁수자리 A*)에서 약 2만 6천 광년 떨어진 곳에 있어요.', mw: SUN_MW, cell: 0, vis: 0.6, ratio: 1 },
        { id: 'sirius', name: '시리우스 A', size: '태양 지름의 약 1.7배', dist: '약 8.6광년', text: '밤하늘에서 가장 밝게 보이는 별이에요. 태양보다 뜨거워서 푸르스름한 흰색이에요.', mw: [0.5, 2.3], cell: 1, vis: 1.2, ratio: 1.7 },
        { id: 'betelgeuse', name: '베텔게우스', size: '태양 지름의 약 700배', dist: '약 550~700광년', text: '오리온자리 어깨의 붉은 초거성이에요. 태양 자리에 두면 화성 궤도를 넘어설 만큼 커요.', mw: [0.48, 2.5], cell: 2, vis: 2.6, ratio: 700 },
        { id: 'uy', name: '방패자리 UY', size: '태양 지름의 약 900~1,700배', dist: '약 5,900광년', text: '한때 가장 큰 별로 알려졌던 적색 초거성이에요. 측정 방법에 따라 크기 값이 많이 달라요.', mw: [0.55, 2.9], cell: 3, vis: 2.8, ratio: 1200 },
        { id: 'st218', name: '스티븐슨 2-18', size: '태양 지름의 약 2,000배', dist: '약 1만 9천 광년', text: '지금까지 알려진 가장 큰 별 후보 중 하나예요. 태양 자리에 두면 토성 궤도까지 닿아요.', mw: [0.62, 3.3], cell: 4, vis: 3.2, ratio: 2000 }
      ] },
      { cat: '태양계', items: [{ id: 'solar', name: '태양계', size: '해왕성 궤도 지름 약 90억 km (빛으로 약 8시간)', dist: '우리 은하 중심에서 약 2만 6천 광년', text: '태양과 수성·금성·지구·화성·목성·토성·천왕성·해왕성이 모인 곳이에요. 우리 은하의 두 큰 나선팔 사이(오리온 팔)에 있고, 약 2억 3천만 년에 한 바퀴씩 은하 중심을 돌아요.', mw: SUN_MW, cell: 0, vis: 0.5, solar: true, camDist: 1.7, minT: 92 },
        { id: 'kuiper', name: '카이퍼 벨트', size: '태양에서 약 30~55 AU (1 AU = 지구와 태양 사이 거리)', dist: '해왕성 궤도 바깥', text: '해왕성 바깥에 얼음 천체들이 도넛 모양 원반으로 모여 있는 곳이에요. 명왕성도 여기에 있고, 짧은 주기 혜성이 이곳에서 와요.', mw: SUN_MW, cell: 0, vis: 0.5, solar: true, camDist: 2.4, minT: 92, outer: 'kuiper' },
        { id: 'voyager', name: '보이저 1·2호의 위치', size: '보이저 1호 약 173 AU · 보이저 2호 약 145 AU (2026년 말 추정)', dist: '태양권 경계(약 120 AU)를 지나 별과 별 사이 공간으로', text: '1977년에 발사된 쌍둥이 탐사선이에요. 보이저 1호는 2012년, 2호는 2018년에 태양권 경계를 지났고, 1호는 2026년 11월 18일 지구에서 빛으로 하루(1광일) 걸리는 거리에 도착했어요. 1호는 행성들이 도는 면의 위쪽, 2호는 아래쪽으로 날아가고 있어요. 점선은 지나온 길이에요.', mw: SUN_MW, cell: 0, vis: 0.5, solar: true, camDist: 4.2, minT: 92, outer: 'voyager' },
        { id: 'oort', name: '오르트 구름', size: '태양에서 약 2,000~100,000 AU (바깥 끝은 약 1.6광년)', dist: '태양계의 가장 바깥', text: '태양계 전체를 공처럼 감싸고 있다고 생각되는 얼음 천체 구름이에요. 너무 멀고 어두워서 아직 직접 본 적은 없고, 긴 주기 혜성이 여기서 온다고 추정해요.', mw: SUN_MW, cell: 0, vis: 0.5, solar: true, camDist: 6.5, minT: 92, outer: 'oort' }
      ] },
      { cat: '성운', items: [
        { id: 'orion', name: '오리온 성운', size: '지름 약 24광년', dist: '약 1,300광년', text: '맨눈으로도 보이는 가장 가까운 큰 별 탄생 구역이에요. 지금도 새 별들이 태어나고 있어요.', mw: [0.5, 2.0], cell: 5, vis: 3 },
        { id: 'pillars', name: '창조의 기둥 (독수리 성운)', size: '기둥 길이 약 4~5광년', dist: '약 6,500광년', text: '허블·제임스웹 망원경 사진으로 유명한 가스 기둥이에요. 기둥 끝에서 새 별이 태어나요.', mw: [0.4, 1.4], cell: 6, vis: 3 },
        { id: 'ring', name: '고리 성운', size: '지름 약 1광년', dist: '약 2,600광년', text: '태양 같은 별이 죽으면서 바깥층을 고리처럼 뿜어낸 행성상 성운이에요. 가운데 작은 점이 남은 백색왜성이에요.', mw: [0.45, 2.7], cell: 7, vis: 2 },
        { id: 'carina', name: '용골자리 성운', size: '지름 약 230~460광년', dist: '약 8,500광년', text: '오리온 성운보다 훨씬 큰 별 탄생 구역이에요. 아주 무거운 별들이 많아요.', mw: [0.42, 3.9], cell: 8, vis: 4 },
        { id: 'tarantula', name: '타란툴라 성운', size: '지름 약 600광년 이상', dist: '약 16만 광년 (대마젤란 은하)', text: '이웃 은하인 대마젤란 은하 속에 있는 거대한 별 탄생 구역이에요. 거미 다리처럼 뻗은 가스 줄기가 특징이에요.', gal: 'lmc', cell: 9, vis: 0.6 }
      ] },
      { cat: '블랙홀·퀘이사', items: [
        { id: 'sgra', name: '궁수자리 A*', size: '태양 질량의 약 430만 배', dist: '약 2만 6천 광년 (우리 은하 중심)', text: '태양계가 속한 우리 은하 한가운데에 있는 것으로 추정되는 초대질량 블랙홀이에요. 태양계에서 약 2만 6천 광년 떨어져 있고, 2022년 사건지평선망원경이 그 그림자를 찍었어요.', bh: 'home' },
        { id: 'm87', name: 'M87*', size: '태양 질량의 약 65억 배', dist: '약 5,500만 광년', text: '2019년 인류가 처음으로 사진을 찍은 블랙홀이에요. 거대 타원 은하 M87 한가운데에 있어요.', bh: 'm87' },
        { id: 'phoenix', name: '피닉스 A', size: '태양 질량의 약 1,000억 배 (추정)', dist: '약 58억 광년', text: '가장 무거운 블랙홀 후보 중 하나로, 피닉스 은하단 중심 은하에 있어요. 질량은 아직 정확히 확인되지 않았어요.', bh: 'phoenix' },
        { id: 'ton618', name: 'TON 618', size: '태양 질량의 약 400억~660억 배', dist: '빛이 약 108억 년 걸려 도착', text: '블랙홀이 주변 가스를 삼키며 은하 전체보다 밝게 빛나는 퀘이사예요. 가장 무거운 블랙홀 중 하나로 꼽혀요.', bh: 'ton618', cell: 11 }
      ] },
      { cat: '은하', items: [
        { id: 'mw', name: '우리 은하', size: '지름 약 10만 광년', dist: '우리가 사는 곳', text: '태양계가 속한 막대 나선 은하예요. 별이 1천억~4천억 개 있어요. 한가운데에는 궁수자리 A* 블랙홀이 있고, 태양계는 중심에서 약 2만 6천 광년 떨어진 나선팔 사이에 있어요.', gal: 'home', link: 'mwsun' },
        { id: 'lmc', name: '대마젤란 은하', size: '지름 약 3만 광년', dist: '약 16만 광년 (우리 은하 지름의 약 1.6배)', text: '우리 은하 주위를 도는 작은 이웃 은하예요. 남반구 밤하늘에서 맨눈으로 보여요.', gal: 'lmc' },
        { id: 'andromeda', name: '안드로메다 은하', size: '지름 약 22만 광년 (우리 은하의 약 2배)', dist: '약 250만 광년 (우리 은하 지름의 약 25배)', text: '우리 은하와 가장 가까운 큰 나선 은하예요. 지금은 멀리 떨어져 있지만 서로 다가오고 있어서, 약 45억 년 뒤에 충돌할 것으로 예상돼요. 이 화면은 두 은하의 크기와 거리를 실제 비율대로 배치했어요.', gal: 'andromeda' },
        { id: 'localgroup', name: '우리 은하 ↔ 안드로메다 거리', size: '두 은하 사이 약 250만 광년', dist: '우리 은하 지름(10만 광년)의 약 25배', text: '두 은하를 한 화면에 실제 비율로 놓았어요. 생각보다 멀리 떨어져 있죠? 지금은 충돌 직전이 아니라, 초속 약 110 km로 다가와서 약 45억 년 뒤에 만나요.', pair: true },
        { id: 'm51', name: '소용돌이 은하 (M51)', size: '지름 약 7만 6천 광년', dist: '약 2,300만 광년', text: '작은 동반 은하와 서로 끌어당기며 나선팔이 뚜렷해진 은하예요.', gal: 'm51' },
        { id: 'm104', name: '솜브레로 은하 (M104)', size: '지름 약 5만 광년', dist: '약 3,000만 광년', text: '큰 팽대부와 먼지 고리 때문에 챙 넓은 모자처럼 보여요.', gal: 'm104' },
        { id: 'm82', name: '시가 은하 (M82)', size: '지름 약 3만 7천 광년', dist: '약 1,200만 광년', text: '별이 폭발적으로 태어나는 은하예요. 붉은 수소 가스가 위아래로 뿜어져 나와요.', gal: 'm82' },
        { id: 'hoag', name: '호그 천체', size: '지름 약 10만 광년', dist: '약 6억 광년', text: '노란 핵을 푸른 별 고리가 둘러싼 드문 고리 은하예요.', gal: 'hoag' },
        { id: 'ic1101', name: 'IC 1101', size: '지름 수백만 광년 (측정마다 다름)', dist: '약 10억 광년', text: '가장 큰 은하 중 하나로 꼽히는 거대 타원 은하예요. 은하단 한가운데에 있어요.', gal: 'ic1101' },
        { id: 'alcyoneus', name: '알키오네우스', size: '전파 로브 길이 약 1,600만 광년', dist: '약 30억 광년', text: '은하 자체는 평범하지만, 중심 블랙홀이 뿜은 전파 로브가 은하보다 100배 이상 길게 뻗어 있어요.', gal: 'alcyoneus', cell: 10 }
      ] },
      { cat: '거시공동·장성', items: [
        { id: 'laniakea', name: '라니아케아 초은하단', size: '지름 약 5억 2천만 광년', dist: '우리 은하가 속한 곳', text: '우리 은하를 포함한 은하 약 10만 개가 모인 초은하단이에요. 이 그림에서는 은하를 크게 그려서 실제보다 크게 표시했어요.', str: 'laniakea' },
        { id: 'bootes', name: '목동자리 공동', size: '지름 약 3억 3천만 광년', dist: '약 7억 광년', text: '은하가 거의 없는 텅 빈 공간이에요. 보통이라면 은하가 수천 개 있어야 할 곳에 60여 개밖에 없어요.', str: 'bootes' },
        { id: 'kbc', name: 'KBC 공동', size: '지름 약 20억 광년 (추정)', dist: '우리가 그 안에 있음', text: '우리 은하 주변이 평균보다 은하가 적은 거대한 공간이라는 주장이에요. 아직 논쟁 중이에요.', str: 'kbc' },
        { id: 'eridanus', name: '에리다누스 초공동', size: '지름 약 18억 광년 (추정)', dist: '약 30억 광년', text: '우주배경복사의 차가운 얼룩(콜드 스폿) 방향에 있다고 알려진 거대한 빈 공간이에요.', str: 'eridanus' },
        { id: 'sgw', name: '슬론 장성', size: '길이 약 13억 8천만 광년', dist: '약 10억 광년', text: '은하들이 벽처럼 길게 늘어선 거대 구조로, 슬론 디지털 스카이 서베이 지도에서 발견됐어요.', str: 'sgw' },
        { id: 'arc', name: '거대 호 (Giant Arc)', size: '길이 약 33억 광년', dist: '약 92억 광년', text: '은하들이 초승달 모양으로 늘어선 구조예요. 2021년에 발견됐어요.', str: 'arc' },
        { id: 'lqg', name: '거대 퀘이사군 (Huge-LQG)', size: '길이 약 40억 광년', dist: '약 90억 광년', text: '퀘이사 73개가 무리 지어 있는 구조예요. 점 하나하나가 퀘이사예요.', str: 'lqg' },
        { id: 'hcb', name: '헤르쿨레스-북쪽왕관자리 장성', size: '길이 약 100억 광년', dist: '약 100억 광년', text: '지금까지 알려진 가장 큰 구조 후보예요. 감마선 폭발이 몰려 있는 영역으로 찾아냈고, 아직 논쟁 중이에요.', str: 'hcb' }
      ] }
    ];
    let activeObj = null;
    const STAR_S = 0.3;
    const sunRefTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff8e0'); g.addColorStop(0.45, '#ffd98a'); g.addColorStop(0.5, 'rgba(255,200,120,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const sunRef = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial({ map: sunRefTex, size: 4, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    sunRef.frustumCulled = false; sunRef.renderOrder = 9; sunRef.visible = false; scene.add(sunRef);
    const pairLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 8, gapSize: 6, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }));
    pairLine.frustumCulled = false; pairLine.visible = false; pairLine.renderOrder = 7; scene.add(pairLine);
    function placeLabel(elm, p) { if (!elm) return; const v = p.clone().project(camera); const r = renderer.domElement.getBoundingClientRect(); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) elm.classList.add('hidden'); else { elm.classList.remove('hidden'); elm.style.transform = `translate(${r.left + (v.x * 0.5 + 0.5) * r.width}px, ${r.top + (-v.y * 0.5 + 0.5) * r.height}px)`; } }
    function mwPoint(rt, th) { const H = home.radius * SIZE_K / 2; const local = new V3(); const [t, b] = home.basis; const c = Math.cos(home.rot0), s = Math.sin(home.rot0); const X = rt * H * Math.cos(th), Y = rt * H * Math.sin(th); local.copy(t).multiplyScalar(X * c - Y * s).addScaledVector(b, X * s + Y * c); local.applyAxisAngle(home.axis, home.spin * S.t); return galCenter(home).add(local); }
    function openObj(it, opt = {}) {
      if (!opt.tour) stopTour(); if (activeDoom) stopDoom(); setPlaying(false);
      if (!opt.keepTime && currentTime < MAX_T - 0.01) setTime(MAX_T);
      if (structOn) setStruct(false);
      activeObj = it; objSprite.visible = false; structGroup.children.forEach(o => o.visible = false);
      document.querySelectorAll('#atlas-list button').forEach(b => b.classList.toggle('on', b.dataset.id === it.id));
      let card = null;
      if (it.bh) { bhHost = it.bh === 'home' ? home : SPECIAL[it.bh]; flyTo('bh'); }
      else if (it.gal) { flyTo('galaxy', 2.4, it.gal === 'home' ? home : SPECIAL[it.gal]); }
      else if (it.mw) { const p0 = () => mwPoint(it.mw[0], it.mw[1]); const vs = it.ratio ? STAR_S : it.vis * 0.12; flyTo('obj', 2.6, null, { getT: p0, dist: it.camDist || (it.ratio ? STAR_S * 2.6 : vs * 3.2), dir: it.solar ? solarNormal().multiplyScalar(0.75).addScaledVector(home.basis[0], 0.6).normalize() : home.axis.clone().multiplyScalar(0.4).add(home.basis[0]).normalize() }); }
      else if (it.pair) { const A = SPECIAL.andromeda; const getT = () => galCenter(home).lerp(galCenter(A), 0.5); const sep = galCenter(home).distanceTo(galCenter(A)); const ax = galCenter(A).sub(galCenter(home)).normalize(); const side = new V3().crossVectors(ax, new V3(0, 1, 0)).normalize(); flyTo('obj', 2.8, null, { getT, dist: sep * 0.95, dir: side.multiplyScalar(0.9).add(new V3(0, 0.45, 0)).normalize() }); }
      else if (it.str) { const st = STR[it.str]; const getT = () => (st.around ? galCenter(st.around) : st.c.clone().multiplyScalar(lastState.exp * BASE)); const R_ = st.size / 2 * BASE * lastState.exp; flyTo('obj', 2.8, null, { getT, dist: R_ * (st.sphere ? 3.2 : 2.6), dir: st.dir ? st.dir.clone() : new V3(0.6, 0.45, 0.66).normalize() }); }
      setText('focus-title', it.name);
      const fc = el('focus-card');
      if (fc) { el('focus-text').innerHTML = '<b class="fz">' + it.size + '</b><br><span class="fd">거리: ' + it.dist + '</span><br>' + it.text + (it.outer === 'voyager' ? '<br><small>※ 거리는 보기 쉽게 줄여서 그렸고, 방향은 대략적인 모습이에요. 오르트 구름까지 가려면 앞으로 수백 년 이상 걸려요.</small>' : it.outer === 'oort' ? '<br><small>※ 거리는 아주 많이 줄여서 그렸어요. 실제 오르트 구름 바깥 끝은 해왕성 궤도보다 약 3,300배 멀어요.</small>' : it.solar ? '<br><small>※ 행성 크기와 거리는 보이도록 바꿔서 표시했어요. 실제 태양계는 은하에 비하면 점보다도 훨씬 작아요.</small>' : it.mw ? '<br><small>※ 별과 성운은 보이도록 아주 크게 키워서 표시했어요.</small>' : it.str ? '<br><small>※ 위치는 예시이고, 크기는 우주 전체와 같은 비율이에요.</small>' : ''); fc.dataset.kind = 'obj'; fc.classList.remove('hidden'); }
      const lab = el('obj-label'); if (lab) { lab.textContent = it.pair ? '약 250만 광년' : it.link === 'mwsun' ? '약 2만 6천 광년' : it.name; lab.classList.remove('hidden'); }
    }
    function objPos() {
      const it = activeObj; if (!it) return null;
      if (it.mw) return mwPoint(it.mw[0], it.mw[1]);
      if (it.link === 'mwsun') return galCenter(home).lerp(mwPoint(SUN_MW[0], SUN_MW[1]), 0.5);
      if (it.gal) return galCenter(it.gal === 'home' ? home : SPECIAL[it.gal]);
      if (it.bh) return galCenter(bhHost);
      if (it.pair) return galCenter(home).lerp(galCenter(SPECIAL.andromeda), 0.5);
      if (it.link === 'mwsun') return galCenter(home).lerp(mwPoint(SUN_MW[0], SUN_MW[1]), 0.5);
      if (it.str) { const st = STR[it.str]; return st.around ? galCenter(st.around).add(new V3(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(st.size / 2 * BASE * lastState.exp * 0.95)) : st.c.clone().multiplyScalar(lastState.exp * BASE); }
    }
    let shrinkK = 1;
    function updateObj(now) {
      { const want = (activeObj && activeObj.str && !activeDoom) ? 0.04 : 1; shrinkK += (want - shrinkK) * 0.08; if (Math.abs(want - shrinkK) < 0.002) shrinkK = want;
        const ls = (lastState.localScale || 1) * shrinkK; partMat.uniforms.uLocalScale.value = ls; sprMat.uniforms.uLocalScale.value = ls; }
      const it = activeObj, show = it && !activeDoom && S.t >= (it && it.minT != null ? it.minT : 100) - 0.01;
      const lab = el('obj-label');
      const lab2 = el('obj-label2'), lab3 = el('obj-label3');
      const linked = !!(show && (it.pair || it.link));
      pairLine.visible = linked;
      if (!linked) { if (lab2) lab2.classList.add('hidden'); if (lab3) lab3.classList.add('hidden'); }
      if (!show) { objSprite.visible = false; structGroup.children.forEach(o => o.visible = false); if (lab) lab.classList.add('hidden'); return; }
      updateSolar(show && it.solar, now, 1, it ? it.outer || '' : '');
      if (show && it.str && STR[it.str].around) {
        const st = STR[it.str];
        if (lab2) { lab2.textContent = '우리 은하 (여기)'; placeLabel(lab2, galCenter(home)); }
        if (lab3) { if (st.ga) { lab3.textContent = '거대 인력체 (은하들이 모이는 곳)'; placeLabel(lab3, galCenter(home).add(st.ga.clone().multiplyScalar(lastState.exp * BASE))); } else lab3.classList.add('hidden'); }
      }
      if (linked) {
        const a = galCenter(home), b = it.pair ? galCenter(SPECIAL.andromeda) : mwPoint(SUN_MW[0], SUN_MW[1]);
        if (lab2) lab2.textContent = it.pair ? '우리 은하' : '궁수자리 A* (은하 중심)'; if (lab3) lab3.textContent = it.pair ? '안드로메다 은하' : '태양계 (우리가 사는 곳)';
        pairLine.geometry.setFromPoints([a, b]); pairLine.computeLineDistances();
        pairLine.material.dashSize = a.distanceTo(b) / 40; pairLine.material.gapSize = a.distanceTo(b) / 60;
        placeLabel(lab2, a); placeLabel(lab3, b);
      }
      const p = objPos();
      if (it.cell != null) {
        objSprite.visible = true; objMat.uniforms.uCell.value = it.cell; objMat.uniforms.uCenter.value.copy(p);
        const g = it.gal ? SPECIAL[it.gal] : it.bh ? bhHost : null;
        objMat.uniforms.uSize.value = it.ratio ? STAR_S * (it.ratio > 1 && it.ratio < 100 ? 1 : 1) : it.mw ? it.vis * 0.12 : it.id === 'alcyoneus' ? g.radius * 7 : it.id === 'ton618' ? g.radius * 2.2 : g ? g.radius * 0.9 : 1;
        objMat.uniforms.uOp.value = Math.min(1, objMat.uniforms.uOp.value + 0.03) * (it.mw ? 1 : 0.9);
      } else objSprite.visible = false;
      sunRef.visible = false;
      structGroup.scale.setScalar(lastState.exp * BASE);
      if (it.ratio && it.ratio > 1) { // 태양을 실제 크기 비율로 옆에 표시
        const right = new V3(1, 0, 0).applyQuaternion(camera.quaternion), sunD = STAR_S / it.ratio;
        const sp = p.clone().addScaledVector(right, STAR_S * 0.62 + sunD);
        sunRef.position.copy(sp); sunRef.visible = true;
        const px = 0.84 * sunD / (2 * camera.position.distanceTo(sp) * Math.tan(camera.fov * D2R / 2)) * viewH * DPR; // 별 원반 지름 = 그림판의 0.84
        sunRef.material.size = Math.max(3 * DPR, px / 0.9);
        if (lab3) { lab3.textContent = it.ratio >= 100 ? '태양 (실제 비율이면 이 점보다도 작아요)' : '태양 (같은 비율)'; placeLabel(lab3, sp); }
      } else if (it.ratio && lab3 && !it.link) lab3.classList.add('hidden');
      structGroup.children.forEach(o => o.visible = false);
      if (it.str) {
        const st = STR[it.str]; st.obj.visible = true;
        if (st.around) { const c = galCenter(st.around).divideScalar(lastState.exp * BASE); st.obj.position.copy(c); if (st.sphere) st.obj.scale.setScalar(st.size / 2); }
        st.obj.traverse(o => { if (!o.material) return; if (o.material.isRim) o.material.uniforms.uOp.value = Math.min(1, o.material.uniforms.uOp.value + 0.02); else o.material.opacity = Math.min(o.isLineSegments ? 0.35 : 1, o.material.opacity + 0.02); });
      }
      if (lab) placeLabel(lab, p);
    }
    const atlasList = el('atlas-list');
    if (atlasList) {
      atlasList.innerHTML = CAT.map(c => `<h4>${c.cat}</h4>` + c.items.map(it => `<button type="button" data-id="${it.id}"><b>${it.name}</b><span>${it.size}</span></button>`).join('')).join('');
      const all = CAT.flatMap(c => c.items);
      atlasList.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; openObj(all.find(x => x.id === b.dataset.id)); if (window.innerWidth < 760) el('atlas-panel').classList.add('hidden'); });
    }
    bind('btn-atlas', () => { const p = el('atlas-panel'); if (p) p.classList.toggle('hidden'); });
    bind('atlas-close', () => { const p = el('atlas-panel'); if (p) p.classList.add('hidden'); });
    function clearObj() { activeObj = null; updateSolar(false); pairLine.visible = false; ['obj-label2', 'obj-label3'].forEach(i => { const e = el(i); if (e) e.classList.add('hidden'); }); objMat.uniforms.uOp.value = 0; structGroup.children.forEach(o => { o.visible = false; o.traverse(c => { if (!c.material) return; if (c.material.isRim) c.material.uniforms.uOp.value = 0; else c.material.opacity = 0; }); }); const lab = el('obj-label'); if (lab) lab.classList.add('hidden'); document.querySelectorAll('#atlas-list button.on').forEach(b => b.classList.remove('on')); }

    bind('focus-close', () => { const c = el('focus-card'); if (c) c.classList.add('hidden'); });

    /* ---------- 시간 제어 ---------- */
    function setTime(t) { currentTime = Math.max(0, Math.min(MAX_T, t)); sliderS = tToS(currentTime); if (timeSlider) timeSlider.value = sliderS; updateUniverse(currentTime); }
    let doomStage = -1;
    function stopDoom() { activeDoom = null; doomProg = 0; doomStage = -1; updateSolar(false); }
    function setPlaying(p) { isPlaying = p; setPlayIcon(p); }

    const modalShow = id => { const m = el(id); if (!m) return; m.classList.remove('hidden'); requestAnimationFrame(() => m.classList.remove('fade')); };
    const modalHide = (id, next) => { const m = el(id); if (!m) return; m.classList.add('fade'); setTimeout(() => { m.classList.add('hidden'); if (next) next(); }, 400); };
    function reachEnd() { if (!hasShownModal) { hasShownModal = true; modalShow('pre-doomsday-modal'); } }
    function startDoom(type) { clearObj(); bhHost = home; modalHide('doomsday-modal'); activeDoom = type; doomProg = 0; setPlaying(false); currentTime = MAX_T; sliderS = 1000; if (timeSlider) timeSlider.value = 1000; follow = null; tween = null; flyTo('home', 1.5); const c = el('focus-card'); if (c) c.classList.add('hidden'); }

    bind('btn-pre-doom-close', () => modalHide('pre-doomsday-modal', () => modalShow('doomsday-modal')));
    ['freeze', 'rip', 'crunch', 'bounce', 'slurp'].forEach(k => bind('btn-doom-' + k, () => startDoom(k)));
    bind('btn-doom-close', () => modalHide('doomsday-modal'));
    bind('btn-open-doom', () => { if (currentTime < MAX_T) setTime(MAX_T); hasShownModal = true; modalShow('doomsday-modal'); });

    if (playBtn) playBtn.addEventListener('click', () => {
      stopDoom(); stopTour();
      if (!isPlaying && currentTime >= MAX_T) { setTime(0); hasShownModal = false; }
      setPlaying(!isPlaying);
    });
    if (timeSlider) {
      timeSlider.min = 0; timeSlider.max = 1000; timeSlider.step = 0.1; timeSlider.value = 0;
      timeSlider.addEventListener('input', e => {
        stopDoom(); stopTour(); setPlaying(false);
        sliderS = parseFloat(e.target.value); currentTime = sliderS >= 999.9 ? MAX_T : sToT(sliderS);
        updateUniverse(currentTime);
        if (currentTime >= MAX_T) reachEnd(); else hasShownModal = false;
      });
    }
    window.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); if (playBtn) playBtn.click(); } });

    if (gridToggle) gridToggle.addEventListener('change', e => { gridGroup.visible = e.target.checked; const gi = el('grid-info'); if (gi) gi.classList.toggle('hidden', !e.target.checked); });
    if (cmbToggle) cmbToggle.addEventListener('change', () => updateUniverse(currentTime, activeDoom, doomProg));
    if (graphToggle) {
      const apply = () => { if (graphPanel) graphPanel.classList.toggle('hidden', !graphToggle.checked); drawChart(); };
      graphToggle.addEventListener('change', apply); apply();
    }

    /* 시대 바로가기 (칩·눈금) */
    const chips = el('era-chips');
    if (chips) {
      chips.innerHTML = ERAS.map((e, i) => `<button type="button" class="chip" data-era-t="${e.t}" data-era-idx="${i}"><b>${e.short}</b><span>${fmtAge(e.t).join(' ')}</span></button>`).join('');
      chips.addEventListener('click', ev => { const b = ev.target.closest('[data-era-t]'); if (!b) return; stopDoom(); stopTour(); setPlaying(false); animateTime(+b.dataset.eraT, 1.2); });
    }
    const ticks = el('era-ticks');
    if (ticks) {
      const drawTicks = () => { const LAB = { 0.0038: 1, 1: 1, 2.8: 1, 35: 1, 92: 1 }; ticks.innerHTML = ERAS.filter(e => e.t > 0).map(e => `<span class="tick${e.t === 1 ? ' al-r' : e.t === 2.8 ? ' al-l' : ''}" data-t="${e.t}" title="${e.name}" style="left:${(tToS(e.t) / 10).toFixed(2)}%"><i></i>${LAB[e.t] ? '<em>' + e.short + '</em><s>' + (e.when || '') + '</s>' : ''}</span>`).join(''); };
      drawTicks();
      ticks.addEventListener('click', ev => { const b = ev.target.closest('[data-t]'); if (!b) return; stopDoom(); stopTour(); setPlaying(false); animateTime(+b.dataset.t, 1.2); });
    }

    let timeAnim = null;
    function animateTime(t, dur) { timeAnim = { from: sliderS, to: tToS(t), t0: performance.now(), dur: dur * 1000, target: t }; }

    /* ---------- 카메라 슬라이더 ---------- */
    const rotSlider = el('rotation-slider'), rotVal = el('rotation-val'), zoomSlider = el('zoom-slider'), zoomVal = el('zoom-val');
    const tiltSlider = el('tilt-slider'), tiltVal = el('tilt-val');
    let targetDist = null, targetAz = null, targetEl = null, sliderCam = false, lastSync = 0;
    const zoomText = d => { const m = Math.min(10, zoomMode.max / d); return (m >= 9.95 ? '10' : m.toFixed(1)) + '배' + (d <= zoomMode.min * 1.03 ? ' (최대)' : ''); };
    const zToD = z => zoomMode.max * Math.pow(zoomMode.min / zoomMode.max, z / MAX_ZOOM);
    let hinted = false;
    if (zoomSlider) { zoomSlider.min = 0; zoomSlider.max = MAX_ZOOM; zoomSlider.step = 0.1; }
    if (rotSlider) {
      rotSlider.addEventListener('input', e => { sliderCam = true; const d = parseFloat(e.target.value); if (rotVal) rotVal.textContent = d + '°'; targetAz = d * D2R; controls.autoRotate = false; });
      rotSlider.addEventListener('change', () => { sliderCam = false; targetAz = null; });
    }
    if (tiltSlider) {
      tiltSlider.addEventListener('input', e => { sliderCam = true; const d = parseFloat(e.target.value); if (tiltVal) tiltVal.textContent = d + '°'; targetEl = d * D2R; controls.autoRotate = false; });
      tiltSlider.addEventListener('change', () => { sliderCam = false; targetEl = null; });
    }
    controls.onStart = () => { if (zoomMode && zoomMode.kind === 'bh') controls.autoRotate = false; };
    controls.onPan = () => { follow = null; };
    if (zoomSlider) {
      zoomSlider.addEventListener('input', e => { if (tween) return; sliderCam = true; const z = parseFloat(e.target.value); targetDist = zToD(z); if (zoomVal) zoomVal.textContent = zoomText(targetDist); if (z > MAX_ZOOM - 3 && zoomMode.kind === 'home') { if (focusNearest()) { toast('가장 가까운 은하로 다가가요.'); sliderCam = false; targetDist = null; } } else if (z > MAX_ZOOM - 1) zoomHint(); });
      zoomSlider.addEventListener('change', () => { sliderCam = false; targetDist = null; });
    }
    function zoomHint() {
      if (hinted || !zoomMode) return; hinted = true; setTimeout(() => { hinted = false; }, 15000);
      toast(zoomMode.kind === 'obj' ? '이 천체에 가장 가까이 왔어요.' : zoomMode.kind === 'galaxy' ? (focusGal === home ? "은하 중심을 더 보려면 '블랙홀 가까이'를 눌러 보세요." : "이 은하에 가장 가까이 왔어요. 다른 은하는 두 번 눌러 보세요.") : '블랙홀에 가장 가까이 왔어요.');
    }
    function syncCamUI() {
      let az = controls.getAzimuthalAngle(); if (az < 0) az += 2 * Math.PI;
      const deg = Math.round(az / D2R);
      if (rotSlider) rotSlider.value = deg; if (rotVal) rotVal.textContent = deg + '°';
      const elv = Math.round(controls.getElevation() / D2R);
      if (tiltSlider) tiltSlider.value = elv; if (tiltVal) tiltVal.textContent = elv + '°';
      const dist = Math.max(zoomMode.min, Math.min(zoomMode.max, camera.position.distanceTo(controls.target)));
      const z = Math.log(zoomMode.max / dist) / Math.log(zoomMode.max / zoomMode.min) * MAX_ZOOM;
      if (zoomSlider) zoomSlider.value = z.toFixed(1); if (zoomVal) zoomVal.textContent = zoomText(dist);
      if (!tween && dist <= zoomMode.min * 1.01) { if (zoomMode.kind === 'home') { if (focusNearest()) toast('가장 가까운 은하로 다가가요.'); } else zoomHint(); }
    }

    /* ---------- 탐험 투어 (시안 C) ---------- */
    const TOUR = [
      { t: 0, cam: 'home', title: '빅뱅', text: '138억 년 전, 모든 것은 아주 작고 뜨거운 한 점이었어요.' },
      { t: T_INF * 1.5, title: '급팽창', text: '빅뱅 직후 아주 짧은 순간, 우주가 순식간에 엄청나게 부풀었어요. 이것을 급팽창(인플레이션)이라고 해요.' },
      { t: 0.0002, title: '뜨거운 안개', text: '우주가 부풀며 식어 가지만, 아직 빛은 안개 속에 갇혀 있어요.' },
      { t: T_REC, title: '우주가 투명해졌어요', text: '38만 년 무렵 빛이 풀려났어요. 이 빛이 지금도 우주배경복사로 남아 있어요.' },
      { t: 0.5, title: '암흑 시대', text: '별이 없어 캄캄해요. 가스가 중력으로 천천히 뭉치고 있어요.' },
      { t: 1.5, title: '첫 별이 켜졌어요', text: '빅뱅 후 약 1억~2억 5천만 년 무렵, 뭉친 가스 속에서 첫 별들이 반짝이기 시작해요.' },
      { t: 35, cam: 'galaxy', title: '별 탄생의 절정', text: '빅뱅 후 약 35억 년, 별이 가장 많이 태어났어요. 은하들이 자라며 거미줄처럼 이어져요.' },
      { t: 92, cam: 'obj:solar', title: '태양계의 탄생', text: '약 92억 년 무렵 우리 은하 어딘가에서 태양과 지구가 태어났어요.' },
      { t: 138, cam: 'bh', title: '은하 중심의 블랙홀', text: '큰 은하 한가운데에는 빛도 빠져나오지 못하는 거대한 블랙홀이 있어요.' },
      { t: 138, cam: 'home', title: '지금의 우주', text: '이제 우주의 미래, 다섯 가지 끝을 직접 골라 볼까요?', end: true }
    ];
    let tour = null;
    function stopTour() { if (!tour) return; tour = null; document.body.classList.remove('touring'); const b = el('tour-btn'); if (b) b.classList.remove('on'); const c = el('tour-card'); if (c) c.classList.add('hidden'); }
    function tourStep(i) {
      const s = TOUR[i]; if (!s) { stopTour(); return; }
      tour.i = i; tour.next = performance.now() + (s.cam === 'bh' ? 9000 : 6500);
      animateTime(s.t, i === 0 ? 0.1 : 2.2);
      if (s.cam && s.cam.startsWith('obj:')) { const it = CAT.flatMap(c => c.items).find(x => x.id === s.cam.slice(4)); openObj(it, { keepTime: true, tour: true }); }
      else if (s.cam) { clearObj(); if (s.cam === 'bh') bhHost = home; flyTo(s.cam); }
      setText('tour-title', s.title); setText('tour-text', s.text); setText('tour-step', (i + 1) + ' / ' + TOUR.length);
      const c = el('tour-card'); if (c) c.classList.remove('hidden');
      if (s.end) tour.endAfter = true;
    }
    bind('tour-btn', () => { if (tour) { stopTour(); return; } stopDoom(); setPlaying(false); tour = { i: 0 }; document.body.classList.add('touring'); const b = el('tour-btn'); if (b) b.classList.add('on'); tourStep(0); });
    bind('tour-next', () => { if (tour) tourStep(tour.i + 1); });
    bind('tour-close', stopTour);

    /* ---------- 루프 ---------- */
    const clock = new THREE.Clock();
    function frame(now) {
      const dt = Math.min(0.05, clock.getDelta());
      if (timeAnim) {
        const k = Math.min(1, (now - timeAnim.t0) / timeAnim.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        sliderS = timeAnim.from + (timeAnim.to - timeAnim.from) * e; currentTime = k >= 1 ? timeAnim.target : sToT(sliderS);
        updateUniverse(currentTime); if (k >= 1) timeAnim = null;
      }
      if (tour && now > tour.next) { if (tour.endAfter) { stopTour(); setTimeout(() => { hasShownModal = true; modalShow('doomsday-modal'); }, 300); } else tourStep(tour.i + 1); }

      if (activeDoom) {
        doomProg += dt / (CFG.doomSeconds || 26);
        { const si = stageOf(activeDoom, Math.min(doomProg, 0.999)); if (si !== doomStage) { doomStage = si; const cam = DOOM_STAGES[activeDoom][si][3];
            if (cam === 'home') flyTo('home', 1.8); else if (cam === 'local') flyTo('obj', 2.4, null, { getT: () => galCenter(home), dist: home.radius * 9, dir: new V3(0.6, 0.45, 0.66).normalize() }); else if (cam === 'galaxy') flyTo('galaxy', 2.4, home); else if (cam === 'bh') { bhHost = home; flyTo('bh', 2.6); }
            else if (cam === 'solar') flyTo('obj', 2.2, null, { getT: () => mwPoint(SUN_MW[0], SUN_MW[1]), dist: 2.2, dir: solarNormal().multiplyScalar(0.75).addScaledVector(home.basis[0], 0.6).normalize() });
            const fc = el('focus-card'); if (fc) fc.classList.add('hidden'); } }
        if (doomProg >= 1) { stopDoom(); setTime(MAX_T); modalShow('doomsday-modal'); }
        else updateUniverse(MAX_T, activeDoom, doomProg);
      } else if (isPlaying) {
        sliderS += dt * (1000 / (CFG.playSeconds || 18)) * (sliderS < 7 ? 0.06 : sliderS < 12 ? 0.35 : 1); // 급팽창은 천천히 보여 줌
        if (sliderS >= 1000) { setPlaying(false); setTime(MAX_T); reachEnd(); }
        else { currentTime = sToT(sliderS); updateUniverse(currentTime); }
      }

      // 카메라: 따라가기·날아가기
      if (tween) {
        const k = Math.min(1, (now - tween.t0) / tween.dur), e = 1 - Math.pow(1 - k, 3);
        const tgt = tween.fromTarget.clone().lerp(tween.getT(), e);
        const ld = Math.log(tween.fromOff.length()) * (1 - e) + Math.log(tween.toOff.length()) * e;
        const dir = tween.fromOff.clone().normalize().lerp(tween.toOff.clone().normalize(), e);
        if (dir.lengthSq() < 1e-6) dir.copy(tween.toOff).normalize();
        controls.target.copy(tgt); camera.position.copy(tgt).add(dir.setLength(Math.exp(ld))); controls.syncFromCamera();
        if (k >= 1) { follow = tween.kind === 'home' ? null : tween.getT; setZoomMode(tween.kind); if (tween.kind === 'bh') { controls.autoRotate = true; controls.autoRotateSpeed = 1.2; } else controls.autoRotateSpeed = 0.18; tween = null; }
      } else if (follow) {
        controls.target.copy(follow());
      }
      if (!tween) {
        if (targetDist !== null) controls.dist += (targetDist - controls.dist) * 0.15;
        if (targetAz !== null) controls.az += controls.wrap(targetAz - controls.az) * 0.15;
        if (targetEl !== null) controls.el += controls.wrap(targetEl - controls.el) * 0.15;
      }
      controls.update(dt);
      if (!sliderCam && now - lastSync > 80) { syncCamUI(); lastSync = now; }

      // 블랙홀: 가까울 때만 광선 추적
      const bc = galCenter(bhHost);
      bhMat.uniforms.uBright.value = bhHost === SPECIAL.ton618 ? 2.6 : (CFG.bhBright || 1.6);
      updateObj(now);
      if (activeDoom === 'rip' && lastFx && doomProg > 0.56 && doomProg < 0.93) updateSolar(true, now, lastFx.solarRip); else if (activeDoom) updateSolar(false);
      const camD = camera.position.distanceTo(bc);
      const bhOn = bhMat.uniforms.uOpacity.value > 0.01 && camD < 400;
      bhMesh.visible = bhOn;
      partMat.uniforms.uClear.value.set(bc.x, bc.y, bc.z, camD < 25 && !activeDoom ? Math.min(2.4, camD * 0.6) : 0);
      if (bhOn) {
        bhMat.uniforms.uCenter.value.copy(bc); bhMat.uniforms.uTime.value = now / 1000;
        const sph = R0 * RS;
        if (camD < sph * 4) { bhMat.uniforms.uFull.value = 1; const th = Math.tan(camera.fov * D2R / 2); bhMat.uniforms.uTan.value.set(th * camera.aspect, th); }
        else { bhMat.uniforms.uFull.value = 0; bhMat.uniforms.uSize.value = sph * 1.08; }
      }
      const sk = structOn ? 1 : 0;
      if (Math.abs(structK - sk) > 0.001) { structK += (sk - structK) * Math.min(1, dt * 3); partMat.uniforms.uGasFade.value = (lastState.gasFade ?? 1) * (CFG.gasObs + (1 - CFG.gasObs) * structK); }
      const fc = el('focus-card');
      if (fc && !fc.classList.contains('hidden') && !tween && fc.dataset.kind !== 'web') {
        const td = camera.position.distanceTo(controls.target);
        if (!follow || td > (fc.dataset.kind === 'bh' ? 30 : fc.dataset.kind === 'obj' ? zoomMode.max * 1.6 : focusGal.radius * 25)) fc.classList.add('hidden');
      }
      if (bloomPass) bloomPass.strength = CFG.bloom.strength * (camD < 3 ? (CFG.bloom.bhMul || 0.7) : 1);

      if (composer) composer.render(); else renderer.render(scene, camera);
      if (!CFG.capture) requestAnimationFrame(frame);
    }

    /* ---------- 시작: 그림판을 만든 뒤 로딩 화면을 닫음 ---------- */
    resize(); window.addEventListener('resize', resize);
    let cmbTex = null;
    setTimeout(() => {
      try {
        sprMat.uniforms.uMap.value = makeAtlas();
        objMat.uniforms.uMap.value = makeObjAtlas();
        cmbTex = makeCMB();
        cmbMat.map = cmbTex;
        updateUniverse(0);
        const loader = el('initial-loader');
        if (loader) { loader.classList.add('fade'); setTimeout(() => { loader.style.display = 'none'; if (!CFG.capture) modalShow('welcome-modal'); }, 450); }
        bind('btn-welcome-close', () => modalHide('welcome-modal'));
        const ui = el('ui-layer'); if (ui) ui.classList.remove('hidden', 'fade');
        if (CFG.capture) { window.__bb = { STR: () => STR, structGroup: () => structGroup, openId: id => openObj(CAT.flatMap(c => c.items).find(x => x.id === id)), setStruct: v => { setStruct(v); structK = v ? 1 : 0; updateUniverse(currentTime); }, focusNearest, bhMesh, bhMat, renderer, atlas: sprMat.uniforms.uMap.value.image, cmb: cmbTex.image, setTime, flyTo, frame, startDoom: k => { activeDoom = k; doomProg = 0; }, setDoom: (k, p) => { activeDoom = k; doomProg = p; updateUniverse(MAX_T, k, p); }, controls, camera, homeCenter, tick: (ms) => frame(ms) }; }
        else requestAnimationFrame(frame);
      } catch (err) { log('[초기화 에러] ' + err.message); console.error(err); }
    }, 60);
  }
}
