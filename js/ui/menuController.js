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
    elNationOverlay: null,
    editingFaction: "player",

    init: function () {
      // Kiểm tra tham số ?debug=1 trên URL
      const params = new URLSearchParams(window.location.search || "");
      this.isDebug = params.get("debug") === "1";
      Game.IS_DEBUG = this.isDebug;

      this.elMainMenu = document.getElementById("main-menu-overlay");
      this.elGuideModal = document.getElementById("guide-modal");
      this.elPauseOverlay = document.getElementById("pause-overlay");
      this.elResultOverlay = document.getElementById("result-overlay");
      this.elNationOverlay = document.getElementById("nation-select-overlay");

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
      const btnContinue = document.getElementById("btn-menu-continue");
      const btnStart = document.getElementById("btn-menu-start");
      const btnGuide = document.getElementById("btn-menu-guide");
      // Bộ chọn bản đồ DESERT FRONT / Thung Lũng Sông Xanh (G8)
      document.querySelectorAll(".map-choice-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(".map-choice-btn").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          const chosen = btn.dataset.map || "desert_front";
          if (Game.SimState.mapId !== chosen) {
            Game.SimState.mapId = chosen;
            this.applySelectedMap();
            if (this.inMainMenu && Game.MatchManager && Game.MatchManager.startNewMatch) {
              Game.MatchManager.startNewMatch();
            }
          }
        });
      });

      if (btnContinue) {
        btnContinue.addEventListener("click", () => {
          const isMobile = window.innerWidth <= 960 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
          if (isMobile) this.requestFullscreenMode();
          if (Game.Engine && Game.Engine.requestWakeLock) Game.Engine.requestWakeLock();
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          if (Game.SaveManager && Game.SaveManager.loadGame()) {
            this.hideAllOverlays();
            this.inMainMenu = false;
            this.setPaused(false);
          } else {
            Game.HudController.showToast("Không tìm thấy dữ liệu trận lưu hợp lệ!", true);
          }
        });
      }
      if (btnStart) {
        btnStart.addEventListener("click", () => {
          const isMobile = window.innerWidth <= 960 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
          if (isMobile) this.requestFullscreenMode();
          if (Game.Engine && Game.Engine.requestWakeLock) Game.Engine.requestWakeLock();
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          this.showNationSelect();
        });
      }

      // Sự kiện Màn hình Chọn Quốc Gia (G16)
      const tabPlayer = document.getElementById("ns-tab-player");
      const tabEnemy = document.getElementById("ns-tab-enemy");
      const btnRandAI = document.getElementById("btn-ns-random-ai");
      const btnNsBack = document.getElementById("btn-ns-back");
      const btnNsLaunch = document.getElementById("btn-ns-launch");

      if (tabPlayer) {
        tabPlayer.addEventListener("click", () => {
          this.editingFaction = "player";
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          this.renderNationSelect();
        });
      }
      if (tabEnemy) {
        tabEnemy.addEventListener("click", () => {
          this.editingFaction = "enemy";
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          this.renderNationSelect();
        });
      }
      if (btnRandAI) {
        btnRandAI.addEventListener("click", () => {
          if (!Game.NationSystem) return;
          const all = Game.NationSystem.getAll();
          const pick = all[Math.floor(Math.random() * all.length)];
          Game.NationSystem.setFactionNation("enemy", pick.id);
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          this.renderNationSelect();
        });
      }
      if (btnNsBack) {
        btnNsBack.addEventListener("click", () => {
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          this.showMainMenu();
        });
      }
      if (btnNsLaunch) {
        btnNsLaunch.addEventListener("click", () => {
          const isMobile = window.innerWidth <= 960 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
          if (isMobile) this.requestFullscreenMode();
          if (Game.Engine && Game.Engine.requestWakeLock) Game.Engine.requestWakeLock();
          this.hideAllOverlays();
          this.inMainMenu = false;
          this.applySelectedMap();
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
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
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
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
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          Game.MatchManager.startNewMatch();
          this.setPaused(false);
        });
      }
      if (btnResultMain) {
        btnResultMain.addEventListener("click", () => this.showMainMenu());
      }
    },

    isNativeApp: function () {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    },

    isFullscreen: function () {
      if (this.isNativeApp()) return true;
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    },

    requestFullscreenMode: function () {
      try {
        if (this.isNativeApp()) {
          if (Game.Engine && Game.Engine.onResize) setTimeout(() => Game.Engine.onResize(), 120);
          return;
        }
        const el = document.documentElement;
        if (!this.isFullscreen()) {
          const req = el.requestFullscreen || el.webkitRequestFullscreen;
          if (req) {
            const p = req.call(el);
            if (p && p.catch) p.catch(() => {});
          }
        }
        if (screen.orientation && screen.orientation.lock) {
          const lp = screen.orientation.lock("landscape");
          if (lp && lp.catch) lp.catch(() => {});
        }
      } catch (e) {}
    },

    toggleFullscreenMode: function () {
      try {
        if (this.isFullscreen()) {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) {
            const p = ex.call(document);
            if (p && p.catch) p.catch(() => {});
          }
        } else {
          this.requestFullscreenMode();
        }
      } catch (e) {}
    },

    applySelectedMap: function () {
      const mapId = Game.SimState.mapId || "desert_front";
      const elMapName = document.getElementById("hud-map-name");
      if (elMapName) {
        elMapName.textContent = mapId === "desert_front"
          ? "DESERT FRONT — Sa Mạc"
          : (mapId === "frozen_front" ? "MẶT TRẬN TUYẾT — Chiến Hào" : "Thung Lũng Sông Xanh");
      }
      if (Game.TerrainBuilder && Game.TerrainBuilder.rebuildForMap) Game.TerrainBuilder.rebuildForMap();
      if (Game.PropsBuilder && Game.PropsBuilder.rebuildForMap) Game.PropsBuilder.rebuildForMap();
      if (Game.FogOfWar && Game.FogOfWar.rebuildOverlayHeights) Game.FogOfWar.rebuildOverlayHeights();
      if (Game.EffectsManager && Game.EffectsManager.resetDynamicEffects) Game.EffectsManager.resetDynamicEffects();
      if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
      if (Game.Minimap && Game.Minimap.bakeBase) Game.Minimap.bakeBase();
    },

    setPaused: function (paused) {
      Game.SimState.paused = paused;
      const btnPause = document.getElementById("btn-pause");
      if (btnPause) {
        btnPause.textContent = paused ? "Tiếp tục" : "Tạm dừng";
        btnPause.classList.toggle("paused", paused);
      if (Game.SoundManager && Game.SoundManager.setAmbientActive) Game.SoundManager.setAmbientActive(!paused);
      }
    },

    hideAllOverlays: function () {
      if (this.elMainMenu) this.elMainMenu.classList.add("hidden");
      if (this.elGuideModal) this.elGuideModal.classList.add("hidden");
      if (this.elPauseOverlay) this.elPauseOverlay.classList.add("hidden");
      if (this.elResultOverlay) this.elResultOverlay.classList.add("hidden");
      if (this.elNationOverlay) this.elNationOverlay.classList.add("hidden");
    },

    showNationSelect: function () {
      this.hideAllOverlays();
      this.editingFaction = "player";
      this.setPaused(true);
      this.renderNationSelect();
      if (this.elNationOverlay) this.elNationOverlay.classList.remove("hidden");
    },

    renderNationSelect: function () {
      if (!Game.NationSystem) return;
      const NS = Game.NationSystem;
      const all = NS.getAll();
      const pId = NS.getFactionNationId("player");
      const eId = NS.getFactionNationId("enemy");
      const activeId = (this.editingFaction === "enemy") ? eId : pId;

      const tabP = document.getElementById("ns-tab-player");
      const tabE = document.getElementById("ns-tab-enemy");
      const lblP = document.getElementById("ns-tab-player-name");
      const lblE = document.getElementById("ns-tab-enemy-name");
      const warn = document.getElementById("ns-same-warn");

      if (tabP) tabP.classList.toggle("active", this.editingFaction === "player");
      if (tabE) tabE.classList.toggle("active", this.editingFaction === "enemy");
      if (lblP) lblP.textContent = NS.getNation(pId).name;
      if (lblE) lblE.textContent = NS.getNation(eId).name;
      if (warn) warn.classList.toggle("hidden", pId !== eId);

      // 1. Render danh sách 5 quốc gia bên trái
      const listEl = document.getElementById("ns-nation-list");
      if (listEl) {
        listEl.innerHTML = "";
        all.forEach(n => {
          const card = document.createElement("div");
          card.className = "ns-card" + (n.id === activeId ? " selected" : "");
          const tags =
            (n.id === pId ? '<span class="ns-role-tag p-tag">BẠN</span>' : "") +
            (n.id === eId ? '<span class="ns-role-tag e-tag">AI</span>' : "");
          card.innerHTML =
            '<div class="ns-flag-wrap">' + NS.getFlagSVG(n.id, 44, 29) + '</div>' +
            '<div class="ns-card-meta">' +
              '<div class="ns-card-name">' + n.name + ' <span style="font-size:10px;color:#9eb092;">(' + n.shortName + ')</span></div>' +
              '<div class="ns-card-sub">' + n.styleTitle + '</div>' +
              '<div class="ns-swatch-row">' +
                '<span class="ns-swatch" style="background:' + n.colors.primary + '"></span>' +
                '<span class="ns-swatch" style="background:' + n.colors.secondary + '"></span>' +
                '<span class="ns-swatch" style="background:' + n.colors.trim + '"></span>' +
              '</div>' +
            '</div>' +
            '<div class="ns-role-tags">' + tags + '</div>';

          card.addEventListener("click", () => {
            NS.setFactionNation(this.editingFaction, n.id);
            if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
            this.renderNationSelect();
          });
          listEl.appendChild(card);
        });
      }

      // 2. Render hồ sơ chi tiết quốc gia đang chọn bên phải
      const detEl = document.getElementById("ns-nation-detail");
      if (detEl) {
        const cur = NS.getNation(activeId);
        const sideBanner = (this.editingFaction === "enemy")
          ? '<span style="color:#f08a7e;font-weight:800;">Đang chọn cho AI Địch</span>'
          : '<span style="color:#78cdf5;font-weight:800;">Đang chọn cho Quân ta</span>';
        const rItems = [
          ["Bộ binh", cur.ratings.infantry],
          ["Cơ giới", cur.ratings.armor],
          ["Không quân", cur.ratings.air],
          ["Phòng không", cur.ratings.aa],
          ["Trinh sát", cur.ratings.recon],
          ["Sản xuất", cur.ratings.production]
        ];
        const barsHtml = rItems.map(it =>
          '<div class="ns-rate-row">' +
            '<span>' + it[0] + '</span>' +
            '<div class="ns-rate-track"><div class="ns-rate-fill" style="width:' + it[1] + '%;background:' + cur.colors.uiPrimary + ';"></div></div>' +
            '<b>' + it[1] + '</b>' +
          '</div>'
        ).join("");

        detEl.innerHTML =
          '<div class="ns-detail-top">' +
            '<div>' +
              '<div class="ns-detail-head">' +
                '<div class="ns-detail-flag">' + NS.getFlagSVG(cur.id, 56, 37) + '</div>' +
                '<div>' +
                  '<div class="ns-detail-title">' + cur.fullTitle + '</div>' +
                  '<div class="ns-detail-style">' + cur.styleTitle + ' • ' + sideBanner + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ns-detail-desc">' + cur.description + '</div>' +
            '</div>' +
            '<div>' + NS.getArmyArtworkSVG(cur.id) + '</div>' +
          '</div>' +
          '<div class="ns-pros-cons">' +
            '<div class="ns-pc-box"><div class="ns-pc-title pro">Ưu điểm</div><ul class="ns-pc-list">' +
              cur.pros.map(p => '<li>+ ' + p + '</li>').join("") +
            '</ul></div>' +
            '<div class="ns-pc-box"><div class="ns-pc-title con">Nhược điểm</div><ul class="ns-pc-list">' +
              cur.cons.map(c => '<li>− ' + c + '</li>').join("") +
            '</ul></div>' +
          '</div>' +
          '<div class="ns-ratings-grid">' + barsHtml + '</div>';
      }
    },

    showMainMenu: function () {
      this.hideAllOverlays();
      this.inMainMenu = true;
      this.setPaused(true);
      const btnContinue = document.getElementById("btn-menu-continue");
      if (btnContinue) {
        btnContinue.classList.toggle("hidden", !(Game.SaveManager && Game.SaveManager.hasSave()));
      }
      if (this.elMainMenu) this.elMainMenu.classList.remove("hidden");
    },

    showGuide: function () {
      if (this.elGuideModal) this.elGuideModal.classList.remove("hidden");
    },

    showPauseMenu: function () {
      if (this.inMainMenu) return;
      this.setPaused(true);
      if (Game.SaveManager && Game.SaveManager.saveGame) Game.SaveManager.saveGame();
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
        const vsStr = Game.NationSystem
          ? (Game.NationSystem.getFactionNation("player").name + " vs " + Game.NationSystem.getFactionNation("enemy").name + " • ")
          : "";
        stats.textContent = vsStr + "Thời gian: " + m + ":" + s + " • Quân còn lại: " + playerUnits + " • Tiền: " + money + " • Dầu: " + oil;
      }

      if (Game.SaveManager && Game.SaveManager.clearSave) Game.SaveManager.clearSave();
      this.elResultOverlay.classList.remove("hidden");
    }
  };

  Game.MenuController = MenuController;
})(window);
