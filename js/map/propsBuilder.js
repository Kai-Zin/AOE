(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const PropsBuilder = {
    pineFoliage1: null,
    pineFoliage2: null,
    broadFoliage: null,
    materials: null,

    init: function () {
      this.initMaterials();
      this.buildBridges();
      this.buildBuildings();
      this.buildBattlefieldRuinsAndWrecks();
      this.buildForestAndRocks();
    },

    initMaterials: function () {
      this.materials = {
        concreteBase: new THREE.MeshStandardMaterial({ color: 0x464844, roughness: 0.97, metalness: 0.02 }),
        concreteWall: new THREE.MeshStandardMaterial({ color: 0x5f5f58, roughness: 0.94, metalness: 0.02 }),
        plasterWarm:  new THREE.MeshStandardMaterial({ color: 0x6b6457, roughness: 0.95, metalness: 0.01 }),
        plasterCool:  new THREE.MeshStandardMaterial({ color: 0x5b5f5b, roughness: 0.95, metalness: 0.01 }),
        asphalt:      new THREE.MeshStandardMaterial({ color: 0x2f3131, roughness: 0.96, metalness: 0.03 }),
        yardPaving:   new THREE.MeshStandardMaterial({ color: 0x4c4b45, roughness: 0.95, metalness: 0.02 }),
        roofTile:     new THREE.MeshStandardMaterial({ color: 0x473028, roughness: 0.90, metalness: 0.04 }),
        roofSlate:    new THREE.MeshStandardMaterial({ color: 0x35393b, roughness: 0.88, metalness: 0.08 }),
        metalRoof:    new THREE.MeshStandardMaterial({ color: 0x394141, roughness: 0.68, metalness: 0.45 }),
        metalDark:    new THREE.MeshStandardMaterial({ color: 0x282d2d, roughness: 0.58, metalness: 0.55 }),
        metalRust:    new THREE.MeshStandardMaterial({ color: 0x523c31, roughness: 0.82, metalness: 0.30 }),
        burntSteel:   new THREE.MeshStandardMaterial({ color: 0x252422, roughness: 0.88, metalness: 0.35 }),
        rubbleMat:    new THREE.MeshStandardMaterial({ color: 0x55534c, roughness: 0.97, metalness: 0.02, flatShading: true }),
        woodDark:     new THREE.MeshStandardMaterial({ color: 0x3d2f23, roughness: 0.92, metalness: 0.02 }),
        woodFence:    new THREE.MeshStandardMaterial({ color: 0x4d3e30, roughness: 0.93, metalness: 0.01 }),
        glassWindow:  new THREE.MeshStandardMaterial({ color: 0x1c272d, roughness: 0.18, metalness: 0.60 }),
        stripePaint:  new THREE.MeshStandardMaterial({ color: 0x8c856b, roughness: 0.88, metalness: 0.02 })
      };
    },

    isValidBuildingSite: function (x, z, hw, hd) {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const halfPlay = CONFIG.PLAYABLE_SIZE / 2 - 18;

      if (Math.abs(x) > halfPlay || Math.abs(z) > halfPlay) return false;
      if (MapData.isOnBridge(x, z)) return false;

      const pd = MapData.ZONES.playerDeploy;
      if (Math.abs(x - pd.x) < pd.w / 2 + hw && Math.abs(z - pd.z) < pd.h / 2 + hd) return false;
      const ed = MapData.ZONES.enemyDeploy;
      if (Math.abs(x - ed.x) < ed.w / 2 + hw && Math.abs(z - ed.z) < ed.h / 2 + hd) return false;

      if (MapData.getRoadDistance(x, z) < Math.max(hw, hd) + 4.2) return false;

      const riverZ = MapData.getRiverCenterZ(x);
      const riverW = MapData.getRiverHalfWidth(x);
      if (Math.abs(z - riverZ) < riverW + Math.max(hw, hd) + 8.0) return false;

      const samplePts = [
        [x, z],
        [x - hw, z - hd],
        [x + hw, z - hd],
        [x - hw, z + hd],
        [x + hw, z + hd]
      ];

      let minH = Infinity;
      let maxH = -Infinity;

      for (let i = 0; i < samplePts.length; i++) {
        const sx = samplePts[i][0];
        const sz = samplePts[i][1];
        const h = MapData.getTerrainHeight(sx, sz);
        const slope = MapData.getTerrainSlope(sx, sz);

        if (h < CONFIG.WATER_LEVEL + 1.55) return false;
        if (h > 11.5) return false;
        if (slope > 0.26) return false;

        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }

      if (maxH - minH > 2.3) return false;

      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        if (Math.abs(x - ob.x) < ob.hw + hw + 2.8 && Math.abs(z - ob.z) < ob.hd + hd + 2.8) {
          return false;
        }
      }

      return true;
    },

    findValidBuildingSite: function (startX, startZ, hw, hd) {
      if (this.isValidBuildingSite(startX, startZ, hw, hd)) {
        return { x: startX, z: startZ };
      }
      for (let radius = 5; radius <= 70; radius += 5) {
        const steps = Math.max(12, Math.floor(radius * 1.4));
        for (let i = 0; i < steps; i++) {
          const angle = (i / steps) * Math.PI * 2;
          const cx = startX + Math.cos(angle) * radius;
          const cz = startZ + Math.sin(angle) * radius;
          if (this.isValidBuildingSite(cx, cz, hw, hd)) {
            return { x: cx, z: cz };
          }
        }
      }
      return null;
    },

    getFootprintElevations: function (x, z, hw, hd) {
      const MapData = Game.MapData;
      const pts = [
        MapData.getTerrainHeight(x, z),
        MapData.getTerrainHeight(x - hw, z - hd),
        MapData.getTerrainHeight(x + hw, z - hd),
        MapData.getTerrainHeight(x - hw, z + hd),
        MapData.getTerrainHeight(x + hw, z + hd)
      ];
      return {
        minH: Math.min.apply(null, pts),
        maxH: Math.max.apply(null, pts)
      };
    },

    addYardAndFence: function (group, w, d, hasFrontGate) {
      const M = this.materials;
      const yard = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), M.yardPaving);
      yard.position.y = 0.12;
      yard.receiveShadow = true;
      group.add(yard);

      const postH = 1.1;
      const addFenceSegment = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.1), M.woodFence);
        rail.position.set((x1 + x2) / 2, 0.72, (z1 + z2) / 2);
        rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        rail.castShadow = true;
        group.add(rail);

        const railLow = rail.clone();
        railLow.position.y = 0.36;
        group.add(railLow);

        const posts = Math.max(2, Math.floor(len / 2.6) + 1);
        for (let i = 0; i < posts; i++) {
          const t = i / (posts - 1);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, postH, 0.14), M.woodDark);
          post.position.set(x1 + (x2 - x1) * t, postH / 2, z1 + (z2 - z1) * t);
          post.castShadow = true;
          group.add(post);
        }
      };

      const hx = w / 2 - 0.15;
      const hz = d / 2 - 0.15;
      addFenceSegment(-hx, -hz, hx, -hz);
      addFenceSegment(-hx, -hz, -hx, hz);
      addFenceSegment(hx, -hz, hx, hz);

      if (hasFrontGate) {
        addFenceSegment(-hx, hz, -1.6, hz);
        addFenceSegment(1.6, hz, hx, hz);
      }
    },

    buildBridges: function () {
      const BRIDGES = Game.MapData.BRIDGES;
      for (let i = 0; i < BRIDGES.length; i++) {
        this.buildSingleBridge(BRIDGES[i]);
      }
    },

    buildSingleBridge: function (b) {
      const scene = Game.Engine.scene;
      const M = this.materials;

      const group = new THREE.Group();
      group.position.set(b.x, 0, b.z);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.75, b.length), M.asphalt);
      deck.position.y = b.deckY;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      [-1, 1].forEach(side => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.05, b.length), M.concreteWall);
        curb.position.set(side * (b.width / 2 - 0.5), b.deckY + 0.25, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        group.add(curb);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, b.length), M.metalDark);
        rail.position.set(side * (b.width / 2 - 0.2), b.deckY + 1.3, 0);
        rail.castShadow = true;
        group.add(rail);

        for (let z = -b.length / 2 + 2; z <= b.length / 2 - 2; z += 5.5) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.98, 0.26), M.metalDark);
          post.position.set(side * (b.width / 2 - 0.2), b.deckY + 0.88, z);
          post.castShadow = true;
          group.add(post);
        }
      });

      for (let z = -b.length / 2 + 3.5; z <= b.length / 2 - 3.5; z += 6) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 2.6), M.stripePaint);
        dash.position.set(0, b.deckY + 0.4, z);
        group.add(dash);
      }

      [-13, -4.5, 4.5, 13].forEach(zPos => {
        [-3.8, 3.8].forEach(xPos => {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 8.2, 10), M.concreteBase);
          pillar.position.set(xPos, b.deckY - 4.1, zPos);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          group.add(pillar);
        });
      });

      [-1, 1].forEach(end => {
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(b.width - 0.4, 0.65, 6.5), M.concreteBase);
        ramp.position.set(0, b.deckY - 0.48, end * (b.length / 2 + 2.6));
        ramp.rotation.x = end * 0.14;
        ramp.receiveShadow = true;
        group.add(ramp);
      });

      scene.add(group);
    },

    createHouse: function (x, z, rotY, scale, variant) {
      const s = scale === undefined ? 1 : scale;
      const hw = 4.6 * s;
      const hd = 4.2 * s;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.2, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;
      g.scale.setScalar(s);

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(9.0, baseDepth, 8.2), M.concreteBase);
      foundation.position.y = -baseDepth / 2 + 0.05;
      foundation.receiveShadow = true;
      g.add(foundation);

      this.addYardAndFence(g, 8.8, 8.0, true);

      const wallMat = variant === 1 ? M.plasterCool : M.plasterWarm;
      const roofMat = variant === 1 ? M.roofSlate : M.roofTile;

      const body = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 4.6), wallMat);
      body.position.set(0, 1.85, -0.5);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roofGeo = new THREE.ConeGeometry(4.6, 2.25, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.scale.set(1.16, 1, 0.90);
      roof.position.set(0, 4.5, -0.5);
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.9, 0.65), M.concreteBase);
      chimney.position.set(1.7, 4.75, -1.2);
      chimney.castShadow = true;
      g.add(chimney);

      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.18), M.woodDark);
      doorFrame.position.set(0, 1.28, 1.82);
      g.add(doorFrame);

      const porchStep = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 0.8), M.concreteWall);
      porchStep.position.set(0, 0.3, 2.2);
      g.add(porchStep);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.9), M.metalRoof);
      awning.position.set(0, 2.45, 2.2);
      awning.rotation.x = 0.2;
      awning.castShadow = true;
      g.add(awning);

      [-1.85, 1.85].forEach(wx => {
        const frameF = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.14), M.woodDark);
        frameF.position.set(wx, 2.0, 1.82);
        g.add(frameF);

        const glassF = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.18), M.glassWindow);
        glassF.position.set(wx, 2.0, 1.82);
        g.add(glassF);

        const frameB = frameF.clone();
        frameB.position.z = -2.82;
        g.add(frameB);

        const glassB = glassF.clone();
        glassB.position.z = -2.82;
        g.add(glassB);
      });

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Nhà dân sự" });
    },

    createTownhouse: function (x, z, rotY) {
      const hw = 5.4;
      const hd = 4.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.4, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(10.6, baseDepth, 9.0), M.concreteBase);
      foundation.position.y = -baseDepth / 2 + 0.05;
      foundation.receiveShadow = true;
      g.add(foundation);

      this.addYardAndFence(g, 10.4, 8.8, true);

      const body = new THREE.Mesh(new THREE.BoxGeometry(7.6, 5.8, 5.4), M.concreteWall);
      body.position.set(0, 3.15, -0.4);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const parapet = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.55, 5.7), M.concreteBase);
      parapet.position.set(0, 6.2, -0.4);
      parapet.castShadow = true;
      g.add(parapet);

      const roofUnit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.4), M.metalDark);
      roofUnit.position.set(-1.6, 6.65, -0.8);
      roofUnit.castShadow = true;
      g.add(roofUnit);

      const entrance = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.2), M.glassWindow);
      entrance.position.set(0, 1.35, 2.32);
      g.add(entrance);

      [-2.3, 0, 2.3].forEach(wx => {
        [1.8, 4.4].forEach(wy => {
          if (wx === 0 && wy < 2.5) return;
          const win = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.16), M.glassWindow);
          win.position.set(wx, wy, 2.32);
          g.add(win);

          const winB = win.clone();
          winB.position.z = -3.12;
          g.add(winB);
        });
      });

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Tòa nhà 2 tầng" });
    },

    createWarehouse: function (x, z, rotY) {
      const hw = 6.6;
      const hd = 4.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.4, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(13.0, baseDepth, 9.0), M.concreteBase);
      foundation.position.y = -baseDepth / 2 + 0.05;
      foundation.receiveShadow = true;
      g.add(foundation);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.25, 8.8), M.asphalt);
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      g.add(pad);

      const body = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.1, 6.4), M.concreteWall);
      body.position.set(0, 2.3, -0.3);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(3.5, 3.5, 11.6, 12, 1, false, 0, Math.PI),
        M.metalRoof
      );
      roof.rotation.z = Math.PI / 2;
      roof.scale.set(0.42, 1, 1);
      roof.position.set(0, 4.35, -0.3);
      roof.castShadow = true;
      g.add(roof);

      [-2.8, 2.8].forEach(dx => {
        const gate = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.9, 0.18), M.metalDark);
        gate.position.set(dx, 1.7, 2.92);
        g.add(gate);
      });

      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), M.woodDark);
      crate1.position.set(-4.8, 0.7, 3.4);
      crate1.castShadow = true;
      g.add(crate1);

      const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), M.woodFence);
      crate2.position.set(-3.6, 0.65, 3.5);
      crate2.castShadow = true;
      g.add(crate2);

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Nhà kho hậu cần" });
    },

    createWaterTower: function (x, z) {
      const hw = 2.6;
      const hd = 2.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.2, (elev.maxH - elev.minH) + 1.0);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);

      const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, baseDepth, 4.4), M.concreteBase);
      base.position.y = -baseDepth / 2 + 0.15;
      base.receiveShadow = true;
      g.add(base);

      [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(pair => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 7.6, 6), M.metalDark);
        leg.position.set(pair[0], 3.8, pair[1]);
        leg.castShadow = true;
        g.add(leg);
      });

      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.2, 14), M.metalRust);
      tank.position.y = 8.4;
      tank.castShadow = true;
      g.add(tank);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.2, 14), M.metalDark);
      cap.position.y = 10.6;
      cap.castShadow = true;
      g.add(cap);

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Tháp nước" });
    },

    createCheckpoint: function (x, z, rotY) {
      const hw = 3.2;
      const hd = 2.8;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.2, (elev.maxH - elev.minH) + 0.9);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const base = new THREE.Mesh(new THREE.BoxGeometry(6.0, baseDepth, 5.2), M.concreteBase);
      base.position.y = -baseDepth / 2 + 0.1;
      base.receiveShadow = true;
      g.add(base);

      const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 2.8), M.concreteWall);
      booth.position.set(0, 1.45, 0);
      booth.castShadow = true;
      booth.receiveShadow = true;
      g.add(booth);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.25, 3.6), M.metalRoof);
      roof.position.set(0, 2.9, 0);
      roof.castShadow = true;
      g.add(roof);

      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.85, 2.9), M.glassWindow);
      glassBand.position.set(0, 2.0, 0);
      g.add(glassBand);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 6), M.metalDark);
      pole.rotation.z = Math.PI / 2;
      pole.position.set(2.8, 1.0, 1.4);
      pole.castShadow = true;
      g.add(pole);

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Trạm kiểm soát" });
    },

    // --- PHẦN 1 (G2): BỔ SUNG HIỆN TRƯỜNG CHIẾN TRƯỜNG 3D ---
    // 1. Nhà bị sập một phần, mái hỏng, tường nứt + đống gạch đá mảnh vỡ
    createRuinedBuilding: function (x, z, rotY) {
      const hw = 4.5;
      const hd = 4.0;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.2, (elev.maxH - elev.minH) + 1.0);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(7.6, baseDepth, 6.4), M.concreteBase);
      foundation.position.y = -baseDepth / 2 + 0.05;
      foundation.receiveShadow = true;
      g.add(foundation);

      // Tường sau còn nguyên một phần
      const wallBack = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.3, 0.45), M.concreteWall);
      wallBack.position.set(0, 1.65, -2.5);
      wallBack.castShadow = true;
      g.add(wallBack);

      // Tường trái vỡ nham nhở
      const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 4.8), M.concreteWall);
      wallLeft.position.set(-3.2, 1.2, -0.2);
      wallLeft.castShadow = true;
      g.add(wallLeft);

      // Tường phải sập thấp
      const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 3.2), M.concreteWall);
      wallRight.position.set(3.2, 0.62, -0.9);
      wallRight.castShadow = true;
      g.add(wallRight);

      // Tấm mái tôn/bê tông sập nghiêng
      const brokenRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.4), M.metalRust);
      brokenRoof.position.set(-1.1, 2.2, -0.8);
      brokenRoof.rotation.set(0.28, 0.15, -0.45);
      brokenRoof.castShadow = true;
      g.add(brokenRoof);

      // Đống gạch đá mảnh vỡ 3D quanh nền nhà
      for (let i = 0; i < 12; i++) {
        const chunk = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.28, 0),
          i % 2 === 0 ? M.rubbleMat : M.concreteBase
        );
        const angle = (i / 12) * Math.PI * 2;
        const dist = 1.0 + (i % 4) * 0.85;
        chunk.position.set(Math.cos(angle) * dist, 0.28, Math.sin(angle) * dist);
        chunk.scale.set(1.2, 0.65, 1.0);
        chunk.rotation.set(i, i * 0.7, 0);
        chunk.castShadow = true;
        g.add(chunk);
      }

      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Công trình đổ nát" });
    },

    // 2. Xác xe bị hư hỏng 3D (cháy xém, tháp pháo lệch, vệt cháy đất)
    createWreckedVehicle: function (x, z, rotY) {
      const MapData = Game.MapData;
      const h = MapData.getTerrainHeight(x, z);
      if (h < Game.CONFIG.WATER_LEVEL + 1.2 || MapData.isOnBridge(x, z)) return;

      const M = this.materials;
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      g.position.set(x, h + 0.05, z);
      g.rotation.y = rotY;

      // Vệt cháy dưới gầm
      const scorch = new THREE.Mesh(
        new THREE.CircleGeometry(3.4, 14),
        new THREE.MeshBasicMaterial({ color: 0x151413, transparent: true, opacity: 0.72, depthWrite: false })
      );
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.y = 0.06;
      g.add(scorch);

      // Thân xe cháy đen nghiêng nhẹ
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 5.0), M.burntSteel);
      hull.position.set(0, 0.55, 0);
      hull.rotation.z = 0.14;
      hull.castShadow = true;
      g.add(hull);

      // Tháp pháo bật lệch sang một bên
      const turret = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 2.2), M.metalRust);
      turret.position.set(0.45, 1.25, -0.3);
      turret.rotation.set(0.18, 0.65, -0.25);
      turret.castShadow = true;
      g.add(turret);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 8), M.burntSteel);
      barrel.rotation.x = Math.PI / 2 + 0.25;
      barrel.position.set(0.95, 1.1, 1.5);
      g.add(barrel);

      scene.add(g);
      MapData.OBSTACLES.push({ x: x, z: z, hw: 2.6, hd: 3.0, label: "Xác xe hư hỏng" });
    },

    // 3. Đoạn đường xuống cấp (hố đạn 3D, mảnh bê tông vỡ & rào chắn hư hỏng)
    createRoadDamage: function (x, z) {
      const MapData = Game.MapData;
      const h = MapData.getTerrainHeight(x, z);
      if (h < Game.CONFIG.WATER_LEVEL + 0.8 || MapData.isOnBridge(x, z)) return;

      const M = this.materials;
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      g.position.set(x, h + 0.05, z);

      // Miệng hố cháy xém + viền đất đắp nổi 3D
      const craterCore = new THREE.Mesh(
        new THREE.CircleGeometry(2.1, 14),
        new THREE.MeshBasicMaterial({ color: 0x1a1917, transparent: true, opacity: 0.78, depthWrite: false })
      );
      craterCore.rotation.x = -Math.PI / 2;
      craterCore.position.y = 0.06;
      g.add(craterCore);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.28, 6, 14), M.rubbleMat);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(1, 1, 0.55);
      rim.position.y = 0.12;
      rim.receiveShadow = true;
      g.add(rim);

      // Vài mảnh bê tông vỡ bên rìa
      for (let i = 0; i < 4; i++) {
        const piece = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), M.concreteBase);
        piece.position.set((i - 1.5) * 1.1, 0.18, (i % 2 === 0 ? 1.8 : -1.9));
        piece.scale.set(1.3, 0.5, 1.0);
        g.add(piece);
      }

      scene.add(g);
    },

    buildBattlefieldRuinsAndWrecks: function () {
      // Đặt xác xe gần các điểm cháy & tuyến giao tranh (rải rác, không che khuất tầm nhìn)
      this.createWreckedVehicle(-78, 88, 0.65);
      this.createWreckedVehicle(112, -62, -0.85);
      this.createWreckedVehicle(-195, -72, 1.2);
      this.createWreckedVehicle(25, -165, 2.4);
      this.createWreckedVehicle(-12, 68, -0.4);
      this.createWreckedVehicle(95, 118, 1.8);

      // Đặt các ngôi nhà bị sập một phần gần rìa thị trấn & khu kho
      this.createRuinedBuilding(-82, 152, 0.45);
      this.createRuinedBuilding(168, 128, -0.35);
      this.createRuinedBuilding(-145, -138, 1.1);
      this.createRuinedBuilding(96, -152, 2.2);

      // Một số đoạn đường xuống cấp / hố đạn rải rác
      this.createRoadDamage(72, 82);
      this.createRoadDamage(-138, -96);
      this.createRoadDamage(-18, 148);
      this.createRoadDamage(62, -126);
    },

    buildBuildings: function () {
      // 1. Cụm Kho Hậu Cần Tây Bắc (Mục tiêu B)
      this.createWarehouse(-178, -108, 0.08);
      this.createWarehouse(-196, -118, 1.55);
      this.createTownhouse(-162, -98, -0.15);
      this.createHouse(-168, -135, 0.4, 1.0, 0);
      this.createHouse(-192, -94, 0.25, 0.95, 1);
      this.createWaterTower(-152, -115);

      // 2. Thị trấn ngã tư phía Nam
      this.createTownhouse(-48, 162, 0.12);
      this.createTownhouse(-30, 165, -0.18);
      this.createHouse(-64, 170, 0.35, 1.0, 0);
      this.createHouse(-45, 134, 3.1, 0.95, 1);
      this.createHouse(-22, 136, 2.9, 1.0, 0);
      this.createWaterTower(-68, 148);

      // 3. Khu công nghiệp & kho bãi Đông Nam
      this.createWarehouse(138, 162, 0.05);
      this.createWarehouse(158, 162, 0.05);
      this.createTownhouse(128, 134, 3.05);
      this.createHouse(155, 132, 2.85, 0.95, 1);
      this.createWaterTower(176, 148);

      // 4. Làng ven đường Đông Bắc
      this.createTownhouse(114, -142, 0.1);
      this.createHouse(132, -144, -0.25, 1.0, 0);
      this.createHouse(102, -114, 3.0, 0.95, 1);
      this.createWarehouse(138, -114, 1.52);

      // 5. Cụm dân cư bờ Nam gần Cầu Tây
      this.createHouse(-166, 86, 0.2, 1.0, 0);
      this.createHouse(-182, 96, 0.55, 0.95, 1);
      this.createTownhouse(-116, 118, -0.2);

      // 6. Các trạm kiểm soát giao thông gần 2 đầu cầu chiến lược
      this.createCheckpoint(92, 62, 0.0);
      this.createCheckpoint(52, -72, 3.14);
      this.createCheckpoint(-118, 66, 0.0);
      this.createCheckpoint(-158, -74, 3.14);
    },

    buildForestAndRocks: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;
      const valueNoise = Game.MathUtils.valueNoise;
      const scene = Game.Engine.scene;

      const pineList = [];
      const broadList = [];
      const rockList = [];

      for (let i = 0; i < 3600; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 50);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 50);
        const h = MapData.getTerrainHeight(x, z);

        if (h < CONFIG.WATER_LEVEL + 1.0 || h > 22.0) continue;
        if (MapData.getRoadDistance(x, z) < 7.5) continue;
        if (MapData.isOnBridge(x, z)) continue;

        const pd = MapData.ZONES.playerDeploy;
        if (Math.abs(x - pd.x) < pd.w / 2 + 8 && Math.abs(z - pd.z) < pd.h / 2 + 8) continue;
        const ed = MapData.ZONES.enemyDeploy;
        if (Math.abs(x - ed.x) < ed.w / 2 + 8 && Math.abs(z - ed.z) < ed.h / 2 + 8) continue;

        let blocked = false;
        for (let j = 0; j < MapData.OBSTACLES.length; j++) {
          const ob = MapData.OBSTACLES[j];
          if (Math.abs(x - ob.x) < ob.hw + 5.5 && Math.abs(z - ob.z) < ob.hd + 5.5) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const slope = MapData.getTerrainSlope(x, z);
        if (slope > 0.48) continue;

        const forestDensity = valueNoise(x * 0.011 + 11.4, z * 0.011 - 7.3);
        if (forestDensity < 0.42 && Math.abs(x) < 350 && Math.abs(z) < 350) continue;

        const scale = 0.85 + rng() * 0.80;
        const rotY = rng() * Math.PI * 2;
        const entry = { x: x, y: h - 0.18, z: z, scale: scale, rotY: rotY };

        if (Math.abs(x) < 360 && Math.abs(z) < 360) {
          MapData.FOREST_POINTS.push({ x: x, z: z });
        }

        if (h > 5.5 || rng() < 0.62) {
          pineList.push(entry);
        } else {
          broadList.push(entry);
        }
      }

      for (let i = 0; i < 620; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const h = MapData.getTerrainHeight(x, z);
        const slope = MapData.getTerrainSlope(x, z);

        if (MapData.getRoadDistance(x, z) < 7.0 || MapData.isOnBridge(x, z)) continue;
        if (slope < 0.20 && h > CONFIG.WATER_LEVEL + 1.5 && h < 10) continue;
        if (h < CONFIG.WATER_LEVEL - 0.2) continue;

        const sx = 1.2 + rng() * 3.0;
        const sy = 0.8 + rng() * 2.2;
        const sz = 1.2 + rng() * 2.9;
        rockList.push({ x: x, y: h - 0.3, z: z, sx: sx, sy: sy, sz: sz, rotY: rng() * Math.PI * 2 });
      }

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2e241b, roughness: 0.97, metalness: 0.01 });
      const pineMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.01 });

      const pineTrunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.36, 2.6, 6), trunkMat, pineList.length);
      this.pineFoliage1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.05, 4.0, 7), pineMat, pineList.length);
      this.pineFoliage2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 3.3, 7), pineMat, pineList.length);

      pineTrunkMesh.castShadow = true;
      this.pineFoliage1.castShadow = true;
      this.pineFoliage1.receiveShadow = true;
      this.pineFoliage2.castShadow = true;

      const pinePalette = [0x172415, 0x1c2b19, 0x141f12, 0x22321d];
      pineList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.2 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        pineTrunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 3.5 * t.scale, t.z);
        dummy.updateMatrix();
        this.pineFoliage1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 5.5 * t.scale, t.z);
        dummy.updateMatrix();
        this.pineFoliage2.setMatrixAt(idx, dummy.matrix);

        color.setHex(pinePalette[idx % pinePalette.length]);
        this.pineFoliage1.setColorAt(idx, color);
        color.offsetHSL(0, 0, 0.02);
        this.pineFoliage2.setColorAt(idx, color);
      });
      this.pineFoliage1.instanceColor.needsUpdate = true;
      this.pineFoliage2.instanceColor.needsUpdate = true;
      scene.add(pineTrunkMesh, this.pineFoliage1, this.pineFoliage2);

      const broadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.01 });
      const broadTrunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.4, 2.8, 6), trunkMat, broadList.length);
      this.broadFoliage = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.15, 1), broadMat, broadList.length);

      broadTrunkMesh.castShadow = true;
      this.broadFoliage.castShadow = true;
      this.broadFoliage.receiveShadow = true;

      const broadPalette = [0x22301b, 0x2a3820, 0x303d23, 0x1d2917];
      broadList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.35 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        broadTrunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 3.7 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.1, t.scale * 0.88, t.scale * 1.05);
        dummy.updateMatrix();
        this.broadFoliage.setMatrixAt(idx, dummy.matrix);

        color.setHex(broadPalette[idx % broadPalette.length]);
        this.broadFoliage.setColorAt(idx, color);
      });
      this.broadFoliage.instanceColor.needsUpdate = true;
      scene.add(broadTrunkMesh, this.broadFoliage);

      const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0.02, flatShading: true });
      const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.25, 0), rockMat, rockList.length);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;

      const rockPalette = [0x454b4d, 0x393e40, 0x4f5250, 0x303536];
      rockList.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + r.sy * 0.4, r.z);
        dummy.rotation.set(rng() * 0.5, r.rotY, rng() * 0.5);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(idx, dummy.matrix);

        color.setHex(rockPalette[idx % rockPalette.length]);
        rockMesh.setColorAt(idx, color);
      });
      rockMesh.instanceColor.needsUpdate = true;
      scene.add(rockMesh);
    }
  };

  Game.PropsBuilder = PropsBuilder;
})(window);
