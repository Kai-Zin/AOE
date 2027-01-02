(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const FogOfWar = {
    gridSize: 120,
    state: null,
    canvas: null,
    ctx: null,
    texture: null,
    overlayMesh: null,
    timer: 0,

    init: function () {
      const CONFIG = Game.CONFIG;
      this.gridSize = CONFIG.RTS.FOG_GRID_SIZE || 120;
      this.state = new Uint8Array(this.gridSize * this.gridSize);

      this.canvas = document.createElement("canvas");
      this.canvas.width = this.gridSize;
      this.canvas.height = this.gridSize;
      this.ctx = this.canvas.getContext("2d");

      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.minFilter = THREE.LinearFilter;
      this.texture.magFilter = THREE.LinearFilter;

      const segs = 128;
      const geo = new THREE.PlaneGeometry(CONFIG.PLAYABLE_SIZE, CONFIG.PLAYABLE_SIZE, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = Math.max(Game.MapData.getTerrainHeight(x, z), CONFIG.WATER_LEVEL);
        const bH = Game.MapData.isOnBridge(x, z) ? Game.MapData.getBridgeDeckY(x, z) : h;
        pos.setY(i, Math.max(h, bH) + 2.5);
      }

      const mat = new THREE.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      });

      this.overlayMesh = new THREE.Mesh(geo, mat);
      this.overlayMesh.renderOrder = 5;
      Game.Engine.scene.add(this.overlayMesh);

      this.reset();
    },

    rebuildOverlayHeights: function () {
      if (!this.overlayMesh) return;
      const pos = this.overlayMesh.geometry.attributes.position;
      const wl = Game.CONFIG.WATER_LEVEL;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = Math.max(Game.MapData.getTerrainHeight(x, z), wl);
        const bH = Game.MapData.isOnBridge(x, z) ? Game.MapData.getBridgeDeckY(x, z) : h;
        pos.setY(i, Math.max(h, bH) + 2.5);
      }
      pos.needsUpdate = true;
    },

    reset: function () {
      this.state.fill(0);
      this.timer = 999;
      this.redrawTexture();
    },

    worldToGrid: function (x, z) {
      const size = Game.CONFIG.PLAYABLE_SIZE;
      const half = size / 2;
      const gx = Math.floor(((x + half) / size) * this.gridSize);
      const gz = Math.floor(((z + half) / size) * this.gridSize);
      return {
        gx: Math.max(0, Math.min(this.gridSize - 1, gx)),
        gz: Math.max(0, Math.min(this.gridSize - 1, gz))
      };
    },

    revealCircle: function (wx, wz, radiusMeters) {
      const size = Game.CONFIG.PLAYABLE_SIZE;
      const cellSize = size / this.gridSize;
      const rCells = Math.ceil(radiusMeters / cellSize);
      const center = this.worldToGrid(wx, wz);
      const r2 = rCells * rCells;

      const minX = Math.max(0, center.gx - rCells);
      const maxX = Math.min(this.gridSize - 1, center.gx + rCells);
      const minZ = Math.max(0, center.gz - rCells);
      const maxZ = Math.min(this.gridSize - 1, center.gz + rCells);

      for (let gz = minZ; gz <= maxZ; gz++) {
        const dz = gz - center.gz;
        const row = gz * this.gridSize;
        for (let gx = minX; gx <= maxX; gx++) {
          const dx = gx - center.gx;
          if (dx * dx + dz * dz <= r2) {
            this.state[row + gx] = 2;
          }
        }
      }
    },

    getStateAtWorld: function (x, z) {
      const g = this.worldToGrid(x, z);
      return this.state[g.gz * this.gridSize + g.gx];
    },

    isVisible: function (x, z) {
      return this.getStateAtWorld(x, z) === 2;
    },

    redrawTexture: function () {
      const N = this.gridSize;
      const img = this.ctx.createImageData(N, N);
      const data = img.data;

      for (let i = 0; i < this.state.length; i++) {
        const s = this.state[i];
        const idx = i * 4;
        data[idx]     = 14;
        data[idx + 1] = 17;
        data[idx + 2] = 20;
        if (s === 0) {
          data[idx + 3] = 228;
        } else if (s === 1) {
          data[idx + 3] = 118;
        } else {
          data[idx + 3] = 0;
        }
      }

      this.ctx.putImageData(img, 0, 0);
      this.texture.needsUpdate = true;
    },

    update: function (dt) {
      this.timer += dt;
      if (this.timer < Game.CONFIG.RTS.FOG_UPDATE_INTERVAL) return;
      this.timer = 0;

      for (let i = 0; i < this.state.length; i++) {
        if (this.state[i] === 2) this.state[i] = 1;
      }

      const mm = Game.MatchManager;
      if (mm && mm.playerHQ && mm.playerHQ.hp > 0) {
        this.revealCircle(mm.playerHQ.x, mm.playerHQ.z, Game.CONFIG.RTS.HQ_VISION_RADIUS);
      }

      // Mở tầm nhìn quanh các công trình quân ta (G3)
      if (Game.BuildingManager && Game.BuildingManager.buildings) {
        const blds = Game.BuildingManager.buildings;
        for (let i = 0; i < blds.length; i++) {
          const b = blds[i];
          if (b.faction === "player") {
            const vis = b.state === "completed" ? b.spec.vision : 32;
            this.revealCircle(b.x, b.z, vis);
          } else if (b.mesh) {
            b.mesh.visible = this.isVisible(b.x, b.z);
          }
        }
      }

      if (Game.UnitManager && Game.UnitManager.units) {
        const units = Game.UnitManager.units;
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u.faction === "player") {
            this.revealCircle(u.x, u.z, u.spec.vision || 50);
          }
        }
      }

      if (mm && mm.enemyHQ && mm.enemyHQ.mesh) {
        mm.enemyHQ.mesh.visible = this.isVisible(mm.enemyHQ.x, mm.enemyHQ.z);
      }
      if (Game.UnitManager && Game.UnitManager.units) {
        const units = Game.UnitManager.units;
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u.faction === "enemy") {
            u.mesh.visible = this.isVisible(u.x, u.z);
          }
        }
      }

      this.redrawTexture();
    }
  };

  Game.FogOfWar = FogOfWar;
})(window);
