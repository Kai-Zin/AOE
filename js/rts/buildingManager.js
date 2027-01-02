(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const BuildingManager = {
    buildings: [],
    nextId: 1,
    placingTypeId: null,
    ghostGroup: null,
    ghostValidMat: null,
    ghostInvalidMat: null,
    ghostIsValid: false,
    ghostPos: { x: 0, z: 0 },
    ghostY: 0,
    ghostReason: "",

    init: function () {
      this.buildings = [];
      this.nextId = 1;
      this.placingTypeId = null;

      this.ghostValidMat = new THREE.MeshBasicMaterial({
        color: 0x52e078,
        transparent: true,
        opacity: 0.48,
        depthWrite: false
      });
      this.ghostInvalidMat = new THREE.MeshBasicMaterial({
        color: 0xe8564a,
        transparent: true,
        opacity: 0.48,
        depthWrite: false
      });
    },

    reset: function () {
      const scene = Game.Engine.scene;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.mesh) scene.remove(b.mesh);
        if (b.scaffoldMesh) scene.remove(b.scaffoldMesh);
        if (b.selRing) scene.remove(b.selRing);
      }
      this.buildings = [];
      this.nextId = 1;
      this.cancelPlacement();
      if (Game.RallyCampManager && Game.RallyCampManager.reset) Game.RallyCampManager.reset();
      if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
    },

    // ==================== GIỚI HẠN HẬU CẦN (5 CÔNG BINH, 2 XE DẦU, 2 KHO HẬU CẦN) ====================
    getUnitLimit: function (unitTypeId) {
      const L = Game.CONFIG && Game.CONFIG.LIMITS;
      if (!L) return null;
      if (unitTypeId === "engineer") return L.MAX_ENGINEERS;
      if (unitTypeId === "oil_truck") return L.MAX_OIL_TRUCKS;
      return null;
    },

    getBuildingLimit: function (typeId) {
      const L = Game.CONFIG && Game.CONFIG.LIMITS;
      if (!L) return null;
      if (typeId === "supply_depot") return L.MAX_SUPPLY_DEPOTS;
      return null;
    },

    countOwnedUnits: function (unitTypeId, faction) {
      const fac = faction || "player";
      const units = (Game.UnitManager && Game.UnitManager.units) ? Game.UnitManager.units : [];
      let count = 0;
      for (let i = 0; i < units.length; i++) {
        if (units[i].faction === fac && units[i].hp > 0 && units[i].typeId === unitTypeId) {
          count++;
        }
      }
      return count;
    },

    countQueuedUnits: function (unitTypeId, faction) {
      const fac = faction || "player";
      let queued = 0;
      const mm = Game.MatchManager;
      if (fac === "player" && mm && mm.playerHQ && mm.playerHQ.hp > 0 && mm.playerHQ.queue) {
        for (let q = 0; q < mm.playerHQ.queue.length; q++) {
          if (mm.playerHQ.queue[q].typeId === unitTypeId) queued++;
        }
      }
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.faction === fac && b.hp > 0 && b.queue) {
          for (let q = 0; q < b.queue.length; q++) {
            if (b.queue[q].typeId === unitTypeId) queued++;
          }
        }
      }
      return queued;
    },

    countBuildingsOfType: function (typeId, faction) {
      const fac = faction || "player";
      let count = 0;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.faction === fac && b.hp > 0 && b.typeId === typeId) {
          count++;
        }
      }
      return count;
    },

    canRecruitUnitType: function (unitTypeId, faction) {
      const fac = faction || "player";
      const max = this.getUnitLimit(unitTypeId);
      const owned = this.countOwnedUnits(unitTypeId, fac);
      const queued = this.countQueuedUnits(unitTypeId, fac);
      const total = owned + queued;
      if (max === null) return { ok: true, owned: owned, queued: queued, total: total, max: null };
      if (total >= max) {
        const spec = Game.getUnitSpec(unitTypeId);
        const name = spec ? spec.name : unitTypeId;
        const detail = queued > 0 ? (" (" + owned + " đang có + " + queued + " trong hàng đợi)") : "";
        return {
          ok: false,
          owned: owned,
          queued: queued,
          total: total,
          max: max,
          reason: "Đã đạt giới hạn tối đa " + max + "/" + max + " " + name + detail + "!"
        };
      }
      return { ok: true, owned: owned, queued: queued, total: total, max: max };
    },

    canBuildType: function (typeId, faction) {
      const fac = faction || "player";
      const max = this.getBuildingLimit(typeId);
      const current = this.countBuildingsOfType(typeId, fac);
      if (max === null) return { ok: true, current: current, max: null };
      if (current >= max) {
        const spec = Game.getBuildingSpec(typeId);
        const name = spec ? spec.name : typeId;
        return {
          ok: false,
          current: current,
          max: max,
          reason: "Đã đạt giới hạn tối đa " + max + "/" + max + " " + name + "! Không thể xây thêm."
        };
      }
      return { ok: true, current: current, max: max };
    },

    getBuildingSpecFor: function (typeId, faction) {
      const base = Game.getBuildingSpec(typeId);
      if (!base) return null;
      return (Game.NationSystem && Game.NationSystem.getModifiedBuildingSpec)
        ? Game.NationSystem.getModifiedBuildingSpec(base, faction || "player")
        : base;
    },

    getUnitSpecFor: function (unitTypeId, faction) {
      const base = Game.getUnitSpec(unitTypeId);
      if (!base) return null;
      return (Game.NationSystem && Game.NationSystem.getModifiedUnitSpec)
        ? Game.NationSystem.getModifiedUnitSpec(base, faction || "player")
        : base;
    },

    startPlacement: function (typeId) {
      const spec = this.getBuildingSpecFor(typeId, "player");
      if (!spec || !spec.buildable) return;

      const limitCheck = this.canBuildType(typeId, "player");
      if (!limitCheck.ok) {
        Game.SoundManager.playError();
        Game.HudController.showToast(limitCheck.reason, true);
        if (Game.HudController.clearDockSelection) Game.HudController.clearDockSelection();
        return;
      }

      if (!Game.EconomyManager.canAfford(spec.cost)) {
        Game.SoundManager.playError();
        Game.HudController.showToast(
          "Không đủ tài nguyên! Cần " + spec.cost.money + " Tiền" + (spec.cost.oil ? " và " + spec.cost.oil + " Dầu." : "."),
          true
        );
        return;
      }

      // Hủy các chế độ đặt đơn vị / phân công tuyến khác
      if (Game.UnitManager) Game.UnitManager.cancelSpecialModes();
      this.cancelPlacement();

      this.placingTypeId = typeId;
      Game.Engine.canvas.classList.add("placing");

      // Tạo mô hình xem trước trong suốt
      const preview = Game.ModelFactory.createBuildingModel(typeId, "player");
      preview.traverse(child => {
        if (child.isMesh) {
          child.material = this.ghostValidMat;
          child.castShadow = false;
          child.receiveShadow = false;
        }
      });

      // G15: Hiển thị rõ khung khuôn viên dự kiến (76m x 68m) & hướng cổng ra vào khi đặt Trại tập trung
      if (typeId === "rally_camp") {
        const frameEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(78, 0.8, 70));
        const frameLine = new THREE.LineSegments(
          frameEdges,
          new THREE.LineBasicMaterial({ color: 0x52e078, transparent: true, opacity: 0.95 })
        );
        frameLine.position.y = 1.4;
        frameLine.userData.isCampFootprint = true;
        preview.add(frameLine);

        // Mũi tên hướng Cổng chính phía Nam
        const gateArrow = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.5, 4), this.ghostValidMat);
        gateArrow.rotation.x = Math.PI / 2;
        gateArrow.position.set(0, 1.5, 41.5);
        preview.add(gateArrow);
      }

      this.ghostGroup = preview;
      this.ghostGroup.visible = false;
      Game.Engine.scene.add(this.ghostGroup);

      const isMobile = Game.HudController && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice();
      if (isMobile && Game.CameraController) {
        // G9-CP4: Tự tìm điểm đất hợp lệ (màu xanh) gần tâm màn hình nhất để không bị đè sẵn lên Nhà chính
        const initPt = this.findNearestValidSite(typeId, Game.CameraController.target.x, Game.CameraController.target.z);
        if (Game.HudController.collapseMobileHudPanels) Game.HudController.collapseMobileHudPanels();
        this.updatePreview(initPt.x, initPt.z);
        this.updatePlacementUI();
        Game.HudController.showToast("Kéo để chọn vị trí " + spec.name + ", bấm ✓ để xây hoặc ✕ để hủy.", false);
      } else {
        Game.HudController.showToast("Click trái để đặt " + spec.name + " (Chuột phải / ESC để hủy).", false);
      }
    },

    // G9-CP4: Quét xoắn ốc quanh tâm màn hình để tự động chọn vị trí hợp lệ gần nhất khi mở đặt công trình trên điện thoại
    findNearestValidSite: function (typeId, cx, cz) {
      if (this.validateSite(typeId, cx, cz).ok) return { x: cx, z: cz };
      for (let rad = 14; rad <= 74; rad += 12) {
        const steps = 16;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const tx = cx + Math.cos(a) * rad;
          const tz = cz + Math.sin(a) * rad;
          if (this.validateSite(typeId, tx, tz).ok) {
            return { x: tx, z: tz };
          }
        }
      }
      return { x: cx, z: cz };
    },

    // G9-CP4: Chiếu tọa độ 3D công trình đang đặt ra màn hình 2D mỗi khung hình -> nút ✓ / ✕ luôn bám sát nhà!
    updatePlacementUI: function () {
      if (!this.placingTypeId || !this.ghostGroup || !this.ghostGroup.visible) return;
      if (!Game.HudController || !Game.HudController.positionMobilePlaceBar) return;
      if (!Game.HudController.isMobileDevice || !Game.HudController.isMobileDevice()) return;
      if (!Game.Engine || !Game.Engine.camera) return;

      const cam = Game.Engine.camera;
      const vw = window.innerWidth || document.documentElement.clientWidth || 1;
      const vh = window.innerHeight || document.documentElement.clientHeight || 1;
      const spec = Game.getBuildingSpec(this.placingTypeId);
      const rad = spec ? spec.radius : 14;

      const centerV = new THREE.Vector3(this.ghostPos.x, this.ghostY + 1.5, this.ghostPos.z).project(cam);
      const frontV  = new THREE.Vector3(this.ghostPos.x, this.ghostY + 0.5, this.ghostPos.z + rad * 0.88).project(cam);
      const backV   = new THREE.Vector3(this.ghostPos.x, this.ghostY + 7.5, this.ghostPos.z - rad * 0.72).project(cam);

      const behind = centerV.z > 1 || centerV.z < -1;
      const sx      = behind ? vw * 0.5 : (centerV.x * 0.5 + 0.5) * vw;
      const frontSy = behind ? vh * 0.5 : (-frontV.y * 0.5 + 0.5) * vh;
      const backSy  = behind ? vh * 0.35 : (-backV.y * 0.5 + 0.5) * vh;

      Game.HudController.positionMobilePlaceBar(sx, frontSy, backSy);
    },

    cancelPlacement: function () {
      this.placingTypeId = null;
      if (this.ghostGroup) {
        Game.Engine.scene.remove(this.ghostGroup);
        this.ghostGroup = null;
      }
      if (Game.Engine && Game.Engine.canvas) {
        Game.Engine.canvas.classList.remove("placing");
      }
      if (Game.HudController && Game.HudController.updateMobilePlaceBar) {
        Game.HudController.updateMobilePlaceBar(false, "", false);
      }
    },

    // Kiểm tra quy tắc đặt công trình (sông, núi dốc, cây lớn, vật cản, chồng lấn, khoảng cách tối thiểu)
    validateSite: function (typeId, x, z) {
      const spec = Game.getBuildingSpec(typeId);
      if (!spec) return { ok: false, reason: "Loại công trình không hợp lệ." };

      const CONFIG = Game.CONFIG;
      const BCFG = CONFIG.BUILDING;
      const MapData = Game.MapData;
      const r = spec.radius;
      const half = CONFIG.PLAYABLE_SIZE / 2 - r - 8;

      if (Math.abs(x) > half || Math.abs(z) > half) {
        return { ok: false, reason: "Ngoài phạm vi bản đồ hợp lệ." };
      }

      if (MapData.isOnBridge(x, z)) {
        return { ok: false, reason: "Không thể xây dựng trên cầu." };
      }

      // Kiểm tra sông / nước
      const rz = MapData.getRiverCenterZ(x);
      const rw = MapData.getRiverHalfWidth(x);
      if (Math.abs(z - rz) < rw + r + 5) {
        return { ok: false, reason: "Không thể xây dựng trên sông hoặc sát mép nước." };
      }

      // Kiểm tra cao độ & độ dốc tại tâm + các điểm viền (Trại tập trung lấy mẫu dày 16 điểm + 4 góc phân khu)
      const samples = [[x, z]];
      const sampleCount = (typeId === "rally_camp") ? 16 : 8;
      for (let i = 0; i < sampleCount; i++) {
        const a = (i / sampleCount) * Math.PI * 2;
        samples.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
      }
      if (typeId === "rally_camp") {
        samples.push([x - 22, z - 18], [x + 22, z - 18], [x - 22, z + 18], [x + 22, z + 18], [x, z + 41]);
      }

      let minH = Infinity;
      let maxH = -Infinity;
      for (let i = 0; i < samples.length; i++) {
        const sx = samples[i][0];
        const sz = samples[i][1];
        const h = MapData.getTerrainHeight(sx, sz);
        const slope = MapData.getTerrainSlope(sx, sz);
        if (h < CONFIG.WATER_LEVEL + 1.3) {
          return { ok: false, reason: "Vị trí quá thấp / ngập nước." };
        }
        if (h > 11.8 || slope > 0.30) {
          return { ok: false, reason: "Địa hình núi đá hoặc quá dốc." };
        }
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
      const maxHeightDiff = (typeId === "rally_camp") ? 4.4 : 3.6;
      if (maxH - minH > maxHeightDiff) {
        return { ok: false, reason: "Mặt đất không đủ bằng phẳng." };
      }

      // Kiểm tra rừng cây lớn
      for (let i = 0; i < MapData.FOREST_POINTS.length; i++) {
        const fp = MapData.FOREST_POINTS[i];
        if (Math.hypot(x - fp.x, z - fp.z) < r + 2.5) {
          return { ok: false, reason: "Khu vực có rừng cây lớn cản trở." };
        }
      }

      // Kiểm tra công trình dân sự / đá lớn sẵn có
      for (let i = 0; i < MapData.OBSTACLES.length; i++) {
        const ob = MapData.OBSTACLES[i];
        if (Math.abs(x - ob.x) < ob.hw + r + 3 && Math.abs(z - ob.z) < ob.hd + r + 3) {
          return { ok: false, reason: "Bị cản bởi " + ob.label + "." };
        }
      }

      // Kiểm tra khoảng cách tối thiểu với Nhà chính 2 phe
      const mm = Game.MatchManager;
      const spacing = BCFG.MIN_BUILDING_SPACING;
      if (mm) {
        if (mm.playerHQ && Math.hypot(x - mm.playerHQ.x, z - mm.playerHQ.z) < mm.playerHQ.radius + r + spacing) {
          return { ok: false, reason: "Quá gần Nhà chính (cần giữ khoảng cách tối thiểu)." };
        }
        if (mm.enemyHQ && Math.hypot(x - mm.enemyHQ.x, z - mm.enemyHQ.z) < mm.enemyHQ.radius + r + spacing) {
          return { ok: false, reason: "Vị trí chồng lấn với căn cứ đối phương." };
        }
        // Kiểm tra mỏ dầu
        for (let i = 0; i < mm.oilFields.length; i++) {
          const f = mm.oilFields[i];
          if (Math.hypot(x - f.x, z - f.z) < f.radius + r + spacing) {
            return { ok: false, reason: "Không thể xây đè lên Mỏ dầu." };
          }
        }
      }

      // Kiểm tra chồng lấn / khoảng cách tối thiểu với các công trình đã xây
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (Math.hypot(x - b.x, z - b.z) < b.spec.radius + r + spacing) {
          return { ok: false, reason: "Quá gần " + b.spec.name + " khác." };
        }
      }

      // G15: Trại tập trung phải có lối vào hợp lệ phía Cổng Nam cho phương tiện & bộ binh
      if (typeId === "rally_camp" && Game.Navigation) {
        const gateCheck = Game.Navigation.canMoveTo("ground", x, z + 41, true);
        if (!gateCheck.ok) {
          return { ok: false, reason: "Cổng phía Nam của Trại không có đường tiếp cận hợp lệ (" + gateCheck.reason + ")" };
        }
      }

      return { ok: true };
    },

    updatePreview: function (x, z) {
      if (!this.placingTypeId || !this.ghostGroup) return;
      this.ghostPos.x = x;
      this.ghostPos.z = z;

      const check = this.validateSite(this.placingTypeId, x, z);
      this.ghostIsValid = check.ok;
      this.ghostReason = check.reason || "";

      const y = Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL);
      this.ghostY = y;
      this.ghostGroup.position.set(x, y, z);
      this.ghostGroup.visible = true;

      const mat = check.ok ? this.ghostValidMat : this.ghostInvalidMat;
      this.ghostGroup.traverse(child => {
        if (child.isMesh) child.material = mat;
        if (child.userData && child.userData.isCampFootprint && child.material && child.material.color) {
          child.material.color.setHex(check.ok ? 0x52e078 : 0xe8564a);
        }
      });
      if (Game.HudController && Game.HudController.updateMobilePlaceBar && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice()) {
        const sp = Game.getBuildingSpec(this.placingTypeId);
        Game.HudController.updateMobilePlaceBar(true, sp ? sp.name : "", check.ok, check.reason);
        this.updatePlacementUI();
      }
    },

    // Đặt công trình mới (tiêu tốn Tiền & Vật liệu, tạo công trường và điều Công binh thi công)
    confirmPlacement: function (x, z) {
      if (!this.placingTypeId) return null;
      const spec = this.getBuildingSpecFor(this.placingTypeId, "player");
      if (!spec) return null;

      const limitCheck = this.canBuildType(this.placingTypeId, "player");
      if (!limitCheck.ok) {
        Game.SoundManager.playError();
        Game.HudController.showToast(limitCheck.reason, true);
        this.cancelPlacement();
        Game.HudController.clearDockSelection();
        return null;
      }

      const check = this.validateSite(this.placingTypeId, x, z);
      if (!check.ok) {
        Game.SoundManager.playError();
        Game.HudController.showToast(check.reason, true);
        return null;
      }
      if (this.placingTypeId === "rally_camp" && Game.MatchManager && Game.MatchManager.playerHQ && Game.Navigation) {
        const hq = Game.MatchManager.playerHQ;
        const accessPath = Game.Navigation.findPath("infantry", hq.x, hq.z + hq.radius + 6, x, z + 42);
        if (!accessPath) {
          Game.SoundManager.playError();
          Game.HudController.showToast("Vị trí Trại tập trung không có đường tiếp cận hợp lệ từ căn cứ!", true);
          return null;
        }
      }

      if (!Game.EconomyManager.canAfford(spec.cost)) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Không đủ Tiền hoặc Dầu để xây " + spec.name + "!", true);
        return null;
      }

      // Thanh toán tài nguyên
      Game.EconomyManager.spendResources(spec.cost);

      const building = this.createBuildingInstance(this.placingTypeId, x, z, "player");
      this.cancelPlacement();
      Game.HudController.clearDockSelection();

      // Tự động điều Công binh đang chọn (hoặc Công binh rảnh gần nhất) đến thi công
      const assigned = this.dispatchEngineersToBuild(building);
      if (Game.SoundManager.playBuildStart) Game.SoundManager.playBuildStart(); else Game.SoundManager.playPlace("ground");

      if (assigned > 0) {
        Game.HudController.showToast("Đã đặt " + spec.name + " — Điều " + assigned + " Công binh đến thi công.", false);
      } else {
        Game.HudController.showToast("Đã đặt " + spec.name + " — Hãy chọn Công binh và chuột phải vào công trường để xây.", false);
      }

      if (Game.HudController && Game.HudController.refreshBuildDockIfActive) Game.HudController.refreshBuildDockIfActive();
      Game.UnitManager.setSelection([], null, null, building);
      if (Game.SaveManager && Game.SaveManager.markDirty) Game.SaveManager.markDirty();
      return building;
    },

    createBuildingInstance: function (typeId, x, z, faction) {
      const fac = faction || "player";
      const spec = this.getBuildingSpecFor(typeId, fac);
      const y = Game.MapData.getTerrainHeight(x, z);
      const scene = Game.Engine.scene;
      const nationId = (Game.NationSystem && Game.NationSystem.getFactionNationId) ? Game.NationSystem.getFactionNationId(fac) : "vietnam";

      // Mô hình công trình chính (ban đầu thu nhỏ theo chiều cao để nổi dần lên theo tiến độ)
      const mesh = Game.ModelFactory.createBuildingModel(typeId, fac, nationId);
      mesh.position.set(x, y, z);
      mesh.scale.set(1, 0.12, 1);
      scene.add(mesh);

      // Giàn giáo công trường (ẩn đi khi hoàn thành)
      const scaffoldMesh = Game.ModelFactory.createConstructionScaffolding(spec.radius);
      scaffoldMesh.position.set(x, y, z);
      scene.add(scaffoldMesh);

      // Vòng/Khung chọn công trình (Trại tập trung dùng khung chữ nhật bao sát khuôn viên 78m x 70m)
      let selRing;
      if (typeId === "rally_camp") {
        selRing = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(79, 0.4, 71)),
          new THREE.LineBasicMaterial({ color: 0x92f07a, transparent: true, opacity: 0.92 })
        );
        selRing.position.set(x, y + 1.25, z);
      } else {
        selRing = new THREE.Mesh(
          new THREE.RingGeometry(spec.radius * 0.96, spec.radius * 1.12, 32),
          new THREE.MeshBasicMaterial({ color: 0x8cd973, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
        );
        selRing.rotation.x = -Math.PI / 2;
        selRing.position.set(x, y + 0.35, z);
      }
      selRing.visible = false;
      scene.add(selRing);

      const b = {
        id: "bld_" + (this.nextId++),
        typeId: typeId,
        name: spec.name,
        faction: fac,
        nationId: nationId,
        spec: spec,
        x: x,
        y: y,
        z: z,
        radius: spec.radius,
        hp: Math.max(100, Math.floor(spec.maxHp * 0.15)),
        maxHp: spec.maxHp,
        state: "pending", // pending (Chưa xây dựng) -> building (Đang thi công) -> completed (Hoàn thành)
        status: "Chưa xây dựng (Chờ Công binh)",
        progress: 0,      // 0..100
        costPaid: { money: spec.cost.money || 0, oil: spec.cost.oil || 0 },
        queue: [],
        trainTimer: 0,
        jetSlots: [null, null, null, null, null],
        heliSlots: [null, null, null, null, null],
        mesh: mesh,
        scaffoldMesh: scaffoldMesh,
        selRing: selRing
      };

      if (typeId === "rally_camp" && Game.RallyCampManager && Game.RallyCampManager.initCampBuilding) {
        Game.RallyCampManager.initCampBuilding(b, null);
      }

      this.buildings.push(b);
      if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
      return b;
    },

    getBuildingById: function (id) {
      for (let i = 0; i < this.buildings.length; i++) {
        if (this.buildings[i].id === id) return this.buildings[i];
      }
      return null;
    },

    findBuildingAt: function (x, z) {
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.typeId === "rally_camp") {
          if (Math.abs(x - b.x) <= 40.5 && Math.abs(z - b.z) <= 36.5) return b;
          continue;
        }
        if (Math.hypot(x - b.x, z - b.z) <= b.radius + 3.5) {
          return b;
        }
      }
      return null;
    },

    // Điều động Công binh đang chọn hoặc Công binh rảnh gần nhất đến thi công
    dispatchEngineersToBuild: function (building) {
      let count = 0;
      const selectedEngs = Game.UnitManager.selectedUnits.filter(u => u.typeId === "engineer" && u.faction === "player");
      if (selectedEngs.length > 0) {
        for (let i = 0; i < selectedEngs.length; i++) {
          if (this.assignEngineerToBuilding(selectedEngs[i], building)) count++;
        }
        return count;
      }

      // Nếu không chọn công binh nào, tìm 1 công binh rảnh gần nhất
      let best = null;
      let bestDist = Infinity;
      const units = Game.UnitManager.units;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.faction === "player" && u.typeId === "engineer" && u.jobState === "idle") {
          const d = Math.hypot(u.x - building.x, u.z - building.z);
          if (d < bestDist) {
            best = u;
            bestDist = d;
          }
        }
      }
      if (best && this.assignEngineerToBuilding(best, building)) {
        count = 1;
      }
      return count;
    },

    assignEngineerToBuilding: function (unit, building) {
      if (!unit || unit.typeId !== "engineer" || !building) return false;
      if (building.state === "completed") {
        Game.HudController.showToast(building.name + " đã hoàn thành.", false);
        return false;
      }

      // Hủy nhiệm vụ khai thác cũ nếu có
      if (unit.assignedOilFieldId) {
        Game.LogisticsManager.cancelEngineerTask(unit);
      }

      // Tìm điểm đứng thi công ở viền công trường
      const angle = Math.atan2(unit.z - building.z, unit.x - building.x);
      const standDist = building.radius + 3.5;
      const tx = building.x + Math.cos(angle) * standDist;
      const tz = building.z + Math.sin(angle) * standDist;

      const path = Game.Navigation.findPath(unit.spec.moveClass, unit.x, unit.z, tx, tz);
      if (!path) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Công binh không tìm được đường tới công trường!", true);
        return false;
      }

      unit.assignedBuildingId = building.id;
      unit.jobState = "moving_to_build";
      unit.status = "Đang đến công trường (" + building.name + ")";
      unit.path = path;
      unit.moveTarget = path[0];
      return true;
    },

    cancelEngineerBuildTask: function (unit) {
      if (!unit) return;
      unit.assignedBuildingId = null;
      if (unit.jobState === "moving_to_build" || unit.jobState === "building") {
        unit.jobState = "idle";
        unit.status = "Đang chờ / Không có nhiệm vụ";
      }
    },

    // Hủy công trình đang xây dựng -> hoàn lại một phần tài nguyên (75%)
    cancelBuilding: function (building) {
      if (!building || building.state === "completed") return;
      const refundRate = Game.CONFIG.BUILDING.CANCEL_REFUND_RATIO;
      const refMoney = Math.floor((building.costPaid.money || 0) * refundRate);
      const refOil = Math.floor((building.costPaid.oil || 0) * refundRate);

      Game.EconomyManager.addResource("money", refMoney);
      Game.EconomyManager.addResource("oil", refOil);

      this.removeBuildingInternal(building, false);
      Game.HudController.showToast(
        "Đã hủy " + building.name + " (Hoàn " + refMoney + " Tiền" + (refOil > 0 ? ", " + refOil + " Dầu" : "") + ").",
        false
      );
    },

    // Phá hủy công trình (KHÔNG hoàn lại tài nguyên; trừ sức chứa nếu là Kho hậu cần)
    destroyBuilding: function (building) {
      if (!building) return;
      if (Game.EffectsManager && Game.EffectsManager.spawnBuildingCollapse) Game.EffectsManager.spawnBuildingCollapse(building);
      this.removeBuildingInternal(building, true);
      Game.HudController.showToast(building.name + " đã bị phá hủy!", true);
    },

    removeBuildingInternal: function (building, isDestroyed) {
      const scene = Game.Engine.scene;
      if (building.mesh) scene.remove(building.mesh);
      if (building.scaffoldMesh) scene.remove(building.scaffoldMesh);
      if (building.selRing) scene.remove(building.selRing);

      const wasPlayerBonus = (building.faction === "player" && building.state === "completed" && building.spec && (building.spec.storageBonus || building.spec.incomePerSec));

      // Giải phóng các Công binh đang xây công trình này
      const units = Game.UnitManager.units;
      for (let i = 0; i < units.length; i++) {
        if (units[i].assignedBuildingId === building.id) {
          this.cancelEngineerBuildTask(units[i]);
          units[i].path = [];
          units[i].moveTarget = null;
        }
      }

      const idx = this.buildings.indexOf(building);
      if (idx !== -1) this.buildings.splice(idx, 1);
      if (building.typeId === "rally_camp" && Game.RallyCampManager && Game.RallyCampManager.onCampRemoved) {
        Game.RallyCampManager.onCampRemoved(building);
      }
      if (wasPlayerBonus && Game.EconomyManager) {
        Game.EconomyManager.recalcCaps();
        Game.EconomyManager.recalcIncome();
        Game.EconomyManager.notifyHUD();
      }
      if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();
      if (Game.HudController && Game.HudController.refreshBuildDockIfActive) Game.HudController.refreshBuildDockIfActive();
      if (Game.HudController && Game.HudController.updateHQBar) Game.HudController.updateHQBar();

      if (Game.UnitManager.selectedBuilding === building) {
        Game.UnitManager.setSelection([], null, null, null);
      }
      if (Game.SaveManager && Game.SaveManager.markDirty) Game.SaveManager.markDirty();
      void isDestroyed;
    },

    getBuildersForBuilding: function (buildingId) {
      return Game.UnitManager.units.filter(
        u => u.faction === "player" && u.typeId === "engineer" && u.assignedBuildingId === buildingId && u.jobState === "building"
      );
    },

    hasCompletedBuilding: function (typeId, faction) {
      const fac = faction || "player";
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.faction === fac && b.typeId === typeId && b.state === "completed") return true;
      }
      return false;
    },

    // Trả về danh sách các đơn vị đã mở khóa (sẵn sàng cho G4)
    getUnlockedUnitNames: function (faction) {
      const fac = faction || "player";
      const unlocked = {};
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.faction === fac && b.state === "completed" && b.spec.unlocks) {
          b.spec.unlocks.forEach(name => { unlocked[name] = true; });
        }
      }
      return Object.keys(unlocked);
    },

    // Tìm sân bay đã hoàn thành còn chỗ đỗ cho fighter_jet (tối đa 5) hoặc helicopter (tối đa 5)
    findAvailableAirfield: function (unitTypeId, faction, preferredBuilding) {
      const fac = faction || "player";
      const slotKey = unitTypeId === "fighter_jet" ? "jetSlots" : "heliSlots";

      // Ưu tiên sân bay đang được chọn tuyển
      if (preferredBuilding && preferredBuilding.typeId === "airfield" && preferredBuilding.faction === fac && preferredBuilding.state === "completed") {
        const slots = preferredBuilding[slotKey];
        if (slots) {
          for (let s = 0; s < slots.length; s++) {
            if (slots[s] === null) return { airfield: preferredBuilding, slotIndex: s };
          }
        }
      }

      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.typeId === "airfield" && b.faction === fac && b.state === "completed") {
          const slots = b[slotKey];
          if (!slots) continue;
          for (let s = 0; s < slots.length; s++) {
            if (slots[s] === null) return { airfield: b, slotIndex: s };
          }
        }
      }
      return null;
    },

    // Tính tọa độ vị trí đỗ riêng biệt không chồng lấn cho 5 tiêm kích (phía Bắc) & 5 trực thăng (phía Nam)
    getAirfieldSlotWorldPos: function (airfield, unitTypeId, slotIndex) {
      const spreadX = (slotIndex - 2) * 16.5;
      const offsetZ = unitTypeId === "fighter_jet" ? -24.0 : 25.0;
      return {
        x: airfield.x + spreadX,
        z: airfield.z + offsetZ
      };
    },

    assignUnitToAirfieldSlot: function (airfield, unitTypeId, slotIndex, unitId) {
      if (!airfield) return;
      const slotKey = unitTypeId === "fighter_jet" ? "jetSlots" : "heliSlots";
      if (airfield[slotKey] && slotIndex >= 0 && slotIndex < airfield[slotKey].length) {
        airfield[slotKey][slotIndex] = unitId;
      }
    },

    releaseAirfieldSlot: function (unit) {
      if (!unit || !unit.homeAirfieldId) return;
      const b = this.getBuildingById(unit.homeAirfieldId);
      if (!b) return;
      const slotKey = unit.typeId === "fighter_jet" ? "jetSlots" : "heliSlots";
      if (b[slotKey]) {
        for (let s = 0; s < b[slotKey].length; s++) {
          if (b[slotKey][s] === unit.id) b[slotKey][s] = null;
        }
      }
    },

    // Tuyển quân từ Nhà chính hoặc Công trình đã hoàn thành (G4)
    recruitUnit: function (structure, unitTypeId) {
      if (!structure) return false;
      if (structure.state && structure.state !== "completed") {
        Game.SoundManager.playError();
        Game.HudController.showToast("Công trình chưa xây xong, chưa thể tuyển quân!", true);
        return false;
      }

      const unitSpec = this.getUnitSpecFor(unitTypeId, structure.faction || "player");
      if (!unitSpec) return false;

      const facRecruit = structure.faction || "player";
      const limRecruit = this.canRecruitUnitType(unitTypeId, facRecruit);
      if (!limRecruit.ok) {
        Game.SoundManager.playError();
        Game.HudController.showToast(limRecruit.reason, true);
        return false;
      }

      if (unitTypeId === "fighter_jet" || unitTypeId === "helicopter") {
        const fac = structure.faction || "player";
        const avail = this.findAvailableAirfield(unitTypeId, fac, structure);
        // Tính thêm số đơn vị cùng loại đang nằm trong hàng đợi của các sân bay
        let queuedSame = 0;
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.faction === fac && b.typeId === "airfield" && b.queue) {
            for (let q = 0; q < b.queue.length; q++) {
              if (b.queue[q].typeId === unitTypeId) queuedSame++;
            }
          }
        }
        let freeSlots = 0;
        const slotKey = unitTypeId === "fighter_jet" ? "jetSlots" : "heliSlots";
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.faction === fac && b.typeId === "airfield" && b.state === "completed" && b[slotKey]) {
            for (let s = 0; s < b[slotKey].length; s++) {
              if (b[slotKey][s] === null) freeSlots++;
            }
          }
        }
        if (!avail || freeSlots <= queuedSame) {
          Game.SoundManager.playError();
          Game.HudController.showToast("Sân bay đã đầy sức chứa (tối đa 5 Máy bay CĐ & 5 Trực thăng mỗi sân bay)!", true);
          return false;
        }
      }

      if (!Game.EconomyManager.canAfford(unitSpec.cost)) {
        Game.SoundManager.playError();
        Game.HudController.showToast(
          "Không đủ tài nguyên! Cần " + unitSpec.cost.money + " Tiền" + (unitSpec.cost.oil ? " và " + unitSpec.cost.oil + " Dầu." : "."),
          true
        );
        return false;
      }

      Game.EconomyManager.spendResources(unitSpec.cost);
      if (!structure.queue) structure.queue = [];
      structure.queue.push({ typeId: unitTypeId, name: unitSpec.name, totalTime: unitSpec.trainTime || 8 });
      if (structure.queue.length === 1) {
        structure.trainTimer = unitSpec.trainTime || 8;
      }

      if (Game.SoundManager.playRecruitStart) Game.SoundManager.playRecruitStart(); else Game.SoundManager.playPlace("infantry");
      Game.HudController.showToast("Đang tuyển: " + unitSpec.name + " (Hàng đợi: " + structure.queue.length + ")", false);
      if (Game.HudController && Game.HudController.tickLivePanel) Game.HudController.tickLivePanel(1.0);
      if (Game.SaveManager && Game.SaveManager.markDirty) Game.SaveManager.markDirty();
      return true;
    },

    updateProductionQueue: function (structure, simDt) {
      if (!structure || !structure.queue || structure.queue.length === 0) return;
      structure.trainTimer -= simDt;
      if (structure.trainTimer <= 0) {
        const job = structure.queue.shift();
        const fac = structure.faction || "player";
        let spawned = null;

        if (job.typeId === "fighter_jet" || job.typeId === "helicopter") {
          const slotInfo = this.findAvailableAirfield(job.typeId, fac, structure);
          if (slotInfo) {
            const pPos = this.getAirfieldSlotWorldPos(slotInfo.airfield, job.typeId, slotInfo.slotIndex);
            spawned = Game.UnitManager.spawnUnit(job.typeId, pPos.x, pPos.z, fac, true);
            if (spawned) {
              this.assignUnitToAirfieldSlot(slotInfo.airfield, job.typeId, slotInfo.slotIndex, spawned.id);
              spawned.homeAirfieldId = slotInfo.airfield.id;
              spawned.parkingSlot = slotInfo.slotIndex;
              spawned.parkingPos = { x: pPos.x, z: pPos.z };
              spawned.airState = "parked";
              spawned.status = "Sẵn sàng (Đỗ tại sân bay)";
              const groundY = Math.max(Game.MapData.getTerrainHeight(pPos.x, pPos.z), Game.CONFIG.WATER_LEVEL);
              spawned.y = groundY + 1.2;
              spawned.mesh.position.set(pPos.x, spawned.y, pPos.z);
            }
          }
        } else {
          // Tìm điểm xuất quân hợp lệ, KHÔNG chồng đè lên công trình hay bất kỳ xe/lính nào gần đó (G9-CP2)
          const uSpec = Game.getUnitSpec(job.typeId);
          const uSepR = (Game.UnitManager && Game.UnitManager.getSeparationRadius)
            ? Game.UnitManager.getSeparationRadius({ typeId: job.typeId, spec: uSpec })
            : ((uSpec ? uSpec.radius : 7) + 2);
          const baseR = (structure.radius || 16) + uSepR + 4.5;
          const allUnits = Game.UnitManager ? Game.UnitManager.units : [];

          outerSpawn:
          for (let ring = 0; ring < 4; ring++) {
            const spawnR = baseR + ring * (uSepR * 2.1);
            const steps = 16 + ring * 8;
            for (let attempt = 0; attempt < steps; attempt++) {
              // Ưu tiên xuất ra phía trước cổng xưởng (+Z)
              const a = Math.PI / 2 + (attempt % 2 === 0 ? 1 : -1) * Math.ceil(attempt / 2) * (Math.PI * 2 / steps);
              const sx = structure.x + Math.cos(a) * spawnR;
              const sz = structure.z + Math.sin(a) * spawnR;
              if (!uSpec || !Game.Navigation.canMoveTo(uSpec.moveClass, sx, sz).ok) continue;

              let overlaps = false;
              for (let k = 0; k < allUnits.length; k++) {
                const other = allUnits[k];
                if (other.spec.domain !== uSpec.domain) continue;
                const otherR = Game.UnitManager.getSeparationRadius ? Game.UnitManager.getSeparationRadius(other) : other.spec.radius;
                if (Math.hypot(sx - other.x, sz - other.z) < uSepR + otherR + 2.0) {
                  overlaps = true;
                  break;
                }
              }
              if (!overlaps) {
                spawned = Game.UnitManager.spawnUnit(job.typeId, sx, sz, fac, true);
                break outerSpawn;
              }
            }
          }
          if (!spawned) {
            spawned = Game.UnitManager.spawnUnit(job.typeId, structure.x, structure.z + baseR, fac, true);
          }
        }
        if (spawned) {
          const rallied = (Game.RallyCampManager && Game.RallyCampManager.onUnitRecruited)
            ? Game.RallyCampManager.onUnitRecruited(spawned)
            : false;
          if (Game.SoundManager.playRecruitReady) Game.SoundManager.playRecruitReady(); else Game.SoundManager.playPlace(spawned.spec.cat);
          Game.HudController.showToast(
            "Tuyển quân hoàn tất: " + spawned.spec.name + (rallied ? " — Đang về Trại tập trung!" : "!"),
            false
          );
        }
        if (structure.queue.length > 0) {
          structure.trainTimer = structure.queue[0].totalTime;
        }
      }
    },

    update: function (simDt) {
      const BCFG = Game.CONFIG.BUILDING;
      const units = Game.UnitManager.units;

      // 1. Kiểm tra Công binh đã tới sát công trường chưa
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.faction !== "player" || u.typeId !== "engineer") continue;
        if (!u.assignedBuildingId) continue;

        const b = this.getBuildingById(u.assignedBuildingId);
        if (!b || b.state === "completed") {
          this.cancelEngineerBuildTask(u);
          continue;
        }

        const dist = Math.hypot(u.x - b.x, u.z - b.z);
        if (u.jobState === "moving_to_build") {
          if (dist <= b.radius + BCFG.ENGINEER_BUILD_MARGIN) {
            u.path = [];
            u.moveTarget = null;
            u.jobState = "building";
            u.status = "Đang thi công (" + b.name + ")";
          }
        } else if (u.jobState === "building") {
          if (dist > b.radius + BCFG.ENGINEER_BUILD_MARGIN + 4) {
            this.assignEngineerToBuilding(u, b);
          }
        }
      }

      // 1.5 Cập nhật hàng đợi tuyển quân cho Nhà chính & các Công trình đã hoàn thành (G4)
      if (Game.MatchManager && Game.MatchManager.playerHQ) {
        this.updateProductionQueue(Game.MatchManager.playerHQ, simDt);
        if (Game.MatchManager.playerHQ.mesh && Game.MatchManager.playerHQ.mesh.userData.radarDish) {
          Game.MatchManager.playerHQ.mesh.userData.radarDish.rotation.y += simDt * 1.4;
        }
      }
      if (Game.MatchManager && Game.MatchManager.enemyHQ && Game.MatchManager.enemyHQ.mesh && Game.MatchManager.enemyHQ.mesh.userData.radarDish) {
        Game.MatchManager.enemyHQ.mesh.userData.radarDish.rotation.y += simDt * 1.4;
      }
      for (let i = 0; i < this.buildings.length; i++) {
        if (this.buildings[i].state === "completed") {
          this.updateProductionQueue(this.buildings[i], simDt);
          if (this.buildings[i].mesh && this.buildings[i].mesh.userData.radarDish) {
            this.buildings[i].mesh.userData.radarDish.rotation.y += simDt * 1.8;
          }
        }
      }

      // 2. Cập nhật tiến độ thi công từng công trình với hiệu suất giảm dần theo số Công binh
      const curve = BCFG.BUILD_EFFICIENCY_CURVE;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.state === "completed") continue;

        const builders = this.getBuildersForBuilding(b.id);
        const count = builders.length;

        if (count === 0) {
          if (b.progress > 0) {
            b.state = "paused";
            b.status = "Tạm dừng thi công (Thiếu Công binh)";
          } else {
            b.state = "pending";
            b.status = "Chưa xây dựng (Chờ Công binh)";
          }
          continue;
        }

        b.state = "building";
        const speedMult = curve[Math.min(count, curve.length) - 1];
        const deltaPct = (simDt * speedMult / b.spec.buildTime) * 100;
        b.progress = Math.min(100, b.progress + deltaPct);
        b.status = "Đang thi công (" + Math.floor(b.progress) + "%)";

        // Tăng dần chiều cao mô hình & HP theo tiến độ xây dựng
        const scaleY = 0.12 + 0.88 * (b.progress / 100);
        b.mesh.scale.set(1, scaleY, 1);
        b.hp = Math.min(b.maxHp, Math.floor(b.maxHp * (0.15 + 0.85 * (b.progress / 100))));

        if (b.progress >= 100) {
          b.progress = 100;
          b.state = "completed";
          b.status = "Hoàn thành";
          b.hp = b.maxHp;
          b.mesh.scale.set(1, 1, 1);
          if (b.scaffoldMesh) b.scaffoldMesh.visible = false;
          if (Game.Navigation && Game.Navigation.invalidateCache) Game.Navigation.invalidateCache();

          // Áp dụng tăng sức chứa kho & thu nhập động (chỉ tính cho công trình phe người chơi, không bao giờ cộng trùng)
          if (b.faction === "player" && Game.EconomyManager) {
            Game.EconomyManager.recalcCaps();
            Game.EconomyManager.recalcIncome();
            Game.EconomyManager.notifyHUD();
          }
          if (Game.HudController && Game.HudController.refreshBuildDockIfActive) Game.HudController.refreshBuildDockIfActive();
          if (Game.SaveManager && Game.SaveManager.markDirty) Game.SaveManager.markDirty();

          // Giải phóng Công binh sau khi xây xong
          builders.forEach(eng => this.cancelEngineerBuildTask(eng));
          if (Game.SoundManager.playBuildComplete) Game.SoundManager.playBuildComplete(); else Game.SoundManager.playPlace("air");
          Game.HudController.showToast("Hoàn thành xây dựng: " + b.name + "!", false);
        }
      }
    }
  };

  Game.BuildingManager = BuildingManager;
})(window);
