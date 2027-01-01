(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  function getRiverCenterZ(x) {
    return Math.sin(x * 0.0045) * 95 + Math.cos(x * 0.0022 + 0.6) * 42 - 15;
  }

  function getRiverHalfWidth(x) {
    return 18.0 + Math.sin(x * 0.008 + 1.1) * 4.2;
  }

  function getEastRoadX(z) {
    const bridgeZ = getRiverCenterZ(180);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 80);
    return 180 + Math.sin(z * 0.0045) * 58 * blend;
  }

  function getWestRoadX(z) {
    const bridgeZ = getRiverCenterZ(-260);
    const blend = Math.min(1, Math.abs(z - bridgeZ) / 80);
    return -260 + Math.cos(z * 0.0042) * 52 * blend;
  }

  const BRIDGES = [
    { id: "bridge_east", x: 180,  z: getRiverCenterZ(180),  width: 15.0, length: 56, deckY: 2.0 },
    { id: "bridge_west", x: -260, z: getRiverCenterZ(-260), width: 14.0, length: 56, deckY: 2.0 }
  ];

  const BRIDGE = BRIDGES[0];

  const ZONES = {
    playerDeploy: { x: -40, z: 520, w: 380, h: 120, label: "Khu vực triển khai" },
    enemyDeploy:  { x: 60,  z: -520, w: 380, h: 120, label: "Khu vực đối phương" },
    objectiveA:   { x: BRIDGES[0].x, z: BRIDGES[0].z, r: 34, label: "Cầu Chiến Lược Đông" },
    objectiveB:   { x: -340, z: -190, r: 32, label: "Kho Hậu Cần Tây Bắc" }
  };

  const OBSTACLES = [];
  const FOREST_POINTS = [];

  function getRoadDistance(x, z) {
    const dEast = Math.abs(x - getEastRoadX(z));
    const dWest = Math.abs(x - getWestRoadX(z));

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

    // Vành đai núi bao ngoài vùng chơi (ngoài ±710m)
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

    const rz = getRiverCenterZ(x);
    const rw = getRiverHalfWidth(x);
    const distRiver = Math.abs(z - rz);
    if (distRiver < rw + 18) {
      const t = Math.max(0, 1 - distRiver / (rw + 18));
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + (-5.4) * smooth;
    }

    return h;
  }

  function isOnBridge(x, z) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const b = BRIDGES[i];
      if (Math.abs(x - b.x) <= b.width * 0.52 && Math.abs(z - b.z) <= b.length * 0.52) {
        return true;
      }
    }
    return false;
  }

  function getBridgeDeckY(x, z) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const b = BRIDGES[i];
      if (Math.abs(x - b.x) <= b.width * 0.52 && Math.abs(z - b.z) <= b.length * 0.52) {
        return b.deckY;
      }
    }
    return BRIDGE.deckY;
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
      return { type: "Cầu chiến lược", passable: "ok", elev: getBridgeDeckY(x, z) };
    }
    const h = getTerrainHeight(x, z);
    if (h < CONFIG.WATER_LEVEL + 0.15) {
      return { type: "Sông sâu", passable: "block", elev: h };
    }
    for (let i = 0; i < OBSTACLES.length; i++) {
      const ob = OBSTACLES[i];
      if (Math.abs(x - ob.x) <= ob.hw && Math.abs(z - ob.z) <= ob.hd) {
        return { type: ob.label, passable: "block", elev: h };
      }
    }
    const slope = getTerrainSlope(x, z);
    if (slope > 0.50 || h > 16.5) {
      return { type: "Núi đá dốc", passable: "block", elev: h };
    }
    if (getRoadDistance(x, z) < 5.5) {
      return { type: "Đường nhựa / quân sự", passable: "ok", elev: h };
    }
    if (slope > 0.24 || h > 7.5) {
      return { type: "Đồi thoai thoải", passable: "slow", elev: h };
    }
    return { type: "Đồng bằng", passable: "ok", elev: h };
  }

  Game.MapData = {
    BRIDGE: BRIDGE,
    BRIDGES: BRIDGES,
    ZONES: ZONES,
    OBSTACLES: OBSTACLES,
    FOREST_POINTS: FOREST_POINTS,
    getRiverCenterZ: getRiverCenterZ,
    getRiverHalfWidth: getRiverHalfWidth,
    getMainRoadX: getEastRoadX,
    getRoadDistance: getRoadDistance,
    getTerrainHeight: getTerrainHeight,
    isOnBridge: isOnBridge,
    getBridgeDeckY: getBridgeDeckY,
    getTerrainSlope: getTerrainSlope,
    inspectTerrain: inspectTerrain
  };
})(window);
