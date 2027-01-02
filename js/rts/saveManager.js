(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const SaveManager = {
    STORAGE_KEY: "chien_truong_3d_rts_save_v1",
    autoSaveTimer: 0,
    dirty: false,

    init: function () {
      this.autoSaveTimer = 0;
      this.dirty = false;

      // Tự động lưu khi người chơi thoát trang / chuyển tab / khóa máy
      const onExit = () => {
        if (Game.MenuController && !Game.MenuController.inMainMenu && Game.CombatManager && !Game.CombatManager.matchEnded) {
          this.saveGame();
        }
      };
      window.addEventListener("beforeunload", onExit);
      window.addEventListener("pagehide", onExit);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) onExit();
      });
    },

    markDirty: function () {
      this.dirty = true;
    },

    hasSave: function () {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return !!(parsed && parsed.v === 1 && parsed.playerHQ);
      } catch (e) {
        return false;
      }
    },

    clearSave: function () {
      try {
        window.localStorage.removeItem(this.STORAGE_KEY);
      } catch (e) {}
    },

    encodeFog: function (arr) {
      if (!arr || arr.length === 0) return "";
      let out = "";
      let prev = arr[0];
      let run = 1;
      for (let i = 1; i < arr.length; i++) {
        const cur = arr[i] === 2 ? 1 : arr[i];
        const prevNorm = prev === 2 ? 1 : prev;
        if (cur === prevNorm) {
          run++;
        } else {
          out += prevNorm + ":" + run + ",";
          prev = cur;
          run = 1;
        }
      }
      out += (prev === 2 ? 1 : prev) + ":" + run;
      return out;
    },

    decodeFog: function (encoded, targetArr) {
      if (!encoded || !targetArr) return;
      targetArr.fill(0);
      const parts = encoded.split(",");
      let idx = 0;
      for (let i = 0; i < parts.length; i++) {
        const seg = parts[i].split(":");
        if (seg.length !== 2) continue;
        const val = parseInt(seg[0], 10) || 0;
        const count = parseInt(seg[1], 10) || 0;
        for (let k = 0; k < count && idx < targetArr.length; k++) {
          targetArr[idx++] = val;
        }
      }
    },

    saveGame: function () {
      try {
        const mm = Game.MatchManager;
        if (!mm || !mm.playerHQ || !mm.enemyHQ) return false;
        if (Game.CombatManager && Game.CombatManager.matchEnded) return false;

        const data = {
          v: 1,
          savedAt: Date.now(),
          mapId: Game.SimState.mapId || "desert_front",
          playerNation: Game.SimState.playerNation || "vietnam",
          enemyNation: Game.SimState.enemyNation || "russia",
          elapsedTime: Game.SimState.elapsedTime || 0,
          economy: {
            money: Game.EconomyManager.resources.money,
            oil: Game.EconomyManager.resources.oil
          },
          ai: Game.AIController ? {
            money: Game.AIController.money,
            oil: Game.AIController.oil,
            maxMoney: Game.AIController.maxMoney,
            maxOil: Game.AIController.maxOil,
            waveCount: Game.AIController.waveCount,
            thinkTimer: Game.AIController.thinkTimer,
            raidTimer: Game.AIController.raidTimer,
            attackTimer: Game.AIController.attackTimer
          } : null,
          playerHQ: {
            x: mm.playerHQ.x, z: mm.playerHQ.z,
            hp: mm.playerHQ.hp, maxHp: mm.playerHQ.maxHp,
            queue: (mm.playerHQ.queue || []).map(q => ({ typeId: q.typeId, name: q.name, totalTime: q.totalTime })),
            trainTimer: mm.playerHQ.trainTimer || 0
          },
          enemyHQ: {
            x: mm.enemyHQ.x, z: mm.enemyHQ.z,
            hp: mm.enemyHQ.hp, maxHp: mm.enemyHQ.maxHp
          },
          oilFields: (mm.oilFields || []).map(f => ({
            id: f.id, name: f.name, x: f.x, z: f.z,
            totalReserve: f.totalReserve, remaining: f.remaining,
            extracted: f.extracted, waitingOil: f.waitingOil,
            maxRate: f.maxRate, depleted: !!f.depleted
          })),
          rallyCampCounters: (Game.RallyCampManager && Game.RallyCampManager.counters)
            ? { player: Game.RallyCampManager.counters.player || 0, enemy: Game.RallyCampManager.counters.enemy || 0 }
            : { player: 0, enemy: 0 },
          buildingNextId: Game.BuildingManager ? Game.BuildingManager.nextId : 1,
          buildings: (Game.BuildingManager ? Game.BuildingManager.buildings : []).map(b => ({
            id: b.id, typeId: b.typeId, name: b.name, faction: b.faction,
            x: b.x, z: b.z, hp: b.hp, maxHp: b.maxHp,
            state: b.state, progress: b.progress,
            costPaid: b.costPaid,
            queue: (b.queue || []).map(q => ({ typeId: q.typeId, name: q.name, totalTime: q.totalTime })),
            trainTimer: b.trainTimer || 0,
            jetSlots: b.jetSlots ? b.jetSlots.slice() : [null, null, null, null, null],
            heliSlots: b.heliSlots ? b.heliSlots.slice() : [null, null, null, null, null],
            campNumber: b.campNumber || 0,
            campZones: b.campZones ? {
              infantry: b.campZones.infantry.slice(),
              vehicle:  b.campZones.vehicle.slice(),
              air:      b.campZones.air.slice(),
              special:  b.campZones.special.slice()
            } : null
          })),
          unitNextId: Game.UnitManager ? Game.UnitManager.nextId : 1,
          units: (Game.UnitManager ? Game.UnitManager.units : []).map(u => ({
            id: u.id, typeId: u.typeId, faction: u.faction,
            x: u.x, y: u.y, z: u.z,
            rotY: u.mesh ? u.mesh.rotation.y : 0,
            hp: u.hp,
            jobState: u.jobState,
            assignedOilFieldId: u.assignedOilFieldId,
            assignedBuildingId: u.assignedBuildingId,
            carryingOil: u.carryingOil || 0,
            airState: u.airState,
            homeAirfieldId: u.homeAirfieldId,
            parkingSlot: u.parkingSlot,
            parkingPos: u.parkingPos,
            missionCenter: u.missionCenter,
            missionTimer: u.missionTimer || 0,
            resupplyTimer: u.resupplyTimer || 0,
            ammo: u.ammo,
            aaState: u.aaState,
            icbmState: u.icbmState,
            icbmTimer: u.icbmTimer || 0,
            icbmExpended: !!u.icbmExpended,
            bombsExpended: !!u.bombsExpended,
            campId: u.campId || null,
            campZone: u.campZone || null,
            campSlot: u.campSlot !== undefined ? u.campSlot : -1,
            campSlotPos: u.campSlotPos ? { x: u.campSlotPos.x, z: u.campSlotPos.z, yaw: u.campSlotPos.yaw || 0 } : null,
            campState: u.campState || "none",
            idleWaitTimer: u.idleWaitTimer || 0,
            campReturnDelay: u.campReturnDelay || 200,
            lastCombatTime: u.lastCombatTime || 0,
            hasHadActivity: !!u.hasHadActivity
          })),
          fog: Game.FogOfWar ? this.encodeFog(Game.FogOfWar.state) : "",
          camera: Game.CameraController ? {
            x: Game.CameraController.target.x,
            z: Game.CameraController.target.z,
            zoom: Game.CameraController.zoom
          } : null
        };

        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        this.dirty = false;
        return true;
      } catch (e) {
        return false;
      }
    },

    loadGame: function () {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data || data.v !== 1 || !data.playerHQ || !data.enemyHQ) return false;

        // 1. Khôi phục bản đồ nếu khác bản đồ hiện tại
        if (data.mapId && Game.SimState.mapId !== data.mapId) {
          Game.SimState.mapId = data.mapId;
          if (Game.MenuController && Game.MenuController.applySelectedMap) {
            Game.MenuController.applySelectedMap();
          }
          document.querySelectorAll(".map-choice-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.map === data.mapId);
          });
        }

        const mm = Game.MatchManager;
        const bm = Game.BuildingManager;
        const um = Game.UnitManager;
        mm.clearMatchObjects();
        Game.EconomyManager.reset();
        Game.LogisticsManager.reset();
        if (Game.CombatManager) Game.CombatManager.reset();
        if (Game.AIController) Game.AIController.reset();

        // Khôi phục Quốc gia 2 phe TRƯỚC KHI dựng lại Nhà chính, công trình & đơn vị (G16)
        if (Game.NationSystem) {
          Game.NationSystem.setFactionNation("player", data.playerNation || "vietnam");
          Game.NationSystem.setFactionNation("enemy", data.enemyNation || "russia");
        } else {
          Game.SimState.playerNation = data.playerNation || "vietnam";
          Game.SimState.enemyNation = data.enemyNation || "russia";
        }
        Game.SimState.elapsedTime = data.elapsedTime || 0;

        // 2. Khôi phục Nhà chính 2 phe đúng quốc gia
        const pNat = Game.NationSystem ? Game.NationSystem.getFactionNation("player") : null;
        const eNat = Game.NationSystem ? Game.NationSystem.getFactionNation("enemy") : null;
        const pHQSpec = (Game.NationSystem && Game.NationSystem.getModifiedBuildingSpec)
          ? Game.NationSystem.getModifiedBuildingSpec(Game.getBuildingSpec("hq"), "player")
          : Game.getBuildingSpec("hq");

        const pY = Game.MapData.getTerrainHeight(data.playerHQ.x, data.playerHQ.z);
        const pMesh = Game.ModelFactory.createHQModel("player", pNat ? pNat.id : "vietnam");
        pMesh.position.set(data.playerHQ.x, pY, data.playerHQ.z);
        pMesh.visible = data.playerHQ.hp > 0;
        mm.matchGroup.add(pMesh);
        mm.playerHQ = {
          id: "hq_player",
          name: "Nhà chính " + (pNat ? pNat.name : "") + " (Quân ta)",
          faction: "player",
          nationId: pNat ? pNat.id : "vietnam",
          x: data.playerHQ.x, y: pY, z: data.playerHQ.z,
          radius: 18,
          hp: data.playerHQ.hp,
          maxHp: data.playerHQ.maxHp || (pHQSpec ? pHQSpec.maxHp : Game.CONFIG.RTS.HQ_MAX_HP),
          spec: pHQSpec,
          queue: data.playerHQ.queue || [],
          trainTimer: data.playerHQ.trainTimer || 0,
          mesh: pMesh
        };

        const eY = Game.MapData.getTerrainHeight(data.enemyHQ.x, data.enemyHQ.z);
        const eMesh = Game.ModelFactory.createHQModel("enemy", eNat ? eNat.id : "russia");
        eMesh.position.set(data.enemyHQ.x, eY, data.enemyHQ.z);
        eMesh.visible = false;
        mm.matchGroup.add(eMesh);
        mm.enemyHQ = {
          id: "hq_enemy",
          name: "Nhà chính " + (eNat ? eNat.name : "") + " (Địch)",
          faction: "enemy",
          nationId: eNat ? eNat.id : "russia",
          x: data.enemyHQ.x, y: eY, z: data.enemyHQ.z,
          radius: 18,
          hp: data.enemyHQ.hp,
          maxHp: data.enemyHQ.maxHp || Game.CONFIG.RTS.HQ_MAX_HP,
          mesh: eMesh
        };

        // 3. Khôi phục Mỏ dầu (giữ đúng ID & trữ lượng còn lại)
        (data.oilFields || []).forEach(sf => {
          const y = Game.MapData.getTerrainHeight(sf.x, sf.z);
          const mesh = Game.ModelFactory.createOilFieldModel();
          mesh.position.set(sf.x, y, sf.z);
          mm.matchGroup.add(mesh);
          mm.oilFields.push({
            id: sf.id,
            name: sf.name,
            x: sf.x, y: y, z: sf.z,
            radius: 11.5,
            totalReserve: sf.totalReserve,
            remaining: sf.remaining,
            extracted: sf.extracted || 0,
            waitingOil: sf.waitingOil || 0,
            maxRate: sf.maxRate,
            currentRate: 0,
            status: sf.depleted ? "Mỏ đã cạn" : "Chưa khai thác",
            depleted: !!sf.depleted,
            mesh: mesh
          });
        });
        mm.oilFieldCounter = mm.oilFields.length + 1;

        // 4. Khôi phục Công trình (giữ đúng ID, tên, trạng thái, tiến độ, hàng đợi tuyển quân, slot sân bay & Trại tập trung)
        if (Game.RallyCampManager && Game.RallyCampManager.reset) {
          Game.RallyCampManager.reset();
        }
        (data.buildings || []).forEach(sb => {
          const b = bm.createBuildingInstance(sb.typeId, sb.x, sb.z, sb.faction);
          if (!b) return;
          b.id = sb.id;
          b.hp = sb.hp;
          b.state = sb.state;
          b.progress = sb.progress;
          b.costPaid = sb.costPaid || b.costPaid;
          b.queue = sb.queue || [];
          b.trainTimer = sb.trainTimer || 0;
          b.jetSlots = sb.jetSlots || [null, null, null, null, null];
          b.heliSlots = sb.heliSlots || [null, null, null, null, null];
          if (b.typeId === "rally_camp" && Game.RallyCampManager && Game.RallyCampManager.initCampBuilding) {
            Game.RallyCampManager.initCampBuilding(b, sb);
          } else if (sb.name) {
            b.name = sb.name;
          }
          if (b.state === "completed") {
            b.status = "Hoàn thành";
            b.mesh.scale.set(1, 1, 1);
            if (b.scaffoldMesh) b.scaffoldMesh.visible = false;
          } else {
            const scaleY = 0.12 + 0.88 * ((b.progress || 0) / 100);
            b.mesh.scale.set(1, scaleY, 1);
            b.status = "Đang thi công (" + Math.floor(b.progress || 0) + "%)";
          }
        });
        if (data.rallyCampCounters && Game.RallyCampManager) {
          Game.RallyCampManager.counters.player = Math.max(Game.RallyCampManager.counters.player || 0, data.rallyCampCounters.player || 0);
          Game.RallyCampManager.counters.enemy = Math.max(Game.RallyCampManager.counters.enemy || 0, data.rallyCampCounters.enemy || 0);
        }
        bm.nextId = Math.max(data.buildingNextId || 1, bm.buildings.length + 1);
        if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();

        // 5. Khôi phục Quân đội (giữ đúng ID, HP, đạn, tuyến dầu, slot sân bay)
        (data.units || []).forEach(su => {
          const u = um.spawnUnit(su.typeId, su.x, su.z, su.faction, true);
          if (!u) return;
          u.id = su.id;
          u.hp = Math.max(1, Math.min(u.maxHp, su.hp));
          u.y = su.y;
          u.mesh.position.set(su.x, su.y, su.z);
          if (su.rotY !== undefined) u.mesh.rotation.y = su.rotY;
          u.jobState = su.jobState || "idle";
          u.assignedOilFieldId = su.assignedOilFieldId || null;
          u.assignedBuildingId = su.assignedBuildingId || null;
          u.carryingOil = su.carryingOil || 0;
          if (u.spec.domain === "air") {
            u.airState = su.airState || "parked";
            u.homeAirfieldId = su.homeAirfieldId || null;
            u.parkingSlot = su.parkingSlot !== undefined ? su.parkingSlot : -1;
            u.parkingPos = su.parkingPos || null;
            u.missionCenter = su.missionCenter || { x: su.x, z: su.z };
            u.missionTimer = su.missionTimer || 0;
            u.resupplyTimer = su.resupplyTimer || 0;
            u.ammo = su.ammo !== undefined ? su.ammo : u.maxAmmo;
            u.bombsExpended = !!su.bombsExpended;
          }
          if (u.typeId === "fixed_aa") {
            u.aaState = su.aaState || "deployed";
          }
          if (u.typeId === "icbm") {
            u.icbmState = su.icbmState || "ready";
            u.icbmTimer = su.icbmTimer || 0;
            u.icbmExpended = !!su.icbmExpended;
            u.ammo = su.ammo !== undefined ? su.ammo : u.maxAmmo;
          }
          if (u.hpBarFill && u.hp < u.maxHp) {
            const ratio = Math.max(0.01, u.hp / u.maxHp);
            u.hpBarGroup.visible = true;
            u.hpBarFill.scale.x = ratio;
            u.hpBarFill.position.x = -(1 - ratio) * 2.6;
          }
          // Khởi động lại tuyến hậu cần cho Công binh & Xe dầu đang làm việc
          if (u.faction === "player" && u.typeId === "engineer" && u.assignedOilFieldId && u.jobState !== "idle") {
            const f = Game.LogisticsManager.getOilFieldById(u.assignedOilFieldId);
            if (f && !f.depleted) Game.LogisticsManager.assignEngineerToField(u, f);
          } else if (u.faction === "player" && u.typeId === "oil_truck" && u.assignedOilFieldId) {
            const f = Game.LogisticsManager.getOilFieldById(u.assignedOilFieldId);
            if (f) Game.LogisticsManager.assignTruckToField(u, f);
          } else if (u.faction === "player" && u.typeId === "engineer" && u.assignedBuildingId) {
            const b = bm.getBuildingById(u.assignedBuildingId);
            if (b && b.state !== "completed") bm.assignEngineerToBuilding(u, b);
          }

          // Khôi phục trạng thái Trại tập trung, vị trí đỗ & thời gian chờ tự động trở về (G15)
          u.idleWaitTimer = su.idleWaitTimer || 0;
          if (su.campReturnDelay) u.campReturnDelay = su.campReturnDelay;
          u.lastCombatTime = su.lastCombatTime || 0;
          u.hasHadActivity = !!su.hasHadActivity;

          if (su.campId && su.campZone && su.campSlot >= 0 && Game.RallyCampManager) {
            const campRef = Game.RallyCampManager.getCampById(su.campId);
            if (campRef && campRef.state === "completed" && campRef.campZones && campRef.campZones[su.campZone] && su.campSlot < campRef.campZones[su.campZone].length) {
              campRef.campZones[su.campZone][su.campSlot] = u.id;
              u.campId = su.campId;
              u.campZone = su.campZone;
              u.campSlot = su.campSlot;
              u.campSlotPos = su.campSlotPos || Game.RallyCampManager.getSlotWorldPos(campRef, su.campZone, su.campSlot);
              u.campState = su.campState || "stationed";
              if (u.campState === "stationed") {
                u.status = "Đang nghỉ tại trại";
              } else if (u.campState === "rallying" || u.campState === "returning") {
                u.status = (u.campState === "rallying") ? "Đang tập trung" : "Đang trở về trại";
                if (u.spec.domain !== "air" && u.campSlotPos) {
                  const rPath = Game.RallyCampManager.buildPathToCampSlot(u, campRef, u.campSlotPos);
                  if (rPath && rPath.length > 0) {
                    u.path = rPath;
                    u.moveTarget = rPath[0];
                  }
                }
              }
            }
          }
        });
        um.nextId = Math.max(data.unitNextId || 1, um.units.length + 1);

        // 6. Tính lại sức chứa kho & thu nhập ĐỘNG (tuyệt đối không cộng trùng!) trước khi gán tài nguyên
        Game.EconomyManager.recalcCaps();
        Game.EconomyManager.recalcIncome();
        if (data.economy) {
          Game.EconomyManager.resources.money = Math.min(Game.EconomyManager.caps.money, data.economy.money || 0);
          Game.EconomyManager.resources.oil = Math.min(Game.EconomyManager.caps.oil, data.economy.oil || 0);
        }
        Game.EconomyManager.notifyHUD();

        // 7. Khôi phục AI, Fog of War, Camera và HUD
        if (data.ai && Game.AIController) {
          Game.AIController.money = data.ai.money;
          Game.AIController.oil = data.ai.oil;
          Game.AIController.maxMoney = data.ai.maxMoney;
          Game.AIController.maxOil = data.ai.maxOil;
          Game.AIController.waveCount = data.ai.waveCount || 0;
          Game.AIController.thinkTimer = data.ai.thinkTimer || 2.0;
          Game.AIController.raidTimer = data.ai.raidTimer || 65;
          Game.AIController.attackTimer = data.ai.attackTimer || 160;
        }

        Game.FogOfWar.reset();
        if (data.fog) this.decodeFog(data.fog, Game.FogOfWar.state);
        Game.FogOfWar.update(999);

        if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
        if (data.camera && Game.CameraController) {
          Game.CameraController.jumpTo(data.camera.x, data.camera.z);
          const loadedZ = data.camera.zoom || Game.CONFIG.DEFAULT_ZOOM;
          Game.CameraController.desiredZoom = Math.max(Game.CONFIG.MIN_ZOOM, Math.min(Game.CONFIG.MAX_ZOOM, loadedZ));
        } else {
          Game.CameraController.jumpTo(mm.playerHQ.x, mm.playerHQ.z);
        }

        if (Game.SquadManager) Game.SquadManager.renderBar();
        if (Game.HudController) {
          Game.HudController.updateHQBar();
          Game.HudController.updateResourceBar();
          if (Game.HudController.updateNationHUD) Game.HudController.updateNationHUD();
          Game.HudController.refreshBuildDockIfActive();
          Game.HudController.updateClock(Game.SimState.elapsedTime);
          Game.HudController.showToast("Đã khôi phục trận đấu đã lưu!", false);
        }
        return true;
      } catch (e) {
        return false;
      }
    },

    update: function (simDt) {
      this.autoSaveTimer += simDt;
      if (this.autoSaveTimer >= 5.0 || (this.dirty && this.autoSaveTimer >= 1.5)) {
        this.autoSaveTimer = 0;
        this.saveGame();
      }
    }
  };

  Game.SaveManager = SaveManager;
})(window);
