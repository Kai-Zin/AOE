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

    init: function () {
      this.canvas = document.getElementById("game-canvas");

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: "high-performance"
      });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // Tăng độ sáng vừa phải so với bản trước (0.82 -> 0.96) để dễ quan sát công trình & đơn vị 3D
      this.renderer.toneMappingExposure = 0.96;

      this.scene = new THREE.Scene();
      // Sương khói nhẹ ở xa, giữ hình ảnh sắc nét ở mọi mức zoom, không trắng sữa
      const hazeColor = new THREE.Color(0x434a48);
      this.scene.background = hazeColor;
      this.scene.fog = new THREE.Fog(0x434a48, 560, 1750);

      this.camera = new THREE.PerspectiveCamera(
        42,
        window.innerWidth / window.innerHeight,
        1.5,
        2400
      );

      // Ánh sáng môi trường trầm, tăng nhẹ cường độ để rõ chi tiết khối 3D
      this.hemiLight = new THREE.HemisphereLight(0x8a999e, 0x2d3328, 0.62);
      this.scene.add(this.hemiLight);

      // Ánh sáng mặt trời chính rõ nét bóng đổ và chiều sâu
      this.sunLight = new THREE.DirectionalLight(0xe8dfc9, 1.65);
      this.sunLight.position.set(140, 155, 95);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 25;
      this.sunLight.shadow.camera.far = 520;
      const shadowExtent = 190;
      this.sunLight.shadow.camera.left = -shadowExtent;
      this.sunLight.shadow.camera.right = shadowExtent;
      this.sunLight.shadow.camera.top = shadowExtent;
      this.sunLight.shadow.camera.bottom = -shadowExtent;
      this.sunLight.shadow.bias = -0.0004;

      this.sunTarget = new THREE.Object3D();
      this.scene.add(this.sunTarget);
      this.sunLight.target = this.sunTarget;
      this.scene.add(this.sunLight);

      // Ánh sáng phụ xanh xám lạnh giúp phần bóng tối vẫn rõ đường nét phương tiện
      this.fillLight = new THREE.DirectionalLight(0x708591, 0.42);
      this.fillLight.position.set(-140, 80, -110);
      this.scene.add(this.fillLight);

      window.addEventListener("resize", () => this.onResize());
    },

    updateShadowFocus: function (targetX, targetZ, zoom) {
      if (!this.sunLight || !this.sunTarget) return;
      const ext = Math.max(140, Math.min(340, zoom * 1.35));
      this.sunLight.shadow.camera.left = -ext;
      this.sunLight.shadow.camera.right = ext;
      this.sunLight.shadow.camera.top = ext;
      this.sunLight.shadow.camera.bottom = -ext;
      this.sunLight.shadow.camera.updateProjectionMatrix();

      this.sunTarget.position.set(targetX, 0, targetZ);
      this.sunLight.position.set(targetX + 140, 155, targetZ + 95);
    },

    onResize: function () {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    },

    setQuality: function (highQuality) {
      this.renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 2) : 1);
      this.sunLight.castShadow = highQuality;
    },

    render: function () {
      this.renderer.render(this.scene, this.camera);
    }
  };

  Game.Engine = Engine;
})(window);
