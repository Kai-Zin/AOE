(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  Game.BUILDING_CATALOG = [
    {
      id: "hq",
      name: "Nhà chính",
      buildable: false,
      cost: { money: 0, oil: 0 },
      buildTime: 0,
      maxHp: 4500,
      radius: 18,
      vision: 115,
      incomePerSec: 8,
      role: "Trung tâm căn cứ (+8 Tiền/s, tuyển Công binh)",
      recruits: ["engineer"]
    },
    {
      id: "barracks",
      name: "Nhà máy bộ binh",
      buildable: true,
      cost: { money: 300, oil: 0 },
      buildTime: 16,
      maxHp: 2000,
      radius: 14.5,
      vision: 65,
      role: "Tuyển Bộ binh & Trinh sát",
      recruits: ["infantry", "recon"]
    },
    {
      id: "supply_depot",
      name: "Kho hậu cần",
      buildable: true,
      cost: { money: 250, oil: 0 },
      buildTime: 14,
      maxHp: 1800,
      radius: 13.5,
      vision: 60,
      incomePerSec: 6,
      role: "Tăng kho chứa (+5000) & tạo +6 Tiền/s",
      storageBonus: { money: 5000, oil: 5000 },
      recruits: []
    },
    {
      id: "factory",
      name: "Xưởng cơ giới",
      buildable: true,
      cost: { money: 450, oil: 100 },
      buildTime: 24,
      maxHp: 2800,
      radius: 17.5,
      vision: 65,
      role: "Tuyển Xe chở dầu, Xe tăng, Xe lội nước",
      recruits: ["oil_truck", "tank", "amphibious"]
    },
    {
      id: "aa_center",
      name: "Trung tâm phòng không",
      buildable: true,
      cost: { money: 400, oil: 100 },
      buildTime: 20,
      maxHp: 2400,
      radius: 14.5,
      vision: 95,
      role: "Tuyển Xe phòng không & Bệ PK cố định",
      recruits: ["aa_vehicle", "fixed_aa"]
    },
    {
      id: "repair_bay",
      name: "Trạm sửa chữa",
      buildable: true,
      cost: { money: 350, oil: 80 },
      buildTime: 18,
      maxHp: 2100,
      radius: 14.5,
      vision: 65,
      role: "Hỗ trợ sửa chữa công trình & phương tiện",
      recruits: []
    },
    {
      id: "airfield",
      name: "Sân bay",
      buildable: true,
      cost: { money: 650, oil: 200 },
      buildTime: 30,
      maxHp: 2600,
      radius: 22,
      vision: 85,
      role: "Tuyển Máy bay chiến đấu & Trực thăng",
      recruits: ["fighter_jet", "helicopter"]
    },
    {
      id: "missile_center",
      name: "Trung tâm tên lửa",
      buildable: true,
      cost: { money: 900, oil: 350 },
      buildTime: 36,
      maxHp: 3200,
      radius: 16.5,
      vision: 75,
      role: "Tuyển Xe phóng tên lửa & ICBM",
      recruits: ["missile_launcher", "icbm"]
    },
    {
      id: "rally_camp",
      name: "Trại tập trung quân",
      buildable: true,
      cost: { money: 320, oil: 50 },
      buildTime: 20,
      maxHp: 2600,
      radius: 38,
      vision: 90,
      role: "Tập trung quân, phân khu binh chủng & tự đón quân về",
      recruits: []
    }
  ];

  Game.getBuildingSpec = function (typeId) {
    for (let i = 0; i < Game.BUILDING_CATALOG.length; i++) {
      if (Game.BUILDING_CATALOG[i].id === typeId) return Game.BUILDING_CATALOG[i];
    }
    return null;
  };
})(window);
