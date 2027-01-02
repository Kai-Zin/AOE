(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const ModelFactory = {
    mats: null,
    geos: null,

    init: function () {
      this.geos = {};
      this.initMaterials();
    },

    createMetalTexture: function (baseHex, accentHex, grimeHex, hasCamo) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext("2d");

      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);

      if (hasCamo) {
        ctx.fillStyle = accentHex;
        const patches = [
          [18, 22, 78, 44], [142, 16, 92, 52], [44, 118, 104, 56],
          [168, 134, 72, 62], [12, 198, 96, 48], [128, 206, 86, 40]
        ];
        patches.forEach(p => {
          ctx.beginPath();
          ctx.ellipse(p[0] + p[2] * 0.5, p[1] + p[3] * 0.5, p[2] * 0.55, p[3] * 0.45, 0.35, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.strokeStyle = "rgba(18, 20, 18, 0.34)";
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 248, 248);
      ctx.beginPath();
      ctx.moveTo(0, 128); ctx.lineTo(256, 128);
      ctx.moveTo(128, 0); ctx.lineTo(128, 256);
      ctx.stroke();

      ctx.fillStyle = grimeHex;
      for (let i = 0; i < 180; i++) {
        const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * 256;
        const y = (Math.cos(i * 45.164) * 0.5 + 0.5) * 256;
        const r = 1.2 + (i % 5) * 0.9;
        ctx.globalAlpha = 0.08 + (i % 3) * 0.04;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    },

    initMaterials: function () {
      const texArmorTan   = this.createMetalTexture("#7c7763", "#565947", "#3b352a", true);
      const texArmorSlate = this.createMetalTexture("#677075", "#4c5459", "#2f3336", true);
      const texArmorOlive = this.createMetalTexture("#586149", "#424a36", "#363328", true);
      const texAirHull    = this.createMetalTexture("#7c878f", "#5e6870", "#3a4045", false);
      const texConcrete   = this.createMetalTexture("#7a7a72", "#62625b", "#3d3d38", false);

      this.mats = {
        armorTan:    new THREE.MeshStandardMaterial({ map: texArmorTan, roughness: 0.72, metalness: 0.28 }),
        armorSlate:  new THREE.MeshStandardMaterial({ map: texArmorSlate, roughness: 0.68, metalness: 0.34 }),
        armorOlive:  new THREE.MeshStandardMaterial({ map: texArmorOlive, roughness: 0.76, metalness: 0.24 }),
        armorDark:   new THREE.MeshStandardMaterial({ color: 0x3b4039, roughness: 0.78, metalness: 0.32 }),
        gunmetal:    new THREE.MeshStandardMaterial({ color: 0x2c3033, roughness: 0.42, metalness: 0.76 }),
        hollowDark:  new THREE.MeshStandardMaterial({ color: 0x101212, roughness: 0.95, metalness: 0.1 }),
        steelLight:  new THREE.MeshStandardMaterial({ color: 0x7a8287, roughness: 0.45, metalness: 0.68 }),
        rubber:      new THREE.MeshStandardMaterial({ color: 0x1d1f1f, roughness: 0.94, metalness: 0.05 }),
        glass:       new THREE.MeshStandardMaterial({ color: 0x1c313d, roughness: 0.12, metalness: 0.82 }),
        canvas:      new THREE.MeshStandardMaterial({ color: 0x7a735b, roughness: 0.92, metalness: 0.02 }),
        concrete:    new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.95, metalness: 0.03 }),
        oilTank:     new THREE.MeshStandardMaterial({ color: 0x7d6d52, roughness: 0.56, metalness: 0.45 }),
        oilPool:     new THREE.MeshStandardMaterial({ color: 0x141717, roughness: 0.18, metalness: 0.55 }),
        airGray:     new THREE.MeshStandardMaterial({ map: texAirHull, roughness: 0.50, metalness: 0.44 }),
        airDark:     new THREE.MeshStandardMaterial({ color: 0x41494f, roughness: 0.48, metalness: 0.52 }),
        missileBody: new THREE.MeshStandardMaterial({ color: 0x6b7060, roughness: 0.58, metalness: 0.36 }),
        warhead:     new THREE.MeshStandardMaterial({ color: 0x873f2c, roughness: 0.54, metalness: 0.30 }),
        accentBlue:  new THREE.MeshStandardMaterial({ color: 0x4291c2, roughness: 0.55, metalness: 0.22 }),
        accentRed:   new THREE.MeshStandardMaterial({ color: 0xb84639, roughness: 0.55, metalness: 0.22 }),
        helmetEng:   new THREE.MeshStandardMaterial({ color: 0x9c8241, roughness: 0.65, metalness: 0.15 }),
        skinTone:    new THREE.MeshStandardMaterial({ color: 0xa68972, roughness: 0.85, metalness: 0.02 }),
        dustSkirt:   new THREE.MeshStandardMaterial({ color: 0x595243, roughness: 0.93, metalness: 0.06 }),
        wreckCharred: new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.92, metalness: 0.25 })
      };
    },

    createSlopedHull: function (profilePoints, width, mat, bevel) {
      const shape = new THREE.Shape();
      shape.moveTo(profilePoints[0][0], profilePoints[0][1]);
      for (let i = 1; i < profilePoints.length; i++) {
        shape.lineTo(profilePoints[i][0], profilePoints[i][1]);
      }
      shape.closePath();

      const bSize = bevel !== undefined ? bevel : 0.08;
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: bSize > 0,
        bevelThickness: bSize,
        bevelSize: bSize,
        bevelSegments: 2
      });
      geo.translate(0, 0, -width / 2);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },

    createSweptWing: function (spanHalf, rootChord, tipChord, sweepBack, thickness, mat) {
      const shape = new THREE.Shape();
      shape.moveTo(0, rootChord / 2);
      shape.lineTo(spanHalf, -sweepBack + tipChord / 2);
      shape.lineTo(spanHalf, -sweepBack - tipChord / 2);
      shape.lineTo(0, -rootChord / 2);
      shape.lineTo(-spanHalf, -sweepBack - tipChord / 2);
      shape.lineTo(-spanHalf, -sweepBack + tipChord / 2);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: true,
        bevelThickness: thickness * 0.35,
        bevelSize: 0.06,
        bevelSegments: 1
      });
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },

    // Đã xóa vòng tròn đen dưới chân đơn vị theo yêu cầu (chỉ dùng bóng đổ 3D thật của ánh sáng)
    addContactShadow: function () {},

    addAnchor: function (parent, x, y, z) {
      const a = new THREE.Object3D();
      a.position.set(x, y, z);
      parent.add(a);
      return a;
    },

    // Mô hình 3D Nhà chính (Command Center / HQ) cho người chơi và đối phương
    createHQModel: function (faction) {
      const M = this.mats;
      const g = new THREE.Group();
      const accent = faction === "enemy" ? M.accentRed : M.accentBlue;

      // Bệ móng bê tông kiên cố cắm sâu xuống đất
      const base = new THREE.Mesh(new THREE.BoxGeometry(19, 2.2, 16), M.concrete);
      base.position.y = -0.3;
      base.receiveShadow = true;
      g.add(base);

      // Khối chỉ huy chính vát cạnh
      const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(13.5, 4.6, 10.5), M.concrete);
      mainBlock.position.set(-1.2, 3.0, -0.5);
      mainBlock.castShadow = true;
      mainBlock.receiveShadow = true;
      g.add(mainBlock);

      // Tháp chỉ huy tầng 2 có kính quan sát
      const tower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.8), M.armorSlate);
      tower.position.set(-2.5, 6.8, -1.2);
      tower.castShadow = true;
      g.add(tower);

      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.95, 6.0), M.glass);
      glassBand.position.set(-2.5, 7.2, -1.2);
      g.add(glassBand);

      // Đĩa radar & cột liên lạc trên nóc
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 4.2, 8), M.gunmetal);
      mast.position.set(2.8, 7.2, -2.5);
      mast.castShadow = true;
      g.add(mast);

      const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.5, 0.65, 14), M.steelLight);
      dish.position.set(2.8, 9.4, -2.5);
      dish.rotation.x = 0.45;
      dish.castShadow = true;
      g.add(dish);

      // Sân đáp trực thăng / bãi tập kết phía trước
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.35, 16), M.armorDark);
      pad.position.set(5.4, 0.95, 3.2);
      pad.receiveShadow = true;
      g.add(pad);

      // Dải màu nhận diện phe (Xanh dương = Quân ta, Đỏ = Đối phương)
      const banner1 = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.65, 0.3), accent);
      banner1.position.set(-1.2, 5.1, 4.8);
      g.add(banner1);

      const banner2 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.55, 0.3), accent);
      banner2.position.set(-2.5, 8.2, 1.8);
      g.add(banner2);

      return g;
    },

    // Mô hình 3D Mỏ dầu (Giàn khoan + Hồ dầu thô + Bồn chứa)
    createOilFieldModel: function () {
      const M = this.mats;
      const g = new THREE.Group();

      // Vũng dầu thô đen bóng tự nhiên
      const pool = new THREE.Mesh(new THREE.CircleGeometry(5.2, 18), M.oilPool);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.14;
      g.add(pool);

      // Khung giàn khoan kim loại
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 4.2), M.concrete);
      base.position.y = 0.3;
      g.add(base);

      [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].forEach(p => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 8.2, 6), M.gunmetal);
        leg.position.set(p[0] * 0.72, 4.2, p[1] * 0.72);
        leg.rotation.z = p[0] > 0 ? 0.14 : -0.14;
        leg.rotation.x = p[1] > 0 ? -0.14 : 0.14;
        leg.castShadow = true;
        g.add(leg);
      });

      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1.6), M.oilTank);
      crown.position.y = 8.3;
      crown.castShadow = true;
      g.add(crown);

      // Bồn chứa dầu nhỏ bên cạnh
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 12), M.oilTank);
      tank.position.set(3.8, 1.3, 1.2);
      tank.castShadow = true;
      g.add(tank);

      return g;
    },


    // Giàn giáo công trường 3D khi đang thi công (G3)
    createConstructionScaffolding: function (radius) {
      const M = this.mats;
      const g = new THREE.Group();
      const s = radius * 1.45;
      const h = 4.2;

      const corners = [[-s / 2, -s / 2], [s / 2, -s / 2], [-s / 2, s / 2], [s / 2, s / 2]];
      corners.forEach(p => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, h, 6), M.gunmetal);
        post.position.set(p[0], h / 2, p[1]);
        g.add(post);
      });

      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(s, 0.18, 0.18), M.helmetEng);
      bar1.position.set(0, h, -s / 2);
      const bar2 = bar1.clone(); bar2.position.z = s / 2;
      const bar3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, s), M.helmetEng);
      bar3.position.set(-s / 2, h, 0);
      const bar4 = bar3.clone(); bar4.position.x = s / 2;
      g.add(bar1, bar2, bar3, bar4);

      return g;
    },

    // Dựng mô hình 3D phân biệt rõ cho 7 công trình quân sự mới (G3)
    createBuildingModel: function (typeId, faction) {
      if (typeId === "hq") return this.createHQModel(faction);
      const M = this.mats;
      const g = new THREE.Group();
      const accent = faction === "enemy" ? M.accentRed : M.accentBlue;

      switch (typeId) {
        case "barracks": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(13, 1.4, 11), M.concrete);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          const hall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.6, 7.5), M.armorOlive);
          hall.position.set(0, 2.2, -0.5);
          hall.castShadow = true;
          hall.receiveShadow = true;
          g.add(hall);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.5, 8.0), M.armorDark);
          roof.position.set(0, 4.2, -0.5);
          g.add(roof);
          const gate = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.5, 0.3), M.hollowDark);
          gate.position.set(0, 1.7, 3.3);
          g.add(gate);
          const band = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.45, 0.25), accent);
          band.position.set(0, 3.6, 3.35);
          g.add(band);
          break;
        }
        case "factory": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(16, 1.6, 14), M.concrete);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          const hangar = new THREE.Mesh(new THREE.BoxGeometry(13, 5.2, 10), M.armorSlate);
          hangar.position.set(0, 3.1, -0.8);
          hangar.castShadow = true;
          g.add(hangar);
          const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.4), M.hollowDark);
          door.position.set(0, 2.4, 4.25);
          g.add(door);
          const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.85, 7.5, 10), M.gunmetal);
          chimney.position.set(5.2, 4.2, -4.0);
          chimney.castShadow = true;
          g.add(chimney);
          const band = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.55, 0.3), accent);
          band.position.set(0, 5.2, 4.3);
          g.add(band);
          break;
        }
        case "airfield": {
          const runway = new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 14), M.armorDark);
          runway.position.y = -0.2;
          runway.receiveShadow = true;
          g.add(runway);
          const hangar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 8.5, 12, 1, false, 0, Math.PI), M.airGray);
          hangar.rotation.z = Math.PI / 2;
          hangar.position.set(-4.5, 0.4, -2.5);
          hangar.castShadow = true;
          g.add(hangar);
          const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.2, 3.2), M.concrete);
          tower.position.set(6.5, 4.0, -3.5);
          tower.castShadow = true;
          g.add(tower);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.3, 3.5), M.glass);
          glass.position.set(6.5, 6.8, -3.5);
          g.add(glass);
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 0.6), accent);
          stripe.position.set(0, 0.45, 3.8);
          g.add(stripe);
          break;
        }
        case "missile_center": {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.8, 1.6, 8), M.concrete);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 2.2, 14), M.armorDark);
          silo.position.set(0, 1.6, 0);
          silo.castShadow = true;
          g.add(silo);
          const tip = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.8, 12), M.warhead);
          tip.position.set(0, 4.2, 0);
          tip.castShadow = true;
          g.add(tip);
          const bunker = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.6, 3.8), M.concrete);
          bunker.position.set(-4.8, 1.8, 3.2);
          bunker.castShadow = true;
          g.add(bunker);
          const band = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 0.25), accent);
          band.position.set(-4.8, 2.8, 5.15);
          g.add(band);
          break;
        }
        case "aa_center": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(13, 1.4, 13), M.concrete);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.steelLight);
          dome.position.set(-2.2, 0.5, -1.5);
          dome.castShadow = true;
          g.add(dome);
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 6.2, 8), M.gunmetal);
          mast.position.set(3.2, 3.6, -2.0);
          mast.castShadow = true;
          g.add(mast);
          const dish = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.8, 0.4), M.airGray);
          dish.position.set(3.2, 6.8, -2.0);
          dish.castShadow = true;
          g.add(dish);
          const band = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 0.3), accent);
          band.position.set(0, 0.65, 6.5);
          g.add(band);
          break;
        }
        case "supply_depot": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.2, 10.5), M.concrete);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          [-3.0, 0, 3.0].forEach(tx => {
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4.2, 12), M.oilTank);
            tank.position.set(tx, 2.5, -1.5);
            tank.castShadow = true;
            g.add(tank);
          });
          const shed = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.4, 3.2), M.canvas);
          shed.position.set(0, 1.6, 2.6);
          shed.castShadow = true;
          g.add(shed);
          const band = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.4, 0.25), accent);
          band.position.set(0, 2.6, 4.25);
          g.add(band);
          break;
        }
        case "repair_bay": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.2, 12), M.armorDark);
          base.position.y = -0.2;
          base.receiveShadow = true;
          g.add(base);
          const gantry = new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, 2.4), M.helmetEng);
          gantry.position.set(0, 5.2, 0);
          gantry.castShadow = true;
          g.add(gantry);
          [-5.2, 5.2].forEach(px => {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 1.6), M.gunmetal);
            pillar.position.set(px, 2.6, 0);
            pillar.castShadow = true;
            g.add(pillar);
          });
          const booth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 3.2), M.concrete);
          booth.position.set(-3.5, 1.8, -3.8);
          booth.castShadow = true;
          g.add(booth);
          const band = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.4, 0.25), accent);
          band.position.set(-3.5, 3.0, -2.15);
          g.add(band);
          break;
        }
      }

      return g;
    },

    addDetailedWheels: function (group, zPositions, halfTrack, radius, isDetailed, wheelList) {
      const M = this.mats;
      const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.52, isDetailed ? 14 : 10);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.56, 8);
      rimGeo.rotateZ(Math.PI / 2);

      zPositions.forEach(z => {
        [-halfTrack, halfTrack].forEach(x => {
          const wPivot = new THREE.Group();
          wPivot.position.set(x, radius, z);
          const tire = new THREE.Mesh(tireGeo, M.rubber);
          tire.castShadow = true;
          wPivot.add(tire);

          if (isDetailed) {
            const rim = new THREE.Mesh(rimGeo, M.steelLight);
            wPivot.add(rim);
          }
          group.add(wPivot);
          if (wheelList) wheelList.push(wPivot);
        });
      });
    },

    addTrackAssembly: function (group, halfTrack, length, height, isDetailed) {
      const M = this.mats;
      [-halfTrack, halfTrack].forEach(x => {
        const trackProfile = [
          [-length * 0.46, 0.05], [length * 0.46, 0.05],
          [length * 0.52, height * 0.58], [length * 0.44, height],
          [-length * 0.44, height], [-length * 0.52, height * 0.58]
        ];
        const track = this.createSlopedHull(trackProfile, 0.68, M.rubber, 0.03);
        track.position.set(x, 0, 0);
        group.add(track);

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.76, height * 0.42, length * 0.98), M.dustSkirt);
        skirt.position.set(x, height * 0.88, 0);
        skirt.castShadow = true;
        group.add(skirt);

        if (isDetailed) {
          const rwGeo = new THREE.CylinderGeometry(height * 0.34, height * 0.34, 0.72, 8);
          rwGeo.rotateZ(Math.PI / 2);
          for (let i = 0; i < 5; i++) {
            const wz = -length * 0.34 + (i / 4) * (length * 0.68);
            const rw = new THREE.Mesh(rwGeo, M.gunmetal);
            rw.position.set(x, height * 0.38, wz);
            group.add(rw);
            if (group.userData && group.userData._wheels) group.userData._wheels.push(rw);
          }
        }
      });
    },

    createSoldierMesh: function (x, z, role, isDetailed) {
      const M = this.mats;
      const g = new THREE.Group();
      g.position.set(x, 0, z);

      const suit = role === "recon" ? M.armorSlate : (role === "engineer" ? M.armorOlive : M.armorTan);
      const helmetMat = role === "engineer" ? M.helmetEng : M.armorOlive;

      // Khớp hông cho 2 chân bước luân phiên (G7)
      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.14, 0.76, 0);
      const lLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.76, 7), suit);
      lLegMesh.position.y = -0.38;
      lLegMesh.castShadow = true;
      leftLeg.add(lLegMesh);
      g.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.14, 0.76, 0);
      const rLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.76, 7), suit);
      rLegMesh.position.y = -0.38;
      rLegMesh.castShadow = true;
      rightLeg.add(rLegMesh);
      g.add(rightLeg);

      // Cụm thân trên (nhún theo bước chân, thở khi đứng yên, giật nhẹ khi bắn)
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 0.76, 0);
      g.add(torsoGroup);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.64, 8), M.armorDark);
      torso.scale.set(1.15, 1, 0.72);
      torso.position.y = 0.28;
      torso.castShadow = true;
      torsoGroup.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), M.skinTone);
      head.position.y = 0.74;
      torsoGroup.add(head);

      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
      helmet.position.y = 0.77;
      helmet.castShadow = true;
      torsoGroup.add(helmet);

      if (isDetailed) {
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), role === "engineer" ? M.oilTank : M.canvas);
        pack.position.set(0, 0.30, -0.22);
        pack.castShadow = true;
        torsoGroup.add(pack);
      }

      // Khớp vai cho 2 tay
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.28, 0.50, 0);
      const lArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.56, 6), suit);
      lArmMesh.position.y = -0.26;
      lArmMesh.castShadow = true;
      leftArm.add(lArmMesh);
      torsoGroup.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.28, 0.50, 0);
      const rArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.56, 6), suit);
      rArmMesh.position.y = -0.26;
      rArmMesh.castShadow = true;
      rightArm.add(rArmMesh);
      torsoGroup.add(rightArm);

      if (role !== "engineer") {
        const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 6), M.gunmetal);
        rifle.rotation.x = Math.PI / 2 - 0.12;
        rifle.position.set(-0.04, -0.22, 0.36);
        rightArm.add(rifle);
        g.userData.muzzle = this.addAnchor(rightArm, -0.04, -0.16, 0.86);
      } else {
        const tool = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.55), M.steelLight);
        tool.position.set(-0.02, -0.28, 0.24);
        rightArm.add(tool);
      }

      g.userData.rig = {
        root: g,
        leftLeg: leftLeg,
        rightLeg: rightLeg,
        leftArm: leftArm,
        rightArm: rightArm,
        torsoGroup: torsoGroup,
        phaseOffset: Math.random() * Math.PI * 2
      };

      return g;
    },

    buildUnitGeometry: function (typeId, isDetailed) {
      const M = this.mats;
      const g = new THREE.Group();
      const anim = { muzzleAnchors: [], bombMeshes: [], bombAnchors: [], icbmMissile: null, soldiers: [], wheels: [], turret: null, barrel: null, bodyGroup: null };
      g.userData._wheels = anim.wheels;

      switch (typeId) {
        // 1. CÔNG BINH
        case "engineer": {
          this.addContactShadow(g, 1.7, 1.7);
          const e1 = this.createSoldierMesh(-0.55, 0.25, "engineer", isDetailed);
          const e2 = this.createSoldierMesh(0.55, -0.25, "engineer", isDetailed);
          g.add(e1, e2);
          anim.soldiers.push(e1.userData.rig, e2.userData.rig);
          break;
        }
        // 2. BỘ BINH
        case "infantry": {
          this.addContactShadow(g, 1.9, 1.9);
          const s1 = this.createSoldierMesh(0, 0.65, "infantry", isDetailed);
          const s2 = this.createSoldierMesh(-0.9, -0.5, "infantry", isDetailed);
          const s3 = this.createSoldierMesh(0.9, -0.5, "infantry", isDetailed);
          g.add(s1, s2, s3);
          anim.soldiers.push(s1.userData.rig, s2.userData.rig, s3.userData.rig);
          anim.muzzleAnchors.push(s1.userData.muzzle, s2.userData.muzzle, s3.userData.muzzle);
          break;
        }
        // 3. TRINH SÁT
        case "recon": {
          this.addContactShadow(g, 1.6, 1.6);
          const s1 = this.createSoldierMesh(-0.55, 0.2, "recon", isDetailed);
          const s2 = this.createSoldierMesh(0.55, -0.25, "recon", isDetailed);
          g.add(s1, s2);
          anim.soldiers.push(s1.userData.rig, s2.userData.rig);
          anim.muzzleAnchors.push(s1.userData.muzzle, s2.userData.muzzle);
          const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.36, 1.15, 6), M.gunmetal);
          tripod.position.set(0, 0.58, 0.72);
          g.add(tripod);
          const optics = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.48, 8), M.glass);
          optics.rotation.x = Math.PI / 2;
          optics.position.set(0, 1.2, 0.75);
          g.add(optics);
          break;
        }
        // 4. XE CHỞ DẦU
        case "oil_truck": {
          this.addContactShadow(g, 2.2, 3.8);
          this.addDetailedWheels(g, [-2.1, -0.8, 1.95], 1.22, 0.56, isDetailed, anim.wheels);
          const cabProfile = [[0.95, 0.78], [2.95, 0.78], [3.05, 1.55], [2.65, 2.38], [1.05, 2.38]];
          g.add(this.createSlopedHull(cabProfile, 2.08, M.armorOlive, 0.06));
          const glass = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 0.14), M.glass);
          glass.position.set(0, 2.02, 2.86);
          glass.rotation.x = -0.22;
          g.add(glass);
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 3.9), M.armorDark);
          chassis.position.set(0, 1.0, -1.05);
          g.add(chassis);
          // Bồn chứa dầu hình trụ ngang
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 3.65, 14), M.oilTank);
          tank.rotation.x = Math.PI / 2;
          tank.position.set(0, 2.05, -1.05);
          tank.castShadow = true;
          g.add(tank);
          break;
        }
        // 5. XE TĂNG CHỦ LỰC (G7: tháp pháo xoay độc lập + nòng pháo giật lùi + giảm xóc thân xe)
        case "tank": {
          this.addContactShadow(g, 2.9, 4.2);
          this.addTrackAssembly(g, 1.4, 5.8, 0.98, isDetailed);
          const bodyGroup = new THREE.Group();
          const hullProfile = [[-2.9, 0.55], [2.45, 0.55], [3.05, 1.02], [2.05, 1.45], [-2.55, 1.48], [-2.95, 1.15]];
          bodyGroup.add(this.createSlopedHull(hullProfile, 2.35, M.armorTan, 0.07));

          const turretGroup = new THREE.Group();
          turretGroup.position.set(0, 0, 0.05);
          const turretProfile = [[-1.55, 1.45], [1.45, 1.45], [1.85, 1.78], [1.15, 2.24], [-1.35, 2.22], [-1.75, 1.88]];
          turretGroup.add(this.createSlopedHull(turretProfile, 1.92, M.armorTan, 0.06));

          const barrelGroup = new THREE.Group();
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 4.5, 10), M.gunmetal);
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(0, 1.86, 3.55);
          barrel.castShadow = true;
          barrelGroup.add(barrel);
          const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.85, 10), M.steelLight);
          bore.rotation.x = Math.PI / 2;
          bore.position.set(0, 1.86, 2.95);
          barrelGroup.add(bore);
          anim.muzzleAnchors.push(this.addAnchor(barrelGroup, 0, 1.86, 5.85));

          turretGroup.add(barrelGroup);
          bodyGroup.add(turretGroup);
          g.add(bodyGroup);

          anim.bodyGroup = bodyGroup;
          anim.turret = turretGroup;
          anim.barrel = barrelGroup;
          break;
        }
        // 6. XE LỘI NƯỚC
        case "amphibious": {
          this.addContactShadow(g, 2.4, 3.8);
          this.addDetailedWheels(g, [-2.1, -0.7, 0.7, 2.1], 1.32, 0.56, isDetailed, anim.wheels);
          // Thân mũi nhọn dạng thuyền lội nước
          const hullProfile = [[-2.75, 0.65], [2.45, 0.65], [3.35, 1.35], [2.05, 1.98], [-2.55, 2.02], [-2.85, 1.45]];
          g.add(this.createSlopedHull(hullProfile, 2.28, M.armorSlate, 0.07));
          const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, 0.58, 8), M.armorDark);
          turret.position.set(0, 2.25, 0.35);
          turret.castShadow = true;
          g.add(turret);
          const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8), M.gunmetal);
          gun.rotation.x = Math.PI / 2;
          gun.position.set(0, 2.32, 1.65);
          g.add(gun);
          anim.muzzleAnchors.push(this.addAnchor(g, 0, 2.32, 2.8));
          break;
        }
        // 7. XE PHÓNG TÊN LỬA
        case "missile_launcher": {
          this.addContactShadow(g, 2.5, 4.0);
          this.addDetailedWheels(g, [-2.2, -0.8, 0.6, 2.2], 1.36, 0.60, isDetailed, anim.wheels);
          const cabProfile = [[1.1, 0.85], [3.1, 0.85], [3.18, 1.65], [2.75, 2.42], [1.15, 2.42]];
          g.add(this.createSlopedHull(cabProfile, 2.35, M.armorTan, 0.06));
          const glass = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 0.14), M.glass);
          glass.position.set(0, 2.02, 3.04);
          glass.rotation.x = -0.2;
          g.add(glass);
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 5.8), M.armorDark);
          chassis.position.set(0, 1.02, 0);
          g.add(chassis);
          const podGroup = new THREE.Group();
          podGroup.position.set(0, 2.35, -1.15);
          podGroup.rotation.x = -0.42;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.15, 3.3), M.missileBody);
          frame.castShadow = true;
          podGroup.add(frame);
          g.add(podGroup);
          anim.launchAnchor = this.addAnchor(podGroup, 0, 0.2, 1.75);
          break;
        }
        // 8. XE PHÒNG KHÔNG
        case "aa_vehicle": {
          this.addContactShadow(g, 2.6, 3.7);
          this.addTrackAssembly(g, 1.32, 4.9, 0.90, isDetailed);
          const hullProfile = [[-2.45, 0.52], [2.35, 0.52], [2.65, 1.05], [1.85, 1.48], [-2.25, 1.48], [-2.52, 1.05]];
          g.add(this.createSlopedHull(hullProfile, 2.25, M.armorTan, 0.06));
          const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.95, 8), M.armorDark);
          turret.position.set(0, 1.98, 0);
          turret.castShadow = true;
          g.add(turret);
          [-0.38, 0.38].forEach(bx => {
            const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 8), M.gunmetal);
            gun.rotation.x = Math.PI / 2 - 0.65;
            gun.position.set(bx, 2.65, 1.25);
            g.add(gun);
            anim.muzzleAnchors.push(this.addAnchor(g, bx, 3.45, 2.35));
          });
          const miniRadar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.58, 0.16), M.steelLight);
          miniRadar.position.set(0, 2.9, -0.75);
          g.add(miniRadar);
          anim.radarDish = miniRadar;
          break;
        }
        // 9. BỆ PHÒNG KHÔNG CỐ ĐỊNH
        case "fixed_aa": {
          this.addContactShadow(g, 4.0, 4.0);
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.72, 8), M.concrete);
          pad.position.y = 0.36;
          pad.receiveShadow = true;
          g.add(pad);
          [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]].forEach(p => {
            const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.60, 4.4, 12), M.missileBody);
            silo.position.set(p[0], 2.55, p[1]);
            silo.castShadow = true;
            g.add(silo);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.2, 12), M.warhead);
            cap.position.set(p[0], 4.82, p[1]);
            g.add(cap);
          });
          anim.launchAnchor = this.addAnchor(g, 0, 5.0, 0);
          break;
        }
        // 10. ICBM
        case "icbm": {
          this.addContactShadow(g, 3.4, 6.4);
          this.addDetailedWheels(g, [-4.2, -2.6, -1.0, 0.8, 2.4, 4.0], 1.68, 0.76, isDetailed, anim.wheels);
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.92, 10.8), M.armorDark);
          chassis.position.set(0, 1.28, 0);
          chassis.castShadow = true;
          g.add(chassis);
          [-0.98, 0.98].forEach(cx => {
            const cab = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.68, 2.45), M.armorTan);
            cab.position.set(cx, 2.15, 4.05);
            cab.castShadow = true;
            g.add(cab);
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.14), M.glass);
            win.position.set(cx, 2.42, 5.26);
            g.add(win);
          });
          const erector = new THREE.Group();
          erector.position.set(0, 2.25, -3.8);
          const outerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.02, 8.6, 16, 1, true), M.armorOlive);
          outerTube.material.side = THREE.DoubleSide;
          outerTube.rotation.x = Math.PI / 2;
          outerTube.position.set(0, 0.72, 4.2);
          outerTube.castShadow = true;
          erector.add(outerTube);
          const tubeFloor = new THREE.Mesh(new THREE.CircleGeometry(0.96, 14), M.hollowDark);
          tubeFloor.position.set(0, 0.72, 0.1);
          erector.add(tubeFloor);
          const icbmMissile = new THREE.Group();
          const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.80, 9.2, 14), M.missileBody);
          mBody.rotation.x = Math.PI / 2;
          mBody.position.set(0, 0.72, 4.7);
          icbmMissile.add(mBody);
          const mCap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.85, 14), M.warhead);
          mCap.rotation.x = Math.PI / 2;
          mCap.position.set(0, 0.72, 10.22);
          icbmMissile.add(mCap);
          erector.add(icbmMissile);
          g.add(erector);
          anim.erector = erector;
          anim.erectTarget = 0;
          anim.icbmMissile = icbmMissile;
          anim.launchAnchor = this.addAnchor(erector, 0, 0.72, 1.0);
          break;
        }
        // 11. MÁY BAY CHIẾN ĐẤU
        case "fighter_jet": {
          const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.62, 8.2, 12), M.airGray);
          fuselage.rotation.x = Math.PI / 2;
          fuselage.castShadow = true;
          g.add(fuselage);
          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.6, 12), M.airDark);
          nose.rotation.x = Math.PI / 2;
          nose.position.z = 5.4;
          g.add(nose);
          const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), M.glass);
          canopy.scale.set(0.85, 0.66, 2.4);
          canopy.position.set(0, 0.44, 2.2);
          g.add(canopy);
          const wing = this.createSweptWing(4.1, 3.2, 0.75, 2.1, 0.12, M.airGray);
          wing.position.set(0, 0.05, 0.5);
          g.add(wing);
          [-0.65, 0.65].forEach(x => {
            const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.9, 10), M.gunmetal);
            nozzle.rotation.x = Math.PI / 2;
            nozzle.position.set(x * 0.55, 0, -4.3);
            g.add(nozzle);
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.55, 1.45), M.airDark);
            fin.position.set(x * 0.95, 0.78, -3.3);
            fin.rotation.z = x > 0 ? -0.26 : 0.26;
            g.add(fin);
          });
          [-1.75, 1.75].forEach(bx => {
            const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.9), M.airDark);
            pylon.position.set(bx, -0.14, -0.1);
            g.add(pylon);
            const bombGroup = new THREE.Group();
            bombGroup.position.set(bx, -0.40, -0.1);
            const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.35, 8), M.missileBody);
            bBody.rotation.x = Math.PI / 2;
            const bNose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M.warhead);
            bNose.position.z = 0.68;
            bombGroup.add(bBody, bNose);
            g.add(bombGroup);
            anim.bombMeshes.push(bombGroup);
            anim.bombAnchors.push(this.addAnchor(g, bx, -0.40, -0.1));
          });
          break;
        }
        // 12. TRỰC THĂNG
        case "helicopter": {
          const bodyProfile = [[-2.2, 0.1], [1.9, 0.1], [3.1, 0.45], [2.1, 1.25], [0.8, 1.52], [-1.8, 1.45], [-2.5, 0.85]];
          g.add(this.createSlopedHull(bodyProfile, 1.48, M.armorOlive, 0.06));
          const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.72, 1.35), M.glass);
          cockpit.position.set(0, 0.95, 2.25);
          cockpit.rotation.x = 0.48;
          g.add(cockpit);
          const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 4.8, 8), M.armorDark);
          tail.rotation.x = Math.PI / 2;
          tail.position.set(0, 0.95, -4.2);
          tail.castShadow = true;
          g.add(tail);
          const stub = this.createSweptWing(2.1, 0.9, 0.45, 0.3, 0.12, M.armorOlive);
          stub.position.set(0, 0.62, 0.4);
          g.add(stub);
          const noseGun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), M.gunmetal);
          noseGun.rotation.x = Math.PI / 2;
          noseGun.position.set(0, 0.15, 2.9);
          g.add(noseGun);
          anim.muzzleAnchors.push(this.addAnchor(g, 0, 0.15, 3.65));
          [-0.85, 0.85].forEach(sx => {
            const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.6, 6), M.gunmetal);
            skid.rotation.x = Math.PI / 2;
            skid.position.set(sx, -0.35, 0.4);
            g.add(skid);
          });
          const rotorGroup = new THREE.Group();
          rotorGroup.position.set(0, 1.75, 0.3);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.3, 8), M.gunmetal);
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.05, 0.26), M.gunmetal);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 7.8), M.gunmetal);
          rotorGroup.add(hub, b1, b2);
          g.add(rotorGroup);
          anim.rotor = rotorGroup;
          break;
        }
      }

      g.userData.anim = anim;
      return g;
    },

    getUnitVisualScale: function (typeId) {
      if (typeId === "engineer" || typeId === "infantry" || typeId === "recon") return 3.5;
      if (typeId === "icbm") return 2.25;
      if (typeId === "fighter_jet" || typeId === "helicopter") return 2.55;
      return 2.65; // Xe tăng, xe chở dầu, xe lội nước, phòng không, tên lửa
    },

    createModel: function (typeId) {
      const lod = new THREE.LOD();
      const detailed = this.buildUnitGeometry(typeId, true);
      const medium = this.buildUnitGeometry(typeId, false);

      const scale = this.getUnitVisualScale(typeId);
      detailed.scale.setScalar(scale);
      medium.scale.setScalar(scale);

      lod.addLevel(detailed, 0);
      lod.addLevel(medium, 360);

      const dAnim = detailed.userData.anim || {};
      const mAnim = medium.userData.anim || {};

      lod.userData.anim = {
        rotor: dAnim.rotor,
        rotorLod: mAnim.rotor,
        radarDish: dAnim.radarDish,
        radarDishLod: mAnim.radarDish,
        erector: dAnim.erector,
        erectorLod: mAnim.erector,
        erectTarget: dAnim.erectTarget,
        muzzleAnchors: dAnim.muzzleAnchors || [],
        launchAnchor: dAnim.launchAnchor || null,
        bombAnchors: dAnim.bombAnchors || [],
        bombMeshes: (dAnim.bombMeshes || []).concat(mAnim.bombMeshes || []),
        icbmMissiles: [dAnim.icbmMissile, mAnim.icbmMissile].filter(Boolean),
        soldiers: (dAnim.soldiers || []).concat(mAnim.soldiers || []),
        wheels: (dAnim.wheels || []).concat(mAnim.wheels || []),
        turrets: [dAnim.turret, mAnim.turret].filter(Boolean),
        barrels: [dAnim.barrel, mAnim.barrel].filter(Boolean),
        bodyGroups: [dAnim.bodyGroup, mAnim.bodyGroup].filter(Boolean)
      };

      return lod;
    }
  };

  Game.ModelFactory = ModelFactory;
})(window);
