(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const UnitManager = {
    units: [],
    selectedUnits: [],
    selectedHQ: null,
    selectedOilField: null,
    selectedBuilding: null,
    placingTypeId: null,
    assignRouteMode: false,
    nextId: 1,
    placementRing: null,
    raycaster: null,
    mouseNDC: null,
    boxSelecting: false,
    boxStart: { x: 0, y: 0 },
    rightDownPos: { x: 0, y: 0 },
    elSelBox: null,

    init: function () {
      this.units = [];
      this.selectedUnits = [];
      this.selectedHQ = null;
      this.selectedOilField = null;
      this.selectedBuilding = null;
      this.placingTypeId = null;
      this.assignRouteMode = false;
      this.nextId = 1;
      this.raycaster = new THREE.Raycaster();
      this.mouseNDC = new THREE.Vector2();
      this.elSelBox = document.getElementById("selection-box");

      this.placementRing = new THREE.Mesh(
        new THREE.RingGeometry(1.0, 1.28, 32),
        new THREE.MeshBasicMaterial({ color: 0x62c4e8, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })
      );
      this.placementRing.rotation.x = -Math.PI / 2;
      this.placementRing.visible = false;
      Game.Engine.scene.add(this.placementRing);

      this.bindInput();
    },

    clearAllUnits: function () {
      const scene = Game.Engine.scene;
      for (let i = 0; i < this.units.length; i++) {
        scene.remove(this.units[i].mesh);
        scene.remove(this.units[i].selRing);
        if (this.units[i].hpBarGroup) scene.remove(this.units[i].hpBarGroup);
      }
      this.units = [];
      this.selectedUnits = [];
      this.selectedHQ = null;
      this.selectedOilField = null;
      this.selectedBuilding = null;
      this.assignRouteMode = false;
      this.nextId = 1;
      if (Game.SquadManager) Game.SquadManager.reset();
      if (Game.HudController) {
        Game.HudController.updateSelectionUI([], null, null, null);
      }
    },

    bindInput: function () {
      const canvas = Game.Engine.canvas;

      canvas.addEventListener("mousedown", (e) => {
        if (e.button === 0) {
          this.boxStart.x = e.clientX;
          this.boxStart.y = e.clientY;
          const isBoxMode = Game.SimState.boxSelectMode || e.shiftKey;
          if (isBoxMode && !this.placingTypeId && !this.assignRouteMode && !(Game.BuildingManager && Game.BuildingManager.placingTypeId)) {
            this.boxSelecting = true;
          }
        } else if (e.button === 2) {
          this.rightDownPos.x = e.clientX;
          this.rightDownPos.y = e.clientY;
        }
      });

      window.addEventListener("mousemove", (e) => {
        if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
          const pt = this.raycastGround(e.clientX, e.clientY);
          if (pt) Game.BuildingManager.updatePreview(pt.x, pt.z);
          return;
        }
        if (this.placingTypeId) {
          this.updatePlacementPreview(e.clientX, e.clientY);
          return;
        }
        if (this.boxSelecting && this.elSelBox) {
          const dx = Math.abs(e.clientX - this.boxStart.x);
          const dy = Math.abs(e.clientY - this.boxStart.y);
          if (dx > 8 || dy > 8) {
            const left = Math.min(this.boxStart.x, e.clientX);
            const top = Math.min(this.boxStart.y, e.clientY);
            this.elSelBox.style.display = "block";
            this.elSelBox.style.left = left + "px";
            this.elSelBox.style.top = top + "px";
            this.elSelBox.style.width = dx + "px";
            this.elSelBox.style.height = dy + "px";
          }
        }
      });

      window.addEventListener("mouseup", (e) => {
        if (e.button === 0) {
          if (Game.BuildingManager && Game.BuildingManager.placingTypeId && e.target === canvas) {
            const pt = this.raycastGround(e.clientX, e.clientY);
            if (pt) Game.BuildingManager.confirmPlacement(pt.x, pt.z);
            return;
          }
          if (this.placingTypeId && e.target === canvas) {
            const pt = this.raycastGround(e.clientX, e.clientY);
            if (pt) this.spawnUnit(this.placingTypeId, pt.x, pt.z, "player", false);
            return;
          }
          if (this.assignRouteMode && e.target === canvas) {
            const pt = this.raycastGround(e.clientX, e.clientY);
            if (pt) this.finishAssignRouteClick(pt.x, pt.z);
            return;
          }
          if (this.boxSelecting) {
            this.boxSelecting = false;
            if (this.elSelBox) this.elSelBox.style.display = "none";
            const dx = Math.abs(e.clientX - this.boxStart.x);
            const dy = Math.abs(e.clientY - this.boxStart.y);
            if (dx > 8 || dy > 8) {
              this.selectUnitsInScreenBox(this.boxStart.x, this.boxStart.y, e.clientX, e.clientY);
            } else if (e.target === canvas) {
              this.handleSingleLeftClick(e.clientX, e.clientY);
            }
          } else if (e.target === canvas) {
            const moved = Math.hypot(e.clientX - this.boxStart.x, e.clientY - this.boxStart.y);
            if (moved <= 6) {
              this.handleSingleLeftClick(e.clientX, e.clientY);
            }
          }
        } else if (e.button === 2 && e.target === canvas) {
          const moved = Math.hypot(e.clientX - this.rightDownPos.x, e.clientY - this.rightDownPos.y);
          if (moved <= 6) {
            this.handleRightClick(e.clientX, e.clientY);
          }
        }
      });

      // TỐI ƯU CẢM ỨNG ĐIỆN THOẠI
      let touchStart = null;
      let touchBoxActive = false;

      canvas.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1) {
          const t = e.touches[0];
          touchStart = { x: t.clientX, y: t.clientY };

          if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
            const pt = this.raycastGround(t.clientX, t.clientY);
            if (pt) Game.BuildingManager.updatePreview(pt.x, pt.z);
            return;
          }
          if (this.placingTypeId) {
            this.updatePlacementPreview(t.clientX, t.clientY);
            return;
          }
          if (Game.SimState.boxSelectMode && !this.assignRouteMode) {
            touchBoxActive = true;
          }
        } else {
          touchStart = null;
          touchBoxActive = false;
          if (this.elSelBox) this.elSelBox.style.display = "none";
        }
      }, { passive: true });

      canvas.addEventListener("touchmove", (e) => {
        if (!touchStart || e.touches.length !== 1) return;
        const t = e.touches[0];

        if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
          const pt = this.raycastGround(t.clientX, t.clientY);
          if (pt) Game.BuildingManager.updatePreview(pt.x, pt.z);
          return;
        }
        if (this.placingTypeId) {
          this.updatePlacementPreview(t.clientX, t.clientY);
          return;
        }
        if (touchBoxActive && this.elSelBox) {
          const dx = Math.abs(t.clientX - touchStart.x);
          const dy = Math.abs(t.clientY - touchStart.y);
          if (dx > 10 || dy > 10) {
            this.elSelBox.style.display = "block";
            this.elSelBox.style.left = Math.min(touchStart.x, t.clientX) + "px";
            this.elSelBox.style.top = Math.min(touchStart.y, t.clientY) + "px";
            this.elSelBox.style.width = dx + "px";
            this.elSelBox.style.height = dy + "px";
          }
        }
      }, { passive: true });

      canvas.addEventListener("touchend", (e) => {
        if (!touchStart || e.changedTouches.length !== 1) return;
        const tx = e.changedTouches[0].clientX;
        const ty = e.changedTouches[0].clientY;
        const moved = Math.hypot(tx - touchStart.x, ty - touchStart.y);

        if (touchBoxActive) {
          touchBoxActive = false;
          if (this.elSelBox) this.elSelBox.style.display = "none";
          if (moved > 12) {
            this.selectUnitsInScreenBox(touchStart.x, touchStart.y, tx, ty);
            touchStart = null;
            return;
          }
        }

        if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
          const pt = this.raycastGround(tx, ty);
          if (pt) Game.BuildingManager.confirmPlacement(pt.x, pt.z);
          touchStart = null;
          return;
        }
        if (this.placingTypeId) {
          const pt = this.raycastGround(tx, ty);
          if (pt) this.spawnUnit(this.placingTypeId, pt.x, pt.z, "player", false);
          touchStart = null;
          return;
        }
        if (this.assignRouteMode) {
          const pt = this.raycastGround(tx, ty);
          if (pt) this.finishAssignRouteClick(pt.x, pt.z);
          touchStart = null;
          return;
        }

        if (moved < 14) {
          const pt = this.raycastGround(tx, ty);
          if (this.selectedUnits.length > 0) {
            const hitEnemy = this.pickUnitAtScreen(tx, ty, "enemy");
            if (hitEnemy) {
              this.handleRightClick(tx, ty);
              touchStart = null;
              return;
            }
            const hitUnit = this.pickUnitAtScreen(tx, ty, "player");
            const hitHQ = pt && Game.MatchManager && Game.MatchManager.playerHQ &&
              Math.hypot(pt.x - Game.MatchManager.playerHQ.x, pt.z - Game.MatchManager.playerHQ.z) <= Game.MatchManager.playerHQ.radius + 3;
            const hitBld = pt && Game.BuildingManager && Game.BuildingManager.findBuildingAt(pt.x, pt.z);

            if (hitUnit) {
              this.setSelection([hitUnit], null, null, null);
            } else if (hitHQ) {
              this.setSelection([], Game.MatchManager.playerHQ, null, null);
            } else if (hitBld && hitBld.state === "completed") {
              this.setSelection([], null, null, hitBld);
            } else {
              this.handleRightClick(tx, ty);
            }
          } else {
            this.handleSingleLeftClick(tx, ty);
          }
        }
        touchStart = null;
      });
    },

    setPlacingType: function (typeId) {
      this.placingTypeId = typeId;
      this.assignRouteMode = false;
      const canvas = Game.Engine.canvas;
      if (typeId) {
        canvas.classList.add("placing");
        const spec = Game.getUnitSpec(typeId);
        if (spec) {
          this.placementRing.scale.setScalar(spec.radius);
          this.placementRing.visible = true;
        }
      } else {
        canvas.classList.remove("placing");
        this.placementRing.visible = false;
      }
    },

    startAssignRouteMode: function () {
      if (this.selectedUnits.length === 0) return;
      this.placingTypeId = null;
      this.placementRing.visible = false;
      this.assignRouteMode = true;
      Game.Engine.canvas.classList.add("placing");
      Game.HudController.showToast("Click trái vào một Mỏ dầu để phân công tuyến vận chuyển (Chuột phải để hủy).", false);
    },

    cancelSpecialModes: function () {
      this.setPlacingType(null);
      this.assignRouteMode = false;
      Game.Engine.canvas.classList.remove("placing");
    },

    findOilFieldAt: function (x, z) {
      const mm = Game.MatchManager;
      if (!mm || !mm.oilFields) return null;
      for (let i = 0; i < mm.oilFields.length; i++) {
        const f = mm.oilFields[i];
        if (Math.hypot(x - f.x, z - f.z) <= f.radius + 5.5) {
          return f;
        }
      }
      return null;
    },

    finishAssignRouteClick: function (x, z) {
      const field = this.findOilFieldAt(x, z);
      if (!field) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Hãy click đúng vào một Mỏ dầu!", true);
        return;
      }
      for (let i = 0; i < this.selectedUnits.length; i++) {
        const u = this.selectedUnits[i];
        if (u.typeId === "oil_truck") {
          Game.LogisticsManager.assignTruckToField(u, field);
        } else if (u.typeId === "engineer") {
          Game.LogisticsManager.assignEngineerToField(u, field);
        }
      }
      this.cancelSpecialModes();
      Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
    },

    // Chọn chính xác đơn vị theo tọa độ màn hình (click trực tiếp vào máy bay trên trời)
    pickUnitAtScreen: function (clientX, clientY, factionFilter) {
      const cam = Game.Engine.camera;
      const w = window.innerWidth;
      const h = window.innerHeight;

      this.mouseNDC.x = (clientX / w) * 2 - 1;
      this.mouseNDC.y = -(clientY / h) * 2 + 1;
      this.raycaster.setFromCamera(this.mouseNDC, cam);

      const candidateMeshes = [];
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (factionFilter && u.faction !== factionFilter) continue;
        if (!u.mesh.visible) continue;
        candidateMeshes.push(u.mesh);
      }
      if (candidateMeshes.length > 0) {
        const hits = this.raycaster.intersectObjects(candidateMeshes, true);
        if (hits.length > 0) {
          let obj = hits[0].object;
          while (obj) {
            if (obj.userData && obj.userData.unitRef) return obj.userData.unitRef;
            obj = obj.parent;
          }
        }
      }

      let best = null;
      let bestPx = 38;
      const v = new THREE.Vector3();
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (factionFilter && u.faction !== factionFilter) continue;
        if (!u.mesh.visible) continue;
        v.set(u.x, u.y + 1.2, u.z).project(cam);
        if (v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        const dPx = Math.hypot(clientX - sx, clientY - sy);
        if (dPx < bestPx) {
          bestPx = dPx;
          best = u;
        }
      }
      return best;
    },

    raycastGround: function (clientX, clientY) {
      const terrainMesh = Game.TerrainBuilder.terrainMesh;
      if (!terrainMesh) return null;
      this.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
      this.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.mouseNDC, Game.Engine.camera);
      const hits = this.raycaster.intersectObject(terrainMesh, false);
      return hits.length > 0 ? hits[0].point : null;
    },

    updatePlacementPreview: function (clientX, clientY) {
      const pt = this.raycastGround(clientX, clientY);
      if (!pt || !this.placingTypeId) return;
      const spec = Game.getUnitSpec(this.placingTypeId);
      const check = Game.Navigation.canMoveTo(spec.moveClass, pt.x, pt.z);
      const y = Math.max(Game.MapData.getTerrainHeight(pt.x, pt.z), Game.CONFIG.WATER_LEVEL) + 0.35;
      this.placementRing.position.set(pt.x, y, pt.z);
      this.placementRing.material.color.setHex(check.ok ? 0x73e084 : 0xe86458);
    },

    spawnUnit: function (typeId, x, z, faction, silent) {
      const spec = Game.getUnitSpec(typeId);
      if (!spec) return null;

      if (!silent) {
        const check = Game.Navigation.canMoveTo(spec.moveClass, x, z);
        if (!check.ok) {
          Game.SoundManager.playError();
          Game.HudController.showToast(check.reason, true);
          return null;
        }
      }

      const model = Game.ModelFactory.createModel(typeId);
      const groundY = Game.MapData.isOnBridge(x, z)
        ? Game.MapData.getBridgeDeckY(x, z)
        : Math.max(Game.MapData.getTerrainHeight(x, z), Game.CONFIG.WATER_LEVEL);
      const y = spec.domain === "air" ? Math.max(groundY, 0) + (spec.altitude || 22) : groundY;

      model.position.set(x, y, z);
      model.rotation.y = faction === "enemy" ? 0 : Math.PI;
      Game.Engine.scene.add(model);

      const selRing = new THREE.Mesh(
        new THREE.RingGeometry(spec.radius * 0.85, spec.radius * 1.06, 28),
        new THREE.MeshBasicMaterial({ color: 0x8cd973, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
      );
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.set(x, groundY + 0.32, z);
      selRing.visible = false;
      Game.Engine.scene.add(selRing);

      const hpBarGroup = new THREE.Group();
      const hpBg = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 0.72),
        new THREE.MeshBasicMaterial({ color: 0x111412, side: THREE.DoubleSide })
      );
      const hpFill = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 0.48),
        new THREE.MeshBasicMaterial({ color: faction === "enemy" ? 0xe05246 : 0x62d974, side: THREE.DoubleSide })
      );
      hpFill.position.z = 0.02;
      hpBarGroup.add(hpBg, hpFill);
      hpBarGroup.position.set(x, y + (spec.domain === "air" ? 6.8 : 8.2), z);
      hpBarGroup.visible = faction === "enemy";
      Game.Engine.scene.add(hpBarGroup);

      const unit = {
        id: this.nextId++,
        typeId: typeId,
        faction: faction || "player",
        spec: spec,
        mesh: model,
        selRing: selRing,
        hpBarGroup: hpBarGroup,
        hpBarFill: hpFill,
        attackTarget: null,
        fireTimer: 0,
        x: x,
        y: y,
        z: z,
        hp: spec.hp,
        maxHp: spec.hp,
        status: typeId === "oil_truck" ? "Không có tuyến vận chuyển" : "Đang chờ / Không có nhiệm vụ",
        jobState: "idle",
        assignedOilFieldId: null,
        assignedBuildingId: null,
        carryingOil: 0,
        deliverTimer: 0,
        path: [],
        moveTarget: null,
        cooldown: 0,
        icbmExpended: false,
        bombsExpended: false
      };

      model.userData.unitRef = unit;
      this.units.push(unit);
      if (!silent) {
        Game.SoundManager.playPlace(spec.cat);
        this.setSelection([unit], null, null, null);
        Game.HudController.showToast("Đã đặt thử: " + spec.name, false);
      } else {
        Game.HudController.updateSelectionUI(this.selectedUnits, this.selectedHQ, this.selectedOilField, this.selectedBuilding);
      }
      return unit;
    },

    setSelection: function (unitList, hqObj, oilFieldObj, buildingObj) {
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        for (let i = 0; i < Game.BuildingManager.buildings.length; i++) {
          Game.BuildingManager.buildings[i].selRing.visible = false;
        }
      }
      for (let i = 0; i < this.units.length; i++) {
        this.units[i].selRing.visible = false;
      }
      this.selectedUnits = unitList || [];
      this.selectedHQ = hqObj || null;
      this.selectedOilField = oilFieldObj || null;
      this.selectedBuilding = buildingObj || null;
      if (this.selectedBuilding && this.selectedBuilding.selRing) this.selectedBuilding.selRing.visible = true;

      for (let i = 0; i < this.selectedUnits.length; i++) {
        this.selectedUnits[i].selRing.visible = true;
      }

      // Tự động di chuyển camera tới đơn vị (hoặc tâm nhóm/tổ đội) vừa được chọn
      if (this.selectedUnits.length > 0 && Game.CameraController) {
        let sx = 0, sz = 0;
        for (let i = 0; i < this.selectedUnits.length; i++) {
          sx += this.selectedUnits[i].x;
          sz += this.selectedUnits[i].z;
        }
        Game.CameraController.jumpTo(sx / this.selectedUnits.length, sz / this.selectedUnits.length);
      }

      Game.HudController.updateSelectionUI(this.selectedUnits, this.selectedHQ, this.selectedOilField, this.selectedBuilding);
    },

    handleSingleLeftClick: function (clientX, clientY) {
      // 1. Chọn đơn vị người chơi (click trực tiếp máy bay trên trời hoặc quân mặt đất)
      const best = this.pickUnitAtScreen(clientX, clientY, "player");
      if (best) {
        this.setSelection([best], null, null, null);
        return;
      }

      const pt = this.raycastGround(clientX, clientY);
      if (!pt) return;

      // 2. Chọn Công trình người chơi
      const bld = Game.BuildingManager && Game.BuildingManager.findBuildingAt(pt.x, pt.z);
      if (bld && bld.faction === "player") {
        this.setSelection([], null, null, bld);
        return;
      }

      // 3. Chọn Mỏ dầu (nếu đã khám phá)
      const oil = this.findOilFieldAt(pt.x, pt.z);
      if (oil && Game.FogOfWar.getStateAtWorld(oil.x, oil.z) > 0) {
        this.setSelection([], null, oil, null);
        return;
      }

      // 4. Chọn Nhà chính người chơi
      const hq = Game.MatchManager && Game.MatchManager.playerHQ;
      if (hq && Math.hypot(pt.x - hq.x, pt.z - hq.z) <= hq.radius + 3) {
        this.setSelection([], hq, null, null);
        return;
      }

      this.setSelection([], null, null, null);
    },

    selectUnitsInScreenBox: function (x1, y1, x2, y2) {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);

      const cam = Game.Engine.camera;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const picked = [];
      const v = new THREE.Vector3();

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.faction !== "player") continue;
        v.set(u.x, u.y + 1.2, u.z).project(cam);
        if (v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
          picked.push(u);
        }
      }

      this.setSelection(picked, null, null, null);
    },

    // Hàm ra lệnh dùng chung cho cả Bản đồ 3D và Minimap (Mục tiêu 1 & 4)
    issueCommandAtWorld: function (wx, wz, fromMinimap) {
      if (this.selectedUnits.length === 0) return false;

      // Mục tiêu 1: Kiểm tra Fog of War — chỉ Lính trinh sát (recon) mới được đi vào vùng đen chưa khám phá
      const isUnexplored = Game.FogOfWar && Game.FogOfWar.getStateAtWorld(wx, wz) === 0;
      if (isUnexplored) {
        const hasRecon = this.selectedUnits.some(u => u.typeId === "recon");
        if (!hasRecon) {
          Game.SoundManager.playError();
          Game.HudController.showToast("Chưa trinh sát (Hãy dùng Lính trinh sát để mở bản đồ)", true);
          return false;
        }
      }

      // Kiểm tra mục tiêu Nhà chính địch
      const eHQ = Game.MatchManager && Game.MatchManager.enemyHQ;
      if (eHQ && eHQ.hp > 0 && Math.hypot(wx - eHQ.x, wz - eHQ.z) <= eHQ.radius + 6) {
        for (let i = 0; i < this.selectedUnits.length; i++) {
          const u = this.selectedUnits[i];
          if (Game.CombatManager && Game.CombatManager.canUnitHitTarget(u, eHQ)) {
            u.attackTarget = eHQ;
            u.status = "Tấn công Nhà chính địch";
          }
        }
        Game.SoundManager.playMoveOrder("ground");
        Game.HudController.showToast("Ra lệnh tấn công Nhà chính đối phương!", false);
        Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        return true;
      }

      // Kiểm tra Công trường đang xây -> Điều Công binh đến thi công
      const targetBld = Game.BuildingManager && Game.BuildingManager.findBuildingAt(wx, wz);
      if (targetBld && targetBld.faction === "player" && targetBld.state !== "completed") {
        let builtAny = false;
        for (let i = 0; i < this.selectedUnits.length; i++) {
          const u = this.selectedUnits[i];
          if (u.typeId === "engineer" && Game.BuildingManager.assignEngineerToBuilding(u, targetBld)) {
            builtAny = true;
          }
        }
        if (builtAny) {
          Game.SoundManager.playMoveOrder("infantry");
          Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
          return true;
        }
      }

      // Kiểm tra Mỏ dầu -> Khai thác / Phân công Xe dầu
      const oil = this.findOilFieldAt(wx, wz);
      if (oil && Game.FogOfWar.getStateAtWorld(oil.x, oil.z) > 0) {
        let assignedAny = false;
        for (let i = 0; i < this.selectedUnits.length; i++) {
          const u = this.selectedUnits[i];
          if (u.typeId === "engineer") {
            if (Game.LogisticsManager.assignEngineerToField(u, oil)) assignedAny = true;
          } else if (u.typeId === "oil_truck") {
            if (Game.LogisticsManager.assignTruckToField(u, oil)) assignedAny = true;
          }
        }
        if (assignedAny) {
          Game.SoundManager.playMoveOrder("infantry");
          Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
          return true;
        }
      }

      // Di chuyển đội hình theo đường A* (né nhà, cây, vật cản, qua sông bằng cầu)
      const count = this.selectedUnits.length;
      const cols = Math.ceil(Math.sqrt(count));
      let movedAny = false;
      let lastError = "";

      for (let i = 0; i < count; i++) {
        const u = this.selectedUnits[i];
        if (isUnexplored && u.typeId !== "recon") {
          lastError = "Chưa trinh sát (chỉ Trinh sát đi vào vùng đen).";
          continue;
        }
        if (u.spec.spd <= 0) {
          lastError = u.spec.name + " là đơn vị cố định.";
          continue;
        }
        // Bệ phòng không cố định chỉ được di chuyển quanh Nhà chính (bán kính 160m) để bảo vệ căn cứ
        if (u.typeId === "fixed_aa" && Game.MatchManager && Game.MatchManager.playerHQ) {
          const hq = Game.MatchManager.playerHQ;
          const distFromHQ = Math.hypot(wx - hq.x, wz - hq.z);
          if (distFromHQ > 160) {
            lastError = "Bệ phòng không chỉ di chuyển bảo vệ quanh Nhà chính (tối đa 160m).";
            continue;
          }
        }
        if (u.typeId === "engineer") {
          if (u.assignedOilFieldId) Game.LogisticsManager.cancelEngineerTask(u);
          if (u.assignedBuildingId) Game.BuildingManager.cancelEngineerBuildTask(u);
        }

        const row = Math.floor(i / cols);
        const col = i % cols;
        const spacing = Math.max(6.0, u.spec.radius * 2.4);
        const tx = wx + (col - (cols - 1) / 2) * spacing;
        const tz = wz + (row - (Math.ceil(count / cols) - 1) / 2) * spacing;

        const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, tx, tz);
        if (!path) {
          const why = Game.Navigation.canMoveTo(u.spec.moveClass, tx, tz);
          lastError = why.ok ? "Không tìm được đường đi hợp lệ tới vị trí này." : why.reason;
          continue;
        }

        u.attackTarget = null;
        u.path = path;
        u.moveTarget = path[0];
        u.status = "Đang di chuyển";
        movedAny = true;
      }

      if (movedAny) {
        for (let i = 0; i < this.selectedUnits.length; i++) {
          if (this.selectedUnits[i].selRing) this.selectedUnits[i].selRing.visible = true;
        }
        Game.SoundManager.playMoveOrder(this.selectedUnits[0].spec.cat);
        if (fromMinimap) {
          Game.HudController.showToast("Đã ra lệnh di chuyển trên Minimap (" + count + " đơn vị).", false);
        }
        Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        return true;
      } else if (lastError) {
        Game.SoundManager.playError();
        Game.HudController.showToast(lastError, true);
      }
      return false;
    },

    handleRightClick: function (clientX, clientY) {
      if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
        Game.BuildingManager.cancelPlacement();
        Game.HudController.clearDockSelection();
        return;
      }
      if (this.placingTypeId || this.assignRouteMode) {
        this.cancelSpecialModes();
        Game.HudController.clearDockSelection();
        return;
      }
      if (this.selectedUnits.length === 0) return;

      // Kiểm tra chuột phải / chạm vào ĐƠN VỊ ĐỊCH (kể cả máy bay địch trên trời)
      const enemyUnit = this.pickUnitAtScreen(clientX, clientY, "enemy");
      if (enemyUnit) {
        for (let i = 0; i < this.selectedUnits.length; i++) {
          const u = this.selectedUnits[i];
          if (Game.CombatManager && Game.CombatManager.canUnitHitTarget(u, enemyUnit)) {
            u.attackTarget = enemyUnit;
            u.status = "Tấn công " + enemyUnit.spec.name;
          }
        }
        Game.SoundManager.playMoveOrder("ground");
        Game.HudController.showToast("Ra lệnh tấn công: " + enemyUnit.spec.name, false);
        Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        return;
      }

      const pt = this.raycastGround(clientX, clientY);
      if (!pt) return;
      this.issueCommandAtWorld(pt.x, pt.z, false);
    },

    triggerSelectedAction: function () {
      if (this.selectedUnits.length !== 1) return;
      const u = this.selectedUnits[0];
      if (!u) return;

      if (u.typeId === "engineer") {
        const nearest = Game.MatchManager.findNearestOilField(u.x, u.z);
        if (nearest) {
          Game.LogisticsManager.assignEngineerToField(u, nearest);
          Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        } else {
          Game.HudController.showToast("Không còn mỏ dầu nào khả dụng!", true);
        }
        return;
      }

      if (u.typeId === "oil_truck") {
        this.startAssignRouteMode();
        return;
      }

      if (!u.spec.action) return;
      if (u.cooldown > 0) {
        Game.HudController.showToast("Đang hồi chiêu (" + u.cooldown.toFixed(1) + "s)...", true);
        return;
      }

      const anim = u.mesh.userData.anim || {};
      const forward = new THREE.Vector3(Math.sin(u.mesh.rotation.y), 0, Math.cos(u.mesh.rotation.y));
      u.mesh.updateMatrixWorld(true);

      if (u.spec.action === "fire_infantry" || u.spec.action === "fire_cannon") {
        const heavy = u.spec.action === "fire_cannon";
        (anim.muzzleAnchors || []).forEach(a => {
          const wp = new THREE.Vector3();
          a.getWorldPosition(wp);
          Game.EffectsManager.spawnMuzzleFlash(wp, forward, heavy);
        });
        if (heavy) Game.SoundManager.playCannonFire();
        else Game.SoundManager.playRifleFire();
        u.cooldown = heavy ? 1.4 : 0.65;
        u.status = "Đang khai hỏa";
      } else if (u.spec.action === "drop_bomb") {
        if (u.bombsExpended) {
          Game.SoundManager.playError();
          Game.HudController.showToast("Tiêm kích đã hết bom!", true);
          return;
        }
        u.bombsExpended = true;
        (anim.bombMeshes || []).forEach(bm => { bm.visible = false; });
        (anim.bombAnchors || []).forEach(ba => {
          const wp = new THREE.Vector3();
          ba.getWorldPosition(wp);
          Game.EffectsManager.dropBomb(wp, forward);
        });
        Game.SoundManager.playBombDrop();
        u.cooldown = 1.5;
        u.status = "Đã thả bom";
      } else if (u.spec.action === "icbm") {
        if (u.icbmExpended) {
          Game.SoundManager.playError();
          Game.HudController.showToast("Ống phóng ICBM đã trống!", true);
          return;
        }
        u.icbmExpended = true;
        anim.erectTarget = -Math.PI / 2;
        u.status = "Đang dựng bệ ICBM";
        u.cooldown = 2.0;
        Game.SoundManager.playICBMLaunch();
        setTimeout(() => {
          if (!u.mesh.parent) return;
          (anim.icbmMissiles || []).forEach(m => { m.visible = false; });
          u.mesh.updateMatrixWorld(true);
          const lp = new THREE.Vector3();
          if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
          else lp.set(u.x, u.y + 5, u.z);
          Game.EffectsManager.launchMissile(lp, true, false);
          u.status = "Đã phóng (Ống trống)";
          Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        }, 750);
      } else {
        const lp = new THREE.Vector3();
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        else lp.set(u.x, u.y + 3.5, u.z);
        Game.SoundManager.playMissileLaunch();
        Game.EffectsManager.launchMissile(lp, false, u.spec.action === "intercept");
        u.cooldown = 2.5;
        u.status = "Đang phóng";
      }

      Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
    },

    triggerSecondaryAction: function () {
      if (this.selectedUnits.length !== 1) return;
      const u = this.selectedUnits[0];
      if (u.typeId === "engineer") {
        Game.LogisticsManager.cancelEngineerTask(u);
        Game.HudController.showToast("Đã hủy nhiệm vụ khai thác của Công binh.", false);
      } else if (u.typeId === "oil_truck") {
        Game.LogisticsManager.cancelTruckRoute(u);
        Game.HudController.showToast("Đã hủy tuyến vận chuyển của Xe chở dầu.", false);
      }
      Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
    },

    destroyUnit: function (unit) {
      if (!unit) return;
      const scene = Game.Engine.scene;
      Game.LogisticsManager.onUnitRemoved(unit);
      if (Game.SquadManager) Game.SquadManager.onUnitRemoved(unit);
      scene.remove(unit.mesh);
      scene.remove(unit.selRing);
      if (unit.hpBarGroup) scene.remove(unit.hpBarGroup);
      const idx = this.units.indexOf(unit);
      if (idx !== -1) this.units.splice(idx, 1);
      const sIdx = this.selectedUnits.indexOf(unit);
      if (sIdx !== -1) {
        this.selectedUnits.splice(sIdx, 1);
        Game.HudController.updateSelectionUI(this.selectedUnits, this.selectedHQ, this.selectedOilField, this.selectedBuilding);
      }
    },

    deleteSelectedUnits: function () {
      const scene = Game.Engine.scene;
      for (let i = 0; i < this.selectedUnits.length; i++) {
        const u = this.selectedUnits[i];
        Game.LogisticsManager.onUnitRemoved(u);
        if (Game.SquadManager) Game.SquadManager.onUnitRemoved(u);
        const idx = this.units.indexOf(u);
        if (idx !== -1) {
          scene.remove(u.mesh);
          scene.remove(u.selRing);
          if (u.hpBarGroup) scene.remove(u.hpBarGroup);
          this.units.splice(idx, 1);
        }
      }
      if (this.selectedBuilding) {
        Game.BuildingManager.destroyBuilding(this.selectedBuilding);
      }
      this.setSelection([], null, null, null);
    },

    zoomToSelected: function () {
      if (this.selectedUnits.length > 0) {
        const u = this.selectedUnits[0];
        Game.CameraController.jumpTo(u.x, u.z);
        Game.CameraController.desiredZoom = Math.max(Game.CONFIG.MIN_ZOOM, u.spec.radius * 8.0);
      } else if (this.selectedHQ) {
        Game.CameraController.jumpTo(this.selectedHQ.x, this.selectedHQ.z);
        Game.CameraController.desiredZoom = 68;
      } else if (this.selectedOilField) {
        Game.CameraController.jumpTo(this.selectedOilField.x, this.selectedOilField.z);
        Game.CameraController.desiredZoom = 60;
      } else if (this.selectedBuilding) {
        Game.CameraController.jumpTo(this.selectedBuilding.x, this.selectedBuilding.z);
        Game.CameraController.desiredZoom = 65;
      }
    },

    // Chống đè lên nhau giữa các đơn vị (Mục tiêu 4)
    applyUnitSeparation: function (simDt) {
      const len = this.units.length;
      if (len < 2) return;
      const Nav = Game.Navigation;
      const MapData = Game.MapData;

      for (let i = 0; i < len; i++) {
        const a = this.units[i];
        if (a.spec.spd <= 0 || (a.typeId === "fixed_aa" && !a.moveTarget)) continue; // Bệ phòng không đứng yên không bị đẩy

        let pushX = 0;
        let pushZ = 0;

        for (let j = 0; j < len; j++) {
          if (i === j) continue;
          const b = this.units[j];
          if (a.spec.domain !== b.spec.domain) continue; // Không quân không va chạm mặt đất

          const dx = a.x - b.x;
          const dz = a.z - b.z;
          const dist = Math.hypot(dx, dz);
          const minDist = (a.spec.radius + b.spec.radius) * 0.92;

          if (dist < minDist) {
            const safeDist = dist > 0.05 ? dist : 0.05;
            const overlap = (minDist - safeDist) / minDist;
            const nx = dist > 0.05 ? dx / safeDist : Math.cos(i * 1.7 + j);
            const nz = dist > 0.05 ? dz / safeDist : Math.sin(i * 1.7 + j);
            pushX += nx * overlap;
            pushZ += nz * overlap;
          }
        }

        if (pushX !== 0 || pushZ !== 0) {
          const step = Math.min(2.2, Math.hypot(pushX, pushZ)) * 4.5 * simDt;
          const mag = Math.hypot(pushX, pushZ);
          const nx = a.x + (pushX / mag) * step;
          const nz = a.z + (pushZ / mag) * step;
          const check = Nav.canMoveTo(a.spec.moveClass, nx, nz, true);
          if (check.ok) {
            a.x = nx;
            a.z = nz;
            const rawH = MapData.getTerrainHeight(a.x, a.z);
            const surfaceY = MapData.isOnBridge(a.x, a.z)
              ? MapData.getBridgeDeckY(a.x, a.z)
              : (check.inWater ? Game.CONFIG.WATER_LEVEL - 0.15 : rawH);
            a.y = a.spec.domain === "air" ? Math.max(surfaceY, 0) + (a.spec.altitude || 22) : surfaceY;
            a.mesh.position.set(a.x, a.y, a.z);
            a.selRing.position.set(a.x, Math.max(surfaceY, Game.CONFIG.WATER_LEVEL) + 0.32, a.z);
          }
        }
      }
    },

    update: function (simDt) {
      const MapData = Game.MapData;
      const Nav = Game.Navigation;

      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        const anim = u.mesh.userData.anim || {};

        if (u.cooldown > 0) {
          u.cooldown = Math.max(0, u.cooldown - simDt);
          if (u.cooldown === 0 && !u.moveTarget && u.jobState === "idle" && !u.icbmExpended && !u.bombsExpended) {
            u.status = "Sẵn sàng";
          }
        }

        if (anim.rotor) anim.rotor.rotation.y += simDt * 18;
        if (anim.rotorLod) anim.rotorLod.rotation.y += simDt * 18;
        if (anim.radarDish) anim.radarDish.rotation.y += simDt * 2.2;
        if (anim.radarDishLod) anim.radarDishLod.rotation.y += simDt * 2.2;
        if (anim.erector && anim.erectTarget !== undefined) {
          const nextRot = anim.erector.rotation.x + (anim.erectTarget - anim.erector.rotation.x) * Math.min(1, simDt * 4.5);
          anim.erector.rotation.x = nextRot;
          if (anim.erectorLod) anim.erectorLod.rotation.x = nextRot;
        }

        if (u.moveTarget) {
          const dx = u.moveTarget.x - u.x;
          const dz = u.moveTarget.z - u.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 2.2) {
            if (u.path && u.path.length > 1) {
              u.path.shift();
              u.moveTarget = u.path[0];
            } else {
              u.path = [];
              u.moveTarget = null;
              if (u.jobState === "idle") u.status = "Sẵn sàng";
            }
          } else {
            const previewStep = Math.min(dist, u.spec.spd * simDt);
            const nx = u.x + (dx / dist) * previewStep;
            const nz = u.z + (dz / dist) * previewStep;

            const check = Nav.canMoveTo(u.spec.moveClass, nx, nz, true);
            if (!check.ok) {
              // Tự tìm đường vòng mới thay vì đứng im kẹt tại vật cản
              const finalPt = u.path && u.path.length > 0 ? u.path[u.path.length - 1] : null;
              const reroute = finalPt ? Nav.findPath(u.spec.moveClass, u.x, u.z, finalPt.x, finalPt.z) : null;
              if (reroute && reroute.length > 0) {
                u.path = reroute;
                u.moveTarget = reroute[0];
              } else {
                u.path = [];
                u.moveTarget = null;
                u.status = "Bị chặn địa hình";
              }
            } else {
              const realStep = previewStep * (check.speedMult || 1.0);
              u.x += (dx / dist) * realStep;
              u.z += (dz / dist) * realStep;

              const rawH = MapData.getTerrainHeight(u.x, u.z);
              const surfaceY = MapData.isOnBridge(u.x, u.z)
                ? MapData.getBridgeDeckY(u.x, u.z)
                : (check.inWater ? Game.CONFIG.WATER_LEVEL - 0.15 : rawH);

              u.y = u.spec.domain === "air"
                ? Math.max(surfaceY, 0) + (u.spec.altitude || 22)
                : surfaceY;

              u.mesh.position.set(u.x, u.y, u.z);
              u.mesh.rotation.y = Math.atan2(dx, dz);
              u.selRing.position.set(u.x, Math.max(surfaceY, Game.CONFIG.WATER_LEVEL) + 0.32, u.z);
            }
          }
        }

        if (u.hpBarGroup) {
          u.hpBarGroup.position.set(u.x, u.y + (u.spec.domain === "air" ? 6.8 : 8.2), u.z);
          u.hpBarGroup.visible = u.mesh.visible && (u.hp < u.maxHp || u.faction === "enemy");
          u.hpBarGroup.quaternion.copy(Game.Engine.camera.quaternion);
        }
        if (u.mesh.update) {
          u.mesh.update(Game.Engine.camera);
        }
      }

      // Áp dụng tách đơn vị chống đè lên nhau
      this.applyUnitSeparation(simDt);
    }
  };

  Game.UnitManager = UnitManager;
})(window);
