(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const CameraController = {
    target: null,
    desiredTarget: null,
    zoom: 125,
    desiredZoom: 125,
    isDragging: false,
    touchMode: null, // 'pan' | 'pinch' | null
    lastX: 0,
    lastY: 0,
    keys: {},
    touchPinchDist: 0,
    lastTouchTime: 0,

    init: function () {
      const CONFIG = Game.CONFIG;
      const canvas = Game.Engine.canvas;

      this.target = new THREE.Vector3(0, 0, 80);
      this.desiredTarget = new THREE.Vector3(0, 0, 80);
      this.zoom = CONFIG.DEFAULT_ZOOM;
      this.desiredZoom = CONFIG.DEFAULT_ZOOM;
      this.keys = {};

      // Chuột PC: Kéo bản đồ bằng chuột trái (khi ở chế độ Kéo map) hoặc chuột phải/giữa
      canvas.addEventListener("mousedown", (e) => {
        if (performance.now() - this.lastTouchTime < 600) return;
        const isBoxMode = Game.SimState.boxSelectMode || e.shiftKey;
        const isPlacing = (Game.UnitManager && (Game.UnitManager.placingTypeId || Game.UnitManager.assignRouteMode)) ||
                          (Game.BuildingManager && Game.BuildingManager.placingTypeId);

        if ((e.button === 0 && !isBoxMode && !isPlacing) || e.button === 2 || e.button === 1) {
          this.isDragging = true;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          canvas.classList.add("dragging");
        }
      });

      window.addEventListener("mouseup", () => {
        this.isDragging = false;
        canvas.classList.remove("dragging");
      });

      window.addEventListener("mousemove", (e) => {
        if (this.isDragging) {
          const dx = e.clientX - this.lastX;
          const dy = e.clientY - this.lastY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;

          const factor = this.zoom * 0.00145;
          this.desiredTarget.x -= dx * factor;
          this.desiredTarget.z -= dy * factor * 1.15;
          this.clampTarget();
        }
      });

      canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const step = Math.max(5, this.desiredZoom * 0.11);
        this.desiredZoom += Math.sign(e.deltaY) * step;
        this.desiredZoom = Math.max(CONFIG.MIN_ZOOM, Math.min(CONFIG.MAX_ZOOM, this.desiredZoom));
        this.clampTarget();
      }, { passive: false });

      // CẢM ỨNG ĐIỆN THOẠI:
      // - 1 ngón kéo: Di chuyển màn hình mượt (khi không ở chế độ Quét chọn)
      // - 2 ngón: Chụm/mở để Zoom + kéo bản đồ
      canvas.addEventListener("touchstart", (e) => {
        this.lastTouchTime = performance.now();
        const isBoxMode = Game.SimState.boxSelectMode;
        const isPlacing = (Game.UnitManager && (Game.UnitManager.placingTypeId || Game.UnitManager.assignRouteMode)) ||
                          (Game.BuildingManager && Game.BuildingManager.placingTypeId);

        if (e.touches.length === 1 && !isBoxMode && !isPlacing) {
          this.touchMode = "pan";
          this.lastX = e.touches[0].clientX;
          this.lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
          e.preventDefault();
          this.touchMode = "pinch";
          const t0 = e.touches[0], t1 = e.touches[1];
          this.lastX = (t0.clientX + t1.clientX) / 2;
          this.lastY = (t0.clientY + t1.clientY) / 2;
          this.touchPinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        } else {
          this.touchMode = null;
        }
      }, { passive: false });

      canvas.addEventListener("touchmove", (e) => {
        if (this.touchMode === "pan" && e.touches.length === 1) {
          e.preventDefault();
          const cx = e.touches[0].clientX;
          const cy = e.touches[0].clientY;
          const factor = this.zoom * 0.0017;
          this.desiredTarget.x -= (cx - this.lastX) * factor;
          this.desiredTarget.z -= (cy - this.lastY) * factor * 1.15;
          this.lastX = cx;
          this.lastY = cy;
          this.clampTarget();
        } else if (this.touchMode === "pinch" && e.touches.length === 2) {
          e.preventDefault();
          const t0 = e.touches[0], t1 = e.touches[1];
          const cx = (t0.clientX + t1.clientX) / 2;
          const cy = (t0.clientY + t1.clientY) / 2;
          const factor = this.zoom * 0.0016;
          this.desiredTarget.x -= (cx - this.lastX) * factor;
          this.desiredTarget.z -= (cy - this.lastY) * factor * 1.15;
          this.lastX = cx;
          this.lastY = cy;

          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          if (this.touchPinchDist > 0) {
            this.desiredZoom -= (dist - this.touchPinchDist) * 0.65;
            this.desiredZoom = Math.max(CONFIG.MIN_ZOOM, Math.min(CONFIG.MAX_ZOOM, this.desiredZoom));
          }
          this.touchPinchDist = dist;
          this.clampTarget();
        }
      }, { passive: false });

      canvas.addEventListener("touchend", (e) => {
        this.lastTouchTime = performance.now();
        if (e.touches.length === 0) {
          this.touchMode = null;
          this.touchPinchDist = 0;
        } else if (e.touches.length === 1 && this.touchMode === "pinch") {
          // Chống giật camera khi nhấc 1 ngón ra khỏi thao tác zoom 2 ngón
          this.touchMode = null;
          this.touchPinchDist = 0;
        }
      });

      window.addEventListener("keydown", (e) => { this.keys[e.code] = true; });
      window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });
    },

    clampTarget: function () {
      const CONFIG = Game.CONFIG;
      const halfPlay = CONFIG.PLAYABLE_SIZE / 2; // 720m (vùng bao WORLD_SIZE tới 1020m nên mở thoải mái không lộ mép)
      const limitX = halfPlay + 30;
      const minZ = -(halfPlay + 20);
      const maxZ = halfPlay + 110; // Mở dư thêm 110m ở mép dưới (+Z) để kéo Nhà chính/cuối map lên giữa màn hình, không bị thanh Xây dựng che

      this.desiredTarget.x = Math.max(-limitX, Math.min(limitX, this.desiredTarget.x));
      this.desiredTarget.z = Math.max(minZ, Math.min(maxZ, this.desiredTarget.z));
    },

    jumpTo: function (x, z) {
      this.desiredTarget.x = x;
      this.desiredTarget.z = z;
      this.clampTarget();
    },

    reset: function () {
      if (Game.MatchManager && Game.MatchManager.playerHQ) {
        const hq = Game.MatchManager.playerHQ;
        this.desiredTarget.set(hq.x, 0, hq.z);
      } else {
        this.desiredTarget.set(0, 0, 80);
      }
      this.desiredZoom = Game.CONFIG.DEFAULT_ZOOM;
    },

    update: function (dt) {
      const CONFIG = Game.CONFIG;
      const camera = Game.Engine.camera;

      const panSpeed = (this.zoom * 0.95) * dt;
      if (this.keys["KeyW"] || this.keys["ArrowUp"])    this.desiredTarget.z -= panSpeed;
      if (this.keys["KeyS"] || this.keys["ArrowDown"])  this.desiredTarget.z += panSpeed;
      if (this.keys["KeyA"] || this.keys["ArrowLeft"])  this.desiredTarget.x -= panSpeed;
      if (this.keys["KeyD"] || this.keys["ArrowRight"]) this.desiredTarget.x += panSpeed;

      this.clampTarget();

      const smooth = 1 - Math.exp(-10 * dt);
      this.target.lerp(this.desiredTarget, smooth);
      this.zoom += (this.desiredZoom - this.zoom) * smooth;

      const pitch = CONFIG.CAMERA_PITCH;
      const camY = Math.sin(pitch) * this.zoom;
      const camZ = Math.cos(pitch) * this.zoom;

      camera.position.set(this.target.x, this.target.y + camY, this.target.z + camZ);
      camera.lookAt(this.target.x, this.target.y, this.target.z);

      if (Game.Engine && Game.Engine.updateShadowFocus) {
        Game.Engine.updateShadowFocus(this.target.x, this.target.z, this.zoom);
      }

      if (Game.HudController) {
        const zoomPct = Math.round((CONFIG.DEFAULT_ZOOM / this.zoom) * 100);
        Game.HudController.updateZoomLabel(zoomPct);
      }
    }
  };

  Game.CameraController = CameraController;
})(window);
