(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const LogisticsManager = {
    routeLine: null,

    init: function () {
      // Đường tuyến vận chuyển 3D nhẹ (chỉ hiện khi chọn đúng 1 Xe chở dầu)
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({
        color: 0xf2c94c,
        transparent: true,
        opacity: 0.9
      });
      this.routeLine = new THREE.Line(geo, mat);
      this.routeLine.visible = false;
      this.routeLine.renderOrder = 6;
      Game.Engine.scene.add(this.routeLine);
    },

    reset: function () {
      if (this.routeLine) this.routeLine.visible = false;
    },

    getOilFieldById: function (fieldId) {
      const mm = Game.MatchManager;
      if (!mm || !mm.oilFields) return null;
      for (let i = 0; i < mm.oilFields.length; i++) {
        if (mm.oilFields[i].id === fieldId) return mm.oilFields[i];
      }
      return null;
    },

    getAssignedTrucks: function (fieldId) {
      return Game.UnitManager.units.filter(
        u => u.typeId === "oil_truck" && u.faction === "player" && u.assignedOilFieldId === fieldId
      );
    },

    getAssignedEngineers: function (fieldId) {
      return Game.UnitManager.units.filter(
        u => u.typeId === "engineer" && u.faction === "player" && u.assignedOilFieldId === fieldId
      );
    },

    hasActiveTruckForField: function (fieldId) {
      return this.getAssignedTrucks(fieldId).length > 0;
    },

    // Tính tổng sản lượng mỏ theo số Công binh đang thực sự khai thác tại mỏ (hiệu suất giảm dần)
    computeFieldTotalRate: function (field, activeEngineerCount) {
      if (!field || field.depleted || activeEngineerCount <= 0) return 0;
      const curve = Game.CONFIG.ECONOMY.ENGINEER_EFFICIENCY_CURVE || [0.45, 0.72, 0.90, 1.0];
      const idx = Math.min(activeEngineerCount, curve.length) - 1;
      return field.maxRate * curve[idx];
    },

    assignEngineerToField: function (unit, field) {
      if (!unit || unit.typeId !== "engineer" || !field) return false;
      if (field.depleted) {
        Game.SoundManager.playError();
        Game.HudController.showToast(field.name + " đã cạn kiệt dầu!", true);
        return false;
      }
      if (unit.assignedBuildingId && Game.BuildingManager && Game.BuildingManager.cancelEngineerBuildTask) {
        Game.BuildingManager.cancelEngineerBuildTask(unit);
      }

      const navCls = Game.Navigation.getUnitNavClass ? Game.Navigation.getUnitNavClass(unit) : unit.spec.moveClass;
      const path = Game.Navigation.findPath(navCls, unit.x, unit.z, field.x, field.z);
      if (!path) {
        unit.jobState = "blocked";
        unit.status = "Tuyến đường bị chặn";
        Game.SoundManager.playError();
        Game.HudController.showToast("Công binh không tìm được đường đến " + field.name + "!", true);
        return false;
      }

      unit.assignedOilFieldId = field.id;
      unit.jobState = "moving_to_oil";
      unit.status = "Đang di chuyển đến mỏ";
      unit.path = path;
      unit.moveTarget = path[0];
      return true;
    },

    cancelEngineerTask: function (unit) {
      if (!unit || unit.typeId !== "engineer") return;
      unit.assignedOilFieldId = null;
      unit.jobState = "idle";
      unit.status = "Đang chờ / Không có nhiệm vụ";
      unit.path = [];
      unit.moveTarget = null;
      unit.deliverTimer = 0;
    },

    assignTruckToField: function (truck, field) {
      if (!truck || truck.typeId !== "oil_truck" || !field) return false;
      if (field.depleted && field.waitingOil <= 0.01) {
        Game.SoundManager.playError();
        Game.HudController.showToast(field.name + " đã cạn dầu và không còn dầu chờ vận chuyển!", true);
        return false;
      }

      const hq = Game.MatchManager.playerHQ;
      if (!hq) return false;

      const navCls = Game.Navigation.getUnitNavClass ? Game.Navigation.getUnitNavClass(truck) : truck.spec.moveClass;
      const path = Game.Navigation.findPath(navCls, truck.x, truck.z, field.x, field.z);
      if (!path) {
        truck.jobState = "blocked";
        truck.status = "Tuyến đường bị chặn";
        Game.SoundManager.playError();
        Game.HudController.showToast("Xe chở dầu không thể tìm đường hợp lệ tới " + field.name + "!", true);
        return false;
      }

      const oldFieldId = truck.assignedOilFieldId;
      truck.assignedOilFieldId = field.id;

      const cap = Game.CONFIG.ECONOMY.TRUCK_CARRY_CAPACITY;
      if (truck.carryingOil >= cap * 0.95) {
        this.sendUnitToHQ(truck, "returning_hq", "Đang về căn cứ");
      } else {
        truck.jobState = "moving_to_oil";
        truck.status = "Đang đến mỏ";
        truck.path = path;
        truck.moveTarget = path[0];
      }

      if (oldFieldId && oldFieldId !== field.id) {
        this.syncEngineersForField(oldFieldId);
      }

      Game.HudController.showToast("Đã phân công Xe chở dầu phục vụ " + field.name, false);
      return true;
    },

    cancelTruckRoute: function (truck) {
      if (!truck || truck.typeId !== "oil_truck") return;
      const oldFieldId = truck.assignedOilFieldId;
      truck.assignedOilFieldId = null;

      if (truck.carryingOil > 0) {
        const ok = this.sendUnitToHQ(truck, "returning_hq", "Đang về căn cứ (Giao nốt dầu)");
        if (!ok) {
          truck.jobState = "idle";
          truck.status = "Không có tuyến vận chuyển (Giữ " + Math.floor(truck.carryingOil) + " dầu)";
        }
      } else {
        truck.jobState = "idle";
        truck.status = "Không có tuyến vận chuyển";
        truck.path = [];
        truck.moveTarget = null;
      }

      if (oldFieldId) {
        this.syncEngineersForField(oldFieldId);
      }
    },

    syncEngineersForField: function (fieldId) {
      if (this.hasActiveTruckForField(fieldId)) return;
      const engs = this.getAssignedEngineers(fieldId);
      for (let i = 0; i < engs.length; i++) {
        const e = engs[i];
        if (e.carryingOil >= Game.CONFIG.ECONOMY.ENGINEER_CARRY_CAPACITY) {
          this.sendUnitToHQ(e, "returning_oil", "Đang mang dầu về căn cứ");
        }
      }
    },

    onUnitRemoved: function (unit) {
      if (!unit) return;
      unit.carryingOil = 0;
      if (unit.typeId === "oil_truck" && unit.assignedOilFieldId) {
        const fid = unit.assignedOilFieldId;
        unit.assignedOilFieldId = null;
        this.syncEngineersForField(fid);
      }
    },

    sendUnitToHQ: function (unit, stateName, statusText) {
      const hq = Game.MatchManager.playerHQ;
      if (!hq) return false;
      const navCls = Game.Navigation.getUnitNavClass ? Game.Navigation.getUnitNavClass(unit) : unit.spec.moveClass;
      const path = Game.Navigation.findPath(navCls, unit.x, unit.z, hq.x, hq.z);
      if (!path) {
        unit.jobState = "blocked";
        unit.status = "Tuyến đường về căn cứ bị chặn";
        Game.HudController.showToast(unit.spec.name + " không tìm được đường về Nhà chính!", true);
        return false;
      }
      unit.jobState = stateName;
      unit.status = statusText;
      unit.path = path;
      unit.moveTarget = path[0];
      return true;
    },

    sendUnitToField: function (unit, field, stateName, statusText) {
      const navCls = Game.Navigation.getUnitNavClass ? Game.Navigation.getUnitNavClass(unit) : unit.spec.moveClass;
      const path = Game.Navigation.findPath(navCls, unit.x, unit.z, field.x, field.z);
      if (!path) {
        unit.jobState = "blocked";
        unit.status = "Tuyến đường đến mỏ bị chặn";
        Game.HudController.showToast(unit.spec.name + " không tìm được đường đến " + field.name + "!", true);
        return false;
      }
      unit.jobState = stateName;
      unit.status = statusText;
      unit.path = path;
      unit.moveTarget = path[0];
      return true;
    },

    // Cập nhật đường tuyến 3D cho Xe chở dầu đang được chọn (tự ẩn khi bỏ chọn)
    updateRouteVisualization: function () {
      if (!this.routeLine) return;
      const sel = Game.UnitManager.selectedUnits;
      if (!sel || sel.length !== 1 || sel[0].typeId !== "oil_truck") {
        this.routeLine.visible = false;
        return;
      }

      const truck = sel[0];
      if (!truck.path || truck.path.length === 0) {
        this.routeLine.visible = false;
        return;
      }

      const pts = [];
      const addPt = (x, z) => {
        const y = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL) + 1.1;
        pts.push(new THREE.Vector3(x, y, z));
      };

      addPt(truck.x, truck.z);
      for (let i = 0; i < truck.path.length; i++) {
        addPt(truck.path[i].x, truck.path[i].z);
      }

      this.routeLine.geometry.dispose();
      this.routeLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      this.routeLine.visible = true;
    },

    update: function (simDt) {
      const ECO = Game.CONFIG.ECONOMY;
      const mm = Game.MatchManager;
      const hq = mm && mm.playerHQ;
      if (!hq) return;

      const units = Game.UnitManager.units;

      // Bước 1: Đếm số Công binh đang thực sự khai thác tại từng mỏ để chia sẻ sản lượng tổng hợp lý
      const activeHarvestersByField = {};
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.faction === "player" && u.typeId === "engineer" && u.jobState === "harvesting" && u.assignedOilFieldId) {
          activeHarvestersByField[u.assignedOilFieldId] = (activeHarvestersByField[u.assignedOilFieldId] || 0) + 1;
        }
      }

      // Đặt lại sản lượng tức thời của các mỏ trước khi tính trong khung hình này
      for (let i = 0; i < mm.oilFields.length; i++) {
        const f = mm.oilFields[i];
        f.currentRate = 0;
        if (f.depleted) {
          f.status = "Mỏ đã cạn";
        } else {
          const cnt = activeHarvestersByField[f.id] || 0;
          if (cnt === 0) {
            f.status = f.waitingOil > 0 ? "Đang chờ xe vận chuyển" : "Chưa khai thác";
          } else {
            f.status = "Đang khai thác";
          }
        }
      }

      // Bước 2: Cập nhật từng Công binh & Xe chở dầu
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.faction !== "player") continue;

        if (u.typeId === "engineer") {
          this.updateEngineer(u, simDt, ECO, hq, activeHarvestersByField);
        } else if (u.typeId === "oil_truck") {
          this.updateOilTruck(u, simDt, ECO, hq);
        }
      }

      // Bước 2.5: Hoạt ảnh cần bơm "cò mổ" tại các Mỏ dầu đang có Công binh khai thác (G9-CP2)
      const nowT = Game.SimState ? (Game.SimState.elapsedTime || 0) : 0;
      for (let i = 0; i < mm.oilFields.length; i++) {
        const f = mm.oilFields[i];
        if (f.mesh && f.mesh.userData && f.mesh.userData.pumpArm) {
          if (f.currentRate > 0 && !f.depleted) {
            f.mesh.userData.pumpArm.rotation.z = Math.sin(nowT * 3.6 + i) * 0.34;
          } else {
            f.mesh.userData.pumpArm.rotation.z *= 0.92;
          }
        }
      }

      // Bước 3: Cập nhật đường tuyến 3D cho Xe chở dầu đang chọn
      this.updateRouteVisualization();
    },

    updateEngineer: function (u, simDt, ECO, hq, activeHarvestersByField) {
      if (!u.jobState || u.jobState === "idle" || u.jobState === "blocked") return;

      const field = this.getOilFieldById(u.assignedOilFieldId);

      // 1. Đang di chuyển đến mỏ / quay lại mỏ
      if (u.jobState === "moving_to_oil" || u.jobState === "returning_to_oil") {
        if (!field || field.depleted) {
          this.cancelEngineerTask(u);
          return;
        }
        const dist = Math.hypot(u.x - field.x, u.z - field.z);
        if (dist <= ECO.ENGINEER_WORK_RADIUS) {
          u.path = [];
          u.moveTarget = null;
          u.jobState = "harvesting";
          u.status = "Đang khai thác";
        }
        return;
      }

      // 2. Đang khai thác tại mỏ (áp dụng tổng sản lượng mỏ & hiệu suất giảm dần)
      if (u.jobState === "harvesting") {
        if (!field) {
          this.cancelEngineerTask(u);
          return;
        }
        const dist = Math.hypot(u.x - field.x, u.z - field.z);
        if (dist > ECO.ENGINEER_WORK_RADIUS + 3) {
          this.sendUnitToField(u, field, "returning_to_oil", "Đang quay lại mỏ");
          return;
        }

        if (field.depleted || field.remaining <= 0.001) {
          field.depleted = true;
          field.remaining = 0;
          field.currentRate = 0;
          field.status = "Mỏ đã cạn";
          Game.HudController.showToast(field.name + " đã cạn kiệt tài nguyên!", true);
          if (u.carryingOil > 0) {
            this.sendUnitToHQ(u, "returning_oil", "Đang mang dầu về căn cứ");
          } else {
            this.cancelEngineerTask(u);
          }
          return;
        }

        const activeCount = Math.max(1, activeHarvestersByField[field.id] || 1);
        const totalFieldRate = this.computeFieldTotalRate(field, activeCount);
        const perEngRate = totalFieldRate / activeCount;
        const want = Math.min(perEngRate * simDt, field.remaining);
        const hasTruck = this.hasActiveTruckForField(field.id);

        if (hasTruck) {
          // Chuyển nốt dầu đang mang trên người công binh vào kho chờ nếu còn chỗ
          if (u.carryingOil > 0) {
            const room = Math.max(0, ECO.OIL_FIELD_MAX_WAITING - field.waitingOil);
            const moved = Math.min(u.carryingOil, room);
            field.waitingOil += moved;
            u.carryingOil -= moved;
          }

          const space = Math.max(0, ECO.OIL_FIELD_MAX_WAITING - field.waitingOil);
          if (space <= 0.01) {
            // Kho chờ đầy -> Tạm dừng khai thác, không làm mất dầu, không sinh dầu miễn phí
            field.waitingOil = ECO.OIL_FIELD_MAX_WAITING;
            field.status = "Tạm dừng – kho chờ đầy";
            u.status = "Tạm dừng – kho chờ đầy";
            return;
          }

          const actual = Math.min(want, space);
          field.remaining -= actual;
          field.extracted += actual;
          field.waitingOil += actual;
          field.currentRate += actual / Math.max(0.001, simDt);
          field.status = "Đang khai thác";
          u.status = "Đang khai thác";
        } else {
          // Chế độ thủ công: Công binh mang dầu về căn cứ
          const space = Math.max(0, ECO.ENGINEER_CARRY_CAPACITY - u.carryingOil);
          const actual = Math.min(want, space);
          field.remaining -= actual;
          field.extracted += actual;
          u.carryingOil += actual;
          field.currentRate += actual / Math.max(0.001, simDt);
          field.status = "Đang khai thác";
          u.status = "Đang khai thác";

          if (u.carryingOil >= ECO.ENGINEER_CARRY_CAPACITY - 0.01 || field.remaining <= 0.01) {
            this.sendUnitToHQ(u, "returning_oil", "Đang mang dầu về căn cứ");
          }
        }

        if (field.remaining <= 0.01) {
          field.remaining = 0;
          field.depleted = true;
          field.status = "Mỏ đã cạn";
          Game.HudController.showToast(field.name + " đã cạn kiệt dầu!", true);
        }
        return;
      }

      // 3. Đang mang dầu về căn cứ
      if (u.jobState === "returning_oil") {
        const distHQ = Math.hypot(u.x - hq.x, u.z - hq.z);
        if (distHQ <= ECO.HQ_DELIVER_RADIUS) {
          u.path = [];
          u.moveTarget = null;
          u.jobState = "delivering_oil";
          u.status = "Đang giao dầu";
          u.deliverTimer = ECO.ENGINEER_DELIVER_TIME;
        }
        return;
      }

      // 4. Đang giao dầu tại Nhà chính
      if (u.jobState === "delivering_oil") {
        u.deliverTimer -= simDt;
        if (u.deliverTimer <= 0) {
          if (u.carryingOil > 0) {
            Game.EconomyManager.onOilDelivered(u.carryingOil);
            u.carryingOil = 0;
          }
          if (field && !field.depleted) {
            this.sendUnitToField(u, field, "returning_to_oil", "Đang quay lại mỏ");
          } else {
            this.cancelEngineerTask(u);
          }
        }
      }
    },

    updateOilTruck: function (u, simDt, ECO, hq) {
      if (!u.jobState || u.jobState === "idle" || u.jobState === "blocked") return;

      const field = this.getOilFieldById(u.assignedOilFieldId);

      // 1. Đang di chuyển đến mỏ dầu
      if (u.jobState === "moving_to_oil") {
        if (!field) {
          this.cancelTruckRoute(u);
          return;
        }
        const dist = Math.hypot(u.x - field.x, u.z - field.z);
        if (dist <= ECO.TRUCK_WORK_RADIUS) {
          u.path = [];
          u.moveTarget = null;
          u.jobState = "loading_oil";
          u.status = "Đang nhận dầu";
        }
        return;
      }

      // 2. Đang nhận dầu hoặc chờ dầu tại mỏ (trừ nguyên tử từ field.waitingOil -> không bao giờ nhận trùng)
      if (u.jobState === "loading_oil" || u.jobState === "waiting_oil") {
        if (!field) {
          this.cancelTruckRoute(u);
          return;
        }
        const cap = ECO.TRUCK_CARRY_CAPACITY;
        const space = Math.max(0, cap - u.carryingOil);

        if (field.waitingOil > 0.001 && space > 0.001) {
          const take = Math.min(ECO.TRUCK_LOAD_RATE * simDt, field.waitingOil, space);
          field.waitingOil = Math.max(0, field.waitingOil - take);
          u.carryingOil = Math.min(cap, u.carryingOil + take);
          u.jobState = "loading_oil";
          u.status = "Đang nhận dầu";
        } else {
          if (field.depleted && field.waitingOil <= 0.01) {
            field.waitingOil = 0;
            if (u.carryingOil > 0) {
              this.sendUnitToHQ(u, "returning_hq", "Đang về căn cứ");
            } else {
              u.assignedOilFieldId = null;
              u.jobState = "idle";
              u.status = "Không có tuyến vận chuyển (Mỏ đã cạn)";
              Game.HudController.showToast("Xe chở dầu ngừng tuyến vì " + field.name + " đã cạn.", true);
            }
            return;
          }
          u.jobState = "waiting_oil";
          u.status = "Đang chờ dầu tại mỏ";
        }

        if (u.carryingOil >= cap - 0.01) {
          u.carryingOil = cap;
          this.sendUnitToHQ(u, "returning_hq", "Đang về căn cứ");
        }
        return;
      }

      // 3. Đang về căn cứ
      if (u.jobState === "returning_hq") {
        const distHQ = Math.hypot(u.x - hq.x, u.z - hq.z);
        if (distHQ <= ECO.HQ_DELIVER_RADIUS) {
          u.path = [];
          u.moveTarget = null;
          u.jobState = "delivering_oil";
          u.status = "Đang giao dầu";
          u.deliverTimer = ECO.TRUCK_DELIVER_TIME;
        }
        return;
      }

      // 4. Đang giao dầu tại Nhà chính
      if (u.jobState === "delivering_oil") {
        u.deliverTimer -= simDt;
        if (u.deliverTimer <= 0) {
          if (u.carryingOil > 0) {
            Game.EconomyManager.onOilDelivered(u.carryingOil);
            u.carryingOil = 0;
          }
          if (field && (!field.depleted || field.waitingOil > 0.01)) {
            this.sendUnitToField(u, field, "moving_to_oil", "Đang đến mỏ");
          } else {
            u.assignedOilFieldId = null;
            u.jobState = "idle";
            u.status = "Không có tuyến vận chuyển";
          }
        }
      }
    }
  };

  Game.LogisticsManager = LogisticsManager;
})(window);
