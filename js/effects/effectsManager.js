(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const EffectsManager = {
    projectiles: [],
    bombs: [],
    puffs: [],
    sparks: [],
    debris: [],
    shockwaves: [],
    flashes: [],
    wrecks: [],
    corpses: [],
    tracers: [],
    scars: [],

    blackSmokeTex: null,
    sandDustTex: null,
    graySmokeTex: null,
    gunSmokeTex: null,
    fireTex: null,
    ringTex: null,

    init: function () {
      this.projectiles = [];
      this.bombs = [];
      this.puffs = [];
      this.sparks = [];
      this.debris = [];
      this.shockwaves = [];
      this.flashes = [];
      this.wrecks = [];
      this.corpses = [];
      this.tracers = [];
      this.scars = [];

      // 5 loại kết cấu hạt khác nhau (không còn khói 1 màu trắng sữa)
      this.blackSmokeTex = this.makeSmokeTex("rgba(16, 17, 16, 0.88)", "rgba(38, 40, 38, 0.42)");
      this.sandDustTex   = this.makeSmokeTex("rgba(182, 148, 102, 0.78)", "rgba(148, 118, 78, 0.28)");
      this.graySmokeTex  = this.makeSmokeTex("rgba(105, 104, 100, 0.76)", "rgba(82, 82, 78, 0.28)");
      this.gunSmokeTex   = this.makeSmokeTex("rgba(195, 198, 192, 0.62)", "rgba(135, 138, 132, 0.22)");
      this.fireTex       = this.makeTex("rgba(255, 228, 145, 0.98)", "rgba(235, 88, 18, 0.48)");
      this.ringTex       = this.makeRingTex();
    },

    getLimits: function () {
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      if (q === "low") {
        return { puffs: 65, sparks: 22, debris: 12, shockwaves: 4, wrecks: 6, corpses: 8, scars: 16 };
      }
      if (q === "medium") {
        return { puffs: 115, sparks: 42, debris: 26, shockwaves: 8, wrecks: 10, corpses: 12, scars: 28 };
      }
      return { puffs: 185, sparks: 72, debris: 46, shockwaves: 12, wrecks: 14, corpses: 18, scars: 42 };
    },

    makeTex: function (c1, c2) {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, c1);
      g.addColorStop(0.45, c2);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    // Kết cấu khói đa cụm mềm có thể tích, không phẳng như 1 hình tròn đều
    makeSmokeTex: function (c1, c2) {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const ctx = c.getContext("2d");
      const blobs = [[32, 32, 24], [24, 28, 17], [40, 30, 16], [30, 40, 17], [38, 38, 15]];
      blobs.forEach(b => {
        const g = ctx.createRadialGradient(b[0], b[1], 1, b[0], b[1], b[2]);
        g.addColorStop(0, c1);
        g.addColorStop(0.55, c2);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      });
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    makeRingTex: function () {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(32, 32, 12, 32, 32, 31);
      g.addColorStop(0.0, "rgba(195, 168, 126, 0)");
      g.addColorStop(0.55, "rgba(195, 168, 126, 0.55)");
      g.addColorStop(0.82, "rgba(170, 145, 108, 0.28)");
      g.addColorStop(1.0, "rgba(170, 145, 108, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    spawnPuff: function (pos, kind, scale, life, vx, vy, vz) {
      const lim = this.getLimits();
      while (this.puffs.length >= lim.puffs) {
        const old = this.puffs.shift();
        Game.Engine.scene.remove(old.sprite);
        old.sprite.material.dispose();
      }

      let tex = this.blackSmokeTex;
      let baseOp = 0.58;
      if (kind === "fire") { tex = this.fireTex; baseOp = 0.94; }
      else if (kind === "dust") { tex = this.sandDustTex; baseOp = 0.62; }
      else if (kind === "gray") { tex = this.graySmokeTex; baseOp = 0.60; }
      else if (kind === "gun") { tex = this.gunSmokeTex; baseOp = 0.48; }
      else if (kind === "black" || kind === "smoke") { tex = this.blackSmokeTex; baseOp = 0.64; }

      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: baseOp,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.scale.set(scale, scale, 1);
      Game.Engine.scene.add(sp);

      this.puffs.push({
        sprite: sp,
        age: 0,
        life: life,
        baseScale: scale,
        baseOp: baseOp,
        vx: vx !== undefined ? vx : (Math.random() - 0.5) * 1.6,
        vy: vy !== undefined ? vy : 1.8,
        vz: vz !== undefined ? vz : (Math.random() - 0.5) * 1.6,
        kind: kind
      });
    },

    spawnShockwave: function (pos, maxRadius, life) {
      const lim = this.getLimits();
      if (this.shockwaves.length >= lim.shockwaves) return;
      const geo = new THREE.PlaneGeometry(2, 2);
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, pos.y + 0.35, pos.z);
      Game.Engine.scene.add(mesh);
      this.shockwaves.push({ mesh: mesh, age: 0, life: life || 0.65, maxRadius: maxRadius || 12 });
    },

    spawnDebrisBurst: function (pos, count, power, colorHex) {
      const lim = this.getLimits();
      const scene = Game.Engine.scene;
      const geo = new THREE.DodecahedronGeometry(0.45, 0);
      const mat = new THREE.MeshStandardMaterial({ color: colorHex || 0x45413b, roughness: 0.95, flatShading: true });
      for (let i = 0; i < count; i++) {
        if (this.debris.length >= lim.debris) break;
        const m = new THREE.Mesh(geo, mat);
        m.position.set(pos.x, pos.y + 1.0, pos.z);
        const sc = 0.5 + Math.random() * 1.1;
        m.scale.set(sc, sc * 0.65, sc);
        scene.add(m);
        const a = Math.random() * Math.PI * 2;
        const spd = power * (0.45 + Math.random() * 0.75);
        this.debris.push({
          mesh: m,
          vx: Math.cos(a) * spd,
          vy: power * (0.65 + Math.random() * 0.6),
          vz: Math.sin(a) * spd,
          rx: (Math.random() - 0.5) * 9,
          ry: (Math.random() - 0.5) * 9,
          age: 0,
          life: 1.4 + Math.random() * 0.9
        });
      }
    },

    // 1. HIỆU ỨNG BẮN ĐẦU NÒNG (chớp lửa + tia lửa + khói thuốc súng trắng xám)
    spawnMuzzleFlash: function (worldPos, forwardDir, heavy) {
      const scene = Game.Engine.scene;
      const dir = forwardDir.clone().normalize();
      const s = heavy ? 1.15 : 0.45;

      const flashMat = new THREE.SpriteMaterial({
        map: this.fireTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.position.copy(worldPos).addScaledVector(dir, 0.35 * s);
      flash.scale.set(2.8 * s, 2.8 * s, 1);
      scene.add(flash);

      const light = new THREE.PointLight(0xffaa44, heavy ? 2.6 : 1.0, heavy ? 22 : 10, 2);
      light.position.copy(worldPos);
      scene.add(light);
      this.flashes.push({ sprite: flash, light: light, age: 0, life: heavy ? 0.14 : 0.08 });

      const lim = this.getLimits();
      const sparkCount = heavy ? 8 : 3;
      const sparkGeo = new THREE.SphereGeometry(heavy ? 0.11 : 0.06, 5, 5);
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd266 });

      for (let i = 0; i < sparkCount; i++) {
        if (this.sparks.length >= lim.sparks) break;
        const sp = new THREE.Mesh(sparkGeo, sparkMat);
        sp.position.copy(worldPos);
        scene.add(sp);
        const spread = heavy ? 5.0 : 2.5;
        const speed = heavy ? (14 + Math.random() * 10) : (9 + Math.random() * 6);
        this.sparks.push({
          mesh: sp,
          vx: dir.x * speed + (Math.random() - 0.5) * spread,
          vy: dir.y * speed + Math.random() * 2.5,
          vz: dir.z * speed + (Math.random() - 0.5) * spread,
          age: 0,
          life: 0.16 + Math.random() * 0.12
        });
      }

      const smokeCount = heavy ? 4 : 2;
      for (let i = 0; i < smokeCount; i++) {
        const p = worldPos.clone().addScaledVector(dir, (0.4 + i * 0.45) * s);
        this.spawnPuff(
          p,
          "gun",
          (1.25 + i * 0.4) * s,
          heavy ? 1.15 : 0.55,
          dir.x * (2.6 * s) + (Math.random() - 0.5) * 0.9,
          0.9 + Math.random() * 0.7,
          dir.z * (2.6 * s) + (Math.random() - 0.5) * 0.9
        );
      }
    },

    // 1.5 ĐẠN SÚNG BỘ BINH (vệt đạn bay nhìn thấy + tia lửa/bụi nhỏ khi trúng mục tiêu)
    spawnBulletTracer: function (startPos, endPos, hitMetal) {
      const scene = Game.Engine.scene;
      const dir = endPos.clone().sub(startPos);
      const len = Math.max(0.5, Math.min(3.5, dir.length() * 0.25));
      const geo = new THREE.CylinderGeometry(0.05, 0.05, len, 5);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe488, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(startPos);
      mesh.lookAt(endPos);
      scene.add(mesh);

      const dist = startPos.distanceTo(endPos);
      const duration = Math.max(0.07, Math.min(0.22, dist / 260));
      this.tracers.push({
        mesh: mesh,
        startPos: startPos.clone(),
        endPos: endPos.clone(),
        arc: 0,
        age: 0,
        duration: duration,
        onImpact: () => {
          this.spawnPuff(endPos, hitMetal ? "fire" : "dust", hitMetal ? 0.9 : 1.1, 0.28, (Math.random() - 0.5) * 1.2, 1.0, (Math.random() - 0.5) * 1.2);
          if (hitMetal && Game.SoundManager && Game.SoundManager.playMetalImpact) Game.SoundManager.playMetalImpact();
        }
      });
    },

    // 1.6 ĐẠN PHÁO XE TĂNG 3D BAY CÓ VỆT KHÓI & GÂY SÁT THƯƠNG KHI VA CHẠM (G9)
    spawnCannonShell: function (startPos, targetObj, onImpact) {
      const scene = Game.Engine.scene;
      const geo = new THREE.CylinderGeometry(0.16, 0.20, 1.8, 6);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd058 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(startPos);
      const endPos = new THREE.Vector3(targetObj.x, (targetObj.y || 0) + 1.8, targetObj.z);
      mesh.lookAt(endPos);
      scene.add(mesh);

      const dist = startPos.distanceTo(endPos);
      const duration = Math.max(0.14, Math.min(0.52, dist / 165));
      this.tracers.push({
        mesh: mesh,
        startPos: startPos.clone(),
        endPos: endPos,
        targetObj: targetObj,
        arc: Math.min(4.5, dist * 0.045),
        hasSmoke: true,
        smokeTimer: 0,
        age: 0,
        duration: duration,
        onImpact: (hitPos) => {
          this.spawnLayeredExplosion(hitPos, "small", false);
          if (onImpact) onImpact(hitPos);
        }
      });
    },

    // 1.7 TÊN LỬA PHÁO PHẢN LỰC MLRS 3D BAY VÒNG CUNG ĐẾN MỤC TIÊU (G9)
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
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.30, 2.4, 6), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -1.2;
      group.add(cyl, nose, flame);
      group.position.copy(startPos);
      scene.add(group);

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
          this.spawnLayeredExplosion(hitPos, "medium", false);
          if (onImpact) onImpact(hitPos);
        }
      });
    },

    // 2. BOM RƠI 3D CỦA TIÊM KÍCH
    dropBomb: function (worldPos, forwardDir, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4238, roughness: 0.65, metalness: 0.35 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x282c2b, roughness: 0.55, metalness: 0.45 });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8), bodyMat);
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), bodyMat);
      nose.position.z = 1.1;
      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.5), finMat);
      fin1.position.z = -0.95;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.5), finMat);
      fin2.position.z = -0.95;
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

    // 2.5 TÊN LỬA ICBM 3D CỠ LỚN QUỸ ĐẠO BEZIER BẬC 3
    launchBallisticICBM: function (startPos, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d4ca, roughness: 0.42, metalness: 0.35 });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0x3a403a, roughness: 0.55, metalness: 0.45 });
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xc23b22, roughness: 0.45, metalness: 0.25 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x2c3030, roughness: 0.50, metalness: 0.55 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.94 });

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
      const flame = new THREE.Mesh(new THREE.ConeGeometry(1.45, 7.5, 10), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -3.8;
      group.add(cyl, band, nose, fin1, fin2, flame);

      group.position.copy(startPos);
      scene.add(group);

      for (let i = 0; i < 12; i++) {
        const p = startPos.clone();
        p.x += (Math.random() - 0.5) * 7.5;
        p.z += (Math.random() - 0.5) * 7.5;
        this.spawnPuff(p, i < 4 ? "fire" : "dust", 6.2, 2.4, (Math.random() - 0.5) * 4.0, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 4.0);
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
        onImpact: onImpact || null
      });
    },

    // 2.6 TÊN LỬA PHÒNG KHÔNG 3D DẪN ĐƯỜNG ĐÁNH CHẶN TRÊN KHÔNG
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
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 8), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -1.4;
      group.add(cyl, nose, fin1, fin2, flame);

      group.position.copy(startPos);
      scene.add(group);
      this.spawnPuff(startPos.clone(), "gun", 2.8, 1.1, 0, 1.2, 0);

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

    // 3. VỤ NỔ ĐA LỚP CHUẨN DEFILADE (Small / Medium / Large, phân biệt nổ trên không & mặt đất/sa mạc)
    spawnLayeredExplosion: function (pos, tier, isAir) {
      const scene = Game.Engine.scene;
      const isLarge = tier === "large";
      const isSmall = tier === "small";
      const scaleMult = isLarge ? 1.85 : (isSmall ? 0.62 : 1.12);

      // Lớp 1: Lõi lửa sáng + Ánh sáng cục bộ
      const flashMat = new THREE.SpriteMaterial({
        map: this.fireTex,
        transparent: true,
        opacity: 0.98,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.position.set(pos.x, pos.y + (isAir ? 0 : 1.6 * scaleMult), pos.z);
      flash.scale.set(7.2 * scaleMult, 7.2 * scaleMult, 1);
      scene.add(flash);

      const light = new THREE.PointLight(0xff9238, 3.4 * scaleMult, 34 * scaleMult, 2);
      light.position.set(pos.x, pos.y + (isAir ? 0 : 3.2), pos.z);
      scene.add(light);
      this.flashes.push({ sprite: flash, light: light, age: 0, life: isLarge ? 0.42 : 0.24 });

      // Lớp 2: Quầng lửa cam đỏ
      const fireCount = isLarge ? 6 : (isSmall ? 2 : 4);
      for (let i = 0; i < fireCount; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * 3.8 * scaleMult;
        p.y += (isAir ? (Math.random() - 0.5) * 2.5 : 1.0 + Math.random() * 2.2 * scaleMult);
        p.z += (Math.random() - 0.5) * 3.8 * scaleMult;
        this.spawnPuff(p, "fire", (2.8 + Math.random() * 1.6) * scaleMult, 0.55 + Math.random() * 0.35, (Math.random() - 0.5) * 3.5, isAir ? (Math.random() - 0.5) * 2 : 3.2 * scaleMult, (Math.random() - 0.5) * 3.5);
      }

      // Lớp 3: Sóng bụi lan rộng + Bụi cát/đất hất tung + Cột khói đen cuộn lên
      if (!isAir) {
        this.spawnShockwave(pos, 11 * scaleMult, isLarge ? 0.95 : 0.62);
        const dustCount = isLarge ? 8 : (isSmall ? 3 : 5);
        for (let i = 0; i < dustCount; i++) {
          const p = pos.clone();
          p.x += (Math.random() - 0.5) * 4.5 * scaleMult;
          p.y += 0.8 + Math.random() * 1.5;
          p.z += (Math.random() - 0.5) * 4.5 * scaleMult;
          this.spawnPuff(p, "dust", (3.2 + Math.random() * 1.8) * scaleMult, 1.8 + Math.random() * 0.9, (Math.random() - 0.5) * 5.2, 3.6 * scaleMult + Math.random() * 2.5, (Math.random() - 0.5) * 5.2);
        }
        // Lớp 4: Mảnh vỡ 3D văng ra theo trọng lực
        this.spawnDebrisBurst(pos, isLarge ? 10 : (isSmall ? 3 : 6), isLarge ? 18 : 11, 0x3b3630);
        // Lớp 5: Hố bom / vết cháy trên mặt đất (KHÔNG tạo khi nổ trên không!)
        this.spawnBattleScar(pos.x, pos.z, 3.8 * scaleMult, false, 0);
      }

      // Khói đen / xám bốc lên thành cột
      const smokeCount = isLarge ? 8 : (isSmall ? 2 : 5);
      for (let i = 0; i < smokeCount; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * 3.0 * scaleMult;
        p.y += (isAir ? (Math.random() - 0.5) * 2.5 : 1.8 * scaleMult);
        p.z += (Math.random() - 0.5) * 3.0 * scaleMult;
        this.spawnPuff(p, "black", (3.4 + Math.random() * 1.8) * scaleMult, 2.4 + Math.random() * 1.2, (Math.random() - 0.5) * 2.6, isAir ? (Math.random() - 0.5) * 2 : 4.2 * scaleMult, (Math.random() - 0.5) * 2.6);
      }

      Game.SoundManager.playExplosion(tier);
    },

    spawnAirExplosion: function (pos) {
      this.spawnLayeredExplosion(pos, "medium", true);
    },

    spawnGroundExplosion: function (pos) {
      this.spawnLayeredExplosion(pos, "medium", false);
    },

    // Giữ lại hàm cũ cho khả năng tương thích ngược
    launchMissile: function (startPos, isICBM, isInterceptor) {
      const targetPos = new THREE.Vector3(startPos.x + (Math.random() - 0.5) * 90, startPos.y, startPos.z + (Math.random() - 0.5) * 90);
      if (isICBM) {
        this.launchBallisticICBM(startPos, targetPos, null);
      } else {
        this.spawnTacticalRocket(startPos, targetPos, null);
      }
      void isInterceptor;
    },

    // 5. XÁC PHƯƠNG TIỆN CHÁY 3D TÁI SỬ DỤNG MÔ HÌNH GỐC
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
        fireDuration: 16.0,
        maxAge: 46.0,
        smokeTimer: 0,
        fireTimer: 0
      });
    },

    // 6. XÁC BỘ BINH NGÃ XUỐNG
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

    // 7. VẾT HỐ BOM / VẾT CHÁY / VỆT BÁNH XÍCH XOAY ĐÚNG HƯỚNG XE CHẠY (G9)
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

    // 8. BỤI CÁT / ĐẤT DƯỚI XÍCH XE KHI CHẠY
    spawnSandDustKick: function (x, y, z) {
      if (Game.SimState && Game.SimState.qualityLevel === "low") return;
      this.spawnPuff(
        new THREE.Vector3(x + (Math.random() - 0.5) * 2.5, y + 0.9, z + (Math.random() - 0.5) * 2.5),
        "dust",
        2.3 + Math.random() * 1.1,
        0.95,
        (Math.random() - 0.5) * 1.5,
        1.5,
        (Math.random() - 0.5) * 1.5
      );
    },

    // 8.4 VÒNG PHẢN HỒI CHẠM RA LỆNH 3D TRÊN MẶT ĐẤT (XANH = DI CHUYỂN, ĐỎ = TẤN CÔNG, VÀNG = KHAI THÁC/XÂY) (G9-CP3)
    spawnOrderPing: function (x, z, colorHex) {
      const gy = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 0.38;
      const geo = new THREE.RingGeometry(1.1, 2.0, 24);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex || 0x7be884,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, gy, z);
      Game.Engine.scene.add(mesh);
      this.shockwaves.push({ mesh: mesh, age: 0, life: 0.55, maxRadius: 3.4 });
    },

    // 8.5 HIỆU ỨNG CÔNG BINH LÀM VIỆC (TIA HÀN CÔNG TRƯỜNG / HƠI DẦU KHI KHAI THÁC) (G9-CP2)
    spawnWorkEffect: function (pos, isWelding) {
      if (Game.SoundManager) {
        if (isWelding && Game.SoundManager.playWeldingSpark) Game.SoundManager.playWeldingSpark();
        else if (!isWelding && Game.SoundManager.playOilPump) Game.SoundManager.playOilPump();
      }
      if (Game.SimState && Game.SimState.qualityLevel === "low") return;
      const scene = Game.Engine.scene;
      if (isWelding) {
        const lim = this.getLimits();
        const geo = new THREE.SphereGeometry(0.09, 5, 5);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffdd77 });
        for (let i = 0; i < 3; i++) {
          if (this.sparks.length >= lim.sparks) break;
          const sp = new THREE.Mesh(geo, mat);
          sp.position.set(pos.x, pos.y + 1.4, pos.z);
          scene.add(sp);
          this.sparks.push({
            mesh: sp,
            vx: (Math.random() - 0.5) * 6.5,
            vy: 3.5 + Math.random() * 4.0,
            vz: (Math.random() - 0.5) * 6.5,
            age: 0,
            life: 0.28 + Math.random() * 0.16
          });
        }
      } else {
        this.spawnPuff(
          new THREE.Vector3(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 1.6, pos.z + (Math.random() - 0.5) * 1.4),
          "dust",
          1.45,
          0.75,
          (Math.random() - 0.5) * 0.9,
          1.9,
          (Math.random() - 0.5) * 0.9
        );
      }
    },

    // 9. CÔNG TRÌNH SỤP ĐỔ VỚI BỤI GẠCH XÁM, MẢNH VỠ & ĐỐNG ĐỔ NÁT 3D
    spawnBuildingCollapse: function (building) {
      if (!building) return;
      const pos = new THREE.Vector3(building.x, building.y || 0, building.z);
      this.spawnLayeredExplosion(pos, "large", false);
      if (Game.SoundManager && Game.SoundManager.playBuildingCollapse) Game.SoundManager.playBuildingCollapse();
      this.spawnDebrisBurst(pos, 10, 14, 0x7a7060);

      for (let i = 0; i < 8; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * building.radius * 1.3;
        p.y += 1.5 + Math.random() * 3.2;
        p.z += (Math.random() - 0.5) * building.radius * 1.3;
        this.spawnPuff(p, i % 2 === 0 ? "gray" : "dust", 5.0 + Math.random() * 2.2, 3.2, (Math.random() - 0.5) * 3.2, 3.8, (Math.random() - 0.5) * 3.2);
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

    update: function (simDt) {
      const scene = Game.Engine.scene;

      // Chớp lửa & ánh sáng cục bộ
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const fl = this.flashes[i];
        fl.age += simDt;
        const t = fl.age / fl.life;
        if (t >= 1) {
          scene.remove(fl.sprite);
          fl.sprite.material.dispose();
          if (fl.light) scene.remove(fl.light);
          this.flashes.splice(i, 1);
          continue;
        }
        fl.sprite.material.opacity = 1 - t;
        if (fl.light) fl.light.intensity *= (1 - t);
      }

      // Tia lửa
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.age += simDt;
        if (sp.age >= sp.life) {
          scene.remove(sp.mesh);
          this.sparks.splice(i, 1);
          continue;
        }
        sp.vy -= 14 * simDt;
        sp.mesh.position.x += sp.vx * simDt;
        sp.mesh.position.y += sp.vy * simDt;
        sp.mesh.position.z += sp.vz * simDt;
      }

      // Mảnh vỡ 3D văng ra từ vụ nổ
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const db = this.debris[i];
        db.age += simDt;
        if (db.age >= db.life) {
          scene.remove(db.mesh);
          this.debris.splice(i, 1);
          continue;
        }
        db.vy -= 28 * simDt;
        db.mesh.position.x += db.vx * simDt;
        db.mesh.position.y += db.vy * simDt;
        db.mesh.position.z += db.vz * simDt;
        db.mesh.rotation.x += db.rx * simDt;
        db.mesh.rotation.y += db.ry * simDt;
        const gy = Math.max(Game.MapData.getTerrainHeight(db.mesh.position.x, db.mesh.position.z), Game.CONFIG.WATER_LEVEL);
        if (db.mesh.position.y < gy + 0.25) {
          db.mesh.position.y = gy + 0.25;
          db.vy = -db.vy * 0.35;
          db.vx *= 0.6;
          db.vz *= 0.6;
        }
      }

      // Sóng bụi lan rộng trên mặt đất
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += simDt;
        const t = sw.age / sw.life;
        if (t >= 1) {
          scene.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.mesh.material.dispose();
          this.shockwaves.splice(i, 1);
          continue;
        }
        const ease = 1 - (1 - t) * (1 - t);
        const s = 1 + ease * sw.maxRadius;
        sw.mesh.scale.set(s, s, 1);
        sw.mesh.material.opacity = (1 - t) * 0.72;
      }

      // Bom rơi từ tiêm kích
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
          this.spawnLayeredExplosion(hitPos, "medium", false);
          if (b.onImpact) b.onImpact(hitPos);
        }
      }

      // Tên lửa 3D (ICBM Bezier, MLRS Rocket Bezier, Phòng không Homing)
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
          if (pr.flame) pr.flame.scale.y = 0.85 + Math.random() * 0.45;

          pr.trailTimer += simDt;
          if (pr.trailTimer >= (pr.isICBM ? 0.04 : 0.035)) {
            pr.trailTimer = 0;
            if (pr.isICBM) {
              this.spawnPuff(pr.mesh.position.clone(), "fire", 4.6, 0.36, 0, 0, 0);
              this.spawnPuff(pr.mesh.position.clone(), "gray", 6.4, 2.3, 0, 1.4, 0);
            } else {
              this.spawnPuff(pr.mesh.position.clone(), "fire", 1.6, 0.22, 0, 0, 0);
              this.spawnPuff(pr.mesh.position.clone(), "gun", 2.4, 1.2, 0, 0.5, 0);
            }
          }

          if (t >= 1) {
            const hitPos = pr.p3.clone();
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            if (pr.isICBM) {
              this.spawnLayeredExplosion(hitPos, "large", false);
              this.spawnLayeredExplosion(hitPos.clone().add(new THREE.Vector3(7, 0, -5)), "medium", false);
            }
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

          if (pr.age > 0.25 && dist > 0.01) {
            const desiredVel = toTarget.normalize().multiplyScalar(pr.speed);
            pr.vel.lerp(desiredVel, Math.min(1, simDt * 7.5));
            pr.vel.normalize().multiplyScalar(pr.speed);
          }

          pr.mesh.position.addScaledVector(pr.vel, simDt);
          const dirAA = pr.vel.clone().normalize();
          pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirAA);
          if (pr.flame) pr.flame.scale.y = 0.8 + Math.random() * 0.45;

          pr.trailTimer += simDt;
          if (pr.trailTimer >= 0.035) {
            pr.trailTimer = 0;
            this.spawnPuff(pr.mesh.position.clone(), "fire", 1.8, 0.2, 0, 0, 0);
            this.spawnPuff(pr.mesh.position.clone(), "gun", 2.6, 1.3, 0, 0.4, 0);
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

      // Hạt khói / bụi / lửa
      for (let i = this.puffs.length - 1; i >= 0; i--) {
        const pf = this.puffs[i];
        pf.age += simDt;
        const t = pf.age / pf.life;
        if (t >= 1) {
          scene.remove(pf.sprite);
          pf.sprite.material.dispose();
          this.puffs.splice(i, 1);
          continue;
        }
        pf.sprite.position.x += pf.vx * simDt;
        pf.sprite.position.y += pf.vy * simDt;
        pf.sprite.position.z += pf.vz * simDt;
        const grow = pf.kind === "fire" ? 0.55 : (pf.kind === "gun" ? 1.4 : 2.1);
        const sc = pf.baseScale * (1 + t * grow);
        pf.sprite.scale.set(sc, sc, 1);
        pf.sprite.material.opacity = (1 - t) * pf.baseOp;
      }

      // Đạn pháo & vệt đạn bộ binh bay 3D
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const tr = this.tracers[i];
        tr.age += simDt;
        const t = Math.min(1, tr.age / tr.duration);
        if (tr.targetObj && tr.targetObj.hp > 0) {
          tr.endPos.set(tr.targetObj.x, (tr.targetObj.y || 0) + 1.8, tr.targetObj.z);
        }
        const prev = tr.mesh.position.clone();
        tr.mesh.position.lerpVectors(tr.startPos, tr.endPos, t);
        if (tr.arc) tr.mesh.position.y += 4 * tr.arc * t * (1 - t);
        if (tr.mesh.position.distanceToSquared(prev) > 0.001) {
          tr.mesh.lookAt(tr.mesh.position.clone().add(tr.mesh.position.clone().sub(prev)));
        }
        if (tr.hasSmoke) {
          tr.smokeTimer += simDt;
          if (tr.smokeTimer >= 0.04) {
            tr.smokeTimer = 0;
            this.spawnPuff(tr.mesh.position.clone(), "gun", 1.15, 0.45, 0, 0.4, 0);
          }
        }
        if (t >= 1) {
          const hitPos = tr.endPos.clone();
          scene.remove(tr.mesh);
          this.tracers.splice(i, 1);
          if (tr.onImpact) tr.onImpact(hitPos);
        }
      }

      // Xác xe cháy (lửa cam đỏ + tia lửa + khói đen đặc -> cháy âm ỉ)
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const smokeInt = q === "low" ? 0.72 : (q === "medium" ? 0.48 : 0.34);
      const fireInt  = q === "low" ? 0.52 : (q === "medium" ? 0.34 : 0.24);
      for (let i = this.wrecks.length - 1; i >= 0; i--) {
        const w = this.wrecks[i];
        w.age += simDt;
        if (w.age >= w.maxAge) {
          scene.remove(w.mesh);
          this.wrecks.splice(i, 1);
          continue;
        }
        w.smokeTimer += simDt;
        w.fireTimer += simDt;
        if (w.smokeTimer >= smokeInt && w.age < w.maxAge - 4) {
          w.smokeTimer = 0;
          const fade = Math.max(0.32, 1 - w.age / w.maxAge);
          this.spawnPuff(
            new THREE.Vector3(w.x + (Math.random() - 0.5) * 2.4, w.y + 2.5, w.z + (Math.random() - 0.5) * 2.4),
            "black",
            (3.0 + Math.random() * 1.5) * fade,
            2.6,
            (Math.random() - 0.5) * 1.2 + 0.9,
            3.4,
            (Math.random() - 0.5) * 1.2
          );
        }
        if (w.age < w.fireDuration && w.fireTimer >= fireInt) {
          w.fireTimer = 0;
          const fireScale = 2.8 - (w.age / w.fireDuration) * 1.6;
          this.spawnPuff(
            new THREE.Vector3(w.x + (Math.random() - 0.5) * 1.8, w.y + 1.9, w.z + (Math.random() - 0.5) * 1.8),
            "fire",
            Math.max(0.9, fireScale),
            0.44,
            (Math.random() - 0.5) * 0.8,
            2.3,
            (Math.random() - 0.5) * 0.8
          );
        }
      }

      // Xác bộ binh ngã xuống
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
