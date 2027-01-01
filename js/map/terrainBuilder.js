(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const TerrainBuilder = {
    terrainMesh: null,
    waterMesh: null,
    tacticalGroup: null,
    objectiveRings: [],
    clouds: [],
    dustSystem: null,
    smokePlumes: [],
    fireLights: [],

    init: function () {
      this.terrainMesh = this.buildTerrain();
      this.waterMesh = this.buildWater();
      this.buildTacticalOverlays();
      this.buildClouds();
      this.buildBattlefieldAtmosphere();
    },

    buildTerrain: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const MathUtils = Game.MathUtils;
      const scene = Game.Engine.scene;

      const geo = new THREE.PlaneGeometry(
        CONFIG.WORLD_SIZE,
        CONFIG.WORLD_SIZE,
        CONFIG.TERRAIN_SEGMENTS,
        CONFIG.TERRAIN_SEGMENTS
      );
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const count = pos.count;
      const colors = new Float32Array(count * 3);

      // Bảng màu Cinematic Military Battlefield (trầm, tự nhiên, không bạc màu)
      const cWaterBed   = new THREE.Color(0x1b2221); // Lòng sông tối
      const cMudBank    = new THREE.Color(0x3f3b32); // Bờ đất bùn nâu xám
      const cOliveDeep  = new THREE.Color(0x2b3620); // Cỏ xanh ô-liu trầm
      const cOliveMid   = new THREE.Color(0x354027); // Cỏ ô-liu trung tính
      const cEarthBrown = new THREE.Color(0x474137); // Đất nâu xám tự nhiên
      const cRockBlue   = new THREE.Color(0x41484a); // Núi xanh xám
      const cRockSlate  = new THREE.Color(0x2f3436); // Đá xám đậm
      const cRoadCoal   = new THREE.Color(0x323434); // Đường xám than
      const tmp = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = MapData.getTerrainHeight(x, z);
        pos.setY(i, h);

        const slope = MapData.getTerrainSlope(x, z);
        const n = MathUtils.valueNoise(x * 0.045, z * 0.045);
        const patch = MathUtils.valueNoise(x * 0.015 + 7.1, z * 0.015 - 3.4);
        const dRoad = MapData.getRoadDistance(x, z);

        if (h < CONFIG.WATER_LEVEL - 0.6) {
          tmp.copy(cWaterBed);
        } else if (h < CONFIG.WATER_LEVEL + 0.85) {
          tmp.copy(cMudBank).lerp(cOliveDeep, (h - (CONFIG.WATER_LEVEL - 0.6)) / 1.45);
        } else if (slope > 0.38 || h > 15.0) {
          tmp.copy(cRockBlue).lerp(cRockSlate, Math.min(1, (slope - 0.28) * 1.45));
        } else {
          tmp.copy(cOliveDeep).lerp(cOliveMid, n);
          // Vệt đất nâu xám tự nhiên phá vỡ sự đơn điệu của đồng bằng
          if (patch > 0.54) {
            tmp.lerp(cEarthBrown, Math.min(0.65, (patch - 0.54) * 1.5));
          }
          if (h > 6.5) {
            tmp.lerp(cEarthBrown, Math.min(0.55, (h - 6.5) / 9.5));
          }
          if (slope > 0.22) {
            tmp.lerp(cRockBlue, Math.min(0.85, (slope - 0.22) / 0.2));
          }
        }

        // Mạng lưới đường xám than (trừ đoạn giữa lòng sông)
        if (dRoad < 4.8 && h > CONFIG.WATER_LEVEL + 0.35) {
          const roadBlend = Math.max(0, 1 - dRoad / 4.8);
          tmp.lerp(cRoadCoal, roadBlend * 0.90);
        }

        // Nhiễu hạt mịn giúp bề mặt đất lì, không bóng nhựa
        const grain = (MathUtils.hash2D(Math.floor(x), Math.floor(z)) - 0.5) * 0.032;
        colors[i * 3]     = Math.max(0, Math.min(1, tmp.r + grain));
        colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + grain));
        colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + grain));
      }

      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.97,
        metalness: 0.02
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = "Terrain";
      scene.add(mesh);
      return mesh;
    },

    buildWater: function () {
      const CONFIG = Game.CONFIG;
      const scene = Game.Engine.scene;

      const waterGeo = new THREE.PlaneGeometry(CONFIG.WORLD_SIZE, CONFIG.WORLD_SIZE, 64, 64);
      waterGeo.rotateX(-Math.PI / 2);
      // Sông xanh xám đục tự nhiên
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x203034,
        roughness: 0.38,
        metalness: 0.18,
        transparent: true,
        opacity: 0.90
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = CONFIG.WATER_LEVEL;
      waterMesh.receiveShadow = true;
      scene.add(waterMesh);
      return waterMesh;
    },

    buildTacticalOverlays: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const scene = Game.Engine.scene;

      this.tacticalGroup = new THREE.Group();
      scene.add(this.tacticalGroup);
      this.objectiveRings = [];

      // Viền ranh giới khu vực chiến đấu 720x720
      const half = CONFIG.PLAYABLE_SIZE / 2;
      const borderPts = [];
      const steps = 90;
      for (let i = 0; i <= steps; i++) {
        const t = -half + (i / steps) * CONFIG.PLAYABLE_SIZE;
        borderPts.push(new THREE.Vector3(t, MapData.getTerrainHeight(t, -half) + 0.65, -half));
      }
      for (let i = 0; i <= steps; i++) {
        const t = -half + (i / steps) * CONFIG.PLAYABLE_SIZE;
        borderPts.push(new THREE.Vector3(half, MapData.getTerrainHeight(half, t) + 0.65, t));
      }
      for (let i = 0; i <= steps; i++) {
        const t = half - (i / steps) * CONFIG.PLAYABLE_SIZE;
        borderPts.push(new THREE.Vector3(t, MapData.getTerrainHeight(t, half) + 0.65, half));
      }
      for (let i = 0; i <= steps; i++) {
        const t = half - (i / steps) * CONFIG.PLAYABLE_SIZE;
        borderPts.push(new THREE.Vector3(-half, MapData.getTerrainHeight(-half, t) + 0.65, t));
      }

      const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
      const borderLine = new THREE.Line(
        borderGeo,
        new THREE.LineBasicMaterial({ color: 0x9c8f68, transparent: true, opacity: 0.42 })
      );
      this.tacticalGroup.add(borderLine);

      // Vẽ vùng triển khai hình chữ nhật bám địa hình
      const addRectZone = (zone, hexColor) => {
        const segX = 28;
        const segZ = 12;
        const geo = new THREE.PlaneGeometry(zone.w, zone.h, segX, segZ);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const wx = pos.getX(i) + zone.x;
          const wz = pos.getZ(i) + zone.z;
          pos.setY(i, MapData.getTerrainHeight(wx, wz) + 0.35);
        }
        const fill = new THREE.Mesh(
          geo,
          new THREE.MeshBasicMaterial({
            color: hexColor,
            transparent: true,
            opacity: 0.18,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        fill.position.set(zone.x, 0, zone.z);
        this.tacticalGroup.add(fill);

        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.w, 0.1, zone.h));
        const frame = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: hexColor, transparent: true, opacity: 0.70 })
        );
        frame.position.set(zone.x, MapData.getTerrainHeight(zone.x, zone.z) + 0.7, zone.z);
        this.tacticalGroup.add(frame);
      };

      addRectZone(MapData.ZONES.playerDeploy, 0x458fb8);
      addRectZone(MapData.ZONES.enemyDeploy, 0xb34f42);

      // Vòng tròn mục tiêu nhiệm vụ
      [MapData.ZONES.objectiveA, MapData.ZONES.objectiveB].forEach(obj => {
        const y = MapData.isOnBridge(obj.x, obj.z)
          ? MapData.getBridgeDeckY(obj.x, obj.z) + 0.45
          : MapData.getTerrainHeight(obj.x, obj.z) + 0.5;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(obj.r - 1.2, obj.r, 44),
          new THREE.MeshBasicMaterial({
            color: 0xc98c2e,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(obj.x, y, obj.z);
        this.tacticalGroup.add(ring);
        this.objectiveRings.push(ring);

        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 8.5, 8),
          new THREE.MeshBasicMaterial({ color: 0xd9a44c, transparent: true, opacity: 0.48 })
        );
        beacon.position.set(obj.x, y + 4.25, obj.z);
        this.tacticalGroup.add(beacon);
      });
    },

    buildClouds: function () {
      const rng = Game.MathUtils.rng;
      const scene = Game.Engine.scene;
      this.clouds = [];

      // Mây xám mỏng trên rất cao tạo chiều sâu âm u, không che khuất tầm nhìn
      const cloudMat = new THREE.MeshBasicMaterial({
        color: 0x6b7370,
        transparent: true,
        opacity: 0.10,
        depthWrite: false
      });

      for (let i = 0; i < 16; i++) {
        const g = new THREE.Group();
        const puffs = 3 + Math.floor(rng() * 3);
        for (let p = 0; p < puffs; p++) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(16 + rng() * 14, 8, 6), cloudMat);
          m.scale.set(1.9, 0.3, 1.2);
          m.position.set((p - 1.5) * 15, rng() * 3, (rng() - 0.5) * 12);
          g.add(m);
        }
        g.position.set((rng() - 0.5) * 860, 145 + rng() * 25, (rng() - 0.5) * 860);
        scene.add(g);
        this.clouds.push({ group: g, speed: 1.4 + rng() * 1.2 });
      }
    },

    createSoftParticleTexture: function (innerColor, midColor) {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext("2d");
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(0.48, midColor);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    },

    // Không khí chiến trường: khói đen bốc lên chậm, lửa cam đỏ tự nhiên, bụi nhẹ
    buildBattlefieldAtmosphere: function () {
      const scene = Game.Engine.scene;
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;

      // 1. Bụi chiến trường chuyển động chậm, mỏng và sắc nét
      const dustCount = 260;
      const dustPositions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const x = (rng() - 0.5) * 700;
        const z = (rng() - 0.5) * 700;
        const y = Math.max(MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 1.0 + rng() * 16;
        dustPositions[i * 3] = x;
        dustPositions[i * 3 + 1] = y;
        dustPositions[i * 3 + 2] = z;
      }

      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      const dustTex = this.createSoftParticleTexture("rgba(130, 134, 126, 0.42)", "rgba(95, 100, 94, 0.14)");
      const dustMat = new THREE.PointsMaterial({
        size: 3.2,
        map: dustTex,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      });

      this.dustSystem = new THREE.Points(dustGeo, dustMat);
      scene.add(this.dustSystem);

      // 2. Các điểm khói đen & lửa cam đỏ tự nhiên rải rác ở các khu vực giao tranh
      const darkSmokeTex = this.createSoftParticleTexture("rgba(22, 23, 22, 0.82)", "rgba(42, 44, 43, 0.34)");
      const fireTex      = this.createSoftParticleTexture("rgba(235, 118, 28, 0.90)", "rgba(185, 48, 16, 0.42)");

      const fireSites = [
        { x: -78,  z: 88,   scale: 1.15, hasFire: true },
        { x: 112,  z: -62,  scale: 1.05, hasFire: true },
        { x: -195, z: -72,  scale: 1.25, hasFire: true },
        { x: 165,  z: 112,  scale: 1.10, hasFire: false },
        { x: 25,   z: -165, scale: 1.00, hasFire: true }
      ];

      this.smokePlumes = [];
      this.fireLights = [];

      fireSites.forEach(site => {
        const baseH = MapData.getTerrainHeight(site.x, site.z);
        if (baseH < Game.CONFIG.WATER_LEVEL + 0.6) return;

        // Vết cháy xém mặt đất
        const scorch = new THREE.Mesh(
          new THREE.CircleGeometry(3.2 * site.scale, 16),
          new THREE.MeshBasicMaterial({
            color: 0x161514,
            transparent: true,
            opacity: 0.72,
            depthWrite: false
          })
        );
        scorch.rotation.x = -Math.PI / 2;
        scorch.position.set(site.x, baseH + 0.14, site.z);
        scene.add(scorch);

        const particles = [];
        const puffCount = 12;
        for (let i = 0; i < puffCount; i++) {
          const mat = new THREE.SpriteMaterial({
            map: darkSmokeTex,
            transparent: true,
            opacity: 0.48,
            depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          scene.add(sprite);
          particles.push({
            sprite: sprite,
            phase: i / puffCount,
            driftX: (rng() - 0.5) * 2.4,
            driftZ: (rng() - 0.5) * 2.4
          });
        }

        const fireSprites = [];
        if (site.hasFire) {
          for (let f = 0; f < 3; f++) {
            const fMat = new THREE.SpriteMaterial({
              map: fireTex,
              transparent: true,
              opacity: 0.78,
              depthWrite: false
            });
            const fSprite = new THREE.Sprite(fMat);
            fSprite.position.set(
              site.x + (rng() - 0.5) * 1.1,
              baseH + 0.9 + f * 0.28,
              site.z + (rng() - 0.5) * 1.1
            );
            scene.add(fSprite);
            fireSprites.push({
              sprite: fSprite,
              baseY: baseH + 0.85 + f * 0.25,
              offset: rng() * Math.PI * 2
            });
          }

          const fLight = new THREE.PointLight(0xd95b1e, 1.15, 24, 2);
          fLight.position.set(site.x, baseH + 2.4, site.z);
          scene.add(fLight);
          this.fireLights.push({ light: fLight, baseIntensity: 1.15, offset: rng() * 10 });
        }

        this.smokePlumes.push({
          x: site.x,
          y: baseH + 0.7,
          z: site.z,
          scale: site.scale,
          particles: particles,
          fireSprites: fireSprites
        });
      });
    },

    setTacticalVisible: function (visible) {
      if (this.tacticalGroup) {
        this.tacticalGroup.visible = visible;
      }
    },

    updateEnvironment: function (simDt, elapsedTime) {
      const CONFIG = Game.CONFIG;

      // Sóng mặt nước nhấp nhô nhẹ
      if (this.waterMesh) {
        this.waterMesh.position.y = CONFIG.WATER_LEVEL + Math.sin(elapsedTime * 1.3) * 0.05;
      }

      // Mây trôi chậm trên cao
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.group.position.x += c.speed * simDt;
        if (c.group.position.x > 460) c.group.position.x = -460;
      }

      // Bụi chiến trường trôi chậm theo gió
      if (this.dustSystem) {
        const pos = this.dustSystem.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i) + 1.5 * simDt;
          let z = pos.getZ(i) + 0.45 * simDt;
          if (x > 350) x = -350;
          if (z > 350) z = -350;
          pos.setX(i, x);
          pos.setZ(i, z);
        }
        pos.needsUpdate = true;
      }

      // Khói đen bốc lên chậm, nghiêng theo gió và tan loãng (không che bản đồ)
      for (let p = 0; p < this.smokePlumes.length; p++) {
        const plume = this.smokePlumes[p];
        for (let i = 0; i < plume.particles.length; i++) {
          const item = plume.particles[i];
          item.phase = (item.phase + simDt * 0.085) % 1;
          const t = item.phase;

          const height = t * 22 * plume.scale;
          const windX = t * t * 12.0 * plume.scale + Math.sin(elapsedTime * 0.7 + i) * 0.5;
          const windZ = t * t * 4.0 * plume.scale;

          item.sprite.position.set(
            plume.x + windX + item.driftX * t,
            plume.y + height,
            plume.z + windZ + item.driftZ * t
          );

          const size = (2.6 + t * 8.6) * plume.scale;
          item.sprite.scale.set(size, size, 1);

          const fadeIn = Math.min(1, t * 5);
          const fadeOut = Math.max(0, 1 - t);
          item.sprite.material.opacity = fadeIn * fadeOut * 0.50;
        }

        for (let f = 0; f < plume.fireSprites.length; f++) {
          const fs = plume.fireSprites[f];
          const flicker = 0.8 + Math.sin(elapsedTime * 8.5 + fs.offset) * 0.2;
          const fSize = (1.9 + flicker * 0.9) * plume.scale;
          fs.sprite.scale.set(fSize, fSize * 1.3, 1);
          fs.sprite.position.y = fs.baseY + Math.sin(elapsedTime * 6 + fs.offset) * 0.14;
          fs.sprite.material.opacity = 0.62 + flicker * 0.22;
        }
      }

      // Ánh lửa cam đỏ lập lòe nhẹ
      for (let i = 0; i < this.fireLights.length; i++) {
        const fl = this.fireLights[i];
        fl.light.intensity = fl.baseIntensity * (0.84 + Math.sin(elapsedTime * 9.5 + fl.offset) * 0.16);
      }

      // Nhịp sáng nhẹ cho vòng mục tiêu
      const pulse = 0.50 + Math.sin(elapsedTime * 2.4) * 0.18;
      for (let i = 0; i < this.objectiveRings.length; i++) {
        this.objectiveRings[i].material.opacity = pulse;
      }
    }
  };

  Game.TerrainBuilder = TerrainBuilder;
})(window);
