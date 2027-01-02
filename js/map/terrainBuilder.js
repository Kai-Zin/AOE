(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const TerrainBuilder = {
    terrainMesh: null,
    waterMesh: null,
    waterNormalTex: null,
    terrainBumpTex: null,
    terrainDetailTex: null,
    tacticalGroup: null,
    objectiveRings: [],
    clouds: [],
    dustSystem: null,
    smokePlumes: [],
    fireLights: [],

    init: function () {
      this.envGroup = new THREE.Group();
      Game.Engine.scene.add(this.envGroup);
      this.rebuildForMap();
    },

    // Tạo texture chi tiết & bump map thủ tục cho địa hình (cát gợn sóng / cỏ đất đá)
    createTerrainTextures: function (isDesert) {
      const size = 256;
      const cDiff = document.createElement("canvas");
      cDiff.width = size; cDiff.height = size;
      const ctxD = cDiff.getContext("2d");

      const cBump = document.createElement("canvas");
      cBump.width = size; cBump.height = size;
      const ctxB = cBump.getContext("2d");

      const imgD = ctxD.createImageData(size, size);
      const imgB = ctxB.createImageData(size, size);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const u = x / size;
          const v = y / size;
          const n1 = Math.sin(u * Math.PI * 16 + Math.cos(v * Math.PI * 6) * 1.4) * 0.5 + 0.5;
          const n2 = Math.sin((u * 3 + v * 5) * Math.PI * 4) * 0.5 + 0.5;
          const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
          const gVal = grain - Math.floor(grain);

          if (isDesert) {
            // Vân gợn sóng cát + hạt sỏi mịn
            const bump = Math.floor(105 + n1 * 95 + gVal * 45);
            const shade = Math.floor(230 + (n1 - 0.5) * 24 + (gVal - 0.5) * 20);
            imgD.data[i] = Math.min(255, shade + 4);
            imgD.data[i + 1] = Math.min(255, shade);
            imgD.data[i + 2] = Math.max(0, shade - 6);
            imgD.data[i + 3] = 255;

            imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(0, Math.min(255, bump));
            imgB.data[i + 3] = 255;
          } else {
            // Kết cấu đất, cỏ, đá sỏi tự nhiên
            const bump = Math.floor(95 + n2 * 60 + gVal * 85);
            const shade = Math.floor(228 + (n2 - 0.5) * 22 + (gVal - 0.5) * 26);
            imgD.data[i] = Math.min(255, shade);
            imgD.data[i + 1] = Math.min(255, shade + 3);
            imgD.data[i + 2] = Math.max(0, shade - 3);
            imgD.data[i + 3] = 255;

            imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(0, Math.min(255, bump));
            imgB.data[i + 3] = 255;
          }
        }
      }
      ctxD.putImageData(imgD, 0, 0);
      ctxB.putImageData(imgB, 0, 0);

      const diffTex = new THREE.CanvasTexture(cDiff);
      diffTex.wrapS = diffTex.wrapT = THREE.RepeatWrapping;
      diffTex.repeat.set(48, 48);
      diffTex.anisotropy = 4;

      const bumpTex = new THREE.CanvasTexture(cBump);
      bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
      bumpTex.repeat.set(48, 48);
      bumpTex.anisotropy = 4;

      return { diffTex: diffTex, bumpTex: bumpTex };
    },

    // Texture sóng lăn tăn cho mặt sông chảy tự nhiên
    createWaterBumpTexture: function () {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = (x / size) * Math.PI * 2;
          const v = (y / size) * Math.PI * 2;
          const w = Math.sin(u * 4 + Math.cos(v * 3)) * 0.5 + Math.cos(v * 6 - u * 2) * 0.5;
          const val = Math.floor(128 + w * 60);
          const idx = (y * size + x) * 4;
          img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(36, 36);
      return tex;
    },

    rebuildForMap: function () {
      const scene = Game.Engine.scene;
      if (this.terrainMesh) { scene.remove(this.terrainMesh); this.terrainMesh.geometry.dispose(); this.terrainMesh.material.dispose(); this.terrainMesh = null; }
      if (this.waterMesh) { scene.remove(this.waterMesh); this.waterMesh.geometry.dispose(); this.waterMesh.material.dispose(); this.waterMesh = null; }
      if (this.terrainBumpTex) { this.terrainBumpTex.dispose(); this.terrainBumpTex = null; }
      if (this.terrainDetailTex) { this.terrainDetailTex.dispose(); this.terrainDetailTex = null; }
      if (this.waterNormalTex) { this.waterNormalTex.dispose(); this.waterNormalTex = null; }
      if (this.tacticalGroup) { scene.remove(this.tacticalGroup); this.tacticalGroup = null; }
      if (this.dustSystem) { scene.remove(this.dustSystem); this.dustSystem = null; }
      for (let i = 0; i < this.clouds.length; i++) scene.remove(this.clouds[i].group);
      this.clouds = [];
      for (let i = 0; i < this.smokePlumes.length; i++) {
        this.smokePlumes[i].particles.forEach(p => scene.remove(p.sprite));
        this.smokePlumes[i].fireSprites.forEach(f => scene.remove(f.sprite));
      }
      this.smokePlumes = [];
      for (let i = 0; i < this.fireLights.length; i++) scene.remove(this.fireLights[i].light);
      this.fireLights = [];

      if (Game.Engine && Game.Engine.applyMapLighting) {
        Game.Engine.applyMapLighting(Game.SimState.mapId);
      }

      this.terrainMesh = this.buildTerrain();
      this.waterMesh = this.buildWater();
      this.buildTacticalOverlays();
      this.buildClouds();
      this.buildBattlefieldAtmosphere();
      this.setTacticalVisible(Game.SimState.showTactical);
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

      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      const cWaterBed     = new THREE.Color(isDesert ? 0x3b3324 : 0x182120);
      const cMudBank      = new THREE.Color(isDesert ? 0x806745 : 0x423d33);
      const cBaseDeep     = new THREE.Color(isDesert ? 0xc09e68 : 0x2c3821); // Cát vàng nâu / Cỏ ô-liu sâu
      const cBaseMid      = new THREE.Color(isDesert ? 0xd9be8a : 0x3a472b); // Cát vàng nhạt / Cỏ ô-liu trung
      const cDryPatch     = new THREE.Color(isDesert ? 0x9c7b4f : 0x4c4437); // Đất khô nứt nẻ / Đất nâu
      const cRockMain     = new THREE.Color(isDesert ? 0x85684a : 0x485052); // Núi đá sa mạc / Đá xám xanh
      const cRockDark     = new THREE.Color(isDesert ? 0x57412d : 0x2c3234); // Vách đá sẫm
      const cRoadMain     = new THREE.Color(isDesert ? 0x786144 : 0x2e3131); // Lòng đường
      const cRoadShoulder = new THREE.Color(isDesert ? 0x947956 : 0x4f4739); // Mép đường đất bám bụi
      const tmp = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = MapData.getTerrainHeight(x, z);
        pos.setY(i, h);

        const slope = MapData.getTerrainSlope(x, z);
        const n = MathUtils.valueNoise(x * 0.042, z * 0.042);
        const patch = MathUtils.valueNoise(x * 0.014 + 7.1, z * 0.014 - 3.4);
        const strata = Math.sin(h * 1.4 + n * 2.0) * 0.5 + 0.5;
        const dRoad = MapData.getRoadDistance(x, z);

        if (h < CONFIG.WATER_LEVEL - 0.6) {
          tmp.copy(cWaterBed);
        } else if (h < CONFIG.WATER_LEVEL + 0.95) {
          tmp.copy(cMudBank).lerp(cBaseDeep, (h - (CONFIG.WATER_LEVEL - 0.6)) / 1.55);
        } else if (slope > 0.34 || h > 14.2) {
          // Cấu trúc tầng đá núi rõ ràng
          tmp.copy(cRockMain).lerp(cRockDark, Math.min(1, (slope - 0.24) * 1.35 + strata * 0.28));
        } else {
          tmp.copy(cBaseDeep).lerp(cBaseMid, n);
          if (patch > 0.52) {
            tmp.lerp(cDryPatch, Math.min(0.68, (patch - 0.52) * 1.55));
          }
          if (h > 6.5) {
            tmp.lerp(cDryPatch, Math.min(0.55, (h - 6.5) / 9.0));
          }
          if (slope > 0.20) {
            tmp.lerp(cRockMain, Math.min(0.88, (slope - 0.20) / 0.18));
          }
        }

        // Đường giao thông có mép đường (shoulder) và vệt sử dụng ở tâm đường
        if (dRoad < 7.8 && h > CONFIG.WATER_LEVEL + 0.35) {
          if (dRoad < 4.4) {
            const trackWear = Math.abs(Math.abs(dRoad) - 1.8) < 0.7 ? 0.96 : 0.84;
            tmp.lerp(cRoadMain, trackWear);
          } else {
            const shoulderT = Math.max(0, 1 - (dRoad - 4.4) / 3.4);
            tmp.lerp(cRoadShoulder, shoulderT * 0.72);
          }
        }

        // Vân sóng cát + hạt đất mịn chống hiệu ứng nhựa bóng
        const ripple = isDesert ? Math.sin(x * 0.24 + z * 0.16) * 0.022 : 0;
        const grain = (MathUtils.hash2D(Math.floor(x), Math.floor(z)) - 0.5) * 0.036 + ripple;
        colors[i * 3]     = Math.max(0, Math.min(1, tmp.r + grain));
        colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + grain));
        colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + grain));
      }

      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const texPack = this.createTerrainTextures(isDesert);
      this.terrainDetailTex = texPack.diffTex;
      this.terrainBumpTex = texPack.bumpTex;

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: this.terrainDetailTex,
        bumpMap: this.terrainBumpTex,
        bumpScale: isDesert ? 0.65 : 0.55,
        roughness: isDesert ? 0.96 : 0.94,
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
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";

      this.waterNormalTex = this.createWaterBumpTexture();
      const waterGeo = new THREE.PlaneGeometry(CONFIG.WORLD_SIZE, CONFIG.WORLD_SIZE, 64, 64);
      waterGeo.rotateX(-Math.PI / 2);

      const waterMat = new THREE.MeshStandardMaterial({
        color: isDesert ? 0x2a4d52 : 0x1d3136,
        bumpMap: this.waterNormalTex,
        bumpScale: 0.28,
        roughness: 0.26,
        metalness: 0.28,
        transparent: true,
        opacity: 0.91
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
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        fill.position.set(zone.x, 0, zone.z);
        this.tacticalGroup.add(fill);

        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.w, 0.1, zone.h));
        const frame = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: hexColor, transparent: true, opacity: 0.65 })
        );
        frame.position.set(zone.x, MapData.getTerrainHeight(zone.x, zone.z) + 0.7, zone.z);
        this.tacticalGroup.add(frame);
      };

      addRectZone(MapData.ZONES.playerDeploy, 0x458fb8);
      addRectZone(MapData.ZONES.enemyDeploy, 0xb34f42);

      [MapData.ZONES.objectiveA, MapData.ZONES.objectiveB].forEach(obj => {
        const y = MapData.isOnBridge(obj.x, obj.z)
          ? MapData.getBridgeDeckY(obj.x, obj.z) + 0.45
          : MapData.getTerrainHeight(obj.x, obj.z) + 0.5;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(obj.r - 1.2, obj.r, 44),
          new THREE.MeshBasicMaterial({
            color: 0xc98c2e,
            transparent: true,
            opacity: 0.62,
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
          new THREE.MeshBasicMaterial({ color: 0xd9a44c, transparent: true, opacity: 0.45 })
        );
        beacon.position.set(obj.x, y + 4.25, obj.z);
        this.tacticalGroup.add(beacon);
      });
    },

    buildClouds: function () {
      const rng = Game.MathUtils.rng;
      const scene = Game.Engine.scene;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
      this.clouds = [];

      const cloudMat = new THREE.MeshBasicMaterial({
        color: isDesert ? 0xe0d1b8 : 0x6b7370,
        transparent: true,
        opacity: isDesert ? 0.08 : 0.11,
        depthWrite: false
      });

      for (let i = 0; i < 14; i++) {
        const g = new THREE.Group();
        const puffs = 3 + Math.floor(rng() * 3);
        for (let p = 0; p < puffs; p++) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(16 + rng() * 14, 8, 6), cloudMat);
          m.scale.set(2.0, 0.28, 1.2);
          m.position.set((p - 1.5) * 15, rng() * 3, (rng() - 0.5) * 12);
          g.add(m);
        }
        g.position.set((rng() - 0.5) * 900, 155 + rng() * 25, (rng() - 0.5) * 900);
        scene.add(g);
        this.clouds.push({ group: g, speed: 1.5 + rng() * 1.2 });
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

    buildBattlefieldAtmosphere: function () {
      const scene = Game.Engine.scene;
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;
      const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";

      const dustCount = 260;
      const dustPositions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const x = (rng() - 0.5) * 760;
        const z = (rng() - 0.5) * 760;
        const y = Math.max(MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 1.0 + rng() * 16;
        dustPositions[i * 3] = x;
        dustPositions[i * 3 + 1] = y;
        dustPositions[i * 3 + 2] = z;
      }

      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      const dustTex = isDesert
        ? this.createSoftParticleTexture("rgba(212, 182, 132, 0.48)", "rgba(176, 144, 98, 0.16)")
        : this.createSoftParticleTexture("rgba(130, 134, 126, 0.42)", "rgba(95, 100, 94, 0.14)");
      const dustMat = new THREE.PointsMaterial({
        size: isDesert ? 4.2 : 3.2,
        map: dustTex,
        transparent: true,
        opacity: isDesert ? 0.44 : 0.36,
        depthWrite: false
      });

      this.dustSystem = new THREE.Points(dustGeo, dustMat);
      scene.add(this.dustSystem);

      const darkSmokeTex = this.createSoftParticleTexture("rgba(18, 19, 18, 0.86)", "rgba(38, 40, 39, 0.36)");
      const fireTex      = this.createSoftParticleTexture("rgba(245, 128, 30, 0.92)", "rgba(195, 48, 14, 0.44)");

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

        const scorch = new THREE.Mesh(
          new THREE.CircleGeometry(3.4 * site.scale, 16),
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
            opacity: 0.50,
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
              opacity: 0.80,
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

          const fLight = new THREE.PointLight(0xd95b1e, 1.25, 26, 2);
          fLight.position.set(site.x, baseH + 2.4, site.z);
          scene.add(fLight);
          this.fireLights.push({ light: fLight, baseIntensity: 1.25, offset: rng() * 10 });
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

      // Mặt nước nhấp nhô & gợn sóng trôi chảy thực tế
      if (this.waterMesh) {
        this.waterMesh.position.y = CONFIG.WATER_LEVEL + Math.sin(elapsedTime * 1.3) * 0.05;
        if (this.waterNormalTex) {
          this.waterNormalTex.offset.x = (elapsedTime * 0.04) % 1;
          this.waterNormalTex.offset.y = (elapsedTime * 0.015) % 1;
        }
      }

      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.group.position.x += c.speed * simDt;
        if (c.group.position.x > 480) c.group.position.x = -480;
      }

      if (this.dustSystem) {
        const isDesert = Game.SimState && Game.SimState.mapId === "desert_front";
        const windX = isDesert ? 3.2 : 1.5;
        const pos = this.dustSystem.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i) + windX * simDt;
          let z = pos.getZ(i) + 0.55 * simDt;
          if (x > 380) x = -380;
          if (z > 380) z = -380;
          pos.setX(i, x);
          pos.setZ(i, z);
        }
        pos.needsUpdate = true;
      }

      for (let p = 0; p < this.smokePlumes.length; p++) {
        const plume = this.smokePlumes[p];
        for (let i = 0; i < plume.particles.length; i++) {
          const item = plume.particles[i];
          item.phase = (item.phase + simDt * 0.085) % 1;
          const t = item.phase;

          const height = t * 24 * plume.scale;
          const windX = t * t * 13.0 * plume.scale + Math.sin(elapsedTime * 0.7 + i) * 0.5;
          const windZ = t * t * 4.2 * plume.scale;

          item.sprite.position.set(
            plume.x + windX + item.driftX * t,
            plume.y + height,
            plume.z + windZ + item.driftZ * t
          );

          const size = (2.8 + t * 9.2) * plume.scale;
          item.sprite.scale.set(size, size, 1);

          const fadeIn = Math.min(1, t * 5);
          const fadeOut = Math.max(0, 1 - t);
          item.sprite.material.opacity = fadeIn * fadeOut * 0.52;
        }

        for (let f = 0; f < plume.fireSprites.length; f++) {
          const fs = plume.fireSprites[f];
          const flicker = 0.8 + Math.sin(elapsedTime * 8.5 + fs.offset) * 0.2;
          const fSize = (2.0 + flicker * 0.9) * plume.scale;
          fs.sprite.scale.set(fSize, fSize * 1.35, 1);
          fs.sprite.position.y = fs.baseY + Math.sin(elapsedTime * 6 + fs.offset) * 0.14;
          fs.sprite.material.opacity = 0.65 + flicker * 0.22;
        }
      }

      for (let i = 0; i < this.fireLights.length; i++) {
        const fl = this.fireLights[i];
        fl.light.intensity = fl.baseIntensity * (0.84 + Math.sin(elapsedTime * 9.5 + fl.offset) * 0.16);
      }

      const pulse = 0.48 + Math.sin(elapsedTime * 2.4) * 0.16;
      for (let i = 0; i < this.objectiveRings.length; i++) {
        this.objectiveRings[i].material.opacity = pulse;
      }
    }
  };

  Game.TerrainBuilder = TerrainBuilder;
})(window);
