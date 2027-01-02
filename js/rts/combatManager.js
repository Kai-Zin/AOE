(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const CombatManager = {
    matchEnded: false,

    init: function () {
      this.matchEnded = false;
    },

    reset: function () {
      this.matchEnded = false;
    },

    // Kiểm tra khả năng KHÓA MỤC TIÊU (nhận lệnh tấn công trực tiếp, kể cả khi máy bay đang đỗ/cất cánh/đang bay)
    canUnitTarget: function (attacker, target) {
      if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return false;
      if (attacker.faction === target.faction) return false;
      if (!attacker.spec || attacker.spec.atk <= 0) return false;

      const isAirTarget = target.spec && target.spec.domain === "air";
      if (isAirTarget && !attacker.spec.canHitAir) return false;
      if (!isAirTarget && !attacker.spec.canHitGround) return false;

      return true;
    },

    // Kiểm tra khả năng KHAI HỎA NGAY LÚC NÀY (đủ đạn, đúng trạng thái chiến đấu)
    canUnitHitTarget: function (attacker, target) {
      if (!this.canUnitTarget(attacker, target)) return false;
      if (attacker.typeId === "fixed_aa" && attacker.aaState !== "deployed") return false;
      if (attacker.spec.domain === "air") {
        // Không quân được phép khai hỏa/thả bom khi đang bay tiếp cận (en_route) hoặc đang tác chiến (on_mission) và còn đạn
        if ((attacker.airState !== "on_mission" && attacker.airState !== "en_route") || attacker.ammo <= 0) {
          return false;
        }
      }
      if (attacker.typeId === "icbm" && (attacker.icbmState !== "ready" || attacker.ammo <= 0)) return false;

      return true;
    },

    // Tìm mục tiêu địch phù hợp gần nhất cho Không quân (tôn trọng Fog of War)
    findNearestTargetForAir: function (unit, maxRadius) {
      if (!unit || unit.spec.domain !== "air" || unit.ammo <= 0) return null;
      const rad = maxRadius || Math.max(unit.spec.vision || 130, 140);
      let best = null;
      let bestDist = Infinity;

      const units = Game.UnitManager ? Game.UnitManager.units : [];
      for (let i = 0; i < units.length; i++) {
        const other = units[i];
        if (!this.canUnitTarget(unit, other)) continue;
        if (unit.faction === "player" && Game.FogOfWar && !Game.FogOfWar.isVisible(other.x, other.z)) continue;
        const d = Math.hypot(other.x - unit.x, other.z - unit.z);
        if (d <= rad && d < bestDist) {
          best = other;
          bestDist = d;
        }
      }
      if (best) return best;

      if (unit.spec.canHitGround) {
        const blds = (Game.BuildingManager && Game.BuildingManager.buildings) ? Game.BuildingManager.buildings : [];
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.faction === unit.faction || b.hp <= 0) continue;
          if (unit.faction === "player" && Game.FogOfWar && !Game.FogOfWar.isVisible(b.x, b.z)) continue;
          const d = Math.hypot(b.x - unit.x, b.z - unit.z);
          if (d <= rad + (b.radius || 0) && d < bestDist) {
            best = b;
            bestDist = d;
          }
        }
        if (best) return best;

        const mm = Game.MatchManager;
        const enemyHQ = unit.faction === "player" ? (mm && mm.enemyHQ) : (mm && mm.playerHQ);
        if (enemyHQ && enemyHQ.hp > 0) {
          if (unit.faction !== "player" || !Game.FogOfWar || Game.FogOfWar.isVisible(enemyHQ.x, enemyHQ.z)) {
            const d = Math.hypot(enemyHQ.x - unit.x, enemyHQ.z - unit.z);
            if (d <= rad + enemyHQ.radius) return enemyHQ;
          }
        }
      }
      return null;
    },

    // Tính sát thương có xét khắc chế, phòng thủ & chống 1-hit (trận chiến kéo dài)
    computeDamage: function (attacker, target) {
      let dmg = attacker.spec.atk || 10;
      const isAirTarget = target.spec && target.spec.domain === "air";
      const isArmorTarget = target.spec && target.spec.cat === "armor";

      if (isAirTarget && (attacker.typeId === "aa_vehicle" || attacker.typeId === "fixed_aa")) {
        dmg *= 1.55; // Phòng không khắc chế mạnh Không quân
      } else if (isArmorTarget && (attacker.typeId === "tank" || attacker.typeId === "missile_launcher" || attacker.typeId === "fighter_jet")) {
        dmg *= 1.25; // Tăng, Tên lửa, Tiêm kích mạnh trước Cơ giới
      }

      if (Game.NationSystem && Game.NationSystem.getForestModifiers) {
        const atkForest = Game.NationSystem.getForestModifiers(attacker);
        const tgtForest = Game.NationSystem.getForestModifiers(target);
        if (atkForest.inForest) dmg *= atkForest.atkMult;
        if (tgtForest.inForest) dmg *= tgtForest.dmgTakenMult;
      }

      const def = (target.spec && target.spec.def) ? target.spec.def : 25;
      const mitigation = 100 / (100 + def * 1.25);
      let finalDmg = Math.max(5, Math.round(dmg * mitigation));

      // Không cho phép 1 phát bắn chết luôn (tối đa 35% máu tối đa mỗi phát bắn, trừ ICBM tối đa 55%)
      const maxCapRatio = attacker.typeId === "icbm" ? 0.55 : 0.35;
      const maxAllowed = Math.max(10, Math.round((target.maxHp || 300) * maxCapRatio));
      return Math.min(finalDmg, maxAllowed);
    },

    // Tìm mục tiêu địch gần nhất trong tầm bắn của đơn vị
    findNearestEnemyInRange: function (unit) {
      const range = unit.spec.range || 0;
      if (range <= 0) return null;

      let best = null;
      let bestDist = Infinity;

      // 1. Kiểm tra các đơn vị địch
      const units = Game.UnitManager.units;
      for (let i = 0; i < units.length; i++) {
        const other = units[i];
        if (!this.canUnitHitTarget(unit, other)) continue;
        if (unit.faction === "player" && Game.FogOfWar && !Game.FogOfWar.isVisible(other.x, other.z)) continue;

        const d = Math.hypot(other.x - unit.x, other.z - unit.z);
        if (d <= range && d < bestDist) {
          best = other;
          bestDist = d;
        }
      }
      if (best) return best;

      // 2. Kiểm tra công trình địch & Nhà chính địch
      if (unit.spec.canHitGround) {
        if (Game.BuildingManager && Game.BuildingManager.buildings) {
          const blds = Game.BuildingManager.buildings;
          for (let i = 0; i < blds.length; i++) {
            const b = blds[i];
            if (b.faction === unit.faction || b.hp <= 0) continue;
            const d = Math.hypot(b.x - unit.x, b.z - unit.z);
            if (d <= range + b.radius) {
              if (unit.faction !== "player" || !Game.FogOfWar || Game.FogOfWar.isVisible(b.x, b.z)) {
                return b;
              }
            }
          }
        }

        const mm = Game.MatchManager;
        const enemyHQ = unit.faction === "player" ? (mm && mm.enemyHQ) : (mm && mm.playerHQ);
        if (enemyHQ && enemyHQ.hp > 0) {
          const d = Math.hypot(enemyHQ.x - unit.x, enemyHQ.z - unit.z);
          if (d <= range + enemyHQ.radius) {
            if (unit.faction !== "player" || !Game.FogOfWar || Game.FogOfWar.isVisible(enemyHQ.x, enemyHQ.z)) {
              return enemyHQ;
            }
          }
        }
      }

      return null;
    },

    // Tìm mục tiêu đối phương trong tầm nhìn (vision) để chủ động khóa mục tiêu & giao chiến
    findNearestOpponentInVision: function (unit) {
      const vision = Math.max(unit.spec.vision || 75, (unit.spec.range || 50) + 20);
      let best = null;
      let bestDist = Infinity;

      const units = Game.UnitManager.units;
      for (let i = 0; i < units.length; i++) {
        const other = units[i];
        if (!this.canUnitHitTarget(unit, other)) continue;
        if (unit.faction === "player" && Game.FogOfWar && !Game.FogOfWar.isVisible(other.x, other.z)) continue;
        const d = Math.hypot(other.x - unit.x, other.z - unit.z);
        if (d <= vision && d < bestDist) {
          best = other;
          bestDist = d;
        }
      }
      if (best) return best;

      if (unit.spec.canHitGround && Game.MatchManager) {
        const enemyHQ = unit.faction === "player" ? Game.MatchManager.enemyHQ : Game.MatchManager.playerHQ;
        if (enemyHQ && enemyHQ.hp > 0) {
          const d = Math.hypot(enemyHQ.x - unit.x, enemyHQ.z - unit.z);
          if (d <= vision + enemyHQ.radius) {
            if (unit.faction !== "player" || !Game.FogOfWar || Game.FogOfWar.isVisible(enemyHQ.x, enemyHQ.z)) {
              return enemyHQ;
            }
          }
        }
      }
      return null;
    },

    // Thực hiện 1 phát bắn (hiệu ứng 3D + âm thanh + trừ máu + kích hoạt phản công)
    performAttack: function (attacker, target) {
      if (Game.RallyCampManager && Game.RallyCampManager.onUnitCombatActivity) {
        Game.RallyCampManager.onUnitCombatActivity(attacker);
      }
      const dx = target.x - attacker.x;
      const dz = target.z - attacker.z;
      const animTmp = attacker.mesh.userData.anim || {};
      // G7: Nếu xe tăng có tháp pháo xoay độc lập thì không giật xoay cứng cả thân xe
      if (!animTmp.turrets || animTmp.turrets.length === 0) {
        attacker.mesh.rotation.y = Math.atan2(dx, dz);
      }
      attacker.recoilTimer = 0.25;
      attacker.mesh.updateMatrixWorld(true);

      const forward = new THREE.Vector3(dx, (target.y || 0) - attacker.y, dz).normalize();
      const anim = attacker.mesh.userData.anim || {};
      const act = attacker.spec.action || "fire_infantry";

      // 1. ICBM: bắt đầu nâng ống phóng -> phóng tên lửa 3D -> nổ khi va chạm mặt đất
      if (act === "icbm") {
        attacker.icbmState = "erecting";
        attacker.icbmTimer = 1.0;
        attacker.icbmTargetPos = { x: target.x, z: target.z };
        attacker.path = [];
        attacker.moveTarget = null;
        return;
      }

      // 2. Máy bay chiến đấu thả bom: đồng bộ bom rơi chạm mục tiêu mới gây sát thương + âm thanh theo khoảng cách
      if (act === "drop_bomb") {
        if (attacker.ammo <= 0) return;
        attacker.ammo--;
        const dmgBomb = this.computeDamage(attacker, target);
        const startPos = new THREE.Vector3(attacker.x, attacker.y - 1.5, attacker.z);
        const targetPos = { x: target.x, z: target.z };
        Game.SoundManager.playBombDrop(targetPos);
        Game.EffectsManager.dropBomb(startPos, forward, targetPos, () => {
          if (target && target.hp > 0) {
            this.applyDamage(target, dmgBomb);
          }
        });
        return;
      }

      if (attacker.typeId === "helicopter") {
        if (attacker.ammo <= 0) return;
        attacker.ammo--;
      }

      // 2.5 Phòng không (fixed_aa / aa_vehicle) đánh chặn mục tiêu trên không bằng tên lửa 3D dẫn đường (G6.9)
      const isAirTarget = target.spec && target.spec.domain === "air";
      if (isAirTarget && (attacker.typeId === "fixed_aa" || attacker.typeId === "aa_vehicle")) {
        const lp = new THREE.Vector3(attacker.x, attacker.y + 4.5, attacker.z);
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        const dmgAA = this.computeDamage(attacker, target);
        if (Game.SoundManager.playAAMissile) Game.SoundManager.playAAMissile(lp); else Game.SoundManager.playMissileLaunch(lp);
        Game.EffectsManager.launchHomingAAMissile(lp, target, (hitUnit) => {
          if (hitUnit && hitUnit.hp > 0) {
            this.applyDamage(hitUnit, dmgAA);
          }
        });
        return;
      }

      const triggerRetaliation = () => {
        if (target && target.hp > 0 && target.spec && target.spec.atk > 0 && !target.attackTarget) {
          if (this.canUnitHitTarget(target, attacker)) target.attackTarget = attacker;
        }
        const mm = Game.MatchManager;
        if (Game.AIController && target && target.faction === "enemy") {
          if ((mm && target === mm.enemyHQ) || (Game.BuildingManager && Game.BuildingManager.buildings.indexOf(target) !== -1)) {
            Game.AIController.onBaseUnderAttack(attacker);
          }
        }
      };

      // 3. Pháo phản lực / Xe phóng tên lửa (MLRS): tên lửa 3D bay vòng cung, va chạm mới nổ & trừ máu
      if (act === "missile") {
        const lp = new THREE.Vector3(attacker.x, attacker.y + 4.5, attacker.z);
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        const dmgRocket = this.computeDamage(attacker, target);
        if (Game.SoundManager.playRocketSalvo) Game.SoundManager.playRocketSalvo(lp); else Game.SoundManager.playMissileLaunch(lp);
        Game.EffectsManager.spawnTacticalRocket(lp, { x: target.x, z: target.z }, () => {
          if (target && target.hp > 0) {
            this.applyDamage(target, dmgRocket);
            triggerRetaliation();
          }
        });
        return;
      }

      // 4. Pháo xe tăng vs pháo tự động/súng máy hạng nặng (Trực thăng / Xe PK / Xe lội nước)
      if (act === "fire_cannon") {
        const anchors = anim.muzzleAnchors || [];
        const mPos = new THREE.Vector3(attacker.x, attacker.y + 3.2, attacker.z);
        if (anchors.length > 0) anchors[0].getWorldPosition(mPos);
        const isRapidAuto = (attacker.typeId === "helicopter" || attacker.typeId === "aa_vehicle");
        Game.EffectsManager.spawnMuzzleFlash(mPos, forward, !isRapidAuto);
        if (isRapidAuto && Game.SoundManager.playMachineGunBurst) {
          Game.SoundManager.playMachineGunBurst(mPos);
        } else {
          Game.SoundManager.playCannonFire(mPos);
        }
        const dmgCannon = this.computeDamage(attacker, target);
        Game.EffectsManager.spawnCannonShell(mPos, target, () => {
          if (target && target.hp > 0) {
            this.applyDamage(target, dmgCannon);
            triggerRetaliation();
          }
        });
        return;
      }

      // 5. Bộ binh / Trinh sát: chớp lửa gọn + khói thuốc nhỏ + vệt đạn rất ngắn + va chạm đất/giáp/công trình
      if (act === "fire_infantry") {
        const anchors = anim.muzzleAnchors || [];
        const mPos = new THREE.Vector3(attacker.x, attacker.y + 2.4, attacker.z);
        if (anchors.length > 0) anchors[0].getWorldPosition(mPos);
        Game.EffectsManager.spawnMuzzleFlash(mPos, forward, false);
        if (attacker.typeId === "recon" && Game.SoundManager.playMachineGunBurst) {
          Game.SoundManager.playMachineGunBurst(mPos);
        } else {
          Game.SoundManager.playRifleFire(mPos);
        }
        const tHit = new THREE.Vector3(target.x + (Math.random() - 0.5) * 1.4, (target.y || 0) + 1.6, target.z + (Math.random() - 0.5) * 1.4);
        const isBld = !target.typeId;
        const surface = isBld ? "building" : ((target.spec && target.spec.cat === "infantry") ? "ground" : "metal");
        Game.EffectsManager.spawnBulletTracer(mPos, tHit, surface);
      } else if (act === "intercept") {
        const lp = new THREE.Vector3(attacker.x, attacker.y + 3.2, attacker.z);
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        Game.EffectsManager.launchMissile(lp, false, true);
        Game.SoundManager.playMissileLaunch(lp);
      }

      const dmg = this.computeDamage(attacker, target);
      this.applyDamage(target, dmg);

      // CẢ QUÂN TA VÀ QUÂN ĐỊCH khi bị bắn mà chưa có mục tiêu sẽ lập tức phản công (không đứng chịu đòn!)
      if (target && target.hp > 0 && target.spec && target.spec.atk > 0 && !target.attackTarget) {
        if (this.canUnitHitTarget(target, attacker)) {
          target.attackTarget = attacker;
        }
      }

      // Nếu căn cứ / công trình của AI địch bị tấn công -> báo AI điều quân về phản công ngay
      const mm = Game.MatchManager;
      if (Game.AIController && target && target.faction === "enemy") {
        if ((mm && target === mm.enemyHQ) || (Game.BuildingManager && Game.BuildingManager.buildings.indexOf(target) !== -1)) {
          Game.AIController.onBaseUnderAttack(attacker);
        }
      }

      if (act !== "fire_infantry") {
        const hitPos = new THREE.Vector3(target.x, (target.y || 0) + 1.2, target.z);
        Game.EffectsManager.spawnPuff(hitPos, "fire", 2.0, 0.35, 0, 1.2, 0);
      }
    },

    // Sát thương diện rộng khi ICBM va chạm mục tiêu (chỉ áp dụng mục tiêu mặt đất)
    applyICBMAreaDamage: function (attacker, hitPos) {
      const blastRadius = 38;
      const units = Game.UnitManager ? Game.UnitManager.units.slice() : [];
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u || u.hp <= 0 || u.faction === attacker.faction) continue;
        if (u.spec && u.spec.domain === "air") continue; // Chỉ áp dụng mục tiêu mặt đất
        const d = Math.hypot(u.x - hitPos.x, u.z - hitPos.z);
        if (d <= blastRadius) {
          const falloff = 1 - (d / blastRadius) * 0.45;
          this.applyDamage(u, Math.round(this.computeDamage(attacker, u) * falloff));
        }
      }

      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings.slice();
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (!b || b.hp <= 0 || b.faction === attacker.faction) continue;
          const d = Math.hypot(b.x - hitPos.x, b.z - hitPos.z);
          if (d <= blastRadius + b.radius) {
            this.applyDamage(b, Math.round(this.computeDamage(attacker, b) * 1.1));
          }
        }
      }

      const mm = Game.MatchManager;
      const enemyHQ = attacker.faction === "player" ? (mm && mm.enemyHQ) : (mm && mm.playerHQ);
      if (enemyHQ && enemyHQ.hp > 0 && Math.hypot(enemyHQ.x - hitPos.x, enemyHQ.z - hitPos.z) <= blastRadius + enemyHQ.radius) {
        this.applyDamage(enemyHQ, Math.round(this.computeDamage(attacker, enemyHQ) * 1.1));
      }
    },

    applyDamage: function (target, dmg) {
      if (!target || target.hp <= 0) return;
      if (target.spec && target.spec.domain && Game.RallyCampManager && Game.RallyCampManager.onUnitCombatActivity) {
        Game.RallyCampManager.onUnitCombatActivity(target);
      }
      target.hp = Math.max(0, target.hp - dmg);

      if (target.hpBarFill) {
        const ratio = Math.max(0.01, target.hp / target.maxHp);
        target.hpBarGroup.visible = target.hp < target.maxHp;
        target.hpBarFill.scale.x = ratio;
        target.hpBarFill.position.x = -(1 - ratio) * 2.6;
      }

      if (target.faction === "player" && Game.SoundManager && Game.SoundManager.playUnderAttackAlert) {
        const mmAlert = Game.MatchManager;
        const isBaseStruct = (mmAlert && target === mmAlert.playerHQ) || (Game.BuildingManager && Game.BuildingManager.buildings.indexOf(target) !== -1);
        if (isBaseStruct) Game.SoundManager.playUnderAttackAlert();
      }

      // Bước 3 (G14): Làm cháy xém & bốc khói công trình / Nhà chính khi bị trúng đạn
      if (target.hp > 0 && (!target.spec || !target.spec.domain)) {
        if (Game.EffectsManager && Game.EffectsManager.onStructureDamaged) {
          Game.EffectsManager.onStructureDamaged(target);
        }
      }

      if (target.hp <= 0) {
        this.handleDestruction(target);
      }
    },

    // Kiểm tra điều kiện Thắng / Thua: PHẢI TIÊU DIỆT HẾT TOÀN BỘ LÍNH VÀ CÔNG TRÌNH CỦA ĐỐI PHƯƠNG
    checkVictoryDefeat: function () {
      if (this.matchEnded) return;
      const mm = Game.MatchManager;
      const um = Game.UnitManager;
      const bm = Game.BuildingManager;
      if (!mm || !um || !bm) return;

      const enemyHQAlive = mm.enemyHQ && mm.enemyHQ.hp > 0;
      const enemyBldsAlive = bm.buildings.some(b => b.faction === "enemy" && b.hp > 0);
      const enemyUnitsAlive = um.units.some(u => u.faction === "enemy" && u.hp > 0);

      if (!enemyHQAlive && !enemyBldsAlive && !enemyUnitsAlive) {
        this.matchEnded = true;
        Game.HudController.showToast("CHIẾN THẮNG! Toàn bộ quân và công trình đối phương đã bị tiêu diệt!", false);
        if (Game.SoundManager && Game.SoundManager.playVictory) Game.SoundManager.playVictory();
        if (Game.MenuController) Game.MenuController.showResult(true);
        return;
      }

      const playerHQAlive = mm.playerHQ && mm.playerHQ.hp > 0;
      const playerBldsAlive = bm.buildings.some(b => b.faction === "player" && b.hp > 0);
      const playerUnitsAlive = um.units.some(u => u.faction === "player" && u.hp > 0);

      if (!playerHQAlive && !playerBldsAlive && !playerUnitsAlive) {
        this.matchEnded = true;
        Game.HudController.showToast("THẤT BẠI! Toàn bộ quân và công trình của bạn đã bị tiêu diệt!", true);
        if (Game.SoundManager && Game.SoundManager.playDefeat) Game.SoundManager.playDefeat();
        if (Game.MenuController) Game.MenuController.showResult(false);
      }
    },

    handleDestruction: function (target) {
      const pos = new THREE.Vector3(target.x, target.y || 0, target.z);
      const isBuilding = Game.BuildingManager && Game.BuildingManager.buildings.indexOf(target) !== -1;
      const isInfantry = target.spec && target.spec.cat === "infantry";
      const isAirUnit  = target.spec && target.spec.domain === "air";

      if (!isBuilding && !isInfantry) {
        if (isAirUnit) {
          Game.EffectsManager.spawnAirExplosion(pos);
        } else if (Game.MatchManager && (target === Game.MatchManager.enemyHQ || target === Game.MatchManager.playerHQ)) {
          if (Game.EffectsManager.spawnWeaponExplosion) Game.EffectsManager.spawnWeaponExplosion(pos, "bomb", false);
          else Game.EffectsManager.spawnGroundExplosion(pos);
        } else {
          Game.EffectsManager.spawnGroundExplosion(pos);
        }
      }

      const mm = Game.MatchManager;
      if (mm && target === mm.enemyHQ) {
        if (target.mesh) target.mesh.visible = false;
        Game.HudController.showToast("Nhà chính đối phương đã bị phá hủy! Hãy tiêu diệt nốt toàn bộ quân và công trình địch để chiến thắng!", false);
        this.checkVictoryDefeat();
        return;
      }
      if (mm && target === mm.playerHQ) {
        if (target.mesh) target.mesh.visible = false;
        Game.HudController.showToast("Nhà chính của bạn đã bị phá hủy!", true);
        this.checkVictoryDefeat();
        return;
      }

      if (Game.BuildingManager && Game.BuildingManager.buildings.indexOf(target) !== -1) {
        Game.BuildingManager.destroyBuilding(target);
        this.checkVictoryDefeat();
        return;
      }

      Game.UnitManager.destroyUnit(target, true);
      this.checkVictoryDefeat();
    },

    update: function (simDt) {
      if (this.matchEnded) return;
      const units = Game.UnitManager.units;

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.hp <= 0 || u.spec.atk <= 0) continue;

        if (u.fireTimer > 0) {
          u.fireTimer = Math.max(0, u.fireTimer - simDt);
        }

        let target = u.attackTarget;
        // Giữ nguyên mục tiêu đang khóa cho đến khi chết hoặc không thể nhắm nữa (KHÔNG xóa mất khi máy bay đang cất cánh/bay tới!)
        if (target && (target.hp <= 0 || !this.canUnitTarget(u, target))) {
          u.attackTarget = null;
          target = null;
        }
        if (target && u.spec.domain === "air" && (u.ammo <= 0 || u.airState === "returning" || u.airState === "landing" || u.airState === "resupplying")) {
          u.attackTarget = null;
          target = null;
        }

        if (target) {
          const dist = Math.hypot(target.x - u.x, target.z - u.z);
          const effRange = (u.spec.range || 35) + (target.radius || 0);
          const canSeeTarget = (u.faction !== "player") || !Game.FogOfWar || Game.FogOfWar.isVisible(target.x, target.z);

          if (dist <= effRange && canSeeTarget && this.canUnitHitTarget(u, target)) {
            if (u.spec.domain !== "air") {
              u.path = [];
              u.moveTarget = null;
              u.status = "Đang giao tranh";
            } else if (u.airState === "en_route") {
              u.airState = "on_mission";
            }
            if (u.fireTimer <= 0) {
              this.performAttack(u, target);
              u.fireTimer = u.spec.fireRate || 1.5;
            }
          } else if (u.spec.domain !== "air" && u.spec.spd > 0 && !u.moveTarget) {
            // Tản đội hình theo vòng cung quanh mục tiêu dựa theo ID đơn vị để không dồn chồng lên nhau (G9-CP2)
            const baseAngle = Math.atan2(u.z - target.z, u.x - target.x);
            const spreadOffset = (((u.id % 7) - 3) * 0.28);
            const standDist = Math.max((target.radius || 8) + 12, Math.min(effRange * 0.78, dist * 0.75));
            const aimX = target.x + Math.cos(baseAngle + spreadOffset) * standDist;
            const aimZ = target.z + Math.sin(baseAngle + spreadOffset) * standDist;
            const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, aimX, aimZ) ||
                         Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, target.x, target.z);
            if (path) {
              u.path = path;
              u.moveTarget = path[0];
              u.status = "Đang áp sát mục tiêu";
            }
          }
        } else {
          // Tự động phát hiện và giao chiến ngay khi gặp địch trong tầm bắn (cả khi đang di chuyển)
          const autoTarget = this.findNearestEnemyInRange(u);
          if (autoTarget) {
            if (u.spec.domain !== "air") {
              u.attackTarget = autoTarget;
              u.path = [];
              u.moveTarget = null;
              u.status = "Đang giao tranh";
            } else if (u.airState === "en_route") {
              u.airState = "on_mission";
            }
            if (u.fireTimer <= 0) {
              this.performAttack(u, autoTarget);
              u.fireTimer = u.spec.fireRate || 1.5;
            }
          } else if (u.spec.domain !== "air" && !u.moveTarget) {
            // Khi đang đứng yên mà thấy địch trong tầm nhìn -> chủ động áp sát đánh (cả quân ta lẫn AI địch)
            const spotted = this.findNearestOpponentInVision(u);
            if (spotted) {
              u.attackTarget = spotted;
            }
          }
        }
      }
    }
  };

  Game.CombatManager = CombatManager;
})(window);
