(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const TerrainBuilder = {
    terrainMesh: null,
    waterMesh: null,
    waterNormalTex: null,
    terrainBumpTex: null,
    terrainDetailTex: null,
    envGroup: null,
    clouds: [],
    dustSystem: null,
    smokePlumes: [],
    fireLights: [],
    scorchMeshes: [],
    atmosphereTextures: [],

    init: function () {
      this.envGroup = new THREE.Group();
      Game.Engine.scene.add(this.envGroup);
      this.rebuildForMap();
    },

    // Periodic seamless 2D value noise (không bao giờ lộ sọc ca-rô khi lặp trên bản đồ rộng)
    periodicNoise: function (u, v, period, seed) {
      const x = u * period;
      const y = v * period;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);

      const h = (px, py) => {
        const wx = ((px % period) + period) % period;
        const wy = ((py % period) + period) % period;
        const n = Math.sin(wx * 127.1 + wy * 311.7 + seed * 74.7) * 43758.5453123;
        return n - Math.floor(n);
      };

      const a = h(ix, iy);
      const b = h(ix + 1, iy);
      const c = h(ix, iy + 1);
      const d = h(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    },

    periodicFbm: function (u, v, basePeriod, octaves, seed) {
      let val = 0;
      let amp = 0.5;
      let freq = basePeriod;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        val += amp * this.periodicNoise(u, v, freq, seed + i * 19.3);
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      return val / norm;
    },

    // Tạo texture chi tiết 512x512 liền mạch (cát gió thổi, tuyết sastrugi, cỏ đất sỏi tự nhiên)
    createTerrainTextures: function (mapId) {
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";
      const size = 256;
      const cDiff = document.createElement("canvas");
      cDiff.width = size; cDiff.height = size;
      const ctxD = cDiff.getContext("2d");

      const cBump = document.createElement("canvas");
      cBump.width = size; cBump.height = size;
      const ctxB = cBump.getContext("2d");

      const imgD = ctxD.createImageData(size, size);
      const imgB = ctxB.createImageData(size, size);

      const tau = Math.PI * 2;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const i = (y * size + x) * 4;

          const fbmBroad = this.periodicFbm(u, v, 8, 3, isDesert ? 1.1 : (isFrozen ? 4.3 : 7.9));
          const fbmFine  = this.periodicFbm(u, v, 32, 2, 13.7);
          const grainRaw = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const grain = grainRaw - Math.floor(grainRaw);

          if (isDesert) {
            // Sóng cát gợn gió bị biến dạng hữu cơ (không còn đường thẳng lặp cứng)
            const warp = (fbmBroad - 0.5) * 1.85;
            const ripple = Math.sin((u * 10 + v * 4) * tau + warp * tau * 0.45) * 0.5 + 0.5;
            const pebble = fbmFine > 0.72 ? (fbmFine - 0.72) * 2.2 : 0;
            const shade = 224 + (fbmBroad - 0.5) * 26 + (ripple - 0.5) * 16 + (grain - 0.5) * 16 - pebble * 20;
            const bump  = 112 + ripple * 58 + fbmFine * 46 + grain * 24 + pebble * 40;

            imgD.data[i]     = Math.max(0, Math.min(255, Math.floor(shade + 5)));
            imgD.data[i + 1] = Math.max(0, Math.min(255, Math.floor(shade)));
            imgD.data[i + 2] = Math.max(0, Math.min(255, Math.floor(shade - 8)));
            imgD.data[i + 3] = 255;

            imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(0, Math.min(255, Math.floor(bump)));
            imgB.data[i + 3] = 255;
          } else if (isFrozen) {
            // Vân tuyết gió thổi sastrugi mịn & lớp băng cứng hạt nhỏ
            const warp = (fbmBroad - 0.5) * 2.2;
            const drift = Math.sin((u * 6 - v * 3) * tau + warp * tau * 0.5) * 0.5 + 0.5;
            const shade = 232 + (fbmBroad - 0.5) * 20 + (drift - 0.5) * 12 + (grain - 0.5) * 12;
            const bump  = 115 + drift * 44 + fbmBroad * 48 + fbmFine * 28 + grain * 18;

            imgD.data[i]     = Math.max(0, Math.min(255, Math.floor(shade - 4)));
            imgD.data[i + 1] = Math.max(0, Math.min(255, Math.floor(shade)));
            imgD.data[i + 2] = Math.max(0, Math.min(255, Math.floor(shade + 6)));
            imgD.data[i + 3] = 255;

            imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(0, Math.min(255, Math.floor(bump)));
            imgB.data[i + 3] = 255;
          } else {
            // Thung lũng: đất pha cỏ tự nhiên, cụm sỏi nhỏ & hốc đất lồi lõm hữu cơ (không ô lưới)
            const tuft = fbmFine;
            const shade = 222 + (fbmBroad - 0.5) * 30 + (tuft - 0.5) * 22 + (grain - 0.5) * 20;
            const bump  = 96 + fbmBroad * 54 + tuft * 68 + grain * 36;

            imgD.data[i]     = Math.max(0, Math.min(255, Math.floor(shade - 2)));
            imgD.data[i + 1] = Math.max(0, Math.min(255, Math.floor(shade + 4)));
            imgD.data[i + 2] = Math.max(0, Math.min(255, Math.floor(shade - 4)));
            imgD.data[i + 3] = 255;

            imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(0, Math.min(255, Math.floor(bump)));
            imgB.data[i + 3] = 255;
          }
        }
      }
      ctxD.putImageData(imgD, 0, 0);
      ctxB.putImageData(imgB, 0, 0);

      const diffTex = new THREE.CanvasTexture(cDiff);
      diffTex.wrapS = diffTex.wrapT = THREE.RepeatWrapping;
      diffTex.repeat.set(20, 20);
      diffTex.anisotropy = 4;

      const bumpTex = new THREE.CanvasTexture(cBump);
      bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
      bumpTex.repeat.set(20, 20);
      bumpTex.anisotropy = 4;

      return { diffTex: diffTex, bumpTex: bumpTex };
    },

    createWaterBumpTexture: function () {
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const n = this.periodicFbm(u, v, 8, 3, 21.5);
          const wave = Math.sin((u * 3 + v * 2) * Math.PI * 2 + n * 4.0) * 0.35 + 0.5;
          const val = Math.max(0, Math.min(255, Math.floor(85 + wave * 80 + n * 65)));
          const idx = (y * size + x) * 4;
          img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(26, 26);
      return tex;
    },

    disposeGroupObjects: function (grp) {
      if (!grp) return;
      const disposedGeos = new Set();
      const disposedMats = new Set();
      grp.traverse(child => {
        if (child.geometry && !disposedGeos.has(child.geometry)) {
          disposedGeos.add(child.geometry);
          child.geometry.dispose();
        }
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach(m => {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              if (m.map) m.map.dispose();
              m.dispose();
            }
          });
        }
      });
      while (grp.children.length > 0) grp.remove(grp.children[0]);
    },

    rebuildForMap: function () {
      const scene = Game.Engine.scene;
      if (Game.MathUtils && Game.MathUtils.resetMapSeed) {
        Game.MathUtils.resetMapSeed(Game.SimState && Game.SimState.mapId);
      }

      if (this.terrainMesh) { scene.remove(this.terrainMesh); this.terrainMesh.geometry.dispose(); this.terrainMesh.material.dispose(); this.terrainMesh = null; }
      if (this.waterMesh) { scene.remove(this.waterMesh); this.waterMesh.geometry.dispose(); this.waterMesh.material.dispose(); this.waterMesh = null; }
      if (this.terrainBumpTex) { this.terrainBumpTex.dispose(); this.terrainBumpTex = null; }
      if (this.terrainDetailTex) { this.terrainDetailTex.dispose(); this.terrainDetailTex = null; }
      if (this.waterNormalTex) { this.waterNormalTex.dispose(); this.waterNormalTex = null; }

      this.disposeGroupObjects(this.envGroup);
      this.dustSystem = null;
      this.clouds = [];
      this.smokePlumes = [];
      this.fireLights = [];
      this.scorchMeshes = [];
      this.atmosphereTextures.forEach(t => { if (t && t.dispose) t.dispose(); });
      this.atmosphereTextures = [];

      if (Game.Engine && Game.Engine.applyMapLighting) {
        Game.Engine.applyMapLighting(Game.SimState.mapId);
      }

      this.terrainMesh = this.buildTerrain();
      this.waterMesh = this.buildWater();
      this.buildClouds();
      this.rebuildAtmosphere();
    },

    // Dựng khói lửa & bụi chiến trường khớp đúng vị trí xác xe thực tế của từng bản đồ (gọi sau PropsBuilder)
    rebuildAtmosphere: function () {
      if (!this.envGroup) return;
      for (let i = 0; i < this.smokePlumes.length; i++) {
        this.smokePlumes[i].particles.forEach(p => this.envGroup.remove(p.sprite));
        this.smokePlumes[i].fireSprites.forEach(f => this.envGroup.remove(f.sprite));
      }
      this.smokePlumes = [];
      for (let i = 0; i < this.fireLights.length; i++) this.envGroup.remove(this.fireLights[i].light);
      this.fireLights = [];
      for (let i = 0; i < this.scorchMeshes.length; i++) {
        this.envGroup.remove(this.scorchMeshes[i]);
        this.scorchMeshes[i].geometry.dispose();
        this.scorchMeshes[i].material.dispose();
      }
      this.scorchMeshes = [];
      if (this.dustSystem) {
        this.envGroup.remove(this.dustSystem);
        this.dustSystem.geometry.dispose();
        if (this.dustSystem.material.map) this.dustSystem.material.map.dispose();
        this.dustSystem.material.dispose();
        this.dustSystem = null;
      }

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

      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";

      const cWaterBed     = new THREE.Color(isDesert ? 0x30291c : (isFrozen ? 0x16242f : 0x16201f));
      const cWetBank      = new THREE.Color(isDesert ? 0x6b5638 : (isFrozen ? 0x4f6170 : 0x332e25));
      const cOasisRim     = new THREE.Color(isDesert ? 0x5c6838 : (isFrozen ? 0x99aebf : 0x364428));
      const cBaseDeep     = new THREE.Color(isDesert ? 0xb58f5c : (isFrozen ? 0xb8c7d4 : 0x334026));
      const cBaseMid      = new THREE.Color(isDesert ? 0xd2b07d : (isFrozen ? 0xd9e3ec : 0x445232));
      const cDryPatch     = new THREE.Color(isDesert ? 0x9c784a : (isFrozen ? 0x8998a6 : 0x574c3c));
      const cRockMain     = new THREE.Color(isDesert ? 0x7e6042 : (isFrozen ? 0x444e59 : 0x4c5253));
      const cRockDark     = new THREE.Color(isDesert ? 0x513b27 : (isFrozen ? 0x242b33 : 0x2c3133));
      const cRoadMain     = new THREE.Color(isDesert ? 0x9a794d : (isFrozen ? 0x4e4842 : 0x313434));
      const cRoadShoulder = new THREE.Color(isDesert ? 0xb89666 : (isFrozen ? 0x828c94 : 0x544b3d));
      const tmp = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = MapData.getTerrainHeight(x, z);
        pos.setY(i, h);

        const slope = MapData.getTerrainSlope(x, z);
        const n = MathUtils.valueNoise(x * 0.036, z * 0.036);
        const patch = MathUtils.valueNoise(x * 0.012 + 7.1, z * 0.012 - 3.4);
        const micro = MathUtils.valueNoise(x * 0.095 - 2.3, z * 0.095 + 5.1);
        const strata = Math.sin(h * 1.65 + n * 2.4) * 0.5 + 0.5;
        const dRoad = MapData.getRoadDistance(x, z);

        if (h < CONFIG.WATER_LEVEL - 0.55) {
          tmp.copy(cWaterBed);
        } else if (h < CONFIG.WATER_LEVEL + 0.55) {
          // Mép bờ ướt sẫm tự nhiên sát mực nước
          const tShore = (h - (CONFIG.WATER_LEVEL - 0.55)) / 1.1;
          tmp.copy(cWaterBed).lerp(cWetBank, tShore);
        } else if (h < CONFIG.WATER_LEVEL + 1.85) {
          // Vành đai chuyển tiếp bờ sông (ốc đảo xanh nhẹ ở sa mạc / băng mờ ở tuyết / bùn cỏ ở thung lũng)
          const tRim = (h - (CONFIG.WATER_LEVEL + 0.55)) / 1.3;
          tmp.copy(cWetBank).lerp(cOasisRim, Math.min(1, tRim * 1.4)).lerp(cBaseDeep, Math.max(0, tRim - 0.3) * 1.4);
        } else if (slope > 0.32 || h > 13.8) {
          tmp.copy(cRockMain).lerp(cRockDark, Math.min(1, (slope - 0.22) * 1.35 + strata * 0.32));
        } else {
          tmp.copy(cBaseDeep).lerp(cBaseMid, n * 0.78 + micro * 0.22);
          if (patch > 0.50) {
            tmp.lerp(cDryPatch, Math.min(0.68, (patch - 0.50) * 1.60));
          }
          if (h > 6.2) {
            tmp.lerp(cDryPatch, Math.min(0.55, (h - 6.2) / 8.5));
          }
          if (slope > 0.18) {
            tmp.lerp(cRockMain, Math.min(0.90, (slope - 0.18) / 0.16));
          }
        }

        // Đường giao thông quân sự tự nhiên có vệt bánh xe & lề đường sỏi
        if (dRoad < 8.0 && h > CONFIG.WATER_LEVEL + 0.35) {
          if (dRoad < 4.5) {
            const trackWear = Math.abs(Math.abs(dRoad) - 1.85) < 0.75 ? 0.94 : 0.80;
            tmp.lerp(cRoadMain, trackWear);
          } else {
            const shoulderT = Math.max(0, 1 - (dRoad - 4.5) / 3.5);
            tmp.lerp(cRoadShoulder, shoulderT * 0.74);
          }
        }

        const grain = (MathUtils.hash2D(Math.floor(x * 0.7), Math.floor(z * 0.7)) - 0.5) * 0.032 + (micro - 0.5) * 0.024;
        colors[i * 3]     = Math.max(0, Math.min(1, tmp.r + grain));
        colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + grain));
        colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + grain));
      }

      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const texPack = this.createTerrainTextures(mapId);
      this.terrainDetailTex = texPack.diffTex;
      this.terrainBumpTex = texPack.bumpTex;

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: this.terrainDetailTex,
        bumpMap: this.terrainBumpTex,
        bumpScale: isDesert ? 0.42 : (isFrozen ? 0.32 : 0.46),
        roughness: isDesert ? 0.95 : (isFrozen ? 0.86 : 0.93),
        metalness: isFrozen ? 0.03 : 0.02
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
      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";

      this.waterNormalTex = this.createWaterBumpTexture();
      const waterGeo = new THREE.PlaneGeometry(CONFIG.WORLD_SIZE, CONFIG.WORLD_SIZE, 64, 64);
      waterGeo.rotateX(-Math.PI / 2);

      const waterMat = new THREE.MeshStandardMaterial({
        color: isDesert ? 0x26484c : (isFrozen ? 0x274d62 : 0x1d3134),
        bumpMap: this.waterNormalTex,
        bumpScale: isFrozen ? 0.14 : 0.24,
        roughness: isFrozen ? 0.18 : 0.28,
        metalness: isFrozen ? 0.30 : 0.22,
        transparent: true,
        opacity: isFrozen ? 0.94 : 0.91
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = CONFIG.WATER_LEVEL;
      waterMesh.receiveShadow = true;
      scene.add(waterMesh);
      return waterMesh;
    },

    buildClouds: function () {
      const rng = Game.MathUtils.rng;
      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";
      this.clouds = [];

      const cloudMat = new THREE.MeshBasicMaterial({
        color: isDesert ? 0xd9c8ae : (isFrozen ? 0xd3dfe9 : 0x767f7c),
        transparent: true,
        opacity: isDesert ? 0.06 : (isFrozen ? 0.09 : 0.10),
        depthWrite: false
      });

      const puffGeo = new THREE.SphereGeometry(16, 8, 6);
      for (let i = 0; i < 12; i++) {
        const g = new THREE.Group();
        const puffs = 3 + Math.floor(rng() * 3);
        for (let p = 0; p < puffs; p++) {
          const s = 0.8 + rng() * 0.8;
          const m = new THREE.Mesh(puffGeo, cloudMat);
          m.scale.set(2.0 * s, 0.28 * s, 1.2 * s);
          m.position.set((p - 1.5) * 15, rng() * 3, (rng() - 0.5) * 12);
          g.add(m);
        }
        g.position.set((rng() - 0.5) * 900, 158 + rng() * 24, (rng() - 0.5) * 900);
        this.envGroup.add(g);
        this.clouds.push({ group: g, speed: 1.4 + rng() * 1.1 });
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
      const tex = new THREE.CanvasTexture(c);
      this.atmosphereTextures.push(tex);
      return tex;
    },

    buildBattlefieldAtmosphere: function () {
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;
      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";

      const dustCount = isFrozen ? (q === "low" ? 200 : 360) : (q === "low" ? 140 : 240);
      const dustPositions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const x = (rng() - 0.5) * 860;
        const z = (rng() - 0.5) * 860;
        const y = isFrozen
          ? (4.0 + rng() * 78)
          : (Math.max(MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 1.0 + rng() * 16);
        dustPositions[i * 3] = x;
        dustPositions[i * 3 + 1] = y;
        dustPositions[i * 3 + 2] = z;
      }

      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      const dustTex = isDesert
        ? this.createSoftParticleTexture("rgba(205, 174, 124, 0.44)", "rgba(170, 138, 92, 0.14)")
        : (isFrozen
          ? this.createSoftParticleTexture("rgba(244, 250, 255, 0.88)", "rgba(210, 228, 244, 0.32)")
          : this.createSoftParticleTexture("rgba(145, 150, 140, 0.38)", "rgba(105, 110, 104, 0.12)"));
      const dustMat = new THREE.PointsMaterial({
        size: isDesert ? 3.8 : (isFrozen ? 2.5 : 3.0),
        map: dustTex,
        transparent: true,
        opacity: isDesert ? 0.40 : (isFrozen ? 0.68 : 0.32),
        depthWrite: false
      });

      this.dustSystem = new THREE.Points(dustGeo, dustMat);
      this.envGroup.add(this.dustSystem);

      const darkSmokeTex = this.createSoftParticleTexture("rgba(20, 20, 19, 0.84)", "rgba(42, 42, 40, 0.34)");
      const fireTex      = this.createSoftParticleTexture("rgba(245, 128, 30, 0.90)", "rgba(195, 48, 14, 0.42)");

      // Chỉ gắn khói & lửa tại các xác xe cháy thực tế của từng bản đồ (không tạo vệt cháy lơ lửng giữa nhà/sông!)
      const fireSites = (MapData.BATTLE_SMOKE_SITES && MapData.BATTLE_SMOKE_SITES.length > 0)
        ? MapData.BATTLE_SMOKE_SITES
        : [];

      this.smokePlumes = [];
      this.fireLights = [];
      this.scorchMeshes = [];
      const scorchGeo = new THREE.CircleGeometry(3.4, 14);
      const scorchMat = new THREE.MeshBasicMaterial({
        color: 0x161514,
        transparent: true,
        opacity: 0.62,
        depthWrite: false
      });

      fireSites.forEach((site, sIdx) => {
        const baseH = MapData.getTerrainHeight(site.x, site.z);
        if (baseH < Game.CONFIG.WATER_LEVEL + 0.8 || MapData.isOnBridge(site.x, site.z)) return;

        const scorch = new THREE.Mesh(scorchGeo, scorchMat);
        scorch.rotation.x = -Math.PI / 2;
        scorch.scale.setScalar(site.scale || 1.0);
        scorch.position.set(site.x, baseH + 0.12, site.z);
        this.envGroup.add(scorch);
        this.scorchMeshes.push(scorch);

        const particles = [];
        const puffCount = q === "low" ? 6 : 10;
        for (let i = 0; i < puffCount; i++) {
          const mat = new THREE.SpriteMaterial({
            map: darkSmokeTex,
            transparent: true,
            opacity: 0.48,
            depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          this.envGroup.add(sprite);
          particles.push({
            sprite: sprite,
            phase: i / puffCount,
            driftX: (rng() - 0.5) * 2.2,
            driftZ: (rng() - 0.5) * 2.2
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
            this.envGroup.add(fSprite);
            fireSprites.push({
              sprite: fSprite,
              baseY: baseH + 0.85 + f * 0.25,
              offset: rng() * Math.PI * 2
            });
          }

          if (q === "high" && sIdx < 2) {
            const fLight = new THREE.PointLight(0xd95b1e, 1.15, 24, 2);
            fLight.position.set(site.x, baseH + 2.4, site.z);
            this.envGroup.add(fLight);
            this.fireLights.push({ light: fLight, baseIntensity: 1.15, offset: rng() * 10 });
          }
        }

        this.smokePlumes.push({
          x: site.x,
          y: baseH + 0.7,
          z: site.z,
          scale: site.scale || 1.0,
          particles: particles,
          fireSprites: fireSprites
        });
      });
    },

    updateEnvironment: function (simDt, elapsedTime) {
      const CONFIG = Game.CONFIG;

      if (this.waterMesh) {
        this.waterMesh.position.y = CONFIG.WATER_LEVEL + Math.sin(elapsedTime * 1.3) * 0.05;
        if (this.waterNormalTex) {
          this.waterNormalTex.offset.x = (elapsedTime * 0.036) % 1;
          this.waterNormalTex.offset.y = (elapsedTime * 0.014) % 1;
        }
      }

      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.group.position.x += c.speed * simDt;
        if (c.group.position.x > 480) c.group.position.x = -480;
      }

      if (this.dustSystem) {
        const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
        const isDesert = mapId === "desert_front";
        const isFrozen = mapId === "frozen_front";
        const windX = isDesert ? 3.2 : (isFrozen ? 4.4 : 1.5);
        const pos = this.dustSystem.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i) + windX * simDt;
          let z = pos.getZ(i) + (isFrozen ? 1.4 : 0.55) * simDt;
          if (x > 430) x = -430;
          if (z > 430) z = -430;
          if (isFrozen) {
            let y = pos.getY(i) - 7.8 * simDt;
            if (y < 2.0) y = 78.0;
            pos.setY(i, y);
          }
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
          item.sprite.material.opacity = fadeIn * fadeOut * 0.50;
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
    }
  };

  Game.TerrainBuilder = TerrainBuilder;
})(window);