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
    lastTouchEndTime: 0,
    multiTouchGuardUntil: 0,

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
        if (this.units[i].rangeRing) scene.remove(this.units[i].rangeRing);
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
        if (performance.now() - this.lastTouchEndTime < 600) return;
        if (Game.HudController && Game.HudController.collapseMobileHudPanels) {
          Game.HudController.collapseMobileHudPanels();
        }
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
        if (performance.now() - this.lastTouchEndTime < 600) return;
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

      // G9-CP3: TỐI ƯU CẢM ỨNG ĐIỆN THOẠI (chống double-fire, chống chạm nhầm sau zoom 2 ngón, đặt công trình an toàn, tự ẩn HUD chi tiết)
      let touchStart = null;
      let touchBoxActive = false;

      canvas.addEventListener("touchstart", (e) => {
        this.lastTouchEndTime = performance.now();
        // Chạm vào màn hình bản đồ 3D -> tự động ẩn gọn mọi bảng HUD chi tiết về dạng đơn giản
        if (Game.HudController && Game.HudController.collapseMobileHudPanels) {
          Game.HudController.collapseMobileHudPanels();
        }

        if (e.touches.length >= 2) {
          this.multiTouchGuardUntil = performance.now() + 280;
          touchStart = null;
          touchBoxActive = false;
          if (this.elSelBox) this.elSelBox.style.display = "none";
          return;
        }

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
        }
      }, { passive: true });

      canvas.addEventListener("touchmove", (e) => {
        if (e.touches.length >= 2) {
          this.multiTouchGuardUntil = performance.now() + 280;
          touchStart = null;
          touchBoxActive = false;
          if (this.elSelBox) this.elSelBox.style.display = "none";
          return;
        }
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
        this.lastTouchEndTime = performance.now();
        if (performance.now() < this.multiTouchGuardUntil) {
          touchStart = null;
          touchBoxActive = false;
          return;
        }
        if (!touchStart || e.changedTouches.length !== 1) return;
        const tx = e.changedTouches[0].clientX;
        const ty = e.changedTouches[0].clientY;
        const moved = Math.hypot(tx - touchStart.x, ty - touchStart.y);

        if (touchBoxActive) {
          touchBoxActive = false;
          if (this.elSelBox) this.elSelBox.style.display = "none";
          if (moved > 12) {
            this.selectUnitsInScreenBox(touchStart.x, touchStart.y, tx, ty);
            // Tự động trả về chế độ Kéo map sau khi quét chọn xong để người chơi kéo bản đồ ra lệnh ngay!
            Game.SimState.boxSelectMode = false;
            const btnDrag = document.getElementById("btn-drag-mode");
            if (btnDrag) {
              btnDrag.textContent = "Chế độ: Kéo map";
              btnDrag.classList.remove("active");
            }
            if (this.selectedUnits.length > 0 && Game.HudController) {
              Game.HudController.showToast("Đã chọn " + this.selectedUnits.length + " đơn vị (tự về chế độ Kéo map).", false);
            }
            touchStart = null;
            return;
          }
        }

        // Đặt công trình trên điện thoại: chạm/kéo để căn chỉnh vị trí, xác nhận bằng nút "✓ Đặt xây" (không bị đặt nhầm!)
        if (Game.BuildingManager && Game.BuildingManager.placingTypeId) {
          const pt = this.raycastGround(tx, ty);
          if (pt) Game.BuildingManager.updatePreview(pt.x, pt.z);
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

        if (moved < 16) {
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
              Math.hypot(pt.x - Game.MatchManager.playerHQ.x, pt.z - Game.MatchManager.playerHQ.z) <= Game.MatchManager.playerHQ.radius + 4;
            const hitBld = pt && Game.BuildingManager && Game.BuildingManager.findBuildingAt(pt.x, pt.z);

            if (hitUnit) {
              this.setSelection([hitUnit], null, null, null, false);
            } else if (hitHQ) {
              this.setSelection([], Game.MatchManager.playerHQ, null, null, false);
            } else if (hitBld && hitBld.faction === "player" && hitBld.state === "completed") {
              this.setSelection([], null, null, hitBld, false);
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
      let bestPx = (Game.HudController && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice()) ? 50 : 38;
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
      const fac = faction || "player";
      const baseSpec = Game.getUnitSpec(typeId);
      if (!baseSpec) return null;
      const spec = (Game.NationSystem && Game.NationSystem.getModifiedUnitSpec)
        ? Game.NationSystem.getModifiedUnitSpec(baseSpec, fac)
        : baseSpec;
      const nationId = (Game.NationSystem && Game.NationSystem.getFactionNationId)
        ? Game.NationSystem.getFactionNationId(fac)
        : "vietnam";

      if (!silent) {
        const check = Game.Navigation.canMoveTo(spec.moveClass, x, z);
        if (!check.ok) {
          Game.SoundManager.playError();
          Game.HudController.showToast(check.reason, true);
          return null;
        }
      }

      const model = Game.ModelFactory.createModel(typeId, fac, nationId);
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

      // Vòng hiển thị phạm vi hoạt động cho hệ thống phòng không khi được chọn (G6.7)
      let rangeRing = null;
      if ((typeId === "fixed_aa" || typeId === "aa_vehicle") && spec.range > 0) {
        rangeRing = new THREE.Mesh(
          new THREE.RingGeometry(spec.range - 1.2, spec.range, 64),
          new THREE.MeshBasicMaterial({ color: 0x58c4f6, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false })
        );
        rangeRing.rotation.x = -Math.PI / 2;
        rangeRing.position.set(x, groundY + 0.45, z);
        rangeRing.visible = false;
        Game.Engine.scene.add(rangeRing);
      }

      const isAir = spec.domain === "air";
      const isICBM = typeId === "icbm";
      const isFixedAA = typeId === "fixed_aa";

      const unit = {
        id: this.nextId++,
        typeId: typeId,
        faction: fac,
        nationId: nationId,
        spec: spec,
        mesh: model,
        selRing: selRing,
        rangeRing: rangeRing,
        hpBarGroup: hpBarGroup,
        hpBarFill: hpFill,
        attackTarget: null,
        fireTimer: 0,
        x: x,
        y: y,
        z: z,
        hp: spec.hp,
        maxHp: spec.hp,
        status: typeId === "oil_truck"
          ? "Không có tuyến vận chuyển"
          : (isFixedAA ? "Trực chiến" : (isICBM ? "Sẵn sàng (1/1 tên lửa)" : "Sẵn sàng")),
        jobState: "idle",
        assignedOilFieldId: null,
        assignedBuildingId: null,
        carryingOil: 0,
        deliverTimer: 0,
        path: [],
        moveTarget: null,
        cooldown: 0,
        icbmExpended: false,
        bombsExpended: false,
        // Trạng thái không quân (G6.7)
        airState: isAir ? "on_mission" : null,
        homeAirfieldId: null,
        parkingSlot: -1,
        parkingPos: null,
        missionCenter: isAir ? { x: x, z: z } : null,
        missionTimer: 0,
        orbitAngle: Math.random() * Math.PI * 2,
        resupplyTimer: 0,
        ammo: typeId === "fighter_jet" ? 4 : (typeId === "helicopter" ? 8 : (isICBM ? 1 : 999)),
        maxAmmo: typeId === "fighter_jet" ? 4 : (typeId === "helicopter" ? 8 : (isICBM ? 1 : 999)),
        // Trạng thái phòng không (G6.7)
        aaState: isFixedAA ? "deployed" : null,
        aaTimer: 0,
        pendingMoveDest: null,
        // Trạng thái ICBM (G6.7)
        icbmState: isICBM ? "ready" : null,
        icbmTimer: 0,
        icbmTargetPos: null,
        lastKnownTargetPos: null,
        stuckTimer: 0,
        lastCheckX: x,
        lastCheckZ: z,
        progressTimer: 0,
        rerouteCooldown: 0,
        animPhase: Math.random() * Math.PI * 2,
        recoilTimer: 0,
        // Trạng thái Trại tập trung quân (G15)
        campId: null,
        campZone: null,
        campSlot: -1,
        campSlotPos: null,
        campState: "none",       // none | rallying | returning | stationed
        idleWaitTimer: 0,
        campReturnDelay: 180 + ((this.nextId * 17) % 61), // 3–4 phút (180–240s)
        lastCombatTime: 0,
        hasHadActivity: false,
        campRetryCooldown: 0
      };

      model.userData.unitRef = unit;
      this.units.push(unit);
      if (Game.SquadManager && Game.SquadManager.onUnitAdded) Game.SquadManager.onUnitAdded(unit);
      if (!silent) {
        Game.SoundManager.playPlace(spec.cat);
        this.setSelection([unit], null, null, null);
        Game.HudController.showToast("Đã đặt thử: " + spec.name, false);
      } else {
        Game.HudController.updateSelectionUI(this.selectedUnits, this.selectedHQ, this.selectedOilField, this.selectedBuilding);
      }
      return unit;
    },

    setSelection: function (unitList, hqObj, oilFieldObj, buildingObj, focusCamera) {
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        for (let i = 0; i < Game.BuildingManager.buildings.length; i++) {
          Game.BuildingManager.buildings[i].selRing.visible = false;
        }
      }
      for (let i = 0; i < this.units.length; i++) {
        this.units[i].selRing.visible = false;
        if (this.units[i].rangeRing) this.units[i].rangeRing.visible = false;
      }
      this.selectedUnits = unitList || [];
      this.selectedHQ = hqObj || null;
      this.selectedOilField = oilFieldObj || null;
      this.selectedBuilding = buildingObj || null;
      if (this.selectedBuilding && this.selectedBuilding.selRing) this.selectedBuilding.selRing.visible = true;

      for (let i = 0; i < this.selectedUnits.length; i++) {
        this.selectedUnits[i].selRing.visible = true;
        if (this.selectedUnits[i].rangeRing) this.selectedUnits[i].rangeRing.visible = true;
      }

      // Âm thanh phản hồi chọn đơn vị / công trình (G9-CP3)
      if (Game.SoundManager && Game.SoundManager.playUnitSelect) {
        if (this.selectedUnits.length > 0) Game.SoundManager.playUnitSelect(this.selectedUnits[0].spec.cat);
        else if (this.selectedHQ || this.selectedBuilding || this.selectedOilField) Game.SoundManager.playUnitSelect("building");
      }

      // Chỉ nhảy camera khi bấm chọn từ nhóm quân (focusCamera = true) và tâm nhóm đang nằm xa khung nhìn hiện tại
      if (focusCamera && this.selectedUnits.length > 0 && Game.CameraController) {
        let sx = 0, sz = 0;
        for (let i = 0; i < this.selectedUnits.length; i++) {
          sx += this.selectedUnits[i].x;
          sz += this.selectedUnits[i].z;
        }
        const cx = sx / this.selectedUnits.length;
        const cz = sz / this.selectedUnits.length;
        const dCam = Math.hypot(cx - Game.CameraController.target.x, cz - Game.CameraController.target.z);
        if (dCam > Game.CameraController.zoom * 0.34) {
          Game.CameraController.jumpTo(cx, cz);
        }
      }

      Game.HudController.updateSelectionUI(this.selectedUnits, this.selectedHQ, this.selectedOilField, this.selectedBuilding);

      // Khi người chơi chủ động bấm chọn Nhà chính / Công trình / Mỏ dầu / 1 đơn vị mới -> hiện chi tiết bảng thông tin
      if (Game.HudController && Game.HudController.setInfoPanelMini && Game.HudController.isMobileDevice && Game.HudController.isMobileDevice()) {
        if (this.selectedHQ || this.selectedBuilding || this.selectedOilField || this.selectedUnits.length === 1) {
          Game.HudController.setInfoPanelMini(false);
        } else if (this.selectedUnits.length > 1) {
          Game.HudController.setInfoPanelMini(true);
        }
      }

      if (Game.SquadManager && Game.SquadManager.syncActiveFlagsFromSelection) {
        Game.SquadManager.syncActiveFlagsFromSelection();
        Game.SquadManager.renderBar();
      }
    },

    // G6.8: Hủy chọn toàn bộ đơn vị & nhóm quân mà KHÔNG hủy nhiệm vụ/di chuyển/chiến đấu
    clearSelectionOnly: function () {
      this.setSelection([], null, null, null);
      if (Game.HudController) {
        Game.HudController.showToast("Đã hủy chọn (quân vẫn tiếp tục nhiệm vụ).", false);
      }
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

      // G6.8: Không tự động bỏ chọn quân khi click vào đất trống; giữ lựa chọn cho đến khi bấm HỦY CHỌN
      if (this.selectedUnits.length === 0) {
        this.setSelection([], null, null, null);
      }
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

    // Điều động 1 đơn vị Không quân bay thẳng tới tấn công mục tiêu địch (hỗ trợ từ mọi trạng thái trừ đang tiếp tế)
    dispatchAirAttack: function (u, target, label) {
      if (!u || u.spec.domain !== "air" || !target || target.hp <= 0) {
        return { ok: false, reason: "Mục tiêu không hợp lệ." };
      }
      if (u.airState === "resupplying" || u.airState === "landing") {
        return { ok: false, reason: u.spec.name + " đang tiếp tế tại sân bay, vui lòng chờ xong." };
      }
      if (u.ammo <= 0) {
        u.airState = "returning";
        u.attackTarget = null;
        return { ok: false, reason: u.spec.name + " đã hết đạn, đang quay về sân bay tiếp tế." };
      }

      if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
      u.attackTarget = target;
      u.missionCenter = { x: target.x, z: target.z };
      u.lastKnownTargetPos = { x: target.x, z: target.z };
      u.missionTimer = u.typeId === "fighter_jet" ? 18.0 : 22.0;

      if (u.airState === "parked") {
        u.airState = "taking_off";
        u.status = "Cất cánh tấn công " + label;
        if (Game.SoundManager && Game.SoundManager.playAircraftTakeoff) {
          Game.SoundManager.playAircraftTakeoff(u.typeId === "fighter_jet", u);
        }
      } else {
        u.airState = "en_route";
        u.status = "Bay tới tấn công " + label;
      }
      return { ok: true };
    },

    // Lệnh TẤN CÔNG TRỰC TIẾP dùng chung cho cả Không quân, Bộ binh, Xe tăng, Phòng không và ICBM
    issueAttackOrder: function (target, label) {
      if (!target || target.hp <= 0 || this.selectedUnits.length === 0) return false;

      // Bảo vệ Fog of War: không cho khóa mục tiêu đang ẩn ngoài tầm trinh sát
      if (Game.FogOfWar && !Game.FogOfWar.isVisible(target.x, target.z)) {
        Game.SoundManager.playError();
        Game.HudController.showToast("Mục tiêu nằm ngoài vùng đang trinh sát!", true);
        return false;
      }

      const targetLabel = label || (target.spec ? target.spec.name : (target.name || "mục tiêu địch"));
      let atkCount = 0;
      let lastReason = "";

      for (let i = 0; i < this.selectedUnits.length; i++) {
        const u = this.selectedUnits[i];
        const canTarget = Game.CombatManager && Game.CombatManager.canUnitTarget
          ? Game.CombatManager.canUnitTarget(u, target)
          : (Game.CombatManager && Game.CombatManager.canUnitHitTarget(u, target));

        if (!canTarget) {
          if (u.spec && u.spec.atk > 0) {
            const isAirT = target.spec && target.spec.domain === "air";
            lastReason = isAirT
              ? (u.spec.name + " không thể bắn mục tiêu trên không.")
              : (u.spec.name + " không thể tấn công mục tiêu mặt đất.");
          }
          continue;
        }

        if (u.spec.domain === "air") {
          const res = this.dispatchAirAttack(u, target, targetLabel);
          if (res.ok) atkCount++;
          else if (res.reason) lastReason = res.reason;
          continue;
        }

        if (u.typeId === "fixed_aa" && u.aaState !== "deployed") {
          lastReason = "Bệ phòng không chưa triển khai xong.";
          continue;
        }
        if (u.typeId === "icbm" && (u.icbmState !== "ready" || u.ammo <= 0)) {
          lastReason = "ICBM chưa sẵn sàng hoặc đang nạp đạn.";
          continue;
        }

        if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
        u.attackTarget = target;
        u.path = [];
        u.moveTarget = null;
        u.stuckTimer = 0;
        u.status = "Đang giao tranh (" + targetLabel + ")";
        atkCount++;
      }

      if (atkCount > 0) {
        for (let i = 0; i < this.selectedUnits.length; i++) {
          if (this.selectedUnits[i].selRing) this.selectedUnits[i].selRing.visible = true;
        }
        if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) {
          Game.EffectsManager.spawnOrderPing(target.x, target.z, 0xe85848);
        }
        if (Game.SoundManager.playAttackOrder) Game.SoundManager.playAttackOrder();
        else Game.SoundManager.playMoveOrder("ground");
        Game.HudController.showToast("Ra lệnh tấn công " + targetLabel + " (" + atkCount + " đơn vị)!", false);
        Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
        return true;
      }

      if (lastReason) {
        Game.SoundManager.playError();
        Game.HudController.showToast(lastReason, true);
      }
      return false;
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

      // Kiểm tra mục tiêu Nhà chính địch (tôn trọng Fog of War)
      const eHQ = Game.MatchManager && Game.MatchManager.enemyHQ;
      if (eHQ && eHQ.hp > 0 && Math.hypot(wx - eHQ.x, wz - eHQ.z) <= eHQ.radius + 7) {
        if (!Game.FogOfWar || Game.FogOfWar.isVisible(eHQ.x, eHQ.z)) {
          return this.issueAttackOrder(eHQ, "Nhà chính đối phương");
        }
      }

      // Kiểm tra Công trình ĐỊCH (tôn trọng Fog of War)
      const targetBld = Game.BuildingManager && Game.BuildingManager.findBuildingAt(wx, wz);
      if (targetBld && targetBld.faction === "enemy" && targetBld.hp > 0) {
        if (!Game.FogOfWar || Game.FogOfWar.isVisible(targetBld.x, targetBld.z)) {
          return this.issueAttackOrder(targetBld, targetBld.name);
        }
      }

      // Kiểm tra Đơn vị ĐỊCH gần điểm chạm trên mặt đất (hỗ trợ cả lệnh trên Minimap lẫn click mặt đất sát địch)
      let nearEnemy = null;
      let nearEnemyDist = 11.0;
      for (let i = 0; i < this.units.length; i++) {
        const eu = this.units[i];
        if (eu.faction !== "enemy" || eu.hp <= 0 || !eu.mesh.visible) continue;
        if (Game.FogOfWar && !Game.FogOfWar.isVisible(eu.x, eu.z)) continue;
        const d = Math.hypot(wx - eu.x, wz - eu.z);
        if (d < nearEnemyDist) {
          nearEnemyDist = d;
          nearEnemy = eu;
        }
      }
      if (nearEnemy) {
        return this.issueAttackOrder(nearEnemy, nearEnemy.spec.name);
      }

      // G15: Chuột phải / chạm vào Trại tập trung đã hoàn thành của phe ta -> Điều các đơn vị đang chọn vào đóng tại Trại này!
      if (targetBld && targetBld.faction === "player" && targetBld.typeId === "rally_camp" && targetBld.state === "completed") {
        if (Game.RallyCampManager && Game.RallyCampManager.orderUnitsToCamp) {
          const sentToCamp = Game.RallyCampManager.orderUnitsToCamp(this.selectedUnits, targetBld);
          if (sentToCamp > 0) {
            if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) Game.EffectsManager.spawnOrderPing(targetBld.x, targetBld.z, 0x7be884);
            Game.SoundManager.playMoveOrder(this.selectedUnits[0].spec.cat);
            Game.HudController.showToast("Đã điều " + sentToCamp + " đơn vị về " + targetBld.name + ".", false);
            Game.HudController.updateSelectionUI(this.selectedUnits, null, null, null);
            return true;
          }
        }
      }

      // Kiểm tra Công trường đang xây -> Điều Công binh đến thi công
      if (targetBld && targetBld.faction === "player" && targetBld.state !== "completed") {
        let builtAny = false;
        for (let i = 0; i < this.selectedUnits.length; i++) {
          const u = this.selectedUnits[i];
          if (u.typeId === "engineer") {
            if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
            if (Game.BuildingManager.assignEngineerToBuilding(u, targetBld)) builtAny = true;
          }
        }
        if (builtAny) {
          if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) Game.EffectsManager.spawnOrderPing(targetBld.x, targetBld.z, 0xf2c94c);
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
            if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
            if (Game.LogisticsManager.assignEngineerToField(u, oil)) assignedAny = true;
          } else if (u.typeId === "oil_truck") {
            if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
            if (Game.LogisticsManager.assignTruckToField(u, oil)) assignedAny = true;
          }
        }
        if (assignedAny) {
          if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) Game.EffectsManager.spawnOrderPing(oil.x, oil.z, 0xf2c94c);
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
        // 1. Không quân: cất cánh từ sân bay, bay tới khu vực tác chiến, không nhận lệnh khi đang tiếp tế
        if (u.spec.domain === "air") {
          if (u.airState === "resupplying" || u.airState === "landing") {
            lastError = u.spec.name + " đang tiếp tế tại sân bay, vui lòng chờ xong.";
            continue;
          }
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
          u.missionCenter = { x: wx, z: wz };
          u.missionTimer = u.typeId === "fighter_jet" ? 16.0 : 20.0;
          u.attackTarget = null;
          if (u.airState === "parked") {
            u.airState = "taking_off";
            u.status = "Đang hành quân";
            if (Game.SoundManager && Game.SoundManager.playAircraftTakeoff) Game.SoundManager.playAircraftTakeoff(u.typeId === "fighter_jet", u);
          } else {
            u.airState = "en_route";
            u.status = "Đang hành quân";
          }
          movedAny = true;
          continue;
        }

        // 2. Hệ thống phòng không cố định: tự thu hồi -> di chuyển -> triển khai trực chiến quanh căn cứ (tối đa 320m)
        if (u.typeId === "fixed_aa") {
          if (Game.MatchManager && Game.MatchManager.playerHQ) {
            const hq = Game.MatchManager.playerHQ;
            if (Math.hypot(wx - hq.x, wz - hq.z) > 320) {
              lastError = "Bệ phòng không chỉ bố trí quanh căn cứ (bán kính tối đa 320m).";
              continue;
            }
          }
          const pathAA = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, wx, wz);
          if (!pathAA) {
            lastError = "Không tìm được đường di chuyển hợp lệ cho Bệ phòng không.";
            continue;
          }
          if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
          u.attackTarget = null;
          if (u.aaState === "deployed" || u.aaState === "deploying") {
            u.aaState = "packing";
            u.aaTimer = 1.4;
            u.pendingMoveDest = { x: wx, z: wz, path: pathAA };
            u.path = [];
            u.moveTarget = null;
            u.status = "Đang thu hồi để di chuyển";
          } else {
            u.aaState = "moving";
            u.path = pathAA;
            u.moveTarget = pathAA[0];
            u.status = "Đang di chuyển";
          }
          movedAny = true;
          continue;
        }

        // 3. ICBM: không làm gián đoạn quy trình nâng ống, phóng hoặc nạp đạn
        if (u.typeId === "icbm" && (u.icbmState === "erecting" || u.icbmState === "firing" || u.icbmState === "reloading")) {
          lastError = "ICBM đang " + (u.icbmState === "reloading" ? "nạp đạn" : "phóng tên lửa") + ", không thể di chuyển lúc này.";
          continue;
        }

        if (u.typeId === "engineer") {
          if (u.assignedOilFieldId) Game.LogisticsManager.cancelEngineerTask(u);
          if (u.assignedBuildingId) Game.BuildingManager.cancelEngineerBuildTask(u);
        }

        const row = Math.floor(i / cols);
        const col = i % cols;
        const sepR = this.getSeparationRadius(u);
        const spacing = Math.max(8.0, sepR * 2.05);
        let tx = wx + (col - (cols - 1) / 2) * spacing;
        let tz = wz + (row - (Math.ceil(count / cols) - 1) / 2) * spacing;

        // Nếu điểm tản đội hình rơi vào nước/vật cản -> rút về tâm điểm chạm hợp lệ
        if (!Game.Navigation.canMoveTo(u.spec.moveClass, tx, tz, false).ok) {
          tx = wx;
          tz = wz;
        }

        const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, tx, tz) ||
                     ((tx !== wx || tz !== wz) ? Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, wx, wz) : null);
        if (!path) {
          const why = Game.Navigation.canMoveTo(u.spec.moveClass, wx, wz);
          lastError = why.ok ? "Không tìm được đường đi hợp lệ tới vị trí này." : why.reason;
          continue;
        }

        if (Game.RallyCampManager && Game.RallyCampManager.onUnitOrdered) Game.RallyCampManager.onUnitOrdered(u);
        u.attackTarget = null;
        u.path = path;
        u.moveTarget = path[0];
        u.stuckTimer = 0;
        u.progressTimer = 0;
        u.lastCheckX = u.x;
        u.lastCheckZ = u.z;
        u.status = "Đang hành quân";
        movedAny = true;
      }

      if (movedAny) {
        for (let i = 0; i < this.selectedUnits.length; i++) {
          if (this.selectedUnits[i].selRing) this.selectedUnits[i].selRing.visible = true;
        }
        if (Game.EffectsManager && Game.EffectsManager.spawnOrderPing) Game.EffectsManager.spawnOrderPing(wx, wz, 0x7be884);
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

      // Kiểm tra chuột phải / chạm vào ĐƠN VỊ ĐỊCH (kể cả máy bay địch trên trời & xe tăng/bộ binh mặt đất)
      const enemyUnit = this.pickUnitAtScreen(clientX, clientY, "enemy");
      if (enemyUnit) {
        this.issueAttackOrder(enemyUnit, enemyUnit.spec.name);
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
        if (heavy) Game.SoundManager.playCannonFire(u);
        else Game.SoundManager.playRifleFire(u);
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
        Game.SoundManager.playBombDrop(u);
        u.cooldown = 1.5;
        u.status = "Đã thả bom";
      } else if (u.spec.action === "icbm") {
        if (u.icbmState !== "ready" || u.ammo <= 0) {
          Game.SoundManager.playError();
          Game.HudController.showToast("ICBM chưa sẵn sàng hoặc đang nạp đạn!", true);
          return;
        }
        const mm = Game.MatchManager;
        const targetPos = (mm && mm.enemyHQ && mm.enemyHQ.hp > 0)
          ? { x: mm.enemyHQ.x, z: mm.enemyHQ.z }
          : { x: u.x + forward.x * 160, z: u.z + forward.z * 160 };
        u.icbmTargetPos = targetPos;
        u.icbmState = "erecting";
        u.icbmTimer = 1.0;
        u.path = [];
        u.moveTarget = null;
        u.status = "Đang nâng ống phóng...";
      } else {
        const lp = new THREE.Vector3();
        if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
        else lp.set(u.x, u.y + 3.5, u.z);
        Game.SoundManager.playMissileLaunch(lp);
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

    destroyUnit: function (unit, fromCombat) {
      if (!unit) return;
      const scene = Game.Engine.scene;
      Game.LogisticsManager.onUnitRemoved(unit);
      if (Game.RallyCampManager && Game.RallyCampManager.onUnitRemoved) Game.RallyCampManager.onUnitRemoved(unit);
      if (Game.SquadManager) Game.SquadManager.onUnitRemoved(unit);

      // G7: Nếu bị tiêu diệt trong chiến đấu -> giữ lại mô hình làm xác xe cháy hoặc bộ binh ngã xuống
      let handedToEffects = false;
      if (fromCombat && Game.EffectsManager) {
        if (unit.spec.cat === "infantry" && Game.EffectsManager.spawnInfantryCorpse) {
          Game.EffectsManager.spawnInfantryCorpse(unit);
          handedToEffects = true;
        } else if (unit.spec.domain === "land" && Game.EffectsManager.spawnVehicleWreck) {
          Game.EffectsManager.spawnVehicleWreck(unit);
          handedToEffects = true;
        }
      }
      if (!handedToEffects) {
        scene.remove(unit.mesh);
      }
      scene.remove(unit.selRing);
      if (unit.hpBarGroup) scene.remove(unit.hpBarGroup);
      if (unit.rangeRing) scene.remove(unit.rangeRing);
      if (Game.BuildingManager) Game.BuildingManager.releaseAirfieldSlot(unit);
      const idx = this.units.indexOf(unit);
      if (idx !== -1) this.units.splice(idx, 1);
      if (Game.HudController && Game.HudController.updateHQBar) Game.HudController.updateHQBar();
      if (Game.SaveManager && Game.SaveManager.markDirty) Game.SaveManager.markDirty();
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
        if (Game.RallyCampManager && Game.RallyCampManager.onUnitRemoved) Game.RallyCampManager.onUnitRemoved(u);
        if (Game.SquadManager) Game.SquadManager.onUnitRemoved(u);
        const idx = this.units.indexOf(u);
        if (idx !== -1) {
          scene.remove(u.mesh);
          scene.remove(u.selRing);
          if (u.hpBarGroup) scene.remove(u.hpBarGroup);
          if (u.rangeRing) scene.remove(u.rangeRing);
          if (Game.BuildingManager) Game.BuildingManager.releaseAirfieldSlot(u);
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
        Game.CameraController.desiredZoom = Math.max(Game.CONFIG.MIN_ZOOM, u.spec.radius * 13.0);
      } else if (this.selectedHQ) {
        Game.CameraController.jumpTo(this.selectedHQ.x, this.selectedHQ.z);
        Game.CameraController.desiredZoom = 118;
      } else if (this.selectedOilField) {
        Game.CameraController.jumpTo(this.selectedOilField.x, this.selectedOilField.z);
        Game.CameraController.desiredZoom = 104;
      } else if (this.selectedBuilding) {
        Game.CameraController.jumpTo(this.selectedBuilding.x, this.selectedBuilding.z);
        Game.CameraController.desiredZoom = 112;
      }
    },

    // Bán kính va chạm vật lý khớp sát hình khối 3D thực tế từng loại xe/lính (G9-CP2)
    getSeparationRadius: function (u) {
      if (!u) return 6.0;
      const tid = u.typeId;
      if (tid === "icbm") return 12.2;
      if (tid === "fixed_aa") return 9.6;
      if (tid === "tank" || tid === "missile_launcher") return 9.2;
      if (tid === "amphibious" || tid === "oil_truck" || tid === "aa_vehicle") return 8.2;
      if (tid === "engineer" || tid === "infantry" || tid === "recon") return 4.6;
      return (u.spec && u.spec.radius) ? u.spec.radius * 1.15 : 6.5;
    },

    // Bán kính tách thu gọn khi đi trong hành lang cầu (giúp nhiều xe tăng & bộ binh nối đuôi hoặc tránh nhau mượt mà)
    getBridgeSeparationRadius: function (u) {
      if (!u) return 4.0;
      const tid = u.typeId;
      if (tid === "icbm") return 7.4;
      if (tid === "tank" || tid === "missile_launcher" || tid === "fixed_aa") return 5.4;
      if (tid === "amphibious" || tid === "oil_truck" || tid === "aa_vehicle") return 4.8;
      return 2.4; // Bộ binh, công binh, trinh sát
    },

    // Kẹp tọa độ X nằm gọn trong lòng mặt cầu (trừ 2 bó vỉa lan can) -> KHÔNG BAO GIỜ xuyên lan can hay rơi xuống sông
    clampOnBridgeDeck: function (u) {
      const MapData = Game.MapData;
      if (!u || u.spec.domain === "air" || !MapData.getBridgeAt) return;
      const br = MapData.getBridgeAt(u.x, u.z, 2.5, 0);
      if (!br) return;
      const halfUnitW = (u.spec.cat === "infantry") ? 1.8 : 3.2;
      const safeHalf = Math.max(2.2, br.width * 0.5 - 1.1 - halfUnitW * 0.55);
      if (u.x < br.x - safeHalf) u.x = br.x - safeHalf;
      if (u.x > br.x + safeHalf) u.x = br.x + safeHalf;
    },

    // Kiểm tra vị trí tách xe có an toàn về địa hình không (giữ chặt luật cấm xuyên núi/sông/lan can/công trình)
    isSeparationPosSafe: function (u, x, z) {
      const CONFIG = Game.CONFIG;
      const MapData = Game.MapData;
      const Nav = Game.Navigation;
      const half = CONFIG.PLAYABLE_SIZE / 2 - 10;
      if (Math.abs(x) > half || Math.abs(z) > half) return false;
      if (u.spec.domain === "air") return true;

      // Nếu đang trên cầu: chỉ cho phép dịch chuyển bên trong lòng cầu an toàn giữa 2 lan can
      const br = MapData.getBridgeAt ? MapData.getBridgeAt(x, z, 0, 0) : null;
      if (br) {
        const halfUnitW = (u.spec.cat === "infantry") ? 1.8 : 3.2;
        const safeHalf = Math.max(2.2, br.width * 0.5 - 1.1 - halfUnitW * 0.55);
        return Math.abs(x - br.x) <= safeHalf;
      }

      const h = MapData.getTerrainHeight(x, z);
      const slope = MapData.getTerrainSlope(x, z);
      if (u.spec.moveClass !== "amphibious" && h < CONFIG.WATER_LEVEL + 0.25) return false;
      if (u.spec.moveClass === "infantry") {
        if (slope > 0.56 || h > 17.5) return false;
      } else {
        if (slope > 0.40 || h > 14.2) return false;
      }
      if (Nav && Nav.checkStructureCollision && Nav.checkStructureCollision(x, z, 0.3)) return false;
      return true;
    },

    // G9-CP2 + G10: Giải thuật tách xe 3 vòng có chế độ làn cầu thông minh -> không kẹt cứng trên cầu & không xuyên lan can
    applyUnitSeparation: function (simDt) {
      const len = this.units.length;
      if (len === 0) return;
      const MapData = Game.MapData;
      const Nav = Game.Navigation;
      const mm = Game.MatchManager;
      const blds = (Game.BuildingManager && Game.BuildingManager.buildings) ? Game.BuildingManager.buildings : [];

      const updateUnitMeshPos = (u) => {
        this.clampOnBridgeDeck(u);
        const rawH = MapData.getTerrainHeight(u.x, u.z);
        const onBridge = MapData.isOnBridge(u.x, u.z);
        const inWater = !onBridge && rawH < Game.CONFIG.WATER_LEVEL + 0.15;
        const surfaceY = onBridge
          ? MapData.getBridgeDeckY(u.x, u.z)
          : (inWater ? Game.CONFIG.WATER_LEVEL - 0.15 : rawH);
        u.y = u.spec.domain === "air" ? Math.max(surfaceY, 0) + (u.spec.altitude || 22) : surfaceY;
        u.mesh.position.set(u.x, u.y, u.z);
        u.selRing.position.set(u.x, Math.max(surfaceY, Game.CONFIG.WATER_LEVEL) + 0.32, u.z);
      };

      // Chạy 3 vòng lặp ngắn để giải hết va chạm dây chuyền
      for (let pass = 0; pass < 3; pass++) {
        // 1. Tách các đơn vị không chồng chéo lên nhau
        for (let i = 0; i < len; i++) {
          const a = this.units[i];
          if (a.spec.domain === "air") continue;
          const aBridge = Nav && Nav.getBridgeCorridorAt ? Nav.getBridgeCorridorAt(a.x, a.z, 12) : null;

          for (let j = i + 1; j < len; j++) {
            const b = this.units[j];
            if (b.spec.domain !== a.spec.domain) continue;
            // Hai đơn vị đang đỗ đúng ô riêng biệt trong cùng Trại tập trung -> giữ nguyên hàng lối ngay ngắn, không xô lệch
            if (a.campState === "stationed" && b.campState === "stationed" && a.campId && a.campId === b.campId &&
                (a.campZone !== b.campZone || a.campSlot !== b.campSlot)) {
              continue;
            }
            const bBridge = Nav && Nav.getBridgeCorridorAt ? Nav.getBridgeCorridorAt(b.x, b.z, 12) : null;
            const onBridgeZone = !!(aBridge || bBridge);

            const rA = onBridgeZone ? this.getBridgeSeparationRadius(a) : this.getSeparationRadius(a);
            const rB = onBridgeZone ? this.getBridgeSeparationRadius(b) : this.getSeparationRadius(b);
            const minDist = rA + rB + (onBridgeZone ? 0.3 : 0.6);

            const dx = a.x - b.x;
            const dz = a.z - b.z;
            const dist = Math.hypot(dx, dz);

            if (dist < minDist) {
              const safeDist = dist > 0.05 ? dist : 0.05;
              let nx = dist > 0.05 ? dx / safeDist : Math.cos((a.id * 1.9 + b.id * 0.7));
              let nz = dist > 0.05 ? dz / safeDist : Math.sin((a.id * 1.9 + b.id * 0.7));
              const pen = minDist - dist;
              const push = Math.min(onBridgeZone ? 1.55 : 2.4, pen * 0.45 + 0.16 * simDt * 18);

              // Trên cầu: điều phối làn tránh kẹt đối đầu (ngược chiều tách sang 2 làn trái/phải, cùng chiều xếp hàng dọc theo trục cầu)
              if (onBridgeZone) {
                const aDirZ = a.moveTarget ? Math.sign(a.moveTarget.z - a.z) : 0;
                const bDirZ = b.moveTarget ? Math.sign(b.moveTarget.z - b.z) : 0;
                if (aDirZ !== 0 && bDirZ !== 0 && aDirZ === -bDirZ) {
                  // Đi ngược chiều nhau trên cầu -> tách nhẹ sang 2 làn phải/trái để vượt nhau không kẹt cứng
                  nx = aDirZ > 0 ? 0.88 : -0.88;
                  nz = nz * 0.35;
                } else {
                  // Đi cùng chiều hoặc dừng trên cầu -> giảm đẩy ngang ra lan can, ưu tiên giãn cách dọc trục cầu
                  nx *= 0.45;
                  if (Math.abs(nz) < 0.25) nz = (a.z >= b.z ? 0.85 : -0.85);
                }
                const nLen = Math.hypot(nx, nz) || 1;
                nx /= nLen;
                nz /= nLen;
              }

              const aFixed = (a.spec.spd <= 0) || (a.typeId === "fixed_aa" && !a.moveTarget) || (a.campState === "stationed");
              const bFixed = (b.spec.spd <= 0) || (b.typeId === "fixed_aa" && !b.moveTarget) || (b.campState === "stationed");

              if (!aFixed && !bFixed) {
                // Nếu 1 đơn vị đang di chuyển gặp 1 đơn vị đứng yên trên cầu -> đơn vị đứng yên nhường đường mạnh hơn
                let wA = 0.5, wB = 0.5;
                if (onBridgeZone && a.moveTarget && !b.moveTarget) { wA = 0.22; wB = 0.78; }
                else if (onBridgeZone && !a.moveTarget && b.moveTarget) { wA = 0.78; wB = 0.22; }

                const nax = a.x + nx * push * wA;
                const naz = a.z + nz * push * wA;
                const nbx = b.x - nx * push * wB;
                const nbz = b.z - nz * push * wB;
                if (this.isSeparationPosSafe(a, nax, naz)) { a.x = nax; a.z = naz; }
                if (this.isSeparationPosSafe(b, nbx, nbz)) { b.x = nbx; b.z = nbz; }
              } else if (!aFixed) {
                const nax = a.x + nx * push;
                const naz = a.z + nz * push;
                if (this.isSeparationPosSafe(a, nax, naz)) { a.x = nax; a.z = naz; }
              } else if (!bFixed) {
                const nbx = b.x - nx * push;
                const nbz = b.z - nz * push;
                if (this.isSeparationPosSafe(b, nbx, nbz)) { b.x = nbx; b.z = nbz; }
              }
            }
          }
        }

        // 2. Đẩy bật xe/lính không cho chui đè vào Nhà chính hoặc Công trình vừa xây (như Xưởng cơ giới, Doanh trại)
        const structures = blds.slice();
        if (mm && mm.playerHQ && mm.playerHQ.hp > 0) structures.push(mm.playerHQ);
        if (mm && mm.enemyHQ && mm.enemyHQ.hp > 0) structures.push(mm.enemyHQ);

        for (let i = 0; i < len; i++) {
          const u = this.units[i];
          if (u.spec.domain === "air" || u.spec.spd <= 0) continue;
          const rU = this.getSeparationRadius(u);

          for (let s = 0; s < structures.length; s++) {
            const st = structures[s];
            // G15: Khuôn viên Trại tập trung đã hoàn thành cho phép quân đi vào đường nội bộ & bãi đỗ
            if (st.typeId === "rally_camp" && st.state === "completed") continue;
            const minS = (st.radius || 14) + rU * 0.72;
            const dx = u.x - st.x;
            const dz = u.z - st.z;
            const d = Math.hypot(dx, dz);
            if (d < minS) {
              const sd = d > 0.05 ? d : 0.05;
              const nx = d > 0.05 ? dx / sd : 0;
              const nz = d > 0.05 ? dz / sd : 1;
              const pushOut = Math.min(2.6, (minS - d) * 0.65);
              const tx = u.x + nx * pushOut;
              const tz = u.z + nz * pushOut;
              if (this.isSeparationPosSafe(u, tx, tz)) {
                u.x = tx;
                u.z = tz;
              }
            }
          }
        }
      }

      for (let i = 0; i < len; i++) {
        if (this.units[i].spec.domain !== "air") {
          updateUnitMeshPos(this.units[i]);
        }
      }
    },

    // Cập nhật hoạt động Không quân (G6.7): cất cánh, bay nghiêng cánh, tuần tra, quay về sân bay & tiếp tế
    updateAirUnit: function (u, simDt) {
      const MapData = Game.MapData;
      const cruiseAlt = u.spec.altitude || 26;
      const groundY = Math.max(MapData.getTerrainHeight(u.x, u.z), Game.CONFIG.WATER_LEVEL);
      const parkedY = groundY + 1.2;
      const targetCruiseY = Math.max(groundY, 0) + cruiseAlt;

      // Tìm vị trí sân bay chủ quản (nếu bị phá hủy thì tìm sân bay khác cùng phe hoặc về HQ)
      let homePos = u.parkingPos;
      if (u.homeAirfieldId && Game.BuildingManager && !Game.BuildingManager.getBuildingById(u.homeAirfieldId)) {
        u.homeAirfieldId = null;
        homePos = null;
      }
      if (!homePos) {
        const hq = u.faction === "player" ? (Game.MatchManager && Game.MatchManager.playerHQ) : (Game.MatchManager && Game.MatchManager.enemyHQ);
        homePos = hq ? { x: hq.x + 15, z: hq.z } : { x: u.x, z: u.z };
      }

      const steerTowards = (tx, tz, speedMult) => {
        const dx = tx - u.x;
        const dz = tz - u.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2) {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - u.mesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;

          const turnRate = u.typeId === "fighter_jet" ? 3.2 : 4.5;
          const stepYaw = Math.max(-turnRate * simDt, Math.min(turnRate * simDt, diff));
          u.mesh.rotation.y += stepYaw;

          // Nghiêng cánh tự nhiên khi máy bay chiến đấu đổi hướng
          if (u.typeId === "fighter_jet") {
            const targetBank = Math.max(-0.55, Math.min(0.55, -diff * 0.9));
            u.mesh.rotation.z += (targetBank - u.mesh.rotation.z) * Math.min(1, simDt * 5);
          }

          const step = Math.min(dist, u.spec.spd * (speedMult || 1.0) * simDt);
          u.x += Math.sin(u.mesh.rotation.y) * step;
          u.z += Math.cos(u.mesh.rotation.y) * step;
        }
        return dist;
      };

      if (u.airState === "parked") {
        u.y = parkedY;
        u.mesh.rotation.z *= 0.85;
        u.mesh.position.set(u.x, u.y, u.z);
        u.selRing.position.set(u.x, groundY + 0.35, u.z);
        return;
      }

      if (u.airState === "taking_off") {
        u.y += 14 * simDt;
        if (u.typeId === "fighter_jet") {
          const step = u.spec.spd * 0.45 * simDt;
          u.x += Math.sin(u.mesh.rotation.y) * step;
          u.z += Math.cos(u.mesh.rotation.y) * step;
        }
        if (u.y >= targetCruiseY) {
          u.y = targetCruiseY;
          if ((u.campState === "rallying" || u.campState === "returning") && u.campSlotPos) {
            u.airState = "camp_ferry";
            u.status = (u.campState === "rallying") ? "Đang tập trung" : "Đang trở về trại";
          } else {
            u.airState = "en_route";
            u.status = "Đang hành quân";
          }
        }
        u.mesh.position.set(u.x, u.y, u.z);
        u.selRing.position.set(u.x, groundY + 0.35, u.z);
        return;
      }

      // Cập nhật mục tiêu đang khóa cho Không quân (theo dõi mục tiêu di chuyển nhưng tôn trọng Fog of War)
      if (u.airState === "taking_off" || u.airState === "en_route" || u.airState === "on_mission") {
        if (u.attackTarget) {
          if (u.attackTarget.hp <= 0) {
            u.attackTarget = null;
            if (u.ammo > 0 && u.missionTimer > 1.5 && Game.CombatManager && Game.CombatManager.findNearestTargetForAir) {
              const nextT = Game.CombatManager.findNearestTargetForAir(u, 150);
              if (nextT) {
                u.attackTarget = nextT;
                u.missionCenter = { x: nextT.x, z: nextT.z };
                u.lastKnownTargetPos = { x: nextT.x, z: nextT.z };
                if (u.airState === "on_mission" && Math.hypot(nextT.x - u.x, nextT.z - u.z) > (u.spec.range || 80) * 0.9) {
                  u.airState = "en_route";
                }
              }
            }
          } else {
            const visibleTarget = (u.faction !== "player") || !Game.FogOfWar || Game.FogOfWar.isVisible(u.attackTarget.x, u.attackTarget.z);
            if (visibleTarget) {
              u.missionCenter = { x: u.attackTarget.x, z: u.attackTarget.z };
              u.lastKnownTargetPos = { x: u.attackTarget.x, z: u.attackTarget.z };
            }
          }
        }
      }

      if (u.airState === "en_route") {
        const mc = u.missionCenter || homePos;
        const dist = steerTowards(mc.x, mc.z, 1.0);
        u.y += (targetCruiseY - u.y) * Math.min(1, simDt * 3);
        const engageDist = u.attackTarget
          ? Math.min((u.spec.range || 80) * 0.82, u.typeId === "fighter_jet" ? 68 : 54)
          : (u.typeId === "fighter_jet" ? 42 : 28);
        if (u.attackTarget) {
          const tName = u.attackTarget.spec ? u.attackTarget.spec.name : (u.attackTarget.name || "mục tiêu");
          u.status = "Đang áp sát " + tName + " (" + u.ammo + "/" + u.maxAmmo + ")";
        }
        if (dist <= engageDist) {
          // Nếu mục tiêu đã mất dấu trong sương mù tại điểm cuối cùng -> tự tìm địch xung quanh
          if (u.attackTarget && u.faction === "player" && Game.FogOfWar && !Game.FogOfWar.isVisible(u.attackTarget.x, u.attackTarget.z)) {
            u.attackTarget = null;
          }
          u.airState = "on_mission";
          u.status = "Đang tác chiến (" + u.ammo + "/" + u.maxAmmo + " đạn)";
        }
        if (u.ammo <= 0) {
          u.airState = "returning";
          u.attackTarget = null;
          u.status = "Hết đạn — Quay về sân bay";
        }
      } else if (u.airState === "on_mission") {
        u.missionTimer -= simDt;
        const mc = u.missionCenter || { x: u.x, z: u.z };
        const distToCenter = Math.hypot(mc.x - u.x, mc.z - u.z);
        const maxChaseDist = (u.spec.range || 80) * 0.95;

        if (u.attackTarget && distToCenter > maxChaseDist) {
          // Mục tiêu di chuyển ra xa -> chủ động đuổi theo giữ trong tầm vũ khí
          u.airState = "en_route";
          steerTowards(mc.x, mc.z, 1.0);
        } else {
          const orbitR = u.typeId === "fighter_jet" ? 42 : 24;
          const angularSpd = u.typeId === "fighter_jet" ? 0.72 : 0.58;
          u.orbitAngle += angularSpd * simDt;
          const ox = mc.x + Math.cos(u.orbitAngle) * orbitR;
          const oz = mc.z + Math.sin(u.orbitAngle) * orbitR;
          steerTowards(ox, oz, u.typeId === "fighter_jet" ? 0.92 : 0.74);
        }
        u.y += (targetCruiseY - u.y) * Math.min(1, simDt * 3);
        u.status = "Đang tác chiến (" + u.ammo + "/" + u.maxAmmo + " đạn)";

        // Hết thời gian nhiệm vụ hoặc hết đạn -> quay về sân bay chủ quản
        if (u.missionTimer <= 0 || u.ammo <= 0) {
          u.airState = "returning";
          u.attackTarget = null;
          u.status = "Đang quay về sân bay tiếp tế";
        }
      } else if (u.airState === "returning") {
        const dist = steerTowards(homePos.x, homePos.z, 1.0);
        u.y += (targetCruiseY - u.y) * Math.min(1, simDt * 3);
        if (dist < 10) {
          u.airState = "landing";
          u.status = "Đang hạ cánh";
        }
      } else if (u.airState === "landing") {
        u.x += (homePos.x - u.x) * Math.min(1, simDt * 4);
        u.z += (homePos.z - u.z) * Math.min(1, simDt * 4);
        u.y -= 13 * simDt;
        u.mesh.rotation.z *= 0.82;
        if (u.y <= parkedY) {
          u.y = parkedY;
          u.airState = "resupplying";
          u.resupplyTimer = (Game.NationSystem && Game.NationSystem.getAirResupplyTime)
            ? Game.NationSystem.getAirResupplyTime(8.0, u.faction)
            : 8.0;
          u.status = "Đang tiếp tế (" + u.resupplyTimer.toFixed(1) + "s)";
        }
      } else if (u.airState === "camp_ferry") {
        // Nếu hết đạn trên đường về trại -> bắt buộc về Sân bay tiếp tế (Trại KHÔNG thay thế Sân bay!)
        if (u.ammo <= 0 || !u.campSlotPos) {
          if (Game.RallyCampManager) Game.RallyCampManager.releaseUnitSlot(u);
          u.airState = "returning";
          u.status = "Hết đạn — Quay về sân bay tiếp tế";
        } else {
          const distC = steerTowards(u.campSlotPos.x, u.campSlotPos.z, 0.95);
          u.y += (targetCruiseY - u.y) * Math.min(1, simDt * 3);
          if (distC < 10) {
            u.airState = "camp_landing";
            u.status = "Đang hạ cánh vào trại";
          }
        }
      } else if (u.airState === "camp_landing") {
        if (!u.campSlotPos) {
          u.airState = "returning";
        } else {
          u.x += (u.campSlotPos.x - u.x) * Math.min(1, simDt * 4.2);
          u.z += (u.campSlotPos.z - u.z) * Math.min(1, simDt * 4.2);
          u.y -= 13 * simDt;
          u.mesh.rotation.z *= 0.82;
          let yDiff = (u.campSlotPos.yaw || Math.PI / 2) - u.mesh.rotation.y;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          u.mesh.rotation.y += yDiff * Math.min(1, simDt * 4);
          if (u.y <= parkedY) {
            u.x = u.campSlotPos.x;
            u.z = u.campSlotPos.z;
            u.y = parkedY;
            u.airState = "parked";
            u.campState = "stationed";
            u.idleWaitTimer = 0;
            u.status = "Đang nghỉ tại trại";
          }
        }
      } else if (u.airState === "resupplying") {
        u.resupplyTimer -= simDt;
        u.status = "Đang tiếp tế (" + Math.max(0, u.resupplyTimer).toFixed(1) + "s)";
        if (u.resupplyTimer <= 0) {
          u.ammo = u.maxAmmo;
          u.bombsExpended = false;
          const anim = u.mesh.userData.anim || {};
          if (anim.bombMeshes) anim.bombMeshes.forEach(bm => { bm.visible = true; });
          u.airState = "parked";
          u.status = "Sẵn sàng (Đỗ tại sân bay)";
        }
      }

      u.mesh.position.set(u.x, u.y, u.z);
      u.selRing.position.set(u.x, Math.max(groundY, Game.CONFIG.WATER_LEVEL) + 0.35, u.z);
    },

    // Cập nhật trạng thái Bệ phòng không cố định (G6.7): Thu hồi -> Di chuyển -> Triển khai -> Trực chiến
    updateFixedAAUnit: function (u, simDt) {
      if (u.aaState === "packing") {
        u.aaTimer -= simDt;
        if (u.aaTimer <= 0) {
          u.aaState = "moving";
          if (u.pendingMoveDest && u.pendingMoveDest.path) {
            u.path = u.pendingMoveDest.path;
            u.moveTarget = u.path[0];
            u.pendingMoveDest = null;
            u.status = "Đang di chuyển";
          } else {
            u.status = "Đã thu hồi (Sẵn sàng di chuyển)";
          }
        }
      } else if (u.aaState === "moving" && !u.moveTarget) {
        u.aaState = "deploying";
        u.aaTimer = 1.8;
        u.status = "Đang triển khai trực chiến";
      } else if (u.aaState === "deploying") {
        u.aaTimer -= simDt;
        if (u.aaTimer <= 0) {
          u.aaState = "deployed";
          u.status = "Trực chiến";
        }
      }
      if (u.rangeRing) {
        const gy = Math.max(Game.MapData.getTerrainHeight(u.x, u.z), Game.CONFIG.WATER_LEVEL);
        u.rangeRing.position.set(u.x, gy + 0.45, u.z);
      }
    },

    // Cập nhật trạng thái ICBM (G6.7): Nâng ống phóng -> Phóng -> Hết đạn -> Về căn cứ nạp đạn
    updateICBMUnit: function (u, simDt) {
      const anim = u.mesh.userData.anim || {};
      const hq = u.faction === "player"
        ? (Game.MatchManager && Game.MatchManager.playerHQ)
        : (Game.MatchManager && Game.MatchManager.enemyHQ);

      if (u.icbmState === "erecting") {
        anim.erectTarget = -Math.PI / 2;
        u.icbmTimer -= simDt;
        u.status = "Đang nâng ống phóng...";
        if (u.icbmTimer <= 0) {
          u.icbmState = "firing";
          u.ammo = 0;
          u.icbmExpended = true;
          if (anim.icbmMissiles) anim.icbmMissiles.forEach(m => { m.visible = false; });
          u.mesh.updateMatrixWorld(true);

          const lp = new THREE.Vector3(u.x, u.y + 6, u.z);
          if (anim.launchAnchor) anim.launchAnchor.getWorldPosition(lp);
          const tPos = u.icbmTargetPos || { x: u.x + 80, z: u.z };

          Game.SoundManager.playICBMLaunch(lp);
          Game.EffectsManager.launchBallisticICBM(lp, tPos, (hitPos) => {
            if (Game.CombatManager) Game.CombatManager.applyICBMAreaDamage(u, hitPos);
          });

          u.icbmTimer = 1.2;
          u.status = "Đã phóng (Ống trống)";
        }
      } else if (u.icbmState === "firing") {
        u.icbmTimer -= simDt;
        if (u.icbmTimer <= 0) {
          anim.erectTarget = 0;
          u.icbmState = "empty";
          u.attackTarget = null;
          u.status = "Hết đạn — Đang về căn cứ nạp lại";
          if (hq) {
            const path = Game.Navigation.findPath(u.spec.moveClass, u.x, u.z, hq.x + 18, hq.z);
            if (path) {
              u.path = path;
              u.moveTarget = path[0];
              u.icbmState = "returning";
            }
          }
        }
      } else if (u.icbmState === "returning" || u.icbmState === "empty") {
        if (hq && Math.hypot(u.x - hq.x, u.z - hq.z) <= 34) {
          u.path = [];
          u.moveTarget = null;
          u.icbmState = "reloading";
          u.icbmTimer = 15.0;
          u.status = "Đang nạp đạn (15.0s)";
        }
      } else if (u.icbmState === "reloading") {
        u.icbmTimer -= simDt;
        u.status = "Đang nạp đạn (" + Math.max(0, u.icbmTimer).toFixed(1) + "s)";
        if (u.icbmTimer <= 0) {
          u.ammo = u.maxAmmo;
          u.icbmExpended = false;
          if (anim.icbmMissiles) anim.icbmMissiles.forEach(m => { m.visible = true; });
          u.icbmState = "ready";
          u.status = "Sẵn sàng (1/1 tên lửa)";
          if (u.faction === "player" && Game.HudController) {
            Game.HudController.showToast("ICBM đã nạp đạn xong và sẵn sàng!", false);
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
        let movedDistThisFrame = 0;

        if (u.cooldown > 0) {
          u.cooldown = Math.max(0, u.cooldown - simDt);
          if (u.cooldown === 0 && !u.moveTarget && u.jobState === "idle" && !u.icbmExpended && !u.bombsExpended) {
            u.status = "Sẵn sàng";
          }
        }

        const heliActive = u.typeId !== "helicopter" || u.airState !== "parked";
        if (heliActive) {
          if (anim.rotor) anim.rotor.rotation.y += simDt * 20;
          if (anim.rotorLod) anim.rotorLod.rotation.y += simDt * 20;
          if (anim.tailRotor) anim.tailRotor.rotation.x += simDt * 26;
          if (anim.tailRotorLod) anim.tailRotorLod.rotation.x += simDt * 26;
        }
        // Hiệu ứng ngọn lửa đốt tăng lực (afterburner) cho tiêm kích khi đang bay
        if (anim.afterburners && anim.afterburners.length > 0) {
          const flyingJet = u.airState !== "parked" && u.airState !== "resupplying";
          for (let ab = 0; ab < anim.afterburners.length; ab++) {
            anim.afterburners[ab].visible = flyingJet;
            if (flyingJet) {
              anim.afterburners[ab].scale.y = 0.8 + Math.random() * 0.55;
            }
          }
        }
        if (anim.radarDish) anim.radarDish.rotation.y += simDt * 2.2;
        if (anim.radarDishLod) anim.radarDishLod.rotation.y += simDt * 2.2;
        if (anim.erector && anim.erectTarget !== undefined) {
          const nextRot = anim.erector.rotation.x + (anim.erectTarget - anim.erector.rotation.x) * Math.min(1, simDt * 4.5);
          anim.erector.rotation.x = nextRot;
          if (anim.erectorLod) anim.erectorLod.rotation.x = nextRot;
        }

        if (u.spec.domain === "air") {
          this.updateAirUnit(u, simDt);
        } else {
          if (u.typeId === "fixed_aa") this.updateFixedAAUnit(u, simDt);
          if (u.typeId === "icbm") this.updateICBMUnit(u, simDt);
          if (u.rangeRing) {
            const gy = Math.max(MapData.getTerrainHeight(u.x, u.z), Game.CONFIG.WATER_LEVEL);
            u.rangeRing.position.set(u.x, gy + 0.45, u.z);
          }
        }

        if (u.rerouteCooldown > 0) u.rerouteCooldown = Math.max(0, u.rerouteCooldown - simDt);

        if (u.spec.domain !== "air" && u.moveTarget) {
          const dx = u.moveTarget.x - u.x;
          const dz = u.moveTarget.z - u.z;
          const dist = Math.hypot(dx, dz);
          const isIntermediate = u.path && u.path.length > 1;
          const onBridgeNow = Nav.getBridgeCorridorAt ? !!Nav.getBridgeCorridorAt(u.x, u.z, 10) : false;
          // Nới nhẹ bán kính chạm waypoint trung gian (đặc biệt trên cầu) để xe không bị khựng lại vì lệch làn 2-3m
          const reachDist = isIntermediate ? (onBridgeNow ? 5.2 : 3.6) : 2.6;

          if (dist < reachDist) {
            u.stuckTimer = 0;
            if (isIntermediate) {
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
              // Nếu đang sát mép đầu cầu bị lệch X -> nắn mượt về trục tâm cầu hợp lệ trước khi tìm đường mới
              const nearBr = Nav.getBridgeCorridorAt ? Nav.getBridgeCorridorAt(u.x, u.z, 16) : null;
              let nudged = false;
              if (nearBr) {
                const toCenterX = Math.sign(nearBr.x - u.x) * Math.min(Math.abs(nearBr.x - u.x), previewStep);
                const tryX = u.x + toCenterX;
                const tryZ = u.z + Math.sign(dz) * previewStep * 0.55;
                if (Nav.canMoveTo(u.spec.moveClass, tryX, tryZ, true).ok) {
                  u.x = tryX;
                  u.z = tryZ;
                  movedDistThisFrame = Math.hypot(toCenterX, previewStep * 0.55);
                  nudged = true;
                }
              }

              if (!nudged) {
                const finalPt = u.path && u.path.length > 0 ? u.path[u.path.length - 1] : null;
                const reroute = (finalPt && u.rerouteCooldown <= 0)
                  ? Nav.findPath(u.spec.moveClass, u.x, u.z, finalPt.x, finalPt.z)
                  : null;
                if (reroute && reroute.length > 0) {
                  u.path = reroute;
                  u.moveTarget = reroute[0];
                  u.rerouteCooldown = 0.6;
                } else if (u.rerouteCooldown <= 0) {
                  u.path = [];
                  u.moveTarget = null;
                  u.status = "Bị chặn địa hình";
                }
              }
            } else {
              const forestMod = (Game.NationSystem && Game.NationSystem.getForestModifiers)
                ? Game.NationSystem.getForestModifiers(u)
                : { speedMult: 1.0 };
              const realStep = previewStep * (check.speedMult || 1.0) * (forestMod.speedMult || 1.0);
              u.x += (dx / dist) * realStep;
              u.z += (dz / dist) * realStep;
              this.clampOnBridgeDeck(u);
              movedDistThisFrame = realStep;

              const rawH = MapData.getTerrainHeight(u.x, u.z);
              const surfaceY = MapData.isOnBridge(u.x, u.z)
                ? MapData.getBridgeDeckY(u.x, u.z)
                : (check.inWater ? Game.CONFIG.WATER_LEVEL - 0.15 : rawH);

              u.y = surfaceY;
              u.mesh.position.set(u.x, u.y, u.z);

              const desiredYaw = Math.atan2(dx, dz);
              let yawDiff = desiredYaw - u.mesh.rotation.y;
              while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
              while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
              const turnSpd = u.spec.cat === "infantry" ? 10.0 : 4.6;
              u.mesh.rotation.y += Math.max(-turnSpd * simDt, Math.min(turnSpd * simDt, yawDiff));
              u.selRing.position.set(u.x, Math.max(surfaceY, Game.CONFIG.WATER_LEVEL) + 0.32, u.z);
            }

            // Phát hiện & tự gỡ kẹt khi nhiều đơn vị cùng qua cầu hoặc hẻm hẹp (luôn tuân thủ địa hình hợp lệ)
            u.progressTimer = (u.progressTimer || 0) + simDt;
            if (u.progressTimer >= 0.55) {
              const deltaMoved = Math.hypot(u.x - (u.lastCheckX || u.x), u.z - (u.lastCheckZ || u.z));
              u.lastCheckX = u.x;
              u.lastCheckZ = u.z;
              u.progressTimer = 0;

              if (deltaMoved < 0.75) {
                u.stuckTimer = (u.stuckTimer || 0) + 0.55;
                if (u.stuckTimer >= 1.1 && u.rerouteCooldown <= 0) {
                  const finalPt = u.path && u.path.length > 0 ? u.path[u.path.length - 1] : null;
                  if (finalPt && !isIntermediate && Math.hypot(finalPt.x - u.x, finalPt.z - u.z) <= 13.5) {
                    // Đã đứng rất sát đích nhưng bị đồng đội chiếm đúng điểm -> dừng gọn tại chỗ
                    u.path = [];
                    u.moveTarget = null;
                    u.stuckTimer = 0;
                    if (u.jobState === "idle") u.status = "Sẵn sàng";
                  } else if (finalPt) {
                    const altPath = Nav.findPath(u.spec.moveClass, u.x, u.z, finalPt.x, finalPt.z);
                    if (altPath && altPath.length > 0) {
                      u.path = altPath;
                      u.moveTarget = altPath[0];
                    }
                    u.stuckTimer = 0;
                    u.rerouteCooldown = 1.0;
                  }
                }
              } else {
                u.stuckTimer = 0;
              }
            }
          }
        }

        // G9: Hoạt ảnh quân nhân bộ binh đồng bộ tốc độ bước thực tế, tư thế quỳ bắn, giật súng, nạp đạn & quan sát
        if (u.recoilTimer > 0) u.recoilTimer = Math.max(0, u.recoilTimer - simDt);
        const isMovingNow = !!(u.spec.domain !== "air" && u.moveTarget);

        if (anim.soldiers && anim.soldiers.length > 0) {
          const isRunning = isMovingNow && u.spec.spd >= 6.5;
          const isWorking = !isMovingNow && u.typeId === "engineer" &&
            (u.jobState === "harvesting" || u.jobState === "building" || u.jobState === "delivering_oil");

          if (isMovingNow) {
            // Đồng bộ nhịp chân với quãng đường thực di chuyển -> hạn chế tối đa trượt chân trên mặt đất
            u.animPhase += Math.max(simDt * 4.5, movedDistThisFrame * 1.45);
          } else if (isWorking) {
            u.animPhase += simDt * 7.8;
            // Xoay Công binh hướng thẳng vào Mỏ dầu / Công trường đang thi công / Nhà chính
            let workTarget = null;
            if (u.jobState === "harvesting" && u.assignedOilFieldId && Game.LogisticsManager) {
              workTarget = Game.LogisticsManager.getOilFieldById(u.assignedOilFieldId);
            } else if (u.jobState === "building" && u.assignedBuildingId && Game.BuildingManager) {
              workTarget = Game.BuildingManager.getBuildingById(u.assignedBuildingId);
            } else if (u.jobState === "delivering_oil" && Game.MatchManager) {
              workTarget = Game.MatchManager.playerHQ;
            }
            if (workTarget) {
              const targetYaw = Math.atan2(workTarget.x - u.x, workTarget.z - u.z);
              let diffW = targetYaw - u.mesh.rotation.y;
              while (diffW > Math.PI) diffW -= Math.PI * 2;
              while (diffW < -Math.PI) diffW += Math.PI * 2;
              u.mesh.rotation.y += Math.max(-7.0 * simDt, Math.min(7.0 * simDt, diffW));
            }
            // Hiệu ứng tia hàn / hơi dầu định kỳ để nhìn rõ Công binh đang thao tác từ camera RTS
            if (Math.random() < simDt * 2.2 && Game.EffectsManager && Game.EffectsManager.spawnWorkEffect) {
              const fxPos = new THREE.Vector3(
                u.x + Math.sin(u.mesh.rotation.y) * 2.4,
                u.y,
                u.z + Math.cos(u.mesh.rotation.y) * 2.4
              );
              Game.EffectsManager.spawnWorkEffect(fxPos, u.jobState === "building");
            }
          } else {
            u.animPhase += simDt * 2.1;
          }

          for (let s = 0; s < anim.soldiers.length; s++) {
            const rig = anim.soldiers[s];
            if (!rig) continue;
            const ph = u.animPhase + rig.phaseOffset;

            if (isMovingNow) {
              const swing = Math.sin(ph) * (isRunning ? 0.72 : 0.50);
              rig.root.position.y += (0 - rig.root.position.y) * Math.min(1, simDt * 8);
              rig.leftLeg.rotation.x = swing;
              rig.rightLeg.rotation.x = -swing;
              rig.leftArm.rotation.x = -swing * 0.78;
              rig.rightArm.rotation.x = -0.38 + swing * 0.32;
              rig.torsoGroup.position.y = 0.76 + Math.abs(Math.cos(ph)) * 0.065;
              rig.torsoGroup.rotation.x = isRunning ? 0.16 : 0.07;
              if (rig.head) rig.head.rotation.y *= 0.85;
            } else if (isWorking) {
              // G9-CP2: Hoạt ảnh Công binh đang thao tác khai thác dầu / vận hành van / hàn công trình rất sống động
              const workWave = Math.sin(ph);
              rig.root.position.y += (-0.08 - rig.root.position.y) * Math.min(1, simDt * 8);
              rig.leftLeg.rotation.x = -0.26;
              rig.rightLeg.rotation.x = 0.26;
              rig.torsoGroup.position.y = 0.74 + Math.abs(workWave) * 0.045;
              rig.torsoGroup.rotation.x = 0.26 + workWave * 0.15;
              rig.rightArm.rotation.x = -0.95 + workWave * 0.68;
              rig.leftArm.rotation.x = -0.68 - workWave * 0.38;
              if (rig.head) rig.head.rotation.y = workWave * 0.16;
            } else if (u.attackTarget || u.recoilTimer > 0) {
              // Tư thế chiến đấu: quỳ thấp vững chắc, ngắm bắn, giật nhẹ khi nổ súng & nạp đạn giữa các loạt
              const kick = u.recoilTimer > 0 ? Math.sin((u.recoilTimer / 0.25) * Math.PI) * 0.26 : 0;
              const reloading = u.fireTimer > 0.35 && u.fireTimer < 0.85 && u.recoilTimer <= 0;
              rig.root.position.y += (-0.18 - rig.root.position.y) * Math.min(1, simDt * 7);
              rig.leftLeg.rotation.x = -0.52;
              rig.rightLeg.rotation.x = 0.42;
              rig.leftArm.rotation.x = reloading ? -0.95 : -0.62;
              rig.rightArm.rotation.x = (reloading ? -0.58 : -0.90) - kick;
              rig.torsoGroup.position.y = 0.74;
              rig.torsoGroup.rotation.x = 0.12 - kick * 0.45;
              if (rig.head) rig.head.rotation.y *= 0.85;
            } else if (u.campState === "stationed") {
              // G15: Hoạt ảnh sinh hoạt nhẹ khi nghỉ ngơi trong Trại tập trung (hạ súng thoải mái, quay đầu trò chuyện, nhún chân nhẹ)
              const restWave = Math.sin(ph * 0.75);
              const chatWave = Math.sin(ph * 0.55 + s * 1.7);
              rig.root.position.y += (0 - rig.root.position.y) * Math.min(1, simDt * 6);
              rig.leftLeg.rotation.x = restWave * 0.08;
              rig.rightLeg.rotation.x = -restWave * 0.08;
              rig.leftArm.rotation.x = -0.10 + chatWave * 0.14;
              rig.rightArm.rotation.x += (0.08 - rig.rightArm.rotation.x) * Math.min(1, simDt * 5);
              rig.torsoGroup.position.y = 0.76 + Math.sin(ph * 1.1) * 0.032;
              rig.torsoGroup.rotation.x = restWave * 0.04;
              if (rig.head) rig.head.rotation.y = chatWave * 0.52;
            } else {
              // Đứng nghỉ tự nhiên: hít thở nhẹ + quay đầu quan sát xung quanh
              rig.root.position.y += (0 - rig.root.position.y) * Math.min(1, simDt * 6);
              rig.leftLeg.rotation.x *= 0.85;
              rig.rightLeg.rotation.x *= 0.85;
              rig.leftArm.rotation.x *= 0.85;
              rig.rightArm.rotation.x += (-0.16 - rig.rightArm.rotation.x) * Math.min(1, simDt * 5);
              rig.torsoGroup.position.y = 0.76 + Math.sin(ph) * 0.025;
              rig.torsoGroup.rotation.x *= 0.85;
              if (rig.head) rig.head.rotation.y = Math.sin(ph * 0.45) * 0.32;
            }
          }
        }

        // G13-Step2: Vệt xích / bánh xe cong mượt liên tục trên cát/đất + bụi cát + quay bánh xe
        const isGroundVehicle = (u.spec.domain === "land" && u.spec.cat !== "infantry" && u.typeId !== "fixed_aa");
        if (isGroundVehicle && isMovingNow && movedDistThisFrame > 0.005) {
          if (Game.EffectsManager) {
            if (Game.EffectsManager.recordVehicleTrack) Game.EffectsManager.recordVehicleTrack(u);
            if (Math.random() < simDt * 4.0 && Game.EffectsManager.spawnSandDustKick) {
              Game.EffectsManager.spawnSandDustKick(u.x, u.y, u.z);
            }
          }
        } else if (isGroundVehicle && !isMovingNow) {
          u._trackState = null;
        }
        if (anim.wheels && anim.wheels.length > 0 && isMovingNow) {
          const wheelRot = movedDistThisFrame * 0.55;
          for (let w = 0; w < anim.wheels.length; w++) {
            anim.wheels[w].rotation.x += wheelRot;
          }
        }
        if (anim.bodyGroups && anim.bodyGroups.length > 0) {
          const bounce = isMovingNow ? Math.sin(u.animPhase * 6.5) * 0.05 : 0;
          const movePitch = isMovingNow ? Math.cos(u.animPhase * 5.0) * 0.025 : 0;
          // Hiệu ứng thân xe tăng giật nhẹ về sau khi khai hỏa
          const fireRock = u.recoilTimer > 0 ? -Math.sin((u.recoilTimer / 0.25) * Math.PI) * 0.055 : 0;
          u.animPhase += simDt * 2.2;
          for (let b = 0; b < anim.bodyGroups.length; b++) {
            anim.bodyGroups[b].position.y = bounce;
            anim.bodyGroups[b].rotation.x = movePitch + fireRock;
          }
        }
        if (anim.turrets && anim.turrets.length > 0) {
          let desiredLocalYaw = 0;
          if (u.attackTarget && u.attackTarget.hp > 0) {
            const worldAim = Math.atan2(u.attackTarget.x - u.x, u.attackTarget.z - u.z);
            desiredLocalYaw = worldAim - u.mesh.rotation.y;
          }
          while (desiredLocalYaw > Math.PI) desiredLocalYaw -= Math.PI * 2;
          while (desiredLocalYaw < -Math.PI) desiredLocalYaw += Math.PI * 2;
          for (let t = 0; t < anim.turrets.length; t++) {
            let diffT = desiredLocalYaw - anim.turrets[t].rotation.y;
            while (diffT > Math.PI) diffT -= Math.PI * 2;
            while (diffT < -Math.PI) diffT += Math.PI * 2;
            anim.turrets[t].rotation.y += Math.max(-3.5 * simDt, Math.min(3.5 * simDt, diffT));
          }
        }
        // Nâng hạ nòng pháo / bệ phóng tên lửa theo mục tiêu & trạng thái triển khai phòng không
        if (anim.barrelPitches && anim.barrelPitches.length > 0) {
          let targetPitch = 0;
          if (u.typeId === "fixed_aa") {
            targetPitch = (u.aaState === "deployed" || u.aaState === "deploying") ? -0.62 : 0.0;
          } else if (u.typeId === "missile_launcher") {
            targetPitch = u.attackTarget ? -0.56 : -0.34;
          } else if (u.attackTarget && u.attackTarget.hp > 0) {
            const hDist = Math.max(8, Math.hypot(u.attackTarget.x - u.x, u.attackTarget.z - u.z));
            const dy = (u.attackTarget.y || 0) - u.y;
            targetPitch = -Math.max(-0.18, Math.min(0.45, Math.atan2(dy, hDist)));
          }
          for (let bp = 0; bp < anim.barrelPitches.length; bp++) {
            anim.barrelPitches[bp].rotation.x += (targetPitch - anim.barrelPitches[bp].rotation.x) * Math.min(1, simDt * 4.5);
          }
        }
        if (anim.barrels && anim.barrels.length > 0) {
          const recoilZ = u.recoilTimer > 0 ? -Math.sin((u.recoilTimer / 0.25) * Math.PI) * 0.72 : 0;
          for (let br = 0; br < anim.barrels.length; br++) {
            anim.barrels[br].position.z = recoilZ;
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
      if (Game.SquadManager && Game.SquadManager.tick) Game.SquadManager.tick(simDt);
    }
  };

  Game.UnitManager = UnitManager;
})(window);
