(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const ModelFactory = {
    mats: null,
    geos: null,
    armorVariants: null,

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

      // Đường ghép tấm giáp & đinh tán cơ khí
      ctx.strokeStyle = "rgba(18, 20, 18, 0.42)";
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 248, 248);
      ctx.beginPath();
      ctx.moveTo(0, 128); ctx.lineTo(256, 128);
      ctx.moveTo(128, 0); ctx.lineTo(128, 256);
      ctx.stroke();

      ctx.fillStyle = "rgba(25, 27, 25, 0.45)";
      for (let r = 16; r < 256; r += 32) {
        ctx.fillRect(r, 8, 3, 3);
        ctx.fillRect(r, 122, 3, 3);
        ctx.fillRect(r, 132, 3, 3);
        ctx.fillRect(8, r, 3, 3);
      }

      // Bụi cát và dấu vết sử dụng thực chiến
      ctx.fillStyle = grimeHex;
      for (let i = 0; i < 220; i++) {
        const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * 256;
        const y = (Math.cos(i * 45.164) * 0.5 + 0.5) * 256;
        const rad = 1.2 + (i % 5) * 0.9;
        ctx.globalAlpha = 0.08 + (i % 3) * 0.045;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    },

    createArmorBumpTexture: function () {
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "#404040";
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, 124, 124);
      ctx.beginPath();
      ctx.moveTo(0, 64); ctx.lineTo(128, 64);
      ctx.moveTo(64, 0); ctx.lineTo(64, 128);
      ctx.stroke();
      ctx.fillStyle = "#d0d0d0";
      for (let i = 8; i < 128; i += 16) {
        ctx.fillRect(i, 6, 2, 2);
        ctx.fillRect(i, 60, 2, 2);
        ctx.fillRect(6, i, 2, 2);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return tex;
    },

    initMaterials: function () {
      const texArmorTan    = this.createMetalTexture("#7f7862", "#595c48", "#423a2c", true);
      const texArmorDesert = this.createMetalTexture("#918264", "#6e644c", "#4f4432", true);
      const texArmorSlate  = this.createMetalTexture("#626d73", "#475056", "#2c3134", true);
      const texArmorOlive  = this.createMetalTexture("#535e45", "#3d4632", "#343025", true);
      const texAirHull     = this.createMetalTexture("#7d8991", "#5c6770", "#383f45", false);
      const texConcrete    = this.createMetalTexture("#7c7b72", "#62625a", "#3d3d38", false);
      const armorBump      = this.createArmorBumpTexture();

      this.mats = {
        armorTan:      new THREE.MeshStandardMaterial({ map: texArmorTan, bumpMap: armorBump, bumpScale: 0.08, roughness: 0.68, metalness: 0.34 }),
        armorDesert:   new THREE.MeshStandardMaterial({ map: texArmorDesert, bumpMap: armorBump, bumpScale: 0.08, roughness: 0.72, metalness: 0.30 }),
        armorSlate:    new THREE.MeshStandardMaterial({ map: texArmorSlate, bumpMap: armorBump, bumpScale: 0.08, roughness: 0.64, metalness: 0.38 }),
        armorOlive:    new THREE.MeshStandardMaterial({ map: texArmorOlive, bumpMap: armorBump, bumpScale: 0.08, roughness: 0.72, metalness: 0.28 }),
        armorDark:     new THREE.MeshStandardMaterial({ color: 0x363b35, bumpMap: armorBump, bumpScale: 0.06, roughness: 0.76, metalness: 0.36 }),
        eraBlock:      new THREE.MeshStandardMaterial({ color: 0x4b5241, bumpMap: armorBump, bumpScale: 0.10, roughness: 0.70, metalness: 0.32 }),
        gunmetal:      new THREE.MeshStandardMaterial({ color: 0x2a2e32, roughness: 0.38, metalness: 0.80 }),
        hollowDark:    new THREE.MeshStandardMaterial({ color: 0x0f1111, roughness: 0.96, metalness: 0.08 }),
        steelLight:    new THREE.MeshStandardMaterial({ color: 0x80898f, roughness: 0.42, metalness: 0.72 }),
        rubber:        new THREE.MeshStandardMaterial({ color: 0x1b1d1d, roughness: 0.95, metalness: 0.04 }),
        glass:         new THREE.MeshStandardMaterial({ color: 0x182e3b, roughness: 0.10, metalness: 0.88 }),
        headlight:     new THREE.MeshStandardMaterial({ color: 0xf5e8c4, emissive: 0x6b5a34, roughness: 0.2, metalness: 0.1 }),
        taillight:     new THREE.MeshStandardMaterial({ color: 0x992620, emissive: 0x44100d, roughness: 0.3 }),
        afterburner:   new THREE.MeshBasicMaterial({ color: 0xffa633, transparent: true, opacity: 0.82 }),
        canvas:        new THREE.MeshStandardMaterial({ color: 0x766e56, roughness: 0.95, metalness: 0.01 }),
        uniformTan:    new THREE.MeshStandardMaterial({ color: 0x7a7158, roughness: 0.96, metalness: 0.01 }),
        uniformOlive:  new THREE.MeshStandardMaterial({ color: 0x4e5840, roughness: 0.96, metalness: 0.01 }),
        uniformRecon:  new THREE.MeshStandardMaterial({ color: 0x566064, roughness: 0.96, metalness: 0.01 }),
        concrete:      new THREE.MeshStandardMaterial({ map: texConcrete, bumpMap: armorBump, bumpScale: 0.12, roughness: 0.95, metalness: 0.03 }),
        oilTank:       new THREE.MeshStandardMaterial({ color: 0x7d6c50, bumpMap: armorBump, bumpScale: 0.06, roughness: 0.52, metalness: 0.48 }),
        oilPool:       new THREE.MeshStandardMaterial({ color: 0x141717, roughness: 0.18, metalness: 0.55 }),
        airGray:       new THREE.MeshStandardMaterial({ map: texAirHull, bumpMap: armorBump, bumpScale: 0.05, roughness: 0.46, metalness: 0.48 }),
        airDark:       new THREE.MeshStandardMaterial({ color: 0x3b434a, roughness: 0.44, metalness: 0.56 }),
        missileBody:   new THREE.MeshStandardMaterial({ color: 0x6c7262, roughness: 0.54, metalness: 0.38 }),
        warhead:       new THREE.MeshStandardMaterial({ color: 0x993e28, roughness: 0.50, metalness: 0.30 }),
        accentBlue:    new THREE.MeshStandardMaterial({ color: 0x4291c2, roughness: 0.55, metalness: 0.22 }),
        accentRed:     new THREE.MeshStandardMaterial({ color: 0xb84639, roughness: 0.55, metalness: 0.22 }),
        helmetEng:     new THREE.MeshStandardMaterial({ color: 0x9e8340, roughness: 0.65, metalness: 0.15 }),
        skinTone:      new THREE.MeshStandardMaterial({ color: 0xa68972, roughness: 0.88, metalness: 0.01 }),
        dustSkirt:     new THREE.MeshStandardMaterial({ color: 0x5c5342, roughness: 0.94, metalness: 0.06 }),
        wreckCharred:  new THREE.MeshStandardMaterial({ color: 0x22201e, bumpMap: armorBump, bumpScale: 0.14, roughness: 0.93, metalness: 0.24 }),
        whiteMark:     new THREE.MeshStandardMaterial({ color: 0xe6e4da, roughness: 0.85, metalness: 0.02 }),
        radomeWhite:   new THREE.MeshStandardMaterial({ color: 0xd8dcd6, roughness: 0.62, metalness: 0.12 }),
        craneYellow:   new THREE.MeshStandardMaterial({ color: 0xc99c2e, roughness: 0.58, metalness: 0.35 }),
        hazardYellow:  new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.72, metalness: 0.18 }),
        asphaltDark:   new THREE.MeshStandardMaterial({ color: 0x252828, roughness: 0.95, metalness: 0.04 }),
        sandbagMat:    new THREE.MeshStandardMaterial({ color: 0x998662, roughness: 0.96, metalness: 0.02 })
      };

      this.armorVariants = [this.mats.armorTan, this.mats.armorOlive, this.mats.armorDesert];
    },
    // ==================== G16: HỆ THỐNG VẬT LIỆU, QUỐC KỲ, KIẾN TRÚC & BIẾN THỂ 3D THEO QUỐC GIA ====================
    resolveNation: function (faction, nationId) {
      if (Game.NationSystem) {
        if (nationId) return Game.NationSystem.getNation(nationId);
        return Game.NationSystem.getFactionNation(faction || "player");
      }
      return null;
    },

    createNationCamoTexture: function (nation, darkenForMirror) {
      const C = nation.colors;
      const pattern = (nation.visual && nation.visual.camoPattern) || "multicam";
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext("2d");

      ctx.fillStyle = C.camoA || C.primary;
      ctx.fillRect(0, 0, 256, 256);

      if (pattern === "digital") {
        // Ngụy trang số pixel đặc trưng Trung Quốc
        const cell = 16;
        for (let y = 0; y < 256; y += cell) {
          for (let x = 0; x < 256; x += cell) {
            const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const r = h - Math.floor(h);
            if (r < 0.30) {
              ctx.fillStyle = C.camoB;
              ctx.fillRect(x, y, cell, cell);
            } else if (r < 0.48) {
              ctx.fillStyle = C.camoC;
              ctx.fillRect(x, y, cell, cell);
            }
          }
        }
      } else if (pattern === "jungle") {
        // Ngụy trang rừng nhiệt đới sọc lá dài (Việt Nam)
        ctx.fillStyle = C.camoB;
        for (let i = 0; i < 14; i++) {
          const px = ((i * 53) % 240);
          const py = ((i * 71) % 240);
          ctx.beginPath();
          ctx.ellipse(px, py, 36 + (i % 3) * 14, 14 + (i % 2) * 8, 0.45 + (i % 4) * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = C.camoC;
        for (let i = 0; i < 9; i++) {
          const px = ((i * 67 + 20) % 240);
          const py = ((i * 41 + 15) % 240);
          ctx.beginPath();
          ctx.ellipse(px, py, 24, 9, -0.35 + (i % 3) * 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pattern === "sinai_olive") {
        // Sơn lì sa mạc xám-ô-liu nhạt (Israel) với mảng bụi nhẹ
        ctx.fillStyle = C.camoB;
        ctx.globalAlpha = 0.42;
        [[40, 50, 95, 58], [175, 45, 86, 52], [95, 165, 110, 62], [205, 195, 80, 50]].forEach(p => {
          ctx.beginPath();
          ctx.ellipse(p[0], p[1], p[2] * 0.5, p[3] * 0.5, 0.25, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      } else {
        // Multicam (Mỹ) hoặc Woodland Heavy (Nga)
        const patchesB = [[26, 30, 82, 46], [156, 22, 92, 54], [52, 128, 106, 58], [178, 148, 76, 62], [24, 212, 98, 48]];
        ctx.fillStyle = C.camoB;
        patchesB.forEach(p => {
          ctx.beginPath();
          ctx.ellipse(p[0] + p[2] * 0.3, p[1] + p[3] * 0.3, p[2] * 0.52, p[3] * 0.42, 0.35, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = C.camoC;
        [[110, 74, 58, 30], [210, 98, 52, 28], [122, 214, 72, 34]].forEach(p => {
          ctx.beginPath();
          ctx.ellipse(p[0], p[1], p[2] * 0.5, p[3] * 0.45, -0.3, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Đường ghép tấm giáp & đinh tán cơ khí bán hiện thực
      ctx.strokeStyle = "rgba(18, 20, 18, 0.40)";
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 248, 248);
      ctx.beginPath();
      ctx.moveTo(0, 128); ctx.lineTo(256, 128);
      ctx.moveTo(128, 0); ctx.lineTo(128, 256);
      ctx.stroke();

      ctx.fillStyle = C.grime || "#383228";
      for (let i = 0; i < 180; i++) {
        const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * 256;
        const y = (Math.cos(i * 45.164) * 0.5 + 0.5) * 256;
        ctx.globalAlpha = 0.08 + (i % 3) * 0.04;
        ctx.beginPath();
        ctx.arc(x, y, 1.3 + (i % 4) * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Nếu 2 bên chọn cùng quốc gia -> phủ tông trầm khác biệt cho phe địch để phân biệt tức thì
      if (darkenForMirror) {
        ctx.fillStyle = "rgba(38, 14, 12, 0.24)";
        ctx.fillRect(0, 0, 256, 256);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    },

    createFlagTexture: function (nationId) {
      if (!this._flagTexCache) this._flagTexCache = {};
      if (this._flagTexCache[nationId]) return this._flagTexCache[nationId];

      const c = document.createElement("canvas");
      c.width = 192;
      c.height = 128;
      const ctx = c.getContext("2d");

      const drawStar = (cx, cy, outerR, innerR, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = (i % 2 === 0) ? outerR : innerR;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      };

      if (nationId === "usa") {
        ctx.fillStyle = "#dbd6c8";
        ctx.fillRect(0, 0, 192, 128);
        ctx.fillStyle = "#9c2e2a";
        const sh = 128 / 13;
        for (let i = 0; i < 7; i++) ctx.fillRect(0, i * sh * 2, 192, sh);
        ctx.fillStyle = "#22395e";
        ctx.fillRect(0, 0, 84, sh * 7);
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 5; col++) {
            drawStar(10 + col * 16 + (row % 2) * 4, 10 + row * 16, 4.2, 1.8, "#e6e2d5");
          }
        }
      } else if (nationId === "russia") {
        ctx.fillStyle = "#dedcd4"; ctx.fillRect(0, 0, 192, 43);
        ctx.fillStyle = "#244780"; ctx.fillRect(0, 43, 192, 42);
        ctx.fillStyle = "#a32b24"; ctx.fillRect(0, 85, 192, 43);
      } else if (nationId === "china") {
        ctx.fillStyle = "#a62520";
        ctx.fillRect(0, 0, 192, 128);
        drawStar(38, 38, 20, 8.2, "#e8c448");
        [[72, 18], [84, 34], [84, 52], [72, 68]].forEach(p => drawStar(p[0], p[1], 7, 3, "#e8c448"));
      } else if (nationId === "vietnam") {
        ctx.fillStyle = "#ab251e";
        ctx.fillRect(0, 0, 192, 128);
        drawStar(96, 64, 34, 13.5, "#ebc744");
      } else {
        // Israel
        ctx.fillStyle = "#e4e4de";
        ctx.fillRect(0, 0, 192, 128);
        ctx.fillStyle = "#28589c";
        ctx.fillRect(0, 14, 192, 17);
        ctx.fillRect(0, 97, 192, 17);
        ctx.strokeStyle = "#28589c";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(96, 38); ctx.lineTo(118, 76); ctx.lineTo(74, 76); ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(96, 90); ctx.lineTo(118, 52); ctx.lineTo(74, 52); ctx.closePath();
        ctx.stroke();
      }

      // Nếp vải mờ tạo cảm giác chân thực
      const grad = ctx.createLinearGradient(0, 0, 192, 0);
      grad.addColorStop(0, "rgba(0,0,0,0.16)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.06)");
      grad.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 192, 128);

      const tex = new THREE.CanvasTexture(c);
      this._flagTexCache[nationId] = tex;
      return tex;
    },

    createEmblemTexture: function (nationId, faction) {
      const key = nationId + "_" + (faction || "player");
      if (!this._emblemTexCache) this._emblemTexCache = {};
      if (this._emblemTexCache[key]) return this._emblemTexCache[key];

      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");

      const borderCol = (faction === "enemy") ? "#c74438" : "#4494c7";
      ctx.fillStyle = "#1c221d";
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 10;
      ctx.stroke();

      const drawStar = (cx, cy, R, r, col) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? R : r;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
          else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
      };

      if (nationId === "usa") {
        ctx.fillStyle = "#263f66";
        ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.fill();
        drawStar(64, 64, 34, 14, "#e6e2d5");
      } else if (nationId === "russia") {
        ctx.fillStyle = "#3c4734";
        ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.fill();
        drawStar(64, 64, 36, 15, "#b3342b");
      } else if (nationId === "china") {
        ctx.fillStyle = "#9c2822";
        ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.fill();
        drawStar(64, 64, 32, 13, "#e8c448");
      } else if (nationId === "vietnam") {
        ctx.fillStyle = "#a8241d";
        ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.fill();
        drawStar(64, 64, 36, 14.5, "#f0ca46");
      } else {
        ctx.fillStyle = "#dfe2db";
        ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#28589c";
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(64, 30); ctx.lineTo(92, 78); ctx.lineTo(36, 78); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(64, 98); ctx.lineTo(92, 50); ctx.lineTo(36, 50); ctx.closePath(); ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      this._emblemTexCache[key] = tex;
      return tex;
    },

    // Bộ vật liệu được cache theo Quốc gia + Phe (+ phân biệt tông khi 2 phe cùng quốc gia)
    getNationTheme: function (nationId, faction) {
      const fac = faction || "player";
      const nation = this.resolveNation(fac, nationId);
      const nid = nation ? nation.id : "vietnam";
      const sameNation = !!(Game.NationSystem && Game.NationSystem.isSameNationMatch());
      const mirrorEnemy = sameNation && fac === "enemy";
      const key = nid + "_" + fac + (mirrorEnemy ? "_m" : "");

      if (!this._nationThemeCache) this._nationThemeCache = {};
      if (this._nationThemeCache[key]) return this._nationThemeCache[key];

      const C = nation ? nation.colors : {
        primary: "#7f7862", secondary: "#535e45", trim: "#626d73", roof: "#454b4d",
        wall: "#7c7b72", uniform: "#5a6349", helmet: "#48523a", fence: "#545854", gate: "#3b403c"
      };
      const bump = this.mats.armorTan ? this.mats.armorTan.bumpMap : null;
      const camoTex = nation ? this.createNationCamoTexture(nation, mirrorEnemy) : null;

      const shiftCol = (hex) => {
        const col = new THREE.Color(hex);
        if (mirrorEnemy) col.multiplyScalar(0.80);
        return col;
      };

      const theme = {
        nationId: nid,
        nation: nation,
        faction: fac,
        mirrorEnemy: mirrorEnemy,
        armorPrimary: new THREE.MeshStandardMaterial({
          map: camoTex, bumpMap: bump, bumpScale: 0.08, roughness: 0.72, metalness: 0.28
        }),
        armorSecondary: new THREE.MeshStandardMaterial({
          color: shiftCol(C.secondary), bumpMap: bump, bumpScale: 0.08, roughness: 0.76, metalness: 0.25
        }),
        armorAir: new THREE.MeshStandardMaterial({
          color: shiftCol(C.trim), bumpMap: bump, bumpScale: 0.05, roughness: 0.54, metalness: 0.42
        }),
        wall: new THREE.MeshStandardMaterial({
          color: shiftCol(C.wall), bumpMap: bump, bumpScale: 0.12, roughness: 0.92, metalness: 0.05
        }),
        roof: new THREE.MeshStandardMaterial({
          color: shiftCol(C.roof), bumpMap: bump, bumpScale: 0.08, roughness: 0.78, metalness: 0.26
        }),
        trim: new THREE.MeshStandardMaterial({
          color: shiftCol(C.trim), roughness: 0.72, metalness: 0.24
        }),
        fence: new THREE.MeshStandardMaterial({
          color: shiftCol(C.fence), roughness: 0.85, metalness: 0.18
        }),
        gate: new THREE.MeshStandardMaterial({
          color: shiftCol(C.gate), roughness: 0.68, metalness: 0.34
        }),
        uniform: new THREE.MeshStandardMaterial({
          color: shiftCol(C.uniform), roughness: 0.96, metalness: 0.01
        }),
        helmet: new THREE.MeshStandardMaterial({
          color: shiftCol(C.helmet), roughness: 0.84, metalness: 0.08
        }),
        factionAccent: fac === "enemy" ? this.mats.accentRed : this.mats.accentBlue,
        nationAccent: new THREE.MeshStandardMaterial({
          color: new THREE.Color(C.uiAccent || C.primary), roughness: 0.62, metalness: 0.18
        }),
        flagMat: new THREE.MeshStandardMaterial({
          map: this.createFlagTexture(nid), roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide
        }),
        emblemMat: new THREE.MeshBasicMaterial({
          map: this.createEmblemTexture(nid, fac), transparent: true, side: THREE.DoubleSide
        })
      };

      this._nationThemeCache[key] = theme;
      return theme;
    },

    // Cột cờ Quốc kỳ 3D + băng hiệu phân biệt phe (Xanh/Đỏ)
    createNationFlagPole: function (theme, height) {
      const H = height || 11.5;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, H, 6), this.mats.steelLight);
      pole.position.y = H * 0.5;
      pole.castShadow = true;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), this.mats.hazardYellow);
      finial.position.y = H + 0.1;

      const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.7), theme.flagMat);
      flag.position.set(2.15, H - 1.5, 0);
      flag.castShadow = true;

      // Dải băng phe nhỏ ngay dưới quốc kỳ -> phân biệt Quân ta (Xanh) vs Địch (Đỏ) ngay cả khi cùng quốc gia
      const facPennant = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 0.08), theme.factionAccent);
      facPennant.position.set(1.35, H - 3.2, 0);

      g.add(pole, finial, flag, facPennant);
      return g;
    },

    // Áp dụng bảng màu vật liệu, kiến trúc riêng, quốc kỳ & phù hiệu cho TẤT CẢ 9 loại công trình
    applyBuildingNationStyle: function (g, typeId, faction, nationId) {
      const theme = this.getNationTheme(nationId, faction);
      if (!theme || !theme.nation) return g;
      const arch = (theme.nation.visual && theme.nation.visual.archStyle) || "modular_sat";
      const M = this.mats;

      // 1. Ánh xạ lại vật liệu nền của công trình theo bảng màu từng quốc gia (giữ nguyên đường nhựa, kính, đèn, vạch trắng/vàng)
      g.traverse(child => {
        if (!child.isMesh || !child.material) return;
        const m = child.material;
        if (m === M.armorOlive || m === M.armorTan) {
          child.material = theme.armorPrimary;
        } else if (m === M.armorSlate) {
          child.material = theme.wall;
        } else if (m === M.armorDark) {
          child.material = theme.roof;
        } else if (m === M.canvas || m === M.dustSkirt) {
          child.material = theme.armorSecondary;
        }
      });

      const isCamp = (typeId === "rally_camp");
      const isHQ = (typeId === "hq");
      const isAirfield = (typeId === "airfield");

      // 2. Gắn Cột cờ Quốc kỳ 3D + Biển phù hiệu quốc gia
      const flagPole = this.createNationFlagPole(theme, isCamp ? 13.5 : (isHQ ? 14.5 : 11.2));
      if (isCamp) {
        flagPole.position.set(14.5, 0.85, 31.8);
      } else if (isHQ) {
        flagPole.position.set(13.5, 0.85, -10.5);
      } else if (isAirfield) {
        flagPole.position.set(-18.5, 0.85, -12.5);
      } else {
        flagPole.position.set(9.8, 0.85, 8.2);
      }
      g.add(flagPole);

      // Phù hiệu quốc gia (vòng tròn viền màu phe) gắn mặt tiền công trình / vòm cổng Trại
      const embSize = isCamp ? 3.4 : 2.8;
      const emb = new THREE.Mesh(new THREE.PlaneGeometry(embSize, embSize), theme.emblemMat);
      if (isCamp) {
        emb.position.set(0, 9.2, 34.85);
      } else if (isHQ) {
        emb.position.set(-4.5, 6.2, 5.55);
      } else if (isAirfield) {
        emb.position.set(15.2, 10.6, -6.15);
      } else {
        emb.position.set(0, 5.8, 5.2);
      }
      g.add(emb);

      // 3. Chi tiết kiến trúc đặc trưng theo quốc gia (mái, cửa, tường chắn, thiết bị mái)
      const detailY = isCamp ? 0.9 : (isHQ ? 12.8 : (isAirfield ? 5.6 : 6.4));
      const detailX = isCamp ? 34.2 : (isHQ ? -6.0 : (isAirfield ? -12.5 : -2.0));
      const detailZ = isCamp ? -29.5 : (isHQ ? -3.5 : (isAirfield ? -8.5 : -2.5));

      if (arch === "modular_sat") {
        // MỸ: Giàn mái thép xanh xám + đĩa vệ tinh chiến thuật + viền cát nâu
        const satBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 6), theme.trim);
        satBase.position.set(detailX, detailY + 1.0, detailZ);
        const satDish = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 0.35, 0.65, 12), this.mats.radomeWhite);
        satDish.position.set(detailX, detailY + 2.3, detailZ);
        satDish.rotation.x = 0.62;
        satDish.castShadow = true;
        const trimBar = new THREE.Mesh(new THREE.BoxGeometry(isCamp ? 22.8 : 9.4, 0.48, 0.52), theme.trim);
        trimBar.position.set(isCamp ? 0 : detailX, isCamp ? 9.85 : (detailY + 0.2), isCamp ? 34.0 : (detailZ + 3.2));
        g.add(satBase, satDish, trimBar);
      } else if (arch === "bunker_dome") {
        // NGA: Mái vòm bê tông gia cố + 2 ống thông gió hầm trụ thép + gờ tường dày đỏ-xám
        const domeCap = new THREE.Mesh(
          new THREE.CylinderGeometry(2.8, 3.2, 1.4, 10),
          theme.roof
        );
        domeCap.position.set(detailX, detailY + 0.6, detailZ);
        domeCap.castShadow = true;
        [-1.8, 1.8].forEach(vx => {
          const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 1.8, 8), this.mats.gunmetal);
          vent.position.set(detailX + vx, detailY + 1.2, detailZ + 1.4);
          vent.castShadow = true;
          g.add(vent);
        });
        const redStripe = new THREE.Mesh(new THREE.BoxGeometry(isCamp ? 21.8 : 8.8, 0.42, 0.48), theme.nationAccent);
        redStripe.position.set(isCamp ? 0 : detailX, isCamp ? 8.4 : (detailY + 0.2), isCamp ? 34.6 : (detailZ + 3.2));
        g.add(domeCap, redStripe);
      } else if (arch === "tiered_modern") {
        // TRUNG QUỐC: Mái bậc thang hiện đại có sọc đỏ trầm + 2 trụ đèn cổng vuông
        const tier1 = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.7, 5.2), theme.roof);
        tier1.position.set(detailX, detailY + 0.35, detailZ);
        const tier2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 3.8), theme.nationAccent);
        tier2.position.set(detailX, detailY + 0.95, detailZ);
        tier1.castShadow = true; tier2.castShadow = true;
        g.add(tier1, tier2);
        const pillarDist = isCamp ? 11.4 : 6.2;
        const pillarZ = isCamp ? 35.4 : 9.4;
        [-pillarDist, pillarDist].forEach(px => {
          const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.6, 0.85), theme.gate);
          pCol.position.set(px, 2.6, pillarZ);
          const pCap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.4, 1.05), theme.nationAccent);
          pCap.position.set(px, 4.5, pillarZ);
          g.add(pCol, pCap);
        });
      } else if (arch === "jungle_camo") {
        // VIỆT NAM: Khung lưới ngụy trang phủ nóc xanh quân đội + ụ bao cát gia cố góc
        const netW = isCamp ? 11.0 : 8.8;
        const netD = isCamp ? 8.5 : 7.2;
        const netRoof = new THREE.Mesh(new THREE.BoxGeometry(netW, 0.22, netD), theme.armorPrimary);
        netRoof.position.set(detailX, detailY + 1.4, detailZ);
        netRoof.rotation.z = 0.06;
        netRoof.castShadow = true;
        g.add(netRoof);
        [[-netW * 0.45, -netD * 0.45], [netW * 0.45, -netD * 0.45], [-netW * 0.45, netD * 0.45], [netW * 0.45, netD * 0.45]].forEach(pt => {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 5), theme.trim);
          st.position.set(detailX + pt[0], detailY + 0.6, detailZ + pt[1]);
          g.add(st);
        });
        // Bao cát gia cố cổng
        const sbX = isCamp ? 16.5 : 7.2;
        const sbZ = isCamp ? 35.4 : 9.2;
        [-sbX, sbX].forEach(bx => {
          const sb = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.35, 1.3), this.mats.sandbagMat);
          sb.position.set(bx, 1.45, sbZ);
          sb.castShadow = true;
          g.add(sb);
        });
      } else if (arch === "blast_radar") {
        // ISRAEL: Vòm radar phòng không mini trên nóc + tường chắn vát nghiêng chống nổ ở 2 góc trước
        const miniDomeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.9, 12), theme.trim);
        miniDomeBase.position.set(detailX, detailY + 0.45, detailZ);
        const miniDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.65, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
          this.mats.radomeWhite
        );
        miniDome.position.set(detailX, detailY + 0.85, detailZ);
        miniDome.castShadow = true;
        g.add(miniDomeBase, miniDome);

        const bwX = isCamp ? 17.0 : 8.2;
        const bwZ = isCamp ? 35.3 : 9.6;
        [-bwX, bwX].forEach(bx => {
          const blastW = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.72), theme.fence);
          blastW.position.set(bx, 1.9, bwZ);
          blastW.rotation.x = -0.18;
          blastW.castShadow = true;
          g.add(blastW);
        });
      }

      return g;
    },

    // Áp dụng màu sơn ngụy trang quốc gia, quân phục, biểu tượng & biến thể hình dáng 3D cho đơn vị quân đội
    applyUnitNationVariants: function (g, typeId, isDetailed, theme, anim) {
      if (!theme || !theme.nation) return;
      const style = (theme.nation.visual && theme.nation.visual.unitStyle) || "usa_bustle";
      const M = this.mats;

      // 1. Ánh xạ vật liệu cơ bản sang bộ vật liệu quốc gia (quân phục, mũ, camo phương tiện, màu không quân)
      g.traverse(child => {
        if (!child.isMesh || !child.material) return;
        const m = child.material;
        if (m === M.armorTan || m === M.armorOlive || m === M.armorDesert || m === M.armorSlate) {
          child.material = theme.armorPrimary;
        } else if (m === M.eraBlock || m === M.dustSkirt) {
          child.material = theme.armorSecondary;
        } else if (m === M.airGray) {
          child.material = theme.armorAir;
        } else if (m === M.uniformTan || m === M.uniformOlive || m === M.uniformRecon) {
          child.material = theme.uniform;
        } else if (m === M.helmetEng && typeId !== "engineer") {
          child.material = theme.helmet;
        }
      });

      const isInfantry = (typeId === "infantry" || typeId === "recon" || typeId === "engineer");
      const isAir = (typeId === "fighter_jet" || typeId === "helicopter");

      // 2. Biến thể mũ & dấu hiệu phe cho Bộ binh / Trinh sát / Công binh
      if (isInfantry && anim && anim.soldiers) {
        for (let s = 0; s < anim.soldiers.length; s++) {
          const rig = anim.soldiers[s];
          if (!rig || !rig.head) continue;
          // Băng nhận diện phe trên vai/mũ
          const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), theme.factionAccent);
          badge.position.set(0, 0.38, -0.18);
          if (rig.torsoGroup) rig.torsoGroup.add(badge);

          if (style === "vietnam_pith") {
            // Mũ cối/mũ quân đội vành rộng đặc trưng Việt Nam + ngôi sao vàng nhỏ phía trước
            const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.045, 10), theme.helmet);
            brim.position.y = 0.05;
            const star = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), M.hazardYellow);
            star.position.set(0, 0.11, 0.19);
            rig.head.add(brim, star);
          } else if (style === "israel_chains") {
            // Mũ phủ bạt vải rằn ri mitznefet nhẹ (hình dáng bo rộng bất đối xứng đặc trưng)
            const cover = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), theme.uniform);
            cover.scale.set(1.12, 0.72, 1.18);
            cover.position.set(0.02, 0.11, -0.02);
            rig.head.add(cover);
          } else if (style === "usa_bustle" && isDetailed) {
            // Thanh gắn kính nhìn đêm NVG trên trán mũ Mỹ
            const nvg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.09), M.gunmetal);
            nvg.position.set(0, 0.14, 0.18);
            rig.head.add(nvg);
          }
        }
        return;
      }

      // 3. Biểu tượng quốc gia + vạch phân biệt phe trên phương tiện & không quân
      const targetParent = (anim && anim.turret) ? anim.turret : ((anim && anim.bodyGroup) ? anim.bodyGroup : g);
      const embY = isAir ? 0.52 : (typeId === "tank" ? 2.38 : (typeId === "icbm" ? 3.25 : 2.55));
      const embZ = isAir ? 0.4 : (typeId === "tank" ? -0.95 : 0.2);

      const embMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), theme.emblemMat);
      embMesh.rotation.x = -Math.PI / 2;
      embMesh.position.set(0, embY, embZ);
      targetParent.add(embMesh);

      // Thanh sơn nhận diện phe (Xanh dương / Đỏ) sắc nét để phân biệt tức thì kể cả khi 2 phe cùng quốc gia
      const idBar = new THREE.Mesh(
        new THREE.BoxGeometry(isAir ? 2.4 : 1.7, 0.12, 0.28),
        theme.factionAccent
      );
      idBar.position.set(0, isAir ? 0.48 : (typeId === "tank" ? 2.34 : 2.15), isAir ? -2.2 : -1.45);
      targetParent.add(idBar);

      // 4. Biến thể hình dáng trực quan riêng cho từng quốc gia (không chỉ đổi màu!)
      if (isAir) {
        if (typeId === "fighter_jet") {
          [-2.8, 2.8].forEach(wx => {
            const roundel = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), theme.emblemMat);
            roundel.rotation.x = -Math.PI / 2;
            roundel.position.set(wx, 0.16, -0.35);
            g.add(roundel);
          });
        }
        return;
      }

      if (!isDetailed) return;

      if (style === "usa_bustle" && (typeId === "tank" || typeId === "amphibious")) {
        // Mỹ: Rổ đựng trang bị phía sau tháp pháo (bustle rack)
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 0.68), theme.trim);
        rack.position.set(0, 1.98, -1.95);
        rack.castShadow = true;
        targetParent.add(rack);
      } else if (style === "russia_drums" && (typeId === "tank" || typeId === "amphibious" || typeId === "aa_vehicle")) {
        // Nga: 2 thùng nhiên liệu phụ hình trụ ngang phía sau đuôi xe + khối giáp mũi
        const bodyP = (anim && anim.bodyGroup) ? anim.bodyGroup : g;
        [-0.72, 0.72].forEach(dx => {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.92, 8), theme.armorSecondary);
          drum.rotation.z = Math.PI / 2;
          drum.position.set(dx, 1.38, -2.92);
          drum.castShadow = true;
          bodyP.add(drum);
        });
      } else if (style === "china_angular" && (typeId === "tank" || typeId === "amphibious" || typeId === "aa_vehicle")) {
        // Trung Quốc: Tấm giáp vát góc hông + hộp cảm biến quang học vuông trên nóc tháp
        const boxOpt = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.55), theme.nationAccent);
        boxOpt.position.set(-0.55, 2.46, 0.45);
        const wedgeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.50, 1.55), theme.armorSecondary);
        wedgeL.position.set(-1.12, 1.88, 0.35);
        wedgeL.rotation.z = 0.28;
        const wedgeR = wedgeL.clone(); wedgeR.position.x = 1.12; wedgeR.rotation.z = -0.28;
        targetParent.add(boxOpt, wedgeL, wedgeR);
      } else if (style === "vietnam_pith" && (typeId === "tank" || typeId === "amphibious" || typeId === "aa_vehicle" || typeId === "missile_launcher")) {
        // Việt Nam: Tấm lưới ngụy trang phủ trên tháp pháo / nóc cabin + dải cành lá ngụy trang
        const camoNet = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.16, 2.1), theme.armorPrimary);
        camoNet.position.set(0, typeId === "tank" ? 2.34 : 2.52, -0.1);
        camoNet.castShadow = true;
        targetParent.add(camoNet);
      } else if (style === "israel_chains") {
        // Israel: Rèm xích bi (ball-and-chain armor) sau đuôi tháp pháo xe tăng & hộp radar nổi bật trên xe PK
        if (typeId === "tank") {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.10, 0.12), M.gunmetal);
          bar.position.set(0, 1.75, -1.92);
          targetParent.add(bar);
          for (let ci = -3; ci <= 3; ci++) {
            const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 4), M.steelLight);
            chain.position.set(ci * 0.26, 1.52, -1.92);
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), M.gunmetal);
            ball.position.set(ci * 0.26, 1.30, -1.92);
            targetParent.add(chain, ball);
          }
        } else if (typeId === "aa_vehicle" || typeId === "fixed_aa") {
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), M.radomeWhite);
          dome.position.set(0, 3.25, -0.35);
          targetParent.add(dome);
        }
      }
    },


    pickArmorVariant: function (defaultMat) {
      if (!this.armorVariants) return defaultMat;
      const r = Math.random();
      if (r < 0.45) return defaultMat;
      return this.armorVariants[Math.floor(Math.random() * this.armorVariants.length)];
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

    // G12-Step1: Contact AO giả dưới chân vật thể (dùng chung 1 texture + 1 geometry -> siêu nhẹ FPS, tạo độ "dính đất" kiểu Defilade)
    getContactAOMaterial: function () {
      if (this._contactAOMat) return this._contactAOMat;
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      g.addColorStop(0.0, "rgba(18, 16, 14, 0.72)");
      g.addColorStop(0.55, "rgba(18, 16, 14, 0.44)");
      g.addColorStop(0.84, "rgba(18, 16, 14, 0.14)");
      g.addColorStop(1.0, "rgba(18, 16, 14, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      this._contactAOGeo = new THREE.PlaneGeometry(1, 1);
      this._contactAOGeo.rotateX(-Math.PI / 2);
      this._contactAOMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      return this._contactAOMat;
    },

    addContactShadow: function (parent, width, depth, yOffset) {
      if (!parent) return;
      const mat = this.getContactAOMaterial();
      const m = new THREE.Mesh(this._contactAOGeo, mat);
      m.scale.set(width || 4, 1, depth || 4);
      m.position.y = yOffset !== undefined ? yOffset : 0.08;
      m.renderOrder = 1;
      parent.add(m);
      return m;
    },

    addAnchor: function (parent, x, y, z) {
      const a = new THREE.Object3D();
      a.position.set(x, y, z);
      parent.add(a);
      return a;
    },

    // G9-CP2: Mô hình 3D Nhà chính (Command Center / HQ) cỡ lớn, kiên cố, dễ nhận diện (rộng ~34m x 28m)
    createHQModel: function (faction, nationId) {
      const M = this.mats;
      const g = new THREE.Group();
      const accent = faction === "enemy" ? M.accentRed : M.accentBlue;

      // Móng bê tông cốt thép cắm sâu xuống nền dốc (không bao giờ hở chân trên đồi cát)
      const base = new THREE.Mesh(new THREE.BoxGeometry(34, 4.4, 28), M.concrete);
      base.position.y = -1.4;
      base.receiveShadow = true;
      g.add(base);
      this.addContactShadow(g, 41, 35, 0.12);

      // Sân nhựa trung tâm
      const padDeck = new THREE.Mesh(new THREE.BoxGeometry(32.5, 0.35, 26.5), M.asphaltDark);
      padDeck.position.y = 0.85;
      padDeck.receiveShadow = true;
      g.add(padDeck);

      // Tường bê tông bo góc + 2 lô cốt bao cát bảo vệ cổng
      [-15.8, 15.8].forEach(wx => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 24), M.concrete);
        wall.position.set(wx, 1.9, 0);
        wall.castShadow = true;
        g.add(wall);
      });
      [-10.5, 10.5].forEach(bx => {
        const sb = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.5, 1.6), M.sandbagMat);
        sb.position.set(bx, 1.6, 12.6);
        sb.castShadow = true;
        g.add(sb);
      });

      // Khối boong-ke chỉ huy chính bọc thép
      const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(20.5, 6.8, 15.5), M.concrete);
      mainBlock.position.set(-4.5, 4.3, -2.5);
      mainBlock.castShadow = true; mainBlock.receiveShadow = true;
      g.add(mainBlock);

      // Cổng hầm bọc thép & mái hiên cổng
      const gate = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 0.5), M.hollowDark);
      gate.position.set(-4.5, 3.0, 5.3);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.5, 2.4), M.armorDark);
      visor.position.set(-4.5, 5.4, 6.3);
      visor.castShadow = true;
      g.add(gate, visor);

      // Tháp chỉ huy tầng 2 có kính toàn cảnh 360 độ
      const tower = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.8, 8.8), M.armorSlate);
      tower.position.set(-6.0, 9.8, -3.5);
      tower.castShadow = true;
      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(11.1, 1.6, 9.1), M.glass);
      glassBand.position.set(-6.0, 10.4, -3.5);
      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.6, 9.4), M.armorDark);
      roofCap.position.set(-6.0, 12.4, -3.5);
      g.add(tower, glassBand, roofCap);

      // Cột radar liên lạc quay trên nóc
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 6.5, 8), M.gunmetal);
      mast.position.set(1.8, 10.6, -5.8);
      mast.castShadow = true;
      const radarGroup = new THREE.Group();
      radarGroup.position.set(1.8, 14.0, -5.8);
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.7, 0.9, 14), M.steelLight);
      dish.rotation.x = 0.55;
      dish.castShadow = true;
      radarGroup.add(dish);
      g.add(mast, radarGroup);
      g.userData.radarDish = radarGroup;

      // Sân đáp trực thăng chữ H rõ nét phía Đông-Nam Nhà chính
      const heliPad = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 0.35, 20), M.armorDark);
      heliPad.position.set(9.8, 1.1, 4.5);
      heliPad.receiveShadow = true;
      const hRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 4.9, 24), M.hazardYellow);
      hRing.rotation.x = -Math.PI / 2;
      hRing.position.set(9.8, 1.32, 4.5);
      const hBarL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 4.4), M.whiteMark);
      hBarL.position.set(8.4, 1.33, 4.5);
      const hBarR = hBarL.clone(); hBarR.position.x = 11.2;
      const hBarM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.75), M.whiteMark);
      hBarM.position.set(9.8, 1.33, 4.5);
      g.add(heliPad, hRing, hBarL, hBarR, hBarM);

      // Dải màu nhận diện phe nổi bật (Xanh dương / Đỏ)
      const banner1 = new THREE.Mesh(new THREE.BoxGeometry(20.9, 0.95, 0.38), accent);
      banner1.position.set(-4.5, 7.2, 5.35);
      const banner2 = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.78, 0.38), accent);
      banner2.position.set(-6.0, 11.8, 1.05);
      g.add(banner1, banner2);
      this.applyBuildingNationStyle(g, "hq", faction, nationId);

      return g;
    },

    // G9-CP2: Mỏ dầu cỡ lớn có bệ bê tông cao (không bao giờ chìm nửa mặt đất), tháp khoan, cò mổ bơm dầu chuyển động & 2 bồn chứa
    createOilFieldModel: function () {
      const M = this.mats;
      const g = new THREE.Group();

      // Bệ móng bê tông cốt thép dày cắm sâu vào sườn đồi cát -> vũng dầu & thiết bị luôn phẳng đẹp
      const pad = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 16), M.concrete);
      pad.position.y = -1.35;
      pad.receiveShadow = true;
      g.add(pad);
      this.addContactShadow(g, 25, 21, 0.12);

      // Vũng dầu thô đen bóng nằm nổi hoàn toàn trên bệ (không bao giờ bị cắt mất nửa như trước)
      const poolRim = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.45, 18), M.armorDark);
      poolRim.position.set(-2.6, 0.95, 0);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(4.4, 18), M.oilPool);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(-2.6, 1.20, 0);
      g.add(poolRim, pool);

      // Tháp giàn khoan thép 4 chân cao rõ nét
      [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].forEach(p => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.30, 12.2, 6), M.gunmetal);
        leg.position.set(-2.6 + p[0] * 0.72, 6.8, p[1] * 0.72);
        leg.rotation.z = p[0] > 0 ? 0.14 : -0.14;
        leg.rotation.x = p[1] > 0 ? -0.14 : 0.14;
        leg.castShadow = true;
        g.add(leg);
      });
      // Thanh giằng ngang tháp khoan
      [4.5, 8.5].forEach(ry => {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(3.2 - ry * 0.12, 0.25, 3.2 - ry * 0.12), M.gunmetal);
        brace.position.set(-2.6, ry, 0);
        g.add(brace);
      });
      const crown = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 2.4), M.craneYellow);
      crown.position.set(-2.6, 12.9, 0);
      crown.castShadow = true;
      g.add(crown);

      // Máy bơm "cò mổ" (Pumpjack) có tay đòn chuyển động lên xuống khi Công binh khai thác dầu!
      const samsonPost = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), M.armorDark);
      samsonPost.position.set(2.8, 3.0, -2.5);
      samsonPost.castShadow = true;
      g.add(samsonPost);

      const pumpArm = new THREE.Group();
      pumpArm.position.set(2.8, 5.1, -2.5);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 0.65), M.craneYellow);
      beam.castShadow = true;
      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 0.85), M.gunmetal);
      horseHead.position.set(-3.0, -0.35, 0);
      const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 1.2), M.armorDark);
      counterWeight.position.set(2.7, -0.5, 0);
      pumpArm.add(beam, horseHead, counterWeight);
      g.add(pumpArm);
      g.userData.pumpArm = pumpArm;

      // 2 bồn chứa dầu thô trụ đứng lớn nối ống dẫn thép
      [2.8, -1.6].forEach(tz => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 4.8, 14), M.oilTank);
        tank.position.set(6.4, 3.15, tz + 1.2);
        tank.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.10, 6, 14), M.gunmetal);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(6.4, 4.8, tz + 1.2);
        g.add(tank, rim);
      });
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 7.6, 8), M.steelLight);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(2.4, 1.65, 2.4);
      g.add(pipe);

      return g;
    },

    // Giàn giáo công trường 3D khi đang thi công
    createConstructionScaffolding: function (radius) {
      const M = this.mats;
      const g = new THREE.Group();
      const s = radius * 1.55;
      const h = 6.2;

      const corners = [[-s / 2, -s / 2], [s / 2, -s / 2], [-s / 2, s / 2], [s / 2, s / 2]];
      corners.forEach(p => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, h, 6), M.gunmetal);
        post.position.set(p[0], h / 2, p[1]);
        g.add(post);
      });

      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(s, 0.26, 0.26), M.craneYellow);
      bar1.position.set(0, h, -s / 2);
      const bar2 = bar1.clone(); bar2.position.z = s / 2;
      const bar3 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, s), M.craneYellow);
      bar3.position.set(-s / 2, h, 0);
      const bar4 = bar3.clone(); bar4.position.x = s / 2;
      g.add(bar1, bar2, bar3, bar4);

      return g;
    },

    // G9-CP2: Đại tu toàn bộ 7 công trình xây dựng -> TO LỚN, ĐÚNG TỶ LỆ VỚI XE TĂNG, HÌNH DÁNG QUÂN SỰ ĐẶC TRƯNG DỄ NHẬN BIẾT

    // G15: Tạo biển phân khu sắc nét bằng CanvasTexture (INF / VEH / AIR / SPC)
    createCampZoneSign: function (title, code, bgHex, accentHex) {
      const key = "camp_sign_" + code;
      if (!this._signTexCache) this._signTexCache = {};
      let tex = this._signTexCache[key];
      if (!tex) {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 128;
        const ctx = c.getContext("2d");
        ctx.fillStyle = bgHex || "#1d261e";
        ctx.fillRect(0, 0, 256, 128);
        ctx.strokeStyle = accentHex || "#b8d98c";
        ctx.lineWidth = 8;
        ctx.strokeRect(5, 5, 246, 118);
        ctx.fillStyle = accentHex || "#b8d98c";
        ctx.fillRect(10, 10, 236, 44);
        ctx.fillStyle = "#111612";
        ctx.font = "bold 30px Segoe UI, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(code, 128, 33);
        ctx.fillStyle = "#f2f6eb";
        ctx.font = "bold 28px Segoe UI, Arial, sans-serif";
        ctx.fillText(title, 128, 88);
        tex = new THREE.CanvasTexture(c);
        this._signTexCache[key] = tex;
      }

      const grp = new THREE.Group();
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6), this.mats.gunmetal);
      postL.position.set(-2.0, 1.8, 0);
      const postR = postL.clone();
      postR.position.x = 2.0;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 2.2, 0.22),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.15 })
      );
      board.position.set(0, 3.1, 0);
      board.castShadow = true;
      grp.add(postL, postR, board);
      return grp;
    },

    // G15: Cột đèn chiếu sáng nội khu trại (emissive nhẹ -> đẹp & không lag điện thoại)
    createCampLampPost: function (x, z) {
      const M = this.mats;
      const g = new THREE.Group();
      g.position.set(x, 0.9, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 6.2, 6), M.gunmetal);
      pole.position.y = 3.1;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.16), M.gunmetal);
      arm.position.set(0.55, 6.1, 0);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.42), M.headlight);
      lamp.position.set(1.05, 5.95, 0);
      g.add(pole, arm, lamp);
      return g;
    },

    // G15: Mô hình 3D Trại tập trung quân quy hoạch đầy đủ 4 phân khu (76m x 68m)
    createRallyCampModel: function (faction, nationId) {
      const M = this.mats;
      const g = new THREE.Group();
      const accent = faction === "enemy" ? M.accentRed : M.accentBlue;
      const W = 76;
      const D = 68;
      const halfW = W / 2; // 38
      const halfD = D / 2; // 34

      // 1. Nền san phẳng toàn khuôn viên cắm sâu xuống đồi (không hở chân)
      const foundation = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 4.2, D + 2), M.concrete);
      foundation.position.y = -1.35;
      foundation.receiveShadow = true;
      g.add(foundation);

      // 2. Đường nội bộ chữ thập trải nhựa tối + vạch kẻ trắng sắc nét + đường dẫn ra cổng Nam
      const roadNS = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, D + 4), M.asphaltDark);
      roadNS.position.set(0, 0.88, 2.0);
      roadNS.receiveShadow = true;
      const roadEW = new THREE.Mesh(new THREE.BoxGeometry(W - 4, 0.28, 9.6), M.asphaltDark);
      roadEW.position.set(0, 0.89, 1.0);
      roadEW.receiveShadow = true;
      g.add(roadNS, roadEW);

      // Vạch kẻ tim đường nội bộ
      for (let rz = -27; rz <= 34; rz += 7) {
        if (Math.abs(rz - 1.0) < 4.5) continue;
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 3.2), M.whiteMark);
        dash.position.set(0, 1.04, rz);
        g.add(dash);
      }
      for (let rx = -31; rx <= 31; rx += 7.5) {
        if (Math.abs(rx) < 5.5) continue;
        const dash = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 0.32), M.whiteMark);
        dash.position.set(rx, 1.04, 1.0);
        g.add(dash);
      }

      // 3. Hàng rào bao quanh 4 mặt + cọc trụ bê tông + chừa Cổng chính phía Nam rộng 22m
      const addFenceRun = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        const ang = -Math.atan2(z2 - z1, x2 - x1);

        const wallLow = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.48), M.concrete);
        wallLow.position.set(mx, 1.25, mz);
        wallLow.rotation.y = ang;
        wallLow.castShadow = true;
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.22), M.gunmetal);
        topRail.position.set(mx, 3.15, mz);
        topRail.rotation.y = ang;
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.16), M.steelLight);
        midRail.position.set(mx, 2.35, mz);
        midRail.rotation.y = ang;
        g.add(wallLow, topRail, midRail);

        const posts = Math.max(2, Math.floor(len / 7.5) + 1);
        for (let i = 0; i < posts; i++) {
          const t = i / (posts - 1);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.8, 0.46), M.armorDark);
          post.position.set(x1 + (x2 - x1) * t, 2.2, z1 + (z2 - z1) * t);
          post.castShadow = true;
          g.add(post);
        }
      };

      addFenceRun(-halfW, -halfD,  halfW, -halfD); // Bắc
      addFenceRun(-halfW, -halfD, -halfW,  halfD); // Tây
      addFenceRun( halfW, -halfD,  halfW,  halfD); // Đông
      addFenceRun(-halfW,  halfD, -11.5,   halfD); // Nam trái
      addFenceRun( 11.5,   halfD,  halfW,  halfD); // Nam phải

      // 4 Chòi canh góc
      [[-halfW + 1.5, -halfD + 1.5], [halfW - 1.5, -halfD + 1.5], [-halfW + 1.5, halfD - 1.5], [halfW - 1.5, halfD - 1.5]].forEach(cp => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.2, 2.2), M.concrete);
        leg.position.set(cp[0], 3.4, cp[1]);
        leg.castShadow = true;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.0, 3.0), M.armorDark);
        cab.position.set(cp[0], 6.8, cp[1]);
        cab.castShadow = true;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 3.6), M.armorSlate);
        roof.position.set(cp[0], 7.95, cp[1]);
        g.add(leg, cab, roof);
      });

      // Cổng chính phía Nam: khung cổng vòm cao (xe ICBM đi lọt thoải mái) + 2 chốt gác + thanh barie mở
      [-12.6, 12.6].forEach(gx => {
        const booth = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.2, 2.8), M.armorSlate);
        booth.position.set(gx, 2.4, halfD - 0.8);
        booth.castShadow = true;
        const bGlass = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.95, 2.95), M.glass);
        bGlass.position.set(gx, 3.0, halfD - 0.8);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.2, 1.1), M.gunmetal);
        pillar.position.set(gx > 0 ? 10.8 : -10.8, 4.9, halfD);
        pillar.castShadow = true;
        g.add(booth, bGlass, pillar);
      });
      const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(23.0, 1.2, 1.3), M.armorDark);
      gateBeam.position.set(0, 9.1, halfD);
      gateBeam.castShadow = true;
      const gateBanner = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.72, 1.45), accent);
      gateBanner.position.set(0, 9.1, halfD);
      g.add(gateBeam, gateBanner);

      // Thanh chắn barie nâng cao (đang mở cho quân ra vào tự do)
      const barrierArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 0.24), M.hazardYellow);
      barrierArm.position.set(-10.2, 4.2, halfD + 0.9);
      barrierArm.rotation.z = 0.22;
      g.add(barrierArm);

      // ==================== KHU 1: KHU BỘ BINH (TÂY NAM) ====================
      const infPad = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.22, 24.5), M.dustSkirt);
      infPad.position.set(-22.0, 0.86, 19.5);
      infPad.receiveShadow = true;
      g.add(infPad);

      // Đường đi bộ lát bê tông dẫn từ đường trục vào 2 lều bộ binh
      const infWalk = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.08, 2.4), M.concrete);
      infWalk.position.set(-18.5, 0.99, 19.8);
      g.add(infWalk);

      // 2 Lều trại quân đội mái vòm vải bạt ô-liu (nằm gọn sát vách Tây x = -33.8)
      [14.0, 25.5].forEach(tz => {
        const tentBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.0, 7.2), M.armorOlive);
        tentBase.position.set(-33.8, 1.95, tz);
        tentBase.castShadow = true; tentBase.receiveShadow = true;
        const tentRoof = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 7.4, 10, 1, false, 0, Math.PI), M.canvas);
        tentRoof.rotation.x = Math.PI / 2;
        tentRoof.scale.set(1, 1, 0.65);
        tentRoof.position.set(-33.8, 2.9, tz);
        tentRoof.castShadow = true;
        const tentDoor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.9, 2.0), M.hollowDark);
        tentDoor.position.set(-31.55, 1.85, tz);
        g.add(tentBase, tentRoof, tentDoor);
      });

      // Hàng bao cát, thùng đạn & giá trang bị nhỏ trong khu bộ binh
      const infSandbag = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 5.2), M.sandbagMat);
      infSandbag.position.set(-30.2, 1.4, 19.8);
      infSandbag.castShadow = true;
      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.4), M.armorOlive);
      crate1.position.set(-33.5, 1.48, 31.2);
      crate1.castShadow = true;
      g.add(infSandbag, crate1);

      const signInf = this.createCampZoneSign("BỘ BINH", "INF", "#1b2b1d", "#7ed984");
      signInf.position.set(-10.5, 0.85, 7.6);
      g.add(signInf);

      // ==================== KHU 2: KHU XE CƠ GIỚI (ĐÔNG NAM) ====================
      const vehPad = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.24, 24.5), M.asphaltDark);
      vehPad.position.set(22.0, 0.87, 19.5);
      vehPad.receiveShadow = true;
      g.add(vehPad);

      // 6 ô đỗ xe sơn vạch vàng sắc nét + gờ chắn bánh bê tông (khớp 100% tọa độ SLOT_TEMPLATES.vehicle)
      const vehSlots = [[12.5, 11.5], [22.5, 11.5], [32.5, 11.5], [12.5, 26.5], [22.5, 26.5], [32.5, 26.5]];
      vehSlots.forEach(vs => {
        const vx = vs[0], vz = vs[1];
        [-4.2, 4.2].forEach(ox => {
          const line = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 11.2), M.hazardYellow);
          line.position.set(vx + ox, 1.02, vz);
          g.add(line);
        });
        const stopBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 0.55), M.concrete);
        stopBar.position.set(vx, 1.14, vz + 5.1);
        g.add(stopBar);
      });

      const signVeh = this.createCampZoneSign("CƠ GIỚI", "VEH", "#2b2418", "#f0c24b");
      signVeh.position.set(11.0, 0.85, 7.6);
      g.add(signVeh);

      // ==================== KHU 3: KHU KHÔNG QUÂN (TÂY BẮC) ====================
      const airPad = new THREE.Mesh(new THREE.BoxGeometry(29.5, 0.26, 26.5), M.asphaltDark);
      airPad.position.set(-22.0, 0.88, -18.5);
      airPad.receiveShadow = true;
      g.add(airPad);

      // 2 ô đỗ Máy bay chiến đấu sơn vạch trắng (hàng Bắc z = -24, cách tâm 17m)
      [-29.5, -12.5].forEach(ax => {
        [-6.4, 6.4].forEach(ox => {
          const sLine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 10.6), M.whiteMark);
          sLine.position.set(ax + ox, 1.04, -24.0);
          g.add(sLine);
        });
        const noseMark = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.06, 0.32), M.whiteMark);
        noseMark.position.set(ax, 1.04, -29.1);
        g.add(noseMark);
      });

      // 2 bãi đáp Trực thăng chữ H vàng nổi bật (hàng Nam z = -10.5, cách tâm 17m)
      [-29.5, -12.5].forEach(hx => {
        const hRing = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.9, 20), M.hazardYellow);
        hRing.rotation.x = -Math.PI / 2;
        hRing.position.set(hx, 1.05, -10.5);
        const hL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 4.0), M.whiteMark);
        hL.position.set(hx - 1.25, 1.05, -10.5);
        const hR = hL.clone(); hR.position.x = hx + 1.25;
        const hM = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 0.65), M.whiteMark);
        hM.position.set(hx, 1.05, -10.5);
        g.add(hRing, hL, hR, hM);
      });

      // Ống gió sân bay (windsock) góc Tây Bắc
      const windPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.5, 6), M.steelLight);
      windPole.position.set(-35.2, 4.1, -30.2);
      const windCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 8), M.warhead);
      windCone.rotation.z = -Math.PI / 2;
      windCone.position.set(-33.9, 7.1, -30.2);
      g.add(windPole, windCone);

      const signAir = this.createCampZoneSign("KHÔNG QUÂN", "AIR", "#18242e", "#63c8f2");
      signAir.position.set(-10.5, 0.85, -5.2);
      g.add(signAir);

      // ==================== KHU 4: KHU ĐƠN VỊ ĐẶC BIỆT (ĐÔNG BẮC) ====================
      const spcPad = new THREE.Mesh(new THREE.BoxGeometry(29.5, 0.28, 26.5), M.concrete);
      spcPad.position.set(22.0, 0.89, -18.5);
      spcPad.receiveShadow = true;
      g.add(spcPad);

      // 2 bãi chờ lớn (ICBM / Phòng không cố định) với viền cảnh báo vàng-đen
      [15.0, 28.5].forEach(sx => {
        const inner = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.06, 21.0), M.asphaltDark);
        inner.position.set(sx, 1.04, -18.5);
        const frameN = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.08, 0.55), M.hazardYellow);
        frameN.position.set(sx, 1.06, -29.0);
        const frameS = frameN.clone(); frameS.position.z = -8.0;
        const frameW = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 21.0), M.hazardYellow);
        frameW.position.set(sx - 5.5, 1.06, -18.5);
        const frameE = frameW.clone(); frameE.position.x = sx + 5.5;
        g.add(inner, frameN, frameS, frameW, frameE);
      });

      // Nhà điều hành & hầm kỹ thuật nhỏ ở góc Đông Bắc (x = +34.2, z = -29.5)
      const cmdHut = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 4.8), M.armorSlate);
      cmdHut.position.set(34.2, 2.7, -29.5);
      cmdHut.castShadow = true;
      const cmdBand = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.55, 0.26), accent);
      cmdBand.position.set(34.2, 4.0, -27.05);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), M.taillight);
      beacon.position.set(34.2, 4.9, -29.5);
      g.add(cmdHut, cmdBand, beacon);

      const signSpc = this.createCampZoneSign("ĐẶC BIỆT", "SPC", "#2e1b18", "#f07c65");
      signSpc.position.set(11.0, 0.85, -5.2);
      g.add(signSpc);

      // 4. Đèn chiếu sáng tại ngã tư trung tâm & hai bên cổng chính
      [[-7.5, -5.5], [7.5, -5.5], [-7.5, 7.2], [7.5, 7.2], [-10.2, 31.8], [10.2, 31.8]].forEach(lp => {
        g.add(this.createCampLampPost(lp[0], lp[1]));
      });

      this.addContactShadow(g, W + 10, D + 10, 0.10);
      this.applyBuildingNationStyle(g, "rally_camp", faction, nationId);
      return g;
    },

    createBuildingModel: function (typeId, faction, nationId) {
      if (typeId === "hq") return this.createHQModel(faction, nationId);
      if (typeId === "rally_camp") return this.createRallyCampModel(faction, nationId);
      const M = this.mats;
      const g = new THREE.Group();
      const accent = faction === "enemy" ? M.accentRed : M.accentBlue;

      switch (typeId) {
        // 1. NHÀ MÁY BỘ BINH (BARRACKS): Doanh trại đôi mái vòm + chòi canh + sân tập + hàng bao cát (~26m x 22m)
        case "barracks": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(26, 3.8, 22), M.concrete);
          base.position.y = -1.2;
          base.receiveShadow = true;
          g.add(base);

          const yard = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.3, 20.8), M.asphaltDark);
          yard.position.y = 0.78;
          yard.receiveShadow = true;
          g.add(yard);

          // 2 dãy nhà lính mái vòm quân sự (Quonset barracks) song song
          [-5.2, 5.2].forEach(bx => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.6, 12.6), M.armorOlive);
            wall.position.set(bx, 2.7, -2.5);
            wall.castShadow = true; wall.receiveShadow = true;
            const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 12.8, 12, 1, false, 0, Math.PI), M.armorDark);
            archRoof.rotation.x = Math.PI / 2;
            archRoof.scale.set(1, 1, 0.55);
            archRoof.position.set(bx, 4.45, -2.5);
            archRoof.castShadow = true;
            const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.3), M.hollowDark);
            door.position.set(bx, 2.2, 3.85);
            const band = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.55, 0.3), accent);
            band.position.set(bx, 4.1, 3.9);
            g.add(wall, archRoof, door, band);
          });

          // Hành lang nối giữa 2 dãy nhà + chòi canh góc phải
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 5.5), M.concrete);
          bridge.position.set(0, 2.4, -3.5);
          bridge.castShadow = true;
          g.add(bridge);

          const watchBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 7.2, 3.4), M.concrete);
          watchBase.position.set(10.2, 4.4, 7.2);
          watchBase.castShadow = true;
          const watchCab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 4.2), M.armorDark);
          watchCab.position.set(10.2, 8.6, 7.2);
          watchCab.castShadow = true;
          const watchGlass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 4.4), M.glass);
          watchGlass.position.set(10.2, 8.7, 7.2);
          g.add(watchBase, watchCab, watchGlass);

          // Tường bao cát cổng doanh trại + cột cờ phe
          const sbL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.4, 1.4), M.sandbagMat);
          sbL.position.set(-6.5, 1.5, 9.4);
          sbL.castShadow = true;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 10.5, 6), M.steelLight);
          pole.position.set(-10.8, 5.8, 8.2);
          const flag = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.12), accent);
          flag.position.set(-9.2, 10.0, 8.2);
          g.add(sbL, pole, flag);
          break;
        }

        // 2. XƯỞNG CƠ GIỚI (FACTORY): Nhà xưởng lắp ráp xe tăng khổng lồ (~32m x 26m), cửa xe rộng hơn xe tăng, cầu trục, ống khói
        case "factory": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(32, 4.0, 26), M.concrete);
          base.position.y = -1.25;
          base.receiveShadow = true;
          g.add(base);

          const apron = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.35, 24.6), M.asphaltDark);
          apron.position.y = 0.85;
          apron.receiveShadow = true;
          g.add(apron);

          // Khối nhà xưởng thép lớn phía sau
          const hall = new THREE.Mesh(new THREE.BoxGeometry(24.5, 8.6, 15.8), M.armorSlate);
          hall.position.set(-1.5, 5.2, -3.5);
          hall.castShadow = true; hall.receiveShadow = true;
          g.add(hall);

          // Mái xưởng răng cưa / giàn khung thép công nghiệp
          [-8.5, -1.5, 5.5].forEach(rx => {
            const ridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 16.0), M.armorDark);
            ridge.position.set(rx, 10.1, -3.5);
            ridge.rotation.z = 0.16;
            ridge.castShadow = true;
            g.add(ridge);
          });

          // Cửa xuất xưởng xe tăng SIÊU RỘNG (13m) có khung vạch vàng cảnh báo & cầu dẫn dốc
          const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(13.2, 6.2, 0.6), M.hollowDark);
          bayDoor.position.set(-1.5, 4.0, 4.5);
          const hazardL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.5, 0.8), M.hazardYellow);
          hazardL.position.set(-8.4, 4.1, 4.5);
          const hazardR = hazardL.clone(); hazardR.position.x = 5.4;
          const hazardTop = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.85, 0.8), M.hazardYellow);
          hazardTop.position.set(-1.5, 7.35, 4.5);
          g.add(bayDoor, hazardL, hazardR, hazardTop);

          // Đường dẫn xuất xe vạch vàng kéo dài ra sân trước
          const exitLane = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.12, 7.6), M.concrete);
          exitLane.position.set(-1.5, 1.04, 8.6);
          exitLane.receiveShadow = true;
          g.add(exitLane);

          // Cầu trục vàng nhô ra ngoài cửa xưởng để cẩu tháp pháo xe tăng
          [-7.5, 4.5].forEach(gx => {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 6.5), M.craneYellow);
            rail.position.set(gx, 7.6, 7.4);
            rail.castShadow = true;
            g.add(rail);
          });
          const craneCross = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.8, 1.2), M.craneYellow);
          craneCross.position.set(-1.5, 8.1, 8.6);
          craneCross.castShadow = true;
          g.add(craneCross);

          // 2 ống khói công nghiệp lớn bên sườn phải + bồn dầu phụ
          [-6.5, -1.5].forEach(cz => {
            const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, 13.5, 10), M.gunmetal);
            stack.position.set(12.6, 7.4, cz);
            stack.castShadow = true;
            g.add(stack);
          });
          const band = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.9, 0.35), accent);
          band.position.set(-1.5, 8.8, 4.55);
          g.add(band);
          break;
        }

        // 3. SÂN BAY QUÂN SỰ (AIRFIELD): Đường băng nhựa dài có vạch sơn trắng, 2 nhà chứa mái vòm, đài không lưu cao (~44m x 32m)
        case "airfield": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(44, 3.8, 32), M.concrete);
          base.position.y = -1.25;
          base.receiveShadow = true;
          g.add(base);

          // Đường băng nhựa chính nằm giữa rộng rãi
          const runway = new THREE.Mesh(new THREE.BoxGeometry(42.4, 0.36, 13.5), M.asphaltDark);
          runway.position.set(0, 0.82, 4.5);
          runway.receiveShadow = true;
          g.add(runway);

          // Vạch kẻ tim đường băng & vạch đầu đường băng ("piano keys") đặc trưng sân bay
          for (let dx = -16; dx <= 16; dx += 6.4) {
            const dash = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.55), M.whiteMark);
            dash.position.set(dx, 1.03, 4.5);
            g.add(dash);
          }
          [-19.5, 19.5].forEach(ex => {
            for (let tz = -3.8; tz <= 3.8; tz += 1.9) {
              const key = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.75), M.whiteMark);
              key.position.set(ex, 1.03, 4.5 + tz);
              g.add(key);
            }
          });

          // 2 nhà chứa máy bay (Hangar) mái vòm thép lớn phía Bắc đường băng
          [-12.5, 0.5].forEach(hx => {
            const hangar = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 11.2, 14, 1, false, 0, Math.PI), M.airGray);
            hangar.rotation.x = Math.PI / 2;
            hangar.scale.set(1, 1, 0.82);
            hangar.position.set(hx, 0.9, -8.5);
            hangar.castShadow = true;
            const door = new THREE.Mesh(new THREE.BoxGeometry(8.6, 4.2, 0.35), M.hollowDark);
            door.position.set(hx, 2.9, -2.85);
            const strip = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.65, 0.35), accent);
            strip.position.set(hx, 5.2, -2.85);
            g.add(hangar, door, strip);
          });

          // Đài không lưu (ATC Tower) cao vút có buồng kính 360 độ & radar quay
          const atcShaft = new THREE.Mesh(new THREE.BoxGeometry(5.0, 12.0, 5.0), M.concrete);
          atcShaft.position.set(15.2, 6.8, -8.8);
          atcShaft.castShadow = true;
          const atcCab = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.6, 6.6), M.glass);
          atcCab.position.set(15.2, 13.4, -8.8);
          const atcRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.7, 7.2), M.armorDark);
          atcRoof.position.set(15.2, 15.0, -8.8);
          const radarGrp = new THREE.Group();
          radarGrp.position.set(15.2, 16.4, -8.8);
          const atcDish = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 0.4), M.steelLight);
          radarGrp.add(atcDish);
          g.add(atcShaft, atcCab, atcRoof, radarGrp);
          g.userData.radarDish = radarGrp;

          // Sân đỗ phụ vạch vàng phía Nam
          const apronStripe = new THREE.Mesh(new THREE.BoxGeometry(36, 0.1, 0.75), accent);
          apronStripe.position.set(0, 1.03, 13.5);
          g.add(apronStripe);
          break;
        }

        // 4. TRUNG TÂM TÊN LỬA (MISSILE CENTER): Hầm phóng ICBM bát giác khổng lồ, cửa hầm mở hé lộ đầu đạn đỏ (~30m x 28m)
        case "missile_center": {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 16.8, 4.2, 8), M.concrete);
          base.position.y = -1.2;
          base.receiveShadow = true;
          g.add(base);

          // Vành đai hầm phóng bọc thép + sọc cảnh báo vàng
          const collar = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8.8, 2.6, 12), M.armorDark);
          collar.position.set(0, 2.1, -1.0);
          collar.castShadow = true;
          const pit = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 2.75, 14), M.hollowDark);
          pit.position.set(0, 2.1, -1.0);
          const warnRing = new THREE.Mesh(new THREE.RingGeometry(7.6, 9.0, 16), M.hazardYellow);
          warnRing.rotation.x = -Math.PI / 2;
          warnRing.position.set(0, 0.98, -1.0);
          g.add(collar, pit, warnRing);

          // 2 cánh cửa hầm thép nặng mở sang hai bên
          [-6.8, 6.8].forEach(dx => {
            const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.9, 9.6), M.armorSlate);
            blastDoor.position.set(dx, 3.6, -1.0);
            blastDoor.rotation.z = dx > 0 ? -0.35 : 0.35;
            blastDoor.castShadow = true;
            g.add(blastDoor);
          });

          // Thân & đầu đạn ICBM lớn nhô lên từ trong hầm phóng -> nhận biết ngay lập tức
          const mBody = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 6.2, 14), M.whiteMark);
          mBody.position.set(0, 4.8, -1.0);
          mBody.castShadow = true;
          const mTip = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5.6, 14), M.warhead);
          mTip.position.set(0, 10.7, -1.0);
          mTip.castShadow = true;
          g.add(mBody, mTip);

          // Boong-ke điều khiển phóng + cột ăng-ten đo xa
          const bunker = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.2, 6.4), M.concrete);
          bunker.position.set(-7.8, 3.0, 7.6);
          bunker.castShadow = true;
          const band = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.75, 0.35), accent);
          band.position.set(-7.8, 4.6, 10.85);
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 11.5, 6), M.gunmetal);
          mast.position.set(9.2, 6.5, 6.5);
          g.add(bunker, band, mast);
          break;
        }

        // 5. TRUNG TÂM PHÒNG KHÔNG (AA CENTER): Mái vòm radar trắng lớn + tháp radar xoay + bệ tên lửa SAM dự phòng (~26m x 26m)
        case "aa_center": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(26, 3.8, 26), M.concrete);
          base.position.y = -1.2;
          base.receiveShadow = true;
          g.add(base);

          const deck = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.3, 24.6), M.asphaltDark);
          deck.position.y = 0.8;
          deck.receiveShadow = true;
          g.add(deck);

          // Mái vòm radar cầu trắng đặc trưng trạm phòng không hiện đại
          const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 2.4, 14), M.concrete);
          domeBase.position.set(-5.2, 2.1, -3.5);
          domeBase.castShadow = true;
          const dome = new THREE.Mesh(new THREE.SphereGeometry(5.4, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), M.radomeWhite);
          dome.position.set(-5.2, 3.2, -3.5);
          dome.castShadow = true;
          g.add(domeBase, dome);

          // Tháp radar cảnh giới cao có giàn radar quay
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 10.5, 8), M.gunmetal);
          mast.position.set(6.5, 6.1, -4.5);
          mast.castShadow = true;
          const radarGroup = new THREE.Group();
          radarGroup.position.set(6.5, 11.8, -4.5);
          const dish = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.8, 0.65), M.airGray);
          dish.castShadow = true;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 0.9), M.hazardYellow);
          frame.position.y = 1.5;
          radarGroup.add(dish, frame);
          g.add(mast, radarGroup);
          g.userData.radarDish = radarGroup;

          // Boong-ke tác chiến + giàn ống SAM trưng bày phía trước
          const ops = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.8, 6.4), M.armorSlate);
          ops.position.set(-3.5, 2.8, 7.2);
          ops.castShadow = true;
          const band = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.65, 0.35), accent);
          band.position.set(-3.5, 4.2, 10.45);
          g.add(ops, band);

          const samPod = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 5.2), M.missileBody);
          samPod.position.set(6.8, 2.8, 6.5);
          samPod.rotation.x = -0.45;
          samPod.castShadow = true;
          g.add(samPod);
          break;
        }

        // 6. KHO HẬU CẦN (SUPPLY DEPOT): 4 bồn chứa nhiên liệu lớn nối ống + mái che kho hàng & thùng đạn (~25m x 22m)
        case "supply_depot": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(25, 3.8, 22), M.concrete);
          base.position.y = -1.2;
          base.receiveShadow = true;
          g.add(base);

          const yard = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.3, 20.6), M.asphaltDark);
          yard.position.y = 0.8;
          yard.receiveShadow = true;
          g.add(yard);

          // 4 bồn chứa nhiên liệu trụ nằm ngang cỡ lớn màu vàng đất + đai thép
          [-8.2, -2.8, 2.8, 8.2].forEach(tx => {
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 8.8, 14), M.oilTank);
            tank.rotation.x = Math.PI / 2;
            tank.position.set(tx, 3.2, -4.4);
            tank.castShadow = true;
            const cradle = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 7.6), M.concrete);
            cradle.position.set(tx, 1.5, -4.4);
            g.add(tank, cradle);
          });

          // Ống gom nhiên liệu chạy ngang nối cả 4 bồn
          const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 19.5, 8), M.steelLight);
          manifold.rotation.z = Math.PI / 2;
          manifold.position.set(0, 2.2, 0.6);
          g.add(manifold);

          // Nhà kho bốc dỡ hàng + mái tôn & thùng hàng quân sự phía trước
          const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.5, 7.2), M.canvas);
          shedRoof.position.set(0, 5.2, 5.8);
          shedRoof.castShadow = true;
          [-9.0, 0, 9.0].forEach(px => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.4, 6), M.gunmetal);
            col.position.set(px, 3.0, 9.0);
            const colB = col.clone(); colB.position.z = 2.6;
            g.add(col, colB);
          });
          [-5.5, -2.2, 2.4, 5.6].forEach((cx, ci) => {
            const crate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0 + (ci % 2) * 0.8, 2.4), ci % 2 === 0 ? M.armorOlive : M.sandbagMat);
            crate.position.set(cx, 2.0, 5.8);
            crate.castShadow = true;
            g.add(crate);
          });
          const band = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.6, 0.3), accent);
          band.position.set(0, 5.2, 9.5);
          g.add(shedRoof, band);
          break;
        }

        // 7. TRẠM SỬA CHỮA (REPAIR BAY): Sân sửa chữa rộng + cầu trục giàn thép vàng khổng lồ + xưởng cơ khí (~26m x 23m)
        case "repair_bay": {
          const base = new THREE.Mesh(new THREE.BoxGeometry(26, 3.8, 23), M.concrete);
          base.position.y = -1.2;
          base.receiveShadow = true;
          g.add(base);

          const pad = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.35, 21.6), M.asphaltDark);
          pad.position.y = 0.82;
          pad.receiveShadow = true;
          g.add(pad);

          // Sàn nâng thủy lực vạch vàng đen ở giữa sân sửa xe
          const liftPad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.25, 13.5), M.concrete);
          liftPad.position.set(2.5, 1.05, 1.5);
          [-2.5, 7.5].forEach(rx => {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 13.8), M.hazardYellow);
            stripe.position.set(rx, 1.18, 1.5);
            g.add(stripe);
          });
          g.add(liftPad);

          // Cầu trục giàn thép công nghiệp màu vàng cực dễ nhận biết
          [-5.2, 10.2].forEach(px => {
            [-3.5, 6.5].forEach(pz => {
              const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8.6, 1.2), M.gunmetal);
              pillar.position.set(px, 5.2, pz);
              pillar.castShadow = true;
              g.add(pillar);
            });
            const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 11.4), M.craneYellow);
            sideBeam.position.set(px, 9.5, 1.5);
            sideBeam.castShadow = true;
            g.add(sideBeam);
          });
          const gantry = new THREE.Mesh(new THREE.BoxGeometry(16.6, 1.25, 2.8), M.craneYellow);
          gantry.position.set(2.5, 10.2, 1.5);
          gantry.castShadow = true;
          g.add(gantry);

          // Xưởng kỹ thuật bên trái cầu trục
          const workshop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.2, 14.5), M.armorSlate);
          workshop.position.set(-9.2, 3.5, -1.5);
          workshop.castShadow = true;
          const band = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.65, 0.35), accent);
          band.position.set(-9.2, 5.4, 5.85);
          g.add(workshop, band);
          break;
        }
      }

      const bSpecAO = Game.getBuildingSpec ? Game.getBuildingSpec(typeId) : null;
      const aoSpan = bSpecAO ? (bSpecAO.radius * 2.45) : 30;
      this.addContactShadow(g, aoSpan, aoSpan * 0.92, 0.12);
      this.applyBuildingNationStyle(g, typeId, faction, nationId);
      return g;
    },

    addDetailedWheels: function (group, zPositions, halfTrack, radius, isDetailed, wheelList) {
      const M = this.mats;
      const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.56, isDetailed ? 14 : 10);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.60, 8);
      rimGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.64, 6);
      hubGeo.rotateZ(Math.PI / 2);

      zPositions.forEach(z => {
        [-halfTrack, halfTrack].forEach(x => {
          const wPivot = new THREE.Group();
          wPivot.position.set(x, radius, z);
          const tire = new THREE.Mesh(tireGeo, M.rubber);
          tire.castShadow = true;
          wPivot.add(tire);

          if (isDetailed) {
            const rim = new THREE.Mesh(rimGeo, M.steelLight);
            const hub = new THREE.Mesh(hubGeo, M.gunmetal);
            wPivot.add(rim, hub);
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
          [length * 0.52, height * 0.60], [length * 0.44, height],
          [-length * 0.44, height], [-length * 0.52, height * 0.60]
        ];
        const track = this.createSlopedHull(trackProfile, 0.72, M.rubber, 0.03);
        track.position.set(x, 0, 0);
        group.add(track);

        // Giáp hông phản ứng nổ ERA (tạo đường nét quân sự hiện đại)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.82, height * 0.45, length * 0.98), M.dustSkirt);
        skirt.position.set(x, height * 0.90, 0);
        skirt.castShadow = true;
        group.add(skirt);

        if (isDetailed) {
          for (let k = 0; k < 4; k++) {
            const era = new THREE.Mesh(new THREE.BoxGeometry(0.14, height * 0.36, length * 0.18), M.eraBlock);
            era.position.set(x + (x > 0 ? 0.42 : -0.42), height * 0.92, -length * 0.30 + k * (length * 0.21));
            era.castShadow = true;
            group.add(era);
          }
          // 5 bánh đỡ + bánh dẫn động & bánh căng xích quay
          const rwGeo = new THREE.CylinderGeometry(height * 0.34, height * 0.34, 0.76, 8);
          rwGeo.rotateZ(Math.PI / 2);
          for (let i = 0; i < 6; i++) {
            const wz = -length * 0.38 + (i / 5) * (length * 0.76);
            const rw = new THREE.Mesh(rwGeo, (i === 0 || i === 5) ? M.steelLight : M.gunmetal);
            rw.position.set(x, (i === 0 || i === 5) ? height * 0.54 : height * 0.36, wz);
            group.add(rw);
            if (group.userData && group.userData._wheels) group.userData._wheels.push(rw);
          }
        }
      });
    },

    // G9: Quân nhân 3D chi tiết cao (giày, gối, giáp thân, túi đạn, mũ + kính bảo hộ, găng tay, súng có báng/hộp tiếp đạn/ống ngắm)
    createSoldierMesh: function (x, z, role, isDetailed) {
      const M = this.mats;
      const g = new THREE.Group();
      g.position.set(x, 0, z);

      const suit = role === "recon" ? M.uniformRecon : (role === "engineer" ? M.uniformOlive : M.uniformTan);
      const helmetMat = role === "engineer" ? M.helmetEng : M.armorOlive;

      // 2 chân có khớp hông + ủng chiến đấu
      const makeLeg = (lx) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, 0.76, 0);
        const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.62, 7), suit);
        legMesh.position.y = -0.31;
        legMesh.castShadow = true;
        legPivot.add(legMesh);

        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.25), M.rubber);
        boot.position.set(0, -0.68, 0.04);
        boot.castShadow = true;
        legPivot.add(boot);

        if (isDetailed) {
          const knee = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.08), M.armorDark);
          knee.position.set(0, -0.38, 0.08);
          legPivot.add(knee);
        }
        return legPivot;
      };

      const leftLeg = makeLeg(-0.14);
      const rightLeg = makeLeg(0.14);
      g.add(leftLeg, rightLeg);

      // Cụm thân trên + áo giáp chống đạn + túi trang bị + đầu + mũ có kính bảo hộ
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 0.76, 0);
      g.add(torsoGroup);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.62, 8), suit);
      torso.scale.set(1.15, 1, 0.74);
      torso.position.y = 0.28;
      torso.castShadow = true;
      torsoGroup.add(torso);

      // Áo giáp plate carrier + 3 túi đạn ngực
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.34), M.armorDark);
      vest.position.set(0, 0.32, 0.02);
      vest.castShadow = true;
      torsoGroup.add(vest);

      if (isDetailed) {
        [-0.12, 0, 0.12].forEach(px => {
          const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.08), M.canvas);
          pouch.position.set(px, 0.22, 0.20);
          torsoGroup.add(pouch);
        });
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.20), role === "engineer" ? M.oilTank : M.canvas);
        pack.position.set(0, 0.32, -0.24);
        pack.castShadow = true;
        torsoGroup.add(pack);
        if (role === "recon") {
          const radioAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.75, 4), M.gunmetal);
          radioAnt.position.set(-0.14, 0.80, -0.24);
          torsoGroup.add(radioAnt);
        }
      }

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.72, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), M.skinTone);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.64), helmetMat);
      helmet.position.y = 0.03;
      helmet.castShadow = true;
      headGroup.add(head, helmet);

      if (isDetailed) {
        const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.09), M.glass);
        goggles.position.set(0, 0.06, 0.15);
        headGroup.add(goggles);
      }
      torsoGroup.add(headGroup);

      // 2 tay có khớp vai + găng tay
      const makeArm = (ax) => {
        const armPivot = new THREE.Group();
        armPivot.position.set(ax, 0.50, 0);
        const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.50, 6), suit);
        armMesh.position.y = -0.24;
        armMesh.castShadow = true;
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 6), M.rubber);
        glove.position.y = -0.50;
        armPivot.add(armMesh, glove);
        return armPivot;
      };

      const leftArm = makeArm(-0.29);
      const rightArm = makeArm(0.29);
      torsoGroup.add(leftArm, rightArm);

      let weaponObj = null;
      if (role !== "engineer") {
        // Súng trường tấn công / Súng bắn tỉa trinh sát có cấu tạo chi tiết (báng, thân, hộp tiếp đạn, nòng, ống ngắm)
        const gun = new THREE.Group();
        gun.position.set(-0.04, -0.26, 0.30);

        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.44), M.gunmetal);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.28), M.rubber);
        stock.position.set(0, -0.02, -0.32);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.20, 0.09), M.armorDark);
        mag.position.set(0, -0.14, 0.06);
        mag.rotation.x = 0.18;
        const barrelLen = role === "recon" ? 0.68 : 0.48;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, barrelLen, 6), M.gunmetal);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.02, 0.22 + barrelLen / 2);
        gun.add(receiver, stock, mag, barrel);

        if (isDetailed) {
          const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, role === "recon" ? 0.26 : 0.14, 6), M.glass);
          scope.rotation.x = Math.PI / 2;
          scope.position.set(0, 0.10, 0.02);
          gun.add(scope);
        }

        rightArm.add(gun);
        weaponObj = gun;
        g.userData.muzzle = this.addAnchor(gun, 0, 0.02, 0.22 + barrelLen + 0.05);
      } else {
        // Dụng cụ công binh (cờ lê / máy hàn dã chiến)
        const tool = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), M.steelLight);
        tool.position.set(-0.02, -0.30, 0.22);
        rightArm.add(tool);
        weaponObj = tool;
      }

      g.userData.rig = {
        root: g,
        leftLeg: leftLeg,
        rightLeg: rightLeg,
        leftArm: leftArm,
        rightArm: rightArm,
        torsoGroup: torsoGroup,
        head: headGroup,
        weapon: weaponObj,
        phaseOffset: Math.random() * Math.PI * 2
      };

      return g;
    },

    buildUnitGeometry: function (typeId, isDetailed, faction, nationId) {
      const M = this.mats;
      const g = new THREE.Group();
      const anim = {
        muzzleAnchors: [],
        bombMeshes: [],
        bombAnchors: [],
        icbmMissile: null,
        soldiers: [],
        wheels: [],
        turret: null,
        barrelPitch: null,
        barrel: null,
        bodyGroup: null,
        tailRotor: null,
        afterburners: []
      };
      g.userData._wheels = anim.wheels;

      switch (typeId) {
        // 1. CÔNG BINH
        case "engineer": {
          const e1 = this.createSoldierMesh(-0.58, 0.25, "engineer", isDetailed);
          const e2 = this.createSoldierMesh(0.58, -0.25, "engineer", isDetailed);
          g.add(e1, e2);
          anim.soldiers.push(e1.userData.rig, e2.userData.rig);
          break;
        }
        // 2. BỘ BINH
        case "infantry": {
          const s1 = this.createSoldierMesh(0, 0.68, "infantry", isDetailed);
          const s2 = this.createSoldierMesh(-0.92, -0.52, "infantry", isDetailed);
          const s3 = this.createSoldierMesh(0.92, -0.52, "infantry", isDetailed);
          g.add(s1, s2, s3);
          anim.soldiers.push(s1.userData.rig, s2.userData.rig, s3.userData.rig);
          anim.muzzleAnchors.push(s1.userData.muzzle, s2.userData.muzzle, s3.userData.muzzle);
          break;
        }
        // 3. TRINH SÁT
        case "recon": {
          const s1 = this.createSoldierMesh(-0.58, 0.22, "recon", isDetailed);
          const s2 = this.createSoldierMesh(0.58, -0.26, "recon", isDetailed);
          g.add(s1, s2);
          anim.soldiers.push(s1.userData.rig, s2.userData.rig);
          anim.muzzleAnchors.push(s1.userData.muzzle, s2.userData.muzzle);
          const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.36, 1.15, 6), M.gunmetal);
          tripod.position.set(0, 0.58, 0.72);
          g.add(tripod);
          const optics = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.50, 8), M.glass);
          optics.rotation.x = Math.PI / 2;
          optics.position.set(0, 1.2, 0.76);
          g.add(optics);
          break;
        }
        // 4. XE CHỞ DẦU (G9: cabin chi tiết, đèn, gương, ống xả, bồn trụ có đai thép & sàn công tác)
        case "oil_truck": {
          this.addDetailedWheels(g, [-2.15, -0.82, 2.0], 1.26, 0.58, isDetailed, anim.wheels);
          const bodyGroup = new THREE.Group();
          const cabMat = this.pickArmorVariant(M.armorOlive);
          const cabProfile = [[0.92, 0.80], [3.05, 0.80], [3.15, 1.58], [2.72, 2.44], [1.02, 2.44]];
          bodyGroup.add(this.createSlopedHull(cabProfile, 2.16, cabMat, 0.06));
          const glass = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.58, 0.14), M.glass);
          glass.position.set(0, 2.06, 2.94);
          glass.rotation.x = -0.22;
          bodyGroup.add(glass);

          // Cản trước, lưới tản nhiệt, đèn pha & đèn hậu
          const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.34, 0.32), M.gunmetal);
          bumper.position.set(0, 0.88, 3.22);
          bodyGroup.add(bumper);
          [-0.86, 0.86].forEach(lx => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.10), M.headlight);
            hl.position.set(lx, 1.24, 3.16);
            const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.10), M.taillight);
            tl.position.set(lx, 1.05, -3.02);
            bodyGroup.add(hl, tl);
          });

          const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.46, 4.1), M.armorDark);
          chassis.position.set(0, 1.02, -1.05);
          bodyGroup.add(chassis);

          // Bồn chứa dầu hình trụ ngang + 3 đai thép & cửa van trên nóc
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 3.85, 14), M.oilTank);
          tank.rotation.x = Math.PI / 2;
          tank.position.set(0, 2.10, -1.05);
          tank.castShadow = true;
          bodyGroup.add(tank);

          if (isDetailed) {
            [-2.3, -1.05, 0.2].forEach(bz => {
              const band = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.055, 6, 14), M.gunmetal);
              band.position.set(0, 2.10, bz);
              bodyGroup.add(band);
            });
            const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.3, 6), M.gunmetal);
            exhaust.position.set(1.16, 1.95, 0.92);
            bodyGroup.add(exhaust);
          }

          g.add(bodyGroup);
          anim.bodyGroup = bodyGroup;
          break;
        }
        // 5. XE TĂNG CHỦ LỰC (G9: giáp ERA, đèn, kính quan sát, tháp pháo xoay độc lập, nòng nâng hạ + giật lùi, ăng-ten, ống phóng lựu khói)
        case "tank": {
          this.addTrackAssembly(g, 1.44, 6.0, 1.0, isDetailed);
          const armorMat = this.pickArmorVariant(M.armorTan);
          const bodyGroup = new THREE.Group();

          const hullProfile = [[-3.0, 0.56], [2.52, 0.56], [3.16, 1.04], [2.10, 1.50], [-2.65, 1.52], [-3.05, 1.18]];
          bodyGroup.add(this.createSlopedHull(hullProfile, 2.42, armorMat, 0.07));

          // Đèn pha, kính lái & lưới động cơ phía sau
          [-0.92, 0.92].forEach(lx => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.14), M.headlight);
            hl.position.set(lx, 1.24, 2.95);
            bodyGroup.add(hl);
          });
          if (isDetailed) {
            const grille = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.35), M.hollowDark);
            grille.position.set(0, 1.54, -2.05);
            bodyGroup.add(grille);
          }

          // Tháp pháo xoay độc lập
          const turretGroup = new THREE.Group();
          turretGroup.position.set(0, 0, 0.08);
          const turretProfile = [[-1.62, 1.48], [1.50, 1.48], [1.96, 1.82], [1.20, 2.30], [-1.42, 2.28], [-1.82, 1.92]];
          turretGroup.add(this.createSlopedHull(turretProfile, 2.04, armorMat, 0.06));

          // Cửa sập chỉ huy + kính ngắm quang học + súng máy đồng trục + ăng-ten + ống phóng lựu khói
          const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.28, 10), M.armorDark);
          cupola.position.set(-0.45, 2.42, -0.25);
          const optic = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.36), M.glass);
          optic.position.set(0.55, 2.38, 0.55);
          turretGroup.add(cupola, optic);

          if (isDetailed) {
            [-0.98, 0.98].forEach(sx => {
              const smokePod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.36), M.gunmetal);
              smokePod.position.set(sx, 2.02, 1.05);
              smokePod.rotation.x = -0.35;
              turretGroup.add(smokePod);
            });
            const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 2.4, 4), M.gunmetal);
            ant1.position.set(-0.78, 3.45, -1.25);
            const ant2 = ant1.clone(); ant2.position.x = 0.78; ant2.scale.y = 0.85;
            turretGroup.add(ant1, ant2);
          }

          // Khớp nâng hạ nòng pháo (barrelPitch) + cụm giật lùi nòng (barrelGroup)
          const barrelPitch = new THREE.Group();
          barrelPitch.position.set(0, 1.90, 1.55);

          const barrelGroup = new THREE.Group();
          const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 0.55), M.armorDark);
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.145, 4.65, 10), M.gunmetal);
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(0, 0, 2.35);
          barrel.castShadow = true;
          const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.92, 10), M.steelLight);
          bore.rotation.x = Math.PI / 2;
          bore.position.set(0, 0, 1.75);
          const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.38, 8), M.gunmetal);
          muzzleBrake.rotation.x = Math.PI / 2;
          muzzleBrake.position.set(0, 0, 4.62);
          barrelGroup.add(mantlet, barrel, bore, muzzleBrake);

          anim.muzzleAnchors.push(this.addAnchor(barrelGroup, 0, 0, 4.85));
          barrelPitch.add(barrelGroup);
          turretGroup.add(barrelPitch);
          bodyGroup.add(turretGroup);
          g.add(bodyGroup);

          anim.bodyGroup = bodyGroup;
          anim.turret = turretGroup;
          anim.barrelPitch = barrelPitch;
          anim.barrel = barrelGroup;
          break;
        }
        // 6. XE LỘI NƯỚC 8x8 (G9: mũi chắn sóng, ống đẩy nước phía sau, tháp pháo tự động xoay độc lập)
        case "amphibious": {
          this.addDetailedWheels(g, [-2.15, -0.72, 0.72, 2.15], 1.36, 0.58, isDetailed, anim.wheels);
          const hullMat = this.pickArmorVariant(M.armorSlate);
          const bodyGroup = new THREE.Group();
          const hullProfile = [[-2.85, 0.66], [2.52, 0.66], [3.46, 1.38], [2.12, 2.04], [-2.62, 2.08], [-2.95, 1.48]];
          bodyGroup.add(this.createSlopedHull(hullProfile, 2.36, hullMat, 0.07));

          // Tấm chắn sóng mũi xe & đèn pha & ống phản lực nước phía sau
          const trimVane = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.12), M.armorDark);
          trimVane.position.set(0, 1.56, 3.32);
          trimVane.rotation.x = 0.45;
          bodyGroup.add(trimVane);

          [-0.85, 0.85].forEach(lx => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.12), M.headlight);
            hl.position.set(lx, 1.66, 3.10);
            const jetPod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.55, 8), M.gunmetal);
            jetPod.rotation.x = Math.PI / 2;
            jetPod.position.set(lx * 0.85, 1.15, -2.95);
            bodyGroup.add(hl, jetPod);
          });

          const turretGroup = new THREE.Group();
          turretGroup.position.set(0, 0, 0.35);
          const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.90, 0.64, 8), M.armorDark);
          turret.position.y = 2.34;
          turret.castShadow = true;
          const barrelGroup = new THREE.Group();
          const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.45, 8), M.gunmetal);
          gun.rotation.x = Math.PI / 2;
          gun.position.set(0, 2.40, 1.52);
          barrelGroup.add(gun);
          anim.muzzleAnchors.push(this.addAnchor(barrelGroup, 0, 2.40, 2.82));
          turretGroup.add(turret, barrelGroup);
          bodyGroup.add(turretGroup);
          g.add(bodyGroup);

          anim.bodyGroup = bodyGroup;
          anim.turret = turretGroup;
          anim.barrel = barrelGroup;
          break;
        }
        // 7. XE PHÓNG TÊN LỬA / PHÁO PHẢN LỰC MLRS (G9: bệ xoay độc lập, 12 ống phóng riêng biệt có đầu đạn)
        case "missile_launcher": {
          this.addDetailedWheels(g, [-2.25, -0.82, 0.62, 2.25], 1.40, 0.62, isDetailed, anim.wheels);
          const cabMat = this.pickArmorVariant(M.armorTan);
          const bodyGroup = new THREE.Group();
          const cabProfile = [[1.10, 0.86], [3.16, 0.86], [3.26, 1.68], [2.82, 2.48], [1.15, 2.48]];
          bodyGroup.add(this.createSlopedHull(cabProfile, 2.42, cabMat, 0.06));
          const glass = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.54, 0.14), M.glass);
          glass.position.set(0, 2.08, 3.12);
          glass.rotation.x = -0.2;
          bodyGroup.add(glass);

          [-0.95, 0.95].forEach(lx => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.12), M.headlight);
            hl.position.set(lx, 1.24, 3.24);
            // Chân chống thủy lực phía sau
            const jack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.30), M.gunmetal);
            jack.position.set(lx * 1.15, 0.65, -2.85);
            bodyGroup.add(hl, jack);
          });

          const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.58, 6.0), M.armorDark);
          chassis.position.set(0, 1.04, 0);
          bodyGroup.add(chassis);

          // Bệ xoay & cụm 12 ống phóng tên lửa nâng hạ
          const turretGroup = new THREE.Group();
          turretGroup.position.set(0, 1.50, -1.25);
          const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.55, 10), M.armorDark);
          pedestal.position.y = 0.25;
          turretGroup.add(pedestal);

          const podGroup = new THREE.Group();
          podGroup.position.set(0, 0.95, 0);
          podGroup.rotation.x = -0.46;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(2.20, 1.24, 3.45), M.missileBody);
          frame.castShadow = true;
          podGroup.add(frame);

          // 12 ống phóng tên lửa riêng biệt thấy rõ đầu đạn
          if (isDetailed) {
            const tubeGeo = new THREE.CylinderGeometry(0.18, 0.18, 3.55, 8);
            tubeGeo.rotateX(Math.PI / 2);
            const tipGeo = new THREE.ConeGeometry(0.14, 0.35, 6);
            tipGeo.rotateX(Math.PI / 2);
            for (let row = 0; row < 3; row++) {
              for (let col = 0; col < 4; col++) {
                const tx = -0.75 + col * 0.50;
                const ty = -0.34 + row * 0.34;
                const tube = new THREE.Mesh(tubeGeo, M.gunmetal);
                tube.position.set(tx, ty, 0.04);
                const tip = new THREE.Mesh(tipGeo, M.warhead);
                tip.position.set(tx, ty, 1.85);
                podGroup.add(tube, tip);
              }
            }
          }
          anim.launchAnchor = this.addAnchor(podGroup, 0, 0.2, 1.95);
          turretGroup.add(podGroup);
          bodyGroup.add(turretGroup);
          g.add(bodyGroup);

          anim.bodyGroup = bodyGroup;
          anim.turret = turretGroup;
          anim.barrelPitch = podGroup;
          break;
        }
        // 8. XE PHÒNG KHÔNG (G9: tháp pháo xoay độc lập + pháo đôi + 4 ống tên lửa SAM hai bên + radar quay)
        case "aa_vehicle": {
          this.addTrackAssembly(g, 1.36, 5.1, 0.92, isDetailed);
          const hullMat = this.pickArmorVariant(M.armorTan);
          const bodyGroup = new THREE.Group();
          const hullProfile = [[-2.52, 0.54], [2.42, 0.54], [2.74, 1.08], [1.90, 1.52], [-2.32, 1.52], [-2.60, 1.08]];
          bodyGroup.add(this.createSlopedHull(hullProfile, 2.32, hullMat, 0.06));

          const turretGroup = new THREE.Group();
          const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.12, 1.02, 8), M.armorDark);
          turret.position.set(0, 2.02, 0);
          turret.castShadow = true;
          turretGroup.add(turret);

          // Cụm nòng pháo đôi & 4 ống phóng SAM gắn 2 bên hông tháp
          const barrelPitch = new THREE.Group();
          barrelPitch.position.set(0, 2.35, 0.35);
          [-0.36, 0.36].forEach(bx => {
            const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 2.85, 8), M.gunmetal);
            gun.rotation.x = Math.PI / 2 - 0.55;
            gun.position.set(bx, 0.55, 1.15);
            barrelPitch.add(gun);
            anim.muzzleAnchors.push(this.addAnchor(barrelPitch, bx, 1.25, 2.35));
          });
          [-1.12, 1.12].forEach(sx => {
            [-0.22, 0.22].forEach(sy => {
              const samTube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 2.2, 8), M.missileBody);
              samTube.rotation.x = Math.PI / 2 - 0.45;
              samTube.position.set(sx, 0.25 + sy, 0.1);
              samTube.castShadow = true;
              barrelPitch.add(samTube);
            });
          });
          anim.launchAnchor = this.addAnchor(barrelPitch, 0, 0.85, 1.2);
          turretGroup.add(barrelPitch);

          const miniRadar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.64, 0.18), M.steelLight);
          miniRadar.position.set(0, 3.05, -0.78);
          turretGroup.add(miniRadar);
          anim.radarDish = miniRadar;

          bodyGroup.add(turretGroup);
          g.add(bodyGroup);

          anim.bodyGroup = bodyGroup;
          anim.turret = turretGroup;
          anim.barrelPitch = barrelPitch;
          break;
        }
        // 9. BỆ PHÒNG KHÔNG CỐ ĐỊNH (G9: bệ xoay độc lập, 4 ống SAM nâng hạ khi triển khai/thu hồi + radar quay)
        case "fixed_aa": {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.2, 0.78, 8), M.concrete);
          pad.position.y = 0.39;
          pad.receiveShadow = true;
          g.add(pad);

          const turretGroup = new THREE.Group();
          turretGroup.position.set(0, 0.8, 0);
          const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 0.95, 10), M.armorDark);
          baseHub.position.y = 0.48;
          turretGroup.add(baseHub);

          const launcherRack = new THREE.Group();
          launcherRack.position.set(0, 1.15, 0);
          launcherRack.rotation.x = -0.58; // Tư thế trực chiến nâng cao ống phóng
          [[-0.85, -0.45], [0.85, -0.45], [-0.85, 0.45], [0.85, 0.45]].forEach(p => {
            const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 4.5, 10), M.missileBody);
            silo.rotation.x = Math.PI / 2;
            silo.position.set(p[0], p[1] + 0.6, 0.2);
            silo.castShadow = true;
            const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.65, 10), M.warhead);
            cap.rotation.x = Math.PI / 2;
            cap.position.set(p[0], p[1] + 0.6, 2.75);
            launcherRack.add(silo, cap);
          });
          anim.launchAnchor = this.addAnchor(launcherRack, 0, 0.8, 2.8);
          turretGroup.add(launcherRack);

          const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 6), M.gunmetal);
          radarMast.position.set(0, 1.9, -1.5);
          const radarDish = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.20), M.steelLight);
          radarDish.position.set(0, 3.1, -1.5);
          turretGroup.add(radarMast, radarDish);
          anim.radarDish = radarDish;

          g.add(turretGroup);
          anim.turret = turretGroup;
          anim.barrelPitch = launcherRack;
          break;
        }
        // 10. ICBM (G9: khung 12x12 đồ sộ, chân chống thủy lực, ống phóng có gân thép, tên lửa lớn rõ nét)
        case "icbm": {
          this.addDetailedWheels(g, [-4.2, -2.6, -1.0, 0.8, 2.4, 4.0], 1.72, 0.78, isDetailed, anim.wheels);
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.96, 11.0), M.armorDark);
          chassis.position.set(0, 1.30, 0);
          chassis.castShadow = true;
          g.add(chassis);

          // 4 chân chống thủy lực hạng nặng
          [[-1.72, -3.5], [1.72, -3.5], [-1.72, 2.2], [1.72, 2.2]].forEach(p => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.44), M.gunmetal);
            leg.position.set(p[0], 0.72, p[1]);
            g.add(leg);
          });

          [-1.0, 1.0].forEach(cx => {
            const cab = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.72, 2.52), M.armorTan);
            cab.position.set(cx, 2.18, 4.08);
            cab.castShadow = true;
            g.add(cab);
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.14), M.glass);
            win.position.set(cx, 2.45, 5.34);
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), M.headlight);
            hl.position.set(cx, 1.56, 5.34);
            g.add(win, hl);
          });

          const erector = new THREE.Group();
          erector.position.set(0, 2.28, -3.85);
          const outerTube = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.06, 8.8, 16, 1, true), M.armorOlive);
          outerTube.material.side = THREE.DoubleSide;
          outerTube.rotation.x = Math.PI / 2;
          outerTube.position.set(0, 0.74, 4.25);
          outerTube.castShadow = true;
          erector.add(outerTube);

          if (isDetailed) {
            [1.2, 4.2, 7.2].forEach(rz => {
              const rib = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.08, 6, 16), M.gunmetal);
              rib.position.set(0, 0.74, rz);
              erector.add(rib);
            });
          }

          const tubeFloor = new THREE.Mesh(new THREE.CircleGeometry(1.0, 14), M.hollowDark);
          tubeFloor.position.set(0, 0.74, 0.1);
          erector.add(tubeFloor);

          const icbmMissile = new THREE.Group();
          const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.84, 9.4, 14), M.missileBody);
          mBody.rotation.x = Math.PI / 2;
          mBody.position.set(0, 0.74, 4.8);
          const mCap = new THREE.Mesh(new THREE.ConeGeometry(0.80, 2.0, 14), M.warhead);
          mCap.rotation.x = Math.PI / 2;
          mCap.position.set(0, 0.74, 10.48);
          icbmMissile.add(mBody, mCap);
          erector.add(icbmMissile);
          g.add(erector);

          anim.erector = erector;
          anim.erectTarget = 0;
          anim.icbmMissile = icbmMissile;
          anim.launchAnchor = this.addAnchor(erector, 0, 0.74, 1.2);
          break;
        }
        // 11. MÁY BAY CHIẾN ĐẤU (G9: cửa hút khí, cánh mũi, đuôi ngang/đứng, lửa phản lực động cơ sống động)
        case "fighter_jet": {
          const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.66, 8.6, 12), M.airGray);
          fuselage.rotation.x = Math.PI / 2;
          fuselage.castShadow = true;
          g.add(fuselage);

          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.8, 12), M.airDark);
          nose.rotation.x = Math.PI / 2;
          nose.position.z = 5.65;
          g.add(nose);

          const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), M.glass);
          canopy.scale.set(0.86, 0.68, 2.5);
          canopy.position.set(0, 0.46, 2.35);
          g.add(canopy);

          // Cánh chính delta + cánh đuôi ngang
          const wing = this.createSweptWing(4.4, 3.4, 0.78, 2.2, 0.13, M.airGray);
          wing.position.set(0, 0.05, 0.55);
          const tailPlane = this.createSweptWing(2.1, 1.25, 0.42, 0.85, 0.09, M.airDark);
          tailPlane.position.set(0, 0.04, -3.55);
          g.add(wing, tailPlane);

          // Cửa hút khí 2 bên + vòi phun động cơ + ngọn lửa đốt tăng lực (afterburner)
          [-0.72, 0.72].forEach(x => {
            const intake = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 3.2), M.airDark);
            intake.position.set(x * 0.92, -0.06, 1.25);
            g.add(intake);

            const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.95, 10), M.gunmetal);
            nozzle.rotation.x = Math.PI / 2;
            nozzle.position.set(x * 0.52, 0, -4.5);
            g.add(nozzle);

            const ab = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.85, 8), M.afterburner);
            ab.rotation.x = -Math.PI / 2;
            ab.position.set(x * 0.52, 0, -5.85);
            g.add(ab);
            anim.afterburners.push(ab);

            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.68, 1.55), M.airDark);
            fin.position.set(x * 0.92, 0.84, -3.45);
            fin.rotation.z = x > 0 ? -0.28 : 0.28;
            g.add(fin);
          });

          // Giá treo bom dưới cánh
          [-1.85, 1.85].forEach(bx => {
            const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.30, 0.95), M.airDark);
            pylon.position.set(bx, -0.15, -0.1);
            g.add(pylon);
            const bombGroup = new THREE.Group();
            bombGroup.position.set(bx, -0.42, -0.1);
            const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 1.42, 8), M.missileBody);
            bBody.rotation.x = Math.PI / 2;
            const bNose = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), M.warhead);
            bNose.position.z = 0.72;
            bombGroup.add(bBody, bNose);
            g.add(bombGroup);
            anim.bombMeshes.push(bombGroup);
            anim.bombAnchors.push(this.addAnchor(g, bx, -0.42, -0.1));
          });
          break;
        }
        // 12. TRỰC THĂNG CHIẾN ĐẤU (G9: cánh quạt chính 4 cánh + cánh quạt đuôi quay + ống phóng rocket & tên lửa ATGM)
        case "helicopter": {
          const bodyProfile = [[-2.3, 0.1], [2.0, 0.1], [3.25, 0.46], [2.15, 1.32], [0.85, 1.60], [-1.85, 1.52], [-2.6, 0.88]];
          g.add(this.createSlopedHull(bodyProfile, 1.54, M.armorOlive, 0.06));

          const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.76, 1.48), M.glass);
          cockpit.position.set(0, 0.98, 2.30);
          cockpit.rotation.x = 0.48;
          g.add(cockpit);

          // Cụm động cơ tuabin hai bên
          [-0.82, 0.82].forEach(ex => {
            const engPod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 2.2, 8), M.armorDark);
            engPod.rotation.x = Math.PI / 2;
            engPod.position.set(ex, 1.32, -0.2);
            g.add(engPod);
          });

          const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 5.0, 8), M.armorDark);
          tail.rotation.x = Math.PI / 2;
          tail.position.set(0, 0.98, -4.35);
          tail.castShadow = true;
          g.add(tail);

          const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.72), M.armorOlive);
          tailFin.position.set(0, 1.48, -6.55);
          g.add(tailFin);

          // Cánh quạt đuôi quay thật
          const tailRotor = new THREE.Group();
          tailRotor.position.set(0.22, 1.62, -6.60);
          const tb1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.14), M.gunmetal);
          const tb2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 1.65), M.gunmetal);
          tailRotor.add(tb1, tb2);
          g.add(tailRotor);
          anim.tailRotor = tailRotor;

          // Cánh phụ mang ống phóng rocket + tên lửa chống tăng
          const stub = this.createSweptWing(2.35, 0.95, 0.48, 0.32, 0.13, M.armorOlive);
          stub.position.set(0, 0.64, 0.42);
          g.add(stub);
          [-1.55, 1.55].forEach(rx => {
            const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.45, 8), M.gunmetal);
            pod.rotation.x = Math.PI / 2;
            pod.position.set(rx, 0.42, 0.45);
            g.add(pod);
          });

          const noseGun = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.55, 6), M.gunmetal);
          noseGun.rotation.x = Math.PI / 2;
          noseGun.position.set(0, 0.14, 3.0);
          g.add(noseGun);
          anim.muzzleAnchors.push(this.addAnchor(g, 0, 0.14, 3.82));

          [-0.88, 0.88].forEach(sx => {
            const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.8, 6), M.gunmetal);
            skid.rotation.x = Math.PI / 2;
            skid.position.set(sx, -0.36, 0.42);
            g.add(skid);
          });

          const rotorGroup = new THREE.Group();
          rotorGroup.position.set(0, 1.82, 0.32);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.34, 8), M.gunmetal);
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.055, 0.28), M.gunmetal);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 8.2), M.gunmetal);
          rotorGroup.add(hub, b1, b2);
          g.add(rotorGroup);
          anim.rotor = rotorGroup;
          break;
        }
      }

      // Contact AO sát mặt đất cho toàn bộ đơn vị mặt đất (bỏ qua không quân bay trên trời)
      if (typeId === "engineer" || typeId === "infantry" || typeId === "recon") {
        this.addContactShadow(g, 2.7, 2.4, 0.04);
      } else if (typeId === "icbm") {
        this.addContactShadow(g, 5.2, 13.4, 0.06);
      } else if (typeId === "fixed_aa") {
        this.addContactShadow(g, 10.2, 10.2, 0.06);
      } else if (typeId !== "fighter_jet" && typeId !== "helicopter") {
        this.addContactShadow(g, 4.4, 7.6, 0.06);
      }

      const theme = this.getNationTheme(nationId, faction || "player");
      this.applyUnitNationVariants(g, typeId, isDetailed, theme, anim);
      g.userData.anim = anim;
      return g;
    },

    getUnitVisualScale: function (typeId) {
      if (typeId === "engineer" || typeId === "infantry" || typeId === "recon") return 3.2;
      if (typeId === "icbm") return 2.05;
      if (typeId === "fighter_jet" || typeId === "helicopter") return 2.35;
      return 2.25;
    },

    createModel: function (typeId, faction, nationId) {
      const lod = new THREE.LOD();
      const detailed = this.buildUnitGeometry(typeId, true, faction, nationId);
      const medium = this.buildUnitGeometry(typeId, false, faction, nationId);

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
        tailRotor: dAnim.tailRotor,
        tailRotorLod: mAnim.tailRotor,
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
        barrelPitches: [dAnim.barrelPitch, mAnim.barrelPitch].filter(Boolean),
        barrels: [dAnim.barrel, mAnim.barrel].filter(Boolean),
        bodyGroups: [dAnim.bodyGroup, mAnim.bodyGroup].filter(Boolean),
        afterburners: (dAnim.afterburners || []).concat(mAnim.afterburners || [])
      };

      return lod;
    }
  };

  Game.ModelFactory = ModelFactory;
})(window);
