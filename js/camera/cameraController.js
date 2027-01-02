(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const CameraController = {
    target: null,
    desiredTarget: null,
    zoom: 190,
    desiredZoom: 190,
    yaw: 35 * Math.PI / 180,
    isDragging: false,
    leftPanCandidate: false,
    downX: 0,
    downY: 0,
    didPanDrag: false,
    lastPointerX: null,
    lastPointerY: null,
    touchMode: null, // 'pan' | 'pinch' | null
    didTouchPanOrPinch: false,
    followCameraOnMobilePlace: false,
    touchStartX: 0,
    touchStartY: 0,
    lastX: 0,
    lastY: 0,
    keys: {},
    touchPinchDist: 0,
    lastTouchTime: 0,

    // Dịch chuyển điểm ngắm theo hệ tọa độ màn hình (khớp 100% với góc xoay chéo Isometric)
    panByScreenDelta: function (dxScreen, dyScreen, factor) {
      const cosY = Math.cos(this.yaw);
      const sinY = Math.sin(this.yaw);
      const moveRight = -dxScreen * factor;
      const moveBack  = -dyScreen * factor * 1.24;
      this.desiredTarget.x += moveRight * cosY + moveBack * sinY;
      this.desiredTarget.z += moveRight * (-sinY) + moveBack * cosY;
      this.clampTarget();
    },

    init: function () {
      const CONFIG = Game.CONFIG;
      const canvas = Game.Engine.canvas;

      this.target = new THREE.Vector3(0, 0, 80);
      this.desiredTarget = new THREE.Vector3(0, 0, 80);
      this.zoom = CONFIG.DEFAULT_ZOOM;
      this.desiredZoom = CONFIG.DEFAULT_ZOOM;
      this.yaw = CONFIG.CAMERA_YAW !== undefined ? CONFIG.CAMERA_YAW : (35 * Math.PI / 180);
      this.keys = {};

      // Chuột PC:
      // - Khi đang đặt công trình: kéo chuột trái (>7px) HOẶC chuột phải/giữa để di chuyển bản đồ,
      //   click ngắn (<=7px) mới xác nhận đặt công trình -> KHÔNG bao giờ vô tình đặt nhà khi kéo map!
      canvas.addEventListener("mousedown", (e) => {
        if (performance.now() - this.lastTouchTime < 600) return;
        const isBoxMode = Game.SimState.boxSelectMode || e.shiftKey;
        const isBuildingPlacing = !!(Game.BuildingManager && Game.BuildingManager.placingTypeId);
        const isUnitPlacing = !!(Game.UnitManager && (Game.UnitManager.placingTypeId || Game.UnitManager.assignRouteMode));

        this.downX = e.clientX;
        this.downY = e.clientY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.didPanDrag = false;
        this.leftPanCandidate = false;

        if (e.button === 2 || e.button === 1) {
          this.isDragging = true;
          canvas.classList.add("dragging");
        } else if (e.button === 0) {
          if (isBuildingPlacing) {
            // Chờ di chuột vượt ngưỡng 7px mới kích hoạt kéo map -> giữ click ngắn để đặt công trình chính xác
            this.leftPanCandidate = true;
          } else if (!isBoxMode && !isUnitPlacing) {
            this.isDragging = true;
            canvas.classList.add("dragging");
          }
        }
      });

      window.addEventListener("mouseup", () => {
        this.isDragging = false;
        this.leftPanCandidate = false;
        canvas.classList.remove("dragging");
      });

      window.addEventListener("mousemove", (e) => {
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;

        if (this.leftPanCandidate && !this.isDragging) {
          if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 7) {
            this.isDragging = true;
            this.didPanDrag = true;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            canvas.classList.add("dragging");
          }
        }

        if (this.isDragging) {
          const dx = e.clientX - this.lastX;
          const dy = e.clientY - this.lastY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 7) {
            this.didPanDrag = true;
          }

          const factor = this.zoom * 0.00090;
          this.panByScreenDelta(dx, dy, factor);
        }
      });

      canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        const step = Math.max(8, this.desiredZoom * 0.11);
        this.desiredZoom += Math.sign(e.deltaY) * step;
        this.desiredZoom = Math.max(CONFIG.MIN_ZOOM, Math.min(CONFIG.MAX_ZOOM, this.desiredZoom));
        this.clampTarget();
      }, { passive: false });

      // CẢM ỨNG ĐIỆN THOẠI (cho phép kéo map 1 ngón & zoom 2 ngón NGAY CẢ KHI ĐANG ĐẶT CÔNG TRÌNH!):
      canvas.addEventListener("touchstart", (e) => {
        this.lastTouchTime = performance.now();
        const isBoxMode = Game.SimState.boxSelectMode;
        const isUnitPlacing = !!(Game.UnitManager && (Game.UnitManager.placingTypeId || Game.UnitManager.assignRouteMode));

        if (e.touches.length === 1 && !isBoxMode && !isUnitPlacing) {
          this.touchMode = "pan";
          this.didTouchPanOrPinch = false;
          this.touchStartX = e.touches[0].clientX;
          this.touchStartY = e.touches[0].clientY;
          this.lastX = e.touches[0].clientX;
          this.lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
          e.preventDefault();
          this.touchMode = "pinch";
          this.didTouchPanOrPinch = true;
          this.followCameraOnMobilePlace = false;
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
          if (Math.hypot(cx - this.touchStartX, cy - this.touchStartY) > 10) {
            this.didTouchPanOrPinch = true;
            this.followCameraOnMobilePlace = true;
          }
          const factor = this.zoom * 0.00108;
          this.panByScreenDelta(cx - this.lastX, cy - this.lastY, factor);
          this.lastX = cx;
          this.lastY = cy;
        } else if (this.touchMode === "pinch" && e.touches.length === 2) {
          e.preventDefault();
          this.didTouchPanOrPinch = true;
          const t0 = e.touches[0], t1 = e.touches[1];
          const cx = (t0.clientX + t1.clientX) / 2;
          const cy = (t0.clientY + t1.clientY) / 2;
          const factor = this.zoom * 0.00100;
          this.panByScreenDelta(cx - this.lastX, cy - this.lastY, factor);
          this.lastX = cx;
          this.lastY = cy;

          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          if (this.touchPinchDist > 0) {
            this.desiredZoom -= (dist - this.touchPinchDist) * 1.05;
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
          this.touchMode = null;
          this.touchPinchDist = 0;
        }
      });

      window.addEventListener("keydown", (e) => { this.keys[e.code] = true; });
      window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });
    },

    clampTarget: function () {
      const CONFIG = Game.CONFIG;
      const halfPlay = CONFIG.PLAYABLE_SIZE / 2;
      const limitX = halfPlay + 70;
      const minZ = -(halfPlay + 45);
      const maxZ = halfPlay + 115;

      this.desiredTarget.x = Math.max(-limitX, Math.min(limitX, this.desiredTarget.x));
      this.desiredTarget.z = Math.max(minZ, Math.min(maxZ, this.desiredTarget.z));
    },

    jumpTo: function (x, z, snap) {
      this.desiredTarget.x = x;
      this.desiredTarget.z = z;
      this.clampTarget();
      if (snap && this.target) {
        this.target.x = this.desiredTarget.x;
        this.target.z = this.desiredTarget.z;
      }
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
      const safeDt = Math.max(0, Math.min(0.1, dt || 0));
      const CONFIG = Game.CONFIG;
      const camera = Game.Engine.camera;

      const panSpeed = (this.zoom * 0.62) * safeDt;
      let moveRight = 0;
      let moveBack = 0;
      if (this.keys["KeyW"] || this.keys["ArrowUp"])    moveBack -= panSpeed;
      if (this.keys["KeyS"] || this.keys["ArrowDown"])  moveBack += panSpeed;
      if (this.keys["KeyA"] || this.keys["ArrowLeft"])  moveRight -= panSpeed;
      if (this.keys["KeyD"] || this.keys["ArrowRight"]) moveRight += panSpeed;

      if (moveRight !== 0 || moveBack !== 0) {
        const cosY = Math.cos(this.yaw);
        const sinY = Math.sin(this.yaw);
        this.desiredTarget.x += moveRight * cosY + moveBack * sinY;
        this.desiredTarget.z += moveRight * (-sinY) + moveBack * cosY;
      }

      this.clampTarget();

      const prevX = this.target.x;
      const prevZ = this.target.z;
      const prevZoom = this.zoom;

      const smooth = 1 - Math.exp(-10 * safeDt);
      this.target.lerp(this.desiredTarget, smooth);
      this.zoom += (this.desiredZoom - this.zoom) * smooth;

      const pitch = CONFIG.CAMERA_PITCH;
      const horiz = Math.cos(pitch) * this.zoom;
      const camY = Math.sin(pitch) * this.zoom;
      const camX = Math.sin(this.yaw) * horiz;
      const camZ = Math.cos(this.yaw) * horiz;

      camera.position.set(this.target.x + camX, this.target.y + camY, this.target.z + camZ);
      camera.lookAt(this.target.x, this.target.y, this.target.z);

      // Khi camera đang di chuyển/zoom trong lúc chọn đặt công trình -> tự cập nhật mô hình xem trước mượt mà!
      const camMoved = Math.abs(this.target.x - prevX) > 0.02 || Math.abs(this.target.z - prevZ) > 0.02 || Math.abs(this.zoom - prevZoom) > 0.02;
      if (camMoved && Game.BuildingManager && Game.BuildingManager.placingTypeId) {
        const isMobile = Game.HudController && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice();
        if (isMobile) {
          // Khi kéo map 1 ngón trên điện thoại -> mô hình xem trước bám mượt theo tâm bản đồ mới (kể cả quán tính trượt)
          if (this.followCameraOnMobilePlace) {
            Game.BuildingManager.updatePreview(this.target.x, this.target.z);
          }
        } else if (this.lastPointerX !== null && this.lastPointerY !== null && Game.UnitManager && Game.UnitManager.raycastGround) {
          const pt = Game.UnitManager.raycastGround(this.lastPointerX, this.lastPointerY);
          if (pt) Game.BuildingManager.updatePreview(pt.x, pt.z);
        }
      }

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
