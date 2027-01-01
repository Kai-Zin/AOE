(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const SquadManager = {
    MAX_SQUADS: 9,
    squads: {},       // { 1: [unit, ...], ..., 9: [...] }
    assignMode: false,
    lastSelectSlot: 0,
    lastSelectTime: 0,
    container: null,

    init: function () {
      this.squads = {};
      for (let i = 1; i <= this.MAX_SQUADS; i++) {
        this.squads[i] = [];
      }
      this.assignMode = false;
      this.container = document.getElementById("squad-bar");
      this.renderBar();
      this.bindKeyboard();
    },

    reset: function () {
      for (let i = 1; i <= this.MAX_SQUADS; i++) {
        this.squads[i] = [];
      }
      this.assignMode = false;
      this.renderBar();
    },

    bindKeyboard: function () {
      window.addEventListener("keydown", (e) => {
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
        const match = /^Digit([1-9])$/.exec(e.code);
        if (!match) return;
        const slot = parseInt(match[1], 10);
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          this.assignSelectedToSquad(slot);
        } else {
          this.selectSquad(slot);
        }
      });
    },

    cleanupSquad: function (slot) {
      const list = this.squads[slot];
      if (!list) return [];
      const alive = [];
      const allUnits = Game.UnitManager ? Game.UnitManager.units : [];
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (u && u.hp > 0 && allUnits.indexOf(u) !== -1) {
          alive.push(u);
        }
      }
      this.squads[slot] = alive;
      return alive;
    },

    onUnitRemoved: function (unit) {
      if (!unit) return;
      let changed = false;
      for (let i = 1; i <= this.MAX_SQUADS; i++) {
        const idx = this.squads[i].indexOf(unit);
        if (idx !== -1) {
          this.squads[i].splice(idx, 1);
          changed = true;
        }
      }
      if (changed) this.renderBar();
    },

    toggleAssignMode: function () {
      const sel = Game.UnitManager ? Game.UnitManager.selectedUnits : [];
      if (!this.assignMode && sel.length === 0) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Hãy chọn lính hoặc phương tiện trước rồi bấm Lập đội!", true);
        return;
      }
      this.assignMode = !this.assignMode;
      this.renderBar();
      if (this.assignMode) {
        Game.HudController.showToast("Chọn số từ 1 đến 9 để lưu " + sel.length + " đơn vị vào tổ đội.", false);
      }
    },

    assignSelectedToSquad: function (slot) {
      const sel = Game.UnitManager ? Game.UnitManager.selectedUnits : [];
      if (sel.length === 0) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Chưa chọn đơn vị nào để gán vào Đội " + slot + ".", true);
        this.assignMode = false;
        this.renderBar();
        return;
      }
      this.squads[slot] = sel.slice();
      this.assignMode = false;
      Game.SoundManager.playPlace("infantry");
      Game.HudController.showToast("Đã lập Đội " + slot + " (" + sel.length + " đơn vị).", false);
      this.renderBar();
    },

    selectSquad: function (slot) {
      const members = this.cleanupSquad(slot);
      if (members.length === 0) {
        Game.HudController.showToast("Đội " + slot + " đang trống. Chọn quân rồi bấm Lập đội → " + slot + ".", true);
        this.renderBar();
        return;
      }

      Game.UnitManager.setSelection(members.slice(), null, null, null);
      this.renderBar();

      // Bấm đúp vào cùng 1 đội trong vòng 0.6s -> nhảy camera tới trung tâm đội
      const now = performance.now();
      if (this.lastSelectSlot === slot && (now - this.lastSelectTime) < 600) {
        let sx = 0, sz = 0;
        for (let i = 0; i < members.length; i++) {
          sx += members[i].x;
          sz += members[i].z;
        }
        Game.CameraController.jumpTo(sx / members.length, sz / members.length);
      } else {
        Game.HudController.showToast("Đã chọn Đội " + slot + " (" + members.length + " đơn vị). Click vị trí để hành quân/đánh.", false);
      }
      this.lastSelectSlot = slot;
      this.lastSelectTime = now;
    },

    renderBar: function () {
      if (!this.container) return;
      this.container.innerHTML = "";

      // Nút Lập đội (dành cho cả điện thoại và PC)
      const btnAssign = document.createElement("button");
      btnAssign.type = "button";
      btnAssign.className = "squad-btn squad-assign-btn" + (this.assignMode ? " active" : "");
      btnAssign.textContent = this.assignMode ? "Chọn số..." : "Lập đội";
      btnAssign.title = "Chọn quân rồi bấm Lập đội → chọn số 1-9 (PC có thể nhấn Ctrl + 1..9)";
      btnAssign.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleAssignMode();
      });
      this.container.appendChild(btnAssign);

      for (let i = 1; i <= this.MAX_SQUADS; i++) {
        const members = this.cleanupSquad(i);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "squad-btn" +
          (members.length > 0 ? " has-units" : "") +
          (this.assignMode ? " assign-target" : "");
        btn.textContent = members.length > 0 ? (i + " (" + members.length + ")") : String(i);
        btn.title = members.length > 0
          ? ("Đội " + i + ": " + members.length + " đơn vị (Bấm đúp để nhảy camera)")
          : ("Đội " + i + " (Trống)");

        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.assignMode) {
            this.assignSelectedToSquad(i);
          } else {
            this.selectSquad(i);
          }
        });
        this.container.appendChild(btn);
      }
    }
  };

  Game.SquadManager = SquadManager;
})(window);
