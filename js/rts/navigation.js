(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const Navigation = {
    gridCols: 120,
    cellSize: 12, // 1440 / 12 = 120x120 ô
    passCache: {},

    init: function () {
      this.gridCols = Math.round(Game.CONFIG.PLAYABLE_SIZE / this.cellSize);
      this.passCache = {};
    },

    invalidateCache: function () {
      this.passCache = {};
    },

    // Trả về cây cầu nếu (x, z) nằm trên mặt cầu hoặc trong hành lang đầu cầu dẫn lên mặt cầu
    getBridgeCorridorAt: function (x, z, extraZ) {
      const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
      const ez = extraZ !== undefined ? extraZ : 12;
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        const halfInnerW = b.width * 0.5 - 0.8; // Giữ chặt trong lan can (với cầu 18m -> ±8.2m)
        if (Math.abs(x - b.x) <= halfInnerW && Math.abs(z - b.z) <= b.length * 0.5 + ez) {
          return b;
        }
      }
      return null;
    },

    // Kiểm tra điểm có nằm trên cầu hoặc đoạn dẫn vào 2 đầu cầu không
    isOnBridgeOrApproach: function (x, z) {
      return !!this.getBridgeCorridorAt(x, z, 12);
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

      // 2. Công trình quân sự người chơi / địch xây dựng (G3 & Trại tập trung G15)
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.typeId === "rally_camp" && b.state === "completed") {
            if (Game.RallyCampManager && Game.RallyCampManager.checkCampSubCollision) {
              const subHit = Game.RallyCampManager.checkCampSubCollision(b, x, z, Math.min(p, 1.0));
              if (subHit) return subHit;
            }
            continue;
          }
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

    // Kiểm tra tọa độ (x, z) có hợp lệ cho từng lớp di chuyển không (KHÔNG cho phép xuyên núi/nhà/sông)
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

      // 2. Cầu và đoạn dẫn đầu cầu: chỉ thông thoáng bên trong lòng cầu (không xuyên lan can) và trên bờ khô
      const onBridgeDeck = MapData.isOnBridge(x, z);
      if (onBridgeDeck) {
        return { ok: true, speedMult: 1.12, onBridge: true };
      }
      const corridor = this.getBridgeCorridorAt(x, z, 12);
      if (corridor) {
        const hApproach = MapData.getTerrainHeight(x, z);
        if (hApproach >= CONFIG.WATER_LEVEL + 0.15) {
          const hitStructAp = this.checkStructureCollision(x, z, 0.4);
          if (!hitStructAp) {
            return { ok: true, speedMult: 1.12, onBridge: false, onApproach: true };
          }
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

    // Kiểm tra đoạn thẳng nối (x1,z1)->(x2,z2) có hoàn toàn hợp lệ không (tránh cắt góc rơi xuống sông / xuyên vật cản)
    isSegmentPassable: function (moveClass, x1, z1, x2, z2) {
      if (moveClass === "air") return true;
      const dist = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(2, Math.ceil(dist / 3.5));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        if (!this.canMoveTo(moveClass, x, z, true).ok) return false;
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
        for (let gx = 0; gx < N; gx++) {
          const wx = -half + (gx + 0.5) * this.cellSize;
          const res = this.canMoveTo(moveClass, wx, wz, false);
          grid[gz * N + gx] = res.ok ? 1 : 0;
        }
      }

      // Đảm bảo trục tim cầu và 2 đầu cầu luôn liên thông 100% trong lưới A*,
      // đồng thời TUYỆT ĐỐI KHÔNG ép các ô ngoài lan can cầu (rơi xuống sông) thành walkable!
      if (moveClass !== "air") {
        const bridges = Game.MapData.BRIDGES || [Game.MapData.BRIDGE];
        for (let i = 0; i < bridges.length; i++) {
          const b = bridges[i];
          const minZ = b.z - b.length * 0.5 - 22;
          const maxZ = b.z + b.length * 0.5 + 22;
          const centerCell = this.worldToCell(b.x, b.z);
          for (let wz = minZ; wz <= maxZ; wz += this.cellSize * 0.5) {
            // Luôn mở trục cột tâm cầu nối liền 2 bờ
            const cMid = this.worldToCell(b.x, wz);
            const midPos = this.cellToWorld(cMid.gx, cMid.gz);
            if (Game.MapData.isOnBridge(midPos.x, midPos.z) ||
                Game.MapData.getTerrainHeight(midPos.x, midPos.z) >= Game.CONFIG.WATER_LEVEL + 0.15) {
              grid[cMid.gz * N + cMid.gx] = 1;
            }
            // Chỉ mở thêm ô lân cận nếu tâm ô đó thực sự nằm trên mặt cầu hoặc trên bờ khô
            for (let dx = -1; dx <= 1; dx++) {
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

      // G15: Đảm bảo cổng chính phía Nam & hệ thống đường nội bộ của Trại tập trung đã hoàn thành luôn liên thông trong lưới A*
      if (moveClass !== "air" && Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.typeId !== "rally_camp" || b.state !== "completed" || b.hp <= 0) continue;
          // Mở hành lang đường trục Bắc-Nam từ cổng Nam (z + 44) vào tâm trại (z - 28)
          for (let wz = b.z - 28; wz <= b.z + 44; wz += this.cellSize * 0.5) {
            for (let dx = -6; dx <= 6; dx += 6) {
              const c = this.worldToCell(b.x + dx, wz);
              grid[c.gz * N + c.gx] = 1;
            }
          }
          // Mở đường trục ngang Đông-Tây nối 4 phân khu
          for (let wx = b.x - 32; wx <= b.x + 32; wx += this.cellSize * 0.5) {
            const c = this.worldToCell(wx, b.z + 1.0);
            grid[c.gz * N + c.gx] = 1;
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
      for (let r = 1; r <= 6; r++) {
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

    // Chuẩn hóa đoạn đường đi qua cầu: tạo điểm vào cầu -> tim cầu -> điểm ra cầu thẳng hàng theo trục b.x
    // Giúp xe tăng & bộ binh đi êm qua cả 2 chiều (Bắc <-> Nam) mà không bao giờ cắt góc rơi xuống sông hoặc đâm lan can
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

        // Xác định đoạn cầu này có thực sự đi qua cầu không (hay chỉ đi ngang bờ bên kia)
        const spansBridge =
          (Math.min(prevPt.z, nextPt.z) < b.z + halfLen * 0.45 && Math.max(prevPt.z, nextPt.z) > b.z - halfLen * 0.45) &&
          (Math.abs(nextPt.z - prevPt.z) > 14 || Game.MapData.isOnBridge(startX, startZ) || Game.MapData.isOnBridge(path[firstIdx].x, path[firstIdx].z));

        if (!spansBridge) continue;

        const bridgeWaypoints = [];
        // Nếu đơn vị chưa ở trên mặt cầu thì đi qua điểm phễu vào cầu trước
        const alreadyOnDeck = Game.MapData.isOnBridge(startX, startZ) && firstIdx === 0;
        if (!alreadyOnDeck) {
          bridgeWaypoints.push({ x: b.x, z: entryZ });
        }
        // Điểm giữa cầu nếu mục tiêu không dừng ngay trước tâm cầu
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

    // Tìm đường A* ổn định (làm gọn đường đi có kiểm tra va chạm đoạn thẳng + phễu dẫn 2 đầu cầu)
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
        if (this.canMoveTo(moveClass, endX, endZ, true).ok && this.isSegmentPassable(moveClass, startX, startZ, endX, endZ)) {
          return [{ x: endX, z: endZ }];
        }
        return [this.cellToWorld(goal.gx, goal.gz)];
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
      const maxIter = 9000;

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

      // Chuẩn hóa phễu vào/ra cầu trước khi rút gọn điểm
      const bridgedPath = this.stabilizeBridgeWaypoints(moveClass, startX, startZ, rawPath);

      // Làm gọn đường đi an toàn: chỉ bỏ điểm trung gian nếu thẳng hàng VÀ đoạn nối thông thoáng 100%
      if (bridgedPath.length <= 2) return bridgedPath;
      const smoothPath = [bridgedPath[0]];
      for (let i = 1; i < bridgedPath.length - 1; i++) {
        const prev = smoothPath[smoothPath.length - 1];
        const cur = bridgedPath[i];
        const next = bridgedPath[i + 1];
        // Không bao giờ bỏ điểm nằm trên hành lang cầu
        if (this.getBridgeCorridorAt(cur.x, cur.z, 10)) {
          smoothPath.push(cur);
          continue;
        }
        const v1x = cur.x - prev.x;
        const v1z = cur.z - prev.z;
        const v2x = next.x - cur.x;
        const v2z = next.z - cur.z;
        const cross = Math.abs(v1x * v2z - v1z * v2x);
        if (cross > 0.5 || !this.isSegmentPassable(moveClass, prev.x, prev.z, next.x, next.z)) {
          smoothPath.push(cur);
        }
      }
      smoothPath.push(bridgedPath[bridgedPath.length - 1]);
      return smoothPath;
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
