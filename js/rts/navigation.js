(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // HỆ THỐNG DẪN ĐƯỜNG & VA CHẠM ĐỊA HÌNH / CÔNG TRÌNH (G16 — Sửa triệt để lỗi kẹt công trình)
  // - Lưới độ phân giải 6m (240x240) + Binary Min-Heap A* siêu nhanh
  // - Khoảng cách an toàn đồng nhất (Unified Clearance) giữa A*, kiểm tra đoạn thẳng và thuật toán tách xe
  // - Phân loại kích cỡ đơn vị (infantry / ground / heavy / amphibious / air) để xe lớn luôn có đủ không gian vòng qua công trình
  // - Tránh sát mép tường/hàng rào bằng chi phí đệm (proximity cost) + kiểm tra lối thoát khi tuyển quân (hasOpenExit)
  const Navigation = {
    gridCols: 240,
    cellSize: 6, // 1440 / 6 = 240x240 ô (chính xác gấp 4 lần lưới 12m cũ)
    passCache: {},
    costCache: {},

    init: function () {
      this.cellSize = (Game.CONFIG && Game.CONFIG.GRID_CELL) ? Game.CONFIG.GRID_CELL : 6;
      this.gridCols = Math.round(Game.CONFIG.PLAYABLE_SIZE / this.cellSize);
      this.passCache = {};
      this.costCache = {};
    },

    invalidateCache: function () {
      this.passCache = {};
      this.costCache = {};
    },

    // Phân loại lớp dẫn đường theo kích cỡ vật lý của đơn vị (xe lớn cần hành lang rộng hơn bộ binh)
    getUnitNavClass: function (unitOrSpec) {
      if (!unitOrSpec) return "ground";
      const spec = unitOrSpec.spec || unitOrSpec;
      const tid = unitOrSpec.typeId || spec.id || "";
      if (spec.moveClass === "air" || spec.domain === "air") return "air";
      if (spec.moveClass === "amphibious") return "amphibious";
      if (spec.moveClass === "infantry") return "infantry";
      if (tid === "icbm" || tid === "tank" || tid === "missile_launcher" || tid === "fixed_aa") {
        return "heavy";
      }
      return "ground";
    },

    // Khoảng đệm va chạm ĐỒNG NHẤT quanh mọi công trình cho từng lớp đơn vị
    // (Giá trị này khớp chặt với lực đẩy tách công trình trong UnitManager để TRIỆT TIÊU lỗi rung lắc & kẹt tường)
    getStructureClearance: function (navClassOrUnit) {
      const cls = (typeof navClassOrUnit === "string")
        ? navClassOrUnit
        : this.getUnitNavClass(navClassOrUnit);
      if (cls === "air") return 0;
      if (cls === "infantry") return 3.4;
      if (cls === "amphibious") return 5.6;
      if (cls === "heavy") return 6.8;
      return 5.8; // ground (oil_truck, aa_vehicle)
    },

    // Trả về cây cầu nếu (x, z) nằm trên mặt cầu hoặc trong hành lang đầu cầu dẫn lên mặt cầu
    getBridgeCorridorAt: function (x, z, extraZ) {
      const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
      const ez = extraZ !== undefined ? extraZ : 12;
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        const halfInnerW = b.width * 0.5 - 0.8;
        if (Math.abs(x - b.x) <= halfInnerW && Math.abs(z - b.z) <= b.length * 0.5 + ez) {
          return b;
        }
      }
      return null;
    },

    isOnBridgeOrApproach: function (x, z) {
      return !!this.getBridgeCorridorAt(x, z, 12);
    },

    // Kiểm tra va chạm với nhà chính, công trình dân sự & công trình người chơi/AI xây dựng
    // Trả về đối tượng chi tiết { label, cx, cz, radius, isBox, hw, hd } nếu bị chạm, hoặc null nếu thông thoáng
    findStructureHit: function (x, z, pad, ignoreBuildingId) {
      const MapData = Game.MapData;
      const p = pad !== undefined ? pad : 2.0;

      // 1. Công trình dân sự, tường bao, xác xe trên bản đồ
      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        // Vật cản hộp có đệm nhỏ hơn nhẹ so với bán kính tròn công trình quân sự để không khóa hẹp phố sa mạc
        const boxPad = Math.min(p, 3.6);
        if (Math.abs(x - ob.x) <= ob.hw + boxPad && Math.abs(z - ob.z) <= ob.hd + boxPad) {
          return { label: ob.label || "Công trình", cx: ob.x, cz: ob.z, isBox: true, hw: ob.hw + boxPad, hd: ob.hd + boxPad };
        }
      }

      // 2. Công trình quân sự người chơi / địch xây dựng (đang xây lẫn hoàn thành)
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.hp <= 0) continue;
          if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
          const rEff = b.radius + p;
          const dx = x - b.x;
          const dz = z - b.z;
          if (dx * dx + dz * dz < rEff * rEff) {
            return { label: b.name || "Công trình căn cứ", cx: b.x, cz: b.z, radius: rEff, isBox: false, id: b.id };
          }
        }
      }

      // 3. Nhà chính 2 phe
      const mm = Game.MatchManager;
      if (mm) {
        if (mm.playerHQ && mm.playerHQ.hp > 0) {
          const rP = mm.playerHQ.radius + p;
          const dx = x - mm.playerHQ.x, dz = z - mm.playerHQ.z;
          if (dx * dx + dz * dz < rP * rP) {
            return { label: mm.playerHQ.name, cx: mm.playerHQ.x, cz: mm.playerHQ.z, radius: rP, isBox: false };
          }
        }
        if (mm.enemyHQ && mm.enemyHQ.hp > 0) {
          const rE = mm.enemyHQ.radius + p;
          const dx = x - mm.enemyHQ.x, dz = z - mm.enemyHQ.z;
          if (dx * dx + dz * dz < rE * rE) {
            return { label: mm.enemyHQ.name, cx: mm.enemyHQ.x, cz: mm.enemyHQ.z, radius: rE, isBox: false };
          }
        }
      }

      return null;
    },

    checkStructureCollision: function (x, z, pad, ignoreBuildingId) {
      const hit = this.findStructureHit(x, z, pad, ignoreBuildingId);
      return hit ? hit.label : null;
    },

    // Kiểm tra tọa độ (x, z) có hợp lệ cho từng lớp di chuyển không (KHÔNG cho phép xuyên núi/nhà/sông)
    canMoveTo: function (moveClass, x, z, softMode) {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const half = CONFIG.PLAYABLE_SIZE / 2 - 8;

      if (Math.abs(x) > half || Math.abs(z) > half) {
        return { ok: false, reason: "Ngoài ranh giới chiến trường." };
      }

      // 1. Máy bay & Trực thăng bay tự do
      if (moveClass === "air") {
        return { ok: true, speedMult: 1.0 };
      }

      // 2. Cầu và đoạn dẫn đầu cầu: thông thoáng bên trong lòng cầu
      const onBridgeDeck = MapData.isOnBridge(x, z);
      if (onBridgeDeck) {
        return { ok: true, speedMult: 1.12, onBridge: true };
      }
      const corridor = this.getBridgeCorridorAt(x, z, 12);
      if (corridor) {
        const hApproach = MapData.getTerrainHeight(x, z);
        if (hApproach >= CONFIG.WATER_LEVEL + 0.15) {
          const hitStructAp = this.checkStructureCollision(x, z, 0.8);
          if (!hitStructAp) {
            return { ok: true, speedMult: 1.12, onBridge: false, onApproach: true };
          }
        }
      }

      const h = MapData.getTerrainHeight(x, z);
      const slope = MapData.getTerrainSlope(x, z);

      // 3. Né công trình, nhà dân, nhà chính bằng khoảng đệm ĐỒNG NHẤT theo kích cỡ xe/lính
      // (softMode giảm nhẹ 0.75m khi di chuyển thực tế để không bị kẹt ở mép ranh giới làm tròn)
      const fullClear = this.getStructureClearance(moveClass);
      const pad = softMode ? Math.max(1.8, fullClear - 0.85) : fullClear;
      const hitStruct = this.findStructureHit(x, z, pad);
      if (hitStruct) {
        return { ok: false, reason: "Bị cản bởi " + hitStruct.label + ".", obstacle: hitStruct };
      }

      // 4. Né cây lớn (cơ giới né cây dày; bộ binh đi qua rừng bình thường)
      if (moveClass !== "infantry" && MapData.FOREST_POINTS && MapData.FOREST_POINTS.length > 0) {
        const treeRad = softMode ? 3.2 : 4.0;
        const treeRadSq = treeRad * treeRad;
        for (let i = 0; i < MapData.FOREST_POINTS.length; i++) {
          const fp = MapData.FOREST_POINTS[i];
          const dx = x - fp.x;
          const dz = z - fp.z;
          if (dx * dx + dz * dz < treeRadSq) {
            return { ok: false, reason: "Bị cản bởi rừng cây lớn." };
          }
        }
      }

      // 5. Xe lội nước: đi được trên bộ lẫn dưới nước (vượt sông tự do)
      if (moveClass === "amphibious") {
        if (h < CONFIG.WATER_LEVEL + 0.15) {
          return { ok: true, speedMult: 0.76, inWater: true };
        }
        if (slope > 0.44 || h > 15.0) {
          return { ok: false, reason: "Địa hình núi đá quá dốc." };
        }
        return { ok: true, speedMult: slope > 0.24 ? 0.82 : 1.0, inWater: false };
      }

      // 6. Bộ binh: qua sông bằng cầu, không xuống nước sâu
      if (moveClass === "infantry") {
        if (h < CONFIG.WATER_LEVEL + 0.2) {
          return { ok: false, reason: "Bộ binh chỉ qua sông bằng cầu." };
        }
        if (slope > 0.56 || h > 17.5) {
          return { ok: false, reason: "Vách núi quá dốc." };
        }
        return { ok: true, speedMult: slope > 0.28 ? 0.8 : 1.0 };
      }

      // 7. Xe tăng & xe mặt đất (ground / heavy): chỉ qua sông bằng cầu, không xuống nước
      if (h < CONFIG.WATER_LEVEL + 0.3) {
        return { ok: false, reason: "Xe mặt đất chỉ qua sông bằng cầu, không thể xuống nước." };
      }
      if (slope > 0.38 || h > 14.0) {
        return { ok: false, reason: "Địa hình quá dốc đối với phương tiện cơ giới." };
      }
      const onRoad = MapData.getRoadDistance(x, z) < 5.2;
      return { ok: true, speedMult: onRoad ? 1.15 : (slope > 0.22 ? 0.78 : 1.0) };
    },

    // Kiểm tra đoạn thẳng nối (x1,z1)->(x2,z2) có hoàn toàn hợp lệ không (dùng FULL clearance để không bao giờ cắt góc công trình!)
    isSegmentPassable: function (moveClass, x1, z1, x2, z2) {
      if (moveClass === "air") return true;
      const dist = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(2, Math.ceil(dist / 2.5));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        if (!this.canMoveTo(moveClass, x, z, false).ok) return false;
      }
      return true;
    },

    getPassGrid: function (moveClass) {
      if (this.passCache[moveClass]) return this.passCache[moveClass];

      const N = this.gridCols;
      const half = Game.CONFIG.PLAYABLE_SIZE / 2;
      const grid = new Uint8Array(N * N);

      for (let gz = 0; gz < N; gz++) {
        const wz = -half + (gz + 0.5) * this.cellSize;
        const row = gz * N;
        for (let gx = 0; gx < N; gx++) {
          const wx = -half + (gx + 0.5) * this.cellSize;
          const res = this.canMoveTo(moveClass, wx, wz, false);
          grid[row + gx] = res.ok ? 1 : 0;
        }
      }

      // Đảm bảo trục tim cầu và 2 đầu cầu luôn liên thông 100% trong lưới A*,
      // đồng thời KHÔNG ép các ô ngoài lan can cầu thành walkable
      if (moveClass !== "air") {
        const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
        for (let i = 0; i < bridges.length; i++) {
          const b = bridges[i];
          const minZ = b.z - b.length * 0.5 - 22;
          const maxZ = b.z + b.length * 0.5 + 22;
          const centerCell = this.worldToCell(b.x, b.z);
          for (let wz = minZ; wz <= maxZ; wz += this.cellSize * 0.5) {
            const cMid = this.worldToCell(b.x, wz);
            const midPos = this.cellToWorld(cMid.gx, cMid.gz);
            if (Game.MapData.isOnBridge(midPos.x, midPos.z) ||
                Game.MapData.getTerrainHeight(midPos.x, midPos.z) >= Game.CONFIG.WATER_LEVEL + 0.15) {
              grid[cMid.gz * N + cMid.gx] = 1;
            }
            for (let dx = -2; dx <= 2; dx++) {
              const gx = centerCell.gx + dx;
              if (gx < 0 || gx >= N) continue;
              const p = this.cellToWorld(gx, cMid.gz);
              if (Game.MapData.isOnBridge(p.x, p.z)) {
                grid[cMid.gz * N + gx] = 1;
              } else if (Math.abs(p.x - b.x) <= b.width * 0.55 && Math.abs(p.z - b.z) > b.length * 0.5) {
                if (this.canMoveTo(moveClass, p.x, p.z, false).ok) {
                  grid[cMid.gz * N + gx] = 1;
                }
              }
            }
          }
        }
      }

      // Tính bản đồ chi phí đệm (proximity cost): ô nằm sát tường/công trình/vật cản bị cộng nhẹ chi phí
      // -> Đơn vị tự động đi uốn vòng rộng rãi thay vì cọ sát mép tường hay hàng rào!
      const extraCost = new Uint8Array(N * N);
      for (let gz = 1; gz < N - 1; gz++) {
        const row = gz * N;
        for (let gx = 1; gx < N - 1; gx++) {
          const idx = row + gx;
          if (grid[idx] === 0) continue;
          if (grid[idx - 1] === 0 || grid[idx + 1] === 0 || grid[idx - N] === 0 || grid[idx + N] === 0) {
            extraCost[idx] = 2; // Sát vật cản (ngăn cọ tường)
          } else if (grid[idx - N - 1] === 0 || grid[idx - N + 1] === 0 || grid[idx + N - 1] === 0 || grid[idx + N + 1] === 0) {
            extraCost[idx] = 1; // Góc chéo vật cản
          }
        }
      }

      this.passCache[moveClass] = grid;
      this.costCache[moveClass] = extraCost;
      return grid;
    },

    worldToCell: function (x, z) {
      const N = this.gridCols;
      const half = Game.CONFIG.PLAYABLE_SIZE / 2;
      const gx = Math.max(0, Math.min(N - 1, Math.floor((x + half) / this.cellSize)));
      const gz = Math.max(0, Math.min(N - 1, Math.floor((z + half) / this.cellSize)));
      return { gx: gx, gz: gz };
    },

    cellToWorld: function (gx, gz) {
      const half = Game.CONFIG.PLAYABLE_SIZE / 2;
      return {
        x: -half + (gx + 0.5) * this.cellSize,
        z: -half + (gz + 0.5) * this.cellSize
      };
    },

    // Tìm ô walkable gần nhất theo khoảng cách Euclid tăng dần (ưu tiên ô không bị cô lập)
    findNearestWalkableCell: function (grid, gx, gz, maxRing) {
      const N = this.gridCols;
      if (grid[gz * N + gx] === 1) return { gx: gx, gz: gz };
      const limit = maxRing || 10;
      let best = null;
      let bestD2 = Infinity;
      for (let r = 1; r <= limit; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx >= 0 && nx < N && nz >= 0 && nz < N && grid[nz * N + nx] === 1) {
              const d2 = dx * dx + dz * dz;
              if (d2 < bestD2) {
                bestD2 = d2;
                best = { gx: nx, gz: nz };
              }
            }
          }
        }
        if (best) return best;
      }
      return null;
    },

    // Kiểm tra 1 điểm (ví dụ điểm xuất quân mới tuyển) có thực sự thông thoáng và có đường đi ra ngoài không (chống kẹt hốc giữa các công trình!)
    hasOpenExit: function (moveClass, x, z, minCells) {
      if (moveClass === "air") return true;
      const need = minCells || 10;
      const N = this.gridCols;
      const grid = this.getPassGrid(moveClass);
      const c = this.worldToCell(x, z);
      const startIdx = c.gz * N + c.gx;
      if (grid[startIdx] !== 1) return false;

      const visited = new Set([startIdx]);
      const queue = [startIdx];
      let head = 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < queue.length && visited.size < need) {
        const cur = queue[head++];
        const cx = cur % N;
        const cz = (cur - cx) / N;
        for (let d = 0; d < 4; d++) {
          const nx = cx + dirs[d][0];
          const nz = cz + dirs[d][1];
          if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
          const nIdx = nz * N + nx;
          if (grid[nIdx] === 1 && !visited.has(nIdx)) {
            visited.add(nIdx);
            queue.push(nIdx);
          }
        }
      }
      return visited.size >= need;
    },

    // Chuẩn hóa đoạn đường đi qua cầu: điểm vào cầu -> tim cầu -> điểm ra cầu thẳng hàng theo trục b.x
    stabilizeBridgeWaypoints: function (moveClass, startX, startZ, rawPath) {
      if (moveClass === "air" || !rawPath || rawPath.length === 0) return rawPath;
      const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
      if (!bridges || bridges.length === 0) return rawPath;

      let path = rawPath.slice();

      for (let bi = 0; bi < bridges.length; bi++) {
        const b = bridges[bi];
        const halfLen = b.length * 0.5;
        const zoneW = b.width * 0.5 + 10;
        const zoneZ = halfLen + 14;

        let firstIdx = -1;
        let lastIdx = -1;
        for (let i = 0; i < path.length; i++) {
          if (Math.abs(path[i].x - b.x) <= zoneW && Math.abs(path[i].z - b.z) <= zoneZ) {
            if (firstIdx === -1) firstIdx = i;
            lastIdx = i;
          }
        }

        if (firstIdx === -1) continue;

        const prevPt = firstIdx > 0 ? path[firstIdx - 1] : { x: startX, z: startZ };
        const nextPt = lastIdx < path.length - 1 ? path[lastIdx + 1] : path[lastIdx];

        const goingSouth = nextPt.z >= prevPt.z;
        const northApproachZ = b.z - (halfLen + 8.5);
        const southApproachZ = b.z + (halfLen + 8.5);
        const entryZ = goingSouth ? northApproachZ : southApproachZ;
        const exitZ  = goingSouth ? southApproachZ : northApproachZ;

        const spansBridge =
          (Math.min(prevPt.z, nextPt.z) < b.z + halfLen * 0.45 && Math.max(prevPt.z, nextPt.z) > b.z - halfLen * 0.45) &&
          (Math.abs(nextPt.z - prevPt.z) > 14 || Game.MapData.isOnBridge(startX, startZ) || Game.MapData.isOnBridge(path[firstIdx].x, path[firstIdx].z));

        if (!spansBridge) continue;

        const bridgeWaypoints = [];
        const alreadyOnDeck = Game.MapData.isOnBridge(startX, startZ) && firstIdx === 0;
        if (!alreadyOnDeck) {
          bridgeWaypoints.push({ x: b.x, z: entryZ });
        }
        const endPt = path[path.length - 1];
        const endsOnBridge = lastIdx === path.length - 1 && Game.MapData.isOnBridge(endPt.x, endPt.z);
        if (endsOnBridge) {
          const clampedEndX = Math.max(b.x - (b.width * 0.5 - 2.2), Math.min(b.x + (b.width * 0.5 - 2.2), endPt.x));
          bridgeWaypoints.push({ x: clampedEndX, z: endPt.z });
        } else {
          bridgeWaypoints.push({ x: b.x, z: b.z });
          bridgeWaypoints.push({ x: b.x, z: exitZ });
        }

        path.splice(firstIdx, lastIdx - firstIdx + 1, ...bridgeWaypoints);
      }

      return path;
    },

    // Tìm đường A* dùng Binary Min-Heap siêu tốc trên lưới 6m (240x240), làm mịn đường không cắt góc công trình
    findPath: function (moveClass, startX, startZ, endX, endZ) {
      if (moveClass === "air") {
        return [{ x: endX, z: endZ }];
      }

      // Fast-path: nếu đường thẳng từ vị trí hiện tại tới đích hoàn toàn sạch vật cản (full clearance) & ngắn (<140m) -> đi thẳng!
      const directDist = Math.hypot(endX - startX, endZ - startZ);
      if (directDist <= 140 &&
          this.canMoveTo(moveClass, endX, endZ, false).ok &&
          this.isSegmentPassable(moveClass, startX, startZ, endX, endZ) &&
          !this.getBridgeCorridorAt(startX, startZ, 12) &&
          !this.getBridgeCorridorAt(endX, endZ, 12)) {
        return [{ x: endX, z: endZ }];
      }

      const N = this.gridCols;
      const grid = this.getPassGrid(moveClass);
      const extraCost = this.costCache[moveClass];

      const sRaw = this.worldToCell(startX, startZ);
      const eRaw = this.worldToCell(endX, endZ);
      const start = this.findNearestWalkableCell(grid, sRaw.gx, sRaw.gz, 10);
      const goal = this.findNearestWalkableCell(grid, eRaw.gx, eRaw.gz, 10);
      if (!start || !goal) return null;

      if (start.gx === goal.gx && start.gz === goal.gz) {
        if (this.canMoveTo(moveClass, endX, endZ, false).ok && this.isSegmentPassable(moveClass, startX, startZ, endX, endZ)) {
          return [{ x: endX, z: endZ }];
        }
        return [this.cellToWorld(goal.gx, goal.gz)];
      }

      const total = N * N;
      const gScore = new Float32Array(total);
      gScore.fill(1e9);
      const cameFrom = new Int32Array(total);
      cameFrom.fill(-1);
      const closed = new Uint8Array(total);

      const startIdx = start.gz * N + start.gx;
      const goalIdx = goal.gz * N + goal.gx;

      // Binary Min-Heap lưu cặp (idx, f) bằng 2 mảng phẳng -> cực nhanh, ít rác bộ nhớ
      const heapIdx = [];
      const heapF = [];
      const heapPush = (nodeIdx, fVal) => {
        let pos = heapIdx.length;
        heapIdx.push(nodeIdx);
        heapF.push(fVal);
        while (pos > 0) {
          const parent = (pos - 1) >> 1;
          if (heapF[parent] <= fVal) break;
          heapIdx[pos] = heapIdx[parent];
          heapF[pos] = heapF[parent];
          pos = parent;
        }
        heapIdx[pos] = nodeIdx;
        heapF[pos] = fVal;
      };
      const heapPop = () => {
        const top = heapIdx[0];
        const lastIdx = heapIdx.pop();
        const lastF = heapF.pop();
        const len = heapIdx.length;
        if (len > 0) {
          let pos = 0;
          while (true) {
            let left = (pos << 1) + 1;
            if (left >= len) break;
            let right = left + 1;
            let smallest = (right < len && heapF[right] < heapF[left]) ? right : left;
            if (lastF <= heapF[smallest]) break;
            heapIdx[pos] = heapIdx[smallest];
            heapF[pos] = heapF[smallest];
            pos = smallest;
          }
          heapIdx[pos] = lastIdx;
          heapF[pos] = lastF;
        }
        return top;
      };

      gScore[startIdx] = 0;
      heapPush(startIdx, Math.hypot(goal.gx - start.gx, goal.gz - start.gz));

      const dirs = [
        [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
        [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
      ];

      let found = false;
      let iterations = 0;
      const maxIter = 24000;

      while (heapIdx.length > 0 && iterations < maxIter) {
        const current = heapPop();
        if (closed[current]) continue;
        closed[current] = 1;
        iterations++;

        if (current === goalIdx) {
          found = true;
          break;
        }

        const cx = current % N;
        const cz = (current - cx) / N;
        const curG = gScore[current];

        for (let d = 0; d < 8; d++) {
          const nx = cx + dirs[d][0];
          const nz = cz + dirs[d][1];
          if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
          const nIdx = nz * N + nx;
          if (closed[nIdx] || grid[nIdx] === 0) continue;

          // Chống cắt chéo góc tường/công trình khi đi chéo
          if (d >= 4) {
            if (grid[cz * N + nx] === 0 || grid[nz * N + cx] === 0) continue;
          }

          const proxPenalty = extraCost ? (extraCost[nIdx] * 0.65) : 0;
          const tentativeG = curG + dirs[d][2] + proxPenalty;
          if (tentativeG < gScore[nIdx]) {
            cameFrom[nIdx] = current;
            gScore[nIdx] = tentativeG;
            const hCost = Math.hypot(goal.gx - nx, goal.gz - nz);
            heapPush(nIdx, tentativeG + hCost);
          }
        }
      }

      if (!found) return null;

      const rawPath = [];
      let curr = goalIdx;
      while (curr !== -1 && curr !== startIdx) {
        const cx = curr % N;
        const cz = (curr - cx) / N;
        rawPath.push(this.cellToWorld(cx, cz));
        curr = cameFrom[curr];
      }
      rawPath.reverse();

      if (rawPath.length === 0) return [this.cellToWorld(goal.gx, goal.gz)];

      if (this.canMoveTo(moveClass, endX, endZ, false).ok) {
        const lastP = rawPath[rawPath.length - 1];
        if (this.isSegmentPassable(moveClass, lastP.x, lastP.z, endX, endZ)) {
          rawPath[rawPath.length - 1] = { x: endX, z: endZ };
        }
      }

      // Chuẩn hóa phễu vào/ra cầu trước khi rút gọn điểm
      const bridgedPath = this.stabilizeBridgeWaypoints(moveClass, startX, startZ, rawPath);

      // Làm mượt đường đi bằng line-of-sight an toàn (greedy string-pulling, KHÔNG bao giờ bỏ điểm trên cầu và KHÔNG cắt góc công trình!)
      if (bridgedPath.length <= 2) return bridgedPath;
      const smoothPath = [];
      let anchorX = startX;
      let anchorZ = startZ;
      let i = 0;
      while (i < bridgedPath.length) {
        if (this.getBridgeCorridorAt(bridgedPath[i].x, bridgedPath[i].z, 10)) {
          smoothPath.push(bridgedPath[i]);
          anchorX = bridgedPath[i].x;
          anchorZ = bridgedPath[i].z;
          i++;
          continue;
        }
        let furthest = i;
        const maxLook = Math.min(bridgedPath.length - 1, i + 12);
        for (let j = maxLook; j > i; j--) {
          if (this.getBridgeCorridorAt(bridgedPath[j].x, bridgedPath[j].z, 10)) continue;
          if (this.isSegmentPassable(moveClass, anchorX, anchorZ, bridgedPath[j].x, bridgedPath[j].z)) {
            furthest = j;
            break;
          }
        }
        smoothPath.push(bridgedPath[furthest]);
        anchorX = bridgedPath[furthest].x;
        anchorZ = bridgedPath[furthest].z;
        i = furthest + 1;
      }

      return smoothPath.length > 0 ? smoothPath : bridgedPath;
    },

    isValidStructureSite: function (x, z, radius, existingSites) {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const half = CONFIG.PLAYABLE_SIZE / 2 - 48;

      if (Math.abs(x) > half || Math.abs(z) > half) return false;
      if (MapData.isOnBridge(x, z) || this.isOnBridgeOrApproach(x, z)) return false;

      const rz = MapData.getRiverCenterZ(x);
      const rw = MapData.getRiverHalfWidth(x);
      if (Math.abs(z - rz) < rw + radius + 18) return false;

      const samples = [[x, z]];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        samples.push([x + Math.cos(a) * radius, z + Math.sin(a) * radius]);
      }

      let minH = Infinity;
      let maxH = -Infinity;
      for (let i = 0; i < samples.length; i++) {
        const sx = samples[i][0];
        const sz = samples[i][1];
        const h = MapData.getTerrainHeight(sx, sz);
        const slope = MapData.getTerrainSlope(sx, sz);
        if (h < CONFIG.WATER_LEVEL + 1.8) return false;
        if (h > 11.0) return false;
        if (slope > 0.28) return false;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
      if (maxH - minH > 3.4) return false;

      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        if (Math.abs(x - ob.x) < ob.hw + radius + 6 && Math.abs(z - ob.z) < ob.hd + radius + 6) {
          return false;
        }
      }

      if (MapData.FOREST_POINTS && MapData.FOREST_POINTS.length > 0) {
        const fRad = radius + 4.5;
        const fRadSq = fRad * fRad;
        for (let i = 0; i < MapData.FOREST_POINTS.length; i++) {
          const fp = MapData.FOREST_POINTS[i];
          const dx = x - fp.x;
          const dz = z - fp.z;
          if (dx * dx + dz * dz < fRadSq) return false;
        }
      }

      if (existingSites) {
        for (let i = 0; i < existingSites.length; i++) {
          const s = existingSites[i];
          if (Math.hypot(x - s.x, z - s.z) < (s.r || 16) + radius + 14) {
            return false;
          }
        }
      }

      return true;
    }
  };

  Game.Navigation = Navigation;
})(window);
