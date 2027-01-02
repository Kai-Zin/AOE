(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  function isDesertMap() {
    return Game.SimState && Game.SimState.mapId === "desert_front";
  }

  function isFrozenMap() {
    return Game.SimState && Game.SimState.mapId === "frozen_front";
  }

  // ==================== BẢN ĐỒ 1: THUNG LŨNG SÔNG XANH ====================
  function getValleyRiverCenterZ(x) {
    return Math.sin(x * 0.0045) * 95 + Math.cos(x * 0.0022 + 0.6) * 42 - 15;
  }

  function getValleyRiverHalfWidth(x) {
    return 18.0 + Math.sin(x * 0.008 + 1.1) * 4.2;
  }

  function getValleyEastRoadX(z) {
    const bridgeZ = getValleyRiverCenterZ(180);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 80);
    return 180 + Math.sin(z * 0.0045) * 58 * blend;
  }

  function getValleyWestRoadX(z) {
    const bridgeZ = getValleyRiverCenterZ(-260);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 80);
    return -260 + Math.cos(z * 0.0042) * 52 * blend;
  }

  const VALLEY_BRIDGES = [
    { id: "bridge_east", x: 180,  z: getValleyRiverCenterZ(180),  width: 18.0, length: 58, deckY: 2.0 },
    { id: "bridge_west", x: -260, z: getValleyRiverCenterZ(-260), width: 18.0, length: 58, deckY: 2.0 }
  ];

  const VALLEY_ZONES = {
    playerDeploy: { x: -40, z: 520, w: 380, h: 120, label: "Khu vực triển khai" },
    enemyDeploy:  { x: 60,  z: -520, w: 380, h: 120, label: "Khu vực đối phương" },
    objectiveA:   { x: VALLEY_BRIDGES[0].x, z: VALLEY_BRIDGES[0].z, r: 34, label: "Cầu Chiến Lược Đông" },
    objectiveB:   { x: -340, z: -190, r: 32, label: "Kho Hậu Cần Tây Bắc" }
  };

  // ==================== BẢN ĐỒ 2: DESERT FRONT (SA MẠC) ====================
  // Hẻm sông ốc đảo chạy chéo TÂY NAM -> ĐÔNG BẮC, 2 cầu (-120 & +310)
  function getDesertRiverCenterZ(x) {
    return -x * 0.34 + Math.sin(x * 0.0052 + 1.1) * 52 + 18;
  }

  function getDesertRiverHalfWidth(x) {
    return 14.0 + Math.cos(x * 0.009) * 3.0;
  }

  function getDesertCentralRoadX(z) {
    const bridgeZ = getDesertRiverCenterZ(-120);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 85);
    return -120 + Math.sin(z * 0.0042 - 0.5) * 44 * blend;
  }

  function getDesertEastRoadX(z) {
    const bridgeZ = getDesertRiverCenterZ(310);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 85);
    return 310 + Math.cos(z * 0.0048 + 0.4) * 42 * blend;
  }

  const DESERT_BRIDGES = [
    { id: "bridge_desert_center", x: -120, z: getDesertRiverCenterZ(-120), width: 18.0, length: 56, deckY: 2.0 },
    { id: "bridge_desert_east",   x: 310,  z: getDesertRiverCenterZ(310),  width: 18.0, length: 56, deckY: 2.0 }
  ];

  const DESERT_ZONES = {
    playerDeploy: { x: 180,  z: 500,  w: 360, h: 120, label: "Căn cứ Nam Sa Mạc" },
    enemyDeploy:  { x: -180, z: -500, w: 360, h: 120, label: "Căn cứ Bắc Sa Mạc" },
    objectiveA:   { x: DESERT_BRIDGES[0].x, z: DESERT_BRIDGES[0].z, r: 34, label: "Cầu Ốc Đảo Trung Tâm" },
    objectiveB:   { x: 120,  z: -80,  r: 36, label: "Thị Trấn Bỏ Hoang Trung Tâm" }
  };

  // ==================== BẢN ĐỒ 3: MẶT TRẬN TUYẾT (FROZEN FRONT — G14) ====================
  // Bố cục HOÀN TOÀN KHÁC 2 map trước:
  // - Sông băng chạy chéo NGƯỢC CHIỀU từ TÂY BẮC -> ĐÔNG NAM
  // - 3 CÂY CẦU chiến lược chia chiến trường thành 3 hành lang tác chiến (Tây, Trung Tâm Chiến Hào, Đông)
  // - Cặp núi đá tuyết đôi chặn hai bên hành lang trung tâm + dãy băng Tây Bắc & Đông Nam
  function getFrozenRiverCenterZ(x) {
    return x * 0.34 + Math.cos(x * 0.0052 - 0.65) * 52 - 18;
  }

  function getFrozenRiverHalfWidth(x) {
    return 15.2 + Math.sin(x * 0.0085 + 0.5) * 3.0;
  }

  function getFrozenWestRoadX(z) {
    const bridgeZ = getFrozenRiverCenterZ(-360);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 85);
    return -360 + Math.sin(z * 0.0044 + 0.4) * 38 * blend;
  }

  function getFrozenCenterRoadX(z) {
    const bridgeZ = getFrozenRiverCenterZ(15);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 85);
    return 15 + Math.cos(z * 0.0046 - 0.3) * 34 * blend;
  }

  function getFrozenEastRoadX(z) {
    const bridgeZ = getFrozenRiverCenterZ(390);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 85);
    return 390 + Math.sin(z * 0.0042 - 0.8) * 36 * blend;
  }

  const FROZEN_BRIDGES = [
    { id: "bridge_frozen_west",   x: -360, z: getFrozenRiverCenterZ(-360), width: 18.0, length: 58, deckY: 2.0 },
    { id: "bridge_frozen_center", x: 15,   z: getFrozenRiverCenterZ(15),   width: 20.0, length: 60, deckY: 2.0 },
    { id: "bridge_frozen_east",   x: 390,  z: getFrozenRiverCenterZ(390),  width: 18.0, length: 58, deckY: 2.0 }
  ];

  const FROZEN_ZONES = {
    playerDeploy: { x: -210, z: 495,  w: 360, h: 120, label: "Căn cứ Tây Nam Tuyết" },
    enemyDeploy:  { x: 210,  z: -495, w: 360, h: 120, label: "Căn cứ Đông Bắc Tuyết" },
    objectiveA:   { x: FROZEN_BRIDGES[1].x, z: FROZEN_BRIDGES[1].z, r: 36, label: "Cầu Chiến Hào Trung Tâm" },
    objectiveB:   { x: FROZEN_BRIDGES[0].x, z: FROZEN_BRIDGES[0].z, r: 32, label: "Cầu Tuyến Tây Mùa Đông" }
  };

  // ==================== HÀM CHUNG TỰ ĐỘNG THEO BẢN ĐỒ ĐANG CHỌN ====================
  function getRiverCenterZ(x) {
    if (isDesertMap()) return getDesertRiverCenterZ(x);
    if (isFrozenMap()) return getFrozenRiverCenterZ(x);
    return getValleyRiverCenterZ(x);
  }

  function getRiverHalfWidth(x) {
    if (isDesertMap()) return getDesertRiverHalfWidth(x);
    if (isFrozenMap()) return getFrozenRiverHalfWidth(x);
    return getValleyRiverHalfWidth(x);
  }

  function getActiveBridges() {
    if (isDesertMap()) return DESERT_BRIDGES;
    if (isFrozenMap()) return FROZEN_BRIDGES;
    return VALLEY_BRIDGES;
  }

  function getActiveZones() {
    if (isDesertMap()) return DESERT_ZONES;
    if (isFrozenMap()) return FROZEN_ZONES;
    return VALLEY_ZONES;
  }

  const OBSTACLES = [];
  const FOREST_POINTS = [];
  const BATTLE_SMOKE_SITES = [];

  // Tạo dốc dẫn mượt hai đầu cầu và đảm bảo mặt đất không đâm xuyên mặt cầu hoặc tụt hố dưới chân dốc
  function applyBridgeApproachGrade(x, z, h) {
    const bridges = getActiveBridges();
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const dx = Math.abs(x - b.x);
      const dz = Math.abs(z - b.z);
      const halfW = b.width * 0.5 + 3.2;
      const halfLen = b.length * 0.5;
      if (dx > halfW || dz > halfLen + 22) continue;

      const xFade = dx <= b.width * 0.5 ? 1.0 : Math.max(0, 1 - (dx - b.width * 0.5) / 3.2);
      // Dưới lòng cầu (giữa sông): giữ nguyên độ sâu dòng chảy dưới gầm cầu
      if (dz < halfLen - 5.5) continue;

      // Vùng đầu cầu & đường dẫn (dz từ halfLen - 5.5 đến halfLen + 22)
      const targetH = b.deckY - 0.08;
      let zFade = 0;
      if (dz < halfLen + 4.5) {
        // Từ mép đầu cầu vào 5.5m trong lòng cầu: chuyển dần xuống sông để đất không đâm lên mặt cầu
        zFade = dz < halfLen - 1.5
          ? Math.max(0, (dz - (halfLen - 5.5)) / 4.0)
          : 1.0;
      } else {
        // Ngoài đầu cầu: hòa mượt về cao độ địa hình xung quanh
        const tOut = Math.min(1, (dz - (halfLen + 4.5)) / 17.5);
        zFade = 1.0 - tOut * tOut * (3 - 2 * tOut);
      }

      const blend = xFade * zFade;
      if (blend > 0) {
        h = h * (1 - blend) + targetH * blend;
        // Bảo vệ tuyệt đối không cho nền đất nhô cao hơn mặt cầu ngay sát hai đầu cầu
        if (dz <= halfLen + 6.0 && dx <= b.width * 0.52) {
          h = Math.min(h, b.deckY + 0.08);
        }
      }
    }
    return h;
  }

  function getRoadDistance(x, z) {
    if (isDesertMap()) {
      const dCenter = Math.abs(x - getDesertCentralRoadX(z));
      const dEast   = Math.abs(x - getDesertEastRoadX(z));
      let dCross1 = 999;
      if (x > -420 && x < 480) {
        const cz = 220 + Math.sin(x * 0.005) * 28;
        dCross1 = Math.abs(z - cz);
      }
      let dCross2 = 999;
      if (x > -460 && x < 440) {
        const nz = -235 + Math.cos(x * 0.005) * 26;
        dCross2 = Math.abs(z - nz);
      }
      return Math.min(dCenter, dEast, dCross1, dCross2);
    }

    if (isFrozenMap()) {
      const dWest   = Math.abs(x - getFrozenWestRoadX(z));
      const dCenter = Math.abs(x - getFrozenCenterRoadX(z));
      const dEast   = Math.abs(x - getFrozenEastRoadX(z));
      // 2 tuyến đường tiếp vận chiến hào chạy song song 2 bờ sông băng (tạo bố cục mặt trận mùa đông đặc trưng)
      const rz = getFrozenRiverCenterZ(x);
      let dSouthTrenchRoad = 999;
      let dNorthTrenchRoad = 999;
      if (x > -520 && x < 520) {
        dSouthTrenchRoad = Math.abs(z - (rz + 148));
        dNorthTrenchRoad = Math.abs(z - (rz - 148));
      }
      return Math.min(dWest, dCenter, dEast, dSouthTrenchRoad, dNorthTrenchRoad);
    }

    const dEast = Math.abs(x - getValleyEastRoadX(z));
    const dWest = Math.abs(x - getValleyWestRoadX(z));

    let dSouthCross = 999;
    if (x > -480 && x < 480) {
      const sz = 290 + Math.sin(x * 0.006) * 24;
      dSouthCross = Math.abs(z - sz);
    }

    let dNorthCross = 999;
    if (x > -460 && x < 460) {
      const nz = -260 + Math.cos(x * 0.0055) * 26;
      dNorthCross = Math.abs(z - nz);
    }

    return Math.min(dEast, dWest, dSouthCross, dNorthCross);
  }

  function getTerrainHeight(x, z) {
    const fbm = Game.MathUtils.fbm;

    if (isDesertMap()) {
      const dune = Math.sin(x * 0.009 - z * 0.006 + Math.cos(z * 0.007) * 1.2) * 2.0;
      let h = fbm(x * 0.0026 + 11.4, z * 0.0026 - 6.2, 4) * 6.4 + 2.2 + dune * 0.55;
      h += fbm(x * 0.0082 + 3.1, z * 0.0082 - 4.7, 3) * 1.5;

      const swMesa = Math.hypot(x + 480, z - 260);
      if (swMesa < 210) {
        const t = 1 - swMesa / 210;
        h += Math.min(26, t * t * 38);
      }

      const neMesa = Math.hypot(x - 490, z + 270);
      if (neMesa < 220) {
        const t = 1 - neMesa / 220;
        h += Math.min(28, t * t * 40);
      }

      const nwButte = Math.hypot(x + 360, z + 110);
      if (nwButte < 120) {
        const t = 1 - nwButte / 120;
        h += t * t * 11.5;
      }

      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      if (edgeDist > 710) {
        const borderT = (edgeDist - 710) / 290;
        h += borderT * borderT * 52 + Math.abs(fbm(x * 0.009, z * 0.009, 2)) * borderT * 18;
      }

      const dRoad = getRoadDistance(x, z);
      if (dRoad < 14) {
        const rk = Math.max(0, 1 - dRoad / 14);
        h = h * (1 - rk * 0.65) + 2.0 * (rk * 0.65);
      }

      const rz = getDesertRiverCenterZ(x);
      const rw = getDesertRiverHalfWidth(x);
      const distRiver = Math.abs(z - rz);
      if (distRiver < rw + 15) {
        const t = Math.max(0, 1 - distRiver / (rw + 15));
        const smooth = t * t * (3 - 2 * t);
        h = h * (1 - smooth) + (-5.0) * smooth;
      }
      return applyBridgeApproachGrade(x, z, h);
    }

    if (isFrozenMap()) {
      // MẶT TRẬN TUYẾT: Cao nguyên tuyết gợn nhẹ + Cặp núi đá tuyết kẹp giữa 3 hành lang cầu + vách băng Tây Bắc & Đông Nam
      let h = fbm(x * 0.0028 - 8.5, z * 0.0028 + 9.2, 4) * 5.8 + 2.3;
      h += fbm(x * 0.0085 + 2.4, z * 0.0085 - 5.1, 3) * 1.4;

      // Cặp núi đá tuyết trung tâm kẹp hai bên Cầu Trung Tâm (x = 15) -> tạo 3 hành lang chiến thuật rõ rệt!
      const ridgeWest = Math.hypot(x + 185, z + 35);
      if (ridgeWest < 138) {
        const t = 1 - ridgeWest / 138;
        h += Math.min(24, t * t * 32);
      }
      const ridgeEast = Math.hypot(x - 210, z - 55);
      if (ridgeEast < 138) {
        const t = 1 - ridgeEast / 138;
        h += Math.min(24, t * t * 32);
      }

      // Khối núi băng góc Tây Bắc & góc Đông Nam (định hướng thế trận đối chéo Tây Nam <-> Đông Bắc)
      const nwGlacier = Math.hypot(x + 530, z + 425);
      if (nwGlacier < 215) {
        const t = 1 - nwGlacier / 215;
        h += Math.min(30, t * t * 44);
      }
      const seGlacier = Math.hypot(x - 535, z - 415);
      if (seGlacier < 215) {
        const t = 1 - seGlacier / 215;
        h += Math.min(30, t * t * 44);
      }

      // Đồi tuyết chốt điểm cao ở sườn Bắc Tây và Nam Đông
      const nKnoll = Math.hypot(x - 495, z + 150);
      if (nKnoll < 115) {
        const t = 1 - nKnoll / 115;
        h += t * t * 10.5;
      }
      const sKnoll = Math.hypot(x + 495, z - 165);
      if (sKnoll < 115) {
        const t = 1 - sKnoll / 115;
        h += t * t * 10.5;
      }

      // Vành đai núi tuyết bao ngoài vùng chiến đấu (±710m)
      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      if (edgeDist > 710) {
        const borderT = (edgeDist - 710) / 290;
        h += borderT * borderT * 54 + Math.abs(fbm(x * 0.009, z * 0.009, 2)) * borderT * 18;
      }

      // Làm phẳng các trục đường vận tải & hành lang chiến hào
      const dRoad = getRoadDistance(x, z);
      if (dRoad < 13) {
        const rk = Math.max(0, 1 - dRoad / 13);
        h = h * (1 - rk * 0.65) + 2.0 * (rk * 0.65);
      }

      // Hẻm sông băng chạy chéo Tây Bắc -> Đông Nam
      const rz = getFrozenRiverCenterZ(x);
      const rw = getFrozenRiverHalfWidth(x);
      const distRiver = Math.abs(z - rz);
      if (distRiver < rw + 16) {
        const t = Math.max(0, 1 - distRiver / (rw + 16));
        const smooth = t * t * (3 - 2 * t);
        h = h * (1 - smooth) + (-5.2) * smooth;
      }
      return applyBridgeApproachGrade(x, z, h);
    }

    // THUNG LŨNG SÔNG XANH
    let h = fbm(x * 0.0032 + 3.1, z * 0.0032 - 1.7, 4) * 8.2 + 1.9;
    h += fbm(x * 0.009 - 5.2, z * 0.009 + 4.4, 3) * 2.3;

    const eastRidge = Math.max(0, (x - 450) / 240);
    h += eastRidge * eastRidge * (30 + fbm(x * 0.01, z * 0.01, 3) * 14);

    const nwRidge = Math.max(0, (-x - 450) / 220) * Math.max(0, (-z - 60) / 380);
    h += nwRidge * nwRidge * (34 + fbm(x * 0.012, z * 0.012, 3) * 12);

    const swPlateau = Math.hypot(x + 420, z - 320);
    if (swPlateau < 180) {
      const t = 1 - swPlateau / 180;
      h += t * t * 14.0;
    }

    const neHill = Math.hypot(x - 390, z + 360);
    if (neHill < 170) {
      const t = 1 - neHill / 170;
      h += t * t * 15.0;
    }

    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    if (edgeDist > 710) {
      const borderT = (edgeDist - 710) / 290;
      h += borderT * borderT * 48 + Math.abs(fbm(x * 0.008, z * 0.008, 2)) * borderT * 16;
    }

    const dRoad = getRoadDistance(x, z);
    if (dRoad < 12) {
      const rk = Math.max(0, 1 - dRoad / 12);
      h = h * (1 - rk * 0.58) + 1.85 * (rk * 0.58);
    }

    const rz = getValleyRiverCenterZ(x);
    const rw = getValleyRiverHalfWidth(x);
    const distRiver = Math.abs(z - rz);
    if (distRiver < rw + 18) {
      const t = Math.max(0, 1 - distRiver / (rw + 18));
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + (-5.4) * smooth;
    }

    return applyBridgeApproachGrade(x, z, h);
  }

  function getBridgeAt(x, z, extraX, extraZ) {
    const bridges = getActiveBridges();
    const ex = extraX || 0;
    const ez = extraZ || 0;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (Math.abs(x - b.x) <= (b.width * 0.5 - 0.6) + ex && Math.abs(z - b.z) <= (b.length * 0.5 + 1.8) + ez) {
        return b;
      }
    }
    return null;
  }

  function isOnBridge(x, z) {
    return !!getBridgeAt(x, z, 0, 0);
  }

  function getBridgeDeckY(x, z) {
    const b = getBridgeAt(x, z, 1.5, 4.0);
    return (b ? b.deckY : getActiveBridges()[0].deckY) + 0.36;
  }

  function getTerrainSlope(x, z) {
    const e = 2.5;
    const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
    const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
    return Math.hypot(hx, hz);
  }

  function inspectTerrain(x, z) {
    const CONFIG = Game.CONFIG;
    if (Math.abs(x) > CONFIG.PLAYABLE_SIZE / 2 || Math.abs(z) > CONFIG.PLAYABLE_SIZE / 2) {
      return { type: "Ngoài vùng chiến đấu", passable: "block", elev: getTerrainHeight(x, z) };
    }
    if (isOnBridge(x, z)) {
      return { type: isDesertMap() ? "Cầu Ốc Đảo" : (isFrozenMap() ? "Cầu Thép Mùa Đông" : "Cầu chiến lược"), passable: "ok", elev: getBridgeDeckY(x, z) };
    }
    const h = getTerrainHeight(x, z);
    if (h < CONFIG.WATER_LEVEL + 0.15) {
      return { type: isDesertMap() ? "Hẻm sông ốc đảo" : (isFrozenMap() ? "Sông băng giá" : "Sông sâu"), passable: "block", elev: h };
    }
    for (let i = 0; i < OBSTACLES.length; i++) {
      const ob = OBSTACLES[i];
      if (Math.abs(x - ob.x) <= ob.hw && Math.abs(z - ob.z) <= ob.hd) {
        return { type: ob.label, passable: "block", elev: h };
      }
    }
    const slope = getTerrainSlope(x, z);
    if (slope > 0.50 || h > 16.5) {
      return { type: isDesertMap() ? "Vách núi đá sa mạc" : (isFrozenMap() ? "Vách núi tuyết dốc" : "Núi đá dốc"), passable: "block", elev: h };
    }
    if (getRoadDistance(x, z) < 5.5) {
      return { type: isDesertMap() ? "Đường đất sa mạc" : (isFrozenMap() ? "Đường bùn tuyết" : "Đường nhựa / quân sự"), passable: "ok", elev: h };
    }
    if (slope > 0.24 || h > 7.5) {
      return { type: isDesertMap() ? "Đồi cát / Đất đá" : (isFrozenMap() ? "Đồi tuyết / Dốc đá" : "Đồi thoai thoải"), passable: "slow", elev: h };
    }
    return { type: isDesertMap() ? "Đồng cát sa mạc" : (isFrozenMap() ? "Đồng tuyết trắng" : "Đồng bằng"), passable: "ok", elev: h };
  }

  Game.MapData = {
    get BRIDGE()  { return getActiveBridges()[0]; },
    get BRIDGES() { return getActiveBridges(); },
    get ZONES()   { return getActiveZones(); },
    OBSTACLES: OBSTACLES,
    FOREST_POINTS: FOREST_POINTS,
    BATTLE_SMOKE_SITES: BATTLE_SMOKE_SITES,
    getRiverCenterZ: getRiverCenterZ,
    getRiverHalfWidth: getRiverHalfWidth,
    getMainRoadX: function (z) {
      if (isDesertMap()) return getDesertCentralRoadX(z);
      if (isFrozenMap()) return getFrozenCenterRoadX(z);
      return getValleyEastRoadX(z);
    },
    getRoadDistance: getRoadDistance,
    getTerrainHeight: getTerrainHeight,
    getBridgeAt: getBridgeAt,
    isOnBridge: isOnBridge,
    getBridgeDeckY: getBridgeDeckY,
    getTerrainSlope: getTerrainSlope,
    inspectTerrain: inspectTerrain
  };
})(window);
