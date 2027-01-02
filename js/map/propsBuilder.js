(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const PropsBuilder = {
    pineFoliage1: null,
    pineFoliage2: null,
    broadFoliage: null,
    materials: null,

    propsGroup: null,

    init: function () {
      this.initMaterials();
      this.rebuildForMap();
    },

    disposePropsGroup: function () {
      const scene = Game.Engine.scene;
      if (!this.propsGroup) return;
      const disposedGeos = new Set();
      const disposedMats = new Set();
      this.propsGroup.traverse(child => {
        if (child.geometry && !disposedGeos.has(child.geometry)) {
          disposedGeos.add(child.geometry);
          child.geometry.dispose();
        }
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach(m => {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              // Giữ lại vật liệu dùng chung trong this.materials
              let isShared = false;
              for (const k in this.materials) {
                if (this.materials[k] === m) { isShared = true; break; }
              }
              if (!isShared) {
                if (m.map) m.map.dispose();
                m.dispose();
              }
            }
          });
        }
      });
      scene.remove(this.propsGroup);
      this.propsGroup = null;
    },

    rebuildForMap: function () {
      const scene = Game.Engine.scene;
      this.disposePropsGroup();
      this.propsGroup = new THREE.Group();
      scene.add(this.propsGroup);

      if (Game.MathUtils && Game.MathUtils.resetMapSeed) {
        Game.MathUtils.resetMapSeed(Game.SimState && Game.SimState.mapId);
      }

      Game.MapData.OBSTACLES.length = 0;
      Game.MapData.FOREST_POINTS.length = 0;
      if (Game.MapData.BATTLE_SMOKE_SITES) Game.MapData.BATTLE_SMOKE_SITES.length = 0;

      // Tạm chuyển scene.add của PropsBuilder vào propsGroup để dễ dọn sạch khi đổi bản đồ
      const origAdd = scene.add.bind(scene);
      const grp = this.propsGroup;
      scene.add = function () {
        for (let i = 0; i < arguments.length; i++) grp.add(arguments[i]);
      };

      try {
        this.buildBridges();
        const curMap = (Game.SimState && Game.SimState.mapId) || "desert_front";
        if (curMap === "desert_front") {
          this.buildDesertSettlements();
          this.buildDesertBattlefieldRuins();
          this.buildDesertPalmsAndRocks();
        } else if (curMap === "frozen_front") {
          this.buildFrozenSettlementsAndTrenches();
          this.buildFrozenForestAndRocks();
        } else {
          this.buildBuildings();
          this.buildBattlefieldRuinsAndWrecks();
          this.buildForestAndRocks();
        }
      } finally {
        scene.add = origAdd;
      }

      if (Game.TerrainBuilder && Game.TerrainBuilder.rebuildAtmosphere) {
        Game.TerrainBuilder.rebuildAtmosphere();
      }
    },

    // G9: 4 kiểu kiến trúc sa mạc Trung Đông / Bắc Phi chi tiết (sân trong, cầu thang ngoài, mái che chợ, tháp canh)
    createDesertCompound: function (x, z, rotY, archetype, variant) {
      const isTower = archetype === 3;
      const floors = (archetype === 1) ? 2 : 1;
      const hw = isTower ? 3.8 : (floors > 1 ? 6.0 : 5.0);
      const hd = isTower ? 3.8 : (floors > 1 ? 5.2 : 4.6);
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.2, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const sandWallMat = variant === 1 ? M.sandWall1 : (variant === 2 ? M.sandWall2 : M.sandWall0);
      const trimMat = M.sandTrim;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const foundation = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, baseDepth, hd * 2), trimMat);
      foundation.position.y = -baseDepth / 2 + 0.05;
      foundation.receiveShadow = true;
      g.add(foundation);

      if (isTower) {
        // Kiểu 4: Tháp quan sát / Tháp canh sa mạc nhiều tầng
        const baseRoom = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 5.6), sandWallMat);
        baseRoom.position.y = 2.1;
        baseRoom.castShadow = true; baseRoom.receiveShadow = true;
        g.add(baseRoom);

        const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 6.2, 3.4), sandWallMat);
        shaft.position.y = 7.1;
        shaft.castShadow = true;
        g.add(shaft);

        const crown = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.0, 4.0), trimMat);
        crown.position.y = 10.6;
        crown.castShadow = true;
        g.add(crown);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.metalRoof);
        dome.position.y = 11.0;
        dome.castShadow = true;
        g.add(dome);

        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.0, 6), M.metalDark);
        antenna.position.set(1.2, 12.2, 1.2);
        g.add(antenna);

        [-1, 1].forEach(side => {
          const slit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.2, 0.2), M.glassWindow);
          slit.position.set(side * 0.7, 8.6, 1.72);
          g.add(slit);
        });
      } else {
        // Tường bao sân trong kèm cổng mở
        const wallH = 1.75;
        const wBack = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.96, wallH, 0.36), sandWallMat);
        wBack.position.set(0, wallH / 2, -hd + 0.22);
        wBack.castShadow = true;
        const wLeft = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallH, hd * 1.92), sandWallMat);
        wLeft.position.set(-hw + 0.22, wallH / 2, 0);
        wLeft.castShadow = true;
        const wRight = wLeft.clone();
        wRight.position.x = hw - 0.22;
        const wFrontL = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.62, wallH, 0.36), sandWallMat);
        wFrontL.position.set(-hw * 0.66, wallH / 2, hd - 0.22);
        const wFrontR = wFrontL.clone();
        wFrontR.position.x = hw * 0.66;
        g.add(wBack, wLeft, wRight, wFrontL, wFrontR);

        // Khối nhà chính 1 tầng hoặc 2 tầng mái bằng
        const hMain = floors > 1 ? 6.5 : 3.5;
        const bodyW = hw * 1.36;
        const bodyD = hd * 1.24;
        const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, hMain, bodyD), sandWallMat);
        body.position.set(-0.45, hMain / 2, -0.55);
        body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        // Tường chắn mái (parapet) có khe thoát nước
        const pH = 0.62;
        const pFront = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, pH, 0.28), trimMat);
        pFront.position.set(-0.45, hMain + pH / 2, -0.55 + bodyD / 2);
        const pBack = pFront.clone(); pBack.position.z = -0.55 - bodyD / 2;
        const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.28, pH, bodyD), trimMat);
        pLeft.position.set(-0.45 - bodyW / 2, hMain + pH / 2, -0.55);
        const pRight = pLeft.clone(); pRight.position.x = -0.45 + bodyW / 2;
        g.add(pFront, pBack, pLeft, pRight);

        // Chi tiết sân thượng phong phú: bồn nước, cục điều hòa, đĩa vệ tinh, thùng hàng
        const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.45, 10), M.metalDark);
        waterTank.position.set(bodyW * 0.24, hMain + 0.75, -0.9);
        waterTank.castShadow = true;
        g.add(waterTank);

        const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.95), M.concreteWall);
        acUnit.position.set(-bodyW * 0.24, hMain + 0.39, -0.2);
        acUnit.castShadow = true;
        g.add(acUnit);

        const dishStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6), M.metalDark);
        dishStem.position.set(-bodyW * 0.32, hMain + 0.45, -1.6);
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.14, 0.22, 10), M.concreteWall);
        dish.position.set(-bodyW * 0.32, hMain + 0.95, -1.6);
        dish.rotation.x = 0.65;
        g.add(dishStem, dish);

        // Bảng màu bạt che sân trong & thảm vắt tường kiểu thị trấn sa mạc Defilade
        const tarpPalette = [M.canopyFabric, M.canopyBlue, M.canopyOchre, M.canopyCrimson, M.canopyOlive];
        const primaryTarp = tarpPalette[(variant * 2 + archetype) % tarpPalette.length];
        const accentTarp  = tarpPalette[(variant * 2 + archetype + 2) % tarpPalette.length];

        if (archetype === 1) {
          // Kiểu 2: Nhà 2 tầng có ban công + mái bạt che nắng sân thượng + cầu thang ngoài
          const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 1.4), trimMat);
          balcony.position.set(0.4, 3.35, -0.55 + bodyD / 2 + 0.65);
          balcony.castShadow = true;
          const balRail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 0.18), trimMat);
          balRail.position.set(0.4, 3.82, -0.55 + bodyD / 2 + 1.28);
          g.add(balcony, balRail);

          // Bạt màu căng che sân thượng góc nhìn từ trên cao cực nổi bật
          const roofTarp = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.62, 0.10, bodyD * 0.56), primaryTarp);
          roofTarp.position.set(0.65, hMain + 1.95, -0.15);
          roofTarp.rotation.x = 0.10;
          roofTarp.castShadow = true;
          g.add(roofTarp);
          [[0.65 - bodyW * 0.28, -0.15 - bodyD * 0.24], [0.65 + bodyW * 0.28, -0.15 - bodyD * 0.24],
           [0.65 - bodyW * 0.28, -0.15 + bodyD * 0.24], [0.65 + bodyW * 0.28, -0.15 + bodyD * 0.24]].forEach(pt => {
            const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.95, 5), M.woodDark);
            pPole.position.set(pt[0], hMain + 0.98, pt[1]);
            g.add(pPole);
          });

          const stair = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 4.2), trimMat);
          stair.position.set(bodyW * 0.5 + 0.15, 1.8, -0.4);
          stair.rotation.x = -0.58;
          stair.castShadow = true;
          g.add(stair);
        } else if (archetype === 2) {
          // Kiểu 3: Tiệm chợ / kho sân trong với 2 tấm bạt màu sặc sỡ căng chéo + thùng hàng & phuy dầu
          const awning = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, 0.12, 2.55), primaryTarp);
          awning.position.set(-0.45, 2.75, -0.55 + bodyD / 2 + 1.25);
          awning.rotation.x = 0.20;
          awning.castShadow = true;
          g.add(awning);

          // Bạt phụ căng ngang góc sân trong
          const sideTarp = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.10, 2.85), accentTarp);
          sideTarp.position.set(hw - 1.45, 2.42, 0.85);
          sideTarp.rotation.z = -0.16;
          sideTarp.castShadow = true;
          g.add(sideTarp);

          [-2.4, 1.5].forEach(px => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.48, 6), M.woodDark);
            pole.position.set(px, 1.24, -0.55 + bodyD / 2 + 2.25);
            g.add(pole);
          });

          const crate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.15), M.woodFence);
          crate.position.set(2.2, 0.5, 2.4);
          crate.castShadow = true;
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 8), M.metalRust);
          drum.position.set(3.2, 0.55, 2.0);
          drum.castShadow = true;
          g.add(crate, drum);
        } else {
          // Kiểu 1: Nhà đất sân trong có bạt che nắng màu + thảm phơi trên bờ tường mái + thang gỗ
          const shade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.3), primaryTarp);
          shade.position.set(-0.35, 2.68, -0.55 + bodyD / 2 + 1.15);
          shade.rotation.x = 0.16;
          shade.castShadow = true;
          g.add(shade);

          [-1.8, 1.1].forEach(px => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.45, 6), M.woodDark);
            pole.position.set(px, 1.22, -0.55 + bodyD / 2 + 2.15);
            g.add(pole);
          });

          // Thảm màu vắt qua bờ tường sân thượng
          const rug = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 0.14), accentTarp);
          rug.position.set(1.1, hMain + 0.18, -0.55 + bodyD / 2 + 0.16);
          g.add(rug);
        }

        // Thang gỗ dựa tường & chum/thùng trong sân trong
        const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.55, hMain * 0.92, 0.12), M.woodDark);
        ladder.position.set(-0.45 + bodyW / 2 + 0.24, hMain * 0.46, -0.8);
        ladder.rotation.z = -0.22;
        g.add(ladder);

        // Cửa gỗ & cửa sổ sâu chống nắng
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.25, 0.22), M.woodDark);
        door.position.set(-0.45, 1.12, -0.55 + bodyD / 2 + 0.05);
        g.add(door);

        [-2.0, 1.3].forEach(wx => {
          const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.98, 0.18), M.glassWindow);
          win1.position.set(wx, 2.1, -0.55 + bodyD / 2 + 0.05);
          g.add(win1);
          if (floors > 1) {
            const win2 = win1.clone();
            win2.position.y = 4.9;
            g.add(win2);
          }
        });
      }

      this.addGroundContactAO(g, hw * 2.38, hd * 2.38);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Khu dân cư sa mạc" });
    },

    // G9: Công sự bao cát & rào chắn quân sự phòng thủ gần đầu cầu (cho cả 2 bản đồ)
    createSandbagBunker: function (x, z, rotY) {
      const h = Game.MapData.getTerrainHeight(x, z);
      if (h < Game.CONFIG.WATER_LEVEL + 1.0 || Game.MapData.isOnBridge(x, z)) return;
      const M = this.materials;
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      g.position.set(x, h, z);
      g.rotation.y = rotY;

      // Hàng bao cát hình chữ U
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 0.85), M.sandbag);
      frontWall.position.set(0, 0.58, 1.4);
      frontWall.castShadow = true; frontWall.receiveShadow = true;
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 3.2), M.sandbag);
      sideL.position.set(-2.0, 0.52, 0.1);
      sideL.castShadow = true;
      const sideR = sideL.clone(); sideR.position.x = 2.0;

      // Mái ngụy trang trên 4 cọc
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 3.0), M.canopyFabric);
      roof.position.set(0, 2.35, 0.2);
      roof.castShadow = true;
      [[-1.9, -1.1], [1.9, -1.1], [-1.9, 1.4], [1.9, 1.4]].forEach(p => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.35, 6), M.woodDark);
        post.position.set(p[0], 1.18, p[1]);
        g.add(post);
      });

      g.add(frontWall, sideL, sideR, roof);
      this.addGroundContactAO(g, 6.2, 4.8);
      scene.add(g);
    },

    // G9-CP2: Nhà sa mạc bỏ hoang / sập một phần để quân ẩn nấp & phục kích (tường vỡ, mái thủng, bao cát, đống gạch)
    createAbandonedDesertHouse: function (x, z, rotY, style) {
      const hw = style === 1 ? 6.2 : 5.2;
      const hd = style === 1 ? 5.2 : 4.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.4, (elev.maxH - elev.minH) + 1.2);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const wallMat = style === 1 ? M.sandWall2 : M.sandWall1;
      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      // Móng đất sâu bám kín sườn đồi cát
      const foundation = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, baseDepth, hd * 2), M.sandTrim);
      foundation.position.y = -baseDepth / 2 + 0.06;
      foundation.receiveShadow = true;
      g.add(foundation);

      // Các bức tường đổ nát cao thấp khác nhau tạo chỗ ẩn nấp chiến thuật
      const backW = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.65, 3.8, 0.48), wallMat);
      backW.position.set(-0.3, 1.9, -hd * 0.65);
      backW.castShadow = true; backW.receiveShadow = true;

      const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.1, hd * 1.35), wallMat);
      leftW.position.set(-hw * 0.78, 1.55, 0);
      leftW.castShadow = true;

      const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.65, hd * 1.15), wallMat);
      rightW.position.set(hw * 0.75, 0.82, -0.35);
      rightW.castShadow = true;

      const frontBrokenL = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.68, 2.3, 0.46), wallMat);
      frontBrokenL.position.set(-hw * 0.45, 1.15, hd * 0.62);
      frontBrokenL.castShadow = true;

      g.add(backW, leftW, rightW, frontBrokenL);

      // Mái sập nghiêng + dầm gỗ cháy lộ ra
      const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.15, 0.28, hd * 0.85), M.sandTrim);
      roofSlab.position.set(-hw * 0.22, 3.0, -hd * 0.18);
      roofSlab.rotation.set(0.24, 0.08, -0.32);
      roofSlab.castShadow = true;
      g.add(roofSlab);

      for (let b = 0; b < 3; b++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.25, 0.16, 0.18), M.woodDark);
        beam.position.set(-0.2, 3.35 - b * 0.18, -hd * 0.45 + b * 1.25);
        beam.rotation.z = -0.14 - b * 0.06;
        g.add(beam);
      }

      // Đống gạch cát vỡ & bao cát cũ rải quanh tường
      for (let i = 0; i < 9; i++) {
        const chunk = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.30, 0),
          i % 2 === 0 ? M.sandTrim : M.rubbleMat
        );
        const a = (i / 9) * Math.PI * 2;
        const d = 1.4 + (i % 3) * 1.25;
        chunk.position.set(Math.cos(a) * d, 0.32, Math.sin(a) * d);
        chunk.scale.set(1.3, 0.58, 1.1);
        chunk.castShadow = true;
        g.add(chunk);
      }

      if (style === 1) {
        // Phiên bản kho/tiền đồn bỏ hoang có tường chắn bao cát & thùng phuy rỉ
        const sb = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 0.8), M.sandbag);
        sb.position.set(1.5, 0.5, hd * 0.72);
        sb.castShadow = true;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 8), M.metalRust);
        drum.position.set(2.8, 0.55, 0.8);
        drum.castShadow = true;
        g.add(sb, drum);
      }

      this.addGroundContactAO(g, hw * 2.36, hd * 2.36);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Nhà bỏ hoang sa mạc" });
    },

    // G9-CP2: Cụm thị trấn / khu nhà bỏ hoang có hành lang kẹp giữa để ẩn nấp & đánh du kích
    createDesertRuinVillage: function (cx, cz, seedOffset) {
      const offsets = [
        [-22, -16, 0.15, "abandoned", 0],
        [  6, -18, 1.62, "compound",  1],
        [ 28, -10, -0.3, "abandoned", 1],
        [-20,  14, 3.05, "compound",  2],
        [ 10,  16, 2.85, "abandoned", 0],
        [ 32,  18, 0.45, "tower",     3]
      ];
      offsets.forEach((o, idx) => {
        const px = cx + o[0];
        const pz = cz + o[1];
        const rot = o[2] + (seedOffset || 0) * 0.2;
        if (o[3] === "abandoned") {
          this.createAbandonedDesertHouse(px, pz, rot, o[4]);
        } else {
          this.createDesertCompound(px, pz, rot, o[4], (idx + (seedOffset || 0)) % 3);
        }
      });
    },

    buildDesertSettlements: function () {
      // 1. Thị trấn bỏ hoang trung tâm (gần khu vực giao tranh chính, rất nhiều tường & nhà ẩn nấp)
      this.createDesertRuinVillage(115, -75, 0);
      this.createAbandonedDesertHouse(76, -110, 0.8, 1);
      this.createAbandonedDesertHouse(165, -45, -0.6, 0);

      // 2. Khu dân cư đổ nát sườn Tây (gần Cầu Ốc Đảo Trung Tâm)
      this.createDesertRuinVillage(-255, 45, 1);
      this.createAbandonedDesertHouse(-195, 95, 1.2, 1);
      this.createAbandonedDesertHouse(-215, -18, -0.5, 0);

      // 3. Làng sa mạc bỏ hoang phía Nam-Tây (điểm ẩn nấp bên sườn căn cứ Nam)
      this.createDesertRuinVillage(-45, 295, 2);
      this.createWarehouse(-15, 255, 0.12);

      // 4. Cụm tiền đồn & kho bỏ hoang phía Bắc-Đông (điểm ẩn nấp bên sườn căn cứ Bắc)
      this.createDesertRuinVillage(65, -315, 3);
      this.createWarehouse(115, -285, 1.55);

      // 5. Khu kho hậu cần & nhà bỏ hoang sườn Đông (gần Cầu Đông)
      this.createDesertRuinVillage(375, 85, 1);
      this.createAbandonedDesertHouse(245, 135, 0.35, 1);
      this.createAbandonedDesertHouse(235, -175, 2.2, 0);

      // 6. Các nhà hoang lẻ rải dọc đường hành quân để bộ binh/trinh sát phục kích
      this.createAbandonedDesertHouse(-35, 125, 0.4, 1);
      this.createAbandonedDesertHouse(25, -195, -0.9, 0);
      this.createAbandonedDesertHouse(-320, -180, 1.4, 1);
      this.createAbandonedDesertHouse(265, 290, 2.7, 0);

      // 7. Trạm kiểm soát & công sự bao cát canh gác 2 cây cầu sa mạc mới (-120 & +310)
      const b0 = Game.MapData.BRIDGES[0];
      const b1 = Game.MapData.BRIDGES[1];
      if (b0) {
        this.createCheckpoint(b0.x + 26, b0.z + 44, 0.0);
        this.createCheckpoint(b0.x - 26, b0.z - 44, 3.14);
        this.createSandbagBunker(b0.x - 20, b0.z + 38, 0.2);
        this.createSandbagBunker(b0.x + 20, b0.z - 38, -2.9);
      }
      if (b1) {
        this.createCheckpoint(b1.x - 26, b1.z + 44, 0.0);
        this.createCheckpoint(b1.x + 26, b1.z - 44, 3.14);
        this.createSandbagBunker(b1.x + 20, b1.z + 38, -0.2);
        this.createSandbagBunker(b1.x - 20, b1.z - 38, 2.9);
      }
    },

    // Tạo tàu lá cọ uốn cong tự nhiên với gân lá chữ V & đuôi lá rủ xuống (không dùng hộp vuông phẳng!)
    createCurvedFrondGeometry: function () {
      const segs = 6;
      const len = 3.9;
      const positions = [];
      const indices = [];

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const z = t * len;
        // Đường cong vồng lên nhẹ ở gốc rồi rủ cong xuống ở ngọn
        const y = Math.sin(t * Math.PI * 0.88) * 0.55 - t * t * 1.35;
        // Bề rộng tàu lá thuôn nhọn ở hai đầu
        const halfW = (i === 0 ? 0.14 : Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.62 + 0.04);
        const droop = halfW * 0.34;
        // 3 đỉnh mỗi lát cắt: mép trái rủ, sống lá giữa cao, mép phải rủ
        positions.push(-halfW, y - droop, z);
        positions.push(0, y + 0.05, z);
        positions.push(halfW, y - droop, z);
      }

      for (let i = 0; i < segs; i++) {
        const row = i * 3;
        const next = (i + 1) * 3;
        // Nửa trái
        indices.push(row, next, row + 1);
        indices.push(row + 1, next, next + 1);
        // Nửa phải
        indices.push(row + 1, next + 1, row + 2);
        indices.push(row + 2, next + 1, next + 2);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    },

    // Tạo tảng đá xói mòn tự nhiên (nhiều mặt phân tầng, không tròn đều như bóng đồ chơi)
    createLayeredRockGeometry: function () {
      const geo = new THREE.IcosahedronGeometry(1.25, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const strata = Math.sin(vy * 4.5 + vx * 1.8) * 0.16;
        const ridge = 0.84 + 0.22 * Math.sin(ang * 3.0 + vy * 2.5) + strata;
        vx *= ridge;
        vz *= ridge * 0.92;
        if (vy < -0.3) vy *= 0.65;
        else vy *= (0.85 + 0.2 * Math.cos(ang * 2.0));
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();
      return geo;
    },

    // Tạo tầng tán lá thông răng cưa tự nhiên (thay cho hình nón trơn nhựa)
    createIrregularPineConeGeo: function (radius, height, radialSegs) {
      const segs = radialSegs || 10;
      const geo = new THREE.ConeGeometry(radius, height, segs, 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.15) {
          const ang = Math.atan2(vz, vx);
          const notch = 0.78 + 0.26 * Math.abs(Math.sin(ang * 3.5 + vy * 1.7));
          vx *= notch;
          vz *= notch;
          vy += (Math.sin(ang * 5.0) * 0.16);
          pos.setXYZ(i, vx, vy, vz);
        }
      }
      geo.computeVertexNormals();
      return geo;
    },

    // Tạo tán lá cây lá rộng bất đối xứng nhiều cụm cành
    createOrganicCanopyGeo: function () {
      const geo = new THREE.IcosahedronGeometry(2.05, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const lobe = 0.84 + 0.24 * Math.sin(vx * 2.2 + 0.7) * Math.cos(vz * 2.1 - vy * 1.3);
        vx *= lobe * 1.08;
        vz *= lobe * 1.04;
        vy *= (vy > 0 ? 0.78 : 0.62) * lobe;
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();
      return geo;
    },

    // G9: Cây cọ sa mạc 3D thật (thân đốt cong + tàu lá uốn cong tự nhiên + lá khô rủ), bụi cỏ khô & đá sa thạch xói mòn
    buildDesertPalmsAndRocks: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;
      const scene = Game.Engine.scene;

      const palmList = [];
      const bushList = [];
      const rockList = [];

      for (let i = 0; i < 650; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 80);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 80);
        const h = MapData.getTerrainHeight(x, z);
        if (h < CONFIG.WATER_LEVEL + 1.0 || h > 13.0) continue;
        if (MapData.getRoadDistance(x, z) < 9.5 || MapData.isOnBridge(x, z)) continue;

        const distRiver = Math.abs(z - MapData.getRiverCenterZ(x));
        if (distRiver > 125 && rng() > 0.20) continue;

        let blocked = false;
        for (let j = 0; j < MapData.OBSTACLES.length; j++) {
          const ob = MapData.OBSTACLES[j];
          if (Math.abs(x - ob.x) < ob.hw + 7.5 && Math.abs(z - ob.z) < ob.hd + 7.5) { blocked = true; break; }
        }
        if (blocked) continue;

        const scale = 0.85 + rng() * 0.65;
        palmList.push({ x: x, y: h - 0.15, z: z, scale: scale, rotY: rng() * Math.PI * 2, lean: 0.06 + rng() * 0.10 });
        if (Math.abs(x) < 680 && Math.abs(z) < 680) {
          MapData.FOREST_POINTS.push({ x: x, z: z });
        }
      }

      // Bụi cỏ khô thấp rải rác trên sa mạc & bờ ốc đảo
      for (let i = 0; i < 480; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 90);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 90);
        const h = MapData.getTerrainHeight(x, z);
        if (h < CONFIG.WATER_LEVEL + 0.65 || h > 14.0) continue;
        if (MapData.getRoadDistance(x, z) < 7.5 || MapData.isOnBridge(x, z)) continue;
        bushList.push({ x: x, y: h - 0.1, z: z, scale: 0.65 + rng() * 0.85, rotY: rng() * Math.PI * 2, nearWater: Math.abs(z - MapData.getRiverCenterZ(x)) < 36 });
      }

      for (let i = 0; i < 560; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 70);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 70);
        const h = MapData.getTerrainHeight(x, z);
        if (MapData.getRoadDistance(x, z) < 8.5 || MapData.isOnBridge(x, z)) continue;
        if (h < CONFIG.WATER_LEVEL + 0.15) continue;
        rockList.push({ x: x, y: h - 0.35, z: z, sx: 1.3 + rng() * 3.4, sy: 0.75 + rng() * 2.2, sz: 1.3 + rng() * 3.1, rotY: rng() * Math.PI * 2 });
      }

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      // Cây cọ sa mạc thực tế: thân cây có mấu vỏ + chóp bẹ lá + 9 tàu lá cọ uốn cong (6 lá trên xanh oliu + 3 lá dưới rủ khô)
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x614b36, roughness: 0.96, metalness: 0.01 });
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x4d3c2b, roughness: 0.95 });
      const frondMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.01, side: THREE.DoubleSide });

      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.38, 6.8, 7, 3);
      const tPos = trunkGeo.attributes.position;
      for (let vi = 0; vi < tPos.count; vi++) {
        const vy = tPos.getY(vi);
        const normY = (vy + 3.4) / 6.8;
        // Độ cong tự nhiên của thân cọ + khấc bẹ nhẹ
        const bend = Math.pow(normY, 1.5) * 0.65;
        const rib = 1.0 + 0.08 * Math.sin(normY * 22.0);
        tPos.setX(vi, tPos.getX(vi) * rib + bend);
        tPos.setZ(vi, tPos.getZ(vi) * rib);
      }
      trunkGeo.computeVertexNormals();

      const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, palmList.length);
      const crownBulbMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.45, 0), crownMat, palmList.length);
      const frondGeo = this.createCurvedFrondGeometry();
      const frondMesh = new THREE.InstancedMesh(frondGeo, frondMat, palmList.length * 9);
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      frondMesh.castShadow = true;
      frondMesh.receiveShadow = true;

      const palmColors = [0x475e31, 0x526b39, 0x3f542b, 0x5c6e3d];
      const dryColors  = [0x7a6b42, 0x6b5e39];
      let fIdx = 0;
      palmList.forEach((p, idx) => {
        dummy.position.set(p.x, p.y + 3.3 * p.scale, p.z);
        dummy.rotation.set(0, p.rotY, p.lean * 0.4);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(idx, dummy.matrix);

        // Tính đỉnh thân cong sau khi xoay p.rotY
        const localTopX = 0.65 * p.scale + Math.sin(-p.lean * 0.4) * 3.3 * p.scale;
        const topX = p.x + Math.cos(p.rotY) * localTopX;
        const topZ = p.z - Math.sin(p.rotY) * localTopX;
        const topY = p.y + 6.55 * p.scale;

        dummy.position.set(topX, topY - 0.15 * p.scale, topZ);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale * 1.1, p.scale);
        dummy.updateMatrix();
        crownBulbMesh.setMatrixAt(idx, dummy.matrix);

        // 6 tàu lá xanh tầng trên + 3 tàu lá rủ tầng dưới
        for (let k = 0; k < 9; k++) {
          const isLower = k >= 6;
          const a = p.rotY + (isLower ? ((k - 6) / 3) * Math.PI * 2 + 0.52 : (k / 6) * Math.PI * 2);
          dummy.position.set(topX, topY - (isLower ? 0.25 : 0.0) * p.scale, topZ);
          dummy.rotation.set(isLower ? 0.42 : (-0.18 + (k % 2) * 0.16), a, 0);
          const fScale = p.scale * (isLower ? 0.88 : (0.94 + (k % 2) * 0.16));
          dummy.scale.set(fScale, fScale, fScale);
          dummy.updateMatrix();
          frondMesh.setMatrixAt(fIdx, dummy.matrix);
          color.setHex(isLower ? dryColors[(idx + k) % dryColors.length] : palmColors[(idx + k) % palmColors.length]);
          frondMesh.setColorAt(fIdx, color);
          fIdx++;
        }
      });
      if (frondMesh.instanceColor) frondMesh.instanceColor.needsUpdate = true;
      scene.add(trunkMesh, crownBulbMesh, frondMesh);

      // Bụi cỏ khô & lau sậy bờ ốc đảo
      const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
      const bushMesh = new THREE.InstancedMesh(this.createOrganicCanopyGeo(), bushMat, bushList.length);
      bushMesh.castShadow = true;
      bushMesh.receiveShadow = true;
      const desertBushPalette = [0x6e6840, 0x7b7047, 0x5c5b38, 0x82744a];
      const oasisReedPalette  = [0x465d30, 0x526b36, 0x5f733e];
      bushList.forEach((b, idx) => {
        dummy.position.set(b.x, b.y + 0.28 * b.scale, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.scale * 0.56, b.scale * 0.34, b.scale * 0.52);
        dummy.updateMatrix();
        bushMesh.setMatrixAt(idx, dummy.matrix);
        const pal = b.nearWater ? oasisReedPalette : desertBushPalette;
        color.setHex(pal[idx % pal.length]);
        bushMesh.setColorAt(idx, color);
      });
      if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
      scene.add(bushMesh);

      // Đá sa thạch xói mòn nhiều tầng tự nhiên
      const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.02, flatShading: true });
      const rockMesh = new THREE.InstancedMesh(this.createLayeredRockGeometry(), rockMat, rockList.length);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;
      const desertRockPalette = [0x8f714e, 0x7b5f40, 0x9b7c58, 0x695035];
      rockList.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + r.sy * 0.36, r.z);
        dummy.rotation.set(rng() * 0.25, r.rotY, rng() * 0.25);
        dummy.scale.set(r.sx, r.sy * 0.85, r.sz);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(idx, dummy.matrix);
        color.setHex(desertRockPalette[idx % desertRockPalette.length]);
        rockMesh.setColorAt(idx, color);
      });
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      scene.add(rockMesh);
    },

    createArchBumpTexture: function (isBrick) {
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#888888";
      ctx.fillRect(0, 0, 128, 128);
      if (isBrick) {
        ctx.strokeStyle = "#505050";
        ctx.lineWidth = 2;
        for (let y = 0; y < 128; y += 16) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
          const off = (y % 32 === 0) ? 0 : 16;
          for (let x = off; x < 128; x += 32) {
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 16); ctx.stroke();
          }
        }
      }
      for (let i = 0; i < 420; i++) {
        const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * 128;
        const y = (Math.cos(i * 45.164) * 0.5 + 0.5) * 128;
        const shade = (i % 2 === 0) ? 165 : 95;
        ctx.fillStyle = "rgba(" + shade + "," + shade + "," + shade + ",0.35)";
        ctx.fillRect(x, y, 3, 3);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      return tex;
    },

    addGroundContactAO: function (group, w, d) {
      if (!Game.ModelFactory || !Game.ModelFactory.addContactShadow) return;
      Game.ModelFactory.addContactShadow(group, w, d, 0.08);
    },

    initMaterials: function () {
      const plasterBump = this.createArchBumpTexture(false);
      const brickBump = this.createArchBumpTexture(true);
      this.materials = {
        concreteBase: new THREE.MeshStandardMaterial({ color: 0x464844, bumpMap: plasterBump, bumpScale: 0.18, roughness: 0.96, metalness: 0.02 }),
        concreteWall: new THREE.MeshStandardMaterial({ color: 0x62625a, bumpMap: brickBump, bumpScale: 0.14, roughness: 0.93, metalness: 0.02 }),
        plasterWarm:  new THREE.MeshStandardMaterial({ color: 0x73695a, bumpMap: plasterBump, bumpScale: 0.16, roughness: 0.94, metalness: 0.01 }),
        plasterCool:  new THREE.MeshStandardMaterial({ color: 0x5f6460, bumpMap: plasterBump, bumpScale: 0.16, roughness: 0.94, metalness: 0.01 }),
        sandWall0:    new THREE.MeshStandardMaterial({ color: 0xbfa174, bumpMap: plasterBump, bumpScale: 0.24, roughness: 0.96, metalness: 0.02 }),
        sandWall1:    new THREE.MeshStandardMaterial({ color: 0xb08d60, bumpMap: brickBump, bumpScale: 0.22, roughness: 0.96, metalness: 0.02 }),
        sandWall2:    new THREE.MeshStandardMaterial({ color: 0xa17d52, bumpMap: plasterBump, bumpScale: 0.24, roughness: 0.96, metalness: 0.02 }),
        sandTrim:     new THREE.MeshStandardMaterial({ color: 0x876a47, bumpMap: plasterBump, bumpScale: 0.20, roughness: 0.96, metalness: 0.02 }),
        sandbag:      new THREE.MeshStandardMaterial({ color: 0x8f7d5b, bumpMap: plasterBump, bumpScale: 0.24, roughness: 0.97, metalness: 0.01 }),
        canopyFabric:  new THREE.MeshStandardMaterial({ color: 0x965436, roughness: 0.93, metalness: 0.01, side: THREE.DoubleSide }),
        canopyBlue:    new THREE.MeshStandardMaterial({ color: 0x3b5a6e, roughness: 0.93, metalness: 0.01, side: THREE.DoubleSide }),
        canopyOchre:   new THREE.MeshStandardMaterial({ color: 0xa68548, roughness: 0.93, metalness: 0.01, side: THREE.DoubleSide }),
        canopyCrimson: new THREE.MeshStandardMaterial({ color: 0x7a3c32, roughness: 0.93, metalness: 0.01, side: THREE.DoubleSide }),
        canopyOlive:   new THREE.MeshStandardMaterial({ color: 0x5d6647, roughness: 0.94, metalness: 0.01, side: THREE.DoubleSide }),
        snowCap:       new THREE.MeshStandardMaterial({ color: 0xdbe4ec, bumpMap: plasterBump, bumpScale: 0.14, roughness: 0.89, metalness: 0.02 }),
        winterTimber:  new THREE.MeshStandardMaterial({ color: 0x453629, bumpMap: brickBump, bumpScale: 0.18, roughness: 0.95, metalness: 0.02 }),
        winterConcrete:new THREE.MeshStandardMaterial({ color: 0x626b73, bumpMap: plasterBump, bumpScale: 0.20, roughness: 0.95, metalness: 0.03 }),
        trenchEarth:   new THREE.MeshStandardMaterial({ color: 0x423a33, bumpMap: plasterBump, bumpScale: 0.24, roughness: 0.97, metalness: 0.02 }),
        trenchTimber:  new THREE.MeshStandardMaterial({ color: 0x544230, roughness: 0.95, metalness: 0.01 }),
        warmWindow:    new THREE.MeshStandardMaterial({ color: 0xd9af5b, emissive: 0x5c3b10, roughness: 0.35, metalness: 0.10 }),
        barbedSteel:   new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.62, metalness: 0.62 }),
        asphalt:      new THREE.MeshStandardMaterial({ color: 0x2f3131, bumpMap: plasterBump, bumpScale: 0.12, roughness: 0.96, metalness: 0.03 }),
        yardPaving:   new THREE.MeshStandardMaterial({ color: 0x525048, bumpMap: brickBump, bumpScale: 0.14, roughness: 0.95, metalness: 0.02 }),
        roofTile:     new THREE.MeshStandardMaterial({ color: 0x4e3328, bumpMap: brickBump, bumpScale: 0.20, roughness: 0.88, metalness: 0.04 }),
        roofSlate:    new THREE.MeshStandardMaterial({ color: 0x383d40, bumpMap: brickBump, bumpScale: 0.16, roughness: 0.86, metalness: 0.08 }),
        metalRoof:    new THREE.MeshStandardMaterial({ color: 0x3d4646, bumpMap: brickBump, bumpScale: 0.15, roughness: 0.65, metalness: 0.45 }),
        metalDark:    new THREE.MeshStandardMaterial({ color: 0x2a2f30, roughness: 0.56, metalness: 0.55 }),
        metalRust:    new THREE.MeshStandardMaterial({ color: 0x5c4234, bumpMap: plasterBump, bumpScale: 0.18, roughness: 0.82, metalness: 0.30 }),
        burntSteel:   new THREE.MeshStandardMaterial({ color: 0x252422, roughness: 0.88, metalness: 0.35 }),
        rubbleMat:    new THREE.MeshStandardMaterial({ color: 0x5c5850, roughness: 0.97, metalness: 0.02, flatShading: true }),
        woodDark:     new THREE.MeshStandardMaterial({ color: 0x403022, roughness: 0.92, metalness: 0.02 }),
        woodFence:    new THREE.MeshStandardMaterial({ color: 0x544232, roughness: 0.93, metalness: 0.01 }),
        glassWindow:  new THREE.MeshStandardMaterial({ color: 0x1a2830, roughness: 0.14, metalness: 0.72 }),
        stripePaint:  new THREE.MeshStandardMaterial({ color: 0x999070, roughness: 0.88, metalness: 0.02 })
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
      const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
      const isDesert = mapId === "desert_front";
      const isFrozen = mapId === "frozen_front";

      const group = new THREE.Group();
      group.position.set(b.x, 0, b.z);

      const deckMat = isFrozen ? M.winterConcrete : M.asphalt;
      const curbMat = isDesert ? M.sandTrim : (isFrozen ? M.winterConcrete : M.concreteWall);
      const trussMat = isDesert ? M.metalRust : (isFrozen ? M.barbedSteel : M.metalDark);
      const abutmentMat = isDesert ? M.sandTrim : M.concreteBase;

      // Mặt cầu đường xe chạy chịu lực
      const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.78, b.length), deckMat);
      deck.position.y = b.deckY;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Bản dầm thép đỡ gầm cầu
      const girder = new THREE.Mesh(new THREE.BoxGeometry(b.width - 1.6, 0.75, b.length - 2.0), trussMat);
      girder.position.y = b.deckY - 0.65;
      girder.castShadow = true;
      group.add(girder);

      // Bó vỉa bê tông, giàn khung thép cầu quân sự Bailey/Warren & lan can hai bên
      const trussH = 2.45;
      [-1, 1].forEach(side => {
        const edgeX = side * (b.width / 2 - 0.5);
        const railX = side * (b.width / 2 - 0.25);

        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.08, b.length), curbMat);
        curb.position.set(edgeX, b.deckY + 0.28, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        group.add(curb);

        // Thanh dầm trên & giữa của giàn thép hai bên thành cầu (tạo silhouette cầu quân sự rất sắc nét)
        const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, b.length - 4.0), trussMat);
        topChord.position.set(railX, b.deckY + trussH, 0);
        topChord.castShadow = true;
        group.add(topChord);

        const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, b.length - 1.0), M.metalDark);
        midRail.position.set(railX, b.deckY + 1.32, 0);
        group.add(midRail);

        // Các trụ đứng + thanh chéo chữ X / Warren dọc thân cầu
        const stepZ = 7.2;
        for (let z = -b.length / 2 + 2.5; z <= b.length / 2 - 2.5; z += stepZ) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.30, trussH - 0.1, 0.30), trussMat);
          post.position.set(railX, b.deckY + trussH * 0.5 + 0.15, z);
          post.castShadow = true;
          group.add(post);

          if (z + stepZ <= b.length / 2 - 2.0) {
            const diagLen = Math.hypot(stepZ, trussH - 0.5);
            const diag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, diagLen), trussMat);
            diag.position.set(railX, b.deckY + trussH * 0.52 + 0.15, z + stepZ * 0.5);
            diag.rotation.x = Math.atan2(trussH - 0.5, stepZ) * ((Math.round(z) % 2 === 0) ? 1 : -1);
            diag.castShadow = true;
            group.add(diag);
          }
        }

        // Tuyết đọng dọc mép lan can trên bản đồ Tuyết / Bụi bao cát ở hai đầu cầu
        if (isFrozen) {
          const snowCurb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, b.length - 2.0), M.snowCap);
          snowCurb.position.set(edgeX, b.deckY + 0.88, 0);
          snowCurb.receiveShadow = true;
          group.add(snowCurb);
        }
      });

      // Vạch kẻ đường mờ chiến thuật trên mặt cầu
      for (let z = -b.length / 2 + 4.0; z <= b.length / 2 - 4.0; z += 6.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 2.5), M.stripePaint);
        dash.position.set(0, b.deckY + 0.41, z);
        group.add(dash);
      }

      // Trụ cầu bê tông nặng cắm xuống đáy sông (kèm mũi rẽ nước trên map Tuyết)
      [-14, -4.8, 4.8, 14].forEach(zPos => {
        [-4.2, 4.2].forEach(xPos => {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 8.4, 8), abutmentMat);
          pillar.position.set(xPos, b.deckY - 4.2, zPos);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          group.add(pillar);
        });
      });

      // Mố cầu bê tông, tường cánh xòe hai bên & chốt bao cát đầu cầu
      [-1, 1].forEach(end => {
        const endZ = end * (b.length / 2);
        const abutment = new THREE.Mesh(new THREE.BoxGeometry(b.width + 2.4, 4.2, 4.2), abutmentMat);
        abutment.position.set(0, b.deckY - 1.9, endZ + end * 1.4);
        abutment.castShadow = true;
        abutment.receiveShadow = true;
        group.add(abutment);

        const ramp = new THREE.Mesh(new THREE.BoxGeometry(b.width - 0.6, 0.55, 5.4), deckMat);
        ramp.position.set(0, b.deckY - 0.20, endZ + end * 2.5);
        ramp.rotation.x = end * 0.07;
        ramp.receiveShadow = true;
        group.add(ramp);

        [-1, 1].forEach(side => {
          const wingWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 5.8), abutmentMat);
          wingWall.position.set(side * (b.width * 0.5 + 1.2), b.deckY - 0.4, endZ + end * 3.0);
          wingWall.rotation.y = side * end * -0.28;
          wingWall.castShadow = true;
          wingWall.receiveShadow = true;
          group.add(wingWall);

          const sbCorner = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.1), M.sandbag);
          sbCorner.position.set(side * (b.width * 0.5 - 1.4), b.deckY + 0.72, endZ + end * 1.6);
          sbCorner.castShadow = true;
          group.add(sbCorner);
        });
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

      this.addGroundContactAO(g, 11.2, 10.4);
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

      this.addGroundContactAO(g, 13.0, 11.2);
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

      this.addGroundContactAO(g, 15.6, 11.4);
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

      this.addGroundContactAO(g, 7.6, 6.8);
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

      this.addGroundContactAO(g, 9.8, 8.6);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Công trình đổ nát" });
    },

    // 2. Xác xe bị hư hỏng 3D (cháy xém, tháp pháo lệch, vệt cháy đất + đăng ký vị trí khói đúng bản đồ)
    createWreckedVehicle: function (x, z, rotY, hasFire, smokeScale) {
      const MapData = Game.MapData;
      const h = MapData.getTerrainHeight(x, z);
      if (h < Game.CONFIG.WATER_LEVEL + 1.2 || MapData.isOnBridge(x, z)) return false;
      if (MapData.getRoadDistance(x, z) < 5.5) return false;
      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        if (Math.abs(x - ob.x) < ob.hw + 3.5 && Math.abs(z - ob.z) < ob.hd + 3.5) return false;
      }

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
      if (hasFire !== undefined && MapData.BATTLE_SMOKE_SITES) {
        MapData.BATTLE_SMOKE_SITES.push({ x: x, z: z, scale: smokeScale || 1.05, hasFire: !!hasFire });
      }
      return true;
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

    buildDesertBattlefieldRuins: function () {
      // Xác xe cháy chiến trường sa mạc (kiểm tra vị trí khô ráo ngoài sông & ngoài nhà)
      this.createWreckedVehicle(-62, 138, 0.65, true, 1.1);
      this.createWreckedVehicle(165, -18, -0.85, true, 1.05);
      this.createWreckedVehicle(-195, -62, 1.2, true, 1.15);
      this.createWreckedVehicle(28, -165, 2.4, true, 1.0);
      this.createWreckedVehicle(218, 56, 1.8, false, 1.05);
      this.createWreckedVehicle(-22, 68, -0.4, false, 0.95);

      // Hố đạn pháo rải rác dọc các tuyến tiến công sa mạc
      this.createRoadDamage(-58, 128);
      this.createRoadDamage(88, 72);
      this.createRoadDamage(-148, -98);
      this.createRoadDamage(46, -135);
    },

    buildBattlefieldRuinsAndWrecks: function () {
      // Đặt xác xe gần các điểm cháy & tuyến giao tranh thực tế của Thung Lũng Sông Xanh
      this.createWreckedVehicle(-78, 88, 0.65, true, 1.15);
      this.createWreckedVehicle(112, -62, -0.85, true, 1.05);
      this.createWreckedVehicle(-195, -72, 1.2, true, 1.20);
      this.createWreckedVehicle(25, -165, 2.4, true, 1.0);
      this.createWreckedVehicle(-12, 68, -0.4, false, 1.0);
      this.createWreckedVehicle(95, 118, 1.8, false, 1.05);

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

      // 6. Các trạm kiểm soát giao thông & công sự bao cát canh gác chính xác 2 cây cầu Đông & Tây
      const b0 = Game.MapData.BRIDGES[0];
      const b1 = Game.MapData.BRIDGES[1];
      if (b0) {
        this.createCheckpoint(b0.x + 24, b0.z + 44, 0.0);
        this.createCheckpoint(b0.x - 24, b0.z - 44, 3.14);
        this.createSandbagBunker(b0.x - 19, b0.z + 39, 0.25);
        this.createSandbagBunker(b0.x + 19, b0.z - 39, -2.9);
      }
      if (b1) {
        this.createCheckpoint(b1.x - 24, b1.z + 44, 0.0);
        this.createCheckpoint(b1.x + 24, b1.z - 44, 3.14);
        this.createSandbagBunker(b1.x + 19, b1.z + 39, -0.25);
        this.createSandbagBunker(b1.x - 19, b1.z - 39, 2.9);
      }
    },

    // ==================== G14: CÔNG TRÌNH, CHIẾN HÀO & RỪNG THÔNG TUYẾT CHO BẢN ĐỒ MẶT TRẬN TUYẾT ====================

    // Đoạn chiến hào mùa đông 3D tối ưu cho Android: gộp các thanh gỗ, bờ tuyết & bao cát để giảm mạnh draw calls
    createTrenchSegment: function (x, z, rotY, length, hedgehogsOut) {
      const MapData = Game.MapData;
      const len = length || 20;
      const h = MapData.getTerrainHeight(x, z);
      if (h < Game.CONFIG.WATER_LEVEL + 1.5 || h > 11.5) return;
      if (MapData.isOnBridge(x, z) || MapData.getRoadDistance(x, z) < 11.5) return;
      if (Math.abs(z - MapData.getRiverCenterZ(x)) < MapData.getRiverHalfWidth(x) + 14) return;

      const M = this.materials;
      const scene = Game.Engine.scene;
      const g = new THREE.Group();
      g.position.set(x, h, z);
      g.rotation.y = rotY;

      // Rãnh bùn đất tối + dải ván gỗ lót chân liên tục
      const floor = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 2.5), M.trenchEarth);
      floor.position.set(0, 0.08, 0);
      floor.receiveShadow = true;
      const duckStrip = new THREE.Mesh(new THREE.BoxGeometry(len - 1.2, 0.08, 1.25), M.trenchTimber);
      duckStrip.position.set(0, 0.22, 0);
      g.add(floor, duckStrip);

      // 2 bờ đất đắp hai bên chiến hào có vách gỗ & tuyết đọng bên trên
      [-1.75, 1.75].forEach((bz, sideIdx) => {
        const berm = new THREE.Mesh(new THREE.BoxGeometry(len + 1.0, 1.15, 1.45), M.trenchEarth);
        berm.position.set(0, 0.56, bz);
        berm.castShadow = true; berm.receiveShadow = true;
        const snowTop = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.24, 1.25), M.snowCap);
        snowTop.position.set(0, 1.20, bz + (sideIdx === 0 ? -0.08 : 0.08));
        snowTop.receiveShadow = true;
        g.add(berm, snowTop);
      });

      // Dải bao cát phòng thủ liên tục mép trước chiến hào
      const sb = new THREE.Mesh(new THREE.BoxGeometry(len * 0.82, 0.62, 0.85), M.sandbag);
      sb.position.set(0, 1.36, 1.55);
      sb.castShadow = true;
      g.add(sb);

      // Ghi nhận vị trí nhím Séc chống tăng để vẽ gộp bằng InstancedMesh (1 draw call cho toàn bản đồ!)
      if (hedgehogsOut) {
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        for (let hx = -len * 0.36; hx <= len * 0.36; hx += 6.4) {
          const wx = x + hx * cosR + 4.1 * sinR;
          const wz = z - hx * sinR + 4.1 * cosR;
          const wy = MapData.getTerrainHeight(wx, wz);
          hedgehogsOut.push({ x: wx, y: wy + 0.68, z: wz, rotY: rotY });
        }
      }

      this.addGroundContactAO(g, len + 3.0, 7.6);
      scene.add(g);
    },

    // Lô cốt bê tông cốt thép phủ tuyết canh giữ đầu cầu & tuyến chiến hào
    createWinterBunker: function (x, z, rotY) {
      const hw = 4.0, hd = 3.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.3, (elev.maxH - elev.minH) + 1.0);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const found = new THREE.Mesh(new THREE.BoxGeometry(7.6, baseDepth, 6.8), M.winterConcrete);
      found.position.y = -baseDepth / 2 + 0.06;
      found.receiveShadow = true;
      g.add(found);

      // Thân boong-ke bát giác kiên cố + khe châu mai tối
      const pillbox = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 2.7, 8), M.winterConcrete);
      pillbox.position.y = 1.4;
      pillbox.castShadow = true; pillbox.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.45, 0.65, 8), M.snowCap);
      roof.position.y = 2.95;
      roof.castShadow = true; roof.receiveShadow = true;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 0.45), M.metalDark);
      slit.position.set(0, 1.85, 3.22);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.1, 8), M.metalDark);
      vent.position.set(-0.9, 3.5, -0.6);
      g.add(pillbox, roof, slit, vent);

      // Vòng bao cát che chân lô cốt
      [-2.1, 2.1].forEach(sx => {
        const sb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 0.9), M.sandbag);
        sb.position.set(sx, 0.48, 3.35);
        sb.castShadow = true;
        g.add(sb);
      });

      this.addGroundContactAO(g, 9.6, 8.8);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Lô cốt mùa đông" });
    },

    // Nhà gỗ vùng tuyết mái dốc phủ tuyết dày + cửa sổ ánh vàng ấm áp
    createWinterCabin: function (x, z, rotY, variant) {
      const hw = 4.6, hd = 4.2;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.3, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const found = new THREE.Mesh(new THREE.BoxGeometry(8.6, baseDepth, 7.6), M.concreteBase);
      found.position.y = -baseDepth / 2 + 0.06;
      found.receiveShadow = true;
      g.add(found);

      const wallMat = variant === 1 ? M.winterConcrete : M.winterTimber;
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.3, 5.0), wallMat);
      body.position.set(0, 1.7, 0);
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);

      // Mái chữ A dốc phủ tuyết trắng dày (nhận nắng & đổ bóng cực rõ)
      const roofGeo = new THREE.ConeGeometry(4.8, 2.7, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roofBase = new THREE.Mesh(roofGeo, M.roofSlate);
      roofBase.scale.set(1.18, 1.0, 0.96);
      roofBase.position.set(0, 4.55, 0);
      roofBase.castShadow = true;
      const roofSnow = new THREE.Mesh(roofGeo, M.snowCap);
      roofSnow.scale.set(1.22, 0.96, 1.0);
      roofSnow.position.set(0, 4.76, 0);
      roofSnow.castShadow = true; roofSnow.receiveShadow = true;
      g.add(roofBase, roofSnow);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.1, 0.75), M.concreteBase);
      chimney.position.set(1.85, 5.1, -0.9);
      chimney.castShadow = true;
      g.add(chimney);

      // Cửa gỗ & 2 cửa sổ ánh vàng ấm tạo điểm nhấn giữa nền tuyết lạnh
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.2), M.woodDark);
      door.position.set(0, 1.05, 2.52);
      g.add(door);
      [-1.9, 1.9].forEach(wx => {
        const wF = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 0.18), M.warmWindow);
        wF.position.set(wx, 1.85, 2.52);
        const wB = wF.clone(); wB.position.z = -2.52;
        g.add(wF, wB);
      });

      this.addGroundContactAO(g, 11.2, 10.2);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Nhà gỗ vùng tuyết" });
    },

    // Kho tiếp vận mùa đông mái vòm phủ tuyết trắng
    createWinterWarehouse: function (x, z, rotY) {
      const hw = 6.6, hd = 4.6;
      const site = this.findValidBuildingSite(x, z, hw, hd);
      if (!site) return;

      const elev = this.getFootprintElevations(site.x, site.z, hw, hd);
      const baseDepth = Math.max(1.4, (elev.maxH - elev.minH) + 1.1);
      const M = this.materials;
      const scene = Game.Engine.scene;

      const g = new THREE.Group();
      g.position.set(site.x, elev.maxH, site.z);
      g.rotation.y = rotY;

      const found = new THREE.Mesh(new THREE.BoxGeometry(13.0, baseDepth, 9.0), M.winterConcrete);
      found.position.y = -baseDepth / 2 + 0.06;
      found.receiveShadow = true;
      g.add(found);

      const body = new THREE.Mesh(new THREE.BoxGeometry(11.0, 4.1, 6.4), M.winterConcrete);
      body.position.set(0, 2.2, -0.2);
      body.castShadow = true; body.receiveShadow = true;
      const snowRoof = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 11.5, 12, 1, false, 0, Math.PI), M.snowCap);
      snowRoof.rotation.z = Math.PI / 2;
      snowRoof.scale.set(0.46, 1, 1);
      snowRoof.position.set(0, 4.35, -0.2);
      snowRoof.castShadow = true; snowRoof.receiveShadow = true;
      g.add(body, snowRoof);

      [-2.8, 2.8].forEach(dx => {
        const gate = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.9, 0.2), M.metalDark);
        gate.position.set(dx, 1.65, 3.02);
        g.add(gate);
      });

      this.addGroundContactAO(g, 15.6, 11.4);
      scene.add(g);
      Game.MapData.OBSTACLES.push({ x: site.x, z: site.z, hw: hw, hd: hd, label: "Kho hậu cần mùa đông" });
    },

    buildFrozenSettlementsAndTrenches: function () {
      const MapData = Game.MapData;
      const bridges = MapData.BRIDGES;

      // 1. Hệ thống chiến hào phòng thủ zigzag & lô cốt dọc 2 bờ sông băng (né sạch mặt cầu và trục đường!)
      const hedgehogPts = [];
      const trenchXSlots = [-455, -270, -75, 105, 305, 480];
      trenchXSlots.forEach((tx, idx) => {
        const rz = MapData.getRiverCenterZ(tx);
        const angleSlope = -0.32 + ((idx % 2 === 0) ? 0.14 : -0.14);
        // Tuyến chiến hào bờ Nam (phe ta) & bờ Bắc (phe địch)
        this.createTrenchSegment(tx, rz + 62, angleSlope, 22, hedgehogPts);
        this.createTrenchSegment(tx, rz - 62, angleSlope + Math.PI, 22, hedgehogPts);
        // Tuyến chiến hào dự bị sâu hơn gần đường tiếp vận
        if (idx % 2 === 1) {
          this.createTrenchSegment(tx + 26, rz + 120, angleSlope - 0.12, 18, hedgehogPts);
          this.createTrenchSegment(tx - 26, rz - 120, angleSlope + Math.PI + 0.12, 18, hedgehogPts);
        }
      });

      // Vẽ toàn bộ nhím Séc chống tăng bằng InstancedMesh (3 draw calls thay vì hàng trăm draw calls!)
      if (hedgehogPts.length > 0) {
        const barGeo = new THREE.BoxGeometry(0.18, 1.85, 0.18);
        const hMesh1 = new THREE.InstancedMesh(barGeo, this.materials.barbedSteel, hedgehogPts.length);
        const hMesh2 = new THREE.InstancedMesh(barGeo, this.materials.barbedSteel, hedgehogPts.length);
        const hMesh3 = new THREE.InstancedMesh(barGeo, this.materials.barbedSteel, hedgehogPts.length);
        hMesh1.castShadow = hMesh2.castShadow = hMesh3.castShadow = true;
        const dummyH = new THREE.Object3D();
        hedgehogPts.forEach((hp, hi) => {
          dummyH.position.set(hp.x, hp.y, hp.z);
          dummyH.rotation.set(0.62, hp.rotY, 0.62); dummyH.updateMatrix(); hMesh1.setMatrixAt(hi, dummyH.matrix);
          dummyH.rotation.set(-0.62, hp.rotY, 0.62); dummyH.updateMatrix(); hMesh2.setMatrixAt(hi, dummyH.matrix);
          dummyH.rotation.set(0, hp.rotY + 0.62, -0.62); dummyH.updateMatrix(); hMesh3.setMatrixAt(hi, dummyH.matrix);
        });
        Game.Engine.scene.add(hMesh1, hMesh2, hMesh3);
      }

      // 2. Lô cốt bê tông tuyết canh giữ cả 3 cây cầu chiến lược (Tây, Trung Tâm, Đông)
      bridges.forEach(b => {
        this.createWinterBunker(b.x - 24, b.z + 44, 0.25);
        this.createWinterBunker(b.x + 24, b.z - 44, Math.PI - 0.25);
        this.createSandbagBunker(b.x + 22, b.z + 40, -0.2);
        this.createSandbagBunker(b.x - 22, b.z - 40, Math.PI + 0.2);
      });

      // 3. Làng gỗ mùa đông & cụm kho quân sự tại 4 cứ điểm quanh chiến trường
      // Cứ điểm Tây Nam (gần hành lang cầu Tây)
      this.createWinterWarehouse(-425, 165, 0.10);
      this.createWinterCabin(-395, 198, 0.35, 0);
      this.createWinterCabin(-448, 212, -0.25, 1);
      this.createWinterCabin(-315, 220, 1.45, 0);

      // Cứ điểm Trung Tâm Bắc (gần cầu Trung Tâm)
      this.createWinterWarehouse(-45, -180, 0.08);
      this.createWinterCabin(72, -165, -0.22, 1);
      this.createWinterCabin(92, -195, 0.40, 0);
      this.createWinterCabin(-78, -210, 2.85, 0);

      // Cứ điểm Trung Tâm Nam
      this.createWinterCabin(-55, 245, 0.2, 0);
      this.createWinterCabin(82, 265, -0.35, 1);
      this.createWinterWarehouse(110, 228, 1.55);

      // Cứ điểm Đông Bắc (gần hành lang cầu Đông)
      this.createWinterWarehouse(430, -145, 0.05);
      this.createWinterCabin(455, -110, -0.3, 0);
      this.createWinterCabin(325, -135, 0.5, 1);
      this.createWinterCabin(445, -185, 2.9, 0);

      // Các xác xe tăng cháy xém rải rác tại vùng giao tranh trung tâm (tăng không khí mặt trận & đồng bộ khói lửa)
      this.createWreckedVehicle(-42, 92, 0.72, true, 1.1);
      this.createWreckedVehicle(68, -64, -1.1, true, 1.05);
      this.createWreckedVehicle(-312, -88, 1.4, true, 1.15);
      this.createWreckedVehicle(336, 185, -0.65, false, 1.0);
      this.createRoadDamage(44, 62);
      this.createRoadDamage(-18, -42);
    },

    // Rừng thông Bắc Âu phủ tuyết trắng tự nhiên (3 tầng tán răng cưa bất đối xứng + tảng đá băng phiến phân tầng)
    buildFrozenForestAndRocks: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const rng = Game.MathUtils.rng;
      const valueNoise = Game.MathUtils.valueNoise;
      const scene = Game.Engine.scene;

      const pineList = [];
      const rockList = [];

      for (let i = 0; i < 2400; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const h = MapData.getTerrainHeight(x, z);

        if (h < CONFIG.WATER_LEVEL + 1.2 || h > 20.0) continue;
        if (MapData.getRoadDistance(x, z) < 9.5 || MapData.isOnBridge(x, z)) continue;
        if (Math.abs(z - MapData.getRiverCenterZ(x)) < MapData.getRiverHalfWidth(x) + 12) continue;

        const pd = MapData.ZONES.playerDeploy;
        if (Math.abs(x - pd.x) < pd.w / 2 + 12 && Math.abs(z - pd.z) < pd.h / 2 + 12) continue;
        const ed = MapData.ZONES.enemyDeploy;
        if (Math.abs(x - ed.x) < ed.w / 2 + 12 && Math.abs(z - ed.z) < ed.h / 2 + 12) continue;

        let blocked = false;
        for (let j = 0; j < MapData.OBSTACLES.length; j++) {
          const ob = MapData.OBSTACLES[j];
          if (Math.abs(x - ob.x) < ob.hw + 7.0 && Math.abs(z - ob.z) < ob.hd + 7.0) { blocked = true; break; }
        }
        if (blocked) continue;
        if (MapData.getTerrainSlope(x, z) > 0.48) continue;

        const density = valueNoise(x * 0.011 - 6.3, z * 0.011 + 8.9);
        if (density < 0.46 && Math.abs(x) < 420 && Math.abs(z) < 420) continue;

        pineList.push({ x: x, y: h - 0.16, z: z, scale: 0.90 + rng() * 0.78, rotY: rng() * Math.PI * 2 });
        if (Math.abs(x) < 680 && Math.abs(z) < 680) {
          MapData.FOREST_POINTS.push({ x: x, z: z });
        }
      }

      for (let i = 0; i < 620; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const h = MapData.getTerrainHeight(x, z);
        if (MapData.getRoadDistance(x, z) < 8.5 || MapData.isOnBridge(x, z)) continue;
        if (h < CONFIG.WATER_LEVEL + 0.15) continue;
        const slope = MapData.getTerrainSlope(x, z);
        if (slope < 0.16 && h < 8.5 && rng() > 0.25) continue;
        rockList.push({ x: x, y: h - 0.35, z: z, sx: 1.3 + rng() * 3.2, sy: 0.8 + rng() * 2.3, sz: 1.3 + rng() * 3.0, rotY: rng() * Math.PI * 2 });
      }

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x33271e, roughness: 0.97 });
      const spruceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: false });
      const snowPineMat = new THREE.MeshStandardMaterial({ color: 0xdbe5ee, roughness: 0.89, flatShading: false });

      const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.38, 2.8, 6), trunkMat, pineList.length);
      const tier1Mesh = new THREE.InstancedMesh(this.createIrregularPineConeGeo(2.35, 3.3, 11), spruceMat, pineList.length);
      const tier2Mesh = new THREE.InstancedMesh(this.createIrregularPineConeGeo(1.80, 2.9, 11), spruceMat, pineList.length);
      const snowCapMesh = new THREE.InstancedMesh(this.createIrregularPineConeGeo(1.22, 2.3, 10), snowPineMat, pineList.length);

      trunkMesh.castShadow = true;
      tier1Mesh.castShadow = true; tier1Mesh.receiveShadow = true;
      tier2Mesh.castShadow = true; tier2Mesh.receiveShadow = true;
      snowCapMesh.castShadow = true; snowCapMesh.receiveShadow = true;

      const sprucePalette = [0x1c2e26, 0x22362d, 0x172720, 0x273c33];
      pineList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.25 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 3.0 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + 0.4, 0);
        dummy.updateMatrix();
        tier1Mesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 4.7 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + 1.2, 0);
        dummy.updateMatrix();
        tier2Mesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 6.15 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + 2.0, 0);
        dummy.updateMatrix();
        snowCapMesh.setMatrixAt(idx, dummy.matrix);

        color.setHex(sprucePalette[idx % sprucePalette.length]);
        tier1Mesh.setColorAt(idx, color);
        color.offsetHSL(0, 0, 0.02);
        tier2Mesh.setColorAt(idx, color);
      });
      if (tier1Mesh.instanceColor) tier1Mesh.instanceColor.needsUpdate = true;
      if (tier2Mesh.instanceColor) tier2Mesh.instanceColor.needsUpdate = true;
      scene.add(trunkMesh, tier1Mesh, tier2Mesh, snowCapMesh);

      const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true });
      const rockMesh = new THREE.InstancedMesh(this.createLayeredRockGeometry(), rockMat, rockList.length);
      rockMesh.castShadow = true; rockMesh.receiveShadow = true;
      const glacialPalette = [0x4b555f, 0x39424b, 0x646f7a, 0x7e8c98];
      rockList.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + r.sy * 0.36, r.z);
        dummy.rotation.set(rng() * 0.3, r.rotY, rng() * 0.3);
        dummy.scale.set(r.sx, r.sy * 0.85, r.sz);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(idx, dummy.matrix);
        color.setHex(glacialPalette[idx % glacialPalette.length]);
        rockMesh.setColorAt(idx, color);
      });
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      scene.add(rockMesh);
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

      for (let i = 0; i < 3400; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 50);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 50);
        const h = MapData.getTerrainHeight(x, z);

        if (h < CONFIG.WATER_LEVEL + 1.0 || h > 22.0) continue;
        if (MapData.getRoadDistance(x, z) < 8.5) continue;
        if (MapData.isOnBridge(x, z)) continue;

        const pd = MapData.ZONES.playerDeploy;
        if (Math.abs(x - pd.x) < pd.w / 2 + 8 && Math.abs(z - pd.z) < pd.h / 2 + 8) continue;
        const ed = MapData.ZONES.enemyDeploy;
        if (Math.abs(x - ed.x) < ed.w / 2 + 8 && Math.abs(z - ed.z) < ed.h / 2 + 8) continue;

        let blocked = false;
        for (let j = 0; j < MapData.OBSTACLES.length; j++) {
          const ob = MapData.OBSTACLES[j];
          if (Math.abs(x - ob.x) < ob.hw + 7.0 && Math.abs(z - ob.z) < ob.hd + 7.0) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const slope = MapData.getTerrainSlope(x, z);
        if (slope > 0.48) continue;

        const forestDensity = valueNoise(x * 0.011 + 11.4, z * 0.011 - 7.3);
        if (forestDensity < 0.45 && Math.abs(x) < 420 && Math.abs(z) < 420) continue;

        const scale = 0.85 + rng() * 0.78;
        const rotY = rng() * Math.PI * 2;
        const entry = { x: x, y: h - 0.18, z: z, scale: scale, rotY: rotY };

        if (Math.abs(x) < 680 && Math.abs(z) < 680) {
          MapData.FOREST_POINTS.push({ x: x, z: z });
        }

        if (h > 5.5 || rng() < 0.58) {
          pineList.push(entry);
        } else {
          broadList.push(entry);
        }
      }

      for (let i = 0; i < 640; i++) {
        const x = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const z = (rng() - 0.5) * (CONFIG.WORLD_SIZE - 60);
        const h = MapData.getTerrainHeight(x, z);
        const slope = MapData.getTerrainSlope(x, z);

        if (MapData.getRoadDistance(x, z) < 7.5 || MapData.isOnBridge(x, z)) continue;
        if (slope < 0.18 && h > CONFIG.WATER_LEVEL + 1.5 && h < 10) continue;
        if (h < CONFIG.WATER_LEVEL - 0.15) continue;

        const sx = 1.2 + rng() * 2.9;
        const sy = 0.8 + rng() * 2.1;
        const sz = 1.2 + rng() * 2.8;
        rockList.push({ x: x, y: h - 0.35, z: z, sx: sx, sy: sy, sz: sz, rotY: rng() * Math.PI * 2 });
      }

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2e231a, roughness: 0.97, metalness: 0.01 });
      const pineMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.01, flatShading: false });

      const pineTrunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.36, 2.7, 6), trunkMat, pineList.length);
      this.pineFoliage1 = new THREE.InstancedMesh(this.createIrregularPineConeGeo(2.20, 3.6, 11), pineMat, pineList.length);
      this.pineFoliage2 = new THREE.InstancedMesh(this.createIrregularPineConeGeo(1.55, 3.1, 11), pineMat, pineList.length);

      pineTrunkMesh.castShadow = true;
      this.pineFoliage1.castShadow = true;
      this.pineFoliage1.receiveShadow = true;
      this.pineFoliage2.castShadow = true;
      this.pineFoliage2.receiveShadow = true;

      const pinePalette = [0x1c2b18, 0x22331c, 0x182515, 0x293b21];
      pineList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.2 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        pineTrunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 3.4 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + 0.5, 0);
        dummy.updateMatrix();
        this.pineFoliage1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 5.35 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + 1.4, 0);
        dummy.updateMatrix();
        this.pineFoliage2.setMatrixAt(idx, dummy.matrix);

        color.setHex(pinePalette[idx % pinePalette.length]);
        this.pineFoliage1.setColorAt(idx, color);
        color.offsetHSL(0, 0, 0.025);
        this.pineFoliage2.setColorAt(idx, color);
      });
      if (this.pineFoliage1.instanceColor) this.pineFoliage1.instanceColor.needsUpdate = true;
      if (this.pineFoliage2.instanceColor) this.pineFoliage2.instanceColor.needsUpdate = true;
      scene.add(pineTrunkMesh, this.pineFoliage1, this.pineFoliage2);

      // Cây lá rộng đa cụm (2 khối tán lá lệch tự nhiên trên mỗi thân -> xóa hẳn hình dáng kẹo mút!)
      const broadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.01, flatShading: true });
      const broadTrunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.42, 2.9, 6), trunkMat, broadList.length);
      this.broadFoliage = new THREE.InstancedMesh(this.createOrganicCanopyGeo(), broadMat, broadList.length * 2);

      broadTrunkMesh.castShadow = true;
      this.broadFoliage.castShadow = true;
      this.broadFoliage.receiveShadow = true;

      const broadPalette = [0x2a3a20, 0x334426, 0x3b4929, 0x24331c, 0x454f2b];
      let bIdx = 0;
      broadList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 1.35 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        broadTrunkMesh.setMatrixAt(idx, dummy.matrix);

        // Cụm tán chính
        dummy.position.set(t.x, t.y + 3.65 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scale * 1.1, t.scale * 0.88, t.scale * 1.05);
        dummy.updateMatrix();
        this.broadFoliage.setMatrixAt(bIdx, dummy.matrix);
        color.setHex(broadPalette[idx % broadPalette.length]);
        this.broadFoliage.setColorAt(bIdx, color);
        bIdx++;

        // Cụm tán phụ lệch bên tạo dáng cây tự nhiên
        const ox = Math.cos(t.rotY) * 1.1 * t.scale;
        const oz = Math.sin(t.rotY) * 1.1 * t.scale;
        dummy.position.set(t.x + ox, t.y + 3.05 * t.scale, t.z + oz);
        dummy.rotation.set(0, t.rotY + 1.3, 0);
        dummy.scale.set(t.scale * 0.78, t.scale * 0.68, t.scale * 0.78);
        dummy.updateMatrix();
        this.broadFoliage.setMatrixAt(bIdx, dummy.matrix);
        color.offsetHSL(0, 0, 0.02);
        this.broadFoliage.setColorAt(bIdx, color);
        bIdx++;
      });
      if (this.broadFoliage.instanceColor) this.broadFoliage.instanceColor.needsUpdate = true;
      scene.add(broadTrunkMesh, this.broadFoliage);

      const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.02, flatShading: true });
      const rockMesh = new THREE.InstancedMesh(this.createLayeredRockGeometry(), rockMat, rockList.length);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;

      const rockPalette = [0x474c4e, 0x3a3f41, 0x525552, 0x313637];
      rockList.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + r.sy * 0.36, r.z);
        dummy.rotation.set(rng() * 0.35, r.rotY, rng() * 0.35);
        dummy.scale.set(r.sx, r.sy * 0.85, r.sz);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(idx, dummy.matrix);

        color.setHex(rockPalette[idx % rockPalette.length]);
        rockMesh.setColorAt(idx, color);
      });
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      scene.add(rockMesh);
    }
  };

  Game.PropsBuilder = PropsBuilder;
})(window);
