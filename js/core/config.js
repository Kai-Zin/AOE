(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  Game.CONFIG = {
    PLAYABLE_SIZE: 1440,      // Mở rộng 2x chiều rộng & 2x chiều dài = diện tích x4 (1440m x 1440m)
    WORLD_SIZE: 2040,         // Địa hình bao quanh che kín mép khi zoom xa
    TERRAIN_SEGMENTS: 220,    // Giữ mượt FPS trên Chrome
    WATER_LEVEL: -1.35,
    GRID_CELL: 12,
    CAMERA_FOV: 26,                  // Ống kính tele giả trực giao kiểu Defilade (giảm méo phối cảnh, cực sắc nét)
    CAMERA_PITCH: 44 * Math.PI / 180,// Góc nghiêng 44° phô bày chiều cao kiến trúc, tháp pháo & bóng đổ dài
    CAMERA_YAW: 35 * Math.PI / 180,  // Góc xoay chéo Isometric 35° chuẩn sa bàn chiến thuật
    MIN_ZOOM: 72,
    MAX_ZOOM: 420,                   // Tương đương tầm bao quát cũ nhưng ở góc tele 26° cực sắc nét
    DEFAULT_ZOOM: 190,

    // Cấu hình trận đấu RTS
    RTS: {
      STARTING_ENGINEERS: 4,
      HQ_MAX_HP: 4500,
      HQ_VISION_RADIUS: 115,
      MIN_BASE_DISTANCE: 680,
      OIL_FIELDS_TOTAL: 10,
      FOG_GRID_SIZE: 120,
      FOG_UPDATE_INTERVAL: 0.14
    },

    // Cấu hình kinh tế tối ưu (chỉ Tiền & Dầu)
    ECONOMY: {
      START_MONEY: 1200,
      MAX_MONEY: 50000,
      START_OIL: 300,
      MAX_OIL: 25000,

      HQ_PASSIVE_MONEY_PER_SEC: 8,    // Nhà chính tự tạo +8 Tiền/giây
      OIL_TO_MONEY_BONUS: 1.5,        // Mỗi 1 Dầu giao về Nhà chính thưởng thêm +1.5 Tiền

      OIL_FIELD_NEAR_RESERVE: 5000,
      OIL_FIELD_MID_RESERVE: 8500,
      OIL_FIELD_NEAR_MAX_RATE: 10,
      OIL_FIELD_MID_MAX_RATE: 13,
      ENGINEER_EFFICIENCY_CURVE: [0.45, 0.72, 0.90, 1.00],
      OIL_FIELD_MAX_WAITING: 1500,

      ENGINEER_CARRY_CAPACITY: 40,
      ENGINEER_DELIVER_TIME: 1.0,
      ENGINEER_WORK_RADIUS: 21.0,

      TRUCK_CARRY_CAPACITY: 240,
      TRUCK_LOAD_RATE: 60,
      TRUCK_DELIVER_TIME: 1.4,
      TRUCK_WORK_RADIUS: 23.0,
      HQ_DELIVER_RADIUS: 31.0
    },

    // Cấu hình xây dựng căn cứ
    BUILDING: {
      CANCEL_REFUND_RATIO: 0.75,
      MIN_BUILDING_SPACING: 7.0,
      ENGINEER_BUILD_MARGIN: 10.5,
      BUILD_EFFICIENCY_CURVE: [1.0, 1.55, 1.95, 2.25]
    },

    // Giới hạn đơn vị & công trình hậu cần cho mỗi người chơi
    LIMITS: {
      MAX_ENGINEERS: 5,
      MAX_OIL_TRUCKS: 2,
      MAX_SUPPLY_DEPOTS: 2
    },

    // Cấu hình Hệ thống Trại tập trung quân (G15)
    RALLY_CAMP: {
      HALF_W: 38,
      HALF_D: 34,
      GATE_HALF_W: 11,
      GATE_OUTSIDE_Z: 42,
      IDLE_RETURN_MIN_SEC: 180,  // 3 phút không giao tranh
      IDLE_RETURN_MAX_SEC: 240,  // 4 phút không giao tranh
      RETRY_COOLDOWN_SEC: 30,
      CAPACITY: {
        infantry: 8,
        vehicle:  6,
        air:      4,
        special:  2
      }
    }
  };

  Game.SimState = {
    paused: false,
    speed: 1,
    elapsedTime: 0,
    mapId: "desert_front",
    playerNation: "vietnam",
    enemyNation: "russia",
    qualityLevel: "high",
    highQuality: true,
    boxSelectMode: false // Mặc định chuột trái là KÉO BẢN ĐỒ (Shift+Kéo hoặc bật nút để Quét chọn)
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2D(ix, iz) {
    const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);

    const a = hash2D(ix, iz);
    const b = hash2D(ix + 1, iz);
    const c = hash2D(ix, iz + 1);
    const d = hash2D(ix + 1, iz + 1);

    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z, octaves) {
    const oct = octaves === undefined ? 4 : octaves;
    let value = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < oct; i++) {
      value += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
      freq *= 2.05;
      amp *= 0.5;
    }
    return value;
  }

  Game.MathUtils = {
    mulberry32: mulberry32,
    rng: mulberry32(20270303),
    hash2D: hash2D,
    valueNoise: valueNoise,
    fbm: fbm
  };
})(window);
