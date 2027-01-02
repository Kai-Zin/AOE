(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const Navigation = {
    gridCols: 120,
    cellSize: 12, // 1440 / 12 = 120x120 ô -> đủ mịn để không kẹt đầu cầu và né nhà/cây chính xác
    passCache: {},

    init: function () {
      this.gridCols = Math.round(Game.CONFIG.PLAYABLE_SIZE / this.cellSize);
      this.passCache = {};
    },

    invalidateCache: function () {
      this.passCache = {};
    },

    // Kiểm tra điểm có nằm trên cầu hoặc đoạn dẫn vào 2 đầu cầu không
    isOnBridgeOrApproach: function (x, z) {
      const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        if (Math.abs(x - b.x) <= b.width * 0.56 && Math.abs(z - b.z) <= b.length * 0.56 + 10) {
          return true;
        }
      }
      return false;
    },

    // Kiểm tra va chạm với nhà chính, mỏ dầu, công trình dân sự và công trình mới xây
    checkStructureCollision: function (x, z, pad) {
      const MapData = Game.MapData;
      const p = pad || 1.4;

      // 1. Công trình dân sự & xác xe trên bản đồ
      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        if (Math.abs(x - ob.x) <= ob.hw + p && Math.abs(z - ob.z) <= ob.hd + p) {
          return ob.label || "Công trình";
        }
      }

      // 2. Công trình quân sự người chơi / địch xây dựng (G3)
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (Math.hypot(x - b.x, z - b.z) < b.radius + p) {
            return b.name || "Công trình căn cứ";
          }
        }
      }

      // 3. Nhà chính 2 phe
      const mm = Game.MatchManager;
      if (mm) {
        if (mm.playerHQ && mm.playerHQ.hp > 0 && Math.hypot(x - mm.playerHQ.x, z - mm.playerHQ.z) < mm.playerHQ.radius + p) {
          return mm.playerHQ.name;
        }
        if (mm.enemyHQ && mm.enemyHQ.hp > 0 && Math.hypot(x - mm.enemyHQ.x, z - mm.enemyHQ.z) < mm.enemyHQ.radius + p) {
          return mm.enemyHQ.name;
        }
      }

      return null;
    },

    // Kiểm tra tọa độ (x, z) có hợp lệ cho từng lớp di chuyển không
    canMoveTo: function (moveClass, x, z, ignoreDynamicPad) {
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

      // 2. Cầu và đoạn dẫn đầu cầu: luôn thông thoáng cho bộ binh, cơ giới và lội nước
      if (MapData.isOnBridge(x, z) || this.isOnBridgeOrApproach(x, z)) {
        const hBridge = MapData.getTerrainHeight(x, z);
        if (MapData.isOnBridge(x, z) || hBridge >= CONFIG.WATER_LEVEL + 0.15) {
          return { ok: true, speedMult: 1.12, onBridge: MapData.isOnBridge(x, z) };
        }
      }

      const h = MapData.getTerrainHeight(x, z);
      const slope = MapData.getTerrainSlope(x, z);

      // 3. Né công trình, nhà dân, nhà chính
      const pad = ignoreDynamicPad ? 0.5 : (moveClass === "infantry" ? 1.0 : 2.0);
      const hitStruct = this.checkStructureCollision(x, z, pad);
      if (hitStruct) {
        return { ok: false, reason: "Bị cản bởi " + hitStruct + "." };
      }

      // 4. Né cây lớn (cơ giới né cây dày; bộ binh đi chậm qua rừng)
      if (moveClass !== "infantry" && MapData.FOREST_POINTS && MapData.FOREST_POINTS.length > 0) {
        const treeRadSq = 4.2 * 4.2;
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

      // 7. Xe tăng & xe mặt đất: chỉ qua sông bằng cầu, không xuống nước
      if (h < CONFIG.WATER_LEVEL + 0.3) {
        return { ok: false, reason: "Xe mặt đất chỉ qua sông bằng cầu, không thể xuống nước." };
      }
      if (slope > 0.38 || h > 14.0) {
        return { ok: false, reason: "Địa hình quá dốc đối với phương tiện cơ giới." };
      }
      const onRoad = MapData.getRoadDistance(x, z) < 5.2;
      return { ok: true, speedMult: onRoad ? 1.15 : (slope > 0.22 ? 0.78 : 1.0) };
    },

    getPassGrid: function (moveClass) {
      if (this.passCache[moveClass]) return this.passCache[moveClass];

      const N = this.gridCols;
      const half = Game.CONFIG.PLAYABLE_SIZE / 2;
      const grid = new Uint8Array(N * N);

      for (let gz = 0; gz < N; gz++) {
        const wz = -half + (gz + 0.5) * this.cellSize;
        for (let gx = 0; gx < N; gx++) {
          const wx = -half + (gx + 0.5) * this.cellSize;
          const res = this.canMoveTo(moveClass, wx, wz, false);
          grid[gz * N + gx] = res.ok ? 1 : 0;
        }
      }

      // Đảm bảo hành lang qua cầu & 2 đầu cầu luôn mở rộng thông thoáng trong lưới A*
      if (moveClass !== "air") {
        const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
        for (let i = 0; i < bridges.length; i++) {
          const b = bridges[i];
          const minZ = b.z - b.length * 0.5 - 24;
          const maxZ = b.z + b.length * 0.5 + 24;
          for (let wz = minZ; wz <= maxZ; wz += this.cellSize * 0.5) {
            for (let wx = b.x - b.width * 0.45; wx <= b.x + b.width * 0.45; wx += this.cellSize * 0.5) {
              const c = this.worldToCell(wx, wz);
              grid[c.gz * N + c.gx] = 1;
            }
          }
        }
      }

      this.passCache[moveClass] = grid;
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

    findNearestWalkableCell: function (grid, gx, gz) {
      const N = this.gridCols;
      if (grid[gz * N + gx] === 1) return { gx: gx, gz: gz };
      for (let r = 1; r <= 5; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx >= 0 && nx < N && nz >= 0 && nz < N && grid[nz * N + nx] === 1) {
              return { gx: nx, gz: nz };
            }
          }
        }
      }
      return null;
    },

    // Tìm đường A* ổn định (có làm gọn đường đi để tránh zig-zag và không kẹt đầu cầu)
    findPath: function (moveClass, startX, startZ, endX, endZ) {
      if (moveClass === "air") {
        return [{ x: endX, z: endZ }];
      }

      const N = this.gridCols;
      const grid = this.getPassGrid(moveClass);

      const sRaw = this.worldToCell(startX, startZ);
      const eRaw = this.worldToCell(endX, endZ);
      const start = this.findNearestWalkableCell(grid, sRaw.gx, sRaw.gz);
      const goal = this.findNearestWalkableCell(grid, eRaw.gx, eRaw.gz);
      if (!start || !goal) return null;

      if (start.gx === goal.gx && start.gz === goal.gz) {
        return [{ x: endX, z: endZ }];
      }

      const total = N * N;
      const gScore = new Float32Array(total);
      gScore.fill(1e9);
      const fScore = new Float32Array(total);
      fScore.fill(1e9);
      const cameFrom = new Int32Array(total);
      cameFrom.fill(-1);
      const closed = new Uint8Array(total);
      const inOpen = new Uint8Array(total);

      const startIdx = start.gz * N + start.gx;
      const goalIdx = goal.gz * N + goal.gx;

      gScore[startIdx] = 0;
      fScore[startIdx] = Math.hypot(goal.gx - start.gx, goal.gz - start.gz);

      const open = [startIdx];
      inOpen[startIdx] = 1;

      const dirs = [
        [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
        [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
      ];

      let found = false;
      let iterations = 0;
      const maxIter = 7500;

      while (open.length > 0 && iterations < maxIter) {
        iterations++;
        let bestPos = 0;
        let bestF = fScore[open[0]];
        for (let i = 1; i < open.length; i++) {
          const f = fScore[open[i]];
          if (f < bestF) {
            bestF = f;
            bestPos = i;
          }
        }

        const current = open[bestPos];
        open[bestPos] = open[open.length - 1];
        open.pop();
        inOpen[current] = 0;

        if (current === goalIdx) {
          found = true;
          break;
        }
        closed[current] = 1;

        const cx = current % N;
        const cz = (current - cx) / N;

        for (let d = 0; d < 8; d++) {
          const nx = cx + dirs[d][0];
          const nz = cz + dirs[d][1];
          if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
          const nIdx = nz * N + nx;
          if (closed[nIdx] || grid[nIdx] === 0) continue;

          if (d >= 4) {
            if (grid[cz * N + nx] === 0 || grid[nz * N + cx] === 0) continue;
          }

          const tentativeG = gScore[current] + dirs[d][2];
          if (tentativeG < gScore[nIdx]) {
            cameFrom[nIdx] = current;
            gScore[nIdx] = tentativeG;
            fScore[nIdx] = tentativeG + Math.hypot(goal.gx - nx, goal.gz - nz);
            if (!inOpen[nIdx]) {
              open.push(nIdx);
              inOpen[nIdx] = 1;
            }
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

      if (this.canMoveTo(moveClass, endX, endZ, false).ok && rawPath.length > 0) {
        rawPath[rawPath.length - 1] = { x: endX, z: endZ };
      }

      // Làm gọn đường đi: bỏ các điểm thẳng hàng liên tiếp
      if (rawPath.length <= 2) return rawPath;
      const smoothPath = [rawPath[0]];
      for (let i = 1; i < rawPath.length - 1; i++) {
        const prev = smoothPath[smoothPath.length - 1];
        const cur = rawPath[i];
        const next = rawPath[i + 1];
        const v1x = cur.x - prev.x;
        const v1z = cur.z - prev.z;
        const v2x = next.x - cur.x;
        const v2z = next.z - cur.z;
        const cross = Math.abs(v1x * v2z - v1z * v2x);
        if (cross > 0.5) {
          smoothPath.push(cur);
        }
      }
      smoothPath.push(rawPath[rawPath.length - 1]);
      return smoothPath;
    },

    isValidStructureSite: function (x, z, radius, existingSites) {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const half = CONFIG.PLAYABLE_SIZE / 2 - 48;

      if (Math.abs(x) > half || Math.abs(z) > half) return false;
      if (MapData.isOnBridge(x, z)) return false;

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
