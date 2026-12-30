"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";

type Phase = "menu" | "playing" | "paused" | "over";
interface Hud { score: number; best: number; distance: number; speed: number; lives: number; combo: number; gems: number; }

const LANES = [-2.3, 0, 2.3];

export default function EllaGame() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("menu");
  const [hud, setHud] = useState<Hud>({ score: 0, best: 0, distance: 0, speed: 0, lives: 3, combo: 0, gems: 0 });
  const [sound, setSound] = useState(true);
  const [flash, setFlash] = useState(false);
  const [camName, setCamName] = useState("Chase");
  const apiRef = useRef<{ start: () => void; pause: () => void; move: (d: number) => void; boost: (v: number) => void; horn: () => void; camera: () => void } | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const soundRef = useRef(true);
  phaseRef.current = phase; soundRef.current = sound;

  useEffect(() => {
    const mount = mountRef.current; if (!mount) return;
    const best0 = Number(localStorage.getItem("ella-odyssey-best") || 0);
    setHud(h => ({ ...h, best: best0 }));

    // ---------- audio ----------
    let actx: AudioContext | null = null;
    const audio = () => { if (!actx) actx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; };
    const tone = (freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) => {
      if (!soundRef.current) return; try {
        const ctx = audio(), t = ctx.currentTime + delay;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
      } catch { /* no audio */ }
    };
    const sPickup = (combo: number) => { const base = 660 + Math.min(combo, 12) * 40; tone(base, .12, "sine", .16); tone(base * 1.5, .16, "sine", .12, 0, .06); };
    const sCrash = () => { tone(90, .35, "sawtooth", .25, -50); tone(55, .4, "square", .18, -25, .02); };
    const sHorn = () => { tone(311, .55, "triangle", .22); tone(392, .55, "triangle", .18); tone(466, .55, "sine", .1); };

    // ---------- renderer / scene ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyDay = new THREE.Color(0x8fd3f4), skyDusk = new THREE.Color(0xf6a56b), skyNight = new THREE.Color(0x2b3a67);
    scene.background = skyDay.clone();
    scene.fog = new THREE.Fog(0xa8dcf5, 55, 190);
    const camera = new THREE.PerspectiveCamera(62, mount.clientWidth / mount.clientHeight, .1, 500);

    const hemi = new THREE.HemisphereLight(0xcfefff, 0x3d6b35, 1.05); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
    sun.position.set(30, 45, -40); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -35; sun.shadow.camera.right = 35; sun.shadow.camera.top = 35; sun.shadow.camera.bottom = -35;
    scene.add(sun);
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 24), new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false }));
    sunBall.position.set(55, 42, -220); scene.add(sunBall);

    const M = (c: number, r = .85, extra: object = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
    const matBlue = M(0x1455d9, .35, { metalness: .25 }), matBlueDark = M(0x0b2f7a, .4, { metalness: .2 }),
      matCream = M(0xf6ead2, .6), matRed = M(0xd7263d, .5), matBlack = M(0x1c1f26, .6),
      matSteel = M(0xb9c4cc, .3, { metalness: .8 }), matWood = M(0x6b4423, .95),
      matStone = M(0x8d9299, 1), matRock = M(0x6e7278, 1, { flatShading: true }),
      matTrunk = M(0x5a3d22, 1), matPine = M(0x1e6b3a, .95, { flatShading: true }),
      matLeaf = M(0x2e9e4f, .95, { flatShading: true }), matTea = M(0x3fae5a, .95, { flatShading: true }),
      matHill = M(0x4c9a52, 1, { flatShading: true }), matHill2 = M(0x357a44, 1, { flatShading: true }),
      matCloud = M(0xffffff, 1, { transparent: true, opacity: .92 }),
      matGlass = M(0x9fdcff, .15, { metalness: .4, emissive: 0x224455 });

    const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
    };
    const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 18) => {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; return o;
    };

    // ---------- ground / valley ----------
    const valley = new THREE.Mesh(new THREE.PlaneGeometry(30, 420), M(0x2c6e3e, 1));
    valley.rotation.x = -Math.PI / 2; valley.position.set(0, -7, -150); valley.receiveShadow = true; scene.add(valley);
    for (const s of [-1, 1]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(160, 420), M(s < 0 ? 0x57a95c : 0x4f9e57, 1));
      g.rotation.x = -Math.PI / 2; g.position.set(s * 88, -.25, -150); g.receiveShadow = true; scene.add(g);
      // tea terraces
      for (let i = 0; i < 5; i++) {
        const t = box(16, .5, 420, i % 2 ? matTea : matLeaf, s * (17 + i * 7.5), -.1 + i * .55, -150);
        t.castShadow = false; scene.add(t);
      }
    }

    // ---------- track segments (pooled) ----------
    interface Seg { g: THREE.Group; bank: THREE.Mesh; }
    const segs: Seg[] = []; const SEG_LEN = 10, SEG_N = 26;
    const sleeperGeo = new THREE.BoxGeometry(6.4, .18, .7);
    for (let i = 0; i < SEG_N; i++) {
      const g = new THREE.Group();
      const bank = box(8.6, 1.1, SEG_LEN, M(0x7a6a55, 1), 0, -.75, 0); g.add(bank);
      for (let s = 0; s < 5; s++) { const sl = new THREE.Mesh(sleeperGeo, matWood); sl.position.set(0, -.12, -4 + s * 2); sl.receiveShadow = true; g.add(sl); }
      for (const lx of LANES) for (const off of [-.55, .55]) g.add(box(.14, .16, SEG_LEN, matSteel, lx + off, .02, 0));
      g.position.z = 15 - i * SEG_LEN; scene.add(g); segs.push({ g, bank });
    }

    // ---------- train ----------
    function carriage(color: THREE.Material) {
      const g = new THREE.Group();
      g.add(box(2.1, 1.5, 4.6, color, 0, 1.25, 0));
      g.add(box(2.2, .35, 4.7, matCream, 0, 2.12, 0));
      g.add(box(2.14, .55, 4.62, matGlass, 0, 1.62, 0));
      g.add(box(2.14, .28, 4.62, matRed, 0, .62, 0));
      for (const wz of [-1.6, 1.6]) for (const wx of [-.8, .8]) {
        const w = cyl(.42, .42, .22, matBlack, wx, .42, wz); w.rotation.z = Math.PI / 2; g.add(w);
      }
      return g;
    }
    const train = new THREE.Group();
    const engine = new THREE.Group();
    engine.add(box(2.1, 1.15, 3.4, matBlue, 0, 1.05, -.7));                 // boiler body
    const boiler = cyl(.72, .72, 3.0, matBlueDark, 0, 1.55, -1.15); boiler.rotation.x = Math.PI / 2; engine.add(boiler);
    engine.add(box(2.15, 1.9, 1.7, matBlue, 0, 1.6, 1.45));                  // cab
    engine.add(box(2.3, .3, 1.9, matBlack, 0, 2.68, 1.45));                  // cab roof
    engine.add(box(1.7, .8, .1, matGlass, 0, 1.95, .58));
    engine.add(cyl(.24, .32, .95, matBlack, 0, 2.55, -2.15));                // chimney
    engine.add(cyl(.3, .3, .5, matRed, 0, 2.35, -1.25));                     // dome
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.24, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
    lamp.position.set(0, 1.55, -2.78); engine.add(lamp);
    const beam = new THREE.PointLight(0xffe9a8, 0, 30); beam.position.set(0, 1.6, -3.4); engine.add(beam);
    engine.add(box(2.2, .55, .5, matRed, 0, .45, -2.65));                    // cowcatcher plate
    for (const wz of [-1.9, -.4, 1.5]) for (const wx of [-.85, .85]) {
      const w = cyl(wz === 1.5 ? .55 : .46, wz === 1.5 ? .55 : .46, .24, matBlack, wx, .5, wz); w.rotation.z = Math.PI / 2; engine.add(w);
      const hub = cyl(.16, .16, .28, matRed, wx, .5, wz); hub.rotation.z = Math.PI / 2; engine.add(hub);
    }
    train.add(engine);
    const car1 = carriage(matBlue); car1.position.z = 5.6; train.add(car1);
    const car2 = carriage(M(0x0e7c86, .4, { metalness: .2 })); car2.position.z = 10.6; train.add(car2);
    scene.add(train);

    // smoke
    const SMOKE = 60, smokePos = new Float32Array(SMOKE * 3), smokeAge = new Float32Array(SMOKE);
    for (let i = 0; i < SMOKE; i++) smokeAge[i] = Math.random();
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
    const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.15, transparent: true, opacity: .5, depthWrite: false }));
    scene.add(smoke);

    // ---------- scenery pools ----------
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    interface Mover { g: THREE.Group; }
    const trees: Mover[] = [], bushes: Mover[] = [], hills: Mover[] = [], clouds: Mover[] = [];
    function makeTree() {
      const g = new THREE.Group();
      g.add(cyl(.16, .24, 1.4, matTrunk, 0, .7, 0, 8));
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.6, 8), matPine); c1.position.y = 2.6; c1.castShadow = true; g.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(.9, 2, 8), matLeaf); c2.position.y = 4; c2.castShadow = true; g.add(c2);
      return g;
    }
    for (let i = 0; i < 70; i++) {
      const g = makeTree(), side = Math.random() < .5 ? -1 : 1;
      g.position.set(side * rand(8.5, 42), 0, rand(-240, 25));
      const s = rand(.8, 1.9); g.scale.setScalar(s); scene.add(g); trees.push({ g });
    }
    const bushGeo = new THREE.SphereGeometry(.85, 8, 6);
    for (let i = 0; i < 90; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(bushGeo, Math.random() < .6 ? matTea : matLeaf);
      b.scale.y = .55; b.castShadow = true; g.add(b);
      const side = Math.random() < .5 ? -1 : 1;
      g.position.set(side * rand(6.2, 30), .25, rand(-240, 25));
      g.scale.setScalar(rand(.8, 1.7)); scene.add(g); bushes.push({ g });
    }
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const h = new THREE.Mesh(new THREE.ConeGeometry(rand(26, 48), rand(20, 42), 7), i % 2 ? matHill : matHill2);
      h.position.y = 6; g.add(h);
      const side = i % 2 ? -1 : 1;
      g.position.set(side * rand(70, 130), 0, -i * 42 - rand(0, 30));
      scene.add(g); hills.push({ g });
    }
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2, 4.2), 12, 10), matCloud);
        s.position.set(j * rand(2, 3.4) - 4, rand(-.6, .6), rand(-1, 1)); s.scale.y = .55; g.add(s);
      }
      g.position.set(rand(-90, 90), rand(26, 44), rand(-260, 20));
      scene.add(g); clouds.push({ g });
    }
    // waterfall
    const falls = new THREE.Group();
    const cliff = box(10, 26, 8, matRock, 0, 8, 0); falls.add(cliff);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 24), new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: .75, roughness: .2, emissive: 0x335566 }));
    water.position.set(3.2, 7, 4.05); falls.add(water);
    const pool = cyl(4.5, 5.5, .5, M(0x3fa7c4, .25), 3.2, -5.4, 6); falls.add(pool);
    falls.position.set(-30, 0, -190); scene.add(falls);

    // ---------- tunnel & bridge ----------
    function makeTunnel() {
      const g = new THREE.Group();
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.4, 1.5, 10, 22, Math.PI), matRock);
      arch.position.y = .4; arch.castShadow = true; g.add(arch);
      g.add(box(3.4, 7, 3, matRock, -7.6, 3, 0)); g.add(box(3.4, 7, 3, matRock, 7.6, 3, 0));
      g.add(box(19, 3.2, 3.2, matHill2, 0, 9.2, 0));
      const sign = box(3.6, .8, .15, matCream, 0, 7.6, -1.7); g.add(sign);
      g.visible = false; scene.add(g); return g;
    }
    const tunnel = makeTunnel();
    const bridge = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const z = -i * 11;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(4.6, .65, 8, 20, Math.PI), matStone);
      arch.rotation.y = Math.PI / 2; arch.rotation.z = Math.PI; arch.position.set(0, -1.2, z); bridge.add(arch);
      bridge.add(box(1.1, 6.4, 1.1, matStone, -4.4, -4.2, z)); bridge.add(box(1.1, 6.4, 1.1, matStone, 4.4, -4.2, z));
    }
    for (const s of [-1, 1]) bridge.add(box(.35, .9, 100, matStone, s * 4.45, .35, -44));
    bridge.visible = false; scene.add(bridge);

    // ---------- pickups & obstacles ----------
    interface Item { g: THREE.Group; lane: number; kind: "gem" | "star" | "leaf" | "rock" | "barrier"; active: boolean; }
    const gemMats = [0xff4d8d, 0x22d3ee, 0xa78bfa, 0xfbbf24, 0x34d399].map(c => M(c, .15, { metalness: .3, emissive: c, emissiveIntensity: .35, flatShading: true }));
    const items: Item[] = [];
    function makeItem(kind: Item["kind"]): Item {
      const g = new THREE.Group();
      if (kind === "gem") { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.55), gemMats[Math.floor(Math.random() * gemMats.length)]); m.castShadow = true; g.add(m); }
      else if (kind === "star") {
        const shape = new THREE.Shape();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? .34 : .72, a = (i / 10) * Math.PI * 2 - Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? shape.lineTo(x, y) : shape.moveTo(x, y); }
        shape.closePath();
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .22, bevelEnabled: false }), M(0xffd23f, .25, { emissive: 0xaa7700, emissiveIntensity: .5 }));
        m.castShadow = true; g.add(m);
      }
      else if (kind === "leaf") { const m = new THREE.Mesh(new THREE.ConeGeometry(.45, 1.1, 6), matTea); m.rotation.z = .6; m.castShadow = true; g.add(m); }
      else if (kind === "rock") { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.95), matRock); m.position.y = .55; m.castShadow = true; g.add(m); const m2 = new THREE.Mesh(new THREE.DodecahedronGeometry(.55), matStone); m2.position.set(.8, .35, .4); g.add(m2); }
      else { g.add(box(1.9, .5, .25, matRed, 0, 1.05, 0)); g.add(box(1.9, .28, .27, matCream, 0, 1.05, 0)); g.add(box(.18, 1.1, .18, matBlack, -.8, .55, 0)); g.add(box(.18, 1.1, .18, matBlack, .8, .55, 0)); }
      g.visible = false; scene.add(g);
      return { g, lane: 1, kind, active: false };
    }
    for (let i = 0; i < 14; i++) items.push(makeItem("gem"));
    for (let i = 0; i < 6; i++) items.push(makeItem("star"));
    for (let i = 0; i < 8; i++) items.push(makeItem("leaf"));
    for (let i = 0; i < 10; i++) items.push(makeItem("rock"));
    for (let i = 0; i < 8; i++) items.push(makeItem("barrier"));

    // sparkles
    const SP = 120, spPos = new Float32Array(SP * 3), spVel = new Float32Array(SP * 3), spLife = new Float32Array(SP);
    const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
    const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xffd23f, size: .32, transparent: true, opacity: .95, depthWrite: false }));
    scene.add(sparks);
    let spIdx = 0;
    const burst = (x: number, y: number, z: number) => {
      for (let n = 0; n < 16; n++) { const i = spIdx = (spIdx + 1) % SP;
        spPos.set([x, y, z], i * 3); spVel.set([rand(-3, 3), rand(1, 5), rand(-3, 3)], i * 3); spLife[i] = 1; }
    };

    // ---------- game state ----------
    const G = {
      lane: 1, x: 0, speed: 0, targetSpeed: 20, distance: 0, score: 0, lives: 3, combo: 0, gems: 0,
      invuln: 0, shake: 0, cam: 0, spawnT: 1.2, tunnelAt: 420, bridgeAt: 900, fallsAt: 650, time: 0, hudT: 0,
    };
    const camNames = ["Chase", "Side", "Driver"];
    const pushHud = () => setHud({ score: Math.floor(G.score), best: Math.max(best0, Math.floor(G.score)), distance: Math.floor(G.distance), speed: Math.round(G.speed * 3.2), lives: G.lives, combo: G.combo, gems: G.gems });

    const spawnRow = () => {
      const z = -215;
      const roll = Math.random();
      if (roll < .42) { // pickup line
        const lane = Math.floor(Math.random() * 3), kind = Math.random() < .18 ? "star" : Math.random() < .35 ? "leaf" : "gem";
        let placed = 0;
        for (const it of items) if (!it.active && it.kind === kind && placed < 5) {
          it.active = true; it.lane = lane; it.g.visible = true;
          it.g.position.set(LANES[lane], 1.25, z - placed * 4.5); placed++;
        }
      } else { // obstacles, always leave a free lane
        const free = Math.floor(Math.random() * 3);
        for (let lane = 0; lane < 3; lane++) {
          if (lane === free || Math.random() < .3) continue;
          const kind = Math.random() < .55 ? "rock" : "barrier";
          const it = items.find(i => !i.active && i.kind === kind); if (!it) continue;
          it.active = true; it.lane = lane; it.g.visible = true;
          it.g.position.set(LANES[lane], 0, z); it.g.rotation.y = rand(0, 3);
        }
        if (Math.random() < .55) { const it = items.find(i => !i.active && i.kind === "gem");
          if (it) { it.active = true; it.lane = free; it.g.visible = true; it.g.position.set(LANES[free], 1.25, z); } }
      }
    };

    const start = () => {
      G.lane = 1; G.x = 0; G.speed = 16; G.targetSpeed = 20; G.distance = 0; G.score = 0;
      G.lives = 3; G.combo = 0; G.gems = 0; G.invuln = 0; G.shake = 0; G.spawnT = 1;
      G.tunnelAt = 420; G.bridgeAt = 900; G.fallsAt = 650;
      items.forEach(i => { i.active = false; i.g.visible = false; });
      tunnel.visible = false; bridge.visible = false; falls.position.z = -190;
      audio(); sHorn(); setPhase("playing"); pushHud();
    };
    const gameOver = () => {
      const final = Math.floor(G.score);
      if (final > best0) localStorage.setItem("ella-odyssey-best", String(final));
      setPhase("over"); pushHud();
    };

    apiRef.current = {
      start,
      pause: () => setPhase(p => p === "playing" ? "paused" : p === "paused" ? "playing" : p),
      move: d => { if (phaseRef.current === "playing") { G.lane = THREE.MathUtils.clamp(G.lane + d, 0, 2); tone(440, .07, "sine", .05, 120); } },
      boost: v => { G.targetSpeed = THREE.MathUtils.clamp(G.targetSpeed + v, 12, 46); },
      horn: () => { audio(); sHorn(); },
      camera: () => { G.cam = (G.cam + 1) % 3; setCamName(camNames[G.cam]); },
    };

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
      if (k === "arrowleft" || k === "a") apiRef.current?.move(-1);
      else if (k === "arrowright" || k === "d") apiRef.current?.move(1);
      else if (k === "arrowup" || k === "w") apiRef.current?.boost(4);
      else if (k === "arrowdown" || k === "s") apiRef.current?.boost(-4);
      else if (k === " ") apiRef.current?.horn();
      else if (k === "c") apiRef.current?.camera();
      else if (k === "p" || k === "escape") apiRef.current?.pause();
      else if (k === "enter" && phaseRef.current !== "playing") start();
    };
    window.addEventListener("keydown", onKey);
    let touchX = 0, touchY = 0;
    const onTS = (e: TouchEvent) => { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; };
    const onTE = (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
      if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) apiRef.current?.move(dx > 0 ? 1 : -1);
      else if (Math.abs(dy) > 35) apiRef.current?.boost(dy < 0 ? 4 : -4);
    };
    renderer.domElement.addEventListener("touchstart", onTS, { passive: true });
    renderer.domElement.addEventListener("touchend", onTE, { passive: true });
    const onResize = () => { camera.aspect = mount.clientWidth / mount.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(mount.clientWidth, mount.clientHeight); };
    window.addEventListener("resize", onResize);

    // ---------- loop ----------
    const clock = new THREE.Clock(); let raf = 0;
    const tmpColor = new THREE.Color();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), .05); G.time += dt;
      const playing = phaseRef.current === "playing";
      const menuCruise = phaseRef.current === "menu" || phaseRef.current === "over";
      if (playing) {
        G.targetSpeed = Math.min(46, G.targetSpeed + dt * .14); // gentle auto-accelerate
        G.speed += (G.targetSpeed - G.speed) * Math.min(1, dt * 1.6);
        G.distance += G.speed * dt; G.score += G.speed * dt * .55;
        G.invuln = Math.max(0, G.invuln - dt);
        G.spawnT -= dt * (G.speed / 20);
        if (G.spawnT <= 0) { spawnRow(); G.spawnT = rand(.85, 1.35); }
        if (G.distance > G.tunnelAt && !tunnel.visible) { tunnel.visible = true; tunnel.position.z = -215; G.tunnelAt = G.distance + rand(750, 1150); }
        if (G.distance > G.bridgeAt && !bridge.visible) { bridge.visible = true; bridge.position.z = -215; G.bridgeAt = G.distance + rand(1200, 1700); }
        if (G.distance > G.fallsAt) { falls.position.z = -215; G.fallsAt = G.distance + rand(900, 1400); }
        G.hudT -= dt; if (G.hudT <= 0) { G.hudT = .12; pushHud(); }
      } else if (menuCruise) { G.speed += (13 - G.speed) * dt; }
      else G.speed += (0 - G.speed) * Math.min(1, dt * 3);
      const v = G.speed * dt;

      // train motion
      G.x += (LANES[G.lane] - G.x) * Math.min(1, dt * 7);
      train.position.x = G.x;
      train.position.y = Math.abs(Math.sin(G.time * (4 + G.speed * .35))) * .05;
      train.rotation.z = (LANES[G.lane] - G.x) * -.045;
      engine.rotation.y = (LANES[G.lane] - G.x) * .05;
      car1.position.x = (train.position.x - car1.position.x) * 0 + Math.sin(G.time * 2.2) * .03;
      train.visible = !(G.invuln > 0 && Math.floor(G.time * 12) % 2 === 0);

      // smoke
      for (let i = 0; i < SMOKE; i++) {
        smokeAge[i] += dt * (0.55 + G.speed * .012); if (smokeAge[i] > 1) smokeAge[i] = 0;
        const a = smokeAge[i];
        smokePos[i * 3] = G.x + Math.sin(a * 9 + i) * .35 * a;
        smokePos[i * 3 + 1] = 3.1 + a * 4.6;
        smokePos[i * 3 + 2] = -2.15 + a * (7 + G.speed * .35);
      }
      smokeGeo.attributes.position.needsUpdate = true;

      // world movement
      for (const s of segs) {
        s.g.position.z += v;
        if (s.g.position.z > 25) s.g.position.z -= SEG_LEN * SEG_N;
        const onBridge = bridge.visible && s.g.position.z < bridge.position.z + 6 && s.g.position.z > bridge.position.z - 96;
        s.bank.visible = !onBridge;
      }
      const recycle = (arr: Mover[], span: number, minX: number, maxX: number) => {
        for (const o of arr) { o.g.position.z += v; if (o.g.position.z > 30) { o.g.position.z -= span; const side = Math.random() < .5 ? -1 : 1; o.g.position.x = side * rand(minX, maxX); } }
      };
      recycle(trees, 265, 8.5, 42); recycle(bushes, 265, 6.2, 30);
      for (const h of hills) { h.g.position.z += v * .92; if (h.g.position.z > 60) h.g.position.z -= 680; }
      for (const c of clouds) { c.g.position.z += v * .35 + dt * 1.2; c.g.position.x += dt * .7; if (c.g.position.z > 40) { c.g.position.z = -260; c.g.position.x = rand(-90, 90); } if (c.g.position.x > 120) c.g.position.x = -120; }
      falls.position.z += v; if (falls.position.z > 45) falls.position.z = -400;
      water.position.y = 7 + Math.sin(G.time * 6) * .15;
      if (tunnel.visible) { tunnel.position.z += v; if (tunnel.position.z > 30) tunnel.visible = false; }
      if (bridge.visible) { bridge.position.z += v; if (bridge.position.z > 115) bridge.visible = false; }

      // items
      for (const it of items) {
        if (!it.active) continue;
        it.g.position.z += v;
        if (it.kind === "gem" || it.kind === "star" || it.kind === "leaf") {
          it.g.rotation.y += dt * 3.2; it.g.position.y = 1.25 + Math.sin(G.time * 3.4 + it.g.position.z * .2) * .18;
        }
        if (playing && Math.abs(it.g.position.z) < 1.7 && Math.abs(it.g.position.x - G.x) < 1.25) {
          if (it.kind === "rock" || it.kind === "barrier") {
            if (G.invuln <= 0) {
              G.lives--; G.combo = 0; G.invuln = 1.6; G.shake = 1; G.targetSpeed = Math.max(13, G.targetSpeed - 7);
              sCrash(); burst(G.x, 1.2, -1); setFlash(true); setTimeout(() => setFlash(false), 220); pushHud();
              if (G.lives <= 0) gameOver();
            }
          } else {
            G.combo++; G.gems++;
            const pts = (it.kind === "star" ? 50 : it.kind === "leaf" ? 15 : 25) * (1 + Math.floor(G.combo / 5));
            G.score += pts; sPickup(G.combo); burst(it.g.position.x, 1.4, 0); pushHud();
          }
          it.active = false; it.g.visible = false; continue;
        }
        if (it.g.position.z > 18) {
          if (playing && (it.kind === "gem" || it.kind === "star")) G.combo = 0;
          it.active = false; it.g.visible = false;
        }
      }
      // sparks
      for (let i = 0; i < SP; i++) {
        if (spLife[i] <= 0) { spPos[i * 3 + 1] = -50; continue; }
        spLife[i] -= dt * 1.4;
        spPos[i * 3] += spVel[i * 3] * dt; spPos[i * 3 + 1] += spVel[i * 3 + 1] * dt; spPos[i * 3 + 2] += (spVel[i * 3 + 2] + G.speed * .6) * dt;
        spVel[i * 3 + 1] -= 7 * dt;
      }
      spGeo.attributes.position.needsUpdate = true;

      // sky / sunset cycle + tunnel darkness
      const cycle = playing || menuCruise ? (G.distance % 4200) / 4200 : 0;
      if (cycle < .55) tmpColor.copy(skyDay).lerp(skyDusk, Math.max(0, (cycle - .3) / .25));
      else if (cycle < .8) tmpColor.copy(skyDusk).lerp(skyNight, (cycle - .55) / .25);
      else tmpColor.copy(skyNight).lerp(skyDay, (cycle - .8) / .2);
      const inTunnel = tunnel.visible && Math.abs(tunnel.position.z) < 9;
      if (inTunnel) tmpColor.lerp(new THREE.Color(0x11131c), .82);
      (scene.background as THREE.Color).copy(tmpColor);
      scene.fog!.color.copy(tmpColor).lerp(new THREE.Color(0xffffff), .18);
      const dark = cycle > .55 && cycle < .92 ? .45 : 1;
      hemi.intensity += ((inTunnel ? .22 : 1.05 * dark) - hemi.intensity) * dt * 4;
      sun.intensity += ((inTunnel ? .15 : 2.1 * dark) - sun.intensity) * dt * 4;
      beam.intensity = (dark < 1 || inTunnel) ? 60 : 0;
      sunBall.position.y = 42 - cycle * 34;
      sunBall.position.x = 55 - cycle * 70;

      // camera
      G.shake = Math.max(0, G.shake - dt * 2.2);
      const shX = (Math.random() - .5) * G.shake * .7, shY = (Math.random() - .5) * G.shake * .7;
      const sway = Math.sin(G.time * 1.4) * .22;
      if (G.cam === 0) { camera.position.set(G.x * .55 + sway + shX, 6.4 + shY, 16.5); camera.lookAt(G.x * .8, 1.6, -22); }
      else if (G.cam === 1) { camera.position.set(17 + shX, 4.6 + shY, 3.5); camera.lookAt(G.x, 1.6, -4); }
      else { camera.position.set(G.x + shX, 3.15 + shY, 2.2); camera.lookAt(G.x + (LANES[G.lane] - G.x) * .6, 1.7, -30); }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("touchstart", onTS);
      renderer.domElement.removeEventListener("touchend", onTE);
      renderer.dispose(); mount.removeChild(renderer.domElement);
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
    };
  }, []);

  const btn = useCallback((fn: () => void) => (e: React.MouseEvent) => { e.preventDefault(); fn(); }, []);

  return (
    <div className="game-shell">
      <div ref={mountRef} className="canvas-wrap" />
      {flash && <div className="flash" />}

      <div className="hud-top">
        <div className="glass stat"><span>Score</span><strong>{hud.score.toLocaleString()}</strong></div>
        <div className="glass stat"><span>Distance</span><strong>{hud.distance.toLocaleString()} m</strong></div>
        <div className="glass stat hide-sm"><span>Gems</span><strong>◆ {hud.gems}</strong></div>
        <div className="glass stat hide-sm"><span>Combo</span><strong className={hud.combo >= 5 ? "combo-hot" : ""}>×{1 + Math.floor(hud.combo / 5)} <small>({hud.combo})</small></strong></div>
        <div className="glass stat"><span>Lives</span><strong className="lives">{"♥".repeat(Math.max(0, hud.lives))}<i>{"♥".repeat(Math.max(0, 3 - hud.lives))}</i></strong></div>
      </div>

      <div className="hud-side">
        <button className="glass icon-btn" title="Sound on/off" onClick={() => setSound(s => !s)}>{sound ? "🔊" : "🔇"}</button>
        <button className="glass icon-btn" title="Camera (C)" onClick={btn(() => apiRef.current?.camera())}>📷</button>
        {(phase === "playing" || phase === "paused") && (
          <button className="glass icon-btn" title="Pause (P)" onClick={btn(() => apiRef.current?.pause())}>{phase === "paused" ? "▶" : "⏸"}</button>
        )}
      </div>

      <div className="speedo glass">
        <strong>{hud.speed}</strong><span>km/h</span>
        <div className="speed-bar"><div style={{ width: `${Math.min(100, hud.speed / 1.5)}%` }} /></div>
        <small>{camName} cam</small>
      </div>

      {phase === "playing" && (
        <div className="touch-controls">
          <button onClick={btn(() => apiRef.current?.move(-1))} aria-label="Move left">◀</button>
          <button onClick={btn(() => apiRef.current?.horn())} aria-label="Horn">📯</button>
          <button onClick={btn(() => apiRef.current?.move(1))} aria-label="Move right">▶</button>
        </div>
      )}

      {phase === "menu" && (
        <div className="overlay">
          <div className="panel">
            <p className="eyebrow">SRI LANKA HILL COUNTRY RAILWAY</p>
            <h1>Ella <span>Odyssey</span></h1>
            <p className="tagline">Drive the famous blue train from Kandy to Ella — through tea estates, tunnels and over the Nine Arches Bridge. Collect gems, dodge the rocks, and chase the sunset.</p>
            <div className="controls-grid">
              <div><kbd>◀</kbd><kbd>▶</kbd><span>Switch lane</span></div>
              <div><kbd>▲</kbd><kbd>▼</kbd><span>Speed up / slow</span></div>
              <div><kbd>Space</kbd><span>Train horn</span></div>
              <div><kbd>C</kbd><span>Camera view</span></div>
              <div><kbd>P</kbd><span>Pause</span></div>
              <div><kbd>Swipe</kbd><span>On mobile</span></div>
            </div>
            {hud.best > 0 && <p className="best">🏆 Best score: {hud.best.toLocaleString()}</p>}
            <button className="start-btn" onClick={btn(() => apiRef.current?.start())}>🚂 Start the Journey</button>
          </div>
        </div>
      )}

      {phase === "paused" && (
        <div className="overlay dim">
          <div className="panel small">
            <h2>Paused</h2>
            <p className="tagline">The train is waiting at the station.</p>
            <button className="start-btn" onClick={btn(() => apiRef.current?.pause())}>▶ Resume</button>
            <button className="ghost-btn" onClick={btn(() => apiRef.current?.start())}>↻ Restart</button>
          </div>
        </div>
      )}

      {phase === "over" && (
        <div className="overlay dim">
          <div className="panel small">
            <p className="eyebrow">JOURNEY COMPLETE</p>
            <h2>End of the Line</h2>
            <div className="final-grid">
              <div><span>Score</span><strong>{hud.score.toLocaleString()}</strong></div>
              <div><span>Best</span><strong>{hud.best.toLocaleString()}</strong></div>
              <div><span>Distance</span><strong>{hud.distance.toLocaleString()} m</strong></div>
              <div><span>Gems</span><strong>◆ {hud.gems}</strong></div>
            </div>
            {hud.score >= hud.best && hud.score > 0 && <p className="best">🎉 New best score!</p>}
            <button className="start-btn" onClick={btn(() => apiRef.current?.start())}>🚂 Ride Again</button>
          </div>
        </div>
      )}
    </div>
  );
}
