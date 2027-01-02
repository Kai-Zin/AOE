(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const SquadManager = {
    GROUPS: [
      { id: "infantry",    label: "Bộ binh",          types: ["infantry", "recon"] },
      { id: "tank",        label: "Xe tăng",          types: ["tank", "amphibious"] },
      { id: "air",         label: "Không quân",       types: ["fighter_jet", "helicopter"] },
      { id: "missile",     label: "Tên lửa",          types: ["icbm", "missile_launcher"] }
    ],
    activeGroupIds: {},
    container: null,
    refreshTimer: 0,
    mobileExpanded: false,

    init: function () {
      this.activeGroupIds = {};
      this.container = document.getElementById("squad-bar");
      this.renderBar();
      this.bindKeyboard();
    },

    setMobileExpanded: function (expanded) {
      this.mobileExpanded = !!expanded;
      if (this.container) {
        this.container.classList.toggle("mobile-expanded", this.mobileExpanded);
      }
    },

    reset: function () {
      this.activeGroupIds = {};
      this.setMobileExpanded(false);
      this.renderBar();
    },

    bindKeyboard: function () {
      window.addEventListener("keydown", (e) => {
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
        const match = /^Digit([1-4])$/.exec(e.code);
        if (!match) return;
        const idx = parseInt(match[1], 10) - 1;
        if (this.GROUPS[idx]) {
          this.toggleGroupSelection(this.GROUPS[idx].id, e.shiftKey || e.ctrlKey);
        }
      });
    },

    getUnitsInGroup: function (groupId) {
      const grp = this.GROUPS.find(g => g.id === groupId);
      if (!grp || !Game.UnitManager) return [];
      return Game.UnitManager.units.filter(
        u => u.faction === "player" && u.hp > 0 && grp.types.indexOf(u.typeId) !== -1
      );
    },

    // Phân loại trạng thái nhóm: ready (Sẵn sàng), mission (Đang làm nhiệm vụ), resupply (Đang tiếp tế / nạp đạn)
    getGroupStatusSummary: function (units) {
      let ready = 0, mission = 0, resupply = 0;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.typeId === "fighter_jet" || u.typeId === "helicopter") {
          if (u.airState === "resupplying" || u.airState === "returning" || u.airState === "landing") {
            resupply++;
          } else if (u.airState === "taking_off" || u.airState === "en_route" || u.airState === "on_mission") {
            mission++;
          } else {
            ready++;
          }
        } else if (u.typeId === "icbm") {
          if (u.icbmState === "empty" || u.icbmState === "returning" || u.icbmState === "reloading") {
            resupply++;
          } else if (u.icbmState === "erecting" || u.icbmState === "firing" || u.moveTarget || u.attackTarget) {
            mission++;
          } else {
            ready++;
          }
        } else {
          if (u.moveTarget || u.attackTarget) mission++;
          else ready++;
        }
      }
      return { ready: ready, mission: mission, resupply: resupply };
    },

    onUnitRemoved: function () {
      this.syncActiveFlagsFromSelection();
      this.renderBar();
    },

    onUnitAdded: function () {
      this.renderBar();
    },

    syncActiveFlagsFromSelection: function () {
      const sel = Game.UnitManager ? Game.UnitManager.selectedUnits : [];
      this.activeGroupIds = {};
      if (sel.length === 0) return;

      for (let i = 0; i < this.GROUPS.length; i++) {
        const g = this.GROUPS[i];
        const members = this.getUnitsInGroup(g.id);
        if (members.length > 0 && members.every(m => sel.indexOf(m) !== -1)) {
          this.activeGroupIds[g.id] = true;
        }
      }
    },

    // Nhấn vào nhóm để chọn/bỏ chọn toàn bộ đơn vị nhóm đó (hỗ trợ chọn nhiều nhóm cùng lúc)
    toggleGroupSelection: function (groupId) {
      const members = this.getUnitsInGroup(groupId);
      if (members.length === 0) {
        if (Game.HudController) {
          const grp = this.GROUPS.find(g => g.id === groupId);
          Game.HudController.showToast("Chưa có đơn vị nào trong nhóm " + (grp ? grp.label : "") + ".", true);
        }
        return;
      }

      const currentSel = Game.UnitManager.selectedUnits.slice();
      const isCurrentlyActive = !!this.activeGroupIds[groupId];

      let nextSel;
      if (isCurrentlyActive) {
        // Bỏ chọn nhóm này, giữ lại các nhóm khác đang chọn
        nextSel = currentSel.filter(u => members.indexOf(u) === -1);
        delete this.activeGroupIds[groupId];
      } else {
        // Thêm toàn bộ đơn vị nhóm này vào danh sách chọn hiện tại (chọn nhiều nhóm cùng lúc)
        nextSel = currentSel.slice();
        for (let i = 0; i < members.length; i++) {
          if (nextSel.indexOf(members[i]) === -1) nextSel.push(members[i]);
        }
        this.activeGroupIds[groupId] = true;
      }

      Game.UnitManager.setSelection(nextSel, null, null, null, !isCurrentlyActive);
      this.renderBar();
    },

    tick: function (dt) {
      this.refreshTimer += dt;
      if (this.refreshTimer >= 0.45) {
        this.refreshTimer = 0;
        this.syncActiveFlagsFromSelection();
        this.renderBar();
      }
    },

    renderBar: function () {
      if (!this.container) return;
      this.container.innerHTML = "";
      const isMobile = Game.HudController && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice();
      const hasSel = Game.UnitManager && Game.UnitManager.selectedUnits && Game.UnitManager.selectedUnits.length > 0;

      if (isMobile) {
        let totalCombat = 0;
        for (let k = 0; k < this.GROUPS.length; k++) {
          totalCombat += this.getUnitsInGroup(this.GROUPS[k].id).length;
        }
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "squad-btn squad-toggle-btn" + (hasSel ? " has-active-sel" : "");
        toggleBtn.textContent = this.mobileExpanded ? "Thu gọn ▾" : ("Quân (" + totalCombat + ")");
        toggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const opening = !this.mobileExpanded;
          if (opening && Game.HudController && Game.HudController.openMobileHudPanel) {
            Game.HudController.openMobileHudPanel("squad");
          }
          this.setMobileExpanded(opening);
          if (Game.SoundManager && Game.SoundManager.playHudToggle) Game.SoundManager.playHudToggle(opening);
          this.renderBar();
        });
        this.container.appendChild(toggleBtn);
      }

      for (let i = 0; i < this.GROUPS.length; i++) {
        const g = this.GROUPS[i];
        const members = this.getUnitsInGroup(g.id);
        const st = this.getGroupStatusSummary(members);
        const isActive = !!this.activeGroupIds[g.id] && members.length > 0;

        let statusTag = "";
        let statusClass = "st-empty";
        if (members.length > 0) {
          if (st.resupply === members.length) {
            statusTag = "Tiếp tế";
            statusClass = "st-resupply";
          } else if (st.mission > 0) {
            statusTag = "Nhiệm vụ";
            statusClass = "st-mission";
          } else {
            statusTag = "Sẵn sàng";
            statusClass = "st-ready";
          }
        }

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "squad-btn auto-group-btn" +
          (members.length > 0 ? " has-units" : "") +
          (isActive ? " group-selected" : "");

        btn.innerHTML =
          '<span class="grp-name">' + g.label + ' <b>(' + members.length + ')</b></span>' +
          (statusTag ? '<span class="grp-status ' + statusClass + '">' + statusTag + '</span>' : '');

        btn.title = g.label + ": " + members.length + " đơn vị (Sẵn sàng: " + st.ready + ", Nhiệm vụ: " + st.mission + ", Tiếp tế: " + st.resupply + ")";
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleGroupSelection(g.id);
        });
        this.container.appendChild(btn);
      }

      // Nút HỦY CHỌN (G6.8): chỉ bỏ chọn toàn bộ đơn vị/nhóm, không hủy lệnh di chuyển hay chiến đấu
      const btnClear = document.createElement("button");
      btnClear.type = "button";
      btnClear.id = "btn-clear-selection";
      btnClear.className = "squad-btn clear-sel-btn" + (hasSel ? " has-sel" : "");
      btnClear.textContent = (isMobile && !this.mobileExpanded && hasSel) ? ("✕ (" + Game.UnitManager.selectedUnits.length + ")") : "Hủy chọn";
      btnClear.title = "Bỏ chọn toàn bộ đơn vị & nhóm quân (không dừng di chuyển/chiến đấu)";
      btnClear.addEventListener("click", (e) => {
        e.stopPropagation();
        if (Game.UnitManager) {
          Game.UnitManager.clearSelectionOnly();
        }
      });
      this.container.appendChild(btnClear);
    }
  };

  Game.SquadManager = SquadManager;
})(window);
