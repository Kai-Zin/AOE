(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const MenuController = {
    isDebug: false,
    inMainMenu: true,
    elMainMenu: null,
    elGuideModal: null,
    elPauseOverlay: null,
    elResultOverlay: null,

    init: function () {
      // Kiểm tra tham số ?debug=1 trên URL
      const params = new URLSearchParams(window.location.search || "");
      this.isDebug = params.get("debug") === "1";
      Game.IS_DEBUG = this.isDebug;

      this.elMainMenu = document.getElementById("main-menu-overlay");
      this.elGuideModal = document.getElementById("guide-modal");
      this.elPauseOverlay = document.getElementById("pause-overlay");
      this.elResultOverlay = document.getElementById("result-overlay");

      this.applyDebugVisibility();
      this.bindEvents();

      // Mở Menu chính khi vừa vào game và tạm dừng mô phỏng cho tới khi bấm Bắt đầu
      this.showMainMenu();
    },

    applyDebugVisibility: function () {
      const btnEnemy = document.getElementById("btn-debug-enemy");
      const btnTruck = document.getElementById("btn-debug-truck");

      if (!this.isDebug) {
        if (btnEnemy) btnEnemy.classList.add("hidden");
        if (btnTruck) btnTruck.classList.add("hidden");

        // Ẩn các tab đặt quân miễn phí trong chế độ chơi thường (chỉ giữ tab Xây dựng)
        document.querySelectorAll(".dock-tab").forEach(tab => {
          if (tab.dataset.cat !== "build") {
            tab.classList.add("hidden");
          }
        });
      }
    },

    bindEvents: function () {
      // Nút trên Menu chính
      const btnStart = document.getElementById("btn-menu-start");
      const btnGuide = document.getElementById("btn-menu-guide");
      if (btnStart) {
        btnStart.addEventListener("click", () => {
          this.hideAllOverlays();
          this.inMainMenu = false;
          Game.MatchManager.startNewMatch();
          this.setPaused(false);
        });
      }
      if (btnGuide) {
        btnGuide.addEventListener("click", () => this.showGuide());
      }

      // Nút đóng Hướng dẫn
      const btnCloseGuide = document.getElementById("btn-close-guide");
      if (btnCloseGuide) {
        btnCloseGuide.addEventListener("click", () => {
          if (this.elGuideModal) this.elGuideModal.classList.add("hidden");
        });
      }

      // Nút mở Menu Tạm dừng trên thanh công cụ
      const btnOpenPause = document.getElementById("btn-open-menu");
      if (btnOpenPause) {
        btnOpenPause.addEventListener("click", () => this.showPauseMenu());
      }

      // Các nút trong Menu Tạm dừng
      const btnResume = document.getElementById("btn-pause-resume");
      const btnPauseGuide = document.getElementById("btn-pause-guide");
      const btnPauseRestart = document.getElementById("btn-pause-restart");
      const btnPauseMain = document.getElementById("btn-pause-main");

      if (btnResume) {
        btnResume.addEventListener("click", () => {
          this.hideAllOverlays();
          this.setPaused(false);
        });
      }
      if (btnPauseGuide) {
        btnPauseGuide.addEventListener("click", () => this.showGuide());
      }
      if (btnPauseRestart) {
        btnPauseRestart.addEventListener("click", () => {
          this.hideAllOverlays();
          Game.MatchManager.startNewMatch();
          this.setPaused(false);
        });
      }
      if (btnPauseMain) {
        btnPauseMain.addEventListener("click", () => this.showMainMenu());
      }

      // Các nút trên màn hình Thắng / Thua
      const btnResultReplay = document.getElementById("btn-result-replay");
      const btnResultMain = document.getElementById("btn-result-main");
      if (btnResultReplay) {
        btnResultReplay.addEventListener("click", () => {
          this.hideAllOverlays();
          Game.MatchManager.startNewMatch();
          this.setPaused(false);
        });
      }
      if (btnResultMain) {
        btnResultMain.addEventListener("click", () => this.showMainMenu());
      }
    },

    setPaused: function (paused) {
      Game.SimState.paused = paused;
      const btnPause = document.getElementById("btn-pause");
      if (btnPause) {
        btnPause.textContent = paused ? "Tiếp tục" : "Tạm dừng";
        btnPause.classList.toggle("paused", paused);
      }
    },

    hideAllOverlays: function () {
      if (this.elMainMenu) this.elMainMenu.classList.add("hidden");
      if (this.elGuideModal) this.elGuideModal.classList.add("hidden");
      if (this.elPauseOverlay) this.elPauseOverlay.classList.add("hidden");
      if (this.elResultOverlay) this.elResultOverlay.classList.add("hidden");
    },

    showMainMenu: function () {
      this.hideAllOverlays();
      this.inMainMenu = true;
      this.setPaused(true);
      if (this.elMainMenu) this.elMainMenu.classList.remove("hidden");
    },

    showGuide: function () {
      if (this.elGuideModal) this.elGuideModal.classList.remove("hidden");
    },

    showPauseMenu: function () {
      if (this.inMainMenu) return;
      this.setPaused(true);
      if (this.elPauseOverlay) this.elPauseOverlay.classList.remove("hidden");
    },

    showResult: function (isVictory) {
      this.hideAllOverlays();
      this.setPaused(true);
      if (!this.elResultOverlay) return;

      const title = document.getElementById("result-title");
      const desc = document.getElementById("result-desc");
      const stats = document.getElementById("result-stats");

      if (title) {
        title.textContent = isVictory ? "CHIẾN THẮNG!" : "THẤT BẠI!";
        title.className = "overlay-title " + (isVictory ? "victory-text" : "defeat-text");
      }
      if (desc) {
        desc.textContent = isVictory
          ? "Toàn bộ quân và công trình đối phương đã bị tiêu diệt hoàn toàn!"
          : "Toàn bộ quân và công trình của bạn đã bị tiêu diệt.";
      }
      if (stats) {
        const sec = Math.floor(Game.SimState.elapsedTime || 0);
        const m = String(Math.floor(sec / 60)).padStart(2, "0");
        const s = String(sec % 60).padStart(2, "0");
        const playerUnits = Game.UnitManager
          ? Game.UnitManager.units.filter(u => u.faction === "player").length
          : 0;
        const money = Game.EconomyManager ? Game.EconomyManager.getAmount("money") : 0;
        const oil = Game.EconomyManager ? Game.EconomyManager.getAmount("oil") : 0;
        stats.textContent = "Thời gian: " + m + ":" + s + " • Quân còn lại: " + playerUnits + " • Tiền: " + money + " • Dầu: " + oil;
      }

      this.elResultOverlay.classList.remove("hidden");
    }
  };

  Game.MenuController = MenuController;
})(window);
