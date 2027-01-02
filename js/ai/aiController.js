(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // AI ĐỐI PHƯƠNG (G6) — Kinh tế công bằng, phát triển căn cứ & tổ chức chiến đấu theo nhịp trận 30-40 phút
  const AIController = {
    money: 1200,
    oil: 300,
    maxMoney: 50000,
    maxOil: 25000,
    thinkTimer: 0,
    raidTimer: 0,
    attackTimer: 0,
    waveCount: 0,
    underAttackTimer: 0,
    lastAttackerPos: null,
    buildQueueOrder: [
      "barracks",
      "supply_depot",
      "factory",
      "aa_center",
      "supply_depot",
      "airfield",
      "repair_bay",
      "missile_center"
    ],

    init: function () {
      this.reset();
    },

    reset: function () {
      const ECO = Game.CONFIG.ECONOMY;
      this.money = ECO.START_MONEY;
      this.oil = ECO.START_OIL;
      this.maxMoney = ECO.MAX_MONEY;
      this.maxOil = ECO.MAX_OIL;
      this.thinkTimer = 1.5;
      this.raidTimer = 65;   // Thỉnh thoảng (sau ~65-95s) cử 1-2 xe/lính đi tìm đánh người chơi
      this.attackTimer = 180; // Đợt tấn công thăm dò đầu tiên sau ~3 phút
      this.waveCount = 0;
      this.underAttackTimer = 0;
      this.lastAttackerPos = null;
    },

    canAfford: function (cost) {
      if (!cost) return true;
      return this.money >= (cost.money || 0) && this.oil >= (cost.oil || 0);
    },

    spend: function (cost) {
      if (!this.canAfford(cost)) return false;
      this.money = Math.max(0, this.money - (cost.money || 0));
      this.oil = Math.max(0, this.oil - (cost.oil || 0));
      return true;
    },

    getEnemyBuildings: function () {
      if (!Game.BuildingManager || !Game.BuildingManager.buildings) return [];
      return Game.BuildingManager.buildings.filter(b => b.faction === "enemy" && b.hp > 0);
    },

    getEnemyUnits: function () {
      if (!Game.UnitManager || !Game.UnitManager.units) return [];
      return Game.UnitManager.units.filter(u => u.faction === "enemy" && u.hp > 0);
    },

    countBuildingType: function (typeId) {
      const blds = this.getEnemyBuildings();
      let c = 0;
      for (let i = 0; i < blds.length; i++) {
        if (blds[i].typeId === typeId) c++;
      }
      return c;
    },

    hasCompletedBuilding: function (typeId) {
      const blds = this.getEnemyBuildings();
      for (let i = 0; i < blds.length; i++) {
        if (blds[i].typeId === typeId && blds[i].state === "completed") return true;
      }
      return false;
    },

    // Gọi từ CombatManager khi Nhà chính hoặc công trình địch bị tấn công
    onBaseUnderAttack: function (attacker) {
      if (!attacker) return;
      this.underAttackTimer = 14;
      this.lastAttackerPos = { x: attacker.x, z: attacker.z };

      // Lập tức điều quân phòng thủ & quân nhàn rỗi của địch quay về phản công
      const enemyUnits = this.getEnemyUnits();
      for (let i = 0; i < enemyUnits.length; i++) {
        const u = enemyUnits[i];
        if (u.spec.atk <= 0) continue;
        if (Game.CombatManager && Game.CombatManager.canUnitHitTarget(u, attacker)) {
          const dist = Math.hypot(u.x - attacker.x, u.z - attacker.z);
          if (dist < 260 || !u.attackTarget) {
            u.attackTarget = attacker;
            u.status = "Phản công bảo vệ căn cứ";
          }
        }
      }
    },

    // Tìm vị trí xây dựng hợp lệ quanh Nhà chính địch (tuân thủ y hệt điều kiện đất phẳng & đường vào như người chơi)
    findAIBuildSite: function (typeId, hq) {
      const isCamp = typeId === "rally_camp";
      const attempts = isCamp ? 75 : 45;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = isCamp ? (68 + Math.random() * 115) : (48 + Math.random() * 82);
        const x = hq.x + Math.cos(angle) * dist;
        const z = hq.z + Math.sin(angle) * dist;
        const check = Game.BuildingManager.validateSite(typeId, x, z);
        if (check && check.ok) {
          if (isCamp && Game.Navigation) {
            const pCheck = Game.Navigation.findPath("infantry", hq.x, hq.z + hq.radius + 6, x, z + 42);
            if (!pCheck) continue;
          }
          return { x: x, z: z };
        }
      }
      return null;
    },

    // Kinh tế công bằng: thu nhập nền HQ + Kho hậu cần + khai thác dầu từ mỏ gần căn cứ địch
    updateEconomy: function (simDt, hq) {
      const ECO = Game.CONFIG.ECONOMY;
      const aiIncMult = (Game.NationSystem && Game.NationSystem.getIncomeMult) ? Game.NationSystem.getIncomeMult("enemy") : 1.0;
      let moneyRate = Math.round(ECO.HQ_PASSIVE_MONEY_PER_SEC * aiIncMult);
      let oilRate = 0;

      const blds = this.getEnemyBuildings();
      for (let i = 0; i < blds.length; i++) {
        const b = blds[i];
        if (b.state === "completed" && b.spec.incomePerSec) {
          moneyRate += b.spec.incomePerSec; // +6 Tiền/s mỗi Kho hậu cần
        }
      }

      // Khai thác dầu từ mỏ dầu gần căn cứ địch (cùng giới hạn sản lượng như người chơi, trừ dần trữ lượng mỏ thật)
      const mm = Game.MatchManager;
      if (mm && mm.oilFields) {
        let nearest = null;
        let bestDist = 140;
        for (let i = 0; i < mm.oilFields.length; i++) {
          const f = mm.oilFields[i];
          if (f.depleted || f.remaining <= 0) continue;
          const d = Math.hypot(f.x - hq.x, f.z - hq.z);
          if (d < bestDist) {
            bestDist = d;
            nearest = f;
          }
        }
        if (nearest) {
          // Sản lượng tương đương 2-3 Công binh hoạt động (~7.2 dầu/s)
          const extract = Math.min(nearest.maxRate * 0.72 * simDt, nearest.remaining);
          nearest.remaining -= extract;
          nearest.extracted += extract;
          if (nearest.remaining <= 0.01) {
            nearest.remaining = 0;
            nearest.depleted = true;
          }
          oilRate = extract / Math.max(0.001, simDt);
          this.oil = Math.min(this.maxOil, this.oil + extract);
          // Thưởng tiền bán dầu giống người chơi (+1.5 Tiền / 1 Dầu)
          this.money = Math.min(this.maxMoney, this.money + extract * (ECO.OIL_TO_MONEY_BONUS || 1.5));
        }
      }

      this.money = Math.min(this.maxMoney, this.money + moneyRate * simDt);
      void oilRate;
    },

    // Tiến độ tự động thi công các công trình của AI (đúng thời gian buildTime như người chơi)
    updateAIBuildingsProgress: function (simDt) {
      const blds = this.getEnemyBuildings();
      for (let i = 0; i < blds.length; i++) {
        const b = blds[i];
        if (b.state === "completed") continue;
        b.state = "building";
        const deltaPct = (simDt * 1.35 / b.spec.buildTime) * 100;
        b.progress = Math.min(100, b.progress + deltaPct);
        const scaleY = 0.12 + 0.88 * (b.progress / 100);
        b.mesh.scale.set(1, scaleY, 1);
        b.hp = Math.min(b.maxHp, Math.floor(b.maxHp * (0.15 + 0.85 * (b.progress / 100))));

        if (b.progress >= 100) {
          b.progress = 100;
          b.state = "completed";
          b.status = "Hoàn thành";
          b.hp = b.maxHp;
          b.mesh.scale.set(1, 1, 1);
          if (b.scaffoldMesh) b.scaffoldMesh.visible = false;
          if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
          if (b.spec.storageBonus) {
            this.maxMoney += b.spec.storageBonus.money || 0;
            this.maxOil += b.spec.storageBonus.oil || 0;
          }
        }
      }
    },

    // Quyết định xây dựng công trình theo giai đoạn trận đấu (0-40 phút)
    tryBuildNextStructure: function (hq, elapsedMin) {
      const blds = this.getEnemyBuildings();
      // Mỗi lần chỉ xây tối đa 1 công trình
      for (let i = 0; i < blds.length; i++) {
        if (blds[i].state !== "completed") return false;
      }

      // Lộ trình xây dựng mở khóa dần theo thời gian & đặc tính quốc gia của AI (G16)
      const prof = (Game.NationSystem && Game.NationSystem.getAIProfile) ? Game.NationSystem.getAIProfile("enemy") : {};
      const facMin = prof.factoryMin || 2.5;
      const cmpMin = prof.campMin || 3.5;
      const aaMin  = prof.aaMin || 5.0;
      const airMin = prof.airfieldMin || 11.0;

      let desiredType = null;
      if (this.countBuildingType("barracks") < 1) {
        desiredType = "barracks";
      } else if (this.countBuildingType("supply_depot") < 1) {
        desiredType = "supply_depot";
      } else if (elapsedMin >= facMin && this.countBuildingType("factory") < 1) {
        desiredType = "factory";
      } else if (elapsedMin >= cmpMin && this.countBuildingType("rally_camp") < 1) {
        desiredType = "rally_camp";
      } else if (elapsedMin >= aaMin && this.countBuildingType("aa_center") < 1) {
        desiredType = "aa_center";
      } else if (elapsedMin >= 8.0 && this.countBuildingType("supply_depot") < 2) {
        desiredType = "supply_depot";
      } else if (elapsedMin >= airMin && this.countBuildingType("airfield") < 1) {
        desiredType = "airfield";
      } else if (elapsedMin >= 14.0 && this.countBuildingType("rally_camp") < 2) {
        desiredType = "rally_camp";
      } else if (elapsedMin >= 15.0 && this.countBuildingType("repair_bay") < 1) {
        desiredType = "repair_bay";
      } else if (elapsedMin >= 20.0 && this.countBuildingType("missile_center") < 1) {
        desiredType = "missile_center";
      }

      if (!desiredType) return false;
      const baseSpec = Game.getBuildingSpec(desiredType);
      const spec = (Game.NationSystem && Game.NationSystem.getModifiedBuildingSpec)
        ? Game.NationSystem.getModifiedBuildingSpec(baseSpec, "enemy")
        : baseSpec;
      if (!spec || !this.canAfford(spec.cost)) return false;

      const site = this.findAIBuildSite(desiredType, hq);
      if (!site) return false;

      this.spend(spec.cost);
      const b = Game.BuildingManager.createBuildingInstance(desiredType, site.x, site.z, "enemy");
      if (b && b.mesh && Game.FogOfWar) {
        b.mesh.visible = Game.FogOfWar.isVisible(b.x, b.z);
        if (b.scaffoldMesh) b.scaffoldMesh.visible = b.mesh.visible;
      }
      return true;
    },

    // Tuyển quân công bằng theo công trình đã xây & giai đoạn trận đấu
    tryRecruitUnit: function (hq, elapsedMin) {
      const units = this.getEnemyUnits();
      // Giới hạn tổng quân số & cơ cấu binh chủng theo đúng học thuyết quốc gia của AI (G16)
      const prof = (Game.NationSystem && Game.NationSystem.getAIProfile) ? Game.NationSystem.getAIProfile("enemy") : {};
      const w = prof.recruitWeights || {};
      const capBonus = prof.maxUnitsBonus || 0;
      const maxUnits = Math.min(26, Math.max(6, 6 + capBonus + Math.floor(elapsedMin * 0.65)));
      if (units.length >= maxUnits) return false;

      const pool = [];
      const pushWeighted = (uid, defW) => {
        const cnt = Math.max(0, w[uid] !== undefined ? w[uid] : defW);
        for (let k = 0; k < cnt; k++) pool.push(uid);
      };
      if (this.hasCompletedBuilding("barracks")) {
        pushWeighted("infantry", 2);
        pushWeighted("recon", 1);
      }
      if (this.hasCompletedBuilding("factory")) {
        pushWeighted("tank", 2);
        pushWeighted("amphibious", 1);
      }
      if (this.hasCompletedBuilding("aa_center")) {
        pushWeighted("aa_vehicle", 1);
      }
      if (this.hasCompletedBuilding("airfield") && elapsedMin >= Math.max(9, (prof.airfieldMin || 11) + 0.5)) {
        pushWeighted("helicopter", 1);
        pushWeighted("fighter_jet", 1);
      }
      if (this.hasCompletedBuilding("missile_center") && elapsedMin >= 21) {
        pushWeighted("missile_launcher", 1);
      }

      if (pool.length === 0) return false;
      const pickId = pool[Math.floor(Math.random() * pool.length)];
      const baseSpec = Game.getUnitSpec(pickId);
      const spec = (Game.NationSystem && Game.NationSystem.getModifiedUnitSpec)
        ? Game.NationSystem.getModifiedUnitSpec(baseSpec, "enemy")
        : baseSpec;
      if (!spec || !this.canAfford(spec.cost)) return false;

      // AI tuân thủ giới hạn sức chứa sân bay (5 tiêm kích + 5 trực thăng mỗi sân bay)
      if (pickId === "fighter_jet" || pickId === "helicopter") {
        const slotInfo = Game.BuildingManager.findAvailableAirfield(pickId, "enemy", null);
        if (!slotInfo) return false;
        const pPos = Game.BuildingManager.getAirfieldSlotWorldPos(slotInfo.airfield, pickId, slotInfo.slotIndex);
        this.spend(spec.cost);
        const u = Game.UnitManager.spawnUnit(pickId, pPos.x, pPos.z, "enemy", true);
        if (u) {
          Game.BuildingManager.assignUnitToAirfieldSlot(slotInfo.airfield, pickId, slotInfo.slotIndex, u.id);
          u.homeAirfieldId = slotInfo.airfield.id;
          u.parkingSlot = slotInfo.slotIndex;
          u.parkingPos = { x: pPos.x, z: pPos.z };
          u.airState = "parked";
          const gy = Math.max(Game.MapData.getTerrainHeight(pPos.x, pPos.z), Game.CONFIG.WATER_LEVEL);
          u.y = gy + 1.2;
          u.mesh.position.set(pPos.x, u.y, pPos.z);
          if (u.mesh && Game.FogOfWar) u.mesh.visible = Game.FogOfWar.isVisible(u.x, u.z);
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitRecruited) Game.RallyCampManager.onUnitRecruited(u);
        }
        return true;
      }

      // Tìm điểm xuất quân hợp lệ quanh căn cứ địch
      for (let attempt = 0; attempt < 16; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const r = 32 + Math.random() * 30;
        const sx = hq.x + Math.cos(a) * r;
        const sz = hq.z + Math.sin(a) * r;
        if (Game.Navigation.canMoveTo(spec.moveClass, sx, sz).ok) {
          this.spend(spec.cost);
          const u = Game.UnitManager.spawnUnit(pickId, sx, sz, "enemy", true);
          if (u) {
            if (u.mesh && Game.FogOfWar) u.mesh.visible = Game.FogOfWar.isVisible(u.x, u.z);
            if (Game.RallyCampManager && Game.RallyCampManager.onUnitRecruited) Game.RallyCampManager.onUnitRecruited(u);
          }
          return true;
        }
      }
      return false;
    },

    // Thỉnh thoảng cử 1-2 xe hoặc lính địch chủ động đi tìm quân ta / công trình / Nhà chính để tập kích
    launchScoutRaid: function (playerHQ) {
      const enemyUnits = this.getEnemyUnits().filter(u => u.spec.atk > 0 && u.spec.spd > 0 && !u.attackTarget && !u.moveTarget);
      // Luôn giữ lại tối thiểu 2 đơn vị ở nhà bảo vệ căn cứ
      if (enemyUnits.length < 3) return false;

      // Ưu tiên chọn xe (xe tăng, xe lội nước, xe phòng không) hoặc trinh sát/bộ binh đi tìm đánh
      enemyUnits.sort((a, b) => {
        const aVeh = (a.spec.moveClass === "ground" || a.spec.moveClass === "amphibious") ? 0 : 1;
        const bVeh = (b.spec.moveClass === "ground" || b.spec.moveClass === "amphibious") ? 0 : 1;
        return aVeh - bVeh;
      });

      // Tìm mục tiêu người chơi (ưu tiên đơn vị/công trình gần địch nhất, hoặc Nhà chính người chơi)
      let target = playerHQ;
      const pUnits = Game.UnitManager ? Game.UnitManager.units.filter(u => u.faction === "player" && u.hp > 0) : [];
      const pBlds = Game.BuildingManager ? Game.BuildingManager.buildings.filter(b => b.faction === "player" && b.hp > 0) : [];
      const candidates = pUnits.concat(pBlds);

      if (candidates.length > 0 && Math.random() < 0.72) {
        target = candidates[Math.floor(Math.random() * candidates.length)];
      }
      if (!target) return false;

      const sendCount = Math.min(2, enemyUnits.length - 2);
      let sent = 0;
      for (let i = 0; i < sendCount; i++) {
        const u = enemyUnits[i];
        const tx = target.x + (Math.random() - 0.5) * 20;
        const tz = target.z + (Math.random() - 0.5) * 20;
        const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, tx, tz);
        if (path) {
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
          u.path = path;
          u.moveTarget = path[0];
          u.attackTarget = target;
          u.status = "Đang hành quân";
          sent++;
        }
      }
      return sent > 0;
    },

    // Tổ chức đợt tấn công phối hợp binh chủng về phía căn cứ người chơi
    launchAttackWave: function (playerHQ, elapsedMin) {
      const units = this.getEnemyUnits().filter(u => u.spec.atk > 0 && u.spec.spd > 0);
      const minWaveSize = elapsedMin < 10 ? 3 : (elapsedMin < 20 ? 5 : 7);
      // Luôn giữ lại ít nhất 3 đơn vị ở nhà phòng thủ căn cứ
      if (units.length < minWaveSize + 3) return false;

      const sendCount = Math.min(units.length - 3, minWaveSize + Math.floor(this.waveCount * 1.2));
      this.waveCount++;

      let sent = 0;
      for (let i = 0; i < units.length && sent < sendCount; i++) {
        const u = units[i];
        if (u.attackTarget || u.moveTarget) continue;

        const spreadAngle = (sent / sendCount) * Math.PI * 2;
        const tx = playerHQ.x + Math.cos(spreadAngle) * 28;
        const tz = playerHQ.z + Math.sin(spreadAngle) * 28;

        if (u.spec.domain === "air") {
          if (u.airState !== "parked") continue;
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
          u.missionCenter = { x: playerHQ.x, z: playerHQ.z };
          u.missionTimer = u.typeId === "fighter_jet" ? 16.0 : 20.0;
          u.airState = "taking_off";
          u.status = "Đang cất cánh tiến công";
          sent++;
          continue;
        }
        const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, tx, tz);
        if (path) {
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
          u.path = path;
          u.moveTarget = path[0];
          u.attackTarget = playerHQ;
          u.status = "Đang hành quân";
          sent++;
        }
      }
      return sent > 0;
    },

    update: function (simDt) {
      if (Game.CombatManager && Game.CombatManager.matchEnded) return;
      const mm = Game.MatchManager;
      if (!mm || !mm.enemyHQ || mm.enemyHQ.hp <= 0 || !mm.playerHQ || mm.playerHQ.hp <= 0) return;

      const hq = mm.enemyHQ;
      const elapsedMin = (Game.SimState.elapsedTime || 0) / 60;

      // 1. Cập nhật kinh tế & tiến độ xây dựng công trình của AI
      this.updateEconomy(simDt, hq);
      this.updateAIBuildingsProgress(simDt);

      if (this.underAttackTimer > 0) {
        this.underAttackTimer = Math.max(0, this.underAttackTimer - simDt);
      }

      // 2. Chu kỳ ra quyết định xây dựng / tuyển quân mỗi 2.5 giây
      this.thinkTimer -= simDt;
      if (this.thinkTimer <= 0) {
        this.thinkTimer = 2.5;
        const built = this.tryBuildNextStructure(hq, elapsedMin);
        if (!built) {
          this.tryRecruitUnit(hq, elapsedMin);
        }
      }

      // 2.5 Chu kỳ cử 1-2 xe/lính đi tìm đánh người chơi (mỗi 70 - 105 giây)
      this.raidTimer -= simDt;
      if (this.raidTimer <= 0) {
        const raided = this.launchScoutRaid(mm.playerHQ);
        this.raidTimer = raided ? (70 + Math.random() * 35) : 25;
      }

      // 3. Chu kỳ tổ chức đợt tấn công (3 - 4 phút/đợt để tạo nhịp trận chiến 30-40 phút)
      this.attackTimer -= simDt;
      if (this.attackTimer <= 0) {
        const launched = this.launchAttackWave(mm.playerHQ, elapsedMin);
        this.attackTimer = launched ? (160 + Math.random() * 60) : 35;
      }
    }
  };

  Game.AIController = AIController;
})(window);
