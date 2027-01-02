(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // CINEMATIC COMBAT EFFECTS & DYNAMIC BATTLEFIELD SMOKE ENGINE (G11)
  // - Particle Pooling toàn diện (Sprite khói/lửa/bụi, chớp sáng, PointLight, sóng bụi, mảnh vỡ 3D, tia lửa, đạn bay)
  // - 5 cấp độ vụ nổ riêng biệt theo loại vũ khí: Bộ binh, Pháo xe tăng, Tên lửa/PK, Bom máy bay, ICBM
  // - Chuỗi nổ 5 giai đoạn chân thực: Chớp lửa -> Sóng bụi & mảnh vỡ -> Cột khói đứng -> Lan tỏa cuộn đỉnh -> Tan dần
  // - LOD theo khoảng cách camera & giới hạn thông minh theo mức Đồ họa (Cao / Trung bình / Thấp)
  const EffectsManager = {
    projectiles: [],
    bombs: [],
    wrecks: [],
    corpses: [],
    scars: [],
    plumeEmitters: [],

    // Các bể tái sử dụng (Object Pools) — KHÔNG cấp phát / hủy material liên tục khi giao tranh lớn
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
      this.tmpColor = new THREE.Color();

      this.buildTextures();
      this.buildPools();
    },

    getLimits: function () {
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      if (q === "low") {
        return { puffs: 90, sparks: 28, debris: 20, rings: 6, lights: 2, wrecks: 6, corpses: 8, scars: 18, lodMult: 0.55 };
      }
      if (q === "medium") {
        return { puffs: 155, sparks: 52, debris: 38, rings: 10, lights: 4, wrecks: 10, corpses: 12, scars: 30, lodMult: 0.78 };
      }
      return { puffs: 220, sparks: 78, debris: 60, rings: 14, lights: 6, wrecks: 14, corpses: 18, scars: 44, lodMult: 1.0 };
    },

    // LOD theo khoảng cách từ Camera tới điểm phát hiệu ứng
    getCameraLOD: function (x, z) {
      if (!Game.CameraController || !Game.CameraController.target) return { dist: 100, detail: 1.0, allowLight: true, allowSparks: true };
      const ct = Game.CameraController.target;
      const dist = Math.hypot((x || 0) - ct.x, (z || 0) - ct.z);
      if (dist > 480) return { dist: dist, detail: 0.35, allowLight: false, allowSparks: false };
      if (dist > 300) return { dist: dist, detail: 0.62, allowLight: false, allowSparks: false };
      if (dist > 190) return { dist: dist, detail: 0.85, allowLight: true, allowSparks: true };
      return { dist: dist, detail: 1.0, allowLight: true, allowSparks: true };
    },

    // ==================== 1. TẠO TEXTURE THỦ TỤC ĐA DẠNG (KHÓI CÓ CHIỀU SÂU, KHÔNG TRÒN PHẲNG / TRẮNG SỮA) ====================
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
    },

    // Khói đa thùy bất đối xứng có sáng-tối tạo khối (top-lit, shadowed bottom) — dùng màu trắng-xám trung tính để nhân tint linh hoạt
    makeVolumetricSmokeTex: function (seed) {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");

      const rand = (n) => {
        const s = Math.sin((seed + n) * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      // Lớp bụng khói tối phía dưới tạo cảm giác thể tích dày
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

      // Lớp đỉnh khói sáng nhẹ tạo chiều sâu cuộn xoáy (tuyệt đối không trắng lóa)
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

    // Quả cầu lửa nhiều tầng tự nhiên: lõi vàng trắng nóng -> cam rực -> viền đỏ sẫm lởm chởm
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
          g.addColorStop(0.0, "rgba(255, 250, 215, 1.0)");
          g.addColorStop(0.24, "rgba(255, 206, 82, 0.96)");
          g.addColorStop(0.54, "rgba(238, 104, 24, 0.78)");
          g.addColorStop(0.82, "rgba(165, 36, 12, 0.34)");
          g.addColorStop(1.0, "rgba(70, 14, 8, 0)");
        } else {
          g.addColorStop(0.0, "rgba(255, 224, 125, 0.72)");
          g.addColorStop(0.45, "rgba(235, 96, 22, 0.50)");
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

    makeFlashCoreTex: function () {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
      g.addColorStop(0.0, "rgba(255, 252, 232, 1.0)");
      g.addColorStop(0.32, "rgba(255, 212, 118, 0.90)");
      g.addColorStop(0.68, "rgba(240, 118, 32, 0.38)");
      g.addColorStop(1.0, "rgba(200, 60, 10, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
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
      // Sóng bụi không đều tự nhiên quanh vòng tròn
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

    // ==================== 2. KHỞI TẠO CÁC BỂ PARTICLE POOLING ====================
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

      // 1. Puff Pool (220 sprites tái sử dụng cho khói, lửa, bụi, khói thuốc súng, khói đuôi tên lửa)
      this.puffPool = [];
      this.activePuffs = [];
      for (let i = 0; i < 220; i++) {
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

      // 2. Flash Pool (18 chớp nổ)
      this.flashPool = [];
      this.activeFlashes = [];
      for (let i = 0; i < 18; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.flashCoreTex,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        scene.add(sp);
        this.flashPool.push({ sprite: sp, active: false, age: 0, life: 0.12, baseScale: 2 });
      }

      // 3. Dynamic PointLight Pool (6 đèn nổ tái sử dụng, tránh WebGL compile shader lại!)
      this.lightPool = [];
      this.activeLights = [];
      for (let i = 0; i < 6; i++) {
        const l = new THREE.PointLight(0xff9238, 0, 30, 2);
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

      // 5. 3D Debris Pool (60 mảnh đất đá / mảnh vỡ kim loại / tàn lửa)
      this.debrisPool = [];
      this.activeDebris = [];
      for (let i = 0; i < 60; i++) {
        const m = new THREE.Mesh(this.sharedGeos.debris, this.sharedMats.debrisDirt);
        m.visible = false;
        scene.add(m);
        this.debrisPool.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, age: 0, life: 1.5, trailTimer: 0, isEmber: false });
      }

      // 6. Spark Pool (78 tia lửa nóng)
      this.sparkPool = [];
      this.activeSparks = [];
      for (let i = 0; i < 78; i++) {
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
          age: 0, duration: 0.15, onImpact: null
        });
      }
    },

    // Cấp phát 1 hạt khói/lửa/bụi từ bể (tự tái chế hạt cũ nhất khi đạt trần)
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

    // Hàm spawn hạt nâng cao có đầy đủ chuyển màu, cuộn xoay, lực nâng cột khói & lan tỏa đỉnh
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

    // Giữ tương thích ngược cho mọi hàm gọi spawnPuff(pos, kind, scale, life, vx, vy, vz)
    spawnPuff: function (pos, kind, scale, life, vx, vy, vz) {
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      if (kind === "fire") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "fire", scaleStart: scale * 0.75, scaleEnd: scale * 1.45,
          life: life || 0.5, opacity: 0.94, vx: vx, vy: vy, vz: vz, drag: 1.8, buoyancy: 1.5,
          cStart: 0xfff0c0, cMid: 0xff8a24, cEnd: 0x8a240e, additive: true
        });
      }
      if (kind === "dust") {
        return this.spawnDynamicPuff({
          pos: pos, kind: "dust", scaleStart: scale * 0.8, scaleEnd: scale * 2.5,
          life: life || 1.6, opacity: 0.58, vx: vx, vy: vy, vz: vz, drag: 1.6, buoyancy: 0.4,
          cStart: isDesert ? 0xc29e6d : 0x73634c, cMid: isDesert ? 0xa88a5f : 0x5c5244, cEnd: isDesert ? 0x8c7758 : 0x4c4842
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
          life: life || 2.4, opacity: 0.56, vx: vx, vy: vy, vz: vz, drag: 0.7, buoyancy: 1.2,
          cStart: 0x5c5a56, cMid: 0x6e6c68, cEnd: 0x7a7975
        });
      }
      // "black" / "smoke" mặc định: khói đen đặc chuyển xám tro tự nhiên
      return this.spawnDynamicPuff({
        pos: pos, kind: "smoke", scaleStart: scale * 0.8, scaleEnd: scale * 2.9,
        life: life || 2.6, opacity: 0.66, vx: vx, vy: vy, vz: vz, drag: 0.65, buoyancy: 1.6,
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
            lt.life = Math.max(0.12, (life || 0.18) * 1.45);
            lt.peakIntensity = lightIntensity;
            lt.light.position.set(pos.x, pos.y + 1.2, pos.z);
            lt.light.distance = lightRange || 26;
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

    // 3.1 Chớp lửa đầu nòng + khói thuốc súng tan nhanh (phân biệt rõ Bộ binh vs Pháo xe tăng có cửa thoát khí 2 bên)
    spawnMuzzleFlash: function (worldPos, forwardDir, heavy) {
      const dir = forwardDir.clone().normalize();
      const s = heavy ? 1.35 : 0.46;

      this.spawnFlash(
        worldPos.clone().addScaledVector(dir, 0.35 * s),
        heavy ? 3.8 : 1.15,
        heavy ? 0.13 : 0.065,
        heavy ? 3.2 : 0.95,
        heavy ? 26 : 9
      );

      this.spawnSparksBurst(worldPos, dir, heavy ? 8 : 3, heavy ? 16 : 9, heavy ? 6 : 2.5, heavy ? 0.22 : 0.12);

      if (heavy) {
        // Pháo xe tăng: khói thuốc súng phun thẳng + 2 luồng thoát khí phanh đầu nòng (muzzle brake) 2 bên
        const sideX = -dir.z;
        const sideZ = dir.x;
        for (let i = 0; i < 3; i++) {
          const p = worldPos.clone().addScaledVector(dir, 0.6 + i * 0.85);
          this.spawnDynamicPuff({
            pos: p, kind: "gun", scaleStart: 1.6 + i * 0.4, scaleEnd: 4.4 + i * 0.8,
            life: 0.85 + i * 0.15, opacity: 0.52,
            vx: dir.x * (5.2 - i) + (Math.random() - 0.5) * 1.2,
            vy: 1.1 + Math.random() * 0.6,
            vz: dir.z * (5.2 - i) + (Math.random() - 0.5) * 1.2,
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
        // Bộ binh: khói thuốc súng nhỏ, xuất hiện nhanh và tan gọn (~0.38s), không che nhân vật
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

    // 3.2 Đạn bộ binh: vệt sáng RẤT NGẮN (0.75-1.15m, không dài như laser!) + va chạm đất/giáp/công trình rõ ràng
    spawnBulletTracer: function (startPos, endPos, surfaceType) {
      // Tương thích ngược: surfaceType có thể là boolean (hitMetal) hoặc string ("ground"|"metal"|"building")
      const isMetal = surfaceType === true || surfaceType === "metal";
      const isBuilding = surfaceType === "building";
      const tr = this.allocTracer(false);
      if (!tr) return;

      const dist = startPos.distanceTo(endPos);
      const streakLen = Math.max(0.65, Math.min(1.25, dist * 0.04)); // Vệt sáng rất ngắn, chân thực!
      tr.mesh.scale.set(1, 1, streakLen);
      tr.startPos.copy(startPos);
      tr.endPos.copy(endPos);
      tr.targetObj = null;
      tr.arc = 0;
      tr.hasSmoke = false;
      tr.smokeTimer = 0;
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
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      if (surface === "metal") {
        // Đạn trúng xe tăng/giáp: tia lửa nhỏ + chớp nhẹ + tiếng va kim loại
        this.spawnFlash(hitPos, 0.9, 0.06, 0, 0);
        this.spawnSparksBurst(hitPos, new THREE.Vector3(0, 0.6, 0), 4, 8, 7, 0.16);
        this.spawnDynamicPuff({
          pos: hitPos, kind: "gun", scaleStart: 0.6, scaleEnd: 1.4, life: 0.35, opacity: 0.36,
          vy: 1.2, cStart: 0x99958d, cMid: 0x706e6a, cEnd: 0x555452
        });
        if (Game.SoundManager && Game.SoundManager.playBulletImpact) Game.SoundManager.playBulletImpact(hitPos, true);
      } else if (surface === "building") {
        // Đạn trúng công trình: bụi bê tông/gạch văng ra
        this.spawnSparksBurst(hitPos, new THREE.Vector3(0, 0.4, 0), 2, 6, 5, 0.14);
        this.spawnDynamicPuff({
          pos: hitPos, kind: "dust", scaleStart: 0.9, scaleEnd: 2.2, life: 0.55, opacity: 0.48,
          vx: (Math.random() - 0.5) * 1.6, vy: 1.8, vz: (Math.random() - 0.5) * 1.6,
          cStart: 0x9c9488, cMid: 0x78736b, cEnd: 0x5f5d58
        });
        if (Game.SoundManager && Game.SoundManager.playBulletImpact) Game.SoundManager.playBulletImpact(hitPos, false);
      } else {
        // Đạn trúng đất/cát: cột bụi nhỏ bật lên
        this.spawnDynamicPuff({
          pos: hitPos, kind: "dust", scaleStart: 0.85, scaleEnd: 2.0, life: 0.52, opacity: 0.52,
          vx: (Math.random() - 0.5) * 1.4, vy: 2.4, vz: (Math.random() - 0.5) * 1.4,
          cStart: isDesert ? 0xc29e6d : 0x6b5c47, cMid: isDesert ? 0xa3855d : 0x574c3e, cEnd: 0x635b50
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

    // 3.3 Đạn pháo xe tăng 120mm: bay theo quỹ đạo đạn đạo rõ ràng + vệt khói mỏng + nổ cấp Pháo tăng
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
      tr.hasSmoke = true;
      tr.smokeTimer = 0;
      tr.age = 0;
      tr.duration = Math.max(0.16, Math.min(0.55, dist / 160));
      tr.mesh.position.copy(startPos);
      tr.mesh.lookAt(endPos);
      tr.mesh.visible = true;

      tr.onImpact = (hitPos) => {
        this.spawnWeaponExplosion(hitPos, "tank", false);
        if (onImpact) onImpact(hitPos);
      };
    },

    // 3.4 Pháo phản lực MLRS / Tên lửa chiến thuật: phóng rõ khỏi bệ, luồng lửa + vệt khói đuôi tan tự nhiên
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

      // Chớp lửa & khói phụt ngược khi tên lửa rời bệ phóng
      this.spawnFlash(startPos, 3.6, 0.16, 2.4, 22);
      for (let i = 0; i < 4; i++) {
        this.spawnDynamicPuff({
          pos: startPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.4, (Math.random() - 0.5) * 2.2)),
          kind: "smoke", scaleStart: 1.8, scaleEnd: 5.0, life: 1.4, opacity: 0.56,
          vx: (Math.random() - 0.5) * 3.5, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 3.5,
          drag: 1.8, buoyancy: 1.0, cStart: 0x9c968b, cMid: 0x76746e, cEnd: 0x5c5b58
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

      this.projectiles.push({
        mesh: group,
        flame: flame,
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

    // 3.5 Bom rơi từ máy bay chiến đấu -> kích hoạt vụ nổ 5 giai đoạn đặc trưng của Bom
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

    // 3.6 ICBM chiến lược 3D: khói bệ phóng cực lớn + vệt khói dày + vụ nổ chiến lược khổng lồ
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

      // Vòng khói & lửa phóng ICBM cuộn rộng quanh bệ xe
      this.spawnFlash(startPos, 11.0, 0.35, 5.0, 48);
      this.spawnShockwave(new THREE.Vector3(startPos.x, Math.max(0, startPos.y - 4), startPos.z), 18, 1.0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const p = startPos.clone().add(new THREE.Vector3(Math.cos(a) * 3.5, -1.5, Math.sin(a) * 3.5));
        this.spawnDynamicPuff({
          pos: p, kind: i % 3 === 0 ? "fire" : "smoke",
          scaleStart: 4.5, scaleEnd: 13.5, life: i % 3 === 0 ? 0.75 : 3.2,
          opacity: i % 3 === 0 ? 0.92 : 0.68,
          vx: Math.cos(a) * 8.5, vy: 2.2 + Math.random() * 2.5, vz: Math.sin(a) * 8.5,
          drag: 1.5, buoyancy: 1.4,
          cStart: i % 3 === 0 ? 0xffd278 : 0x8e867a,
          cMid: i % 3 === 0 ? 0xeb6418 : 0x6b6862,
          cEnd: 0x52504c,
          additive: i % 3 === 0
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

      this.projectiles.push({
        mesh: group,
        flame: flame,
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

    // 3.7 Tên lửa phòng không dẫn đường đánh chặn trên không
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

      this.spawnFlash(startPos, 2.8, 0.12, 1.6, 18);
      this.spawnDynamicPuff({
        pos: startPos.clone(), kind: "smoke", scaleStart: 1.6, scaleEnd: 4.5, life: 1.2, opacity: 0.5,
        vy: 1.4, drag: 1.8, cStart: 0xb2b0a8, cMid: 0x807f7a, cEnd: 0x62625e
      });

      this.projectiles.push({
        mesh: group,
        flame: flame,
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

    // ==================== 4. HỆ THỐNG VỤ NỔ ĐA LỚP 5 GIAI ĐOẠN THEO LOẠI VŨ KHÍ ====================
    // weaponKind: "tank" | "missile" | "bomb" | "icbm" | "vehicle"
    spawnWeaponExplosion: function (pos, weaponKind, isAir) {
      const kind = weaponKind || "missile";
      const lim = this.getLimits();
      const lod = this.getCameraLOD(pos.x, pos.z);
      const density = lim.lodMult * lod.detail;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";

      // Bảng cấu hình riêng cho từng loại vũ khí (KHÔNG dùng chung 1 hiệu ứng!)
      const profiles = {
        tank:    { s: 0.85, flash: 6.5,  light: 3.4, lRange: 28, ring: 9.5,  fireN: 4,  dustN: 5,  debrisN: 5,  sparksN: 10, colDur: 0.35, colHeight: 16, colLife: 2.8, capSpread: 5.0, scar: 3.0, audio: "tank" },
        vehicle: { s: 1.05, flash: 8.0,  light: 4.0, lRange: 34, ring: 12.0, fireN: 5,  dustN: 6,  debrisN: 8,  sparksN: 14, colDur: 0.50, colHeight: 22, colLife: 3.6, capSpread: 6.5, scar: 3.8, audio: "medium" },
        missile: { s: 1.18, flash: 9.2,  light: 4.4, lRange: 38, ring: 13.5, fireN: 6,  dustN: 7,  debrisN: 8,  sparksN: 14, colDur: 0.55, colHeight: 24, colLife: 3.8, capSpread: 7.2, scar: 4.2, audio: "medium" },
        bomb:    { s: 1.48, flash: 12.5, light: 5.6, lRange: 48, ring: 18.5, fireN: 8,  dustN: 10, debrisN: 12, sparksN: 18, colDur: 0.85, colHeight: 34, colLife: 5.2, capSpread: 10.5, scar: 5.4, audio: "bomb" },
        icbm:    { s: 2.35, flash: 22.0, light: 8.5, lRange: 85, ring: 36.0, fireN: 12, dustN: 14, debrisN: 18, sparksN: 26, colDur: 1.55, colHeight: 58, colLife: 7.8, capSpread: 20.0, scar: 9.5, audio: "icbm" }
      };
      const cfg = profiles[kind] || profiles.missile;
      const sc = cfg.s;

      // GIAI ĐOẠN 1: Khoảnh khắc va chạm — chớp sáng mạnh + ánh sáng môi trường tức thời + quả cầu lửa nhiều tầng
      this.spawnFlash(
        new THREE.Vector3(pos.x, pos.y + (isAir ? 0 : 1.8 * sc), pos.z),
        cfg.flash,
        kind === "icbm" ? 0.55 : (kind === "bomb" ? 0.34 : 0.22),
        cfg.light,
        cfg.lRange
      );

      const fireCount = Math.max(2, Math.round(cfg.fireN * density));
      for (let i = 0; i < fireCount; i++) {
        const a = (i / fireCount) * Math.PI * 2 + Math.random() * 0.5;
        const r = Math.random() * 2.6 * sc;
        const p = new THREE.Vector3(
          pos.x + Math.cos(a) * r,
          pos.y + (isAir ? (Math.random() - 0.5) * 2.5 : 0.9 + Math.random() * 2.6 * sc),
          pos.z + Math.sin(a) * r
        );
        this.spawnDynamicPuff({
          pos: p, kind: "fire",
          scaleStart: (2.2 + Math.random() * 1.4) * sc,
          scaleEnd: (4.4 + Math.random() * 2.2) * sc,
          life: (kind === "icbm" ? 1.25 : 0.58) + Math.random() * 0.35,
          opacity: 0.95,
          vx: Math.cos(a) * (3.5 * sc),
          vy: isAir ? (Math.random() - 0.5) * 3.0 : (4.2 + Math.random() * 3.6) * sc,
          vz: Math.sin(a) * (3.5 * sc),
          drag: 1.9, buoyancy: isAir ? 0.4 : 2.2,
          cStart: 0xfff2c2, cMid: 0xff821c, cEnd: 0x7a1c0a,
          additive: true
        });
      }

      // Tia lửa nóng văng ra từ tâm nổ
      this.spawnSparksBurst(
        new THREE.Vector3(pos.x, pos.y + (isAir ? 0 : 1.2), pos.z),
        null, cfg.sparksN, 14 * sc, 16 * sc, 0.35 + 0.15 * sc
      );

      // GIAI ĐOẠN 2: Sóng bụi, đất cát & mảnh vỡ 3D bắn ra xung quanh (chỉ khi nổ mặt đất; nổ trên không tạo mảnh cháy rơi)
      if (!isAir) {
        this.spawnShockwave(pos, cfg.ring, kind === "icbm" ? 1.35 : (kind === "bomb" ? 0.95 : 0.65));
        if (kind === "icbm" || kind === "bomb") {
          this.spawnShockwave(new THREE.Vector3(pos.x, pos.y + 0.5, pos.z), cfg.ring * 0.68, kind === "icbm" ? 0.85 : 0.55, 0xffe2b5);
        }

        const dustCount = Math.max(2, Math.round(cfg.dustN * density));
        for (let i = 0; i < dustCount; i++) {
          const a = (i / dustCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const speedOut = (6.5 + Math.random() * 5.0) * sc;
          const p = new THREE.Vector3(pos.x + Math.cos(a) * 1.5 * sc, pos.y + 0.7, pos.z + Math.sin(a) * 1.5 * sc);
          this.spawnDynamicPuff({
            pos: p, kind: "dust",
            scaleStart: (2.6 + Math.random() * 1.2) * sc,
            scaleEnd: (6.8 + Math.random() * 2.5) * sc,
            life: (1.8 + Math.random() * 0.9) * Math.min(1.5, sc),
            opacity: 0.62,
            vx: Math.cos(a) * speedOut,
            vy: (2.2 + Math.random() * 2.6) * sc,
            vz: Math.sin(a) * speedOut,
            drag: 2.1, buoyancy: 0.55,
            cStart: isDesert ? 0xc29c68 : 0x6b5a44,
            cMid: isDesert ? 0x9c805a : 0x574c3e,
            cEnd: isDesert ? 0x7d6c56 : 0x4b4640
          });
        }

        this.spawnDebrisBurst(pos, cfg.debrisN, 11.5 * Math.min(1.8, sc), kind === "tank" ? "dirt" : "mixed");
        this.spawnBattleScar(pos.x, pos.z, cfg.scar, false, 0);
      } else {
        // Nổ trên không (Phòng không đánh chặn máy bay): khói đen đạn phòng không nở cuộn + mảnh vỡ cháy rơi
        const airSmokeN = Math.max(3, Math.round(6 * density));
        for (let i = 0; i < airSmokeN; i++) {
          const a = (i / airSmokeN) * Math.PI * 2;
          this.spawnDynamicPuff({
            pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 3)),
            kind: "smoke", scaleStart: 2.8 * sc, scaleEnd: 7.5 * sc, life: 2.8 + Math.random() * 1.0, opacity: 0.68,
            vx: Math.cos(a) * 3.8 + 1.2, vy: (Math.random() - 0.3) * 2.2, vz: Math.sin(a) * 3.8,
            drag: 1.4, buoyancy: 0.4,
            cStart: 0x1b1a19, cMid: 0x3b3a38, cEnd: 0x5c5b58
          });
        }
        this.spawnDebrisBurst(pos, 6, 10, "ember");
      }

      // GIAI ĐOẠN 3, 4 & 5: Cột khói đen/xám/nâu bốc lên theo phương thẳng đứng -> mở rộng cuộn ở đỉnh -> tan dần
      // Dùng Plume Emitter nối tiếp theo thời gian để cột khói thực sự CUỘN LÊN SỒNG ĐỘNG chứ không sinh 1 cục tĩnh!
      if (!isAir) {
        this.plumeEmitters.push({
          x: pos.x, y: pos.y, z: pos.z,
          kind: kind,
          scale: sc,
          age: 0,
          duration: cfg.colDur,
          emitTimer: 0,
          emitInterval: kind === "icbm" ? 0.11 : (kind === "bomb" ? 0.10 : 0.09),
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

    // Giữ tương thích ngược cho mọi nơi gọi hàm nổ cũ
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

    // ==================== 5. XÁC PHƯƠNG TIỆN CHÁY, BỘ BINH, VẾT ĐẠN & SẬP CÔNG TRÌNH ====================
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
      const scene = Game.Engine.scene;
      const lim = this.getLimits();
      while (this.scars.length >= lim.scars) {
        const old = this.scars.shift();
        scene.remove(old);
      }
      const gy = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 0.16;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";

      if (isTrack) {
        const grp = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({
          color: isDesert ? 0x6e563a : 0x302b22,
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        });
        const geo = new THREE.PlaneGeometry(0.95, radius * 1.45);
        [-radius * 0.65, radius * 0.65].forEach(ox => {
          const strip = new THREE.Mesh(geo, mat);
          strip.rotation.x = -Math.PI / 2;
          strip.position.x = ox;
          grp.add(strip);
        });
        grp.position.set(x, gy, z);
        grp.rotation.y = rotY || 0;
        scene.add(grp);
        this.scars.push(grp);
      } else {
        const grp = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.CircleGeometry(radius * 0.72, 12),
          new THREE.MeshBasicMaterial({ color: 0x161412, transparent: true, opacity: 0.76, depthWrite: false })
        );
        core.rotation.x = -Math.PI / 2;
        const rim = new THREE.Mesh(
          new THREE.RingGeometry(radius * 0.70, radius * 1.08, 12),
          new THREE.MeshBasicMaterial({ color: isDesert ? 0x735b3d : 0x3d382f, transparent: true, opacity: 0.56, depthWrite: false })
        );
        rim.rotation.x = -Math.PI / 2;
        grp.add(core, rim);
        grp.position.set(x, gy, z);
        scene.add(grp);
        this.scars.push(grp);
      }
    },

    spawnSandDustKick: function (x, y, z) {
      if (Game.SimState && Game.SimState.qualityLevel === "low") return;
      const lod = this.getCameraLOD(x, z);
      if (lod.dist > 320) return;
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

    spawnBuildingCollapse: function (building) {
      if (!building) return;
      const pos = new THREE.Vector3(building.x, building.y || 0, building.z);
      this.spawnWeaponExplosion(pos, "bomb", false);
      if (Game.SoundManager && Game.SoundManager.playBuildingCollapse) Game.SoundManager.playBuildingCollapse(pos);
      this.spawnDebrisBurst(pos, 12, 13, "dirt");

      for (let i = 0; i < 7; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * building.radius * 1.3;
        p.y += 1.4 + Math.random() * 2.8;
        p.z += (Math.random() - 0.5) * building.radius * 1.3;
        this.spawnPuff(p, i % 2 === 0 ? "gray" : "dust", 4.6 + Math.random() * 2.0, 3.4, (Math.random() - 0.5) * 3.0, 3.5, (Math.random() - 0.5) * 3.0);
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

    // ==================== 6. VÒNG LẶP CẬP NHẬT CHÍNH (VẬT LÝ KHÓI, LỬA, ĐẠN, XÁC CHÁY) ====================
    update: function (simDt) {
      const scene = Game.Engine.scene;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      const windX = isDesert ? 2.1 : 1.1;
      const windZ = isDesert ? 0.6 : 0.35;

      // 1. Bộ phát cột khói nhiều giai đoạn sau vụ nổ (cột bốc lên -> mở rộng cuộn đỉnh -> tan dần)
      for (let i = this.plumeEmitters.length - 1; i >= 0; i--) {
        const em = this.plumeEmitters[i];
        em.age += simDt;
        em.emitTimer -= simDt;
        if (em.emitTimer <= 0) {
          em.emitTimer = em.emitInterval;
          const progress = Math.min(1, em.age / em.duration);
          const sc = em.scale;
          const puffsPerTick = (em.kind === "icbm" ? 2 : 1);

          for (let k = 0; k < puffsPerTick; k++) {
            const jit = (1.2 + progress * 2.2) * sc;
            const p = new THREE.Vector3(
              em.x + (Math.random() - 0.5) * jit,
              em.y + 1.2 + progress * 2.8 * sc,
              em.z + (Math.random() - 0.5) * jit
            );
            // Khói mới sinh ở đầu vụ nổ có ánh lửa hắt lên từ dưới (nâu đen -> đen đặc -> xám khói khi loãng)
            const warmTint = progress < 0.35 ? 0x3b261b : 0x1c1b1a;
            const midTint  = progress < 0.45 ? 0x302e2c : 0x454340;
            const endTint  = isDesert ? 0x7a7062 : 0x62615e;
            const riseSpd  = (5.5 + (1 - progress) * 5.2) * Math.min(1.8, sc);

            this.spawnDynamicPuff({
              pos: p,
              kind: "smoke",
              scaleStart: (2.6 + (1 - progress) * 1.4) * sc,
              scaleEnd: (7.5 + progress * 4.5) * sc,
              life: em.colLife * (0.85 + Math.random() * 0.35),
              opacity: 0.72 * (1 - progress * 0.25),
              vx: (Math.random() - 0.5) * 2.4 * sc,
              vy: riseSpd,
              vz: (Math.random() - 0.5) * 2.4 * sc,
              drag: 0.85,
              buoyancy: 1.9 * Math.min(1.6, sc),
              capY: em.capY + (Math.random() - 0.5) * 5.0,
              spreadRate: em.capSpread,
              spin: 1.25,
              cStart: warmTint,
              cMid: midTint,
              cEnd: endTint
            });
          }

          // Đầu vụ nổ ICBM / Bom còn bùng thêm lõi lửa thứ cấp ở chân cột khói
          if (progress < 0.45 && (em.kind === "icbm" || em.kind === "bomb") && em.density > 0.4) {
            this.spawnDynamicPuff({
              pos: new THREE.Vector3(em.x + (Math.random() - 0.5) * 2.5 * sc, em.y + 2.2 * sc, em.z + (Math.random() - 0.5) * 2.5 * sc),
              kind: "fire",
              scaleStart: 2.6 * sc, scaleEnd: 5.5 * sc, life: 0.65, opacity: 0.85,
              vx: (Math.random() - 0.5) * 2.0, vy: 5.8 * sc, vz: (Math.random() - 0.5) * 2.0,
              drag: 1.6, buoyancy: 1.8,
              cStart: 0xffd678, cMid: 0xe66a18, cEnd: 0x5c1808, additive: true
            });
          }
        }
        if (em.age >= em.duration) {
          this.plumeEmitters.splice(i, 1);
        }
      }

      // 2. Chớp nổ (pooled)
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
        const s = fl.baseScale * (1 + t * 0.55);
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

        // Tàn lửa cháy rơi tạo vệt khói mảnh ngắn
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

      // 8. Tên lửa 3D (ICBM, MLRS Rocket, Phòng không Homing) — vệt khói đuôi liên tục nhưng khuếch tán & tan dần tự nhiên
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

          pr.trailTimer += simDt;
          const interval = pr.isICBM ? 0.048 : 0.042;
          if (pr.trailTimer >= interval) {
            pr.trailTimer = 0;
            const tailPos = pr.mesh.position.clone().addScaledVector(moveDir, pr.isICBM ? -5.0 : -1.5);
            if (pr.isICBM) {
              this.spawnDynamicPuff({
                pos: tailPos, kind: "fire", scaleStart: 3.4, scaleEnd: 5.2, life: 0.32, opacity: 0.90,
                drag: 2.0, cStart: 0xffe498, cMid: 0xff8224, cEnd: 0x992c0a, additive: true
              });
              this.spawnDynamicPuff({
                pos: tailPos, kind: "smoke", scaleStart: 4.0, scaleEnd: 11.5, life: 2.6, opacity: 0.56,
                vx: (Math.random() - 0.5) * 1.8, vy: 1.2, vz: (Math.random() - 0.5) * 1.8,
                drag: 0.9, buoyancy: 0.5, cStart: 0x9e9a92, cMid: 0x73716c, cEnd: 0x5c5b58
              });
            } else {
              this.spawnDynamicPuff({
                pos: tailPos, kind: "fire", scaleStart: 1.2, scaleEnd: 2.0, life: 0.18, opacity: 0.86,
                drag: 2.4, cStart: 0xffe088, cMid: 0xf07822, cEnd: 0x8a240a, additive: true
              });
              this.spawnDynamicPuff({
                pos: tailPos, kind: "smoke", scaleStart: 1.5, scaleEnd: 4.6, life: 1.45, opacity: 0.46,
                vx: (Math.random() - 0.5) * 1.2, vy: 0.45, vz: (Math.random() - 0.5) * 1.2,
                drag: 1.1, buoyancy: 0.35, cStart: 0xa6a39c, cMid: 0x7d7b76, cEnd: 0x62615e
              });
            }
          }

          if (t >= 1) {
            const hitPos = pr.p3.clone();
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

          pr.trailTimer += simDt;
          if (pr.trailTimer >= 0.042) {
            pr.trailTimer = 0;
            const tailAA = pr.mesh.position.clone().addScaledVector(dirAA, -1.6);
            this.spawnDynamicPuff({
              pos: tailAA, kind: "fire", scaleStart: 1.3, scaleEnd: 2.1, life: 0.16, opacity: 0.86,
              cStart: 0xffe49a, cMid: 0xf27d24, cEnd: 0x80240a, additive: true
            });
            this.spawnDynamicPuff({
              pos: tailAA, kind: "smoke", scaleStart: 1.6, scaleEnd: 4.8, life: 1.4, opacity: 0.45,
              vx: (Math.random() - 0.5) * 1.1, vy: 0.3, vz: (Math.random() - 0.5) * 1.1,
              drag: 1.1, buoyancy: 0.25, cStart: 0xb0aea8, cMid: 0x84827d, cEnd: 0x646360
            });
          }

          if (dist <= 6.2 || pr.age >= pr.maxAge) {
            const hitAirPos = pr.lastTargetPos.clone();
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            this.spawnAirExplosion(hitAirPos);
            if (dist <= 9.0 && pr.onImpact) pr.onImpact(tUnit);
          }
          continue;
        }
      }

      // 9. Cập nhật toàn bộ hạt khói/lửa/bụi động (chuyển màu, cuộn xoay, bốc cột -> lan đỉnh -> tan dần)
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

        // Lực cản không khí + lực nâng nhiệt + gió chiến trường
        const damp = Math.max(0, 1 - pf.drag * simDt);
        pf.vx = pf.vx * damp + (pf.isFire ? 0 : windX * simDt * 0.45);
        pf.vz = pf.vz * damp + (pf.isFire ? 0 : windZ * simDt * 0.45);

        const spPos = pf.sprite.position;
        if (pf.buoyancy > 0 && spPos.y < pf.capY) {
          pf.vy = pf.vy * (1 - pf.drag * 0.35 * simDt) + pf.buoyancy * simDt;
        } else if (spPos.y >= pf.capY && pf.spreadRate > 0) {
          // Chạm đỉnh cột khói -> giảm tốc độ bốc thẳng, lan rộng ngang thành tán mây khói cuộn!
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

        // Xoay nhẹ từng lớp khói tạo cảm giác cuộn xoáy tự nhiên
        pf.rot += pf.rotSpd * simDt;
        pf.sprite.material.rotation = pf.rot;

        // Nở rộng tự nhiên (nhanh ở đầu, chậm dần khi lan tỏa)
        const growEase = 1 - Math.pow(1 - t, 1.6);
        const sc = pf.scaleStart + (pf.scaleEnd - pf.scaleStart) * growEase;
        pf.sprite.scale.set(sc, sc, 1);

        // Chuyển màu 3 chặng theo thời gian sống (cStart -> cMid -> cEnd)
        if (t < 0.42) {
          this.tmpColor.copy(pf.cStart).lerp(pf.cMid, t / 0.42);
        } else {
          this.tmpColor.copy(pf.cMid).lerp(pf.cEnd, (t - 0.42) / 0.58);
        }
        pf.sprite.material.color.copy(this.tmpColor);

        // Đường cong trong suốt mượt: xuất hiện nhanh (8% đầu), giữ khối dày, rồi loãng & tan từ từ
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
        if (tr.hasSmoke) {
          tr.smokeTimer += simDt;
          if (tr.smokeTimer >= 0.045) {
            tr.smokeTimer = 0;
            this.spawnDynamicPuff({
              pos: tr.mesh.position.clone(), kind: "gun",
              scaleStart: 0.9, scaleEnd: 2.2, life: 0.52, opacity: 0.36,
              vy: 0.4, drag: 1.8, cStart: 0xb0aca4, cMid: 0x85827c, cEnd: 0x6a6864
            });
          }
        }
        if (t >= 1) {
          const hitPos = tr.endPos.clone();
          const cb = tr.onImpact;
          tr.active = false;
          tr.mesh.visible = false;
          tr.onImpact = null;
          this.activeTracers.splice(i, 1);
          if (cb) cb(hitPos);
        }
      }

      // 11. Xác xe cháy: lửa cháy liên tục + bùng lên từng đợt nhỏ + cột khói đen/xám cuộn lên giảm dần theo thời gian
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const smokeInt = q === "low" ? 0.68 : (q === "medium" ? 0.44 : 0.30);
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
        if (lod.dist > 520) continue;

        w.smokeTimer += simDt;
        w.fireTimer += simDt;
        w.flareTimer -= simDt;

        // Cột khói đen/xám giảm dần khi lửa tắt
        const smokeRatio = Math.max(0.18, 1 - (w.age / w.maxAge));
        const stillHot = w.age < w.fireDuration;
        const effSmokeInt = stillHot ? smokeInt : smokeInt * 1.9;

        if (w.smokeTimer >= effSmokeInt && w.age < w.maxAge - 3) {
          w.smokeTimer = 0;
          this.spawnDynamicPuff({
            pos: new THREE.Vector3(w.x + (Math.random() - 0.5) * 2.2, w.y + 2.1, w.z + (Math.random() - 0.5) * 2.2),
            kind: "smoke",
            scaleStart: (2.4 + Math.random() * 1.1) * smokeRatio,
            scaleEnd: (6.8 + Math.random() * 2.4) * smokeRatio,
            life: 3.1,
            opacity: 0.68 * smokeRatio,
            vx: (Math.random() - 0.5) * 1.2,
            vy: 3.4 * smokeRatio + 1.1,
            vz: (Math.random() - 0.5) * 1.2,
            drag: 0.55,
            buoyancy: 1.2,
            capY: w.y + 24 * smokeRatio,
            spreadRate: 3.8,
            cStart: stillHot ? 0x1a1715 : 0x3b3a38,
            cMid: 0x363533,
            cEnd: 0x5c5b58
          });
        }

        // Lửa cháy đều tại xác xe + bùng lên từng đợt nhỏ (flare-up) kèm tia lửa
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
          this.spawnFlash(flarePos, 3.6, 0.18, 1.8, 18);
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
