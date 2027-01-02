(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const Engine = {
    canvas: null,
    renderer: null,
    scene: null,
    camera: null,
    hemiLight: null,
    sunLight: null,
    sunTarget: null,
    fillLight: null,
    rimLight: null,
    skyDome: null,
    wakeLock: null,
    wakeLockBound: false,

    init: function () {
      this.canvas = document.getElementById("game-canvas");

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: "high-performance"
      });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.96;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x434a48);
      this.scene.fog = new THREE.Fog(0x434a48, 560, 1750);

      this.camera = new THREE.PerspectiveCamera(
        Game.CONFIG.CAMERA_FOV || 26,
        window.innerWidth / window.innerHeight,
        2.0,
        3400
      );

      // Ánh sáng bầu trời / phản xạ mặt đất
      this.hemiLight = new THREE.HemisphereLight(0x8a999e, 0x2d3328, 0.65);
      this.scene.add(this.hemiLight);

      // Ánh sáng mặt trời xiên góc thấp (~32°) kiểu Defilade: đổ bóng dài, sắc nét cho cây cọ, tường rào và xe tăng
      this.sunOffset = { x: -205, y: 148, z: 118 };
      this.sunLight = new THREE.DirectionalLight(0xfff0d2, 2.25);
      this.sunLight.position.set(this.sunOffset.x, this.sunOffset.y, this.sunOffset.z);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 25;
      this.sunLight.shadow.camera.far = 680;
      const shadowExtent = 125;
      this.sunLight.shadow.camera.left = -shadowExtent;
      this.sunLight.shadow.camera.right = shadowExtent;
      this.sunLight.shadow.camera.top = shadowExtent;
      this.sunLight.shadow.camera.bottom = -shadowExtent;
      this.sunLight.shadow.bias = -0.00035;
      this.sunLight.shadow.normalBias = 0.04;

      this.sunTarget = new THREE.Object3D();
      this.scene.add(this.sunTarget);
      this.sunLight.target = this.sunTarget;
      this.scene.add(this.sunLight);

      // Ánh sáng phụ tạo chiều sâu vùng tối, giữ chi tiết giáp & bánh xích
      this.fillLight = new THREE.DirectionalLight(0x708591, 0.44);
      this.fillLight.position.set(-150, 85, -115);
      this.scene.add(this.fillLight);

      // Ánh sáng viền nhẹ (rim light) tách silhouette xe/quân khỏi nền địa hình
      this.rimLight = new THREE.DirectionalLight(0xd9c7a8, 0.24);
      this.rimLight.position.set(-80, 110, 160);
      this.scene.add(this.rimLight);

      // Tự động chọn mức đồ họa phù hợp thiết bị (Điện thoại: Trung bình, PC: Cao)
      const isMobile = window.innerWidth <= 960 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      this.setQuality(isMobile ? "medium" : "high");

      const scheduleResize = () => {
        this.onResize();
        setTimeout(() => this.onResize(), 120);
        setTimeout(() => this.onResize(), 350);
      };
      window.addEventListener("resize", () => this.onResize());
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", () => this.onResize());
      }
      document.addEventListener("fullscreenchange", scheduleResize);
      document.addEventListener("webkitfullscreenchange", scheduleResize);
      window.addEventListener("orientationchange", scheduleResize);
      window.addEventListener("focus", scheduleResize);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) scheduleResize();
      });
      setTimeout(() => this.onResize(), 250);
      setTimeout(() => this.onResize(), 700);
      this.bindWakeLock();
    },

    // G9-CP4: Khóa chế độ tắt màn hình khi đang chơi game (Screen Wake Lock API cho Web/Chrome/PWA)
    requestWakeLock: function () {
      try {
        if (!navigator.wakeLock || !navigator.wakeLock.request) return;
        if (document.hidden || this.wakeLock) return;
        const p = navigator.wakeLock.request("screen");
        if (p && p.then) {
          p.then((sentinel) => {
            this.wakeLock = sentinel;
            sentinel.addEventListener("release", () => {
              this.wakeLock = null;
            });
          }).catch(() => {});
        }
      } catch (e) {}
    },

    bindWakeLock: function () {
      if (this.wakeLockBound) return;
      this.wakeLockBound = true;
      const tryAcquire = () => this.requestWakeLock();
      window.addEventListener("touchstart", tryAcquire, { passive: true });
      window.addEventListener("mousedown", tryAcquire, { passive: true });
      window.addEventListener("keydown", tryAcquire, { passive: true });
      window.addEventListener("focus", tryAcquire);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
          this.wakeLock = null;
          this.requestWakeLock();
        }
      });
      this.requestWakeLock();
    },

    buildSkyDome: function (mapId) {
      if (this.skyDome) {
        this.scene.remove(this.skyDome);
        this.skyDome.geometry.dispose();
        if (this.skyDome.material.map) this.skyDome.material.map.dispose();
        this.skyDome.material.dispose();
        this.skyDome = null;
      }

      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext("2d");
      const grad = ctx.createLinearGradient(0, 0, 0, 256);

      if (mapId === "desert_front") {
        // Bầu trời sa mạc điện ảnh: xanh dương khô ở đỉnh, chuyển vàng cát ấm ở đường chân trời
        grad.addColorStop(0.0, "#4b6c8c");
        grad.addColorStop(0.32, "#7f99ad");
        grad.addColorStop(0.54, "#c8b08a");
        grad.addColorStop(0.70, "#d4bc94");
        grad.addColorStop(1.0, "#a88d67");
      } else if (mapId === "frozen_front") {
        // Bầu trời mùa đông bắc cực: xanh thép lạnh ở đỉnh, sương băng trắng bạc ở đường chân trời
        grad.addColorStop(0.0, "#314963");
        grad.addColorStop(0.32, "#6584a1");
        grad.addColorStop(0.56, "#b4c8d9");
        grad.addColorStop(0.74, "#d3dfe9");
        grad.addColorStop(1.0, "#97abbd");
      } else {
        // Bầu trời chiến trường ôn đới trầm: xanh xám u ám, khói nhẹ chân trời
        grad.addColorStop(0.0, "#2f3c42");
        grad.addColorStop(0.38, "#4c585a");
        grad.addColorStop(0.60, "#666e69");
        grad.addColorStop(1.0, "#3b423f");
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      // Vầng sáng mặt trời dịu trên bầu trời
      const sx = 340, sy = mapId === "desert_front" ? 96 : (mapId === "frozen_front" ? 108 : 104);
      const sunGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 70);
      if (mapId === "desert_front") {
        sunGrad.addColorStop(0.0, "rgba(255, 246, 220, 0.92)");
        sunGrad.addColorStop(0.25, "rgba(255, 222, 165, 0.45)");
        sunGrad.addColorStop(1.0, "rgba(255, 200, 130, 0)");
      } else if (mapId === "frozen_front") {
        sunGrad.addColorStop(0.0, "rgba(246, 252, 255, 0.90)");
        sunGrad.addColorStop(0.28, "rgba(205, 228, 248, 0.42)");
        sunGrad.addColorStop(1.0, "rgba(170, 200, 225, 0)");
      } else {
        sunGrad.addColorStop(0.0, "rgba(235, 228, 210, 0.55)");
        sunGrad.addColorStop(0.35, "rgba(195, 198, 185, 0.22)");
        sunGrad.addColorStop(1.0, "rgba(150, 160, 155, 0)");
      }
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, 512, 256);

      const tex = new THREE.CanvasTexture(c);
      const geo = new THREE.SphereGeometry(2100, 24, 16);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false
      });
      this.skyDome = new THREE.Mesh(geo, mat);
      this.scene.add(this.skyDome);
    },

    updateShadowFocus: function (targetX, targetZ, zoom) {
      if (!this.sunLight || !this.sunTarget) return;
      // Tập trung độ phân giải bản đồ bóng bám sát khung nhìn tele 26° -> bóng cây cọ, tường gạch và xe tăng siêu sắc nét
      const ext = Math.max(85, Math.min(235, zoom * 0.58));
      this.sunLight.shadow.camera.left = -ext;
      this.sunLight.shadow.camera.right = ext;
      this.sunLight.shadow.camera.top = ext;
      this.sunLight.shadow.camera.bottom = -ext;
      this.sunLight.shadow.camera.updateProjectionMatrix();

      const off = this.sunOffset || { x: -205, y: 148, z: 118 };
      this.sunTarget.position.set(targetX, 0, targetZ);
      this.sunLight.position.set(targetX + off.x, off.y, targetZ + off.z);

      if (this.skyDome) {
        this.skyDome.position.set(targetX, 0, targetZ);
      }
    },

    onResize: function () {
      const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth);
      const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    },

    applyMapLighting: function (mapId) {
      if (!this.scene || !this.sunLight || !this.hemiLight || !this.fillLight) return;
      this.buildSkyDome(mapId);

      if (mapId === "desert_front") {
        // Ánh nắng sa mạc kiểu Defilade: nắng vàng gắt xiên thấp + vùng bóng xanh lạnh có chiều sâu, tương phản sắc nét
        const desertHaze = new THREE.Color(0xd2b88f);
        this.scene.background = desertHaze;
        this.scene.fog = new THREE.Fog(0xd2b88f, 680, 2200);
        this.hemiLight.color.setHex(0x9cc0de);       // Ánh trời xanh lạnh giúp vùng bóng có chiều sâu rõ ràng
        this.hemiLight.groundColor.setHex(0x7c5d3c); // Phản xạ cát ấm nhẹ dưới gầm vật thể
        this.hemiLight.intensity = 0.52;
        this.sunLight.color.setHex(0xfff1d4);
        this.sunLight.intensity = 2.38;
        this.fillLight.color.setHex(0x6e90b5);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.30;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xffe0a8);
          this.rimLight.intensity = 0.20;
        }
        this.renderer.toneMappingExposure = 0.98;
      } else if (mapId === "frozen_front") {
        // Mặt trận Tuyết kiểu Defilade: nắng đông trắng bạc xiên thấp + vùng bóng xanh băng sâu sắc nét
        const frostHaze = new THREE.Color(0xc8d6e3);
        this.scene.background = frostHaze;
        this.scene.fog = new THREE.Fog(0xc8d6e3, 660, 2150);
        this.hemiLight.color.setHex(0xb4d2ee);
        this.hemiLight.groundColor.setHex(0x617282);
        this.hemiLight.intensity = 0.56;
        this.sunLight.color.setHex(0xf2f7ff);
        this.sunLight.intensity = 2.08;
        this.fillLight.color.setHex(0x587ba3);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.34;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xd6ebff);
          this.rimLight.intensity = 0.22;
        }
        this.renderer.toneMappingExposure = 0.93;
      } else {
        // Bản đồ Thung Lũng Sông Xanh: tương phản sáng tối sắc nét kiểu điện ảnh
        const hazeColor = new THREE.Color(0x4b5755);
        this.scene.background = hazeColor;
        this.scene.fog = new THREE.Fog(0x4b5755, 700, 2250);
        this.hemiLight.color.setHex(0x88a7bd);
        this.hemiLight.groundColor.setHex(0x283322);
        this.hemiLight.intensity = 0.54;
        this.sunLight.color.setHex(0xf5e7cc);
        this.sunLight.intensity = 2.08;
        this.fillLight.color.setHex(0x628096);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.34;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xc8d4c0);
          this.rimLight.intensity = 0.22;
        }
        this.renderer.toneMappingExposure = 0.98;
      }
    },

    setQuality: function (levelOrBool) {
      let lvl = levelOrBool;
      if (typeof levelOrBool === "boolean") lvl = levelOrBool ? "high" : "medium";
      Game.SimState.qualityLevel = lvl;
      Game.SimState.highQuality = (lvl === "high");

      if (lvl === "high") {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(2048, 2048);
      } else if (lvl === "medium") {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.4));
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(1536, 1536);
      } else {
        this.renderer.setPixelRatio(1);
        this.sunLight.castShadow = false;
      }
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    },

    render: function () {
      this.renderer.render(this.scene, this.camera);
    }
  };

  Game.Engine = Engine;
})(window);
