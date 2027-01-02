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
        // Bầu trời sa mạc điện ảnh: xanh dương khô chuyển cam khói bụi & vàng cát ấm ở đường chân trời
        grad.addColorStop(0.0, "#3b5875");
        grad.addColorStop(0.30, "#6c879c");
        grad.addColorStop(0.52, "#b59d7a");
        grad.addColorStop(0.68, "#cab18b");
        grad.addColorStop(1.0, "#917754");
      } else if (mapId === "frozen_front") {
        // Bầu trời mùa đông bắc cực: xanh thép lạnh ở đỉnh, sương băng xám bạc ở đường chân trời
        grad.addColorStop(0.0, "#293e54");
        grad.addColorStop(0.30, "#55718c");
        grad.addColorStop(0.55, "#a3b8c9");
        grad.addColorStop(0.74, "#c2d0dc");
        grad.addColorStop(1.0, "#8598aa");
      } else {
        // Bầu trời chiến trường ôn đới chiều u ám: mây xám thép có khe sáng vàng nhạt chân trời
        grad.addColorStop(0.0, "#2f3d47");
        grad.addColorStop(0.36, "#4d5c63");
        grad.addColorStop(0.58, "#727b75");
        grad.addColorStop(0.76, "#7a7d72");
        grad.addColorStop(1.0, "#464d47");
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      // Vầng sáng mặt trời dịu trên bầu trời
      const sx = 340, sy = mapId === "desert_front" ? 96 : (mapId === "frozen_front" ? 108 : 102);
      const sunGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 78);
      if (mapId === "desert_front") {
        sunGrad.addColorStop(0.0, "rgba(255, 244, 214, 0.90)");
        sunGrad.addColorStop(0.28, "rgba(245, 210, 152, 0.42)");
        sunGrad.addColorStop(1.0, "rgba(245, 190, 120, 0)");
      } else if (mapId === "frozen_front") {
        sunGrad.addColorStop(0.0, "rgba(244, 250, 255, 0.86)");
        sunGrad.addColorStop(0.28, "rgba(195, 220, 242, 0.38)");
        sunGrad.addColorStop(1.0, "rgba(165, 196, 222, 0)");
      } else {
        sunGrad.addColorStop(0.0, "rgba(245, 232, 204, 0.65)");
        sunGrad.addColorStop(0.34, "rgba(205, 200, 178, 0.25)");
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
        // Ánh nắng sa mạc điện ảnh kiểu Defilade: nắng vàng xiên thấp sắc nét + bóng xanh thép sâu, không cháy sáng
        const desertHaze = new THREE.Color(0xcab087);
        this.scene.background = desertHaze;
        this.scene.fog = new THREE.Fog(0xcab087, 620, 2100);
        this.hemiLight.color.setHex(0x88b0d4);
        this.hemiLight.groundColor.setHex(0x6b5033);
        this.hemiLight.intensity = 0.50;
        this.sunLight.color.setHex(0xffebd0);
        this.sunLight.intensity = 2.42;
        this.fillLight.color.setHex(0x6083a8);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.30;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xffdca3);
          this.rimLight.intensity = 0.20;
        }
        this.renderer.toneMappingExposure = 0.94;
      } else if (mapId === "frozen_front") {
        // Mặt trận Tuyết kiểu Defilade: nắng đông xiên thấp có chiều sâu + bóng xanh băng giá sắc nét, chống lóa trắng
        const frostHaze = new THREE.Color(0xbcccd9);
        this.scene.background = frostHaze;
        this.scene.fog = new THREE.Fog(0xbcccd9, 580, 2020);
        this.hemiLight.color.setHex(0x95b8d9);
        this.hemiLight.groundColor.setHex(0x475563);
        this.hemiLight.intensity = 0.52;
        this.sunLight.color.setHex(0xf4f8ff);
        this.sunLight.intensity = 2.12;
        this.fillLight.color.setHex(0x4f749c);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.34;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xd4e8fc);
          this.rimLight.intensity = 0.22;
        }
        this.renderer.toneMappingExposure = 0.90;
      } else {
        // Thung Lũng Sông Xanh: nắng chiều xuyên mây xiên góc tạo tương phản sáng tối & sắc xanh ô-liu chiến trường
        const hazeColor = new THREE.Color(0x68736e);
        this.scene.background = hazeColor;
        this.scene.fog = new THREE.Fog(0x68736e, 620, 2120);
        this.hemiLight.color.setHex(0x88abc4);
        this.hemiLight.groundColor.setHex(0x2a3322);
        this.hemiLight.intensity = 0.56;
        this.sunLight.color.setHex(0xf7e4c1);
        this.sunLight.intensity = 2.28;
        this.fillLight.color.setHex(0x5c7c94);
        this.fillLight.position.set(170, 90, -110);
        this.fillLight.intensity = 0.34;
        if (this.rimLight) {
          this.rimLight.color.setHex(0xd4dec6);
          this.rimLight.intensity = 0.22;
        }
        this.renderer.toneMappingExposure = 0.97;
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
