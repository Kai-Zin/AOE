(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const EconomyManager = {
    resources: {
      money: 0,
      oil: 0
    },
    caps: {
      money: 50000,
      oil: 25000
    },
    incomePerSec: 8,

    init: function () {
      this.reset();
    },

    reset: function () {
      const ECO = Game.CONFIG.ECONOMY;
      this.resources.money = ECO.START_MONEY;
      this.resources.oil = ECO.START_OIL;
      this.caps.money = ECO.MAX_MONEY;
      this.caps.oil = ECO.MAX_OIL;
      this.incomePerSec = ECO.HQ_PASSIVE_MONEY_PER_SEC;
      this.notifyHUD();
    },

    // Tính tổng thu nhập Tiền/giây từ Nhà chính + tất cả Kho hậu cần đã hoàn thành
    recalcIncome: function () {
      let rate = 0;
      if (Game.MatchManager && Game.MatchManager.playerHQ && Game.MatchManager.playerHQ.hp > 0) {
        const incMult = (Game.NationSystem && Game.NationSystem.getIncomeMult) ? Game.NationSystem.getIncomeMult("player") : 1.0;
        rate += Math.round(Game.CONFIG.ECONOMY.HQ_PASSIVE_MONEY_PER_SEC * incMult);
      }
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.faction === "player" && b.state === "completed" && b.spec.incomePerSec) {
            rate += b.spec.incomePerSec;
          }
        }
      }
      this.incomePerSec = rate;
      return rate;
    },

    update: function (simDt) {
      const rate = this.recalcIncome();
      if (rate > 0) {
        this.addResource("money", rate * simDt);
      }
    },

    // Khi Công binh hoặc Xe chở dầu giao Dầu về Nhà chính -> cộng Dầu VÀ thưởng Tiền
    onOilDelivered: function (oilAmount) {
      if (oilAmount <= 0) return;
      this.addResource("oil", oilAmount);
      const moneyBonus = oilAmount * (Game.CONFIG.ECONOMY.OIL_TO_MONEY_BONUS || 1.5);
      this.addResource("money", moneyBonus);
      if (Game.SoundManager && Game.SoundManager.playOilDelivered) Game.SoundManager.playOilDelivered();
    },

    // Tính lại sức chứa kho động từ mức gốc + tổng storageBonus của các công trình ĐÃ HOÀN THÀNH của người chơi
    // Đảm bảo KHÔNG BAO GIỜ cộng trùng khi tải lại game hoặc trừ nhầm khi phá kho địch
    recalcCaps: function () {
      const ECO = Game.CONFIG.ECONOMY;
      let maxMoney = ECO.MAX_MONEY;
      let maxOil = ECO.MAX_OIL;

      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.faction === "player" && b.hp > 0 && b.state === "completed" && b.spec && b.spec.storageBonus) {
            maxMoney += b.spec.storageBonus.money || 0;
            maxOil += b.spec.storageBonus.oil || 0;
          }
        }
      }

      this.caps.money = maxMoney;
      this.caps.oil = maxOil;
      if (this.resources.money > this.caps.money) this.resources.money = this.caps.money;
      if (this.resources.oil > this.caps.oil) this.resources.oil = this.caps.oil;
      return this.caps;
    },

    addStorageBonus: function () {
      this.recalcCaps();
      this.recalcIncome();
      this.notifyHUD();
    },

    removeStorageBonus: function () {
      this.recalcCaps();
      this.recalcIncome();
      this.notifyHUD();
    },

    addResource: function (type, amount) {
      if (!this.resources.hasOwnProperty(type)) return 0;
      const val = Math.max(0, amount);
      if (val <= 0) return 0;

      const before = this.resources[type];
      const cap = this.caps[type];
      const after = Math.min(cap, before + val);
      this.resources[type] = after;

      if (Math.floor(after) !== Math.floor(before)) {
        this.notifyHUD();
      }
      return after - before;
    },

    canAfford: function (costs) {
      if (!costs) return true;
      for (const key in costs) {
        if (costs.hasOwnProperty(key) && this.resources.hasOwnProperty(key)) {
          if ((this.resources[key] || 0) < costs[key]) return false;
        }
      }
      return true;
    },

    spendResources: function (costs) {
      if (!this.canAfford(costs)) return false;
      for (const key in costs) {
        if (costs.hasOwnProperty(key) && this.resources.hasOwnProperty(key)) {
          this.resources[key] = Math.max(0, this.resources[key] - costs[key]);
        }
      }
      this.notifyHUD();
      return true;
    },

    getAmount: function (type) {
      return Math.floor(this.resources[type] || 0);
    },

    getCap: function (type) {
      return Math.floor(this.caps[type] || 0);
    },

    notifyHUD: function () {
      if (Game.HudController && Game.HudController.updateResourceBar) {
        Game.HudController.updateResourceBar();
      }
    }
  };

  Game.EconomyManager = EconomyManager;
})(window);
