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

    canUnitHitTarget: function (attacker, target) {
      if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return false;
      if (attacker.faction === target.faction) return false;
      if (attacker.spec.atk <= 0) return false;

      const isAirTarget = target.spec && target.spec.domain === "air";
      if (isAirTarget && !attacker.spec.canHitAir) return false;
      if (!isAirTarget && !attacker.spec.canHitGround) return false;

      return true;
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
      const dx = target.x - attacker.x;
      const dz = target.z - attacker.z;
      attacker.mesh.rotation.y = Math.atan2(dx, dz);
      attacker.mesh.updateMatrixWorld(true);

      const forward = new THREE.Vector3(dx, (target.y || 0) - attacker.y, dz).normalize();
      const anim = attacker.mesh.userData.anim || {};
      const act = attacker.spec.action || "fire_infantry";

      if (act === "fire_infantry" || act === "fire_cannon") {
        const heavy = act === "fire_cannon";
        const anchors = anim.muzzleAnchors || [];
        if (anchors.length > 0) {
          const wp = new THREE.Vector3();
          anchors[0].getWorldPosition(wp);
          Game.EffectsManager.spawnMuzzleFlash(wp, forward, heavy);
        } else {
          Game.EffectsManager.spawnMuzzleFlash(new THREE.Vector3(attacker.x, attacker.y + 1.8, attacker.z), forward, heavy);
        }
        if (heavy) Game.SoundManager.playCannonFire();
        else Game.SoundManager.playRifleFire();
      } else if (act === "drop_bomb") {
        Game.EffectsManager.dropBomb(new THREE.Vector3(attacker.x, attacker.y - 1.0, attacker.z), forward);
        Game.SoundManager.playBombDrop();
      } else if (act === "missile" || act === "intercept" || act === "icbm") {
        const lp = new THREE.Vector3(attacker.x, attacker.y + 3.2, attacker.z);
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        Game.EffectsManager.launchMissile(lp, act === "icbm", act === "intercept");
        if (act === "icbm") Game.SoundManager.playICBMLaunch();
        else Game.SoundManager.playMissileLaunch();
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

    applyDamage: function (target, dmg) {
      if (!target || target.hp <= 0) return;
      target.hp = Math.max(0, target.hp - dmg);

      if (target.hpBarFill) {
        const ratio = Math.max(0.01, target.hp / target.maxHp);
        target.hpBarGroup.visible = target.hp < target.maxHp;
        target.hpBarFill.scale.x = ratio;
        target.hpBarFill.position.x = -(1 - ratio) * 2.6;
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
        if (Game.MenuController) Game.MenuController.showResult(true);
        return;
      }

      const playerHQAlive = mm.playerHQ && mm.playerHQ.hp > 0;
      const playerBldsAlive = bm.buildings.some(b => b.faction === "player" && b.hp > 0);
      const playerUnitsAlive = um.units.some(u => u.faction === "player" && u.hp > 0);

      if (!playerHQAlive && !playerBldsAlive && !playerUnitsAlive) {
        this.matchEnded = true;
        Game.HudController.showToast("THẤT BẠI! Toàn bộ quân và công trình của bạn đã bị tiêu diệt!", true);
        if (Game.MenuController) Game.MenuController.showResult(false);
      }
    },

    handleDestruction: function (target) {
      const pos = new THREE.Vector3(target.x, target.y || 0, target.z);
      Game.EffectsManager.spawnGroundExplosion(pos);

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

      Game.UnitManager.destroyUnit(target);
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
        if (target && (target.hp <= 0 || !this.canUnitHitTarget(u, target))) {
          u.attackTarget = null;
          target = null;
        }

        if (target) {
          const dist = Math.hypot(target.x - u.x, target.z - u.z);
          const effRange = (u.spec.range || 35) + (target.radius || 0);

          if (dist <= effRange) {
            u.path = [];
            u.moveTarget = null;
            u.status = "Đang giao tranh";
            if (u.fireTimer <= 0) {
              this.performAttack(u, target);
              u.fireTimer = u.spec.fireRate || 1.5;
            }
          } else if (u.spec.spd > 0 && !u.moveTarget) {
            const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, target.x, target.z);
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
            // Khóa mục tiêu và dừng lại giao chiến thay vì đi lướt qua chịu trận
            u.attackTarget = autoTarget;
            u.path = [];
            u.moveTarget = null;
            u.status = "Đang giao tranh";
            if (u.fireTimer <= 0) {
              this.performAttack(u, autoTarget);
              u.fireTimer = u.spec.fireRate || 1.5;
            }
          } else if (!u.moveTarget) {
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
