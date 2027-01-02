(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // DEFILADE STEP 2 — VOLUMETRIC LIT SMOKE, RIBBON TRAILS & CONTINUOUS TRACKS (G13)
  // - Khói nổ 3D dạng khối đa diện lồi lõm tự nhiên (InstancedMesh, 1 draw call) nhận ánh nắng mặt trời & đổ bóng thật
  // - Chớp cầu lửa trắng–vàng siêu sáng + tia đất đá văng hình rẻ quạt đặc trưng Defilade
  // - Vệt khói tên lửa (MLRS, ICBM, SAM, đạn pháo) dạng dải ruy-băng liền mạch (Camera-Facing Ribbon Mesh)
  // - Vệt xích xe tăng & bánh xe cơ giới cong mượt liên tục trên cát/đất (1 Mesh vòng đệm, tự mờ trên GPU)
  // - Tối ưu chặt chẽ cho điện thoại với Particle Pooling & LOD theo khoảng cách camera
  const EffectsManager = {
    projectiles: [],
    bombs: [],
    wrecks: [],
    corpses: [],
    scars: [],
    plumeEmitters: [],
    damagedStructures: [],

    // Bể tái sử dụng (Object Pools)
    puffPool: [],
    activePuffs: [],
    flashPool: [],
    activeFlashes: [],
    lightPool: [],
    activeLights: [],
    ringPool: [],
    activeRings: [],
    debrisPool: [],
    activeDebris: [],
    sparkPool: [],
    activeSparks: [],
    tracerPool: [],
    activeTracers: [],

    // Bước 2 — Khói nổ 3D sáng-tối (InstancedMesh)
    MAX_VOL_PUFFS: 240,
    volSmokeMesh: null,
    volPuffs: [],
    _dummy: null,
    _colorTmp: null,
    _vecTmp1: null,
    _vecTmp2: null,
    _vecTmp3: null,

    // Bước 2 — Tia đất đá văng hình rẻ quạt (Fan Spikes)
    spikePool: [],
    activeSparksFan: [],

    // Bước 2 — Dải ruy-băng khói tên lửa liền mạch (Pooled Ribbon Meshes)
    RIBBON_POOL_SIZE: 28,
    RIBBON_MAX_PTS: 46,
    ribbonPool: [],
    activeRibbons: [],
    ribbonMat: null,
    ribbonTex: null,

    // Bước 2 — Vệt bánh xe / xích cong mượt liên tục (1 Ring-Buffer Mesh, 1 Draw Call)
    MAX_TRACK_QUADS: 1800,
    trackMesh: null,
    trackGeo: null,
    trackMat: null,
    trackTex: null,
    trackCursor: 0,
    trackClock: 0,

    smokeTexVariants: [],
    fireTexVariants: [],
    dustTex: null,
    gunSmokeTex: null,
    ringTex: null,
    flashCoreTex: null,
    sharedGeos: {},
    sharedMats: {},
    tmpColor: null,

    init: function () {
      this.projectiles = [];
      this.bombs = [];
      this.wrecks = [];
      this.corpses = [];
      this.scars = [];
      this.plumeEmitters = [];
      this.damagedStructures = [];
      this.volPuffs = [];
      this.activeSparksFan = [];
      this.activeRibbons = [];
      this.trackCursor = 0;
      this.trackClock = 0;

      this.tmpColor = new THREE.Color();
      this._colorTmp = new THREE.Color();
      this._dummy = new THREE.Object3D();
      this._vecTmp1 = new THREE.Vector3();
      this._vecTmp2 = new THREE.Vector3();
      this._vecTmp3 = new THREE.Vector3();

      this.buildTextures();
      this.buildPools();
      this.buildVolumetricSmokeSystem();
      this.buildFanSpikePool();
      this.buildMissileRibbonPool();
      this.buildContinuousTrackSystem();
    },

    // Dọn sạch các hiệu ứng động (vệt xích, xác xe, hố bom, khói 3D, ruy-băng) khi tạo trận mới hoặc đổi bản đồ
    resetDynamicEffects: function () {
      const scene = Game.Engine.scene;

      for (let i = 0; i < this.projectiles.length; i++) scene.remove(this.projectiles[i].mesh);
      this.projectiles = [];
      for (let i = 0; i < this.bombs.length; i++) scene.remove(this.bombs[i].mesh);
      this.bombs = [];
      for (let i = 0; i < this.wrecks.length; i++) scene.remove(this.wrecks[i].mesh);
      this.wrecks = [];
      for (let i = 0; i < this.corpses.length; i++) scene.remove(this.corpses[i].mesh);
      this.corpses = [];
      for (let i = 0; i < this.scars.length; i++) scene.remove(this.scars[i]);
      this.scars = [];
      this.plumeEmitters = [];
      this.damagedStructures = [];

      // Reset khói 3D
      this.volPuffs = [];
      if (this.volSmokeMesh) this.volSmokeMesh.count = 0;

      // Reset tia rẻ quạt
      for (let i = 0; i < this.activeSparksFan.length; i++) {
        this.activeSparksFan[i].active = false;
        this.activeSparksFan[i].mesh.visible = false;
      }
      this.activeSparksFan = [];

      // Reset ruy-băng tên lửa
      for (let i = 0; i < this.activeRibbons.length; i++) {
        const rb = this.activeRibbons[i];
        rb.active = false;
        rb.points.length = 0;
        rb.mesh.visible = false;
      }
      this.activeRibbons = [];

      // Reset vệt bánh xe liên tục
      this.clearVehicleTracks();

      // Reset bể hạt sprite/chớp/đèn/vòng/mảnh vỡ/tia lửa/đạn
      for (let i = 0; i < this.activePuffs.length; i++) { this.activePuffs[i].active = false; this.activePuffs[i].sprite.visible = false; }
      this.activePuffs = [];
      for (let i = 0; i < this.activeFlashes.length; i++) { this.activeFlashes[i].active = false; this.activeFlashes[i].sprite.visible = false; }
      this.activeFlashes = [];
      for (let i = 0; i < this.activeLights.length; i++) { this.activeLights[i].active = false; this.activeLights[i].light.visible = false; this.activeLights[i].light.intensity = 0; }
      this.activeLights = [];
      for (let i = 0; i < this.activeRings.length; i++) { this.activeRings[i].active = false; this.activeRings[i].mesh.visible = false; }
      this.activeRings = [];
      for (let i = 0; i < this.activeDebris.length; i++) { this.activeDebris[i].active = false; this.activeDebris[i].mesh.visible = false; }
      this.activeDebris = [];
      for (let i = 0; i < this.activeSparks.length; i++) { this.activeSparks[i].active = false; this.activeSparks[i].mesh.visible = false; }
      this.activeSparks = [];
      for (let i = 0; i < this.activeTracers.length; i++) { this.activeTracers[i].active = false; this.activeTracers[i].mesh.visible = false; this.activeTracers[i].onImpact = null; }
      this.activeTracers = [];
    },

    getLimits: function () {
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      if (q === "low") {
        return { puffs: 85, volPuffs: 80, spikes: 16, sparks: 24, debris: 18, rings: 6, lights: 2, wrecks: 6, corpses: 8, scars: 18, lodMult: 0.55 };
      }
      if (q === "medium") {
        return { puffs: 145, volPuffs: 155, spikes: 32, sparks: 48, debris: 36, rings: 10, lights: 4, wrecks: 10, corpses: 12, scars: 30, lodMult: 0.80 };
      }
      return { puffs: 210, volPuffs: this.MAX_VOL_PUFFS, spikes: 48, sparks: 72, debris: 56, rings: 14, lights: 6, wrecks: 14, corpses: 18, scars: 44, lodMult: 1.0 };
    },

    // LOD theo khoảng cách từ Camera tới điểm phát hiệu ứng
    getCameraLOD: function (x, z) {
      if (!Game.CameraController || !Game.CameraController.target) return { dist: 100, detail: 1.0, allowLight: true, allowSparks: true };
      const ct = Game.CameraController.target;
      const dist = Math.hypot((x || 0) - ct.x, (z || 0) - ct.z);
      if (dist > 540) return { dist: dist, detail: 0.38, allowLight: false, allowSparks: false };
      if (dist > 340) return { dist: dist, detail: 0.65, allowLight: false, allowSparks: false };
      if (dist > 220) return { dist: dist, detail: 0.88, allowLight: true, allowSparks: true };
      return { dist: dist, detail: 1.0, allowLight: true, allowSparks: true };
    },

    // ==================== 1. TẠO TEXTURE THỦ TỤC ĐA DẠNG ====================
    buildTextures: function () {
      this.smokeTexVariants = [
        this.makeVolumetricSmokeTex(11),
        this.makeVolumetricSmokeTex(29),
        this.makeVolumetricSmokeTex(47),
        this.makeVolumetricSmokeTex(73)
      ];
      this.fireTexVariants = [
        this.makeFireballTex(false),
        this.makeFireballTex(true)
      ];
      this.dustTex = this.makeVolumetricSmokeTex(91);
      this.gunSmokeTex = this.makeGunSmokeTex();
      this.flashCoreTex = this.makeFlashCoreTex();
      this.ringTex = this.makeDustRingTex();
      this.ribbonTex = this.makeRibbonSmokeTex();
      this.trackTex = this.makeTrackTreadTex();
    },

    makeVolumetricSmokeTex: function (seed) {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");

      const rand = (n) => {
        const s = Math.sin((seed + n) * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + rand(i) * 0.7;
        const rad = 14 + rand(i + 10) * 18;
        const cx = 64 + Math.cos(angle) * rad;
        const cy = 68 + Math.sin(angle) * rad * 0.85;
        const r = 24 + rand(i + 20) * 18;
        const g = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
        g.addColorStop(0.0, "rgba(185, 182, 178, 0.56)");
        g.addColorStop(0.45, "rgba(115, 112, 108, 0.42)");
        g.addColorStop(0.82, "rgba(62, 60, 58, 0.16)");
        g.addColorStop(1.0, "rgba(40, 38, 36, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 5; i++) {
        const cx = 50 + rand(i + 40) * 28;
        const cy = 44 + rand(i + 50) * 26;
        const r = 18 + rand(i + 60) * 16;
        const g = ctx.createRadialGradient(cx, cy - r * 0.2, 2, cx, cy, r);
        g.addColorStop(0.0, "rgba(232, 228, 222, 0.48)");
        g.addColorStop(0.55, "rgba(155, 152, 148, 0.24)");
        g.addColorStop(1.0, "rgba(90, 88, 84, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    makeFireballTex: function (ragged) {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");

      const blobs = ragged
        ? [[64, 64, 52], [44, 56, 32], [84, 58, 30], [58, 42, 30], [70, 82, 28], [48, 78, 24]]
        : [[64, 64, 54], [52, 54, 34], [76, 62, 32], [62, 74, 30]];

      blobs.forEach((b, idx) => {
        const g = ctx.createRadialGradient(b[0], b[1], 2, b[0], b[1], b[2]);
        if (idx === 0) {
          g.addColorStop(0.0, "rgba(255, 254, 232, 1.0)");
          g.addColorStop(0.28, "rgba(255, 218, 102, 0.98)");
          g.addColorStop(0.58, "rgba(244, 114, 28, 0.80)");
          g.addColorStop(0.84, "rgba(170, 38, 12, 0.34)");
          g.addColorStop(1.0, "rgba(70, 14, 8, 0)");
        } else {
          g.addColorStop(0.0, "rgba(255, 232, 140, 0.74)");
          g.addColorStop(0.45, "rgba(238, 100, 22, 0.52)");
          g.addColorStop(0.82, "rgba(145, 32, 10, 0.18)");
          g.addColorStop(1.0, "rgba(50, 10, 5, 0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2);
        ctx.fill();
      });

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    // Chớp cầu lửa trắng-vàng siêu sáng kiểu Defilade (bloom giả bằng AdditiveBlending, không tốn post-processing)
    makeFlashCoreTex: function () {
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0.0, "rgba(255, 255, 248, 1.0)");
      g.addColorStop(0.24, "rgba(255, 244, 192, 0.98)");
      g.addColorStop(0.48, "rgba(255, 192, 82, 0.74)");
      g.addColorStop(0.76, "rgba(238, 108, 28, 0.28)");
      g.addColorStop(1.0, "rgba(195, 52, 8, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    makeGunSmokeTex: function () {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const ctx = c.getContext("2d");
      [[32, 32, 22], [24, 28, 15], [40, 34, 15], [30, 38, 14]].forEach(b => {
        const g = ctx.createRadialGradient(b[0], b[1], 1, b[0], b[1], b[2]);
        g.addColorStop(0, "rgba(182, 180, 174, 0.44)");
        g.addColorStop(0.6, "rgba(135, 134, 128, 0.18)");
        g.addColorStop(1, "rgba(100, 100, 96, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2);
        ctx.fill();
      });
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    makeDustRingTex: function () {
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const rOff = 44 + (i % 3) * 3;
        const cx = 64 + Math.cos(a) * rOff;
        const cy = 64 + Math.sin(a) * rOff;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
        g.addColorStop(0, "rgba(196, 170, 132, 0.56)");
        g.addColorStop(0.65, "rgba(155, 132, 98, 0.24)");
        g.addColorStop(1, "rgba(120, 100, 75, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    // Texture dải khói liền mạch cho tên lửa (mềm mịn ở hai mép ngang, gợn cuộn dọc thân)
    makeRibbonSmokeTex: function () {
      const w = 128, h = 64;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = (y / (h - 1)) * 2 - 1; // -1..1 ngang dải ruy-băng
        const crossProfile = Math.pow(Math.max(0, 1 - v * v), 1.45);
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const wave1 = Math.sin(u * Math.PI * 6 + v * 2.2) * 0.16;
          const wave2 = Math.cos(u * Math.PI * 14 - v * 3.8) * 0.10;
          const billow = Math.max(0, Math.min(1, crossProfile * (0.86 + wave1 + wave2)));
          const bright = Math.floor(225 + (1 - Math.abs(v)) * 28 + wave1 * 20);
          const idx = (y * w + x) * 4;
          img.data[idx]     = Math.min(255, bright);
          img.data[idx + 1] = Math.min(255, bright - 2);
          img.data[idx + 2] = Math.min(255, bright - 5);
          img.data[idx + 3] = Math.floor(billow * 245);
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    },

    // Texture gai xích & rãnh lốp hằn sâu lên cát/đất (lặp liên tục theo chiều dài quãng đường xe đi)
    makeTrackTreadTex: function () {
      const w = 64, h = 64;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        // Các đốt gai xích ngang lặp đều dọc theo V
        const rib = (y % 8 < 5) ? 1.0 : 0.42;
        for (let x = 0; x < w; x++) {
          const u = (x / (w - 1)) * 2 - 1; // -1..1 ngang mặt xích
          const absU = Math.abs(u);
          // Viền 2 mép cát nén nổi nhẹ, lõi rãnh hằn rõ
          const edgeMask = Math.max(0, Math.min(1, (1.0 - absU) * 4.5));
          const centerGroove = absU < 0.14 ? 0.55 : 1.0;
          const alpha = edgeMask * (0.45 + 0.55 * rib) * centerGroove;
          const idx = (y * w + x) * 4;
          img.data[idx] = 255;
          img.data[idx + 1] = 255;
          img.data[idx + 2] = 255;
          img.data[idx + 3] = Math.floor(Math.max(0, Math.min(1, alpha)) * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    },

    // ==================== 2. KHỞI TẠO CÁC BỂ PARTICLE & HỆ THỐNG BƯỚC 2 ====================

    // 2A. Khói nổ khối 3D có sáng–tối & đổ bóng (1 InstancedMesh = 1 Draw Call, bề mặt cầu mượt hữu cơ)
    buildVolumetricSmokeSystem: function () {
      const scene = Game.Engine.scene;
      // SphereGeometry có chỉ mục đỉnh dùng chung -> giữ bình thường mượt mịn (không bị tam giác phẳng như golf ball)
      const geo = new THREE.SphereGeometry(1.0, 12, 9);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const bump = 0.88 + 0.14 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.9 - vx * 1.7);
        pos.setXYZ(i, vx * bump, vy * bump, vz * bump);
      }
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.96,
        metalness: 0.0,
        flatShading: false
      });

      const mesh = new THREE.InstancedMesh(geo, mat, this.MAX_VOL_PUFFS);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      // Cấp phát sẵn instanceColor trên WebGL ngay từ đầu
      const initZero = new THREE.Matrix4().makeScale(0, 0, 0);
      const initCol = new THREE.Color(0xffffff);
      for (let i = 0; i < this.MAX_VOL_PUFFS; i++) {
        mesh.setMatrixAt(i, initZero);
        mesh.setColorAt(i, initCol);
      }
      mesh.count = 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      scene.add(mesh);
      this.volSmokeMesh = mesh;
      this.volPuffs = [];
    },

    spawnVolumetricPuff: function (opts) {
      if (!this.volSmokeMesh) return null;
      const lim = this.getLimits();
      if (this.volPuffs.length >= lim.volPuffs) {
        this.volPuffs.shift();
      }
      const p = {
        x: opts.pos.x,
        y: opts.pos.y,
        z: opts.pos.z,
        vx: opts.vx || 0,
        vy: opts.vy || 0,
        vz: opts.vz || 0,
        drag: opts.drag !== undefined ? opts.drag : 0.9,
        buoyancy: opts.buoyancy || 0,
        capY: opts.capY !== undefined ? opts.capY : (opts.pos.y + 38),
        spreadRate: opts.spreadRate || 0,
        age: 0,
        life: opts.life || 3.8,
        scaleMin: opts.scaleMin || 0.7,
        scalePeak: opts.scalePeak || 2.8,
        squashY: opts.squashY !== undefined ? opts.squashY : (0.82 + Math.random() * 0.28),
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        rsx: (Math.random() - 0.5) * 1.1,
        rsy: (Math.random() - 0.5) * 1.2,
        rsz: (Math.random() - 0.5) * 0.9,
        cStart: new THREE.Color(opts.cStart !== undefined ? opts.cStart : 0x3b3530),
        cMid:   new THREE.Color(opts.cMid   !== undefined ? opts.cMid   : 0x7a7064),
        cEnd:   new THREE.Color(opts.cEnd   !== undefined ? opts.cEnd   : 0xb5a68e)
      };
      this.volPuffs.push(p);
      return p;
    },

    // 2B. Bể tia đất đá & lửa văng hình rẻ quạt kiểu Defilade
    buildFanSpikePool: function () {
      const scene = Game.Engine.scene;
      const spikeGeo = new THREE.ConeGeometry(0.26, 3.6, 5);
      spikeGeo.rotateX(Math.PI / 2); // Mũi nhọn hướng về +Z để lookAt thẳng theo vận tốc
      this.sharedGeos.fanSpike = spikeGeo;
      this.sharedMats.spikeDirt = new THREE.MeshStandardMaterial({ color: 0x45382a, roughness: 0.95, flatShading: true });
      this.sharedMats.spikeFire = new THREE.MeshBasicMaterial({ color: 0xffb84d });

      this.spikePool = [];
      this.activeSparksFan = [];
      for (let i = 0; i < 48; i++) {
        const m = new THREE.Mesh(spikeGeo, this.sharedMats.spikeDirt);
        m.castShadow = false;
        m.visible = false;
        scene.add(m);
        this.spikePool.push({
          mesh: m, active: false,
          vx: 0, vy: 0, vz: 0,
          age: 0, life: 0.65,
          baseW: 1.0, baseLen: 1.0
        });
      }
    },

    spawnImpactFanSpikes: function (pos, count, power, isFiery) {
      const lim = this.getLimits();
      const lod = this.getCameraLOD(pos.x, pos.z);
      const n = Math.max(3, Math.round(count * lim.lodMult * lod.detail));

      for (let i = 0; i < n; i++) {
        let sk = null;
        if (this.activeSparksFan.length < lim.spikes) {
          for (let k = 0; k < this.spikePool.length; k++) {
            if (!this.spikePool[k].active) { sk = this.spikePool[k]; break; }
          }
        }
        if (!sk) break;

        sk.active = true;
        sk.age = 0;
        sk.life = 0.42 + Math.random() * 0.45;
        const angle = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const elev = 0.42 + Math.random() * 0.72; // Rẻ quạt 24°–65°
        const spd = power * (0.65 + Math.random() * 0.75);
        sk.vx = Math.cos(angle) * Math.cos(elev) * spd;
        sk.vy = Math.sin(elev) * spd * 1.15;
        sk.vz = Math.sin(angle) * Math.cos(elev) * spd;
        sk.baseW = 0.65 + Math.random() * 0.75;
        sk.baseLen = (0.85 + Math.random() * 1.25) * Math.min(1.8, power / 16);

        sk.mesh.material = (isFiery && i % 3 === 0) ? this.sharedMats.spikeFire : this.sharedMats.spikeDirt;
        sk.mesh.position.set(pos.x + Math.cos(angle) * 0.8, pos.y + 0.55, pos.z + Math.sin(angle) * 0.8);
        sk.mesh.scale.set(sk.baseW, sk.baseW, sk.baseLen);
        sk.mesh.lookAt(sk.mesh.position.x + sk.vx, sk.mesh.position.y + sk.vy, sk.mesh.position.z + sk.vz);
        sk.mesh.visible = true;
        this.activeSparksFan.push(sk);
      }
    },

    // 2C. Dải khói tên lửa liền mạch (Camera-Facing Ribbon ShaderMaterial)
    buildMissileRibbonPool: function () {
      const scene = Game.Engine.scene;

      this.ribbonMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: this.ribbonTex }
        },
        vertexShader: [
          "attribute float aAlpha;",
          "attribute vec3 aColor;",
          "varying vec2 vUv;",
          "varying float vAlpha;",
          "varying vec3 vColor;",
          "void main() {",
          "  vUv = uv;",
          "  vAlpha = aAlpha;",
          "  vColor = aColor;",
          "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
          "}"
        ].join("\n"),
        fragmentShader: [
          "uniform sampler2D uMap;",
          "varying vec2 vUv;",
          "varying float vAlpha;",
          "varying vec3 vColor;",
          "void main() {",
          "  if (vAlpha <= 0.005) discard;",
          "  vec4 tex = texture2D(uMap, vUv);",
          "  float a = tex.a * vAlpha;",
          "  if (a <= 0.005) discard;",
          "  gl_FragColor = vec4(tex.rgb * vColor, a);",
          "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });

      this.ribbonPool = [];
      this.activeRibbons = [];
      const maxPts = this.RIBBON_MAX_PTS;
      const vertCount = maxPts * 2;
      const idxCount = (maxPts - 1) * 6;
      const baseIndices = new Uint16Array(idxCount);
      for (let i = 0; i < maxPts - 1; i++) {
        const v0 = i * 2;
        const o = i * 6;
        baseIndices[o]     = v0;
        baseIndices[o + 1] = v0 + 1;
        baseIndices[o + 2] = v0 + 2;
        baseIndices[o + 3] = v0 + 1;
        baseIndices[o + 4] = v0 + 3;
        baseIndices[o + 5] = v0 + 2;
      }

      for (let r = 0; r < this.RIBBON_POOL_SIZE; r++) {
        const geo = new THREE.BufferGeometry();
        const posArr = new Float32Array(vertCount * 3);
        const uvArr  = new Float32Array(vertCount * 2);
        const aArr   = new Float32Array(vertCount);
        const colArr = new Float32Array(vertCount * 3);

        geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute("uv",       new THREE.BufferAttribute(uvArr, 2));
        geo.setAttribute("aAlpha",   new THREE.BufferAttribute(aArr, 1));
        geo.setAttribute("aColor",   new THREE.BufferAttribute(colArr, 3));
        geo.setIndex(new THREE.BufferAttribute(baseIndices, 1));
        geo.setDrawRange(0, 0);

        const mesh = new THREE.Mesh(geo, this.ribbonMat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 3;
        mesh.visible = false;
        scene.add(mesh);

        this.ribbonPool.push({
          mesh: mesh,
          geo: geo,
          posArr: posArr,
          uvArr: uvArr,
          aArr: aArr,
          colArr: colArr,
          active: false,
          detached: false,
          points: [],
          stepDist: 2.0,
          wStart: 0.5,
          wEnd: 2.4,
          ptLife: 1.8,
          opacity: 0.82,
          cHead: new THREE.Color(0xfff0cc),
          cTail: new THREE.Color(0xd2cfc8),
          uScroll: 0
        });
      }
    },

    createMissileRibbon: function (startPos, opts) {
      let rb = null;
      for (let i = 0; i < this.ribbonPool.length; i++) {
        if (!this.ribbonPool[i].active) { rb = this.ribbonPool[i]; break; }
      }
      if (!rb && this.activeRibbons.length > 0) {
        rb = this.activeRibbons.shift();
      }
      if (!rb) return null;

      rb.active = true;
      rb.detached = false;
      rb.points.length = 0;
      rb.stepDist = (opts && opts.stepDist) || 1.8;
      rb.wStart   = (opts && opts.wStart)   || 0.45;
      rb.wEnd     = (opts && opts.wEnd)     || 2.6;
      rb.ptLife   = (opts && opts.ptLife)   || 2.0;
      rb.opacity  = (opts && opts.opacity)  || 0.84;
      rb.cHead.setHex((opts && opts.cHead) !== undefined ? opts.cHead : 0xfff0cc);
      rb.cTail.setHex((opts && opts.cTail) !== undefined ? opts.cTail : 0xd6d2ca);
      rb.uScroll = 0;

      // Bắt đầu với 2 điểm trùng nhau (điểm 0 luôn bám đuôi tên lửa, điểm 1 chốt ở bệ phóng)
      rb.points.push({ x: startPos.x, y: startPos.y, z: startPos.z, age: 0, u: 0 });
      rb.points.push({ x: startPos.x, y: startPos.y, z: startPos.z, age: 0, u: 0 });
      rb.mesh.visible = true;
      rb.geo.setDrawRange(0, 0);
      this.activeRibbons.push(rb);
      return rb;
    },

    updateRibbonHead: function (rb, headPos) {
      if (!rb || !rb.active || rb.detached || rb.points.length === 0) return;
      const head = rb.points[0];
      head.x = headPos.x;
      head.y = headPos.y;
      head.z = headPos.z;
      head.age = 0;

      const prev = rb.points[1];
      if (prev) {
        const d = Math.hypot(head.x - prev.x, head.y - prev.y, head.z - prev.z);
        if (d >= rb.stepDist) {
          rb.uScroll += d * 0.14;
          head.u = rb.uScroll;
          rb.points.splice(1, 0, { x: head.x, y: head.y, z: head.z, age: 0, u: rb.uScroll });
          if (rb.points.length > this.RIBBON_MAX_PTS) {
            rb.points.pop();
          }
        }
      }
    },

    detachMissileRibbon: function (rb) {
      if (rb) rb.detached = true;
    },

    updateAllRibbons: function (simDt, windX, windZ) {
      if (this.activeRibbons.length === 0) return;
      const camPos = (Game.Engine && Game.Engine.camera) ? Game.Engine.camera.position : null;
      if (!camPos) return;

      const tan = this._vecTmp1;
      const toCam = this._vecTmp2;
      const side = this._vecTmp3;
      const col = this._colorTmp;

      for (let i = this.activeRibbons.length - 1; i >= 0; i--) {
        const rb = this.activeRibbons[i];
        const pts = rb.points;

        // Làm già, trôi theo gió nhẹ và gỡ các điểm đuôi đã tan hết
        for (let k = (rb.detached ? 0 : 1); k < pts.length; k++) {
          const pt = pts[k];
          pt.age += simDt;
          const ageRatio = pt.age / rb.ptLife;
          pt.x += windX * 0.42 * ageRatio * simDt;
          pt.y += 0.55 * ageRatio * simDt;
          pt.z += windZ * 0.42 * ageRatio * simDt;
        }
        while (pts.length > 0 && pts[pts.length - 1].age >= rb.ptLife) {
          pts.pop();
        }

        if (pts.length < 2) {
          if (rb.detached) {
            rb.active = false;
            rb.mesh.visible = false;
            rb.geo.setDrawRange(0, 0);
            this.activeRibbons.splice(i, 1);
          } else {
            rb.geo.setDrawRange(0, 0);
          }
          continue;
        }

        const n = pts.length;
        const posArr = rb.posArr;
        const uvArr  = rb.uvArr;
        const aArr   = rb.aArr;
        const colArr = rb.colArr;

        for (let k = 0; k < n; k++) {
          const cur = pts[k];
          const pPrev = k > 0 ? pts[k - 1] : cur;
          const pNext = k < n - 1 ? pts[k + 1] : cur;

          tan.set(pPrev.x - pNext.x, pPrev.y - pNext.y, pPrev.z - pNext.z);
          if (tan.lengthSq() < 1e-6) tan.set(0, 1, 0);
          else tan.normalize();

          toCam.set(camPos.x - cur.x, camPos.y - cur.y, camPos.z - cur.z);
          side.crossVectors(tan, toCam);
          if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
          else side.normalize();

          const lifeT = Math.min(1, cur.age / rb.ptLife);
          const segT = k / Math.max(1, n - 1);
          const halfW = (rb.wStart + (rb.wEnd - rb.wStart) * Math.pow(lifeT, 0.72)) * 0.5;

          // Mờ mềm ở đầu sát vòi phun và tan dần mượt ở đuôi
          const headTaper = (!rb.detached && k === 0) ? 0.38 : 1.0;
          const tailFade = Math.pow(Math.max(0, 1 - lifeT), 1.35) * (1 - segT * 0.15);
          const alpha = rb.opacity * headTaper * tailFade;

          const colorT = Math.min(1, lifeT * 4.2);
          col.copy(rb.cHead).lerp(rb.cTail, colorT);

          const v0 = k * 2;
          const v1 = v0 + 1;
          posArr[v0 * 3]     = cur.x - side.x * halfW;
          posArr[v0 * 3 + 1] = cur.y - side.y * halfW;
          posArr[v0 * 3 + 2] = cur.z - side.z * halfW;
          posArr[v1 * 3]     = cur.x + side.x * halfW;
          posArr[v1 * 3 + 1] = cur.y + side.y * halfW;
          posArr[v1 * 3 + 2] = cur.z + side.z * halfW;

          uvArr[v0 * 2]     = cur.u;
          uvArr[v0 * 2 + 1] = 0.0;
          uvArr[v1 * 2]     = cur.u;
          uvArr[v1 * 2 + 1] = 1.0;

          aArr[v0] = alpha;
          aArr[v1] = alpha;

          colArr[v0 * 3] = col.r; colArr[v0 * 3 + 1] = col.g; colArr[v0 * 3 + 2] = col.b;
          colArr[v1 * 3] = col.r; colArr[v1 * 3 + 1] = col.g; colArr[v1 * 3 + 2] = col.b;
        }

        rb.geo.attributes.position.needsUpdate = true;
        rb.geo.attributes.uv.needsUpdate = true;
        rb.geo.attributes.aAlpha.needsUpdate = true;
        rb.geo.attributes.aColor.needsUpdate = true;
        rb.geo.setDrawRange(0, (n - 1) * 6);
      }
    },

    // 2D. Vệt bánh xe / xích cong mượt liên tục trên cát & đất (1 Ring-Buffer Mesh, tự mờ trên GPU)
    buildContinuousTrackSystem: function () {
      const scene = Game.Engine.scene;
      const vertCount = this.MAX_TRACK_QUADS * 6;

      const geo = new THREE.BufferGeometry();
      const posArr   = new Float32Array(vertCount * 3);
      const uvArr    = new Float32Array(vertCount * 2);
      const birthArr = new Float32Array(vertCount);
      const lifeArr  = new Float32Array(vertCount);
      birthArr.fill(-9999.0);
      lifeArr.fill(55.0);

      geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute("uv",       new THREE.BufferAttribute(uvArr, 2));
      geo.setAttribute("aBirth",   new THREE.BufferAttribute(birthArr, 1));
      geo.setAttribute("aLife",    new THREE.BufferAttribute(lifeArr, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap:     { value: this.trackTex },
          uTime:    { value: 0.0 },
          uColor:   { value: new THREE.Color(0x7d5d38) },
          uOpacity: { value: 0.56 }
        },
        vertexShader: [
          "attribute float aBirth;",
          "attribute float aLife;",
          "uniform float uTime;",
          "varying vec2 vUv;",
          "varying float vFade;",
          "void main() {",
          "  vUv = uv;",
          "  float age = uTime - aBirth;",
          "  if (aBirth < -900.0 || age < 0.0 || age >= aLife) {",
          "    vFade = 0.0;",
          "  } else {",
          "    float fadeStart = aLife * 0.62;",
          "    vFade = age < fadeStart ? 1.0 : clamp(1.0 - (age - fadeStart) / (aLife - fadeStart), 0.0, 1.0);",
          "  }",
          "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
          "}"
        ].join("\n"),
        fragmentShader: [
          "uniform sampler2D uMap;",
          "uniform vec3 uColor;",
          "uniform float uOpacity;",
          "varying vec2 vUv;",
          "varying float vFade;",
          "void main() {",
          "  if (vFade <= 0.005) discard;",
          "  float m = texture2D(uMap, vUv).a;",
          "  float a = m * uOpacity * vFade;",
          "  if (a <= 0.005) discard;",
          "  gl_FragColor = vec4(uColor, a);",
          "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      scene.add(mesh);

      this.trackGeo = geo;
      this.trackMat = mat;
      this.trackMesh = mesh;
      this.trackCursor = 0;
    },

    clearVehicleTracks: function () {
      if (!this.trackGeo) return;
      const birthArr = this.trackGeo.attributes.aBirth.array;
      birthArr.fill(-9999.0);
      this.trackGeo.attributes.aBirth.needsUpdate = true;
      this.trackCursor = 0;
      this.trackClock = 0;
      if (this.trackMat) this.trackMat.uniforms.uTime.value = 0.0;
    },

    appendTrackQuad: function (p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z, v0, v1, life) {
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const cap = q === "low" ? 600 : (q === "medium" ? 1200 : this.MAX_TRACK_QUADS);
      const qIdx = this.trackCursor % cap;
      this.trackCursor = (qIdx + 1) % cap;

      const posArr   = this.trackGeo.attributes.position.array;
      const uvArr    = this.trackGeo.attributes.uv.array;
      const birthArr = this.trackGeo.attributes.aBirth.array;
      const lifeArr  = this.trackGeo.attributes.aLife.array;

      const baseV = qIdx * 6;
      const verts = [
        [p0x, p0y, p0z, 0, v0],
        [p2x, p2y, p2z, 0, v1],
        [p1x, p1y, p1z, 1, v0],
        [p1x, p1y, p1z, 1, v0],
        [p2x, p2y, p2z, 0, v1],
        [p3x, p3y, p3z, 1, v1]
      ];
      const nowT = this.trackClock;
      for (let i = 0; i < 6; i++) {
        const vi = baseV + i;
        posArr[vi * 3]     = verts[i][0];
        posArr[vi * 3 + 1] = verts[i][1];
        posArr[vi * 3 + 2] = verts[i][2];
        uvArr[vi * 2]      = verts[i][3];
        uvArr[vi * 2 + 1]  = verts[i][4];
        birthArr[vi]       = nowT;
        lifeArr[vi]        = life;
      }

      this.trackGeo.attributes.position.needsUpdate = true;
      this.trackGeo.attributes.uv.needsUpdate = true;
      this.trackGeo.attributes.aBirth.needsUpdate = true;
      this.trackGeo.attributes.aLife.needsUpdate = true;
    },

    // Ghi nhận vệt xích / vệt bánh xe liên tục, uốn cong mượt theo quỹ đạo thực của từng phương tiện
    recordVehicleTrack: function (unit) {
      if (!unit || !this.trackGeo || !Game.MapData) return;
      const MapData = Game.MapData;
      const rawH = MapData.getTerrainHeight(unit.x, unit.z);
      const onBridge = MapData.isOnBridge(unit.x, unit.z);
      const inWater = !onBridge && rawH < Game.CONFIG.WATER_LEVEL + 0.18;

      // Ngắt sạch vệt xích khi đi trên cầu bê tông hoặc lội nước (tự nối lại mượt khi lên bờ)
      if (onBridge || inWater) {
        unit._trackState = null;
        return;
      }

      // Thông số bề rộng 2 vệt xích khớp đúng mô hình 3D từng loại xe
      let halfSpan = 2.95;
      let halfTread = 0.56;
      if (unit.typeId === "tank") { halfSpan = 3.24; halfTread = 0.72; }
      else if (unit.typeId === "icbm") { halfSpan = 3.52; halfTread = 0.68; }
      else if (unit.typeId === "aa_vehicle") { halfSpan = 3.06; halfTread = 0.64; }
      else if (unit.typeId === "missile_launcher") { halfSpan = 3.15; halfTread = 0.58; }
      else if (unit.typeId === "oil_truck") { halfSpan = 2.84; halfTread = 0.50; }
      else if (unit.typeId === "amphibious") { halfSpan = 3.06; halfTread = 0.56; }

      const yaw = unit.mesh ? unit.mesh.rotation.y : 0;
      // Vector hướng phải vuông góc thân xe (+X cục bộ khi xoay quanh Y: (cos(yaw), 0, -sin(yaw)))
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);

      const sampleY = (px, pz) => MapData.getTerrainHeight(px, pz) + 0.16;

      const buildSlice = (cx, cz, uCoord) => {
        const lOx = cx - rx * (halfSpan + halfTread), lOz = cz - rz * (halfSpan + halfTread);
        const lIx = cx - rx * (halfSpan - halfTread), lIz = cz - rz * (halfSpan - halfTread);
        const rIx = cx + rx * (halfSpan - halfTread), rIz = cz + rz * (halfSpan - halfTread);
        const rOx = cx + rx * (halfSpan + halfTread), rOz = cz + rz * (halfSpan + halfTread);
        return {
          x: cx, z: cz, u: uCoord,
          lOx: lOx, lOy: sampleY(lOx, lOz), lOz: lOz,
          lIx: lIx, lIy: sampleY(lIx, lIz), lIz: lIz,
          rIx: rIx, rIy: sampleY(rIx, rIz), rIz: rIz,
          rOx: rOx, rOy: sampleY(rOx, rOz), rOz: rOz
        };
      };

      const prev = unit._trackState;
      if (!prev) {
        unit._trackState = buildSlice(unit.x, unit.z, 0);
        return;
      }

      const dist = Math.hypot(unit.x - prev.x, unit.z - prev.z);
      if (dist < 1.65) return;

      if (dist > 10.5) {
        // Xe bị dịch chuyển xa đột ngột -> khởi tạo đoạn vệt mới
        unit._trackState = buildSlice(unit.x, unit.z, 0);
        return;
      }

      const nextU = prev.u + dist * 0.42;
      const cur = buildSlice(unit.x, unit.z, nextU);
      const trackLife = 56.0;

      // Vệt xích trái (nối liền mép cũ -> mép mới, không bao giờ đứt đoạn khi cua)
      this.appendTrackQuad(
        prev.lOx, prev.lOy, prev.lOz,
        prev.lIx, prev.lIy, prev.lIz,
        cur.lOx,  cur.lOy,  cur.lOz,
        cur.lIx,  cur.lIy,  cur.lIz,
        prev.u, cur.u, trackLife
      );
      // Vệt xích phải
      this.appendTrackQuad(
        prev.rIx, prev.rIy, prev.rIz,
        prev.rOx, prev.rOy, prev.rOz,
        cur.rIx,  cur.rIy,  cur.rIz,
        cur.rOx,  cur.rOy,  cur.rOz,
        prev.u, cur.u, trackLife
      );

      unit._trackState = cur;
    },

    buildPools: function () {
      const scene = Game.Engine.scene;

      this.sharedGeos = {
        ringPlane: new THREE.PlaneGeometry(2, 2),
        debris: new THREE.DodecahedronGeometry(0.45, 0),
        spark: new THREE.BoxGeometry(0.10, 0.10, 0.72),
        bullet: new THREE.CylinderGeometry(0.045, 0.045, 1.0, 5),
        shell: new THREE.CylinderGeometry(0.16, 0.21, 2.0, 6)
      };
      this.sharedGeos.bullet.rotateX(Math.PI / 2);
      this.sharedGeos.shell.rotateX(Math.PI / 2);

      this.sharedMats = {
        debrisDirt:  new THREE.MeshStandardMaterial({ color: 0x5c4c38, roughness: 0.96, flatShading: true }),
        debrisMetal: new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.72, metalness: 0.45, flatShading: true }),
        debrisEmber: new THREE.MeshBasicMaterial({ color: 0xff8a2b }),
        spark:       new THREE.MeshBasicMaterial({ color: 0xffd26a }),
        bullet:      new THREE.MeshBasicMaterial({ color: 0xffe084, transparent: true, opacity: 0.88 }),
        shell:       new THREE.MeshBasicMaterial({ color: 0xffc648 })
      };

      // 1. Puff Pool (210 sprites cho lửa, bụi mỏng, khói đầu nòng)
      this.puffPool = [];
      this.activePuffs = [];
      for (let i = 0; i < 210; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.smokeTexVariants[i % this.smokeTexVariants.length],
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        scene.add(sp);
        this.puffPool.push({
          sprite: sp,
          active: false,
          age: 0, life: 1,
          scaleStart: 1, scaleEnd: 3,
          baseOp: 0.6,
          vx: 0, vy: 0, vz: 0,
          drag: 1.0,
          buoyancy: 0,
          capY: 999,
          spreadRate: 0,
          rot: 0, rotSpd: 0,
          cStart: new THREE.Color(0xffffff),
          cMid: new THREE.Color(0xffffff),
          cEnd: new THREE.Color(0xffffff),
          isFire: false
        });
      }

      // 2. Flash Pool (22 chớp nổ trắng-vàng siêu sáng)
      this.flashPool = [];
      this.activeFlashes = [];
      for (let i = 0; i < 22; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.flashCoreTex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        scene.add(sp);
        this.flashPool.push({ sprite: sp, active: false, age: 0, life: 0.14, baseScale: 2 });
      }

      // 3. Dynamic PointLight Pool (6 đèn nổ tái sử dụng)
      this.lightPool = [];
      this.activeLights = [];
      for (let i = 0; i < 6; i++) {
        const l = new THREE.PointLight(0xffa042, 0, 30, 2);
        l.visible = false;
        scene.add(l);
        this.lightPool.push({ light: l, active: false, age: 0, life: 0.25, peakIntensity: 3 });
      }

      // 4. Shockwave / OrderPing Ring Pool (14 vòng mặt đất)
      this.ringPool = [];
      this.activeRings = [];
      for (let i = 0; i < 14; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: this.ringTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const m = new THREE.Mesh(this.sharedGeos.ringPlane, mat);
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        scene.add(m);
        this.ringPool.push({ mesh: m, active: false, age: 0, life: 0.7, startScale: 1, maxRadius: 12, baseOp: 0.72 });
      }

      // 5. 3D Debris Pool (56 mảnh đất đá / mảnh vỡ kim loại / tàn lửa)
      this.debrisPool = [];
      this.activeDebris = [];
      for (let i = 0; i < 56; i++) {
        const m = new THREE.Mesh(this.sharedGeos.debris, this.sharedMats.debrisDirt);
        m.visible = false;
        scene.add(m);
        this.debrisPool.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, age: 0, life: 1.5, trailTimer: 0, isEmber: false });
      }

      // 6. Spark Pool (72 tia lửa nóng)
      this.sparkPool = [];
      this.activeSparks = [];
      for (let i = 0; i < 72; i++) {
        const m = new THREE.Mesh(this.sharedGeos.spark, this.sharedMats.spark);
        m.visible = false;
        scene.add(m);
        this.sparkPool.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, age: 0, life: 0.25 });
      }

      // 7. Tracer / Shell Pool (48 đạn bay)
      this.tracerPool = [];
      this.activeTracers = [];
      for (let i = 0; i < 48; i++) {
        const m = new THREE.Mesh(this.sharedGeos.bullet, this.sharedMats.bullet);
        m.visible = false;
        scene.add(m);
        this.tracerPool.push({
          mesh: m, active: false,
          startPos: new THREE.Vector3(), endPos: new THREE.Vector3(),
          targetObj: null, arc: 0, hasSmoke: false, smokeTimer: 0,
          ribbon: null,
          age: 0, duration: 0.15, onImpact: null
        });
      }
    },

    allocPuff: function () {
      const lim = this.getLimits();
      if (this.activePuffs.length >= lim.puffs) {
        const recycled = this.activePuffs.shift();
        this.activePuffs.push(recycled);
        return recycled;
      }
      for (let i = 0; i < this.puffPool.length; i++) {
        if (!this.puffPool[i].active) {
          const p = this.puffPool[i];
          p.active = true;
          this.activePuffs.push(p);
          return p;
        }
      }
      const fallback = this.activePuffs.shift();
      this.activePuffs.push(fallback);
      return fallback;
    },

    spawnDynamicPuff: function (opts) {
      const p = this.allocPuff();
      const sp = p.sprite;
      const mat = sp.material;

      let tex = this.smokeTexVariants[Math.floor(Math.random() * this.smokeTexVariants.length)];
      if (opts.kind === "fire") {
        tex = this.fireTexVariants[Math.random() < 0.5 ? 0 : 1];
      } else if (opts.kind === "gun") {
        tex = this.gunSmokeTex;
      } else if (opts.kind === "dust") {
        tex = this.dustTex;
      }

      mat.map = tex;
      mat.blending = opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      p.isFire = (opts.kind === "fire");
      p.age = 0;
      p.life = opts.life || 1.8;
      p.scaleStart = opts.scaleStart || 2.0;
      p.scaleEnd = opts.scaleEnd || (p.scaleStart * 2.6);
      p.baseOp = opts.opacity !== undefined ? opts.opacity : 0.65;
      p.vx = opts.vx || 0;
      p.vy = opts.vy || 0;
      p.vz = opts.vz || 0;
      p.drag = opts.drag !== undefined ? opts.drag : 0.85;
      p.buoyancy = opts.buoyancy || 0;
      p.capY = opts.capY !== undefined ? opts.capY : (opts.pos.y + 45);
      p.spreadRate = opts.spreadRate || 0;
      p.rot = Math.random() * Math.PI * 2;
      p.rotSpd = (Math.random() - 0.5) * (opts.spin !== undefined ? opts.spin : 1.15);

      p.cStart.setHex(opts.cStart !== undefined ? opts.cStart : 0xffffff);
      p.cMid.setHex(opts.cMid !== undefined ? opts.cMid : (opts.cStart !== undefined ? opts.cStart : 0xffffff));
      p.cEnd.setHex(opts.cEnd !== undefined ? opts.cEnd : (opts.cMid !== undefined ? opts.cMid : 0xffffff));

      mat.color.copy(p.cStart);
      mat.rotation = p.rot;
      mat.opacity = 0.01;
      sp.position.copy(opts.pos);
      sp.scale.set(p.scaleStart, p.scaleStart, 1);
      sp.visible = true;
      return p;
    },

    spawnPuff: function (pos, kind, scale, life, vx, vy, vz) {
      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";
      if (kind === "fire") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "fire", scaleStart: scale * 0.75, scaleEnd: scale * 1.45,
          life: life || 0.5, opacity: 0.94, vx: vx, vy: vy, vz: vz, drag: 1.8, buoyancy: 1.5,
          cStart: 0xfff4cc, cMid: 0xff8a24, cEnd: 0x8a240e, additive: true
        });
      }
      if (kind === "dust") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "dust", scaleStart: scale * 0.8, scaleEnd: scale * 2.5,
          life: life || 1.6, opacity: isFrozen ? 0.62 : 0.56, vx: vx, vy: vy, vz: vz, drag: 1.6, buoyancy: 0.4,
          cStart: isDesert ? 0xcba673 : (isFrozen ? 0xe0e9f0 : 0x73634c),
          cMid:   isDesert ? 0xb08e62 : (isFrozen ? 0xc4d0db : 0x5c5244),
          cEnd:   isDesert ? 0x917a5a : (isFrozen ? 0xa3b0bd : 0x4c4842)
        });
      }
      if (kind === "gun") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "gun", scaleStart: scale * 0.7, scaleEnd: scale * 2.1,
          life: life || 0.55, opacity: 0.44, vx: vx, vy: vy, vz: vz, drag: 2.2, buoyancy: 0.6,
          cStart: 0xb0aea8, cMid: 0x8e8d88, cEnd: 0x72726e
        });
      }
      if (kind === "gray") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "smoke", scaleStart: scale * 0.8, scaleEnd: scale * 2.8,
          life: life || 2.4, opacity: 0.54, vx: vx, vy: vy, vz: vz, drag: 0.7, buoyancy: 1.2,
          cStart: 0x5c5a56, cMid: 0x6e6c68, cEnd: 0x7a7975
        });
      }
      return this.spawnDynamicPuff({
        pos: pos, kind: "smoke", scaleStart: scale * 0.8, scaleEnd: scale * 2.9,
        life: life || 2.6, opacity: 0.64, vx: vx, vy: vy, vz: vz, drag: 0.65, buoyancy: 1.6,
        cStart: 0x1e1d1c, cMid: 0x383735, cEnd: 0x5a5956
      });
    },

    spawnFlash: function (pos, scale, life, lightIntensity, lightRange) {
      let fl = null;
      for (let i = 0; i < this.flashPool.length; i++) {
        if (!this.flashPool[i].active) { fl = this.flashPool[i]; break; }
      }
      if (!fl && this.activeFlashes.length > 0) fl = this.activeFlashes.shift();
      if (fl) {
        fl.active = true;
        fl.age = 0;
        fl.life = life || 0.14;
        fl.baseScale = scale || 2.5;
        fl.sprite.position.copy(pos);
        fl.sprite.scale.set(fl.baseScale, fl.baseScale, 1);
        fl.sprite.material.opacity = 1.0;
        fl.sprite.visible = true;
        this.activeFlashes.push(fl);
      }

      if (lightIntensity && lightIntensity > 0) {
        const lim = this.getLimits();
        const lod = this.getCameraLOD(pos.x, pos.z);
        if (lod.allowLight) {
          let lt = null;
          if (this.activeLights.length < lim.lights) {
            for (let i = 0; i < this.lightPool.length; i++) {
              if (!this.lightPool[i].active) { lt = this.lightPool[i]; break; }
            }
          }
          if (!lt && this.activeLights.length > 0) lt = this.activeLights.shift();
          if (lt) {
            lt.active = true;
            lt.age = 0;
            lt.life = Math.max(0.14, (life || 0.18) * 1.55);
            lt.peakIntensity = lightIntensity;
            lt.light.position.set(pos.x, pos.y + 1.4, pos.z);
            lt.light.distance = lightRange || 28;
            lt.light.intensity = lightIntensity;
            lt.light.visible = true;
            this.activeLights.push(lt);
          }
        }
      }
    },

    spawnShockwave: function (pos, maxRadius, life, colorHex) {
      const lim = this.getLimits();
      let rg = null;
      if (this.activeRings.length < lim.rings) {
        for (let i = 0; i < this.ringPool.length; i++) {
          if (!this.ringPool[i].active) { rg = this.ringPool[i]; break; }
        }
      }
      if (!rg && this.activeRings.length > 0) rg = this.activeRings.shift();
      if (!rg) return;

      rg.active = true;
      rg.age = 0;
      rg.life = life || 0.72;
      rg.startScale = 1.2;
      rg.maxRadius = maxRadius || 12;
      rg.baseOp = 0.74;
      rg.mesh.material.map = this.ringTex;
      rg.mesh.material.color.setHex(colorHex || 0xffffff);
      rg.mesh.material.opacity = rg.baseOp;
      rg.mesh.position.set(pos.x, pos.y + 0.36, pos.z);
      rg.mesh.rotation.z = Math.random() * Math.PI * 2;
      rg.mesh.scale.set(1.2, 1.2, 1);
      rg.mesh.visible = true;
      this.activeRings.push(rg);
    },

    spawnSparksBurst: function (pos, dir, count, speed, spread, life) {
      const lim = this.getLimits();
      const lod = this.getCameraLOD(pos.x, pos.z);
      if (!lod.allowSparks) return;
      const n = Math.max(1, Math.round(count * lim.lodMult * lod.detail));
      for (let i = 0; i < n; i++) {
        let sp = null;
        if (this.activeSparks.length < lim.sparks) {
          for (let k = 0; k < this.sparkPool.length; k++) {
            if (!this.sparkPool[k].active) { sp = this.sparkPool[k]; break; }
          }
        }
        if (!sp) break;
        sp.active = true;
        sp.age = 0;
        sp.life = (life || 0.22) * (0.7 + Math.random() * 0.6);
        const spd = speed * (0.55 + Math.random() * 0.75);
        sp.vx = (dir ? dir.x * spd : 0) + (Math.random() - 0.5) * spread;
        sp.vy = (dir ? dir.y * spd : 0) + (2.5 + Math.random() * spread * 0.65);
        sp.vz = (dir ? dir.z * spd : 0) + (Math.random() - 0.5) * spread;
        sp.mesh.position.copy(pos);
        sp.mesh.scale.set(1, 1, 0.8 + Math.random() * 0.8);
        sp.mesh.visible = true;
        this.activeSparks.push(sp);
      }
    },

    spawnDebrisBurst: function (pos, count, power, kind) {
      const lim = this.getLimits();
      const lod = this.getCameraLOD(pos.x, pos.z);
      const n = Math.max(1, Math.round(count * lim.lodMult * lod.detail));
      for (let i = 0; i < n; i++) {
        let db = null;
        if (this.activeDebris.length < lim.debris) {
          for (let k = 0; k < this.debrisPool.length; k++) {
            if (!this.debrisPool[k].active) { db = this.debrisPool[k]; break; }
          }
        }
        if (!db) break;
        db.active = true;
        db.age = 0;
        db.life = 1.2 + Math.random() * 0.9;
        db.trailTimer = 0;
        const isEmber = (kind === "ember") || (kind === "mixed" && i % 3 === 0);
        db.isEmber = isEmber;
        db.mesh.material = isEmber
          ? this.sharedMats.debrisEmber
          : ((kind === "metal" || i % 2 === 0) ? this.sharedMats.debrisMetal : this.sharedMats.debrisDirt);
        db.mesh.position.set(pos.x + (Math.random() - 0.5) * 1.6, pos.y + 0.9, pos.z + (Math.random() - 0.5) * 1.6);
        const sc = isEmber ? (0.35 + Math.random() * 0.45) : (0.55 + Math.random() * 1.05);
        db.mesh.scale.set(sc, sc * 0.65, sc);
        const a = Math.random() * Math.PI * 2;
        const spd = power * (0.42 + Math.random() * 0.78);
        db.vx = Math.cos(a) * spd;
        db.vy = power * (0.68 + Math.random() * 0.62);
        db.vz = Math.sin(a) * spd;
        db.rx = (Math.random() - 0.5) * 10;
        db.ry = (Math.random() - 0.5) * 10;
        db.mesh.visible = true;
        this.activeDebris.push(db);
      }
    },

    // ==================== 3. HIỆU ỨNG BẮN SÚNG, PHÁO TĂNG & ĐẠN BAY ====================

    spawnMuzzleFlash: function (worldPos, forwardDir, heavy) {
      const dir = forwardDir.clone().normalize();
      const s = heavy ? 1.35 : 0.46;

      this.spawnFlash(
        worldPos.clone().addScaledVector(dir, 0.35 * s),
        heavy ? 4.4 : 1.15,
        heavy ? 0.14 : 0.065,
        heavy ? 3.5 : 0.95,
        heavy ? 28 : 9
      );

      this.spawnSparksBurst(worldPos, dir, heavy ? 8 : 3, heavy ? 16 : 9, heavy ? 6 : 2.5, heavy ? 0.22 : 0.12);

      if (heavy) {
        const sideX = -dir.z;
        const sideZ = dir.x;
        // Khói đầu nòng pháo xe tăng có thêm 2 cụm 3D lit nhỏ tạo khối rõ nét
        this.spawnVolumetricPuff({
          pos: worldPos.clone().addScaledVector(dir, 1.3),
          scaleMin: 0.45, scalePeak: 1.55, life: 1.1,
          vx: dir.x * 5.2, vy: 1.2, vz: dir.z * 5.2,
          drag: 2.4, buoyancy: 0.8,
          cStart: 0xd6cfc2, cMid: 0xa69f92, cEnd: 0x8a857c
        });
        for (let i = 0; i < 2; i++) {
          const p = worldPos.clone().addScaledVector(dir, 0.8 + i * 0.95);
          this.spawnDynamicPuff({
            pos: p, kind: "gun", scaleStart: 1.6 + i * 0.4, scaleEnd: 4.4 + i * 0.8,
            life: 0.85 + i * 0.15, opacity: 0.48,
            vx: dir.x * (5.0 - i) + (Math.random() - 0.5) * 1.2,
            vy: 1.1 + Math.random() * 0.6,
            vz: dir.z * (5.0 - i) + (Math.random() - 0.5) * 1.2,
            drag: 2.5, buoyancy: 0.9,
            cStart: 0xc2bcb0, cMid: 0x8f8c84, cEnd: 0x706e6a
          });
        }
        [-1, 1].forEach(side => {
          this.spawnDynamicPuff({
            pos: worldPos.clone(), kind: "gun", scaleStart: 1.2, scaleEnd: 3.4,
            life: 0.62, opacity: 0.44,
            vx: sideX * side * 7.5 + dir.x * 1.5,
            vy: 0.7,
            vz: sideZ * side * 7.5 + dir.z * 1.5,
            drag: 3.2, buoyancy: 0.5,
            cStart: 0xbab6ac, cMid: 0x85847e, cEnd: 0x6a6966
          });
        });
      } else {
        this.spawnDynamicPuff({
          pos: worldPos.clone().addScaledVector(dir, 0.35), kind: "gun",
          scaleStart: 0.65, scaleEnd: 1.65, life: 0.38, opacity: 0.36,
          vx: dir.x * 2.4 + (Math.random() - 0.5) * 0.6,
          vy: 0.85,
          vz: dir.z * 2.4 + (Math.random() - 0.5) * 0.6,
          drag: 2.8, buoyancy: 0.4,
          cStart: 0xb5b4ae, cMid: 0x8d8c88, cEnd: 0x70706c
        });
      }
    },

    spawnBulletTracer: function (startPos, endPos, surfaceType) {
      const isMetal = surfaceType === true || surfaceType === "metal";
      const isBuilding = surfaceType === "building";
      const tr = this.allocTracer(false);
      if (!tr) return;

      const dist = startPos.distanceTo(endPos);
      const streakLen = Math.max(0.65, Math.min(1.25, dist * 0.04));
      tr.mesh.scale.set(1, 1, streakLen);
      tr.startPos.copy(startPos);
      tr.endPos.copy(endPos);
      tr.targetObj = null;
      tr.arc = 0;
      tr.hasSmoke = false;
      tr.smokeTimer = 0;
      tr.ribbon = null;
      tr.age = 0;
      tr.duration = Math.max(0.055, Math.min(0.18, dist / 290));
      tr.mesh.position.copy(startPos);
      tr.mesh.lookAt(endPos);
      tr.mesh.visible = true;

      tr.onImpact = (hitPos) => {
        this.spawnBulletImpact(hitPos, isMetal ? "metal" : (isBuilding ? "building" : "ground"));
      };
    },

    spawnBulletImpact: function (hitPos, surface) {
      const mapIdBI = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapIdBI === "desert_front";
      const isFrozen = mapIdBI === "frozen_front";
      if (surface === "metal") {
        this.spawnFlash(hitPos, 0.9, 0.06, 0, 0);
        this.spawnSparksBurst(hitPos, new THREE.Vector3(0, 0.6, 0), 4, 8, 7, 0.16);
        this.spawnDynamicPuff({
          pos: hitPos, kind: "gun", scaleStart: 0.6, scaleEnd: 1.4, life: 0.35, opacity: 0.36,
          vy: 1.2, cStart: 0x99958d, cMid: 0x706e6a, cEnd: 0x555452
        });
        if (Game.SoundManager && Game.SoundManager.playBulletImpact) Game.SoundManager.playBulletImpact(hitPos, true);
      } else if (surface === "building") {
        this.spawnSparksBurst(hitPos, new THREE.Vector3(0, 0.4, 0), 2, 6, 5, 0.14);
        this.spawnDynamicPuff({
          pos: hitPos, kind: "dust", scaleStart: 0.9, scaleEnd: 2.2, life: 0.55, opacity: 0.48,
          vx: (Math.random() - 0.5) * 1.6, vy: 1.8, vz: (Math.random() - 0.5) * 1.6,
          cStart: 0x9c9488, cMid: 0x78736b, cEnd: 0x5f5d58
        });
        if (Game.SoundManager && Game.SoundManager.playBulletImpact) Game.SoundManager.playBulletImpact(hitPos, false);
      } else {
        this.spawnDynamicPuff({
          pos: hitPos, kind: "dust", scaleStart: 0.85, scaleEnd: 2.0, life: 0.52, opacity: 0.52,
          vx: (Math.random() - 0.5) * 1.4, vy: 2.4, vz: (Math.random() - 0.5) * 1.4,
          cStart: isDesert ? 0xc29e6d : (isFrozen ? 0xe2eaf0 : 0x6b5c47), cMid: isDesert ? 0xa3855d : (isFrozen ? 0xc0ccd6 : 0x574c3e), cEnd: isFrozen ? 0x9aa6b2 : 0x635b50
        });
        if (Game.SoundManager && Game.SoundManager.playBulletImpact) Game.SoundManager.playBulletImpact(hitPos, false);
      }
    },

    allocTracer: function (isShell) {
      let tr = null;
      for (let i = 0; i < this.tracerPool.length; i++) {
        if (!this.tracerPool[i].active) { tr = this.tracerPool[i]; break; }
      }
      if (!tr && this.activeTracers.length > 0) tr = this.activeTracers.shift();
      if (!tr) return null;
      tr.active = true;
      tr.mesh.geometry = isShell ? this.sharedGeos.shell : this.sharedGeos.bullet;
      tr.mesh.material = isShell ? this.sharedMats.shell : this.sharedMats.bullet;
      this.activeTracers.push(tr);
      return tr;
    },

    // Đạn pháo xe tăng 120mm: quỹ đạo đạn đạo + dải ruy-băng khói mảnh liền mạch kiểu Defilade
    spawnCannonShell: function (startPos, targetObj, onImpact) {
      const tr = this.allocTracer(true);
      if (!tr) {
        if (onImpact) onImpact(new THREE.Vector3(targetObj.x, targetObj.y || 0, targetObj.z));
        return;
      }
      const endPos = new THREE.Vector3(targetObj.x, (targetObj.y || 0) + 1.8, targetObj.z);
      const dist = startPos.distanceTo(endPos);
      tr.mesh.scale.set(1, 1, 1.35);
      tr.startPos.copy(startPos);
      tr.endPos.copy(endPos);
      tr.targetObj = targetObj;
      tr.arc = Math.min(4.8, dist * 0.048);
      tr.hasSmoke = false;
      tr.smokeTimer = 0;
      tr.ribbon = this.createMissileRibbon(startPos, {
        stepDist: 2.2, wStart: 0.24, wEnd: 0.92, ptLife: 0.55,
        opacity: 0.52, cHead: 0xffe4a8, cTail: 0xd0ccc2
      });
      tr.age = 0;
      tr.duration = Math.max(0.16, Math.min(0.55, dist / 160));
      tr.mesh.position.copy(startPos);
      tr.mesh.lookAt(endPos);
      tr.mesh.visible = true;

      tr.onImpact = (hitPos) => {
        if (tr.ribbon) this.detachMissileRibbon(tr.ribbon);
        this.spawnWeaponExplosion(hitPos, "tank", false);
        if (onImpact) onImpact(hitPos);
      };
    },

    // Pháo phản lực MLRS / Tên lửa chiến thuật: dải ruy-băng khói trắng–xám liền mạch uốn cong theo quỹ đạo!
    spawnTacticalRocket: function (startPos, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd9ddd4, roughness: 0.45, metalness: 0.35 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xb83824, roughness: 0.45 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb338, transparent: true, opacity: 0.94 });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.4, 8), bodyMat);
      cyl.position.y = 2.2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 8), noseMat);
      nose.position.y = 5.05;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.8, 6), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -1.4;
      group.add(cyl, nose, flame);
      group.position.copy(startPos);
      scene.add(group);

      this.spawnFlash(startPos, 4.2, 0.16, 2.5, 22);
      for (let i = 0; i < 3; i++) {
        this.spawnVolumetricPuff({
          pos: startPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.0, 0.4, (Math.random() - 0.5) * 2.0)),
          scaleMin: 0.6, scalePeak: 2.1, life: 1.8,
          vx: (Math.random() - 0.5) * 3.4, vy: 1.5 + Math.random(), vz: (Math.random() - 0.5) * 3.4,
          drag: 1.7, buoyancy: 0.9, cStart: 0xdad4c8, cMid: 0xb0aba2, cEnd: 0x8d8982
        });
      }

      const endY = Math.max(Game.MapData.getTerrainHeight(targetPos.x, targetPos.z), Game.CONFIG.WATER_LEVEL);
      const p0 = startPos.clone();
      const p3 = new THREE.Vector3(targetPos.x, endY, targetPos.z);
      const dist = Math.hypot(p3.x - p0.x, p3.z - p0.z);
      const peakH = Math.max(24, Math.min(58, dist * 0.32));
      const p1 = new THREE.Vector3(p0.x + (p3.x - p0.x) * 0.25, Math.max(p0.y, endY) + peakH, p0.z + (p3.z - p0.z) * 0.25);
      const p2 = new THREE.Vector3(p0.x + (p3.x - p0.x) * 0.75, Math.max(p0.y, endY) + peakH * 0.85, p0.z + (p3.z - p0.z) * 0.75);
      const duration = Math.max(1.1, Math.min(2.8, dist / 65));

      const ribbon = this.createMissileRibbon(startPos, {
        stepDist: 1.7, wStart: 0.55, wEnd: 2.75, ptLife: 2.2,
        opacity: 0.86, cHead: 0xfff0c8, cTail: 0xdad6ce
      });

      this.projectiles.push({
        mesh: group,
        flame: flame,
        ribbon: ribbon,
        ballistic: true,
        isRocket: true,
        p0: p0, p1: p1, p2: p2, p3: p3,
        age: 0,
        duration: duration,
        trailTimer: 0,
        onImpact: (hitPos) => {
          this.spawnWeaponExplosion(hitPos, "missile", false);
          if (onImpact) onImpact(hitPos);
        }
      });
    },

    dropBomb: function (worldPos, forwardDir, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4238, roughness: 0.65, metalness: 0.35 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x282c2b, roughness: 0.55, metalness: 0.45 });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 2.35, 8), bodyMat);
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.30, 8, 6), bodyMat);
      nose.position.z = 1.15;
      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.55), finMat);
      fin1.position.z = -1.0;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.55), finMat);
      fin2.position.z = -1.0;
      g.add(body, nose, fin1, fin2);
      g.position.copy(worldPos);
      scene.add(g);

      const gravity = 28;
      let vx, vy, vz;
      if (targetPos) {
        const groundY = Math.max(Game.MapData.getTerrainHeight(targetPos.x, targetPos.z), Game.CONFIG.WATER_LEVEL);
        const dropH = Math.max(4, worldPos.y - groundY);
        const flightTime = Math.sqrt((2 * dropH) / gravity);
        vx = (targetPos.x - worldPos.x) / Math.max(0.25, flightTime);
        vz = (targetPos.z - worldPos.z) / Math.max(0.25, flightTime);
        vy = 0;
      } else {
        const dir = forwardDir.clone().normalize();
        vx = dir.x * 16; vy = -2.0; vz = dir.z * 16;
      }

      this.bombs.push({ mesh: g, vx: vx, vy: vy, vz: vz, gravity: gravity, onImpact: onImpact || null });
    },

    // ICBM chiến lược 3D: khói bệ phóng 3D khối lớn + dải ruy-băng khói dày liền mạch kéo dài trên trời
    launchBallisticICBM: function (startPos, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d4ca, roughness: 0.42, metalness: 0.35 });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0x3a403a, roughness: 0.55, metalness: 0.45 });
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xc23b22, roughness: 0.45, metalness: 0.25 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x2c3030, roughness: 0.50, metalness: 0.55 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.96 });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.80, 21.0, 14), bodyMat);
      cyl.position.y = 10.5; cyl.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.74, 2.6, 14), bandMat);
      band.position.y = 14.5;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.65, 5.4, 14), coneMat);
      nose.position.y = 23.7; nose.castShadow = true;
      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 0.38), finMat);
      fin1.position.y = 2.0;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.8, 6.8), finMat);
      fin2.position.y = 2.0;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(1.6, 8.8, 10), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -4.2;
      group.add(cyl, band, nose, fin1, fin2, flame);
      group.position.copy(startPos);
      scene.add(group);

      // Vòng khói 3D khối sáng-tối & lửa phóng ICBM quanh bệ xe
      this.spawnFlash(startPos, 13.0, 0.38, 5.5, 52);
      this.spawnShockwave(new THREE.Vector3(startPos.x, Math.max(0, startPos.y - 4), startPos.z), 20, 1.1);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const p = startPos.clone().add(new THREE.Vector3(Math.cos(a) * 3.8, -1.2, Math.sin(a) * 3.8));
        this.spawnVolumetricPuff({
          pos: p, scaleMin: 1.5, scalePeak: 4.8 + Math.random() * 1.4, life: 3.6 + Math.random() * 0.8,
          vx: Math.cos(a) * 8.2, vy: 2.0 + Math.random() * 2.2, vz: Math.sin(a) * 8.2,
          drag: 1.45, buoyancy: 1.5, capY: startPos.y + 24, spreadRate: 5.0,
          cStart: 0xdfd3be, cMid: 0xb0a596, cEnd: 0x857f76
        });
      }

      const endY = Math.max(Game.MapData.getTerrainHeight(targetPos.x, targetPos.z), Game.CONFIG.WATER_LEVEL);
      const p0 = startPos.clone();
      const p3 = new THREE.Vector3(targetPos.x, endY, targetPos.z);
      const dist = Math.hypot(p3.x - p0.x, p3.z - p0.z);

      const peakHeight = Math.max(68, Math.min(115, dist * 0.36 + 32));
      const p1 = new THREE.Vector3(p0.x + (p3.x - p0.x) * 0.14, Math.max(p0.y, endY) + peakHeight, p0.z + (p3.z - p0.z) * 0.14);
      const p2 = new THREE.Vector3(p0.x + (p3.x - p0.x) * 0.78, Math.max(p0.y, endY) + peakHeight * 0.92, p0.z + (p3.z - p0.z) * 0.78);
      const duration = Math.max(3.6, Math.min(7.5, dist / 46));

      const ribbon = this.createMissileRibbon(startPos, {
        stepDist: 2.8, wStart: 1.55, wEnd: 6.4, ptLife: 3.8,
        opacity: 0.90, cHead: 0xffe6a8, cTail: 0xcbc6bd
      });

      this.projectiles.push({
        mesh: group,
        flame: flame,
        ribbon: ribbon,
        ballistic: true,
        isICBM: true,
        p0: p0, p1: p1, p2: p2, p3: p3,
        age: 0,
        duration: duration,
        trailTimer: 0,
        onImpact: (hitPos) => {
          this.spawnWeaponExplosion(hitPos, "icbm", false);
          if (onImpact) onImpact(hitPos);
        }
      });
    },

    // Tên lửa phòng không dẫn đường đánh chặn trên không: dải ruy-băng trắng sắc nét bám sát đường bay lượn!
    launchHomingAAMissile: function (startPos, targetUnit, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6eae2, roughness: 0.38, metalness: 0.35 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xd94832, roughness: 0.45, metalness: 0.25 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x343a3a, roughness: 0.55, metalness: 0.50 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffbb44, transparent: true, opacity: 0.95 });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.2, 10), bodyMat);
      cyl.position.y = 3.1;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 10), noseMat);
      nose.position.y = 7.1;
      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 0.14), finMat);
      fin1.position.y = 0.8;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 2.1), finMat);
      fin2.position.y = 0.8;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.44, 3.0, 8), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -1.5;
      group.add(cyl, nose, fin1, fin2, flame);
      group.position.copy(startPos);
      scene.add(group);

      this.spawnFlash(startPos, 3.0, 0.13, 1.8, 18);
      this.spawnVolumetricPuff({
        pos: startPos.clone(), scaleMin: 0.5, scalePeak: 1.8, life: 1.4,
        vy: 1.6, drag: 1.8, cStart: 0xdedad0, cMid: 0xb2afa8, cEnd: 0x8f8e89
      });

      const ribbon = this.createMissileRibbon(startPos, {
        stepDist: 1.6, wStart: 0.50, wEnd: 2.35, ptLife: 2.0,
        opacity: 0.88, cHead: 0xfff2cc, cTail: 0xe2e0da
      });

      this.projectiles.push({
        mesh: group,
        flame: flame,
        ribbon: ribbon,
        homingAA: true,
        targetUnit: targetUnit,
        lastTargetPos: new THREE.Vector3(targetUnit.x, targetUnit.y, targetUnit.z),
        vel: new THREE.Vector3(0, 34, 0),
        speed: 64,
        age: 0,
        maxAge: 6.5,
        trailTimer: 0,
        onImpact: onImpact || null
      });
    },

    // ==================== 4. VỤ NỔ KIỂU DEFILADE: CHỚP LỬA + RẺ QUẠT ĐẤT ĐÁ + KHÓI 3D SÁNG–TỐI ĐỔ BÓNG ====================
    spawnWeaponExplosion: function (pos, weaponKind, isAir) {
      const kind = weaponKind || "missile";
      const lim = this.getLimits();
      const lod = this.getCameraLOD(pos.x, pos.z);
      const density = lim.lodMult * lod.detail;
      const mapIdExp = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapIdExp === "desert_front";
      const isFrozen = mapIdExp === "frozen_front";

      const profiles = {
        tank:    { s: 0.88, flash: 8.5,  light: 3.8, lRange: 30, ring: 10.0, fireN: 4,  volN: 7,  spikesN: 8,  dustN: 4, debrisN: 5,  sparksN: 10, colDur: 0.42, colHeight: 18, colLife: 3.6, capSpread: 5.5, scar: 3.2, audio: "tank" },
        vehicle: { s: 1.08, flash: 10.5, light: 4.5, lRange: 36, ring: 12.5, fireN: 5,  volN: 10, spikesN: 10, dustN: 5, debrisN: 8,  sparksN: 14, colDur: 0.58, colHeight: 24, colLife: 4.6, capSpread: 7.2, scar: 4.0, audio: "medium" },
        missile: { s: 1.22, flash: 12.0, light: 4.8, lRange: 40, ring: 14.5, fireN: 6,  volN: 11, spikesN: 12, dustN: 6, debrisN: 8,  sparksN: 14, colDur: 0.65, colHeight: 26, colLife: 4.8, capSpread: 8.0, scar: 4.4, audio: "medium" },
        bomb:    { s: 1.56, flash: 16.5, light: 6.2, lRange: 54, ring: 20.0, fireN: 8,  volN: 16, spikesN: 15, dustN: 8, debrisN: 12, sparksN: 18, colDur: 0.95, colHeight: 38, colLife: 6.4, capSpread: 11.8, scar: 5.8, audio: "bomb" },
        icbm:    { s: 2.45, flash: 28.0, light: 9.5, lRange: 92, ring: 38.0, fireN: 11, volN: 24, spikesN: 20, dustN: 10, debrisN: 16, sparksN: 24, colDur: 1.65, colHeight: 62, colLife: 9.2, capSpread: 22.0, scar: 10.0, audio: "icbm" }
      };
      const cfg = profiles[kind] || profiles.missile;
      const sc = cfg.s;

      // GIAI ĐOẠN 1: Chớp cầu lửa trắng–vàng siêu sáng (bloom giả AdditiveBlending) + đèn PointLight
      const flashPos = new THREE.Vector3(pos.x, pos.y + (isAir ? 0 : 1.9 * sc), pos.z);
      this.spawnFlash(
        flashPos,
        cfg.flash,
        kind === "icbm" ? 0.62 : (kind === "bomb" ? 0.38 : 0.24),
        cfg.light,
        cfg.lRange
      );
      // Chớp lõi trắng thứ hai gọn hơn nhưng sáng rực kiểu Defilade
      this.spawnFlash(
        new THREE.Vector3(pos.x, pos.y + (isAir ? 0 : 1.1 * sc), pos.z),
        cfg.flash * 0.56,
        kind === "icbm" ? 0.42 : 0.19,
        0, 0
      );

      const fireCount = Math.max(2, Math.round(cfg.fireN * density));
      for (let i = 0; i < fireCount; i++) {
        const a = (i / fireCount) * Math.PI * 2 + Math.random() * 0.5;
        const r = Math.random() * 2.4 * sc;
        const p = new THREE.Vector3(
          pos.x + Math.cos(a) * r,
          pos.y + (isAir ? (Math.random() - 0.5) * 2.5 : 0.9 + Math.random() * 2.5 * sc),
          pos.z + Math.sin(a) * r
        );
        this.spawnDynamicPuff({
          pos: p, kind: "fire",
          scaleStart: (2.4 + Math.random() * 1.4) * sc,
          scaleEnd: (4.8 + Math.random() * 2.2) * sc,
          life: (kind === "icbm" ? 1.35 : 0.62) + Math.random() * 0.32,
          opacity: 0.96,
          vx: Math.cos(a) * (3.6 * sc),
          vy: isAir ? (Math.random() - 0.5) * 3.0 : (4.4 + Math.random() * 3.6) * sc,
          vz: Math.sin(a) * (3.6 * sc),
          drag: 1.9, buoyancy: isAir ? 0.4 : 2.3,
          cStart: 0xfff6d4, cMid: 0xff8c24, cEnd: 0x7a1c0a,
          additive: true
        });
      }

      // Tia lửa nóng văng ra
      this.spawnSparksBurst(
        new THREE.Vector3(pos.x, pos.y + (isAir ? 0 : 1.2), pos.z),
        null, cfg.sparksN, 14 * sc, 16 * sc, 0.35 + 0.15 * sc
      );

      // GIAI ĐOẠN 2: Tia đất đá văng hình rẻ quạt + Sóng bụi + Vòng khói 3D khối sáng-tối bùng ra ngay khoảnh khắc nổ
      if (!isAir) {
        this.spawnImpactFanSpikes(pos, cfg.spikesN, 15.5 * Math.min(1.85, sc), true);
        this.spawnShockwave(pos, cfg.ring, kind === "icbm" ? 1.4 : (kind === "bomb" ? 0.98 : 0.68));
        if (kind === "icbm" || kind === "bomb") {
          this.spawnShockwave(new THREE.Vector3(pos.x, pos.y + 0.5, pos.z), cfg.ring * 0.68, kind === "icbm" ? 0.88 : 0.56, 0xffe4b8);
        }

        // Vòng khói khối 3D "bông súp lơ" bùng nổ tức thời (nhận nắng vàng ấm bên sáng, bóng đổ đen bên tối!)
        const volBaseCount = Math.max(4, Math.round(cfg.volN * 0.55 * density));
        for (let i = 0; i < volBaseCount; i++) {
          const a = (i / volBaseCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
          const outSpd = (4.8 + Math.random() * 4.5) * sc;
          const isOuterSand = (i % 2 === 0);
          const p = new THREE.Vector3(
            pos.x + Math.cos(a) * (1.2 + Math.random() * 1.4) * sc,
            pos.y + (0.9 + Math.random() * 1.6) * sc,
            pos.z + Math.sin(a) * (1.2 + Math.random() * 1.4) * sc
          );
          this.spawnVolumetricPuff({
            pos: p,
            scaleMin: 0.7 * sc,
            scalePeak: (2.3 + Math.random() * 1.35) * sc,
            life: cfg.colLife * (0.72 + Math.random() * 0.35),
            vx: Math.cos(a) * outSpd,
            vy: (3.2 + Math.random() * 3.8) * sc,
            vz: Math.sin(a) * outSpd,
            drag: 1.45,
            buoyancy: 1.35 * Math.min(1.5, sc),
            capY: pos.y + cfg.colHeight * (0.65 + Math.random() * 0.4),
            spreadRate: cfg.capSpread * 0.75,
            cStart: isOuterSand ? (isDesert ? 0xdec296 : (isFrozen ? 0xe2ebf2 : 0x70685c)) : 0x3b2618,
            cMid:   isOuterSand ? (isDesert ? 0xc2a67c : (isFrozen ? 0xbecad4 : 0x66625c)) : 0x383430,
            cEnd:   isDesert ? 0x9e8c72 : (isFrozen ? 0x9aa6b0 : 0x73716c)
          });
        }

        // Bụi đất mềm phụ trợ sát mặt đất
        const dustCount = Math.max(2, Math.round(cfg.dustN * density));
        for (let i = 0; i < dustCount; i++) {
          const a = (i / dustCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const speedOut = (6.8 + Math.random() * 4.8) * sc;
          const p = new THREE.Vector3(pos.x + Math.cos(a) * 1.5 * sc, pos.y + 0.7, pos.z + Math.sin(a) * 1.5 * sc);
          this.spawnDynamicPuff({
            pos: p, kind: "dust",
            scaleStart: (2.6 + Math.random() * 1.2) * sc,
            scaleEnd: (6.8 + Math.random() * 2.5) * sc,
            life: (1.8 + Math.random() * 0.9) * Math.min(1.5, sc),
            opacity: 0.54,
            vx: Math.cos(a) * speedOut,
            vy: (2.2 + Math.random() * 2.4) * sc,
            vz: Math.sin(a) * speedOut,
            drag: 2.1, buoyancy: 0.55,
            cStart: isDesert ? 0xc8a472 : (isFrozen ? 0xe4edf4 : 0x6b5a44),
            cMid:   isDesert ? 0xa3855d : (isFrozen ? 0xc1cdd8 : 0x574c3e),
            cEnd:   isDesert ? 0x7d6c56 : (isFrozen ? 0x9aa6b2 : 0x4b4640)
          });
        }

        this.spawnDebrisBurst(pos, cfg.debrisN, 11.5 * Math.min(1.8, sc), kind === "tank" ? "dirt" : "mixed");
        this.spawnBattleScar(pos.x, pos.z, cfg.scar, false, 0);
      } else {
        // Nổ phòng không trên không: cụm khói đạn 3D tối có sáng-tối + mảnh cháy rơi
        const airVolN = Math.max(4, Math.round(7 * density));
        for (let i = 0; i < airVolN; i++) {
          const a = (i / airVolN) * Math.PI * 2;
          this.spawnVolumetricPuff({
            pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 3.2)),
            scaleMin: 0.8 * sc, scalePeak: (2.4 + Math.random() * 1.1) * sc,
            life: 3.2 + Math.random() * 1.0,
            vx: Math.cos(a) * 3.6 + 1.1, vy: (Math.random() - 0.3) * 2.2, vz: Math.sin(a) * 3.6,
            drag: 1.4, buoyancy: 0.35,
            cStart: 0x2a2724, cMid: 0x4b4844, cEnd: 0x787570
          });
        }
        this.spawnDebrisBurst(pos, 6, 10, "ember");
      }

      // GIAI ĐOẠN 3–5: Bộ phát cột khói 3D cuộn "bông súp lơ" bốc cao -> nở tán đỉnh đổ bóng xuống nhà/đất
      if (!isAir) {
        this.plumeEmitters.push({
          x: pos.x, y: pos.y, z: pos.z,
          kind: kind,
          scale: sc,
          age: 0,
          duration: cfg.colDur,
          emitTimer: 0,
          emitInterval: kind === "icbm" ? 0.095 : (kind === "bomb" ? 0.09 : 0.085),
          capY: pos.y + cfg.colHeight,
          colLife: cfg.colLife,
          capSpread: cfg.capSpread,
          density: density
        });
      }

      if (Game.SoundManager && Game.SoundManager.playExplosion) {
        Game.SoundManager.playExplosion(cfg.audio, pos);
      }
    },

    spawnLayeredExplosion: function (pos, tier, isAir) {
      const mapKind = tier === "large" ? "icbm" : (tier === "small" ? "tank" : (tier === "bomb" ? "bomb" : "missile"));
      this.spawnWeaponExplosion(pos, mapKind, !!isAir);
    },

    spawnAirExplosion: function (pos) {
      this.spawnWeaponExplosion(pos, "missile", true);
    },

    spawnGroundExplosion: function (pos) {
      this.spawnWeaponExplosion(pos, "vehicle", false);
    },

    launchMissile: function (startPos, isICBM, isInterceptor) {
      const targetPos = new THREE.Vector3(startPos.x + (Math.random() - 0.5) * 90, startPos.y, startPos.z + (Math.random() - 0.5) * 90);
      if (isICBM) {
        this.launchBallisticICBM(startPos, targetPos, null);
      } else {
        this.spawnTacticalRocket(startPos, targetPos, null);
      }
      void isInterceptor;
    },

    // ==================== 5. XÁC PHƯƠNG TIỆN CHÁY, BỘ BINH, HỐ BOM & SẬP CÔNG TRÌNH ====================
    spawnVehicleWreck: function (unit) {
      if (!unit || !unit.mesh) return;
      const scene = Game.Engine.scene;
      const charredMat = Game.ModelFactory && Game.ModelFactory.mats ? Game.ModelFactory.mats.wreckCharred : null;

      if (charredMat) {
        unit.mesh.traverse(child => {
          if (child.isMesh) child.material = charredMat;
        });
      }

      unit.mesh.rotation.z += (Math.random() - 0.5) * 0.24;
      unit.mesh.rotation.x += (Math.random() - 0.5) * 0.16;
      const anim = unit.mesh.userData.anim || {};
      if (anim.turrets) {
        anim.turrets.forEach(t => {
          t.rotation.y += (Math.random() - 0.5) * 1.1;
          t.rotation.z += (Math.random() - 0.5) * 0.28;
        });
      }

      const lim = this.getLimits();
      while (this.wrecks.length >= lim.wrecks) {
        const oldest = this.wrecks.shift();
        scene.remove(oldest.mesh);
      }

      this.wrecks.push({
        mesh: unit.mesh,
        x: unit.x,
        y: unit.y,
        z: unit.z,
        age: 0,
        fireDuration: 22.0,
        maxAge: 52.0,
        smokeTimer: 0,
        fireTimer: 0,
        flareTimer: 2.5 + Math.random() * 3.5
      });
    },

    spawnInfantryCorpse: function (unit) {
      if (!unit || !unit.mesh) return;
      const scene = Game.Engine.scene;
      const lim = this.getLimits();
      while (this.corpses.length >= lim.corpses) {
        const oldest = this.corpses.shift();
        scene.remove(oldest.mesh);
      }
      const anim = unit.mesh.userData.anim || {};
      this.corpses.push({
        mesh: unit.mesh,
        soldiers: anim.soldiers || [],
        age: 0,
        fallDuration: 0.45,
        maxAge: 14.0
      });
    },

    spawnBattleScar: function (x, z, radius, isTrack, rotY) {
      // Nếu là vệt xích, nay đã dùng hệ thống Continuous Track Ribbon (recordVehicleTrack); giữ fallback an toàn
      if (isTrack) return;

      const scene = Game.Engine.scene;
      const lim = this.getLimits();
      while (this.scars.length >= lim.scars) {
        const old = this.scars.shift();
        scene.remove(old);
      }
      const gy = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 0.16;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";

      const grp = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.72, 12),
        new THREE.MeshBasicMaterial({ color: 0x161412, transparent: true, opacity: 0.78, depthWrite: false })
      );
      core.rotation.x = -Math.PI / 2;
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.70, radius * 1.12, 12),
        new THREE.MeshBasicMaterial({ color: isDesert ? 0x735b3d : 0x3d382f, transparent: true, opacity: 0.58, depthWrite: false })
      );
      rim.rotation.x = -Math.PI / 2;
      grp.add(core, rim);
      grp.position.set(x, gy, z);
      scene.add(grp);
      this.scars.push(grp);
      void rotY;
    },

    spawnSandDustKick: function (x, y, z) {
      if (Game.SimState && Game.SimState.qualityLevel === "low") return;
      const lod = this.getCameraLOD(x, z);
      if (lod.dist > 340) return;
      this.spawnPuff(
        new THREE.Vector3(x + (Math.random() - 0.5) * 2.4, y + 0.8, z + (Math.random() - 0.5) * 2.4),
        "dust",
        2.1 + Math.random() * 1.0,
        0.92,
        (Math.random() - 0.5) * 1.4,
        1.3,
        (Math.random() - 0.5) * 1.4
      );
    },

    spawnOrderPing: function (x, z, colorHex) {
      const gy = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 0.38;
      this.spawnShockwave(new THREE.Vector3(x, gy, z), 3.6, 0.52, colorHex || 0x7be884);
    },

    spawnWorkEffect: function (pos, isWelding) {
      if (Game.SoundManager) {
        if (isWelding && Game.SoundManager.playWeldingSpark) Game.SoundManager.playWeldingSpark(pos);
        else if (!isWelding && Game.SoundManager.playOilPump) Game.SoundManager.playOilPump(pos);
      }
      if (Game.SimState && Game.SimState.qualityLevel === "low") return;
      if (isWelding) {
        this.spawnSparksBurst(new THREE.Vector3(pos.x, pos.y + 1.4, pos.z), null, 3, 5, 6, 0.25);
      } else {
        this.spawnPuff(
          new THREE.Vector3(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 1.6, pos.z + (Math.random() - 0.5) * 1.4),
          "dust", 1.35, 0.72, (Math.random() - 0.5) * 0.9, 1.8, (Math.random() - 0.5) * 0.9
        );
      }
    },

    // Bước 3 (G14): Hiệu ứng cháy xém, bám tro & bốc khói/lửa động khi Công trình hoặc Nhà chính bị trúng đạn
    onStructureDamaged: function (structure) {
      if (!structure || !structure.mesh || structure.hp <= 0 || !structure.maxHp) return;
      const ratio = Math.max(0, Math.min(1, structure.hp / structure.maxHp));
      if (ratio >= 0.85) return;

      // 1. Nhân bản vật liệu 1 lần duy nhất cho công trình bị hư hại (KHÔNG sửa vật liệu dùng chung trong ModelFactory.mats!)
      if (!structure._dmgCloned) {
        structure._dmgCloned = true;
        structure._dmgMeshes = [];
        structure.mesh.traverse(child => {
          if (child.isMesh && child.material && child.material.color) {
            // Bỏ qua mặt bóng tiếp xúc (Contact AO)
            if (child.material === (Game.ModelFactory && Game.ModelFactory._contactAOMat)) return;
            const cloned = child.material.clone();
            cloned.userData = cloned.userData || {};
            cloned.userData._origHex = cloned.color.getHex();
            cloned.userData._origRough = cloned.roughness !== undefined ? cloned.roughness : 0.8;
            child.material = cloned;
            structure._dmgMeshes.push(child);
          }
        });
      }

      // 2. Làm tối/cháy xém bề mặt công trình dần theo lượng máu đã mất (nhẹ ở 75%, nặng ở <35%)
      const charFactor = Math.max(0, Math.min(0.68, (0.85 - ratio) * 0.82));
      const sootCol = new THREE.Color(0x1e1b19);
      const tmpC = new THREE.Color();
      if (structure._dmgMeshes) {
        for (let i = 0; i < structure._dmgMeshes.length; i++) {
          const m = structure._dmgMeshes[i].material;
          if (!m || !m.color || !m.userData || m.userData._origHex === undefined) continue;
          tmpC.setHex(m.userData._origHex).lerp(sootCol, charFactor);
          m.color.copy(tmpC);
          if (m.roughness !== undefined) {
            m.roughness = Math.min(0.98, m.userData._origRough + charFactor * 0.28);
          }
        }
      }

      // 3. Gắn mảng vết cháy đen & mảnh vỡ gạch đá ngay trên công trình theo ngưỡng HP (<70%, <45%, <25%)
      const desiredStage = ratio < 0.28 ? 3 : (ratio < 0.52 ? 2 : (ratio < 0.78 ? 1 : 0));
      const curStage = structure._scorchStage || 0;
      if (desiredStage > curStage) {
        if (!this.sharedMats.scorchMark) {
          this.sharedMats.scorchMark = new THREE.MeshBasicMaterial({
            color: 0x141210, transparent: true, opacity: 0.76, depthWrite: false, side: THREE.DoubleSide
          });
          this.sharedMats.rubbleScorch = new THREE.MeshStandardMaterial({
            color: 0x2b2724, roughness: 0.96, flatShading: true
          });
        }
        const rad = Math.max(6, (structure.radius || 14) * 0.55);
        for (let st = curStage + 1; st <= desiredStage; st++) {
          const ang = st * 2.15 + (structure.x || 0) * 0.1;
          // Vết cháy đen lan trên nền/mái
          const patch = new THREE.Mesh(new THREE.CircleGeometry(2.4 + st * 0.9, 9), this.sharedMats.scorchMark);
          patch.rotation.x = -Math.PI / 2;
          patch.position.set(Math.cos(ang) * rad * 0.52, 1.15 + (st === 2 ? 3.8 : 0.1), Math.sin(ang) * rad * 0.52);
          structure.mesh.add(patch);

          // Đống gạch cháy xém rơi vãi quanh chân tường khi hư hại nặng
          if (st >= 2) {
            for (let c = 0; c < 3; c++) {
              const chunk = new THREE.Mesh(this.sharedGeos.debris, this.sharedMats.rubbleScorch);
              const ca = ang + c * 0.95;
              chunk.position.set(Math.cos(ca) * rad * 0.85, 0.95, Math.sin(ca) * rad * 0.85);
              chunk.scale.set(1.6 + c * 0.4, 0.9, 1.4);
              chunk.rotation.set(c, ca, 0);
              structure.mesh.add(chunk);
            }
          }
        }
        structure._scorchStage = desiredStage;
      }

      // 4. Đăng ký công trình vào danh sách bốc khói / phát lửa liên tục
      let tracked = false;
      for (let i = 0; i < this.damagedStructures.length; i++) {
        if (this.damagedStructures[i].ref === structure) { tracked = true; break; }
      }
      if (!tracked) {
        this.damagedStructures.push({
          ref: structure,
          smokeTimer: 0,
          fireTimer: 0
        });
      }
    },

    updateDamagedStructures: function (simDt) {
      if (this.damagedStructures.length === 0) return;
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const smokeInt = q === "low" ? 1.1 : (q === "medium" ? 0.72 : 0.52);
      const fireInt  = q === "low" ? 0.65 : (q === "medium" ? 0.42 : 0.28);

      for (let i = this.damagedStructures.length - 1; i >= 0; i--) {
        const entry = this.damagedStructures[i];
        const st = entry.ref;
        if (!st || st.hp <= 0 || !st.mesh || !st.mesh.parent) {
          this.damagedStructures.splice(i, 1);
          continue;
        }
        const ratio = st.hp / Math.max(1, st.maxHp);
        if (ratio >= 0.85) {
          this.damagedStructures.splice(i, 1);
          continue;
        }
        if (st.mesh.visible === false) continue;

        const lod = this.getCameraLOD(st.x, st.z);
        if (lod.dist > 540) continue;

        const severity = Math.min(1, (0.85 - ratio) / 0.75); // 0..1
        const rad = (st.radius || 14) * 0.45;
        entry.smokeTimer += simDt;
        entry.fireTimer += simDt;

        const effSmoke = smokeInt * (1.45 - severity * 0.65);
        if (entry.smokeTimer >= effSmoke) {
          entry.smokeTimer = 0;
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * rad;
          this.spawnVolumetricPuff({
            pos: new THREE.Vector3(st.x + Math.cos(a) * d, (st.y || 0) + 4.5 + Math.random() * 2.5, st.z + Math.sin(a) * d),
            scaleMin: 0.75 + severity * 0.45,
            scalePeak: 2.1 + severity * 1.45,
            life: 3.4 + severity * 1.2,
            vx: (Math.random() - 0.5) * 1.2,
            vy: 3.2 + severity * 2.0,
            vz: (Math.random() - 0.5) * 1.2,
            drag: 0.62,
            buoyancy: 1.35,
            capY: (st.y || 0) + 26 + severity * 12,
            spreadRate: 4.2,
            cStart: ratio < 0.45 ? 0x26201c : 0x524f4b,
            cMid:   ratio < 0.45 ? 0x3b3835 : 0x6b6863,
            cEnd:   0x8a8782
          });
        }

        if (ratio < 0.48 && entry.fireTimer >= fireInt) {
          entry.fireTimer = 0;
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * rad;
          this.spawnDynamicPuff({
            pos: new THREE.Vector3(st.x + Math.cos(a) * d, (st.y || 0) + 3.6 + Math.random() * 2.2, st.z + Math.sin(a) * d),
            kind: "fire",
            scaleStart: 2.0 + severity * 1.1,
            scaleEnd: 3.8 + severity * 1.6,
            life: 0.52,
            opacity: 0.88,
            vx: (Math.random() - 0.5) * 0.8,
            vy: 2.8 + severity * 1.6,
            vz: (Math.random() - 0.5) * 0.8,
            drag: 1.7, buoyancy: 1.4,
            cStart: 0xffe8a4, cMid: 0xf2761c, cEnd: 0x6e1808,
            additive: true
          });
        }
      }
    },

    spawnBuildingCollapse: function (building) {
      if (!building) return;
      const pos = new THREE.Vector3(building.x, building.y || 0, building.z);
      this.spawnWeaponExplosion(pos, "bomb", false);
      if (Game.SoundManager && Game.SoundManager.playBuildingCollapse) Game.SoundManager.playBuildingCollapse(pos);
      this.spawnDebrisBurst(pos, 12, 13, "dirt");

      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      for (let i = 0; i < 6; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * building.radius * 1.3;
        p.y += 1.4 + Math.random() * 2.8;
        p.z += (Math.random() - 0.5) * building.radius * 1.3;
        this.spawnVolumetricPuff({
          pos: p, scaleMin: 1.2, scalePeak: 3.8 + Math.random() * 1.4, life: 4.0,
          vx: (Math.random() - 0.5) * 3.0, vy: 3.4, vz: (Math.random() - 0.5) * 3.0,
          drag: 1.0, buoyancy: 1.1,
          cStart: isDesert ? 0xd2b78e : 0x7c7870, cMid: isDesert ? 0xb49c79 : 0x6b6964, cEnd: 0x857f76
        });
      }

      const scene = Game.Engine.scene;
      const rubbleGroup = new THREE.Group();
      const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x6b6254, roughness: 0.96, flatShading: true });
      for (let i = 0; i < 8; i++) {
        const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (i % 3) * 0.75, 0), rubbleMat);
        const a = (i / 8) * Math.PI * 2;
        const d = (i % 2 === 0 ? 0.32 : 0.68) * building.radius;
        chunk.position.set(building.x + Math.cos(a) * d, pos.y + 0.65, building.z + Math.sin(a) * d);
        chunk.scale.set(1.35, 0.58, 1.15);
        chunk.castShadow = true;
        rubbleGroup.add(chunk);
      }
      scene.add(rubbleGroup);
      this.scars.push(rubbleGroup);
    },

    // ==================== 6. VÒNG LẶP CẬP NHẬT CHÍNH ====================
    update: function (simDt) {
      const scene = Game.Engine.scene;
      const mapIdUpd = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapIdUpd === "desert_front";
      const isFrozen = mapIdUpd === "frozen_front";
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const windX = isFrozen ? 2.8 : (isDesert ? 2.2 : 1.15);
      const windZ = isFrozen ? 0.95 : (isDesert ? 0.65 : 0.35);

      // Đồng bộ thời gian & màu vệt xích theo bản đồ trên GPU (Sa mạc: cát nâu, Tuyết: bùn đen nổi bật, Đồng bằng: đất tối)
      this.trackClock += simDt;
      if (this.trackMat) {
        this.trackMat.uniforms.uTime.value = this.trackClock;
        this.trackMat.uniforms.uColor.value.setHex(isDesert ? 0x7a5b36 : (isFrozen ? 0x353c45 : 0x262119));
        this.trackMat.uniforms.uOpacity.value = isFrozen ? 0.64 : (isDesert ? 0.56 : 0.48);
      }

      // Cập nhật khói & lửa cháy từ các Công trình / Nhà chính đang bị hư hại
      this.updateDamagedStructures(simDt);

      // 1. Bộ phát cột khói 3D "bông súp lơ" nhiều giai đoạn sau vụ nổ (có sáng-tối & đổ bóng thật!)
      for (let i = this.plumeEmitters.length - 1; i >= 0; i--) {
        const em = this.plumeEmitters[i];
        em.age += simDt;
        em.emitTimer -= simDt;
        if (em.emitTimer <= 0) {
          em.emitTimer = em.emitInterval;
          const progress = Math.min(1, em.age / em.duration);
          const sc = em.scale;
          const clusterCount = (em.kind === "icbm" ? 3 : (em.kind === "bomb" ? 2 : 1));

          for (let k = 0; k < clusterCount; k++) {
            const jit = (1.1 + progress * 2.4) * sc;
            const p = new THREE.Vector3(
              em.x + (Math.random() - 0.5) * jit,
              em.y + 1.4 + progress * 3.4 * sc,
              em.z + (Math.random() - 0.5) * jit
            );

            // Xen kẽ khối khói đỉnh sáng cát kem/tro sáng và khối lõi đen khói dầu -> tương phản sáng-tối cực dày!
            const isCrownBright = (k % 2 === 0 && progress > 0.22);
            const cStart = isCrownBright
              ? (isDesert ? 0xd9be93 : (isFrozen ? 0xdce6ee : 0x8f8a80))
              : (progress < 0.35 ? 0x452b1c : 0x282522);
            const cMid = isCrownBright
              ? (isDesert ? 0xc0a57e : (isFrozen ? 0xb5c2cd : 0x7a7670))
              : (isDesert ? 0x5c5042 : (isFrozen ? 0x494f56 : 0x454340));
            const cEnd = isDesert ? 0x9c8b74 : (isFrozen ? 0x8f9ba6 : 0x6c6a66);
            const riseSpd = (5.8 + (1 - progress) * 5.6) * Math.min(1.75, sc);

            this.spawnVolumetricPuff({
              pos: p,
              scaleMin: (0.8 + (1 - progress) * 0.6) * sc,
              scalePeak: (2.6 + progress * 2.1 + Math.random() * 0.9) * sc,
              life: em.colLife * (0.85 + Math.random() * 0.35),
              vx: (Math.random() - 0.5) * 2.8 * sc,
              vy: riseSpd,
              vz: (Math.random() - 0.5) * 2.8 * sc,
              drag: 0.88,
              buoyancy: 2.0 * Math.min(1.6, sc),
              capY: em.capY + (Math.random() - 0.5) * 5.5,
              spreadRate: em.capSpread,
              cStart: cStart,
              cMid: cMid,
              cEnd: cEnd
            });
          }

          // Lõi lửa nóng bùng thêm ở đầu vụ nổ Bom / ICBM
          if (progress < 0.42 && (em.kind === "icbm" || em.kind === "bomb") && em.density > 0.4) {
            this.spawnDynamicPuff({
              pos: new THREE.Vector3(em.x + (Math.random() - 0.5) * 2.5 * sc, em.y + 2.2 * sc, em.z + (Math.random() - 0.5) * 2.5 * sc),
              kind: "fire",
              scaleStart: 2.8 * sc, scaleEnd: 5.8 * sc, life: 0.62, opacity: 0.88,
              vx: (Math.random() - 0.5) * 2.0, vy: 6.0 * sc, vz: (Math.random() - 0.5) * 2.0,
              drag: 1.6, buoyancy: 1.8,
              cStart: 0xffe49c, cMid: 0xe66a18, cEnd: 0x5c1808, additive: true
            });
          }
        }
        if (em.age >= em.duration) {
          this.plumeEmitters.splice(i, 1);
        }
      }

      // 1B. Cập nhật toàn bộ khối khói 3D sáng–tối & đổ bóng (1 draw call InstancedMesh)
      if (this.volSmokeMesh) {
        this.volSmokeMesh.castShadow = (q !== "low");
        const dummy = this._dummy;
        const col = this._colorTmp;

        for (let i = this.volPuffs.length - 1; i >= 0; i--) {
          const vp = this.volPuffs[i];
          vp.age += simDt;
          const t = vp.age / vp.life;
          if (t >= 1) {
            this.volPuffs.splice(i, 1);
            continue;
          }

          const damp = Math.max(0, 1 - vp.drag * simDt);
          vp.vx = vp.vx * damp + windX * 0.42 * simDt;
          vp.vz = vp.vz * damp + windZ * 0.42 * simDt;

          if (vp.buoyancy > 0 && vp.y < vp.capY) {
            vp.vy = vp.vy * (1 - vp.drag * 0.32 * simDt) + vp.buoyancy * simDt;
          } else if (vp.y >= vp.capY && vp.spreadRate > 0) {
            vp.vy *= Math.max(0, 1 - 2.3 * simDt);
            const spreadAng = vp.ry * 1.9;
            vp.vx += Math.cos(spreadAng) * vp.spreadRate * 0.34 * simDt;
            vp.vz += Math.sin(spreadAng) * vp.spreadRate * 0.34 * simDt;
          } else {
            vp.vy *= damp;
          }

          vp.x += vp.vx * simDt;
          vp.y += vp.vy * simDt;
          vp.z += vp.vz * simDt;
          vp.rx += vp.rsx * simDt;
          vp.ry += vp.rsy * simDt;
          vp.rz += vp.rsz * simDt;

          // Đường cong kích thước: nở cuộn nhanh -> phồng lớn giữ khối -> thu mượt khi tan hết
          let sc;
          if (t < 0.14) {
            const k = t / 0.14;
            sc = vp.scaleMin + (vp.scalePeak - vp.scaleMin) * (1 - Math.pow(1 - k, 3));
          } else if (t < 0.72) {
            const k = (t - 0.14) / 0.58;
            sc = vp.scalePeak * (1 + k * 0.32);
          } else {
            const k = (t - 0.72) / 0.28;
            sc = vp.scalePeak * 1.32 * Math.pow(Math.max(0, 1 - k), 1.75);
          }

          dummy.position.set(vp.x, vp.y, vp.z);
          dummy.rotation.set(vp.rx, vp.ry, vp.rz);
          dummy.scale.set(sc, sc * vp.squashY, sc);
          dummy.updateMatrix();
          this.volSmokeMesh.setMatrixAt(i, dummy.matrix);

          if (t < 0.42) {
            col.copy(vp.cStart).lerp(vp.cMid, t / 0.42);
          } else {
            col.copy(vp.cMid).lerp(vp.cEnd, (t - 0.42) / 0.58);
          }
          this.volSmokeMesh.setColorAt(i, col);
        }

        const activeCount = Math.min(this.MAX_VOL_PUFFS, this.volPuffs.length);
        this.volSmokeMesh.count = activeCount;
        if (activeCount > 0) {
          this.volSmokeMesh.instanceMatrix.needsUpdate = true;
          if (this.volSmokeMesh.instanceColor) this.volSmokeMesh.instanceColor.needsUpdate = true;
        }
      }

      // 1C. Cập nhật tia đất đá văng hình rẻ quạt
      for (let i = this.activeSparksFan.length - 1; i >= 0; i--) {
        const sk = this.activeSparksFan[i];
        sk.age += simDt;
        const t = sk.age / sk.life;
        if (t >= 1) {
          sk.active = false;
          sk.mesh.visible = false;
          this.activeSparksFan.splice(i, 1);
          continue;
        }
        sk.vy -= 26 * simDt;
        const nx = sk.mesh.position.x + sk.vx * simDt;
        const ny = sk.mesh.position.y + sk.vy * simDt;
        const nz = sk.mesh.position.z + sk.vz * simDt;
        sk.mesh.lookAt(nx + sk.vx, ny + sk.vy, nz + sk.vz);
        sk.mesh.position.set(nx, ny, nz);
        const fade = Math.max(0.05, 1 - t * t);
        sk.mesh.scale.set(sk.baseW * fade, sk.baseW * fade, sk.baseLen * (0.4 + 0.6 * fade));
      }

      // 2. Chớp nổ trắng-vàng siêu sáng (pooled)
      for (let i = this.activeFlashes.length - 1; i >= 0; i--) {
        const fl = this.activeFlashes[i];
        fl.age += simDt;
        const t = fl.age / fl.life;
        if (t >= 1) {
          fl.active = false;
          fl.sprite.visible = false;
          this.activeFlashes.splice(i, 1);
          continue;
        }
        const s = fl.baseScale * (1 + t * 0.65);
        fl.sprite.scale.set(s, s, 1);
        fl.sprite.material.opacity = (1 - t) * (1 - t);
      }

      // 3. Ánh sáng vụ nổ động (pooled)
      for (let i = this.activeLights.length - 1; i >= 0; i--) {
        const lt = this.activeLights[i];
        lt.age += simDt;
        const t = lt.age / lt.life;
        if (t >= 1) {
          lt.active = false;
          lt.light.intensity = 0;
          lt.light.visible = false;
          this.activeLights.splice(i, 1);
          continue;
        }
        lt.light.intensity = lt.peakIntensity * Math.pow(1 - t, 1.8);
      }

      // 4. Tia lửa nóng (pooled)
      for (let i = this.activeSparks.length - 1; i >= 0; i--) {
        const sp = this.activeSparks[i];
        sp.age += simDt;
        if (sp.age >= sp.life) {
          sp.active = false;
          sp.mesh.visible = false;
          this.activeSparks.splice(i, 1);
          continue;
        }
        sp.vy -= 18 * simDt;
        const px = sp.mesh.position.x + sp.vx * simDt;
        const py = sp.mesh.position.y + sp.vy * simDt;
        const pz = sp.mesh.position.z + sp.vz * simDt;
        sp.mesh.lookAt(px + sp.vx, py + sp.vy, pz + sp.vz);
        sp.mesh.position.set(px, py, pz);
      }

      // 5. Mảnh vỡ 3D & tàn lửa văng ra (pooled)
      for (let i = this.activeDebris.length - 1; i >= 0; i--) {
        const db = this.activeDebris[i];
        db.age += simDt;
        if (db.age >= db.life) {
          db.active = false;
          db.mesh.visible = false;
          this.activeDebris.splice(i, 1);
          continue;
        }
        db.vy -= 28 * simDt;
        db.mesh.position.x += db.vx * simDt;
        db.mesh.position.y += db.vy * simDt;
        db.mesh.position.z += db.vz * simDt;
        db.mesh.rotation.x += db.rx * simDt;
        db.mesh.rotation.y += db.ry * simDt;

        if (db.isEmber && db.age < db.life * 0.7) {
          db.trailTimer += simDt;
          if (db.trailTimer >= 0.14) {
            db.trailTimer = 0;
            this.spawnDynamicPuff({
              pos: db.mesh.position.clone(), kind: "smoke",
              scaleStart: 0.9, scaleEnd: 2.3, life: 0.85, opacity: 0.42,
              vy: 0.8, drag: 1.5, cStart: 0x262422, cMid: 0x454340, cEnd: 0x62605d
            });
          }
        }

        const gy = Math.max(Game.MapData.getTerrainHeight(db.mesh.position.x, db.mesh.position.z), Game.CONFIG.WATER_LEVEL);
        if (db.mesh.position.y < gy + 0.22) {
          db.mesh.position.y = gy + 0.22;
          db.vy = -db.vy * 0.28;
          db.vx *= 0.55;
          db.vz *= 0.55;
        }
      }

      // 6. Sóng bụi / sóng xung kích mặt đất (pooled)
      for (let i = this.activeRings.length - 1; i >= 0; i--) {
        const rg = this.activeRings[i];
        rg.age += simDt;
        const t = rg.age / rg.life;
        if (t >= 1) {
          rg.active = false;
          rg.mesh.visible = false;
          this.activeRings.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - t, 2.2);
        const s = rg.startScale + ease * rg.maxRadius;
        rg.mesh.scale.set(s, s, 1);
        rg.mesh.material.opacity = (1 - t) * rg.baseOp;
      }

      // 7. Bom rơi từ tiêm kích
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const b = this.bombs[i];
        b.vy -= b.gravity * simDt;
        b.mesh.position.x += b.vx * simDt;
        b.mesh.position.y += b.vy * simDt;
        b.mesh.position.z += b.vz * simDt;
        const dir = new THREE.Vector3(b.vx, b.vy, b.vz).normalize();
        b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);

        const groundY = Math.max(Game.MapData.getTerrainHeight(b.mesh.position.x, b.mesh.position.z), Game.CONFIG.WATER_LEVEL);
        if (b.mesh.position.y <= groundY + 0.3) {
          const hitPos = new THREE.Vector3(b.mesh.position.x, groundY, b.mesh.position.z);
          scene.remove(b.mesh);
          this.bombs.splice(i, 1);
          this.spawnWeaponExplosion(hitPos, "bomb", false);
          if (b.onImpact) b.onImpact(hitPos);
        }
      }

      // 8. Tên lửa 3D (ICBM, MLRS Rocket, Phòng không Homing) + cập nhật đầu dải ruy-băng liền mạch!
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.age += simDt;

        if (pr.ballistic) {
          const t = Math.min(1, pr.age / pr.duration);
          const u = 1 - t;
          const prevPos = pr.mesh.position.clone();
          const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
          const x = b0 * pr.p0.x + b1 * pr.p1.x + b2 * pr.p2.x + b3 * pr.p3.x;
          const y = b0 * pr.p0.y + b1 * pr.p1.y + b2 * pr.p2.y + b3 * pr.p3.y;
          const z = b0 * pr.p0.z + b1 * pr.p1.z + b2 * pr.p2.z + b3 * pr.p3.z;
          pr.mesh.position.set(x, y, z);

          const moveDir = pr.mesh.position.clone().sub(prevPos);
          if (moveDir.lengthSq() > 0.0001) {
            moveDir.normalize();
            pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), moveDir);
          }
          if (pr.flame) pr.flame.scale.y = 0.85 + Math.random() * 0.48;

          const tailPos = pr.mesh.position.clone().addScaledVector(moveDir, pr.isICBM ? -4.8 : -1.4);
          if (pr.ribbon) this.updateRibbonHead(pr.ribbon, tailPos);

          // Chỉ thêm chớp lửa nhỏ sát vòi phun ICBM (vệt khói chính đã liền mạch nhờ Ribbon!)
          if (pr.isICBM) {
            pr.trailTimer += simDt;
            if (pr.trailTimer >= 0.09) {
              pr.trailTimer = 0;
              this.spawnDynamicPuff({
                pos: tailPos, kind: "fire", scaleStart: 3.0, scaleEnd: 4.8, life: 0.28, opacity: 0.88,
                drag: 2.0, cStart: 0xffe8a0, cMid: 0xff8224, cEnd: 0x992c0a, additive: true
              });
            }
          }

          if (t >= 1) {
            const hitPos = pr.p3.clone();
            if (pr.ribbon) this.detachMissileRibbon(pr.ribbon);
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            if (pr.onImpact) pr.onImpact(hitPos);
          }
          continue;
        }

        if (pr.homingAA) {
          const tUnit = pr.targetUnit;
          const targetAlive = tUnit && tUnit.hp > 0 && Game.UnitManager && Game.UnitManager.units.indexOf(tUnit) !== -1;

          if (!targetAlive) {
            const airPos = pr.mesh.position.clone();
            if (pr.ribbon) this.detachMissileRibbon(pr.ribbon);
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            this.spawnAirExplosion(airPos);
            continue;
          }

          pr.lastTargetPos.set(tUnit.x, tUnit.y, tUnit.z);
          const toTarget = pr.lastTargetPos.clone().sub(pr.mesh.position);
          const dist = toTarget.length();

          if (pr.age > 0.22 && dist > 0.01) {
            const desiredVel = toTarget.normalize().multiplyScalar(pr.speed);
            pr.vel.lerp(desiredVel, Math.min(1, simDt * 7.5));
            pr.vel.normalize().multiplyScalar(pr.speed);
          }

          pr.mesh.position.addScaledVector(pr.vel, simDt);
          const dirAA = pr.vel.clone().normalize();
          pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirAA);
          if (pr.flame) pr.flame.scale.y = 0.8 + Math.random() * 0.45;

          const tailAA = pr.mesh.position.clone().addScaledVector(dirAA, -1.5);
          if (pr.ribbon) this.updateRibbonHead(pr.ribbon, tailAA);

          if (dist <= 6.2 || pr.age >= pr.maxAge) {
            const hitAirPos = pr.lastTargetPos.clone();
            if (pr.ribbon) this.detachMissileRibbon(pr.ribbon);
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            this.spawnAirExplosion(hitAirPos);
            if (dist <= 9.0 && pr.onImpact) pr.onImpact(tUnit);
          }
          continue;
        }
      }

      // 8B. Cập nhật toàn bộ dải ruy-băng khói tên lửa & pháo
      this.updateAllRibbons(simDt, windX, windZ);

      // 9. Cập nhật hạt Sprite lửa/bụi/khói thuốc súng
      for (let i = this.activePuffs.length - 1; i >= 0; i--) {
        const pf = this.activePuffs[i];
        pf.age += simDt;
        const t = pf.age / pf.life;
        if (t >= 1) {
          pf.active = false;
          pf.sprite.visible = false;
          this.activePuffs.splice(i, 1);
          continue;
        }

        const damp = Math.max(0, 1 - pf.drag * simDt);
        pf.vx = pf.vx * damp + (pf.isFire ? 0 : windX * simDt * 0.45);
        pf.vz = pf.vz * damp + (pf.isFire ? 0 : windZ * simDt * 0.45);

        const spPos = pf.sprite.position;
        if (pf.buoyancy > 0 && spPos.y < pf.capY) {
          pf.vy = pf.vy * (1 - pf.drag * 0.35 * simDt) + pf.buoyancy * simDt;
        } else if (spPos.y >= pf.capY && pf.spreadRate > 0) {
          pf.vy *= Math.max(0, 1 - 2.4 * simDt);
          const angleSpread = pf.rot * 2.1;
          pf.vx += Math.cos(angleSpread) * pf.spreadRate * 0.32 * simDt;
          pf.vz += Math.sin(angleSpread) * pf.spreadRate * 0.32 * simDt;
        } else {
          pf.vy *= damp;
        }

        spPos.x += pf.vx * simDt;
        spPos.y += pf.vy * simDt;
        spPos.z += pf.vz * simDt;

        pf.rot += pf.rotSpd * simDt;
        pf.sprite.material.rotation = pf.rot;

        const growEase = 1 - Math.pow(1 - t, 1.6);
        const sc = pf.scaleStart + (pf.scaleEnd - pf.scaleStart) * growEase;
        pf.sprite.scale.set(sc, sc, 1);

        if (t < 0.42) {
          this.tmpColor.copy(pf.cStart).lerp(pf.cMid, t / 0.42);
        } else {
          this.tmpColor.copy(pf.cMid).lerp(pf.cEnd, (t - 0.42) / 0.58);
        }
        pf.sprite.material.color.copy(this.tmpColor);

        const fadeIn = Math.min(1, t / 0.08);
        const fadeOut = Math.pow(Math.max(0, 1 - Math.max(0, (t - 0.18) / 0.82)), 1.45);
        pf.sprite.material.opacity = pf.baseOp * fadeIn * fadeOut;
      }

      // 10. Đạn pháo & vệt đạn bộ binh bay 3D (pooled)
      for (let i = this.activeTracers.length - 1; i >= 0; i--) {
        const tr = this.activeTracers[i];
        tr.age += simDt;
        const t = Math.min(1, tr.age / tr.duration);
        if (tr.targetObj && tr.targetObj.hp > 0) {
          tr.endPos.set(tr.targetObj.x, (tr.targetObj.y || 0) + 1.8, tr.targetObj.z);
        }
        const prevX = tr.mesh.position.x, prevY = tr.mesh.position.y, prevZ = tr.mesh.position.z;
        tr.mesh.position.lerpVectors(tr.startPos, tr.endPos, t);
        if (tr.arc) tr.mesh.position.y += 4 * tr.arc * t * (1 - t);
        const dx = tr.mesh.position.x - prevX, dy = tr.mesh.position.y - prevY, dz = tr.mesh.position.z - prevZ;
        if (dx * dx + dy * dy + dz * dz > 0.0004) {
          tr.mesh.lookAt(tr.mesh.position.x + dx, tr.mesh.position.y + dy, tr.mesh.position.z + dz);
        }
        if (tr.ribbon) {
          this.updateRibbonHead(tr.ribbon, tr.mesh.position);
        }
        if (t >= 1) {
          const hitPos = tr.endPos.clone();
          const cb = tr.onImpact;
          if (tr.ribbon) { this.detachMissileRibbon(tr.ribbon); tr.ribbon = null; }
          tr.active = false;
          tr.mesh.visible = false;
          tr.onImpact = null;
          this.activeTracers.splice(i, 1);
          if (cb) cb(hitPos);
        }
      }

      // 11. Xác xe cháy: lửa cháy liên tục + cột khói 3D sáng-tối bốc cuộn đổ bóng xuống mặt đất
      const smokeInt = q === "low" ? 0.85 : (q === "medium" ? 0.56 : 0.42);
      const fireInt  = q === "low" ? 0.48 : (q === "medium" ? 0.32 : 0.22);

      for (let i = this.wrecks.length - 1; i >= 0; i--) {
        const w = this.wrecks[i];
        w.age += simDt;
        if (w.age >= w.maxAge) {
          scene.remove(w.mesh);
          this.wrecks.splice(i, 1);
          continue;
        }

        const lod = this.getCameraLOD(w.x, w.z);
        if (lod.dist > 540) continue;

        w.smokeTimer += simDt;
        w.fireTimer += simDt;
        w.flareTimer -= simDt;

        const smokeRatio = Math.max(0.22, 1 - (w.age / w.maxAge));
        const stillHot = w.age < w.fireDuration;
        const effSmokeInt = stillHot ? smokeInt : smokeInt * 1.9;

        if (w.smokeTimer >= effSmokeInt && w.age < w.maxAge - 3) {
          w.smokeTimer = 0;
          this.spawnVolumetricPuff({
            pos: new THREE.Vector3(w.x + (Math.random() - 0.5) * 1.8, w.y + 2.0, w.z + (Math.random() - 0.5) * 1.8),
            scaleMin: 0.65 * smokeRatio,
            scalePeak: (2.2 + Math.random() * 0.9) * smokeRatio,
            life: 3.6,
            vx: (Math.random() - 0.5) * 1.1,
            vy: 3.4 * smokeRatio + 1.1,
            vz: (Math.random() - 0.5) * 1.1,
            drag: 0.58,
            buoyancy: 1.25,
            capY: w.y + 24 * smokeRatio,
            spreadRate: 3.8,
            cStart: stillHot ? 0x26211d : 0x454340,
            cMid: 0x3b3835,
            cEnd: 0x6b6762
          });
        }

        if (stillHot && w.fireTimer >= fireInt) {
          w.fireTimer = 0;
          const burnFade = Math.max(0.28, 1 - (w.age / w.fireDuration) * 0.72);
          this.spawnDynamicPuff({
            pos: new THREE.Vector3(w.x + (Math.random() - 0.5) * 1.8, w.y + 1.7, w.z + (Math.random() - 0.5) * 1.8),
            kind: "fire",
            scaleStart: 2.0 * burnFade,
            scaleEnd: 3.6 * burnFade,
            life: 0.48,
            opacity: 0.88 * burnFade,
            vx: (Math.random() - 0.5) * 0.9,
            vy: 2.6 * burnFade,
            vz: (Math.random() - 0.5) * 0.9,
            drag: 1.8, buoyancy: 1.4,
            cStart: 0xffe49c, cMid: 0xf07218, cEnd: 0x6e1808,
            additive: true
          });
        }

        if (stillHot && w.flareTimer <= 0) {
          w.flareTimer = 3.4 + Math.random() * 4.5;
          const flarePos = new THREE.Vector3(w.x + (Math.random() - 0.5) * 1.5, w.y + 2.0, w.z + (Math.random() - 0.5) * 1.5);
          this.spawnFlash(flarePos, 3.8, 0.18, 1.8, 18);
          this.spawnSparksBurst(flarePos, new THREE.Vector3(0, 1, 0), 5, 7, 6, 0.32);
          this.spawnDynamicPuff({
            pos: flarePos, kind: "fire", scaleStart: 2.8, scaleEnd: 5.0, life: 0.65, opacity: 0.92,
            vy: 4.5, drag: 1.5, cStart: 0xfff0b8, cMid: 0xff7b1c, cEnd: 0x701a08, additive: true
          });
        }
      }

      // 12. Xác bộ binh ngã xuống
      for (let i = this.corpses.length - 1; i >= 0; i--) {
        const c = this.corpses[i];
        c.age += simDt;
        if (c.age <= c.fallDuration) {
          const t = Math.min(1, c.age / c.fallDuration);
          const ease = t * t;
          for (let s = 0; s < c.soldiers.length; s++) {
            const rig = c.soldiers[s];
            if (rig && rig.root) {
              rig.root.rotation.x = -Math.PI * 0.48 * ease;
              rig.root.position.y = 0.15 * ease;
            }
          }
        }
        if (c.age >= c.maxAge) {
          scene.remove(c.mesh);
          this.corpses.splice(i, 1);
        }
      }
    }
  };

  Game.EffectsManager = EffectsManager;
})(window);
