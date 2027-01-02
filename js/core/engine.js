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
        42,
        window.innerWidth / window.innerHeight,
        1.5,
        2600
      );

      // Ánh sáng bầu trời / phản xạ mặt đất
      this.hemiLight = new THREE.HemisphereLight(0x8a999e, 0x2d3328, 0.65);
      this.scene.add(this.hemiLight);

      // Ánh sáng mặt trời chính tạo bóng đổ rõ và chiều sâu khối 3D
      this.sunLight = new THREE.DirectionalLight(0xe8dfc9, 1.75);
      this.sunLight.position.set(160, 165, 105);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 25;
      this.sunLight.shadow.camera.far = 560;
      const shadowExtent = 190;
      this.sunLight.shadow.camera.left = -shadowExtent;
      this.sunLight.shadow.camera.right = shadowExtent;
      this.sunLight.shadow.camera.top = shadowExtent;
      this.sunLight.shadow.camera.bottom = -shadowExtent;
      this.sunLight.shadow.bias = -0.00045;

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
      const sx = 340, sy = mapId === "desert_front" ? 96 : 104;
      const sunGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 70);
      if (mapId === "desert_front") {
        sunGrad.addColorStop(0.0, "rgba(255, 246, 220, 0.92)");
        sunGrad.addColorStop(0.25, "rgba(255, 222, 165, 0.45)");
        sunGrad.addColorStop(1.0, "rgba(255, 200, 130, 0)");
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
      const ext = Math.max(135, Math.min(310, zoom * 1.32));
      this.sunLight.shadow.camera.left = -ext;
      this.sunLight.shadow.camera.right = ext;
      this.sunLight.shadow.camera.top = ext;
      this.sunLight.shadow.camera.bottom = -ext;
      this.sunLight.shadow.camera.updateProjectionMatrix();

      this.sunTarget.position.set(targetX, 0, targetZ);
      this.sunLight.position.set(targetX + 160, 165, targetZ + 105);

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
        // Ánh nắng sa mạc chuẩn điện ảnh (Defilade-inspired): nắng vàng ấm sắc nét, bóng đổ rõ, không cháy trắng
        const desertHaze = new THREE.Color(0xc4aa84);
        this.scene.background = desertHaze;
        this.scene.fog = new THREE.Fog(0xc4aa84, 520, 1750);
        this.hemiLight.color.setHex(0xffe9c8);
        this.hemiLight.groundColor.setHex(0x735638);
        this.hemiLight.intensity = 0.70;
        this.sunLight.color.setHex(0xfff0d2);
        this.sunLight.intensity = 2.05;
        this.fillLight.color.setHex(0x7d97b0);
        this.fillLight.intensity = 0.42;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xffe2b5);
          this.rimLight.intensity = 0.28;
        }
        this.renderer.toneMappingExposure = 0.92;
      } else {
        // Ánh sáng bản đồ Thung Lũng Sông Xanh: tương phản quân sự trầm sâu, nổi bật giáp & địa hình
        const hazeColor = new THREE.Color(0x47504e);
        this.scene.background = hazeColor;
        this.scene.fog = new THREE.Fog(0x47504e, 560, 1800);
        this.hemiLight.color.setHex(0x94a6ab);
        this.hemiLight.groundColor.setHex(0x2a3324);
        this.hemiLight.intensity = 0.66;
        this.sunLight.color.setHex(0xf0e4cc);
        this.sunLight.intensity = 1.82;
        this.fillLight.color.setHex(0x6e8594);
        this.fillLight.intensity = 0.46;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xc8d4c0);
          this.rimLight.intensity = 0.24;
        }
        this.renderer.toneMappingExposure = 0.95;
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
      } else if (lvl === "medium") {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
        this.sunLight.castShadow = true;
      } else {
        this.renderer.setPixelRatio(1);
        this.sunLight.castShadow = false;
      }
    },

    render: function () {
      this.renderer.render(this.scene, this.camera);
    }
  };

  Game.Engine = Engine;
})(window);
