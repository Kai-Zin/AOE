(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const EffectsManager = {
    projectiles: [],
    bombs: [],
    puffs: [],
    sparks: [],
    flashes: [],
    smokeTex: null,
    fireTex: null,
    dustTex: null,

    init: function () {
      this.projectiles = [];
      this.bombs = [];
      this.puffs = [];
      this.sparks = [];
      this.flashes = [];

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

    // 2. HOẠT ẢNH THẢ BOM 3D CỦA TIÊM KÍCH
    dropBomb: function (worldPos, forwardDir) {
      const scene = Game.Engine.scene;
      const g = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4238, roughness: 0.65, metalness: 0.35 });
      const finMat  = new THREE.MeshStandardMaterial({ color: 0x282c2b, roughness: 0.55, metalness: 0.45 });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.35, 8), bodyMat);
      body.rotation.x = Math.PI / 2;
      g.add(body);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), bodyMat);
      nose.position.z = 0.68;
      g.add(nose);

      const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.32), finMat);
      fin1.position.z = -0.58;
      const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.32), finMat);
      fin2.position.z = -0.58;
      g.add(fin1, fin2);

      g.position.copy(worldPos);
      scene.add(g);

      const dir = forwardDir.clone().normalize();
      this.bombs.push({
        mesh: g,
        vx: dir.x * 16,
        vy: -2.0,
        vz: dir.z * 16,
        gravity: 26
      });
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
        }
      }

      // Cập nhật tên lửa đang bay
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.age += simDt;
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
    }
  };

  Game.EffectsManager = EffectsManager;
})(window);
