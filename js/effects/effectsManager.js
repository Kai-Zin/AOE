(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const EffectsManager = {
    projectiles: [],
    bombs: [],
    puffs: [],
    sparks: [],
    flashes: [],
    wrecks: [],
    corpses: [],
    tracers: [],
    MAX_WRECKS: 14,
    MAX_CORPSES: 18,
    smokeTex: null,
    fireTex: null,
    dustTex: null,

    init: function () {
      this.projectiles = [];
      this.bombs = [];
      this.puffs = [];
      this.sparks = [];
      this.flashes = [];
      this.wrecks = [];
      this.corpses = [];
      this.tracers = [];

      // Texture tròn mềm có viền mờ dần -> không bao giờ bị ô vuông ở mọi mức zoom
      this.smokeTex = this.makeTex("rgba(42, 44, 42, 0.72)", "rgba(85, 88, 84, 0.26)");
      this.fireTex  = this.makeTex("rgba(255, 205, 110, 0.96)", "rgba(225, 85, 22, 0.42)");
      this.dustTex  = this.makeTex("rgba(115, 106, 88, 0.72)", "rgba(92, 85, 70, 0.24)");
    },

    makeTex: function (c1, c2) {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, c1);
      g.addColorStop(0.48, c2);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    spawnPuff: function (pos, kind, scale, life, vx, vy, vz) {
      const tex = kind === "fire" ? this.fireTex : (kind === "dust" ? this.dustTex : this.smokeTex);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: kind === "fire" ? 0.9 : 0.52,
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
        vx: vx !== undefined ? vx : (Math.random() - 0.5) * 1.6,
        vy: vy !== undefined ? vy : 1.8,
        vz: vz !== undefined ? vz : (Math.random() - 0.5) * 1.6,
        kind: kind
      });
    },

    // 1. HIỆU ỨNG BẮN ĐÚNG TẠI ĐẦU NÒNG (chớp lửa ngắn + tia lửa + khói tan dần)
    spawnMuzzleFlash: function (worldPos, forwardDir, heavy) {
      const scene = Game.Engine.scene;
      const dir = forwardDir.clone().normalize();
      const s = heavy ? 1.0 : 0.42;

      // Chớp lửa ngắn tại đúng đầu nòng
      const flashMat = new THREE.SpriteMaterial({
        map: this.fireTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.position.copy(worldPos).addScaledVector(dir, 0.25 * s);
      flash.scale.set(2.4 * s, 2.4 * s, 1);
      scene.add(flash);

      // Ánh sáng chớp ngắn
      const light = new THREE.PointLight(0xffaa44, heavy ? 2.4 : 1.1, heavy ? 18 : 9, 2);
      light.position.copy(worldPos);
      scene.add(light);

      this.flashes.push({ sprite: flash, light: light, age: 0, life: heavy ? 0.14 : 0.09 });

      // Các tia lửa bắn văng ra phía trước đầu nòng
      const sparkCount = heavy ? 8 : 4;
      const sparkGeo = new THREE.SphereGeometry(heavy ? 0.09 : 0.05, 5, 5);
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffcc66 });

      for (let i = 0; i < sparkCount; i++) {
        const sp = new THREE.Mesh(sparkGeo, sparkMat);
        sp.position.copy(worldPos);
        scene.add(sp);

        const spread = heavy ? 4.5 : 2.5;
        const speed = heavy ? (12 + Math.random() * 10) : (8 + Math.random() * 6);
        this.sparks.push({
          mesh: sp,
          vx: dir.x * speed + (Math.random() - 0.5) * spread,
          vy: dir.y * speed + Math.random() * 2.5,
          vz: dir.z * speed + (Math.random() - 0.5) * spread,
          age: 0,
          life: 0.16 + Math.random() * 0.12
        });
      }

      // Khói đầu nòng tan dần tự nhiên (không che khuất đơn vị)
      const smokeCount = heavy ? 4 : 2;
      for (let i = 0; i < smokeCount; i++) {
        const p = worldPos.clone().addScaledVector(dir, (0.3 + i * 0.35) * s);
        this.spawnPuff(
          p,
          "smoke",
          (1.1 + i * 0.35) * s,
          heavy ? 1.35 : 0.75,
          dir.x * (2.2 * s) + (Math.random() - 0.5) * 0.8,
          0.9 + Math.random() * 0.7,
          dir.z * (2.2 * s) + (Math.random() - 0.5) * 0.8
        );
      }
    },

    // 2. HOẠT ẢNH THẢ BOM 3D CỦA TIÊM KÍCH (đồng bộ tọa độ mục tiêu & chỉ gây sát thương khi va chạm)
    dropBomb: function (worldPos, forwardDir, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const g = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4238, roughness: 0.65, metalness: 0.35 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x282c2b, roughness: 0.55, metalness: 0.45 });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8), bodyMat);
      body.rotation.x = Math.PI / 2;
      g.add(body);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), bodyMat);
      nose.position.z = 1.1;
      g.add(nose);

      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.5), finMat);
      fin1.position.z = -0.95;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.5), finMat);
      fin2.position.z = -0.95;
      g.add(fin1, fin2);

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
        vx = dir.x * 16;
        vy = -2.0;
        vz = dir.z * 16;
      }

      this.bombs.push({
        mesh: g,
        vx: vx,
        vy: vy,
        vz: vz,
        gravity: gravity,
        onImpact: onImpact || null
      });
    },

    // 2.5 TÊN LỬA ICBM 3D CỠ LỚN — BAY QUỸ ĐẠO BEZIER 3D RÕ NÉT TỪ BỆ PHÓNG ĐẾN MỤC TIÊU (G6.9)
    launchBallisticICBM: function (startPos, targetPos, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      // Mô hình tên lửa ICBM cỡ lớn, tỷ lệ tương xứng bệ phóng, dễ nhìn từ góc nhìn chiến trường
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d4ca, roughness: 0.42, metalness: 0.35 });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0x3a403a, roughness: 0.55, metalness: 0.45 });
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xc23b22, roughness: 0.45, metalness: 0.25 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x2c3030, roughness: 0.50, metalness: 0.55 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.92 });

      // Thân chính (chiều dài 21m, bán kính ~1.75m)
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.80, 21.0, 14), bodyMat);
      cyl.position.y = 10.5;
      cyl.castShadow = true;
      group.add(cyl);

      // Vòng sọc nhận diện thân tên lửa
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.74, 2.6, 14), bandMat);
      band.position.y = 14.5;
      group.add(band);

      // Đầu đạn màu đỏ nổi bật
      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.65, 5.4, 14), coneMat);
      nose.position.y = 23.7;
      nose.castShadow = true;
      group.add(nose);

      // 4 cánh đuôi ổn định
      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 0.38), finMat);
      fin1.position.y = 2.0;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.8, 6.8), finMat);
      fin2.position.y = 2.0;
      group.add(fin1, fin2);

      // Ngọn lửa phụt 3D ở đuôi tên lửa
      const flame = new THREE.Mesh(new THREE.ConeGeometry(1.45, 7.5, 10), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -3.8;
      group.add(flame);

      group.position.copy(startPos);
      scene.add(group);

      // Khói lửa xung kích tại bệ phóng
      for (let i = 0; i < 12; i++) {
        const p = startPos.clone();
        p.x += (Math.random() - 0.5) * 7.5;
        p.z += (Math.random() - 0.5) * 7.5;
        this.spawnPuff(p, i < 4 ? "fire" : "smoke", 6.0, 2.4, (Math.random() - 0.5) * 4.0, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 4.0);
      }

      const endY = Math.max(Game.MapData.getTerrainHeight(targetPos.x, targetPos.z), Game.CONFIG.WATER_LEVEL);
      const p0 = startPos.clone();
      const p3 = new THREE.Vector3(targetPos.x, endY, targetPos.z);
      const dist = Math.hypot(p3.x - p0.x, p3.z - p0.z);

      // Quỹ đạo Bezier bậc 3: bay lên cao -> lượn hướng mục tiêu -> lao xuống mặt đất (đủ chậm để quan sát rõ)
      const peakHeight = Math.max(68, Math.min(115, dist * 0.36 + 32));
      const p1 = new THREE.Vector3(
        p0.x + (p3.x - p0.x) * 0.14,
        Math.max(p0.y, endY) + peakHeight,
        p0.z + (p3.z - p0.z) * 0.14
      );
      const p2 = new THREE.Vector3(
        p0.x + (p3.x - p0.x) * 0.78,
        Math.max(p0.y, endY) + peakHeight * 0.92,
        p0.z + (p3.z - p0.z) * 0.78
      );
      const duration = Math.max(3.6, Math.min(7.5, dist / 46));

      this.projectiles.push({
        mesh: group,
        flame: flame,
        ballistic: true,
        p0: p0,
        p1: p1,
        p2: p2,
        p3: p3,
        age: 0,
        duration: duration,
        isICBM: true,
        trailTimer: 0,
        onImpact: onImpact || null
      });
    },

    // 2.6 TÊN LỬA PHÒNG KHÔNG 3D DẪN ĐƯỜNG ĐÁNH CHẶN MỤC TIÊU TRÊN KHÔNG (G6.9)
    launchHomingAAMissile: function (startPos, targetUnit, onImpact) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6eae2, roughness: 0.38, metalness: 0.35 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xd94832, roughness: 0.45, metalness: 0.25 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x343a3a, roughness: 0.55, metalness: 0.50 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffbb44, transparent: true, opacity: 0.95 });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.2, 10), bodyMat);
      cyl.position.y = 3.1;
      group.add(cyl);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 10), noseMat);
      nose.position.y = 7.1;
      group.add(nose);

      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 0.14), finMat);
      fin1.position.y = 0.8;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 2.1), finMat);
      fin2.position.y = 0.8;
      group.add(fin1, fin2);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 8), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -1.4;
      group.add(flame);

      group.position.copy(startPos);
      scene.add(group);

      // Khói phóng ban đầu tại bệ phóng
      this.spawnPuff(startPos.clone(), "smoke", 2.6, 1.1, 0, 1.2, 0);

      this.projectiles.push({
        mesh: group,
        flame: flame,
        homingAA: true,
        targetUnit: targetUnit,
        lastTargetPos: new THREE.Vector3(targetUnit.x, targetUnit.y, targetUnit.z),
        vel: new THREE.Vector3(0, 34, 0), // Bay lên trước rồi chuyển hướng bám mục tiêu trên không
        speed: 62,
        age: 0,
        maxAge: 6.5,
        trailTimer: 0,
        onImpact: onImpact || null
      });
    },

    // Hiệu ứng nổ trên không khi tên lửa phòng không đánh chặn máy bay (không nổ dưới mặt đất)
    spawnAirExplosion: function (pos) {
      const scene = Game.Engine.scene;

      const flashMat = new THREE.SpriteMaterial({
        map: this.fireTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.position.copy(pos);
      flash.scale.set(6.0, 6.0, 1);
      scene.add(flash);

      const light = new THREE.PointLight(0xff9944, 2.8, 26, 2);
      light.position.copy(pos);
      scene.add(light);
      this.flashes.push({ sprite: flash, light: light, age: 0, life: 0.22 });

      for (let i = 0; i < 6; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * 3.5;
        p.y += (Math.random() - 0.5) * 3.5;
        p.z += (Math.random() - 0.5) * 3.5;
        this.spawnPuff(
          p,
          i < 3 ? "fire" : "smoke",
          2.8 + Math.random() * 1.4,
          1.2 + Math.random() * 0.5,
          (Math.random() - 0.5) * 4.0,
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 4.0
        );
      }

      Game.SoundManager.playExplosion();
    },

    // Hiệu ứng nổ chạm đất (chớp lửa, bụi, khói & âm thanh giả lập)
    spawnGroundExplosion: function (pos) {
      const scene = Game.Engine.scene;

      // Chớp lửa ngắn
      const flashMat = new THREE.SpriteMaterial({
        map: this.fireTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.position.set(pos.x, pos.y + 1.4, pos.z);
      flash.scale.set(6.5, 6.5, 1);
      scene.add(flash);

      const light = new THREE.PointLight(0xff8833, 3.2, 28, 2);
      light.position.set(pos.x, pos.y + 2.5, pos.z);
      scene.add(light);
      this.flashes.push({ sprite: flash, light: light, age: 0, life: 0.25 });

      // Cụm lửa + bụi đất + khói bốc lên
      for (let i = 0; i < 6; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * 3.0;
        p.y += 0.6 + Math.random() * 1.2;
        p.z += (Math.random() - 0.5) * 3.0;
        this.spawnPuff(p, i < 2 ? "fire" : "dust", 2.6 + Math.random() * 1.5, 1.4 + Math.random() * 0.6, (Math.random() - 0.5) * 3.5, 2.5 + Math.random() * 2.0, (Math.random() - 0.5) * 3.5);
      }
      for (let i = 0; i < 5; i++) {
        const p = pos.clone();
        p.x += (Math.random() - 0.5) * 2.2;
        p.y += 1.2;
        p.z += (Math.random() - 0.5) * 2.2;
        this.spawnPuff(p, "smoke", 3.2 + Math.random() * 1.2, 2.4 + Math.random() * 0.8, (Math.random() - 0.5) * 2.0, 3.4 + Math.random() * 1.5, (Math.random() - 0.5) * 2.0);
      }

      Game.SoundManager.playExplosion();
    },

    // 3. PHÓNG TÊN LỬA / ICBM / ĐÁNH CHẶN 3D
    launchMissile: function (startPos, isICBM, isInterceptor) {
      const scene = Game.Engine.scene;
      const group = new THREE.Group();

      const bodyLen = isICBM ? 9.5 : (isInterceptor ? 3.2 : 4.2);
      const bodyRad = isICBM ? 0.68 : (isInterceptor ? 0.18 : 0.24);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: isICBM ? 0x6b7060 : 0x565c58,
        roughness: 0.58,
        metalness: 0.36
      });
      const coneMat = new THREE.MeshStandardMaterial({
        color: isICBM ? 0x873f2c : 0x8f402e,
        roughness: 0.54,
        metalness: 0.30
      });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(bodyRad, bodyRad, bodyLen, 12), bodyMat);
      cyl.position.y = bodyLen / 2;
      group.add(cyl);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(bodyRad, bodyLen * 0.24, 12), coneMat);
      nose.position.y = bodyLen + bodyLen * 0.12;
      group.add(nose);

      group.position.copy(startPos);
      scene.add(group);

      // Đám khói lửa xung kích tại bệ phóng
      const burstCount = isICBM ? 12 : 6;
      for (let i = 0; i < burstCount; i++) {
        const p = startPos.clone();
        p.x += (Math.random() - 0.5) * (isICBM ? 4.5 : 2.2);
        p.z += (Math.random() - 0.5) * (isICBM ? 4.5 : 2.2);
        this.spawnPuff(p, i < 3 ? "fire" : "smoke", isICBM ? 4.4 : 2.4, isICBM ? 2.2 : 1.4, (Math.random() - 0.5) * 3, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 3);
      }

      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = isICBM ? 10 : (isInterceptor ? 36 : 26);
      const vertSpeed = isICBM ? 24 : (isInterceptor ? 54 : 38);

      this.projectiles.push({
        mesh: group,
        age: 0,
        maxAge: isICBM ? 5.5 : 3.2,
        vx: Math.cos(angle) * horizSpeed,
        vy: vertSpeed,
        vz: Math.sin(angle) * horizSpeed,
        accelY: isICBM ? 16 : 12,
        isICBM: isICBM,
        trailTimer: 0
      });
    },

    // 4. ĐẠN PHÁO BAY NHANH 3D (G7)
    spawnShellTracer: function (startPos, targetPos) {
      const scene = Game.Engine.scene;
      const geo = new THREE.SphereGeometry(0.42, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd266 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(startPos);
      scene.add(mesh);

      const dist = startPos.distanceTo(targetPos);
      const duration = Math.max(0.12, Math.min(0.45, dist / 190));
      this.tracers.push({
        mesh: mesh,
        startPos: startPos.clone(),
        endPos: targetPos.clone(),
        age: 0,
        duration: duration
      });
    },

    // 5. XÁC PHƯƠNG TIỆN CHÁY 3D TÁI SỬ DỤNG MÔ HÌNH GỐC (G7)
    spawnVehicleWreck: function (unit) {
      if (!unit || !unit.mesh) return;
      const scene = Game.Engine.scene;
      const charredMat = Game.ModelFactory && Game.ModelFactory.mats ? Game.ModelFactory.mats.wreckCharred : null;

      // Chuyển vật liệu sang trạng thái cháy xém, giữ nguyên hình dáng gốc của từng loại xe
      if (charredMat) {
        unit.mesh.traverse(child => {
          if (child.isMesh) {
            child.material = charredMat;
          }
        });
      }

      // Nghiêng nhẹ thân xe và làm lệch tháp pháo / nòng pháo như bị hư hỏng thật
      unit.mesh.rotation.z += (Math.random() - 0.5) * 0.24;
      unit.mesh.rotation.x += (Math.random() - 0.5) * 0.16;
      const anim = unit.mesh.userData.anim || {};
      if (anim.turrets) {
        anim.turrets.forEach(t => {
          t.rotation.y += (Math.random() - 0.5) * 1.1;
          t.rotation.z += (Math.random() - 0.5) * 0.28;
        });
      }

      // Giới hạn số lượng xác xe trên bản đồ để tối ưu hiệu năng điện thoại
      const maxW = (Game.SimState && !Game.SimState.highQuality) ? 8 : this.MAX_WRECKS;
      while (this.wrecks.length >= maxW) {
        const oldest = this.wrecks.shift();
        scene.remove(oldest.mesh);
      }

      this.wrecks.push({
        mesh: unit.mesh,
        x: unit.x,
        y: unit.y,
        z: unit.z,
        age: 0,
        fireDuration: 14.0,
        maxAge: 42.0,
        smokeTimer: 0,
        fireTimer: 0
      });
    },

    // 6. HOẠT ẢNH QUÂN NHÂN BỘ BINH NGÃ XUỐNG & NẰM LẠI MỘT KHOẢNG THỜI GIAN (G7)
    spawnInfantryCorpse: function (unit) {
      if (!unit || !unit.mesh) return;
      const scene = Game.Engine.scene;

      const maxC = (Game.SimState && !Game.SimState.highQuality) ? 10 : this.MAX_CORPSES;
      while (this.corpses.length >= maxC) {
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

    update: function (simDt) {
      const scene = Game.Engine.scene;

      // Cập nhật chớp lửa ngắn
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

      // Cập nhật tia lửa bắn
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

      // Cập nhật bom rơi từ tiêm kích
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const b = this.bombs[i];
        b.vy -= b.gravity * simDt;
        b.mesh.position.x += b.vx * simDt;
        b.mesh.position.y += b.vy * simDt;
        b.mesh.position.z += b.vz * simDt;

        // Xoay mũi bom chúc dần xuống theo vector vận tốc rơi
        const dir = new THREE.Vector3(b.vx, b.vy, b.vz).normalize();
        b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);

        const groundY = Math.max(
          Game.MapData.getTerrainHeight(b.mesh.position.x, b.mesh.position.z),
          Game.CONFIG.WATER_LEVEL
        );
        if (b.mesh.position.y <= groundY + 0.3) {
          const hitPos = new THREE.Vector3(b.mesh.position.x, groundY, b.mesh.position.z);
          scene.remove(b.mesh);
          this.bombs.splice(i, 1);
          this.spawnGroundExplosion(hitPos);
          if (b.onImpact) b.onImpact(hitPos);
        }
      }

      // Cập nhật tên lửa đang bay (hỗ trợ cả quỹ đạo ICBM 3D va chạm mục tiêu)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.age += simDt;

        if (pr.ballistic) {
          const t = Math.min(1, pr.age / pr.duration);
          const u = 1 - t;
          const prevPos = pr.mesh.position.clone();

          // Công thức đường cong Bezier bậc 3: B(t) = u^3*p0 + 3*u^2*t*p1 + 3*u*t^2*p2 + t^3*p3
          const b0 = u * u * u;
          const b1 = 3 * u * u * t;
          const b2 = 3 * u * t * t;
          const b3 = t * t * t;

          const x = b0 * pr.p0.x + b1 * pr.p1.x + b2 * pr.p2.x + b3 * pr.p3.x;
          const y = b0 * pr.p0.y + b1 * pr.p1.y + b2 * pr.p2.y + b3 * pr.p3.y;
          const z = b0 * pr.p0.z + b1 * pr.p1.z + b2 * pr.p2.z + b3 * pr.p3.z;
          pr.mesh.position.set(x, y, z);

          const moveDir = pr.mesh.position.clone().sub(prevPos);
          if (moveDir.lengthSq() > 0.0001) {
            moveDir.normalize();
            pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), moveDir);
          }
          if (pr.flame) {
            pr.flame.scale.y = 0.85 + Math.random() * 0.45;
          }

          pr.trailTimer += simDt;
          if (pr.trailTimer >= 0.04) {
            pr.trailTimer = 0;
            this.spawnPuff(pr.mesh.position.clone(), "fire", 4.6, 0.36, 0, 0, 0);
            this.spawnPuff(pr.mesh.position.clone(), "smoke", 6.4, 2.3, 0, 1.4, 0);
          }

          if (t >= 1) {
            const hitPos = pr.p3.clone();
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            // Vụ nổ lớn khi ICBM va chạm mặt đất
            this.spawnGroundExplosion(hitPos);
            this.spawnGroundExplosion(hitPos.clone().add(new THREE.Vector3(6, 0, -5)));
            this.spawnGroundExplosion(hitPos.clone().add(new THREE.Vector3(-6, 0, 5)));
            if (pr.onImpact) pr.onImpact(hitPos);
          }
          continue;
        }

        if (pr.homingAA) {
          const tUnit = pr.targetUnit;
          const targetAlive = tUnit && tUnit.hp > 0 && Game.UnitManager && Game.UnitManager.units.indexOf(tUnit) !== -1;

          if (!targetAlive) {
            // Mục tiêu đã bị tiêu diệt trước khi tên lửa tới -> tự hủy trên không, không gây sát thương sai
            const airPos = pr.mesh.position.clone();
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            this.spawnAirExplosion(airPos);
            continue;
          }

          pr.lastTargetPos.set(tUnit.x, tUnit.y, tUnit.z);
          const toTarget = pr.lastTargetPos.clone().sub(pr.mesh.position);
          const dist = toTarget.length();

          // Sau 0.25s bay lên khỏi bệ phóng, chuyển hướng bám mục tiêu trên không
          if (pr.age > 0.25 && dist > 0.01) {
            const desiredVel = toTarget.normalize().multiplyScalar(pr.speed);
            pr.vel.lerp(desiredVel, Math.min(1, simDt * 7.5));
            pr.vel.normalize().multiplyScalar(pr.speed);
          }

          pr.mesh.position.addScaledVector(pr.vel, simDt);
          const dirAA = pr.vel.clone().normalize();
          pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirAA);
          if (pr.flame) {
            pr.flame.scale.y = 0.8 + Math.random() * 0.45;
          }

          pr.trailTimer += simDt;
          if (pr.trailTimer >= 0.035) {
            pr.trailTimer = 0;
            this.spawnPuff(pr.mesh.position.clone(), "fire", 1.8, 0.2, 0, 0, 0);
            this.spawnPuff(pr.mesh.position.clone(), "smoke", 2.6, 1.3, 0, 0.4, 0);
          }

          // Đánh chặn trên không khi tiếp cận mục tiêu
          if (dist <= 6.0 || pr.age >= pr.maxAge) {
            const hitAirPos = pr.lastTargetPos.clone();
            scene.remove(pr.mesh);
            this.projectiles.splice(i, 1);
            this.spawnAirExplosion(hitAirPos);
            if (dist <= 8.5 && pr.onImpact) {
              pr.onImpact(tUnit);
            }
          }
          continue;
        }

        pr.vy += pr.accelY * simDt;

        pr.mesh.position.x += pr.vx * simDt;
        pr.mesh.position.y += pr.vy * simDt;
        pr.mesh.position.z += pr.vz * simDt;

        const dir = new THREE.Vector3(pr.vx, pr.vy, pr.vz).normalize();
        pr.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

        pr.trailTimer += simDt;
        if (pr.trailTimer >= 0.05) {
          pr.trailTimer = 0;
          this.spawnPuff(pr.mesh.position.clone(), "fire", pr.isICBM ? 2.8 : 1.4, 0.28, 0, 0, 0);
          this.spawnPuff(pr.mesh.position.clone(), "smoke", pr.isICBM ? 3.8 : 2.0, 1.7, 0, 1.0, 0);
        }

        if (pr.age >= pr.maxAge) {
          scene.remove(pr.mesh);
          this.projectiles.splice(i, 1);
        }
      }

      // Cập nhật hạt khói/bụi/lửa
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
        const sc = pf.baseScale * (1 + t * (pf.kind === "fire" ? 0.45 : 1.9));
        pf.sprite.scale.set(sc, sc, 1);
        pf.sprite.material.opacity = (1 - t) * (pf.kind === "fire" ? 0.85 : 0.48);
      }

      // Cập nhật đạn pháo bay 3D (G7)
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const tr = this.tracers[i];
        tr.age += simDt;
        const t = Math.min(1, tr.age / tr.duration);
        tr.mesh.position.lerpVectors(tr.startPos, tr.endPos, t);
        tr.mesh.position.y += 4 * 2.2 * t * (1 - t);
        if (t >= 1) {
          scene.remove(tr.mesh);
          this.tracers.splice(i, 1);
        }
      }

      // Cập nhật xác xe cháy: lửa giảm dần -> cháy âm ỉ -> khói đen -> dọn sau 42s (G7)
      const isHighQ = !Game.SimState || Game.SimState.highQuality;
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
        const smokeInterval = isHighQ ? 0.36 : 0.65;
        if (w.smokeTimer >= smokeInterval && w.age < w.maxAge - 4) {
          w.smokeTimer = 0;
          const fade = Math.max(0.35, 1 - w.age / w.maxAge);
          this.spawnPuff(
            new THREE.Vector3(w.x + (Math.random() - 0.5) * 2.2, w.y + 2.4, w.z + (Math.random() - 0.5) * 2.2),
            "smoke",
            (2.8 + Math.random() * 1.4) * fade,
            2.4,
            (Math.random() - 0.5) * 1.2 + 0.8,
            3.2,
            (Math.random() - 0.5) * 1.2
          );
        }
        if (w.age < w.fireDuration && w.fireTimer >= (isHighQ ? 0.24 : 0.45)) {
          w.fireTimer = 0;
          const fireScale = (2.6 - (w.age / w.fireDuration) * 1.4);
          this.spawnPuff(
            new THREE.Vector3(w.x + (Math.random() - 0.5) * 1.8, w.y + 1.8, w.z + (Math.random() - 0.5) * 1.8),
            "fire",
            Math.max(0.9, fireScale),
            0.42,
            (Math.random() - 0.5) * 0.8,
            2.2,
            (Math.random() - 0.5) * 0.8
          );
        }
      }

      // Cập nhật xác bộ binh ngã xuống & nằm trên mặt đất (G7)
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
