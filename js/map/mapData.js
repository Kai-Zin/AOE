(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  function isDesertMap() {
    return Game.SimState && Game.SimState.mapId === "desert_front";
  }

  // ==================== BẢN ĐỒ 1: THUNG LŨNG SÔNG XANH (BẢO TOÀN 100%) ====================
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

  // ==================== BẢN ĐỒ 2: DESERT FRONT (LAYOUT SA MẠC HOÀN TOÀN MỚI) ====================
  // Hẻm sông ốc đảo chạy CHÉO từ Tây Nam lên Đông Bắc (khác hoàn toàn bản đồ rừng rậm)
  function getDesertRiverCenterZ(x) {
    return -x * 0.34 + Math.sin(x * 0.0052 + 1.1) * 52 + 18;
  }

  function getDesertRiverHalfWidth(x) {
    return 14.0 + Math.cos(x * 0.009) * 3.0;
  }

  // Hai trục đường vận tải sa mạc mới: Trục Tây-Trung (-120) và Trục Đông (+310) + Đường vành đai thị trấn bỏ hoang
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

  // ==================== HÀM CHUNG TỰ ĐỘNG THEO BẢN ĐỒ ĐANG CHỌN ====================
  function getRiverCenterZ(x) {
    return isDesertMap() ? getDesertRiverCenterZ(x) : getValleyRiverCenterZ(x);
  }

  function getRiverHalfWidth(x) {
    return isDesertMap() ? getDesertRiverHalfWidth(x) : getValleyRiverHalfWidth(x);
  }

  function getActiveBridges() {
    return isDesertMap() ? DESERT_BRIDGES : VALLEY_BRIDGES;
  }

  function getActiveZones() {
    return isDesertMap() ? DESERT_ZONES : VALLEY_ZONES;
  }

  const OBSTACLES = [];
  const FOREST_POINTS = [];

  function getRoadDistance(x, z) {
    if (isDesertMap()) {
      const dCenter = Math.abs(x - getDesertCentralRoadX(z));
      const dEast   = Math.abs(x - getDesertEastRoadX(z));
      // Đường ngang nối khu thị trấn bỏ hoang trung tâm & căn cứ hai bên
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
      // DESERT FRONT: Bồn địa cát rộng ở giữa cho đại chiến xe tăng + dãy núi đá Mesa ở sườn Tây & Đông Bắc + đồi cát dài
      const dune = Math.sin(x * 0.009 - z * 0.006 + Math.cos(z * 0.007) * 1.2) * 2.0;
      let h = fbm(x * 0.0026 + 11.4, z * 0.0026 - 6.2, 4) * 6.4 + 2.2 + dune * 0.55;
      h += fbm(x * 0.0082 + 3.1, z * 0.0082 - 4.7, 3) * 1.5;

      // Dãy núi đá Mesa sườn Tây Nam tạo hẻm núi chiến thuật (khác hẳn map rừng)
      const swMesa = Math.hypot(x + 480, z - 260);
      if (swMesa < 210) {
        const t = 1 - swMesa / 210;
        h += Math.min(26, t * t * 38);
      }

      // Khối đá Mesa Đông Bắc tạo điểm cao chốt chặn
      const neMesa = Math.hypot(x - 490, z + 270);
      if (neMesa < 220) {
        const t = 1 - neMesa / 220;
        h += Math.min(28, t * t * 40);
      }

      // Đồi đá thấp giữa sườn Tây Bắc
      const nwButte = Math.hypot(x + 360, z + 110);
      if (nwButte < 120) {
        const t = 1 - nwButte / 120;
        h += t * t * 11.5;
      }

      // Vành đai núi đá sa mạc bao ngoài vùng chơi (±710m)
      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      if (edgeDist > 710) {
        const borderT = (edgeDist - 710) / 290;
        h += borderT * borderT * 52 + Math.abs(fbm(x * 0.009, z * 0.009, 2)) * borderT * 18;
      }

      // Tuyến đường vận tải sa mạc phẳng hơn cho xe tăng & xe dầu
      const dRoad = getRoadDistance(x, z);
      if (dRoad < 14) {
        const rk = Math.max(0, 1 - dRoad / 14);
        h = h * (1 - rk * 0.65) + 2.0 * (rk * 0.65);
      }

      // Hẻm sông ốc đảo chạy chéo
      const rz = getDesertRiverCenterZ(x);
      const rw = getDesertRiverHalfWidth(x);
      const distRiver = Math.abs(z - rz);
      if (distRiver < rw + 15) {
        const t = Math.max(0, 1 - distRiver / (rw + 15));
        const smooth = t * t * (3 - 2 * t);
        h = h * (1 - smooth) + (-5.0) * smooth;
      }
      return h;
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

    return h;
  }

  function getBridgeAt(x, z, extraX, extraZ) {
    const bridges = getActiveBridges();
    const ex = extraX || 0;
    const ez = extraZ || 0;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      // Lòng cầu an toàn trừ 2 bó vỉa 1.0m ở hai bên, cộng thêm biên nếu gọi hàm với extraX/extraZ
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
    return b ? b.deckY : getActiveBridges()[0].deckY;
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
      return { type: isDesertMap() ? "Cầu Ốc Đảo" : "Cầu chiến lược", passable: "ok", elev: getBridgeDeckY(x, z) };
    }
    const h = getTerrainHeight(x, z);
    if (h < CONFIG.WATER_LEVEL + 0.15) {
      return { type: isDesertMap() ? "Hẻm sông ốc đảo" : "Sông sâu", passable: "block", elev: h };
    }
    for (let i = 0; i < OBSTACLES.length; i++) {
      const ob = OBSTACLES[i];
      if (Math.abs(x - ob.x) <= ob.hw && Math.abs(z - ob.z) <= ob.hd) {
        return { type: ob.label, passable: "block", elev: h };
      }
    }
    const slope = getTerrainSlope(x, z);
    if (slope > 0.50 || h > 16.5) {
      return { type: isDesertMap() ? "Vách núi đá sa mạc" : "Núi đá dốc", passable: "block", elev: h };
    }
    if (getRoadDistance(x, z) < 5.5) {
      return { type: isDesertMap() ? "Đường đất sa mạc" : "Đường nhựa / quân sự", passable: "ok", elev: h };
    }
    if (slope > 0.24 || h > 7.5) {
      return { type: isDesertMap() ? "Đồi cát / Đất đá" : "Đồi thoai thoải", passable: "slow", elev: h };
    }
    return { type: isDesertMap() ? "Đồng cát sa mạc" : "Đồng bằng", passable: "ok", elev: h };
  }

  Game.MapData = {
    get BRIDGE()  { return getActiveBridges()[0]; },
    get BRIDGES() { return getActiveBridges(); },
    get ZONES()   { return getActiveZones(); },
    OBSTACLES: OBSTACLES,
    FOREST_POINTS: FOREST_POINTS,
    getRiverCenterZ: getRiverCenterZ,
    getRiverHalfWidth: getRiverHalfWidth,
    getMainRoadX: function (z) { return isDesertMap() ? getDesertCentralRoadX(z) : getValleyEastRoadX(z); },
    getRoadDistance: getRoadDistance,
    getTerrainHeight: getTerrainHeight,
    getBridgeAt: getBridgeAt,
    isOnBridge: isOnBridge,
    getBridgeDeckY: getBridgeDeckY,
    getTerrainSlope: getTerrainSlope,
    inspectTerrain: inspectTerrain
  };
})(window);
