(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const Minimap = {
    canvas: null,
    ctx: null,
    baseCanvas: null,
    dragging: false,
    commandMode: false, // Dùng cho điện thoại: chuyển giữa nhảy Camera và Ra lệnh quân trên Minimap
    modeBtn: null,

    init: function () {
      this.canvas = document.getElementById("minimap-canvas");
      this.ctx = this.canvas.getContext("2d");

      this.baseCanvas = document.createElement("canvas");
      this.baseCanvas.width = this.canvas.width;
      this.baseCanvas.height = this.canvas.height;

      this.bakeBase();
      this.injectMobileModeButton();

      // Chuột trái: nhảy camera (hoặc ra lệnh nếu bật chế độ Lệnh); Chuột phải: ra lệnh quân đi thẳng tới vị trí trên Minimap
      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      this.canvas.addEventListener("mousedown", (e) => {
        if (e.button === 2 || (e.button === 0 && this.commandMode)) {
          this.issueOrderFromClientPos(e.clientX, e.clientY);
          return;
        }
        if (e.button === 0) {
          this.dragging = true;
          this.jumpFromClientPos(e.clientX, e.clientY);
        }
      });

      window.addEventListener("mouseup", () => {
        this.dragging = false;
      });

      this.canvas.addEventListener("mousemove", (e) => {
        if (this.dragging) this.jumpFromClientPos(e.clientX, e.clientY);
      });

      // Hỗ trợ cảm ứng điện thoại trên Minimap
      this.canvas.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        if (Game.HudController && Game.HudController.collapseMobileHudPanels) Game.HudController.collapseMobileHudPanels();
        const t = e.touches[0];
        if (this.commandMode) {
          this.issueOrderFromClientPos(t.clientX, t.clientY);
        } else {
          this.dragging = true;
          this.jumpFromClientPos(t.clientX, t.clientY);
        }
      }, { passive: false });

      this.canvas.addEventListener("touchmove", (e) => {
        if (this.dragging && e.touches.length === 1) {
          e.preventDefault();
          this.jumpFromClientPos(e.touches[0].clientX, e.touches[0].clientY);
        }
      }, { passive: false });

      this.canvas.addEventListener("touchend", () => {
        this.dragging = false;
      });
    },

    // Nút chuyển nhỏ gọn trên góc Minimap để điện thoại dễ ra lệnh trên Minimap
    injectMobileModeButton: function () {
      const container = this.canvas.parentElement;
      if (!container) return;
      container.style.position = "fixed";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Cam";
      btn.title = "Bấm để chuyển chạm Minimap sang Ra lệnh di chuyển quân (PC có thể chuột phải trực tiếp)";
      btn.style.cssText =
        "position:absolute; top:-22px; left:0; z-index:35; padding:2px 6px; font-size:10px; font-weight:700;" +
        "border-radius:4px; border:1px solid rgba(180,205,155,0.5); background:rgba(30,38,28,0.9); color:#e6eadf; cursor:pointer;";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.commandMode = !this.commandMode;
        btn.textContent = this.commandMode ? "Lệnh" : "Cam";
        if (Game.SoundManager && Game.SoundManager.playUIClick) Game.SoundManager.playUIClick();
        btn.style.background = this.commandMode ? "#9a5b32" : "rgba(30,38,28,0.9)";
        if (Game.HudController) {
          Game.HudController.showToast(
            this.commandMode ? "Chạm Minimap để ra lệnh cho quân di chuyển." : "Chạm Minimap để di chuyển Camera.",
            false
          );
        }
      });
      container.appendChild(btn);
      this.modeBtn = btn;
    },

    clientToWorld: function (clientX, clientY) {
      const CONFIG = Game.CONFIG;
      const rect = this.canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const half = CONFIG.PLAYABLE_SIZE / 2;
      return {
        x: -half + nx * CONFIG.PLAYABLE_SIZE,
        z: -half + ny * CONFIG.PLAYABLE_SIZE
      };
    },

    jumpFromClientPos: function (clientX, clientY) {
      const wPos = this.clientToWorld(clientX, clientY);
      Game.CameraController.jumpTo(wPos.x, wPos.z);
    },

    issueOrderFromClientPos: function (clientX, clientY) {
      if (!Game.UnitManager || Game.UnitManager.selectedUnits.length === 0) {
        if (Game.HudController) Game.HudController.showToast("Hãy chọn quân trước khi ra lệnh trên Minimap.", true);
        return;
      }
      const wPos = this.clientToWorld(clientX, clientY);
      Game.UnitManager.issueCommandAtWorld(wPos.x, wPos.z, true);
    },

    bakeBase: function () {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;

      const w = this.baseCanvas.width;
      const h = this.baseCanvas.height;
      const ctx = this.baseCanvas.getContext("2d");
      const img = ctx.createImageData(w, h);
      const half = CONFIG.PLAYABLE_SIZE / 2;

      for (let py = 0; py < h; py++) {
        const wz = -half + (py / h) * CONFIG.PLAYABLE_SIZE;
        for (let px = 0; px < w; px++) {
          const wx = -half + (px / w) * CONFIG.PLAYABLE_SIZE;
          const elev = MapData.getTerrainHeight(wx, wz);
          const idx = (py * w + px) * 4;

          const mapId = (Game.SimState && Game.SimState.mapId) || "desert_front";
          const isDesert = mapId === "desert_front";
          const isFrozen = mapId === "frozen_front";
          let r = isDesert ? 186 : (isFrozen ? 204 : 49);
          let g = isDesert ? 156 : (isFrozen ? 215 : 60);
          let b = isDesert ? 108 : (isFrozen ? 225 : 38);
          if (MapData.isOnBridge(wx, wz)) {
            r = 128; g = 124; b = 114;
          } else if (elev < CONFIG.WATER_LEVEL + 0.15) {
            r = isDesert ? 44 : (isFrozen ? 42 : 34);
            g = isDesert ? 82 : (isFrozen ? 84 : 54);
            b = isDesert ? 86 : (isFrozen ? 108 : 60);
          } else if (MapData.getRoadDistance(wx, wz) < 5.2) {
            r = isDesert ? 122 : (isFrozen ? 96 : 66);
            g = isDesert ? 98  : (isFrozen ? 92 : 68);
            b = isDesert ? 68  : (isFrozen ? 88 : 68);
          } else if (elev > 15 || MapData.getTerrainSlope(wx, wz) > 0.40) {
            r = isDesert ? 126 : (isFrozen ? 84 : 69);
            g = isDesert ? 98  : (isFrozen ? 94 : 75);
            b = isDesert ? 68  : (isFrozen ? 106 : 77);
          } else {
            const shade = Math.max(-16, Math.min(24, elev * 1.5));
            r = Math.max(0, Math.min(255, r + shade));
            g = Math.max(0, Math.min(255, g + shade * 0.92));
            b = Math.max(0, Math.min(255, b + shade * 0.8));
          }

          img.data[idx] = r;
          img.data[idx + 1] = g;
          img.data[idx + 2] = b;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      ctx.fillStyle = "rgba(24, 38, 22, 0.72)";
      MapData.FOREST_POINTS.forEach(fp => {
        const mx = ((fp.x + half) / CONFIG.PLAYABLE_SIZE) * w;
        const my = ((fp.z + half) / CONFIG.PLAYABLE_SIZE) * h;
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      });
    },

    render: function () {
      const CONFIG = Game.CONFIG;
      const CamCtrl = Game.CameraController;
      const Fog = Game.FogOfWar;
      const MM = Game.MatchManager;

      const w = this.canvas.width;
      const h = this.canvas.height;
      const half = CONFIG.PLAYABLE_SIZE / 2;
      const toMini = (x, z) => ({
        mx: ((x + half) / CONFIG.PLAYABLE_SIZE) * w,
        my: ((z + half) / CONFIG.PLAYABLE_SIZE) * h
      });

      this.ctx.drawImage(this.baseCanvas, 0, 0);

      if (MM && MM.oilFields) {
        for (let i = 0; i < MM.oilFields.length; i++) {
          const o = MM.oilFields[i];
          if (Fog && Fog.getStateAtWorld(o.x, o.z) === 0) continue;
          const p = toMini(o.x, o.z);
          this.ctx.fillStyle = o.depleted ? "#636661" : "#e0a538";
          this.ctx.fillRect(p.mx - 2.6, p.my - 2.6, 5.2, 5.2);
        }
      }

      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.faction === "enemy" && Fog && !Fog.isVisible(b.x, b.z)) continue;
          const p = toMini(b.x, b.z);
          if (b.typeId === "rally_camp") {
            this.ctx.fillStyle = b.faction === "enemy" ? "rgba(217, 86, 69, 0.45)" : (b.state === "completed" ? "rgba(116, 214, 128, 0.42)" : "rgba(176, 214, 138, 0.35)");
            this.ctx.fillRect(p.mx - 5, p.my - 4.5, 10, 9);
            this.ctx.strokeStyle = b.faction === "enemy" ? "#f07262" : "#9af08a";
            this.ctx.lineWidth = 1.2;
            this.ctx.strokeRect(p.mx - 5, p.my - 4.5, 10, 9);
            continue;
          }
          this.ctx.fillStyle = b.faction === "enemy" ? "#d95645" : (b.state === "completed" ? "#5cb8e6" : "#8fd19e");
          this.ctx.fillRect(p.mx - 3, p.my - 3, 6, 6);
        }
      }

      if (MM && MM.playerHQ) {
        const p = toMini(MM.playerHQ.x, MM.playerHQ.z);
        this.ctx.fillStyle = "#4fa3d1";
        this.ctx.fillRect(p.mx - 4, p.my - 4, 8, 8);
      }

      if (MM && MM.enemyHQ && Fog && Fog.isVisible(MM.enemyHQ.x, MM.enemyHQ.z)) {
        const p = toMini(MM.enemyHQ.x, MM.enemyHQ.z);
        this.ctx.fillStyle = "#d95645";
        this.ctx.fillRect(p.mx - 4, p.my - 4, 8, 8);
      }

      if (Game.UnitManager && Game.UnitManager.units) {
        const units = Game.UnitManager.units;
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u.faction === "enemy" && Fog && !Fog.isVisible(u.x, u.z)) continue;
          const p = toMini(u.x, u.z);
          if (u.faction === "enemy") {
            this.ctx.fillStyle = "#e05b4a";
          } else if (u.selRing.visible) {
            this.ctx.fillStyle = "#ffffff";
          } else if (u.typeId === "oil_truck") {
            this.ctx.fillStyle = "#f0ce60";
          } else {
            this.ctx.fillStyle = "#6fd9ff";
          }
          this.ctx.fillRect(p.mx - 2, p.my - 2, 4, 4);
        }
      }

      if (Fog && Fog.canvas) {
        this.ctx.drawImage(Fog.canvas, 0, 0, w, h);
      }

      const c = toMini(CamCtrl.target.x, CamCtrl.target.z);
      const fovRad = ((CONFIG.CAMERA_FOV || 26) * Math.PI) / 180;
      const pitchRad = CONFIG.CAMERA_PITCH || (44 * Math.PI / 180);
      const halfVisH = CamCtrl.zoom * Math.tan(fovRad * 0.5);
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const worldW = halfVisH * 2 * aspect;
      const worldH = (halfVisH * 2) / Math.max(0.45, Math.sin(pitchRad));
      const boxW = Math.min(w - 6, (worldW / CONFIG.PLAYABLE_SIZE) * w);
      const boxH = Math.min(h - 6, (worldH / CONFIG.PLAYABLE_SIZE) * h);

      this.ctx.save();
      this.ctx.translate(c.mx, c.my);
      this.ctx.rotate(-(CamCtrl.yaw || 0));
      this.ctx.strokeStyle = "#ffffff";
      this.ctx.lineWidth = 1.4;
      this.ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
      this.ctx.restore();
    }
  };

  Game.Minimap = Minimap;
})(window);
