(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  if (typeof THREE === "undefined") {
    document.getElementById("loading-screen").classList.add("hidden");
    document.getElementById("error-banner").style.display = "block";
    return;
  }

  // Khởi tạo toàn bộ các module theo đúng thứ tự phụ thuộc
  Game.Engine.init();
  Game.SoundManager.init();
  Game.TerrainBuilder.init();
  Game.PropsBuilder.init();
  Game.EffectsManager.init();
  Game.ModelFactory.init();
  Game.Navigation.init();
  Game.FogOfWar.init();
  Game.EconomyManager.init();
  Game.LogisticsManager.init();
  Game.BuildingManager.init();
  if (Game.RallyCampManager) Game.RallyCampManager.init();
  Game.CombatManager.init();
  Game.SquadManager.init();
  Game.MatchManager.init();
  if (Game.SaveManager) Game.SaveManager.init();
  Game.CameraController.init();
  Game.UnitManager.init();
  Game.AIController.init();
  Game.Minimap.init();
  Game.HudController.init();

  // Khởi tạo trận đấu nền & mở Menu chính
  Game.MatchManager.startNewMatch();
  Game.MenuController.init();

  let lastTime = performance.now();
  let fpsFrames = 0;
  let fpsTimer = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    fpsFrames++;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.5) {
      Game.HudController.updateFps(Math.round(fpsFrames / fpsTimer));
      fpsFrames = 0;
      fpsTimer = 0;
    }

    Game.CameraController.update(rawDt);

    const SimState = Game.SimState;
    if (!SimState.paused) {
      const simDt = rawDt * SimState.speed;
      SimState.elapsedTime += simDt;
      Game.HudController.updateClock(SimState.elapsedTime);
      Game.TerrainBuilder.updateEnvironment(simDt, SimState.elapsedTime);
      Game.EffectsManager.update(simDt);
      if (Game.SoundManager && Game.SoundManager.update) Game.SoundManager.update(simDt);
      Game.UnitManager.update(simDt);
      Game.EconomyManager.update(simDt);
      Game.LogisticsManager.update(simDt);
      Game.BuildingManager.update(simDt);
      Game.CombatManager.update(simDt);
      if (Game.RallyCampManager) Game.RallyCampManager.update(simDt);
      Game.FogOfWar.update(simDt);
      Game.AIController.update(simDt);
      Game.HudController.tickLivePanel(simDt);
      if (Game.SaveManager) Game.SaveManager.update(simDt);
    }

    if (Game.BuildingManager && Game.BuildingManager.updatePlacementUI) {
      Game.BuildingManager.updatePlacementUI();
    }
    Game.Engine.render();
    Game.Minimap.render();
  }

  setTimeout(function () {
    document.getElementById("loading-screen").classList.add("hidden");
  }, 300);

  requestAnimationFrame(animate);
})(window);
