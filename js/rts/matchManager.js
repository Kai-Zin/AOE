(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const MatchManager = {
    playerHQ: null,
    enemyHQ: null,
    oilFields: [],
    matchGroup: null,
    oilFieldCounter: 1,

    init: function () {
      this.matchGroup = new THREE.Group();
      Game.Engine.scene.add(this.matchGroup);
    },

    clearMatchObjects: function () {
      while (this.matchGroup.children.length > 0) {
        this.matchGroup.remove(this.matchGroup.children[0]);
      }
      this.playerHQ = null;
      this.enemyHQ = null;
      this.oilFields = [];
      this.oilFieldCounter = 1;
      if (Game.BuildingManager) {
        Game.BuildingManager.reset();
      }
      if (Game.UnitManager) {
        Game.UnitManager.clearAllUnits();
      }
      if (Game.EffectsManager && Game.EffectsManager.resetDynamicEffects) {
        Game.EffectsManager.resetDynamicEffects();
      }
    },

    findRandomSiteInBox: function (xMin, xMax, zMin, zMax, radius, existingSites, minDistFrom, minDistVal) {
      for (let attempt = 0; attempt < 260; attempt++) {
        const x = xMin + Math.random() * (xMax - xMin);
        const z = zMin + Math.random() * (zMax - zMin);
        if (minDistFrom && Math.hypot(x - minDistFrom.x, z - minDistFrom.z) < minDistVal) {
          continue;
        }
        if (Game.Navigation.isValidStructureSite(x, z, radius, existingSites)) {
          return { x: x, z: z, r: radius };
        }
      }
      return null;
    },

    findRandomSite: function (zMin, zMax, radius, existingSites, minDistFrom, minDistVal) {
      const half = Game.CONFIG.PLAYABLE_SIZE / 2 - 42;
      return this.findRandomSiteInBox(-half, half, zMin, zMax, radius, existingSites, minDistFrom, minDistVal);
    },

    findSiteNear: function (centerX, centerZ, minR, maxR, radius, existingSites) {
      for (let attempt = 0; attempt < 180; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = minR + Math.random() * (maxR - minR);
        const x = centerX + Math.cos(angle) * dist;
        const z = centerZ + Math.sin(angle) * dist;
        if (Game.Navigation.isValidStructureSite(x, z, radius, existingSites)) {
          return { x: x, z: z, r: radius };
        }
      }
      return null;
    },

    startNewMatch: function () {
      this.clearMatchObjects();
      Game.SimState.elapsedTime = 0;
      Game.EconomyManager.reset();
      Game.LogisticsManager.reset();
      if (Game.CombatManager) Game.CombatManager.reset();
      if (Game.AIController) Game.AIController.reset();

      const RTS = Game.CONFIG.RTS;
      const ECO = Game.CONFIG.ECONOMY;
      const placedSites = [];

      const isFrozen = Game.SimState && Game.SimState.mapId === "frozen_front";
      let pSite = isFrozen
        ? (this.findRandomSiteInBox(-520, 80, 260, 580, 19, placedSites, null, 0) || this.findRandomSite(220, 580, 19, placedSites, null, 0))
        : this.findRandomSite(220, 580, 19, placedSites, null, 0);
      if (!pSite) pSite = isFrozen ? { x: -210, z: 495, r: 14 } : { x: -40, z: 480, r: 14 };
      placedSites.push(pSite);

      let eSite = isFrozen
        ? (this.findRandomSiteInBox(-80, 520, -580, -260, 19, placedSites, pSite, RTS.MIN_BASE_DISTANCE) || this.findRandomSite(-580, -220, 19, placedSites, pSite, RTS.MIN_BASE_DISTANCE))
        : this.findRandomSite(-580, -220, 19, placedSites, pSite, RTS.MIN_BASE_DISTANCE);
      if (!eSite) eSite = this.findRandomSite(-580, 580, 19, placedSites, pSite, 520);
      if (!eSite) eSite = isFrozen ? { x: 210, z: -495, r: 14 } : { x: 60, z: -480, r: 14 };
      placedSites.push(eSite);

      const pNation = Game.NationSystem ? Game.NationSystem.getFactionNation("player") : null;
      const eNation = Game.NationSystem ? Game.NationSystem.getFactionNation("enemy") : null;
      const pHQSpec = (Game.NationSystem && Game.NationSystem.getModifiedBuildingSpec)
        ? Game.NationSystem.getModifiedBuildingSpec(Game.getBuildingSpec("hq"), "player")
        : Game.getBuildingSpec("hq");
      const eHQSpec = (Game.NationSystem && Game.NationSystem.getModifiedBuildingSpec)
        ? Game.NationSystem.getModifiedBuildingSpec(Game.getBuildingSpec("hq"), "enemy")
        : Game.getBuildingSpec("hq");

      const pY = Game.MapData.getTerrainHeight(pSite.x, pSite.z);
      const pMesh = Game.ModelFactory.createHQModel("player", pNation ? pNation.id : "vietnam");
      pMesh.position.set(pSite.x, pY, pSite.z);
      this.matchGroup.add(pMesh);

      this.playerHQ = {
        id: "hq_player",
        name: "Nhà chính " + (pNation ? pNation.name : "") + " (Quân ta)",
        faction: "player",
        nationId: pNation ? pNation.id : "vietnam",
        x: pSite.x,
        y: pY,
        z: pSite.z,
        radius: 18,
        hp: pHQSpec ? pHQSpec.maxHp : RTS.HQ_MAX_HP,
        maxHp: pHQSpec ? pHQSpec.maxHp : RTS.HQ_MAX_HP,
        spec: pHQSpec,
        queue: [],
        trainTimer: 0,
        mesh: pMesh
      };

      const eY = Game.MapData.getTerrainHeight(eSite.x, eSite.z);
      const eMesh = Game.ModelFactory.createHQModel("enemy", eNation ? eNation.id : "russia");
      eMesh.position.set(eSite.x, eY, eSite.z);
      eMesh.visible = false;
      this.matchGroup.add(eMesh);

      this.enemyHQ = {
        id: "hq_enemy",
        name: "Nhà chính " + (eNation ? eNation.name : "") + " (Địch)",
        faction: "enemy",
        nationId: eNation ? eNation.id : "russia",
        x: eSite.x,
        y: eY,
        z: eSite.z,
        radius: 18,
        hp: eHQSpec ? eHQSpec.maxHp : RTS.HQ_MAX_HP,
        maxHp: eHQSpec ? eHQSpec.maxHp : RTS.HQ_MAX_HP,
        mesh: eMesh
      };

      const pOil = this.findSiteNear(pSite.x, pSite.z, 46, 86, 12, placedSites);
      if (pOil) { placedSites.push(pOil); this.spawnOilField(pOil.x, pOil.z, ECO.OIL_FIELD_NEAR_RESERVE, ECO.OIL_FIELD_NEAR_MAX_RATE); }

      const eOil = this.findSiteNear(eSite.x, eSite.z, 46, 86, 12, placedSites);
      if (eOil) { placedSites.push(eOil); this.spawnOilField(eOil.x, eOil.z, ECO.OIL_FIELD_NEAR_RESERVE, ECO.OIL_FIELD_NEAR_MAX_RATE); }

      const remaining = Math.max(0, RTS.OIL_FIELDS_TOTAL - this.oilFields.length);
      for (let i = 0; i < remaining; i++) {
        const site = this.findRandomSite(-480, 480, 12, placedSites, null, 0);
        if (site) {
          placedSites.push(site);
          this.spawnOilField(site.x, site.z, ECO.OIL_FIELD_MID_RESERVE, ECO.OIL_FIELD_MID_MAX_RATE);
        }
      }

      const count = RTS.STARTING_ENGINEERS;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + 0.4;
        const dist = 25;
        const ex = pSite.x + Math.cos(angle) * dist;
        const ez = pSite.z + Math.sin(angle) * dist;
        Game.UnitManager.spawnUnit("engineer", ex, ez, "player", true);
      }

      // Sinh sẵn 4 đơn vị phòng thủ ban đầu cho AI địch quanh Nhà chính địch (ẩn dưới Fog of War)
      Game.UnitManager.spawnUnit("infantry", eSite.x - 26, eSite.z + 24, "enemy", true);
      Game.UnitManager.spawnUnit("infantry", eSite.x + 26, eSite.z + 24, "enemy", true);
      Game.UnitManager.spawnUnit("tank", eSite.x, eSite.z + 32, "enemy", true);
      Game.UnitManager.spawnUnit("aa_vehicle", eSite.x - 32, eSite.z - 14, "enemy", true);

      Game.FogOfWar.reset();
      Game.FogOfWar.update(999);
      Game.CameraController.desiredZoom = Game.CONFIG.DEFAULT_ZOOM;
      Game.CameraController.zoom = Game.CONFIG.DEFAULT_ZOOM;
      Game.CameraController.jumpTo(pSite.x, pSite.z, true);
      Game.CameraController.update(0);

      if (Game.HudController) {
        Game.HudController.updateHQBar();
        Game.HudController.updateResourceBar();
        if (Game.HudController.updateNationHUD) Game.HudController.updateNationHUD();
        if (Game.HudController.refreshBuildDockIfActive) Game.HudController.refreshBuildDockIfActive();
        const vsLabel = (pNation && eNation) ? (pNation.name + " vs " + eNation.name) : "Trận mới";
        Game.HudController.showToast("Bắt đầu trận đấu: " + vsLabel + "!", false);
      }
    },

    spawnOilField: function (x, z, reserve, maxRate) {
      const y = Game.MapData.getTerrainHeight(x, z);
      const mesh = Game.ModelFactory.createOilFieldModel();
      mesh.position.set(x, y, z);
      this.matchGroup.add(mesh);

      const id = "oil_" + (this.oilFieldCounter++);
      this.oilFields.push({
        id: id,
        name: "Mỏ dầu #" + (this.oilFields.length + 1),
        x: x,
        y: y,
        z: z,
        radius: 11.5,
        totalReserve: reserve,
        remaining: reserve,
        extracted: 0,
        waitingOil: 0,
        maxRate: maxRate,
        currentRate: 0,
        status: "Chưa khai thác",
        depleted: false,
        mesh: mesh
      });
    },

    findNearestOilField: function (x, z) {
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.oilFields.length; i++) {
        const f = this.oilFields[i];
        if (f.depleted) continue;
        const d = Math.hypot(x - f.x, z - f.z);
        if (d < bestDist) {
          best = f;
          bestDist = d;
        }
      }
      return best;
    }
  };

  Game.MatchManager = MatchManager;
})(window);
