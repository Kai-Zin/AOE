(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  Game.UNIT_CATEGORIES = {
    infantry:   "Bộ binh",
    logistics:  "Hậu cần",
    armor:      "Cơ giới",
    missile_aa: "Tên lửa & Phòng không",
    strategic:  "Vũ khí chiến lược",
    air:        "Không quân"
  };

  Game.MOVE_CLASS_LABELS = {
    infantry:   "Bộ binh",
    ground:     "Cơ giới mặt đất",
    amphibious: "Lội nước (Đất & Sông)",
    air:        "Không quân"
  };

  // DANH MỤC 12 ĐƠN VỊ CHÍNH THỨC RTS (Cân bằng giao tranh kéo dài, không 1-hit, sức mạnh xứng đáng với giá tiền)
  Game.UNIT_CATALOG = [
    // 1. Bộ binh (Rẻ, đông, máu vừa phải)
    { id: "engineer",         name: "Công binh",              cat: "infantry",   moveClass: "infantry",   vision: 65,  hp: 220,  atk: 0,   def: 15,  spd: 5.2,  range: 0,   fireRate: 0,   canHitGround: false, canHitAir: false, radius: 4.0, domain: "land", cost: { money: 80,  oil: 0   }, trainTime: 6,  icon: "inf" },
    { id: "infantry",         name: "Bộ binh",                cat: "infantry",   moveClass: "infantry",   vision: 70,  hp: 340,  atk: 26,  def: 22,  spd: 5.0,  range: 46,  fireRate: 1.3, canHitGround: true,  canHitAir: false, radius: 4.4, domain: "land", cost: { money: 100, oil: 0   }, trainTime: 7,  action: "fire_infantry", icon: "inf" },
    { id: "recon",            name: "Trinh sát",              cat: "infantry",   moveClass: "infantry",   vision: 155, hp: 260,  atk: 22,  def: 16,  spd: 7.2,  range: 56,  fireRate: 1.4, canHitGround: true,  canHitAir: false, radius: 4.0, domain: "land", cost: { money: 120, oil: 10  }, trainTime: 8,  action: "fire_infantry", icon: "rec" },

    // 2. Hậu cần
    { id: "oil_truck",        name: "Xe chở dầu",             cat: "logistics",  moveClass: "ground",     vision: 60,  hp: 520,  atk: 0,   def: 30,  spd: 10.5, range: 0,   fireRate: 0,   canHitGround: false, canHitAir: false, radius: 6.5, domain: "land", cost: { money: 220, oil: 40  }, trainTime: 10, icon: "trk" },

    // 3. Cơ giới (Đắt tiền -> rất trâu, giáp dày, hỏa lực mạnh)
    { id: "tank",             name: "Xe tăng chủ lực",        cat: "armor",      moveClass: "ground",     vision: 85,  hp: 1450, atk: 115, def: 110, spd: 7.8,  range: 70,  fireRate: 2.6, canHitGround: true,  canHitAir: false, radius: 7.5, domain: "land", cost: { money: 380, oil: 120 }, trainTime: 14, action: "fire_cannon", icon: "tnk" },
    { id: "amphibious",       name: "Xe lội nước",            cat: "armor",      moveClass: "amphibious", vision: 85,  hp: 920,  atk: 68,  def: 65,  spd: 9.2,  range: 58,  fireRate: 1.9, canHitGround: true,  canHitAir: false, radius: 6.8, domain: "land", cost: { money: 300, oil: 90  }, trainTime: 12, action: "fire_cannon", icon: "apc" },

    // 4. Tên lửa và phòng không
    { id: "missile_launcher", name: "Xe phóng tên lửa",       cat: "missile_aa", moveClass: "ground",     vision: 80,  hp: 780,  atk: 165, def: 45,  spd: 7.5,  range: 125, fireRate: 4.2, canHitGround: true,  canHitAir: false, radius: 7.5, domain: "land", cost: { money: 480, oil: 180 }, trainTime: 16, action: "missile", icon: "mlr" },
    { id: "aa_vehicle",       name: "Xe phòng không",         cat: "missile_aa", moveClass: "ground",     vision: 100, hp: 860,  atk: 72,  def: 60,  spd: 8.2,  range: 105, fireRate: 1.6, canHitGround: true,  canHitAir: true,  radius: 7.0, domain: "land", cost: { money: 320, oil: 100 }, trainTime: 12, action: "fire_cannon", icon: "aav" },
    { id: "fixed_aa",         name: "Bệ phòng không cố định", cat: "missile_aa", moveClass: "ground",     vision: 115, hp: 1600, atk: 125, def: 95,  spd: 3.5,  range: 130, fireRate: 2.3, canHitGround: false, canHitAir: true,  radius: 8.0, domain: "land", cost: { money: 350, oil: 120 }, trainTime: 14, action: "intercept", icon: "int" },

    // 5. Vũ khí chiến lược (Siêu đắt -> siêu bền, sát thương tầm xa khủng nhưng bắn chậm)
    { id: "icbm",             name: "ICBM",                   cat: "strategic",  moveClass: "ground",     vision: 75,  hp: 1800, atk: 380, def: 85,  spd: 5.0,  range: 260, fireRate: 9.0, canHitGround: true,  canHitAir: false, radius: 9.5, domain: "land", cost: { money: 1200, oil: 500 }, trainTime: 28, action: "icbm", icon: "icb" },

    // 6. Không quân (Đắt tiền -> cơ động, hỏa lực cao, máu khá để không chết ngay lập tức)
    { id: "fighter_jet",      name: "Máy bay chiến đấu",      cat: "air",        moveClass: "air",        vision: 160, hp: 980,  atk: 145, def: 55,  spd: 25.0, range: 92,  fireRate: 2.8, canHitGround: true,  canHitAir: true,  radius: 8.5, domain: "air", altitude: 32, cost: { money: 600, oil: 220 }, trainTime: 18, action: "drop_bomb", icon: "jet" },
    { id: "helicopter",       name: "Trực thăng",             cat: "air",        moveClass: "air",        vision: 130, hp: 880,  atk: 92,  def: 48,  spd: 15.5, range: 78,  fireRate: 1.8, canHitGround: true,  canHitAir: true,  radius: 7.8, domain: "air", altitude: 22, cost: { money: 450, oil: 160 }, trainTime: 15, action: "fire_cannon", icon: "hel" }
  ];

  Game.getUnitSpec = function (typeId) {
    for (let i = 0; i < Game.UNIT_CATALOG.length; i++) {
      if (Game.UNIT_CATALOG[i].id === typeId) return Game.UNIT_CATALOG[i];
    }
    return null;
  };
})(window);
