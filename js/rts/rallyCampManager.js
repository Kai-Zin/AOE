(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // HỆ THỐNG TRẠI TẬP TRUNG QUÂN (G15)
  // - Quản lý đặt tên tuần tự (Trại tập trung 01, 02, 03...), phân khu 4 binh chủng, sức chứa từng ô đỗ
  // - Tự động điều quân mới tuyển về trại phù hợp gần nhất
  // - Theo dõi thời gian giao tranh cuối, tự động trở về trại sau 3–4 phút nhàn rỗi
  // - Giữ nguyên cơ chế sân bay (tiếp tế/nhiên liệu ở sân bay), ICBM, phòng không cố định, khai thác dầu
  // - Hỗ trợ người chơi, AI đối phương và Lưu/Tải game hoàn chỉnh
  const RallyCampManager = {
    counters: { player: 0, enemy: 0 },

    ZONE_LABELS: {
      infantry: "Bộ binh",
      vehicle:  "Xe cơ giới",
      air:      "Không quân",
      special:  "Đặc biệt"
    },

    // Quy hoạch tọa độ cục bộ (tính từ tâm Trại 76m x 68m, Cổng Nam tại z = +34)
    // Toàn bộ ô đỗ được bố trí tách biệt, né đường nội bộ, lều trại và hàng rào -> không chồng lấn!
    SLOT_TEMPLATES: {
      // Khu Bộ binh (Tây Nam: 8 vị trí — 4 vị trí Bộ binh + 4 vị trí Trinh sát/Công binh)
      infantry: [
        { lx: -25.5, lz: 12.0, yaw:  Math.PI / 2, prefer: ["infantry"] },
        { lx: -17.0, lz: 12.0, yaw:  Math.PI / 2, prefer: ["infantry"] },
        { lx: -25.5, lz: 20.0, yaw:  Math.PI / 2, prefer: ["infantry"] },
        { lx: -17.0, lz: 20.0, yaw:  Math.PI / 2, prefer: ["infantry"] },
        { lx: -25.5, lz: 28.0, yaw:  Math.PI / 2, prefer: ["recon", "engineer"] },
        { lx: -17.0, lz: 28.0, yaw:  Math.PI / 2, prefer: ["recon", "engineer"] },
        { lx: -10.5, lz: 15.0, yaw:  Math.PI / 2, prefer: ["recon", "infantry"] },
        { lx: -10.5, lz: 25.0, yaw:  Math.PI / 2, prefer: ["engineer", "recon"] }
      ],
      // Khu Xe cơ giới (Đông Nam: 6 ô đỗ sơn vạch vàng rộng 10m x 13.5m, đầu xe hướng ra đường nội bộ)
      vehicle: [
        { lx:  13.0, lz: 13.0, yaw:  Math.PI,     prefer: ["tank"] },
        { lx:  23.0, lz: 13.0, yaw:  Math.PI,     prefer: ["tank"] },
        { lx:  32.5, lz: 13.0, yaw:  Math.PI,     prefer: ["amphibious", "aa_vehicle"] },
        { lx:  13.0, lz: 26.5, yaw: -Math.PI / 2, prefer: ["missile_launcher", "aa_vehicle"] },
        { lx:  23.0, lz: 26.5, yaw:  Math.PI,     prefer: ["amphibious", "oil_truck"] },
        { lx:  32.5, lz: 26.5, yaw:  Math.PI,     prefer: ["oil_truck", "missile_launcher"] }
      ],
      // Khu Không quân (Tây Bắc: 4 vị trí đỗ — 2 Tiêm kích hàng Bắc + 2 Trực thăng hàng Nam)
      air: [
        { lx: -28.5, lz: -24.0, yaw:  Math.PI / 2, prefer: ["fighter_jet"] },
        { lx: -13.5, lz: -24.0, yaw:  Math.PI / 2, prefer: ["fighter_jet"] },
        { lx: -28.5, lz: -11.5, yaw:  Math.PI / 2, prefer: ["helicopter"] },
        { lx: -13.5, lz: -11.5, yaw:  Math.PI / 2, prefer: ["helicopter"] }
      ],
      // Khu Đơn vị đặc biệt (Đông Bắc: 2 bãi chờ lớn cho ICBM & Bệ PK cố định)
      special: [
        { lx:  15.0, lz: -18.5, yaw:  0, prefer: ["icbm"] },
        { lx:  28.5, lz: -18.5, yaw:  0, prefer: ["icbm", "fixed_aa"] }
      ]
    },

    // Các khối vật cản cứng nội khu (lều, chốt gác, hầm kỹ thuật, tường rào 4 mặt chừa cổng Nam rộng 22m)
    // Dùng để Navigation & UnitSeparation cho phép quân chạy vào đường nội bộ & bãi đỗ nhưng không xuyên tường/lều
    SUB_OBSTACLES: [
      // 2 Lều bộ binh sát vách Tây
      { lx: -33.8, lz:  14.0, hw: 2.6, hd: 4.0, label: "Lều bộ binh" },
      { lx: -33.8, lz:  25.5, hw: 2.6, hd: 4.0, label: "Lều bộ binh" },
      // Hầm kỹ thuật góc Đông Bắc
      { lx:  34.2, lz: -29.5, hw: 3.0, hd: 2.8, label: "Nhà chỉ huy trại" },
      // 2 chốt gác hai bên cổng chính phía Nam
      { lx: -13.2, lz:  33.2, hw: 1.8, hd: 1.6, label: "Chốt gác cổng" },
      { lx:  13.2, lz:  33.2, hw: 1.8, hd: 1.6, label: "Chốt gác cổng" },
      // Hàng rào bao quanh 4 mặt (chừa trống cổng chính phía Nam: x từ -11 đến +11)
      { lx:   0.0, lz: -34.2, hw: 38.4, hd: 0.9, label: "Hàng rào Bắc trại" },
      { lx: -38.2, lz:   0.0, hw:  0.9, hd: 34.4, label: "Hàng rào Tây trại" },
      { lx:  38.2, lz:   0.0, hw:  0.9, hd: 34.4, label: "Hàng rào Đông trại" },
      { lx: -24.8, lz:  34.2, hw: 13.4, hd: 0.9, label: "Hàng rào Nam trại" },
      { lx:  24.8, lz:  34.2, hw: 13.4, hd: 0.9, label: "Hàng rào Nam trại" }
    ],

    init: function () {
      this.reset();
    },

    reset: function () {
      this.counters = { player: 0, enemy: 0 };
    },

    // Gán cấu trúc dữ liệu Trại tập trung ngay khi khởi tạo công trình rally_camp
    initCampBuilding: function (building, savedData) {
      if (!building || building.typeId !== "rally_camp") return;
      const fac = building.faction || "player";

      if (savedData && savedData.campNumber) {
        building.campNumber = savedData.campNumber;
        if (savedData.campNumber > (this.counters[fac] || 0)) {
          this.counters[fac] = savedData.campNumber;
        }
      } else {
        this.counters[fac] = (this.counters[fac] || 0) + 1;
        building.campNumber = this.counters[fac];
      }

      const numStr = String(building.campNumber).padStart(2, "0");
      building.name = (savedData && savedData.name)
        ? savedData.name
        : ((fac === "enemy" ? "Trại tập trung Địch " : "Trại tập trung ") + numStr);

      // Tạo mảng sức chứa từng phân khu riêng biệt
      building.campZones = {
        infantry: new Array(this.SLOT_TEMPLATES.infantry.length).fill(null),
        vehicle:  new Array(this.SLOT_TEMPLATES.vehicle.length).fill(null),
        air:      new Array(this.SLOT_TEMPLATES.air.length).fill(null),
        special:  new Array(this.SLOT_TEMPLATES.special.length).fill(null)
      };

      if (savedData && savedData.campZones) {
        ["infantry", "vehicle", "air", "special"].forEach(zk => {
          if (Array.isArray(savedData.campZones[zk])) {
            for (let i = 0; i < building.campZones[zk].length && i < savedData.campZones[zk].length; i++) {
              building.campZones[zk][i] = savedData.campZones[zk][i];
            }
          }
        });
      }
    },

    // Ánh xạ loại đơn vị -> phân khu chức năng tương ứng trong Trại
    getZoneForUnitType: function (typeId) {
      if (typeId === "infantry" || typeId === "recon" || typeId === "engineer") return "infantry";
      if (typeId === "tank" || typeId === "amphibious" || typeId === "oil_truck" ||
          typeId === "aa_vehicle" || typeId === "missile_launcher") return "vehicle";
      if (typeId === "fighter_jet" || typeId === "helicopter") return "air";
      if (typeId === "icbm" || typeId === "fixed_aa") return "special";
      return "infantry";
    },

    getCompletedCamps: function (faction) {
      if (!Game.BuildingManager || !Game.BuildingManager.buildings) return [];
      const fac = faction || "player";
      return Game.BuildingManager.buildings.filter(
        b => b.typeId === "rally_camp" && b.faction === fac && b.hp > 0 && b.state === "completed"
      );
    },

    getCampById: function (campId) {
      if (!campId || !Game.BuildingManager) return null;
      const b = Game.BuildingManager.getBuildingById(campId);
      return (b && b.typeId === "rally_camp" && b.hp > 0) ? b : null;
    },

    // Tọa độ thế giới của một ô đỗ trong Trại
    getSlotWorldPos: function (camp, zoneKey, slotIdx) {
      const list = this.SLOT_TEMPLATES[zoneKey];
      if (!camp || !list || slotIdx < 0 || slotIdx >= list.length) return null;
      const tpl = list[slotIdx];
      return {
        x: camp.x + tpl.lx,
        z: camp.z + tpl.lz,
        yaw: tpl.yaw
      };
    },

    // Kiểm tra va chạm với tường rào & nhà nội khu của một Trại đã hoàn thành (đường nội bộ & ô đỗ hoàn toàn thông thoáng!)
    checkCampSubCollision: function (camp, x, z, pad) {
      const p = pad || 0.8;
      // Kiểm tra nhanh bằng hộp bao ngoài cùng trước khi duyệt từng khối con
      if (Math.abs(x - camp.x) > 40 + p || Math.abs(z - camp.z) > 36 + p) return null;
      for (let i = 0; i < this.SUB_OBSTACLES.length; i++) {
        const ob = this.SUB_OBSTACLES[i];
        if (Math.abs(x - (camp.x + ob.lx)) <= ob.hw + p && Math.abs(z - (camp.z + ob.lz)) <= ob.hd + p) {
          return ob.label;
        }
      }
      return null;
    },

    // Kiểm tra tọa độ (x, z) có nằm bên trong khuôn viên một Trại tập trung đã hoàn thành không
    isInsideCompletedCamp: function (x, z) {
      if (!Game.BuildingManager || !Game.BuildingManager.buildings) return null;
      const blds = Game.BuildingManager.buildings;
      for (let i = 0; i < blds.length; i++) {
        const b = blds[i];
        if (b.typeId === "rally_camp" && b.hp > 0 && b.state === "completed") {
          if (Math.abs(x - b.x) <= 37.5 && Math.abs(z - b.z) <= 33.5) return b;
        }
      }
      return null;
    },

    // Chọn ô trống tốt nhất trong phân khu (ưu tiên đúng phân loại nhỏ: tank/recon/fighter_jet/helicopter/oil_truck/icbm...)
    findFreeSlotIndex: function (camp, zoneKey, unitTypeId) {
      if (!camp || !camp.campZones || !camp.campZones[zoneKey]) return -1;
      const slots = camp.campZones[zoneKey];
      const templates = this.SLOT_TEMPLATES[zoneKey];

      // Lượt 1: ưu tiên ô chuyên biệt cho đúng loại binh chủng này
      for (let i = 0; i < slots.length; i++) {
        if (slots[i] === null && templates[i] && templates[i].prefer && templates[i].prefer.indexOf(unitTypeId) !== -1) {
          return i;
        }
      }
      // Lượt 2: lấy ô trống bất kỳ trong cùng phân khu
      for (let i = 0; i < slots.length; i++) {
        if (slots[i] === null) return i;
      }
      return -1;
    },

    // Giải phóng ô đỗ của một đơn vị (khi rời trại, đổi trại, bị tiêu diệt hoặc xóa)
    releaseUnitSlot: function (unit) {
      if (!unit) return;
      if (unit.campId && unit.campZone && unit.campSlot !== undefined && unit.campSlot >= 0) {
        const camp = this.getCampById(unit.campId);
        if (camp && camp.campZones && camp.campZones[unit.campZone]) {
          if (camp.campZones[unit.campZone][unit.campSlot] === unit.id) {
            camp.campZones[unit.campZone][unit.campSlot] = null;
          }
        }
      }
      // Quét an toàn toàn bộ trại để bảo đảm 1 đơn vị không bao giờ chiếm 2 ô
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.typeId !== "rally_camp" || !b.campZones) continue;
          ["infantry", "vehicle", "air", "special"].forEach(zk => {
            const arr = b.campZones[zk];
            for (let s = 0; s < arr.length; s++) {
              if (arr[s] === unit.id) arr[s] = null;
            }
          });
        }
      }
      unit.campId = null;
      unit.campZone = null;
      unit.campSlot = -1;
      unit.campSlotPos = null;
      unit.campState = "none";
    },

    // Xây dựng lộ trình di chuyển mượt qua Cổng chính phía Nam -> đường nội bộ -> ô đỗ
    buildPathToCampSlot: function (unit, camp, slotPos) {
      if (!unit || !camp || !slotPos) return null;
      if (unit.spec.domain === "air") {
        return [{ x: slotPos.x, z: slotPos.z }];
      }

      const alreadyInside = (Math.abs(unit.x - camp.x) <= 36.5 && Math.abs(unit.z - camp.z) <= 32.5);
      const gateOutX = camp.x;
      const gateOutZ = camp.z + 41.5;
      const gateInX  = camp.x;
      const gateInZ  = camp.z + 31.5;
      const spineCrossZ = camp.z + 1.0;

      let path = [];
      if (!alreadyInside) {
        const extPath = Game.Navigation.findPath(unit.spec.moveClass, unit.x, unit.z, gateOutX, gateOutZ);
        if (!extPath) return null;
        path = extPath;
        path.push({ x: gateInX, z: gateInZ });
      }

      // Đi dọc đường trục Bắc-Nam rồi rẽ vuông góc vào phân khu -> tránh cắt chéo qua bãi xe/lều
      if (slotPos.z < camp.z + 5.0) {
        path.push({ x: camp.x, z: spineCrossZ });
        path.push({ x: slotPos.x, z: spineCrossZ });
      } else {
        path.push({ x: camp.x, z: slotPos.z });
      }
      path.push({ x: slotPos.x, z: slotPos.z });
      return path;
    },

    // Tìm Trại tập trung gần nhất có ô trống & có đường tiếp cận hợp lệ cho đơn vị
    findBestCampForUnit: function (unit, preferredCamp) {
      if (!unit || unit.hp <= 0) return null;
      const zoneKey = this.getZoneForUnitType(unit.typeId);
      const camps = this.getCompletedCamps(unit.faction);
      if (camps.length === 0) return null;

      // Sắp xếp theo khoảng cách gần nhất (ưu tiên preferredCamp nếu người chơi chỉ định)
      const sorted = camps.slice().sort((a, b) => {
        if (preferredCamp && a === preferredCamp) return -1;
        if (preferredCamp && b === preferredCamp) return 1;
        return Math.hypot(a.x - unit.x, a.z - unit.z) - Math.hypot(b.x - unit.x, b.z - unit.z);
      });

      for (let i = 0; i < sorted.length; i++) {
        const camp = sorted[i];
        // Với Bệ phòng không cố định: vẫn tôn trọng bán kính bố trí hợp lý (nếu quá xa > 520m thì ưu tiên trại gần)
        const slotIdx = this.findFreeSlotIndex(camp, zoneKey, unit.typeId);
        if (slotIdx === -1) continue;

        const slotPos = this.getSlotWorldPos(camp, zoneKey, slotIdx);
        if (!slotPos) continue;

        if (unit.spec.domain === "air") {
          return { camp: camp, zoneKey: zoneKey, slotIdx: slotIdx, slotPos: slotPos, path: [{ x: slotPos.x, z: slotPos.z }] };
        }

        const path = this.buildPathToCampSlot(unit, camp, slotPos);
        if (path && path.length > 0) {
          return { camp: camp, zoneKey: zoneKey, slotIdx: slotIdx, slotPos: slotPos, path: path };
        }
      }
      return null;
    },

    // Điều động 1 đơn vị tới ô đỗ đã chọn trong Trại (mode: "rallying" cho quân mới tuyển | "returning" cho quân trở về)
    assignUnitToCamp: function (unit, mode, preferredCamp) {
      if (!unit || unit.hp <= 0) return false;
      if (unit.spec.spd <= 0) return false;

      // Không làm gián đoạn Không quân đang tiếp tế/hết đạn (phải tuân thủ cơ chế Sân bay!)
      if (unit.spec.domain === "air") {
        if (unit.ammo <= 0 || unit.airState === "resupplying" || unit.airState === "returning" || unit.airState === "landing") {
          return false;
        }
      }
      // Không làm gián đoạn ICBM đang nâng ống/phóng/nạp đạn
      if (unit.typeId === "icbm" && unit.icbmState !== "ready") return false;
      // Không làm gián đoạn Công binh/Xe dầu đang có tuyến khai thác/xây dựng
      if ((unit.typeId === "engineer" || unit.typeId === "oil_truck") &&
          (unit.assignedOilFieldId || unit.assignedBuildingId || (unit.jobState && unit.jobState !== "idle"))) {
        return false;
      }

      // Nếu đơn vị đã có ô ở đúng trại đang muốn tới thì không cần đặt lại
      if (unit.campState === "stationed" && preferredCamp && unit.campId === preferredCamp.id) {
        return true;
      }

      // Giải phóng ô cũ nếu có trước khi đăng ký ô mới
      this.releaseUnitSlot(unit);

      const best = this.findBestCampForUnit(unit, preferredCamp);
      if (!best) {
        unit.campRetryCooldown = (Game.CONFIG.RALLY_CAMP && Game.CONFIG.RALLY_CAMP.RETRY_COOLDOWN_SEC) || 30;
        return false;
      }

      // Chiếm chỗ nguyên tử trên ô đỗ
      best.camp.campZones[best.zoneKey][best.slotIdx] = unit.id;
      unit.campId = best.camp.id;
      unit.campZone = best.zoneKey;
      unit.campSlot = best.slotIdx;
      unit.campSlotPos = { x: best.slotPos.x, z: best.slotPos.z, yaw: best.slotPos.yaw };
      unit.campState = (mode === "rallying") ? "rallying" : "returning";
      unit.idleWaitTimer = 0;
      unit.campRetryCooldown = 0;
      unit.attackTarget = null;

      const statusText = (mode === "rallying") ? "Đang tập trung" : "Đang trở về trại";

      if (unit.spec.domain === "air") {
        unit.missionCenter = { x: best.slotPos.x, z: best.slotPos.z };
        if (unit.airState === "parked") {
          unit.airState = "taking_off";
          if (Game.SoundManager && Game.SoundManager.playAircraftTakeoff) {
            Game.SoundManager.playAircraftTakeoff(unit.typeId === "fighter_jet", unit);
          }
        } else {
          unit.airState = "camp_ferry";
        }
        unit.status = statusText;
        return true;
      }

      if (unit.typeId === "fixed_aa" && (unit.aaState === "deployed" || unit.aaState === "deploying")) {
        unit.aaState = "packing";
        unit.aaTimer = 1.4;
        unit.pendingMoveDest = { x: best.slotPos.x, z: best.slotPos.z, path: best.path };
        unit.path = [];
        unit.moveTarget = null;
        unit.status = statusText;
        return true;
      }

      unit.path = best.path;
      unit.moveTarget = best.path[0];
      unit.stuckTimer = 0;
      unit.progressTimer = 0;
      unit.lastCheckX = unit.x;
      unit.lastCheckZ = unit.z;
      unit.status = statusText;
      return true;
    },

    // Gọi ngay khi 1 đơn vị vừa được tuyển xong (cả người chơi lẫn AI)
    onUnitRecruited: function (unit) {
      if (!unit || unit.hp <= 0) return false;
      // Đặt thời gian chờ tự động trở về ngẫu nhiên trong khoảng 3–4 phút (180–240s)
      const rc = (Game.CONFIG && Game.CONFIG.RALLY_CAMP) || { IDLE_RETURN_MIN_SEC: 180, IDLE_RETURN_MAX_SEC: 240 };
      const span = Math.max(1, rc.IDLE_RETURN_MAX_SEC - rc.IDLE_RETURN_MIN_SEC);
      unit.campReturnDelay = rc.IDLE_RETURN_MIN_SEC + ((unit.id * 17) % (span + 1));
      unit.hasHadActivity = false;
      unit.idleWaitTimer = 0;

      const sent = this.assignUnitToCamp(unit, "rallying", null);
      if (sent && unit.faction === "player" && Game.SaveManager && Game.SaveManager.markDirty) {
        Game.SaveManager.markDirty();
      }
      return sent;
    },

    // Gọi khi người chơi hoặc AI ra lệnh mới (di chuyển, tấn công, trinh sát, khai thác, xây dựng)
    // Lập tức hủy trạng thái chờ/trở về trại & nhả ô đỗ để ưu tiên tuyệt đối lệnh người chơi!
    onUnitOrdered: function (unit) {
      if (!unit) return;
      if (unit.campState && unit.campState !== "none") {
        this.releaseUnitSlot(unit);
      }
      unit.idleWaitTimer = 0;
      unit.campRetryCooldown = 0;
      unit.hasHadActivity = true;
    },

    // Gọi khi đơn vị bắn, bị bắn hoặc khóa mục tiêu giao chiến
    onUnitCombatActivity: function (unit) {
      if (!unit || !unit.spec) return;
      const nowT = (Game.SimState && Game.SimState.elapsedTime) || 0;
      unit.lastCombatTime = nowT;
      unit.idleWaitTimer = 0;
      unit.hasHadActivity = true;

      // Không quay về trại giữa lúc đang giao tranh
      if (unit.campState === "returning" || unit.campState === "rallying" || unit.campState === "stationed") {
        this.releaseUnitSlot(unit);
      }
    },

    // Gọi khi 1 đơn vị bị tiêu diệt hoặc xóa
    onUnitRemoved: function (unit) {
      this.releaseUnitSlot(unit);
    },

    // Gọi khi 1 Trại tập trung bị phá hủy hoặc hủy xây
    onCampRemoved: function (camp) {
      if (!camp || camp.typeId !== "rally_camp") return;
      const units = (Game.UnitManager && Game.UnitManager.units) ? Game.UnitManager.units : [];
      const displaced = [];

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.campId === camp.id) {
          u.campId = null;
          u.campZone = null;
          u.campSlot = -1;
          u.campSlotPos = null;
          const prevState = u.campState;
          u.campState = "none";
          if (prevState === "rallying" || prevState === "returning") {
            u.path = [];
            u.moveTarget = null;
          }
          if (u.spec.domain === "air" && (u.airState === "camp_ferry" || u.airState === "camp_landing")) {
            u.airState = "returning"; // Về sân bay an toàn nếu trại bị phá khi đang hạ cánh
            u.status = "Trại bị phá — Quay về sân bay";
          } else {
            u.status = "Sẵn sàng";
            displaced.push(u);
          }
        }
      }

      // Chuyển quân sang trại khác còn chỗ nếu có; nếu không còn trại nào thì chờ an toàn tại chỗ
      for (let i = 0; i < displaced.length; i++) {
        const u = displaced[i];
        if (u.hp <= 0 || u.attackTarget) continue;
        const relocated = this.assignUnitToCamp(u, "returning", null);
        if (!relocated && u.spec.domain === "air" && u.airState === "parked") {
          // Không quân đang đỗ ở trại bị phá mà không còn trại khác -> cất cánh về Sân bay chủ quản
          u.airState = "taking_off";
          u.missionCenter = u.parkingPos || { x: u.x, z: u.z };
          u.missionTimer = 0;
          u.status = "Trại bị phá — Quay về sân bay";
        }
      }
    },

    // Điều động danh sách đơn vị đang chọn vào một Trại tập trung cụ thể (khi chuột phải vào trại)
    orderUnitsToCamp: function (unitList, camp) {
      if (!unitList || unitList.length === 0 || !camp || camp.state !== "completed") return 0;
      let sent = 0;
      for (let i = 0; i < unitList.length; i++) {
        const u = unitList[i];
        if (u.faction !== camp.faction || u.hp <= 0) continue;
        if (u.typeId === "engineer") {
          if (u.assignedOilFieldId) Game.LogisticsManager.cancelEngineerTask(u);
          if (u.assignedBuildingId) Game.BuildingManager.cancelEngineerBuildTask(u);
        }
        if (u.typeId === "oil_truck" && u.assignedOilFieldId) {
          Game.LogisticsManager.cancelTruckRoute(u);
        }
        if (this.assignUnitToCamp(u, "returning", camp)) sent++;
      }
      return sent;
    },

    // Thống kê chi tiết Trại tập trung cho bảng HUD
    getCampStats: function (camp) {
      const stats = {
        totalCap: 0,
        totalOccupied: 0,
        stationedCount: 0,
        inboundCount: 0,
        byZone: {
          infantry: { cap: this.SLOT_TEMPLATES.infantry.length, stationed: 0, inbound: 0, occupied: 0 },
          vehicle:  { cap: this.SLOT_TEMPLATES.vehicle.length,  stationed: 0, inbound: 0, occupied: 0 },
          air:      { cap: this.SLOT_TEMPLATES.air.length,      stationed: 0, inbound: 0, occupied: 0 },
          special:  { cap: this.SLOT_TEMPLATES.special.length,  stationed: 0, inbound: 0, occupied: 0 }
        }
      };

      const zones = ["infantry", "vehicle", "air", "special"];
      zones.forEach(z => { stats.totalCap += stats.byZone[z].cap; });
      if (!camp || !camp.campZones) return stats;

      const units = (Game.UnitManager && Game.UnitManager.units) ? Game.UnitManager.units : [];
      const unitById = {};
      for (let i = 0; i < units.length; i++) {
        if (units[i].hp > 0) unitById[units[i].id] = units[i];
      }

      zones.forEach(z => {
        const arr = camp.campZones[z] || [];
        for (let s = 0; s < arr.length; s++) {
          const uid = arr[s];
          if (uid === null) continue;
          const u = unitById[uid];
          if (!u || u.campId !== camp.id) {
            // Tự dọn slot mồ côi nếu có
            arr[s] = null;
            continue;
          }
          stats.byZone[z].occupied++;
          stats.totalOccupied++;
          if (u.campState === "stationed") {
            stats.byZone[z].stationed++;
            stats.stationedCount++;
          } else if (u.campState === "rallying" || u.campState === "returning") {
            stats.byZone[z].inbound++;
            stats.inboundCount++;
          }
        }
      });

      return stats;
    },

    // Lấy danh sách quân đang đóng tại Trại (có thể lọc theo phân khu: "infantry"|"vehicle"|"air"|"special" hoặc null = tất cả)
    getUnitsInCamp: function (camp, zoneFilter, includeInbound) {
      if (!camp || !Game.UnitManager) return [];
      return Game.UnitManager.units.filter(u => {
        if (u.hp <= 0 || u.campId !== camp.id) return false;
        if (zoneFilter && u.campZone !== zoneFilter) return false;
        if (includeInbound) return u.campState === "stationed" || u.campState === "rallying" || u.campState === "returning";
        return u.campState === "stationed";
      });
    },

    // Chọn quân đang đóng tại Trại (để người chơi điều khiển bình thường ngay lập tức)
    selectUnitsInCamp: function (camp, zoneFilter) {
      const list = this.getUnitsInCamp(camp, zoneFilter, false);
      if (list.length === 0) {
        if (Game.HudController) {
          const label = zoneFilter ? this.ZONE_LABELS[zoneFilter] : "quân";
          Game.HudController.showToast("Hiện chưa có " + label + " đang đóng trong " + camp.name + ".", true);
        }
        return false;
      }
      Game.UnitManager.setSelection(list, null, null, null, false);
      if (Game.HudController) {
        const label = zoneFilter ? ("nhóm " + this.ZONE_LABELS[zoneFilter]) : "toàn bộ quân";
        Game.HudController.showToast("Đã chọn " + list.length + " đơn vị (" + label + ") tại " + camp.name + ".", false);
      }
      return true;
    },

    // Nút "Điều quân ra khỏi trại": xuất quân đội hình gọn gàng ra trước cổng Nam và tự động chọn sẵn!
    deployUnitsOutOfCamp: function (camp, zoneFilter) {
      const list = this.getUnitsInCamp(camp, zoneFilter, false);
      if (list.length === 0) {
        if (Game.HudController) {
          Game.HudController.showToast("Không có quân nào đang đóng trong " + camp.name + " để điều ra!", true);
        }
        return false;
      }

      const stageX = camp.x;
      const stageZ = camp.z + 52;
      const cols = Math.ceil(Math.sqrt(list.length));
      let deployed = 0;

      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        this.onUnitOrdered(u);

        const row = Math.floor(i / cols);
        const col = i % cols;
        const spread = u.spec.domain === "air" ? 16 : 12;
        const tx = stageX + (col - (cols - 1) / 2) * spread;
        const tz = stageZ + row * spread;

        if (u.spec.domain === "air") {
          u.missionCenter = { x: tx, z: tz };
          u.missionTimer = u.typeId === "fighter_jet" ? 18.0 : 22.0;
          u.airState = (u.airState === "parked") ? "taking_off" : "en_route";
          u.status = "Đang hành quân";
          deployed++;
          continue;
        }

        const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, tx, tz) ||
                     Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, stageX, camp.z + 44);
        if (path && path.length > 0) {
          if (u.typeId === "fixed_aa" && (u.aaState === "deployed" || u.aaState === "deploying")) {
            u.aaState = "packing";
            u.aaTimer = 1.4;
            u.pendingMoveDest = { x: tx, z: tz, path: path };
            u.path = [];
            u.moveTarget = null;
          } else {
            u.path = path;
            u.moveTarget = path[0];
          }
          u.status = "Đang hành quân";
          deployed++;
        }
      }

      Game.UnitManager.setSelection(list, null, null, null, false);
      if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) {
        Game.EffectsManager.spawnOrderPing(stageX, stageZ, 0x7be884);
      }
      if (Game.SoundManager && Game.SoundManager.playMoveOrder) Game.SoundManager.playMoveOrder("armor");
      if (Game.HudController) {
        Game.HudController.showToast("Đã điều " + deployed + " đơn vị ra khỏi " + camp.name + "!", false);
      }
      return deployed > 0;
    },

    // Định dạng MM:SS cho trạng thái chờ trở về
    formatCountdown: function (sec) {
      const s = Math.max(0, Math.ceil(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    },

    // Vòng lặp cập nhật mỗi khung hình mô phỏng
    update: function (simDt) {
      if (!Game.UnitManager || !Game.UnitManager.units) return;
      const units = Game.UnitManager.units;
      const rc = (Game.CONFIG && Game.CONFIG.RALLY_CAMP) || { IDLE_RETURN_MIN_SEC: 180, IDLE_RETURN_MAX_SEC: 240 };

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u || u.hp <= 0) continue;

        if (u.campRetryCooldown > 0) {
          u.campRetryCooldown = Math.max(0, u.campRetryCooldown - simDt);
        }

        // 1. Đang trên đường về trại (rallying / returning) -> kiểm tra trại còn sống & kiểm tra đã tới ô đỗ chưa
        if (u.campState === "rallying" || u.campState === "returning") {
          const camp = this.getCampById(u.campId);
          if (!camp || camp.state !== "completed") {
            this.releaseUnitSlot(u);
            this.assignUnitToCamp(u, "returning", null);
            continue;
          }

          if (u.attackTarget && u.attackTarget.hp > 0) {
            // Chạm trán địch trên đường về -> ưu tiên giao tranh, hủy chuyến về trại
            this.onUnitCombatActivity(u);
            continue;
          }

          const sp = u.campSlotPos;
          if (!sp) {
            this.releaseUnitSlot(u);
            continue;
          }

          // Không quân tự xử lý hạ cánh trong UnitManager.updateAirUnit ("camp_ferry" -> "camp_landing" -> "stationed")
          if (u.spec.domain === "air") {
            u.status = (u.campState === "rallying") ? "Đang tập trung" : "Đang trở về trại";
            continue;
          }

          // Đơn vị mặt đất: kiểm tra tới sát ô đỗ
          const dSlot = Math.hypot(u.x - sp.x, u.z - sp.z);
          if (dSlot <= 3.6 && (!u.moveTarget || (u.path && u.path.length <= 1))) {
            u.x = sp.x;
            u.z = sp.z;
            const gy = Math.max(Game.MapData.getTerrainHeight(u.x, u.z), Game.CONFIG.WATER_LEVEL);
            u.y = gy;
            u.mesh.position.set(u.x, u.y, u.z);
            u.selRing.position.set(u.x, gy + 0.32, u.z);
            u.path = [];
            u.moveTarget = null;
            u.campState = "stationed";
            u.idleWaitTimer = 0;
            u.status = "Đang nghỉ tại trại";
          } else if (!u.moveTarget && !(u.typeId === "fixed_aa" && (u.aaState === "packing" || u.aaState === "deploying"))) {
            // Bị kẹt đường dọc đường về -> thử tìm lại đường hoặc chuyển sang trại khác
            const retryPath = this.buildPathToCampSlot(u, camp, sp);
            if (retryPath && retryPath.length > 0 && u.campRetryCooldown <= 0) {
              u.path = retryPath;
              u.moveTarget = retryPath[0];
              u.campRetryCooldown = 6.0;
            } else if (u.campRetryCooldown <= 0) {
              this.releaseUnitSlot(u);
              u.status = "Sẵn sàng";
              u.campRetryCooldown = rc.RETRY_COOLDOWN_SEC || 30;
            }
          } else {
            u.status = (u.campState === "rallying") ? "Đang tập trung" : "Đang trở về trại";
          }
          continue;
        }

        // 2. Đang đóng quân / nghỉ ngơi tại Trại -> giữ hướng đỗ ngay ngắn, tôn trọng tương tác chiến đấu
        if (u.campState === "stationed") {
          const camp = this.getCampById(u.campId);
          if (!camp || camp.state !== "completed") {
            this.releaseUnitSlot(u);
            continue;
          }
          if (u.attackTarget && u.attackTarget.hp > 0) {
            this.onUnitCombatActivity(u);
            continue;
          }
          if (u.campSlotPos && u.spec.domain !== "air") {
            // Xoay êm về hướng đỗ quy hoạch trong bãi
            let diff = u.campSlotPos.yaw - u.mesh.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            u.mesh.rotation.y += Math.max(-3.0 * simDt, Math.min(3.0 * simDt, diff));
          }
          u.status = "Đang nghỉ tại trại";
          continue;
        }

        // 3. Đơn vị ngoài trại: theo dõi trạng thái nhàn rỗi không giao tranh -> tự về trại sau 3–4 phút
        // Bỏ qua các đơn vị đang có nhiệm vụ, đang giao tranh, đang di chuyển hoặc không đủ điều kiện
        if (u.spec.spd <= 0) continue;
        if (u.attackTarget && u.attackTarget.hp > 0) {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.moveTarget || (u.path && u.path.length > 0)) {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.jobState && u.jobState !== "idle") {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.assignedOilFieldId || u.assignedBuildingId) {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.typeId === "fixed_aa" && (u.aaState === "packing" || u.aaState === "moving" || u.aaState === "deploying")) {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.typeId === "icbm" && u.icbmState !== "ready") {
          u.idleWaitTimer = 0;
          continue;
        }
        if (u.spec.domain === "air") {
          // Không quân: chỉ tính chờ về trại khi đang rảnh rỗi đầy đạn (đỗ sẵn sàng tại sân bay), KHÔNG ngắt nhiệm vụ hay tiếp tế
          if (u.airState !== "parked" || u.ammo <= 0) {
            u.idleWaitTimer = 0;
            continue;
          }
        }

        // Chỉ đếm ngược trở về nếu phe này có ít nhất 1 Trại tập trung đã hoàn thành
        const myCamps = this.getCompletedCamps(u.faction);
        if (myCamps.length === 0) {
          u.idleWaitTimer = 0;
          continue;
        }

        // Với Công binh khởi đầu ở gần Nhà chính mà chưa từng nhận lệnh/giao tranh: giữ yên gần Nhà chính cho người chơi dễ thao tác đầu trận
        if (u.typeId === "engineer" && !u.hasHadActivity) continue;

        if (!u.campReturnDelay) {
          const span = Math.max(1, rc.IDLE_RETURN_MAX_SEC - rc.IDLE_RETURN_MIN_SEC);
          u.campReturnDelay = rc.IDLE_RETURN_MIN_SEC + ((u.id * 17) % (span + 1));
        }

        if (u.campRetryCooldown > 0) continue;

        u.idleWaitTimer = (u.idleWaitTimer || 0) + simDt;
        const remain = u.campReturnDelay - u.idleWaitTimer;

        if (remain <= 0) {
          const ok = this.assignUnitToCamp(u, "returning", null);
          if (!ok) {
            // Không còn chỗ hoặc không có đường về -> reset nhẹ thời gian thử lại để tránh lặp lệnh liên tục
            u.idleWaitTimer = Math.max(0, u.campReturnDelay - 30);
            u.campRetryCooldown = rc.RETRY_COOLDOWN_SEC || 30;
          }
        } else if (u.hasHadActivity && u.idleWaitTimer >= 3.0) {
          // Hiển thị trạng thái rõ ràng "Đang chờ trở về" sau khi kết thúc giao tranh / hành quân
          u.status = "Đang chờ trở về (" + this.formatCountdown(remain) + ")";
        }
      }
    }
  };

  Game.RallyCampManager = RallyCampManager;
})(window);
