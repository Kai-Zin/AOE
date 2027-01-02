(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const HudController = {
    raycaster: null,
    mouseNDC: null,
    hoverMarker: null,
    elCoord: null,
    elElev: null,
    elType: null,
    elPass: null,
    elClock: null,
    elFps: null,
    elZoom: null,
    btnPause: null,
    activeCategory: "infantry",
    toastTimer: null,
    uiRefreshTimer: 0,
    mobileToolsOpen: false,
    mobileResExpanded: false,
    mobileInfoMini: false,

    isMobileDevice: function () {
      return window.innerWidth <= 960 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || (navigator.maxTouchPoints > 0 && window.innerWidth <= 1280);
    },

    // G9-CP3: Mở chi tiết 1 nhóm HUD trên điện thoại & tự đóng các nhóm HUD khác -> TUYỆT ĐỐI KHÔNG ĐÈ NHAU
    openMobileHudPanel: function (panelName) {
      if (!this.isMobileDevice()) return;

      const toolsDrawer = document.getElementById("mobile-tools-drawer");
      const btnTools = document.getElementById("btn-mobile-tools");
      const resBar = document.getElementById("resource-bar");
      const dock = document.getElementById("unit-dock");
      const btnToggleDock = document.getElementById("btn-toggle-dock");
      const infoPanel = document.getElementById("unit-info-panel");

      if (panelName !== "tools" && toolsDrawer) {
        this.mobileToolsOpen = false;
        toolsDrawer.classList.remove("mobile-expanded");
        if (btnTools) btnTools.classList.remove("active");
      }
      if (panelName !== "resource" && resBar) {
        this.mobileResExpanded = false;
        resBar.classList.remove("mobile-expanded");
        this.updateResourceBar();
      }
      if (panelName !== "build" && dock && !dock.classList.contains("collapsed")) {
        dock.classList.add("collapsed");
        if (btnToggleDock) btnToggleDock.textContent = "Xây";
      }
      if (panelName !== "squad" && Game.SquadManager && Game.SquadManager.setMobileExpanded) {
        Game.SquadManager.setMobileExpanded(false);
      }
      if (panelName !== "info" && infoPanel && !infoPanel.classList.contains("hidden")) {
        this.setInfoPanelMini(true);
      }
    },

    // G9-CP3: Khi chạm/click vào màn hình bản đồ 3D -> ẩn gọn mọi bảng HUD chi tiết về dạng đơn giản
    collapseMobileHudPanels: function () {
      if (!this.isMobileDevice()) return;
      const toolsDrawer = document.getElementById("mobile-tools-drawer");
      const btnTools = document.getElementById("btn-mobile-tools");
      const resBar = document.getElementById("resource-bar");
      const dock = document.getElementById("unit-dock");
      const btnToggleDock = document.getElementById("btn-toggle-dock");

      if (toolsDrawer && toolsDrawer.classList.contains("mobile-expanded")) {
        this.mobileToolsOpen = false;
        toolsDrawer.classList.remove("mobile-expanded");
        if (btnTools) btnTools.classList.remove("active");
      }
      if (resBar && resBar.classList.contains("mobile-expanded")) {
        this.mobileResExpanded = false;
        resBar.classList.remove("mobile-expanded");
        this.updateResourceBar();
      }
      if (dock && !dock.classList.contains("collapsed")) {
        dock.classList.add("collapsed");
        if (btnToggleDock) btnToggleDock.textContent = "Xây";
      }
      if (Game.SquadManager && Game.SquadManager.setMobileExpanded) {
        Game.SquadManager.setMobileExpanded(false);
      }
      this.setInfoPanelMini(true);
    },

    setInfoPanelMini: function (isMini) {
      if (!this.isMobileDevice()) return;
      this.mobileInfoMini = !!isMini;
      const panel = document.getElementById("unit-info-panel");
      const btn = document.getElementById("btn-ui-panel-toggle");
      if (panel) panel.classList.toggle("mobile-mini", this.mobileInfoMini);
      if (btn) btn.textContent = this.mobileInfoMini ? "▴" : "▾";
    },

    updateMobilePlaceBar: function (visible, name, isValid, reason) {
      const bar = document.getElementById("mobile-place-bar");
      const lbl = document.getElementById("place-bar-name");
      const btnOk = document.getElementById("btn-place-confirm");
      if (!bar) return;
      if (!visible) {
        bar.classList.add("hidden");
        return;
      }
      bar.classList.remove("hidden");
      if (lbl) {
        lbl.textContent = isValid ? name : (reason ? reason.slice(0, 28) : "Vị trí không hợp lệ");
        lbl.classList.toggle("invalid", !isValid);
      }
      if (btnOk) {
        btnOk.classList.toggle("invalid", !isValid);
        btnOk.classList.toggle("active", !!isValid);
      }
    },

    // G9-CP4: Đặt cụm nút V / X ngay cạnh mép trước công trình 3D (tự lật lên trên nếu sát đáy, luôn kẹp trong vùng an toàn)
    positionMobilePlaceBar: function (screenX, frontEdgeY, backEdgeY) {
      const bar = document.getElementById("mobile-place-bar");
      if (!bar || bar.classList.contains("hidden")) return;

      const vw = window.innerWidth || document.documentElement.clientWidth || 1;
      const vh = window.innerHeight || document.documentElement.clientHeight || 1;
      const barW = Math.max(120, bar.offsetWidth || 130);
      const barH = Math.max(66, bar.offsetHeight || 72);

      const minX = barW * 0.5 + 14;
      const maxX = Math.max(minX, vw - barW * 0.5 - 14);
      const clampedX = Math.max(minX, Math.min(maxX, screenX));

      const safeTop = 44;
      const safeBottom = vh - barH - 46;
      let targetY = frontEdgeY + 8;

      // Nếu nhà sát mép dưới màn hình thì tự lật cụm V / X lên ngay phía trên công trình cho dễ bấm
      if (targetY > safeBottom) {
        const aboveY = backEdgeY - barH - 8;
        targetY = aboveY >= safeTop ? aboveY : safeBottom;
      }
      const clampedY = Math.max(safeTop, Math.min(Math.max(safeTop, safeBottom), targetY));

      bar.style.left = Math.round(clampedX) + "px";
      bar.style.top  = Math.round(clampedY) + "px";
    },

    init: function () {
      const scene = Game.Engine.scene;

      this.raycaster = new THREE.Raycaster();
      this.mouseNDC = new THREE.Vector2();

      this.elCoord = document.getElementById("info-coord");
      this.elElev  = document.getElementById("info-elev");
      this.elType  = document.getElementById("info-type");
      this.elPass  = document.getElementById("info-pass");
      this.elClock = document.getElementById("sim-clock");
      this.elFps   = document.getElementById("fps-counter");
      this.elZoom  = document.getElementById("zoom-level");
      this.btnPause = document.getElementById("btn-pause");

      this.hoverMarker = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.35, 24),
        new THREE.MeshBasicMaterial({
          color: 0xe6f0d0,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      this.hoverMarker.rotation.x = -Math.PI / 2;
      this.hoverMarker.visible = false;
      scene.add(this.hoverMarker);

      this.bindEvents();
      this.renderUnitDock("build");
      const btnQInit = document.getElementById("btn-quality");
      if (btnQInit) {
        const qLabels = { high: "Cao", medium: "Trung bình", low: "Thấp" };
        btnQInit.textContent = "Đồ họa: " + (qLabels[Game.SimState.qualityLevel] || "Cao");
      }
      this.updateResourceBar();

      // G6.8: Trên điện thoại, mặc định thu gọn bảng xây dựng để dành tối đa diện tích cho bản đồ 3D
      if (window.innerWidth <= 960 || window.matchMedia("(pointer: coarse)").matches) {
        const dock = document.getElementById("unit-dock");
        const btnToggle = document.getElementById("btn-toggle-dock");
        if (dock && !dock.classList.contains("collapsed")) {
          dock.classList.add("collapsed");
          if (btnToggle) btnToggle.textContent = "Xây";
        }
      }
    },

    updateResourceBar: function () {
      const eco = Game.EconomyManager;
      if (!eco) return;
      const elM = document.getElementById("res-money");
      const elO = document.getElementById("res-oil");
      const elInc = document.getElementById("res-income");
      const compactMobile = this.isMobileDevice() && !this.mobileResExpanded;
      if (elM) elM.textContent = compactMobile ? String(eco.getAmount("money")) : (eco.getAmount("money") + "/" + eco.getCap("money"));
      if (elO) elO.textContent = compactMobile ? String(eco.getAmount("oil")) : (eco.getAmount("oil") + "/" + eco.getCap("oil"));
      if (elInc) elInc.textContent = "+" + eco.incomePerSec + "/s";
    },

    getUnitIconSVG: function (cat) {
      const stroke = "#c8dbb3";
      if (cat === "infantry") {
        return '<svg width="46" height="26" viewBox="0 0 46 28"><circle cx="15" cy="9" r="3.5" fill="' + stroke + '"/><path d="M10 22 L15 13 L20 22" stroke="' + stroke + '" stroke-width="2" fill="none"/><circle cx="31" cy="9" r="3.5" fill="' + stroke + '"/><path d="M26 22 L31 13 L36 22" stroke="' + stroke + '" stroke-width="2" fill="none"/></svg>';
      }
      if (cat === "logistics") {
        return '<svg width="46" height="26" viewBox="0 0 46 28"><rect x="6" y="10" width="22" height="10" rx="4" fill="#c9a86b"/><rect x="29" y="12" width="10" height="8" rx="1" fill="' + stroke + '"/></svg>';
      }
      if (cat === "armor") {
        return '<svg width="46" height="26" viewBox="0 0 46 28"><rect x="7" y="13" width="28" height="8" rx="2" fill="' + stroke + '"/><rect x="14" y="7" width="13" height="6" rx="1" fill="#8ca374"/><line x1="27" y1="10" x2="41" y2="10" stroke="' + stroke + '" stroke-width="2.4"/></svg>';
      }
      if (cat === "air") {
        return '<svg width="46" height="26" viewBox="0 0 46 28"><path d="M23 3 L27 12 L42 16 L42 19 L27 17 L26 24 L31 26 L15 26 L20 24 L19 17 L4 19 L4 16 L19 12 Z" fill="' + stroke + '"/></svg>';
      }
      if (cat === "strategic") {
        return '<svg width="46" height="26" viewBox="0 0 46 28"><rect x="5" y="18" width="32" height="6" rx="1" fill="#8ca374"/><rect x="19" y="4" width="8" height="16" rx="2" fill="' + stroke + '"/><polygon points="19,5 23,0 27,5" fill="#e07663"/></svg>';
      }
      return '<svg width="46" height="26" viewBox="0 0 46 28"><rect x="6" y="16" width="26" height="7" rx="1" fill="#8ca374"/><line x1="12" y1="17" x2="36" y2="6" stroke="' + stroke + '" stroke-width="4"/></svg>';
    },

    renderUnitDock: function (category) {
      this.activeCategory = category;
      const container = document.getElementById("dock-cards");
      container.innerHTML = "";

      // Tab Xây dựng căn cứ (G3 + G16 giá theo quốc gia) + hiển thị giới hạn Kho hậu cần (tối đa 2)
      if (category === "build") {
        const bList = Game.BUILDING_CATALOG.filter(b => b.buildable);
        bList.forEach(baseB => {
          const b = (Game.BuildingManager && Game.BuildingManager.getBuildingSpecFor)
            ? Game.BuildingManager.getBuildingSpecFor(baseB.id, "player")
            : baseB;
          const limInfo = (Game.BuildingManager && Game.BuildingManager.canBuildType)
            ? Game.BuildingManager.canBuildType(b.id, "player")
            : { ok: true, current: 0, max: null };
          const atLimit = limInfo.max !== null && !limInfo.ok;
          const card = document.createElement("div");
          card.className = "unit-card" +
            (Game.BuildingManager && Game.BuildingManager.placingTypeId === b.id ? " selected" : "") +
            (atLimit ? " at-limit" : "");
          const limTag = limInfo.max !== null ? (" • " + limInfo.current + "/" + limInfo.max) : "";
          const bIcon = b.id === "rally_camp"
            ? '<svg width="44" height="24" viewBox="0 0 44 24"><rect x="3" y="3" width="38" height="18" rx="2" fill="none" stroke="#9ec974" stroke-width="1.8" stroke-dasharray="4 2"/><polygon points="8,16 14,7 20,16" fill="#7d9468"/><rect x="24" y="10" width="12" height="6" rx="1" fill="#d4b359"/><line x1="22" y1="4" x2="22" y2="20" stroke="#a6b599" stroke-width="1"/></svg>'
            : '<svg width="44" height="24" viewBox="0 0 44 24"><rect x="6" y="8" width="32" height="14" rx="2" fill="#7d9468"/><rect x="14" y="3" width="16" height="6" rx="1" fill="#b7d49c"/></svg>';
          card.innerHTML =
            '<div class="unit-card-icon">' + bIcon + '</div>' +
            '<div class="unit-card-name">' + b.name + '</div>' +
            '<div class="unit-card-sub">' + (atLimit ? ('Tối đa ' + limInfo.current + '/' + limInfo.max) : (b.cost.money + ' Tiền' + (b.cost.oil ? ' • ' + b.cost.oil + ' Dầu' : '') + limTag)) + '</div>';
          card.addEventListener("click", (e) => {
            e.stopPropagation();
            if (Game.BuildingManager.placingTypeId === b.id) {
              Game.BuildingManager.cancelPlacement();
              card.classList.remove("selected");
            } else {
              document.querySelectorAll(".unit-card").forEach(c => c.classList.remove("selected"));
              card.classList.add("selected");
              Game.BuildingManager.startPlacement(b.id);
            }
          });
          container.appendChild(card);
        });
        return;
      }

      const list = Game.UNIT_CATALOG.filter(u => u.cat === category);
      list.forEach(u => {
        const card = document.createElement("div");
        card.className = "unit-card" + (Game.UnitManager.placingTypeId === u.id ? " selected" : "");
        card.dataset.id = u.id;
        card.innerHTML =
          '<div class="unit-card-icon">' + this.getUnitIconSVG(u.cat) + '</div>' +
          '<div class="unit-card-name">' + u.name + '</div>' +
          '<div class="unit-card-sub">Tầm nhìn ' + u.vision + 'm</div>';

        card.addEventListener("click", () => {
          if (Game.UnitManager.placingTypeId === u.id) {
            Game.UnitManager.setPlacingType(null);
            card.classList.remove("selected");
          } else {
            Game.UnitManager.setPlacingType(u.id);
            document.querySelectorAll(".unit-card").forEach(c => c.classList.remove("selected"));
            card.classList.add("selected");
            this.showToast("Click trái lên bản đồ để đặt thử: " + u.name + " (Chuột phải để hủy)", false);
          }
        });
        container.appendChild(card);
      });
    },

    clearDockSelection: function () {
      document.querySelectorAll(".unit-card").forEach(c => c.classList.remove("selected"));
    },

    refreshBuildDockIfActive: function () {
      if (this.activeCategory === "build") {
        this.renderUnitDock("build");
      }
    },

    updateNationHUD: function () {
      const badge = document.getElementById("hud-nation-badge");
      if (!badge || !Game.NationSystem) return;
      const pN = Game.NationSystem.getFactionNation("player");
      const eN = Game.NationSystem.getFactionNation("enemy");
      badge.innerHTML =
        '<span style="display:inline-flex;align-items:center;gap:4px;vertical-align:middle;">' +
        Game.NationSystem.getFlagSVG(pN.id, 18, 12) + '<b>' + pN.shortName + '</b>' +
        '<span style="opacity:0.75;">vs</span>' +
        Game.NationSystem.getFlagSVG(eN.id, 18, 12) + '<b>' + eN.shortName + '</b></span>';
    },

    updateHQBar: function () {
      const el = document.getElementById("hq-status-bar");
      const mm = Game.MatchManager;
      if (!el || !mm || !mm.playerHQ) return;
      const bm = Game.BuildingManager;
      const engCount = bm && bm.countOwnedUnits ? bm.countOwnedUnits("engineer", "player") : 0;
      const truckCount = bm && bm.countOwnedUnits ? bm.countOwnedUnits("oil_truck", "player") : 0;
      const depotCount = bm && bm.countBuildingsOfType ? bm.countBuildingsOfType("supply_depot", "player") : 0;
      const L = Game.CONFIG.LIMITS || { MAX_ENGINEERS: 5, MAX_OIL_TRUCKS: 2, MAX_SUPPLY_DEPOTS: 2 };
      el.textContent = "Nhà chính: " + mm.playerHQ.hp + "/" + mm.playerHQ.maxHp + " HP • Công binh: " + engCount + "/" + L.MAX_ENGINEERS + " • Xe dầu: " + truckCount + "/" + L.MAX_OIL_TRUCKS + " • Kho: " + depotCount + "/" + L.MAX_SUPPLY_DEPOTS;
    },

    tickLivePanel: function (dt) {
      this.uiRefreshTimer += dt;
      if (this.uiRefreshTimer < 0.25) return;
      this.uiRefreshTimer = 0;

      const um = Game.UnitManager;
      if (um.selectedUnits.length > 0 || um.selectedHQ || um.selectedOilField || um.selectedBuilding) {
        this.updateSelectionUI(um.selectedUnits, um.selectedHQ, um.selectedOilField, um.selectedBuilding);
      }
    },

    updateSelectionUI: function (selectedUnits, selectedHQ, selectedOilField, selectedBuilding) {
      const totalPlayer = Game.UnitManager.units.filter(u => u.faction === "player").length;
      const badge = document.getElementById("unit-count-badge");
      if (badge) {
        badge.textContent = "Quân ta: " + totalPlayer + " • Chọn: " + selectedUnits.length;
      }
      this.updateHQBar();

      const panel = document.getElementById("unit-info-panel");
      const btnAction = document.getElementById("btn-unit-action");
      const btnSecondary = document.getElementById("btn-unit-secondary");
      const btnDelete = document.getElementById("btn-unit-delete");
      const statsGrid = document.getElementById("ui-stats-grid");
      const extra2Row = document.getElementById("ui-extra2-row");
      const oilProgWrap = document.getElementById("ui-oil-progress");
      const oilProgBar = document.getElementById("ui-oil-progress-bar");
      const recruitSec = document.getElementById("ui-recruit-section");
      if (recruitSec) recruitSec.classList.add("hidden");
      const campSec = document.getElementById("ui-camp-section");
      if (campSec) campSec.classList.add("hidden");

      const setLabels = (l1, l2, l3, l4, e1) => {
        document.getElementById("ui-stat1-lbl").textContent = l1;
        document.getElementById("ui-stat2-lbl").textContent = l2;
        document.getElementById("ui-stat3-lbl").textContent = l3;
        document.getElementById("ui-stat4-lbl").textContent = l4;
        document.getElementById("ui-extra1-lbl").textContent = e1;
      };

      // 0. Đang chọn CÔNG TRÌNH CĂN CỨ (G3)
      if (selectedBuilding) {
        const b = selectedBuilding;
        const builders = Game.BuildingManager.getBuildersForBuilding(b.id).length;

        panel.classList.remove("hidden");
        statsGrid.style.display = "grid";
        extra2Row.classList.remove("hidden");
        if (oilProgWrap) oilProgWrap.classList.remove("hidden");
        if (oilProgBar) oilProgBar.style.width = b.progress.toFixed(1) + "%";

        setLabels("Máu (HP):", "Tiến độ:", "Công binh:", "Tầm nhìn:", "Chức năng:");

        document.getElementById("ui-unit-name").textContent = b.name;
        document.getElementById("ui-unit-cat").textContent = b.state === "completed" ? "Đã hoàn thành" : "Đang xây dựng";
        document.getElementById("ui-unit-hp").textContent = b.hp + "/" + b.maxHp;
        document.getElementById("ui-unit-atk").textContent = Math.floor(b.progress) + "%";
        document.getElementById("ui-unit-def").textContent = builders;
        document.getElementById("ui-unit-spd").textContent = b.spec.vision + "m";
        document.getElementById("ui-unit-move").textContent = b.spec.role;
        document.getElementById("ui-extra2-lbl").textContent = "Tuyển quân:";
        if (b.typeId === "rally_camp" && Game.RallyCampManager) {
          const st = Game.RallyCampManager.getCampStats(b);
          const occPct = st.totalCap > 0 ? Math.min(100, (st.totalOccupied / st.totalCap) * 100) : 0;
          if (b.state === "completed" && oilProgBar) {
            oilProgBar.style.width = occPct.toFixed(1) + "%";
          }
          document.getElementById("ui-unit-cat").textContent = b.state === "completed"
            ? ("Sức chứa " + st.totalOccupied + "/" + st.totalCap)
            : "Đang xây dựng";
          if (b.state === "completed") {
            setLabels("Máu (HP):", "Sức chứa:", "Đang đóng:", "Đang về:", "Khu quy hoạch:");
            document.getElementById("ui-unit-hp").textContent = b.hp + "/" + b.maxHp;
            document.getElementById("ui-unit-atk").textContent = st.totalOccupied + "/" + st.totalCap;
            document.getElementById("ui-unit-def").textContent = String(st.stationedCount);
            document.getElementById("ui-unit-spd").textContent = String(st.inboundCount);
            document.getElementById("ui-unit-move").textContent = "4 phân khu (Bộ binh • Xe • Không quân • Đặc biệt)";
          }
          document.getElementById("ui-extra2-lbl").textContent = "Thống kê phân khu:";
          document.getElementById("ui-extra2-val").textContent =
            "BB " + st.byZone.infantry.occupied + "/" + st.byZone.infantry.cap +
            " • Xe " + st.byZone.vehicle.occupied + "/" + st.byZone.vehicle.cap +
            " • KQ " + st.byZone.air.occupied + "/" + st.byZone.air.cap +
            " • ĐB " + st.byZone.special.occupied + "/" + st.byZone.special.cap;
          if (b.state === "completed") this.renderCampPanel(b, st);
        } else if (b.typeId === "airfield" && b.jetSlots && b.heliSlots) {
          const jUsed = b.jetSlots.filter(x => x !== null).length;
          const hUsed = b.heliSlots.filter(x => x !== null).length;
          document.getElementById("ui-extra2-lbl").textContent = "Sức chứa sân bay:";
          document.getElementById("ui-extra2-val").textContent = "Tiêm kích " + jUsed + "/5 • Trực thăng " + hUsed + "/5";
        } else {
          document.getElementById("ui-extra2-val").textContent = (b.spec.recruits && b.spec.recruits.length > 0) ? b.spec.recruits.length + " loại quân" : "Hỗ trợ căn cứ";
        }
        if (b.state === "completed" && b.typeId !== "rally_camp") this.renderRecruitButtons(b);
        document.getElementById("ui-unit-status").textContent = b.status;

        btnAction.classList.add("hidden");
        if (b.state !== "completed") {
          btnSecondary.classList.remove("hidden");
          btnSecondary.textContent = "Hủy (Hoàn 75%)";
          btnDelete.classList.add("hidden");
        } else {
          btnSecondary.classList.add("hidden");
          btnDelete.classList.remove("hidden");
        }
        return;
      }

      // 1. Đang chọn MỎ DẦU (G2.1: đầy đủ trữ lượng, sản lượng thực tế/s, kho chờ, thanh tiến độ)
      if (selectedOilField) {
        const f = selectedOilField;
        const engs = Game.LogisticsManager.getAssignedEngineers(f.id).length;
        const trucks = Game.LogisticsManager.getAssignedTrucks(f.id).length;
        const pct = Math.max(0, Math.min(100, (f.remaining / f.totalReserve) * 100));

        panel.classList.remove("hidden");
        statsGrid.style.display = "grid";
        extra2Row.classList.remove("hidden");
        if (oilProgWrap) oilProgWrap.classList.remove("hidden");
        if (oilProgBar) oilProgBar.style.width = pct.toFixed(1) + "%";

        setLabels("Còn lại:", "Đã khai thác:", "Kho chờ:", "Sản lượng:", "Nhân lực mỏ:");

        document.getElementById("ui-unit-name").textContent = f.name;
        document.getElementById("ui-unit-cat").textContent = "Tối đa " + f.maxRate + "/s";
        document.getElementById("ui-unit-hp").textContent = Math.floor(f.remaining) + "/" + f.totalReserve;
        document.getElementById("ui-unit-atk").textContent = Math.floor(f.extracted);
        document.getElementById("ui-unit-def").textContent = Math.floor(f.waitingOil) + "/" + Game.CONFIG.ECONOMY.OIL_FIELD_MAX_WAITING;
        document.getElementById("ui-unit-spd").textContent = f.currentRate.toFixed(1) + "/s";
        document.getElementById("ui-unit-move").textContent = engs + " Công binh • " + trucks + " Xe dầu";
        document.getElementById("ui-extra2-lbl").textContent = "Chế độ vận chuyển:";
        document.getElementById("ui-extra2-val").textContent = trucks > 0 ? "Tự động (Xe chở dầu)" : "Thủ công (Công binh)";
        document.getElementById("ui-unit-status").textContent = f.status;

        btnAction.classList.add("hidden");
        btnSecondary.classList.add("hidden");
        btnDelete.classList.add("hidden");
        return;
      }

      if (oilProgWrap) oilProgWrap.classList.add("hidden");

      // 2. Đang chọn NHÀ CHÍNH
      if (selectedHQ) {
        panel.classList.remove("hidden");
        statsGrid.style.display = "grid";
        extra2Row.classList.add("hidden");
        setLabels("Máu (HP):", "Sức mạnh:", "Phòng thủ:", "Tốc độ:", "Di chuyển / Tầm nhìn:");

        document.getElementById("ui-unit-name").textContent = selectedHQ.name;
        document.getElementById("ui-unit-cat").textContent = "Công trình chính";
        document.getElementById("ui-unit-hp").textContent = selectedHQ.hp + "/" + selectedHQ.maxHp;
        document.getElementById("ui-unit-atk").textContent = "0";
        document.getElementById("ui-unit-def").textContent = "100";
        document.getElementById("ui-unit-spd").textContent = "0";
        document.getElementById("ui-unit-move").textContent = "Cố định • " + Game.CONFIG.RTS.HQ_VISION_RADIUS + "m";
        document.getElementById("ui-unit-status").textContent = "Tiếp nhận tài nguyên (+8 Tiền/s)";
        this.renderRecruitButtons(selectedHQ);

        btnAction.classList.add("hidden");
        btnSecondary.classList.add("hidden");
        btnDelete.classList.add("hidden");
        return;
      }

      if (!selectedUnits || selectedUnits.length === 0) {
        panel.classList.add("hidden");
        return;
      }

      panel.classList.remove("hidden");
      btnDelete.classList.remove("hidden");
      setLabels("Máu (HP):", "Sức mạnh:", "Phòng thủ:", "Tốc độ:", "Di chuyển / Tầm nhìn:");

      // 3. Đang chọn 1 ĐƠN VỊ
      if (selectedUnits.length === 1) {
        const unit = selectedUnits[0];
        statsGrid.style.display = "grid";
        document.getElementById("ui-unit-name").textContent = unit.spec.name;
        const uNat = Game.NationSystem ? Game.NationSystem.getNation(unit.nationId || Game.NationSystem.getFactionNationId(unit.faction)) : null;
        document.getElementById("ui-unit-cat").textContent = (uNat ? (uNat.shortName + " • ") : "") + (Game.UNIT_CATEGORIES[unit.spec.cat] || unit.spec.cat);
        document.getElementById("ui-unit-hp").textContent = unit.hp + "/" + unit.maxHp;
        document.getElementById("ui-unit-atk").textContent = unit.spec.atk;
        document.getElementById("ui-unit-def").textContent = unit.spec.def;
        document.getElementById("ui-unit-spd").textContent = unit.spec.spd;
        document.getElementById("ui-unit-move").textContent = (Game.MOVE_CLASS_LABELS[unit.spec.moveClass] || "") + " • " + unit.spec.vision + "m";
        const fMod = (Game.NationSystem && Game.NationSystem.getForestModifiers) ? Game.NationSystem.getForestModifiers(unit) : null;
        document.getElementById("ui-unit-status").textContent = (fMod && fMod.inForest) ? (unit.status + " • Lợi thế rừng") : unit.status;

        if (unit.typeId === "engineer") {
          const field = Game.LogisticsManager.getOilFieldById(unit.assignedOilFieldId);
          extra2Row.classList.remove("hidden");
          document.getElementById("ui-extra2-lbl").textContent = "Dầu mang / Mỏ:";
          document.getElementById("ui-extra2-val").textContent =
            Math.floor(unit.carryingOil) + "/" + Game.CONFIG.ECONOMY.ENGINEER_CARRY_CAPACITY +
            " • " + (field ? field.name : "Chưa có");

          btnAction.classList.remove("hidden");
          btnAction.textContent = "Khai thác dầu";
          if (unit.assignedOilFieldId) {
            btnSecondary.classList.remove("hidden");
            btnSecondary.textContent = "Hủy nhiệm vụ";
          } else {
            btnSecondary.classList.add("hidden");
          }
          return;
        }

        if (unit.typeId === "oil_truck") {
          const field = Game.LogisticsManager.getOilFieldById(unit.assignedOilFieldId);
          extra2Row.classList.remove("hidden");
          document.getElementById("ui-extra2-lbl").textContent = "Dầu chở / Tuyến:";
          document.getElementById("ui-extra2-val").textContent =
            Math.floor(unit.carryingOil) + "/" + Game.CONFIG.ECONOMY.TRUCK_CARRY_CAPACITY +
            " • " + (field ? field.name : "Chưa phân công");

          btnAction.classList.remove("hidden");
          btnAction.textContent = field ? "Đổi tuyến" : "Phân công tuyến";
          if (field) {
            btnSecondary.classList.remove("hidden");
            btnSecondary.textContent = "Hủy tuyến";
          } else {
            btnSecondary.classList.add("hidden");
          }
          return;
        }

        if (unit.spec.domain === "air") {
          extra2Row.classList.remove("hidden");
          document.getElementById("ui-extra2-lbl").textContent = "Đạn / Nhiệm vụ:";
          document.getElementById("ui-extra2-val").textContent = unit.ammo + "/" + unit.maxAmmo + (unit.airState === "on_mission" ? (" • " + Math.max(0, unit.missionTimer).toFixed(0) + "s") : "");
        } else if (unit.typeId === "icbm") {
          extra2Row.classList.remove("hidden");
          document.getElementById("ui-extra2-lbl").textContent = "Tên lửa:";
          document.getElementById("ui-extra2-val").textContent = unit.ammo + "/" + unit.maxAmmo + " quả";
        } else if (unit.typeId === "fixed_aa") {
          extra2Row.classList.remove("hidden");
          document.getElementById("ui-extra2-lbl").textContent = "Phạm vi PK:";
          document.getElementById("ui-extra2-val").textContent = unit.spec.range + "m";
        } else {
          extra2Row.classList.add("hidden");
        }
        btnSecondary.classList.add("hidden");
        if (unit.spec.action) {
          btnAction.classList.remove("hidden");
          const act = unit.spec.action;
          if (act === "icbm") btnAction.textContent = "Phóng ICBM";
          else if (act === "drop_bomb") btnAction.textContent = "Thả bom";
          else if (act === "intercept") btnAction.textContent = "Đánh chặn";
          else if (act === "missile") btnAction.textContent = "Phóng tên lửa";
          else btnAction.textContent = "Bắn thử";
        } else {
          btnAction.classList.add("hidden");
        }
      } else {
        statsGrid.style.display = "none";
        extra2Row.classList.add("hidden");
        btnAction.classList.add("hidden");
        btnSecondary.classList.add("hidden");
        document.getElementById("ui-unit-name").textContent = "Đội hình (" + selectedUnits.length + " đơn vị)";
        document.getElementById("ui-unit-cat").textContent = "Nhóm quân";
        document.getElementById("ui-unit-move").textContent = "Chuột phải vào đất/mỏ để ra lệnh";
        document.getElementById("ui-unit-status").textContent = "Sẵn sàng nhận lệnh";
      }
    },

    // Hiển thị các nút tuyển quân khi chọn Nhà chính hoặc Công trình đã hoàn thành (G4)
    renderRecruitButtons: function (structure) {
      const sec = document.getElementById("ui-recruit-section");
      const grid = document.getElementById("ui-recruit-grid");
      const qInfo = document.getElementById("ui-recruit-queue");
      if (!sec || !grid || !structure || !structure.spec || !structure.spec.recruits || structure.spec.recruits.length === 0) {
        if (sec) sec.classList.add("hidden");
        return;
      }

      sec.classList.remove("hidden");
      grid.innerHTML = "";

      structure.spec.recruits.forEach(uid => {
        const uspec = (Game.BuildingManager && Game.BuildingManager.getUnitSpecFor)
          ? Game.BuildingManager.getUnitSpecFor(uid, structure.faction || "player")
          : Game.getUnitSpec(uid);
        if (!uspec) return;
        const limInfo = (Game.BuildingManager && Game.BuildingManager.canRecruitUnitType)
          ? Game.BuildingManager.canRecruitUnitType(uid, structure.faction || "player")
          : { ok: true, total: 0, max: null };
        const atLimit = limInfo.max !== null && !limInfo.ok;
        const limBadge = limInfo.max !== null ? (' (' + limInfo.total + '/' + limInfo.max + ')') : '';
        const btn = document.createElement("button");
        btn.className = "recruit-btn" + (atLimit ? " at-limit" : "");
        btn.innerHTML =
          '<span>+ ' + uspec.name + limBadge + '</span>' +
          '<span class="recruit-cost">' + (atLimit ? 'Đã tối đa' : (uspec.cost.money + 'T' + (uspec.cost.oil ? ' • ' + uspec.cost.oil + 'D' : ''))) + '</span>';
        btn.addEventListener("click", () => {
          Game.BuildingManager.recruitUnit(structure, uid);
        });
        grid.appendChild(btn);
      });

      if (qInfo) {
        if (structure.queue && structure.queue.length > 0) {
          const cur = structure.queue[0];
          qInfo.textContent = "Đang tuyển: " + cur.name + " (" + Math.max(0, structure.trainTimer).toFixed(1) + "s) • Hàng đợi: " + structure.queue.length;
        } else {
          qInfo.textContent = "";
        }
      }
    },

    // G15: Hiển thị bảng điều khiển Trại tập trung quân (thống kê 4 binh chủng, chọn từng nhóm, chọn tất cả & điều quân ra trại)
    renderCampPanel: function (camp, stats) {
      const sec = document.getElementById("ui-camp-section");
      const summary = document.getElementById("ui-camp-summary");
      const grid = document.getElementById("ui-camp-zones");
      if (!sec || !grid || !camp || !Game.RallyCampManager) return;

      const st = stats || Game.RallyCampManager.getCampStats(camp);
      sec.classList.remove("hidden");

      if (summary) {
        summary.textContent =
          "Đang đóng: " + st.stationedCount +
          " • Đang về: " + st.inboundCount +
          " • Sức chứa: " + st.totalOccupied + "/" + st.totalCap;
      }

      const sig = camp.id + "|" +
        st.byZone.infantry.stationed + "," + st.byZone.infantry.inbound + "|" +
        st.byZone.vehicle.stationed  + "," + st.byZone.vehicle.inbound  + "|" +
        st.byZone.air.stationed      + "," + st.byZone.air.inbound      + "|" +
        st.byZone.special.stationed  + "," + st.byZone.special.inbound;
      if (this._lastCampPanelSig === sig && grid.children.length === 4) return;
      this._lastCampPanelSig = sig;

      const zones = [
        { key: "infantry", label: "Bộ binh" },
        { key: "vehicle",  label: "Xe cơ giới" },
        { key: "air",      label: "Không quân" },
        { key: "special",  label: "Đặc biệt" }
      ];

      grid.innerHTML = "";
      zones.forEach(z => {
        const zs = st.byZone[z.key];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "camp-zone-btn" + (zs.stationed > 0 ? " has-troops" : "");
        const inTag = zs.inbound > 0 ? (" (+" + zs.inbound + ")") : "";
        btn.innerHTML =
          '<span>' + z.label + '</span>' +
          '<span class="camp-zone-count">' + zs.stationed + '/' + zs.cap + inTag + '</span>';
        btn.title = "Chọn toàn bộ " + z.label + " đang đóng trong " + camp.name;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          Game.RallyCampManager.selectUnitsInCamp(camp, z.key);
        });
        grid.appendChild(btn);
      });
    },

    showToast: function (msg, isError) {
      const el = document.getElementById("toast-message");
      el.textContent = msg;
      el.className = "toast-message show" + (isError ? " error" : "");
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        el.classList.remove("show");
      }, 2800);
    },

    bindEvents: function () {
      const SimState = Game.SimState;
      const speedButtons = document.querySelectorAll(".speed-btn");
      const btnFocusHQ = document.getElementById("btn-focus-hq");
      const btnQuality = document.getElementById("btn-quality");
      const btnSound = document.getElementById("btn-sound");
      const btnNewMatch = document.getElementById("btn-new-match");
      const btnDebugTruck = document.getElementById("btn-debug-truck");
      // G9-CP3: Sự kiện Mobile Compact / Expanded HUD (Bấm HUD hiện chi tiết, chạm map tự ẩn đơn giản)
      const btnMobileMenu = document.getElementById("btn-mobile-menu");
      if (btnMobileMenu) {
        btnMobileMenu.addEventListener("click", () => {
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          if (Game.MenuController) Game.MenuController.showPauseMenu();
        });
      }

      const btnMobileTools = document.getElementById("btn-mobile-tools");
      const toolsDrawer = document.getElementById("mobile-tools-drawer");
      if (btnMobileTools && toolsDrawer) {
        btnMobileTools.addEventListener("click", (e) => {
          e.stopPropagation();
          const opening = !toolsDrawer.classList.contains("mobile-expanded");
          if (opening) {
            this.openMobileHudPanel("tools");
            this.mobileToolsOpen = true;
            toolsDrawer.classList.add("mobile-expanded");
            btnMobileTools.classList.add("active");
          } else {
            this.mobileToolsOpen = false;
            toolsDrawer.classList.remove("mobile-expanded");
            btnMobileTools.classList.remove("active");
          }
          if (Game.SoundManager && Game.SoundManager.playHudToggle) Game.SoundManager.playHudToggle(opening);
        });
      }

      const resBar = document.getElementById("resource-bar");
      if (resBar) {
        resBar.addEventListener("click", (e) => {
          if (!this.isMobileDevice()) return;
          e.stopPropagation();
          const opening = !this.mobileResExpanded;
          if (opening) this.openMobileHudPanel("resource");
          this.mobileResExpanded = opening;
          resBar.classList.toggle("mobile-expanded", opening);
          this.updateResourceBar();
          if (Game.SoundManager && Game.SoundManager.playHudToggle) Game.SoundManager.playHudToggle(opening);
        });
      }

      const uiHeader = document.getElementById("ui-panel-header");
      if (uiHeader) {
        uiHeader.addEventListener("click", (e) => {
          if (!this.isMobileDevice()) return;
          e.stopPropagation();
          const opening = this.mobileInfoMini;
          if (opening) this.openMobileHudPanel("info");
          this.setInfoPanelMini(!opening);
          if (Game.SoundManager && Game.SoundManager.playHudToggle) Game.SoundManager.playHudToggle(opening);
        });
      }

      const placeBar = document.getElementById("mobile-place-bar");
      if (placeBar) {
        ["touchstart", "touchmove", "mousedown"].forEach(evtName => {
          placeBar.addEventListener(evtName, (e) => e.stopPropagation(), { passive: true });
        });
      }
      const btnPlaceConfirm = document.getElementById("btn-place-confirm");
      const btnPlaceCancel = document.getElementById("btn-place-cancel");
      let lastPlaceBtnTap = 0;
      const runConfirmPlace = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - lastPlaceBtnTap < 260) return;
        lastPlaceBtnTap = now;
        if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
          Game.BuildingManager.confirmPlacement(Game.BuildingManager.ghostPos.x, Game.BuildingManager.ghostPos.z);
        }
      };
      const runCancelPlace = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - lastPlaceBtnTap < 260) return;
        lastPlaceBtnTap = now;
        if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
        if (Game.BuildingManager) Game.BuildingManager.cancelPlacement();
        if (Game.UnitManager) Game.UnitManager.cancelSpecialModes();
        this.clearDockSelection();
      };
      if (btnPlaceConfirm) {
        btnPlaceConfirm.addEventListener("touchend", runConfirmPlace, { passive: false });
        btnPlaceConfirm.addEventListener("click", runConfirmPlace);
      }
      if (btnPlaceCancel) {
        btnPlaceCancel.addEventListener("touchend", runCancelPlace, { passive: false });
        btnPlaceCancel.addEventListener("click", runCancelPlace);
      }

      const btnFullscreen = document.getElementById("btn-fullscreen");
      if (btnFullscreen) {
        const syncFsLabel = () => {
          const active = Game.MenuController && Game.MenuController.isFullscreen();
          btnFullscreen.textContent = active ? "Thoát full" : "Toàn màn";
          btnFullscreen.classList.toggle("active", !!active);
        };
        btnFullscreen.addEventListener("click", () => {
          if (Game.MenuController && Game.MenuController.toggleFullscreenMode) {
            Game.MenuController.toggleFullscreenMode();
          }
          setTimeout(syncFsLabel, 120);
        });
        document.addEventListener("fullscreenchange", syncFsLabel);
        document.addEventListener("webkitfullscreenchange", syncFsLabel);
      }

      const btnDragMode = document.getElementById("btn-drag-mode");
      if (btnDragMode) {
        btnDragMode.addEventListener("click", () => {
          SimState.boxSelectMode = !SimState.boxSelectMode;
          btnDragMode.textContent = SimState.boxSelectMode ? "Chế độ: Quét chọn" : "Chế độ: Kéo map";
          btnDragMode.classList.toggle("active", SimState.boxSelectMode);
          if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
          if (this.isMobileDevice() && SimState.boxSelectMode) {
            this.collapseMobileHudPanels();
            this.showToast("Kéo ngón tay để khoanh chọn nhiều quân (sẽ tự về Kéo map sau khi chọn).", false);
          }
        });
      }

      this.btnPause.addEventListener("click", () => this.togglePause());

      speedButtons.forEach(btn => {
        btn.addEventListener("click", () => {
          SimState.speed = parseFloat(btn.dataset.speed);
          speedButtons.forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          if (SimState.paused) this.togglePause();
        });
      });

      if (btnNewMatch) {
        btnNewMatch.addEventListener("click", () => {
          if (Game.MenuController && Game.MenuController.showNationSelect) Game.MenuController.showNationSelect();
          else Game.MatchManager.startNewMatch();
        });
      }

      if (btnFocusHQ) {
        btnFocusHQ.addEventListener("click", () => Game.CameraController.reset());
      }

      const btnDebugEnemy = document.getElementById("btn-debug-enemy");
      if (btnDebugEnemy) {
        btnDebugEnemy.addEventListener("click", () => {
          const cx = Game.CameraController.target.x;
          const cz = Game.CameraController.target.z;
          Game.UnitManager.spawnUnit("infantry", cx - 10, cz - 10, "enemy", true);
          Game.UnitManager.spawnUnit("tank", cx + 10, cz - 10, "enemy", true);
          Game.UnitManager.spawnUnit("helicopter", cx, cz - 18, "enemy", true);
          Game.FogOfWar.update(999);
          this.showToast("Đã tạo 3 đơn vị địch gần tâm màn hình để test chiến đấu!", false);
        });
      }

      if (btnDebugTruck) {
        btnDebugTruck.addEventListener("click", () => {
          const hq = Game.MatchManager.playerHQ;
          if (!hq) return;
          const angle = Math.random() * Math.PI * 2;
          const tx = hq.x + Math.cos(angle) * 20;
          const tz = hq.z + Math.sin(angle) * 20;
          Game.UnitManager.spawnUnit("oil_truck", tx, tz, "player", false);
        });
      }

      const syncSoundBtn = () => {
        const en = !!(Game.SoundManager && Game.SoundManager.enabled);
        btnSound.textContent = "Âm thanh: " + (en ? "Bật" : "Tắt");
        btnSound.classList.toggle("active", en);
      };
      syncSoundBtn();

      btnSound.addEventListener("click", () => {
        const next = !Game.SoundManager.enabled;
        Game.SoundManager.setEnabled(next);
        syncSoundBtn();
      });

      // G11: Liên kết thanh trượt điều chỉnh âm lượng tổng & từng nhóm âm thanh trong Menu Tạm dừng
      ["master", "combat", "vehicles", "ambient", "ui"].forEach(grp => {
        const slider = document.getElementById("vol-" + grp);
        const valEl = document.getElementById("vol-" + grp + "-val");
        if (!slider || !Game.SoundManager || !Game.SoundManager.volumes) return;
        const initPct = Math.round((Game.SoundManager.volumes[grp] || 0) * 100);
        slider.value = String(initPct);
        if (valEl) valEl.textContent = initPct + "%";
        slider.addEventListener("input", () => {
          const pct = Math.max(0, Math.min(100, parseInt(slider.value, 10) || 0));
          if (valEl) valEl.textContent = pct + "%";
          Game.SoundManager.setGroupVolume(grp, pct / 100);
        });
      });

      btnQuality.addEventListener("click", () => {
        const order = ["high", "medium", "low"];
        const labels = { high: "Cao", medium: "Trung bình", low: "Thấp" };
        const idx = (order.indexOf(SimState.qualityLevel || "high") + 1) % order.length;
        const next = order[idx];
        btnQuality.textContent = "Đồ họa: " + labels[next];
        Game.Engine.setQuality(next);
      });

      document.querySelectorAll(".dock-tab").forEach(tab => {
        tab.addEventListener("click", () => {
          document.querySelectorAll(".dock-tab").forEach(t => t.classList.remove("active"));
          tab.classList.add("active");
          this.renderUnitDock(tab.dataset.cat);
        });
      });

      document.getElementById("btn-cancel-place").addEventListener("click", () => {
        Game.UnitManager.cancelSpecialModes();
        if (Game.BuildingManager) Game.BuildingManager.cancelPlacement();
        this.clearDockSelection();
      });

      const btnToggleDock = document.getElementById("btn-toggle-dock");
      btnToggleDock.addEventListener("click", (e) => {
        e.stopPropagation();
        const dock = document.getElementById("unit-dock");
        const willOpen = dock.classList.contains("collapsed");
        if (willOpen && this.isMobileDevice()) {
          this.openMobileHudPanel("build");
        }
        const collapsed = dock.classList.toggle("collapsed");
        btnToggleDock.textContent = collapsed ? (this.isMobileDevice() ? "Xây" : "Mở bảng xây") : "Thu gọn";
        if (Game.SoundManager && Game.SoundManager.playHudToggle) Game.SoundManager.playHudToggle(!collapsed);
      });

      document.getElementById("btn-unit-zoom").addEventListener("click", () => Game.UnitManager.zoomToSelected());
      document.getElementById("btn-unit-action").addEventListener("click", () => Game.UnitManager.triggerSelectedAction());
      document.getElementById("btn-unit-secondary").addEventListener("click", () => {
        if (Game.UnitManager.selectedBuilding) {
          Game.BuildingManager.cancelBuilding(Game.UnitManager.selectedBuilding);
        } else {
          Game.UnitManager.triggerSecondaryAction();
        }
      });
      document.getElementById("btn-unit-delete").addEventListener("click", () => Game.UnitManager.deleteSelectedUnits());

      const btnCampSelectAll = document.getElementById("btn-camp-select-all");
      if (btnCampSelectAll) {
        btnCampSelectAll.addEventListener("click", (e) => {
          e.stopPropagation();
          const b = Game.UnitManager && Game.UnitManager.selectedBuilding;
          if (b && b.typeId === "rally_camp" && Game.RallyCampManager) {
            Game.RallyCampManager.selectUnitsInCamp(b, null);
          }
        });
      }
      const btnCampDeployAll = document.getElementById("btn-camp-deploy-all");
      if (btnCampDeployAll) {
        btnCampDeployAll.addEventListener("click", (e) => {
          e.stopPropagation();
          const b = Game.UnitManager && Game.UnitManager.selectedBuilding;
          if (b && b.typeId === "rally_camp" && Game.RallyCampManager) {
            Game.RallyCampManager.deployUnitsOutOfCamp(b, null);
          }
        });
      }

      window.addEventListener("keydown", (e) => {
        if (e.code === "Space") {
          e.preventDefault();
          this.togglePause();
        } else if (e.code === "Escape") {
          Game.UnitManager.cancelSpecialModes();
          if (Game.BuildingManager) Game.BuildingManager.cancelPlacement();
          this.clearDockSelection();
        }
      });

      window.addEventListener("mousemove", (e) => {
        this.updateTerrainHover(e.clientX, e.clientY);
      });
    },

    togglePause: function () {
      const SimState = Game.SimState;
      SimState.paused = !SimState.paused;
      this.btnPause.textContent = SimState.paused ? "Tiếp tục" : "Tạm dừng";
      this.btnPause.classList.toggle("paused", SimState.paused);
      if (Game.SoundManager && Game.SoundManager.setAmbientActive) Game.SoundManager.setAmbientActive(!SimState.paused);
    },

    updateTerrainHover: function (clientX, clientY) {
      const terrainMesh = Game.TerrainBuilder.terrainMesh;
      if (!terrainMesh) return;

      this.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
      this.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.mouseNDC, Game.Engine.camera);

      const hits = this.raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        const info = Game.MapData.inspectTerrain(p.x, p.z);

        this.hoverMarker.visible = !Game.UnitManager.placingTypeId && !(Game.BuildingManager && Game.BuildingManager.placingTypeId);
        this.hoverMarker.position.set(
          p.x,
          Math.max(info.elev, Game.CONFIG.WATER_LEVEL) + 0.25,
          p.z
        );

        this.elCoord.textContent = Math.round(p.x) + ", " + Math.round(p.z);
        this.elElev.textContent = info.elev.toFixed(1) + " m";
        this.elType.textContent = info.type;

        if (info.passable === "ok") {
          this.elPass.textContent = "Hợp lệ";
          this.elPass.className = "info-val status-ok";
          this.hoverMarker.material.color.setHex(0x9ee08b);
        } else if (info.passable === "slow") {
          this.elPass.textContent = "Chậm (Địa hình khó)";
          this.elPass.className = "info-val status-slow";
          this.hoverMarker.material.color.setHex(0xe6be63);
        } else {
          this.elPass.textContent = "Không thể di chuyển";
          this.elPass.className = "info-val status-block";
          this.hoverMarker.material.color.setHex(0xe67363);
        }
      }
    },

    updateClock: function (elapsedSec) {
      const m = Math.floor(elapsedSec / 60);
      const s = Math.floor(elapsedSec % 60);
      const txtClock = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
      this.elClock.textContent = txtClock;
      const mobClock = document.getElementById("mobile-sim-clock");
      if (mobClock) mobClock.textContent = txtClock;
    },

    updateFps: function (fps) {
      this.elFps.textContent = fps + " FPS";
    },

    updateZoomLabel: function (zoomPct) {
      this.elZoom.textContent = "Zoom: " + zoomPct + "%";
    }
  };

  Game.HudController = HudController;
})(window);
