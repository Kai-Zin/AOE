(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // CẤU HÌNH QUỐC GIA TẬP TRUNG (G16)
  // - Toàn bộ dữ liệu hình ảnh, bảng màu, kiến trúc, biến thể đơn vị, chỉ số thưởng/phạt,
  //   chi phí tuyển quân, tốc độ sản xuất, lợi thế địa hình và hồ sơ AI được khai báo tại ĐÂY.
  // - Muốn thêm quốc gia thứ 6+ chỉ cần thêm 1 phần tử vào Game.NATION_CATALOG.
  Game.NATION_CATALOG = [
    {
      id: "usa",
      name: "Mỹ",
      shortName: "USA",
      fullTitle: "Hoa Kỳ (USA)",
      styleTitle: "Không lực & Cơ động Công nghệ cao",
      description: "Lực lượng viễn chinh hiện đại với không quân vượt trội, trinh sát tầm xa sắc bén và tốc độ cơ động cao trên toàn chiến trường.",
      pros: [
        "Không quân vượt trội (+14% HP, +16% sát thương, +12% tốc độ, tiếp tế nhanh -20%)",
        "Trinh sát tầm nhìn rộng (+18% tầm nhìn) & tốc độ cơ động toàn quân (+9%)",
        "Sân bay và trinh sát hỗ trợ kiểm soát bản đồ rất tốt"
      ],
      cons: [
        "Chi phí tuyển đơn vị công nghệ cao đắt hơn (+12% cho Cơ giới, Tên lửa, Không quân, ICBM)",
        "Thời gian huấn luyện đơn vị hạng nặng lâu hơn nhẹ (+8%)"
      ],
      ratings: {
        infantry: 72,
        armor: 78,
        air: 96,
        aa: 80,
        recon: 90,
        production: 68
      },
      colors: {
        uiPrimary: "#c4a672",
        uiSecondary: "#5e6d78",
        uiAccent: "#4482b8",
        primary:   "#a8936d",  // Vàng cát trầm
        secondary: "#6e5c45",  // Nâu quân sự
        trim:      "#5a6872",  // Xanh xám
        roof:      "#4d5961",
        wall:      "#9c8c72",
        uniform:   "#8a7b60",
        helmet:    "#6e6149",
        fence:     "#5f666b",
        gate:      "#3c474f",
        signBg:    "#1e262e",
        signBorder:"#c4a672",
        camoA:     "#9e8964",
        camoB:     "#6b5a42",
        camoC:     "#58656e",
        grime:     "#42392b"
      },
      visual: {
        camoPattern: "multicam",
        archStyle: "modular_sat",     // Mái bằng thép xanh xám, ăng-ten đĩa vệ tinh, cửa cuốn xám
        unitStyle: "usa_bustle",      // Rổ trang bị sau tháp pháo, kính chiến thuật, ăng-ten đôi
        emblemStyle: "star_circle"
      },
      modifiers: {
        buildSpeedMult: 1.0,
        buildingHpMult: 1.02,
        buildingCostMult: 1.05,
        incomeMult: 1.0,
        airResupplyMult: 0.80,
        forestBonus: null,
        unitGlobal: { spd: 1.09, vision: 1.08 },
        byCategory: {
          air:        { hp: 1.14, atk: 1.16, spd: 1.12, cost: 1.12, trainTime: 1.08 },
          armor:      { cost: 1.12, trainTime: 1.06 },
          missile_aa: { cost: 1.10, trainTime: 1.06 },
          strategic:  { cost: 1.12, trainTime: 1.08 }
        },
        byUnit: {
          recon: { vision: 1.18, spd: 1.12 }
        }
      },
      aiProfile: {
        maxUnitsBonus: 0,
        airfieldMin: 8.5,
        factoryMin: 2.5,
        aaMin: 5.5,
        campMin: 3.5,
        recruitWeights: {
          infantry: 2, recon: 2, tank: 2, amphibious: 2, aa_vehicle: 1,
          helicopter: 3, fighter_jet: 3, missile_launcher: 1
        }
      }
    },

    {
      id: "russia",
      name: "Nga",
      shortName: "RUS",
      fullTitle: "Liên Bang Nga (Russia)",
      styleTitle: "Thiết giáp Hạng nặng & Hỏa lực Pháo binh",
      description: "Học thuyết đột kích bằng xe tăng giáp dày bền bỉ, kết hợp hỏa lực pháo phản lực tầm xa và hệ thống phòng thủ công sự kiên cố.",
      pros: [
        "Xe tăng & thiết giáp cực bền (+18% HP, +16% phòng thủ DEF)",
        "Pháo phản lực & tên lửa chiến lược mạnh (+16% sát thương, +10% tầm bắn)",
        "Công trình căn cứ kiên cố (+14% HP cho mọi công trình & Nhà chính)"
      ],
      cons: [
        "Đơn vị hạng nặng cơ động chậm hơn (-12% tốc độ cho Xe tăng, MLRS, ICBM)",
        "Không quân tốn kém hơn (+10% chi phí tuyển máy bay & trực thăng)"
      ],
      ratings: {
        infantry: 76,
        armor: 95,
        air: 76,
        aa: 84,
        recon: 70,
        production: 74
      },
      colors: {
        uiPrimary: "#5e7548",
        uiSecondary: "#5d666b",
        uiAccent: "#b0483a",
        primary:   "#465439",  // Xanh ô-liu đậm
        secondary: "#526341",  // Xanh rêu
        trim:      "#5a6266",  // Xám thép
        roof:      "#444c4f",
        wall:      "#5f665a",
        uniform:   "#445238",
        helmet:    "#39452f",
        fence:     "#555b5e",
        gate:      "#3c4240",
        signBg:    "#1e241d",
        signBorder:"#a6493c",
        camoA:     "#425036",
        camoB:     "#53633f",
        camoC:     "#4c5457",
        grime:     "#2b2e26"
      },
      visual: {
        camoPattern: "woodland_heavy",
        archStyle: "bunker_dome",     // Gờ vòm bê tông gia cố, ống thông gió trụ, tường bê tông đúc sẵn
        unitStyle: "russia_drums",    // Thùng dầu phụ gắn đuôi xe, khối ERA mũi nêm dày
        emblemStyle: "red_star"
      },
      modifiers: {
        buildSpeedMult: 0.98,
        buildingHpMult: 1.14,
        buildingCostMult: 1.0,
        incomeMult: 1.0,
        airResupplyMult: 1.05,
        forestBonus: null,
        unitGlobal: { def: 1.06 },
        byCategory: {
          armor:      { hp: 1.18, def: 1.16, spd: 0.88 },
          strategic:  { atk: 1.16, range: 1.10, spd: 0.88 },
          air:        { cost: 1.10 }
        },
        byUnit: {
          missile_launcher: { atk: 1.16, range: 1.10, spd: 0.88 },
          fixed_aa:         { hp: 1.12, def: 1.12 }
        }
      },
      aiProfile: {
        maxUnitsBonus: -1,
        airfieldMin: 12.5,
        factoryMin: 2.0,
        aaMin: 5.0,
        campMin: 3.5,
        recruitWeights: {
          infantry: 2, recon: 1, tank: 4, amphibious: 2, aa_vehicle: 2,
          helicopter: 1, fighter_jet: 1, missile_launcher: 3
        }
      }
    },

    {
      id: "china",
      name: "Trung Quốc",
      shortName: "CHN",
      fullTitle: "Trung Quốc (China)",
      styleTitle: "Sản xuất Thần tốc & Áp đảo Quân số",
      description: "Năng lực công nghiệp quốc phòng quy mô lớn cho phép xây căn cứ nhanh, tuyển quân liên tục với chi phí tối ưu để áp đảo chiến trường.",
      pros: [
        "Tốc độ sản xuất quân vượt trội (-24% thời gian huấn luyện mọi đơn vị)",
        "Chi phí tuyển quân thấp hơn (-15% Tiền & Dầu cho toàn bộ binh chủng)",
        "Xây dựng công trình nhanh hơn (+15% tốc độ thi công)"
      ],
      cons: [
        "Độ bền đơn lẻ mỗi đơn vị chiến đấu thấp hơn nhẹ (-7% HP)",
        "Tầm bắn cơ bản giảm nhẹ (-5%), cần đi theo cụm đội hình lớn"
      ],
      ratings: {
        infantry: 82,
        armor: 80,
        air: 78,
        aa: 78,
        recon: 74,
        production: 96
      },
      colors: {
        uiPrimary: "#4d786b",
        uiSecondary: "#5e6968",
        uiAccent: "#c4453a",
        primary:   "#466158",  // Xanh ngụy trang số
        secondary: "#384f47",  // Xanh lục xám
        trim:      "#5b6463",  // Xám tro
        roof:      "#454f4e",
        wall:      "#68736e",
        uniform:   "#435c54",
        helmet:    "#394d47",
        fence:     "#596160",
        gate:      "#3d4746",
        signBg:    "#241c1c",
        signBorder:"#c4453a",
        camoA:     "#466158",
        camoB:     "#344a42",
        camoC:     "#6b7369",
        grime:     "#2b302e"
      },
      visual: {
        camoPattern: "digital",
        archStyle: "tiered_modern",   // Mái bậc thang có dải nhấn đỏ, cột cổng đôi
        unitStyle: "china_angular",   // Tấm giáp sườn vát góc, cảm biến quang học vuông
        emblemStyle: "five_stars"
      },
      modifiers: {
        buildSpeedMult: 1.15,
        buildingHpMult: 0.96,
        buildingCostMult: 0.94,
        incomeMult: 1.04,
        airResupplyMult: 0.95,
        forestBonus: null,
        unitGlobal: { hp: 0.93, range: 0.95, cost: 0.85, trainTime: 0.76 },
        byCategory: {},
        byUnit: {}
      },
      aiProfile: {
        maxUnitsBonus: 4,
        airfieldMin: 10.5,
        factoryMin: 2.2,
        aaMin: 5.0,
        campMin: 3.0,
        recruitWeights: {
          infantry: 3, recon: 1, tank: 3, amphibious: 2, aa_vehicle: 2,
          helicopter: 2, fighter_jet: 2, missile_launcher: 2
        }
      }
    },

    {
      id: "vietnam",
      name: "Việt Nam",
      shortName: "VNM",
      fullTitle: "Việt Nam (Vietnam)",
      styleTitle: "Bộ binh Tinh nhuệ, Rừng núi & Cơ động",
      description: "Lực lượng bộ binh và trinh sát thiện chiến, tận dụng địa hình rừng cây để phòng thủ phục kích và duy trì quân lực hiệu quả với chi phí thấp.",
      pros: [
        "Bộ binh & Trinh sát hiệu quả cao (+16% HP, +16% sát thương, +12% tốc độ)",
        "Lợi thế chiến đấu trong rừng (+20% tốc độ, -18% sát thương nhận vào, +14% phục kích)",
        "Chi phí duy trì thấp (-12% chi phí bộ binh/công trình/trại, +14% hiệu suất thu nhập nền)"
      ],
      cons: [
        "Đơn vị không quân & tên lửa chiến lược tốn kém hơn (+10% chi phí)",
        "Xe tăng chủ lực có độ bền cơ bản thấp hơn nhẹ (-6% HP)"
      ],
      ratings: {
        infantry: 96,
        armor: 72,
        air: 70,
        aa: 82,
        recon: 94,
        production: 86
      },
      colors: {
        uiPrimary: "#587842",
        uiSecondary: "#755d3e",
        uiAccent: "#d4af3c",
        primary:   "#4a6139",  // Xanh quân đội
        secondary: "#384d2d",  // Xanh lá trầm
        trim:      "#6e583d",  // Nâu đất
        roof:      "#3e5231",
        wall:      "#6b6653",
        uniform:   "#4a613a",
        helmet:    "#4e633b",
        fence:     "#615039",
        gate:      "#3f4d32",
        signBg:    "#1b291a",
        signBorder:"#d4af3c",
        camoA:     "#496138",
        camoB:     "#344729",
        camoC:     "#695439",
        grime:     "#382e21"
      },
      visual: {
        camoPattern: "jungle",
        archStyle: "jungle_camo",     // Mái tôn xanh quân đội + khung lưới ngụy trang nóc + bao cát góc
        unitStyle: "vietnam_pith",    // Mũ cối/mũ quân đội vành rộng cho bộ binh + lưới ngụy trang trên tháp xe
        emblemStyle: "gold_star"
      },
      modifiers: {
        buildSpeedMult: 1.05,
        buildingHpMult: 1.04,
        buildingCostMult: 0.88,
        incomeMult: 1.14,
        airResupplyMult: 1.0,
        forestBonus: {
          radius: 26,
          speedMult: 1.20,
          atkMult: 1.14,
          dmgTakenMult: 0.82
        },
        unitGlobal: { spd: 1.05 },
        byCategory: {
          infantry:  { hp: 1.16, atk: 1.16, spd: 1.12, cost: 0.88, trainTime: 0.90 },
          logistics: { cost: 0.88 },
          armor:     { hp: 0.94 },
          air:       { cost: 1.10 },
          strategic: { cost: 1.10 }
        },
        byUnit: {
          recon: { vision: 1.15, spd: 1.14 }
        }
      },
      aiProfile: {
        maxUnitsBonus: 2,
        airfieldMin: 13.0,
        factoryMin: 3.0,
        aaMin: 4.5,
        campMin: 2.8,
        recruitWeights: {
          infantry: 4, recon: 3, tank: 2, amphibious: 2, aa_vehicle: 2,
          helicopter: 1, fighter_jet: 1, missile_launcher: 1
        }
      }
    },

    {
      id: "israel",
      name: "Israel",
      shortName: "ISR",
      fullTitle: "Israel (IDF)",
      styleTitle: "Phòng không Thép & Phản ứng Nhanh",
      description: "Lực lượng phòng thủ bầu trời kiên cố hàng đầu, kết hợp mạng lưới trinh sát nhạy bén và đội hình phản ứng nhanh có tốc độ khai hỏa cao.",
      pros: [
        "Phòng không mạnh nhất (+22% sát thương, +16% tầm bắn, +18% HP cho lực lượng PK)",
        "Trinh sát sắc bén (+16% tầm nhìn toàn quân) & phản ứng nhanh (-10% hồi chiêu bắn, +10% tốc độ xe)",
        "Đội hình phòng thủ căn cứ và đánh chặn không quân cực hiệu quả"
      ],
      cons: [
        "Chi phí tuyển quân cao hơn (+14% Tiền & Dầu cho các đơn vị chiến đấu)",
        "Thời gian thi công công trình chậm hơn nhẹ (-6% tốc độ xây)"
      ],
      ratings: {
        infantry: 78,
        armor: 84,
        air: 86,
        aa: 98,
        recon: 92,
        production: 64
      },
      colors: {
        uiPrimary: "#baab88",
        uiSecondary: "#7d8768",
        uiAccent: "#4482c4",
        primary:   "#a89b7c",  // Vàng cát nhạt
        secondary: "#7c8567",  // Xanh ô-liu nhạt
        trim:      "#63737a",  // Xám xanh
        roof:      "#58676e",
        wall:      "#9e9580",
        uniform:   "#7a8266",
        helmet:    "#737a61",
        fence:     "#707a7d",
        gate:      "#4d5b61",
        signBg:    "#1b252e",
        signBorder:"#63a4de",
        camoA:     "#a69a7c",
        camoB:     "#7b8468",
        camoC:     "#637278",
        grime:     "#4a4638"
      },
      visual: {
        camoPattern: "sinai_olive",
        archStyle: "blast_radar",     // Tường vát chống nổ + mái vòm radar mini Iron Dome
        unitStyle: "israel_chains",   // Dải xích bi sau tháp pháo + hộp radar PK lớn + mũ phủ vải
        emblemStyle: "hex_star"
      },
      modifiers: {
        buildSpeedMult: 0.94,
        buildingHpMult: 1.06,
        buildingCostMult: 1.06,
        incomeMult: 1.0,
        airResupplyMult: 0.92,
        forestBonus: null,
        unitGlobal: { vision: 1.14, fireRate: 0.90, cost: 1.14 },
        byCategory: {
          armor:      { spd: 1.10 },
          missile_aa: { spd: 1.08 }
        },
        byUnit: {
          aa_vehicle: { hp: 1.18, atk: 1.22, range: 1.16, vision: 1.18 },
          fixed_aa:   { hp: 1.18, atk: 1.22, range: 1.16, vision: 1.18 },
          recon:      { vision: 1.16, spd: 1.16 },
          engineer:   { cost: 1.0 }
        }
      },
      aiProfile: {
        maxUnitsBonus: -1,
        airfieldMin: 10.0,
        factoryMin: 2.5,
        aaMin: 3.2,
        campMin: 3.5,
        recruitWeights: {
          infantry: 2, recon: 2, tank: 2, amphibious: 2, aa_vehicle: 4,
          helicopter: 2, fighter_jet: 2, missile_launcher: 1
        }
      }
    }
  ];

  // BỘ QUẢN LÝ HỆ THỐNG QUỐC GIA & PHE PHÁI (API DUY NHẤT DÙNG CHUNG TOÀN GAME)
  const NationSystem = {
    getAll: function () {
      return Game.NATION_CATALOG;
    },

    getNation: function (nationId) {
      for (let i = 0; i < Game.NATION_CATALOG.length; i++) {
        if (Game.NATION_CATALOG[i].id === nationId) return Game.NATION_CATALOG[i];
      }
      return Game.NATION_CATALOG[0];
    },

    getFactionNationId: function (faction) {
      const sim = Game.SimState || {};
      return (faction === "enemy") ? (sim.enemyNation || "russia") : (sim.playerNation || "vietnam");
    },

    getFactionNation: function (faction) {
      return this.getNation(this.getFactionNationId(faction));
    },

    setFactionNation: function (faction, nationId) {
      const n = this.getNation(nationId);
      if (!Game.SimState) Game.SimState = {};
      if (faction === "enemy") Game.SimState.enemyNation = n.id;
      else Game.SimState.playerNation = n.id;
      return n;
    },

    isSameNationMatch: function () {
      return this.getFactionNationId("player") === this.getFactionNationId("enemy");
    },

    // Lấy thông số đơn vị đã áp dụng đầy đủ thưởng/phạt theo quốc gia (trả về bản sao, không sửa unitCatalog gốc)
    getModifiedUnitSpec: function (baseSpec, faction) {
      if (!baseSpec) return null;
      const nation = this.getFactionNation(faction);
      const mods = (nation && nation.modifiers) ? nation.modifiers : {};
      const g = mods.unitGlobal || {};
      const c = (mods.byCategory && mods.byCategory[baseSpec.cat]) || {};
      const u = (mods.byUnit && mods.byUnit[baseSpec.id]) || {};

      const mult = (field) => (g[field] || 1) * (c[field] || 1) * (u[field] || 1);

      const costMult = mult("cost");
      const baseCost = baseSpec.cost || { money: 0, oil: 0 };
      const modMoney = Math.max(0, Math.round(((baseCost.money || 0) * costMult) / 5) * 5);
      const modOil   = Math.max(0, Math.round(((baseCost.oil   || 0) * costMult) / 5) * 5);

      const out = Object.assign({}, baseSpec);
      out.hp        = Math.max(40, Math.round((baseSpec.hp || 100) * mult("hp")));
      out.atk       = baseSpec.atk > 0 ? Math.max(1, Math.round(baseSpec.atk * mult("atk"))) : 0;
      out.def       = Math.max(0, Math.round((baseSpec.def || 0) * mult("def")));
      out.spd       = baseSpec.spd > 0 ? Number((baseSpec.spd * mult("spd")).toFixed(2)) : 0;
      out.range     = baseSpec.range > 0 ? Math.round(baseSpec.range * mult("range")) : 0;
      out.vision    = Math.round((baseSpec.vision || 60) * mult("vision"));
      out.fireRate  = baseSpec.fireRate > 0 ? Math.max(0.45, Number((baseSpec.fireRate * mult("fireRate")).toFixed(2))) : 0;
      out.trainTime = Math.max(3, Number(((baseSpec.trainTime || 8) * mult("trainTime")).toFixed(1)));
      out.cost      = { money: modMoney, oil: modOil };
      return out;
    },

    // Lấy thông số công trình đã áp dụng thưởng/phạt theo quốc gia
    getModifiedBuildingSpec: function (baseSpec, faction) {
      if (!baseSpec) return null;
      const nation = this.getFactionNation(faction);
      const mods = (nation && nation.modifiers) ? nation.modifiers : {};
      const hpMult   = mods.buildingHpMult || 1.0;
      const costMult = mods.buildingCostMult || 1.0;
      const bSpd     = mods.buildSpeedMult || 1.0;
      const incMult  = mods.incomeMult || 1.0;

      const baseCost = baseSpec.cost || { money: 0, oil: 0 };
      const out = Object.assign({}, baseSpec);
      out.maxHp     = Math.max(500, Math.round((baseSpec.maxHp || 2000) * hpMult));
      out.buildTime = baseSpec.buildTime > 0 ? Math.max(6, Math.round(baseSpec.buildTime / bSpd)) : 0;
      out.cost      = {
        money: Math.max(0, Math.round(((baseCost.money || 0) * costMult) / 5) * 5),
        oil:   Math.max(0, Math.round(((baseCost.oil   || 0) * costMult) / 5) * 5)
      };
      if (baseSpec.incomePerSec) {
        out.incomePerSec = Math.max(1, Math.round(baseSpec.incomePerSec * incMult));
      }
      return out;
    },

    getBuildSpeedMult: function (faction) {
      const n = this.getFactionNation(faction);
      return (n && n.modifiers && n.modifiers.buildSpeedMult) || 1.0;
    },

    getIncomeMult: function (faction) {
      const n = this.getFactionNation(faction);
      return (n && n.modifiers && n.modifiers.incomeMult) || 1.0;
    },

    getAirResupplyTime: function (baseSec, faction) {
      const n = this.getFactionNation(faction);
      const m = (n && n.modifiers && n.modifiers.airResupplyMult) || 1.0;
      return Math.max(3.5, Number(((baseSec || 8.0) * m).toFixed(1)));
    },

    // Kiểm tra đơn vị có đang ở khu vực rừng cây hay không & trả về hệ số địa hình rừng từ cấu hình quốc gia
    isNearForest: function (x, z, radius) {
      const pts = (Game.MapData && Game.MapData.FOREST_POINTS) ? Game.MapData.FOREST_POINTS : null;
      if (!pts || pts.length === 0) return false;
      const rSq = (radius || 24) * (radius || 24);
      for (let i = 0; i < pts.length; i++) {
        const dx = x - pts[i].x;
        const dz = z - pts[i].z;
        if (dx * dx + dz * dz <= rSq) return true;
      }
      return false;
    },

    getForestModifiers: function (unit) {
      const neutral = { inForest: false, speedMult: 1.0, atkMult: 1.0, dmgTakenMult: 1.0 };
      if (!unit || !unit.spec || unit.spec.domain === "air") return neutral;
      const n = this.getFactionNation(unit.faction);
      const fb = n && n.modifiers && n.modifiers.forestBonus;
      if (!fb) return neutral;
      if (!this.isNearForest(unit.x, unit.z, fb.radius || 26)) return neutral;
      return {
        inForest: true,
        speedMult: fb.speedMult || 1.0,
        atkMult: fb.atkMult || 1.0,
        dmgTakenMult: fb.dmgTakenMult || 1.0
      };
    },

    getAIProfile: function (faction) {
      const n = this.getFactionNation(faction || "enemy");
      return (n && n.aiProfile) || {
        maxUnitsBonus: 0, airfieldMin: 11.0, factoryMin: 2.5, aaMin: 5.0, campMin: 3.5,
        recruitWeights: { infantry: 2, recon: 1, tank: 2, amphibious: 1, aa_vehicle: 1, helicopter: 1, fighter_jet: 1, missile_launcher: 1 }
      };
    },

    // Quốc kỳ SVG sắc nét cho UI (Menu chọn quốc gia, Top Bar, Bảng thông tin, Kết quả)
    getFlagSVG: function (nationId, w, h) {
      const W = w || 48;
      const H = h || 32;
      if (nationId === "usa") {
        let stripes = "";
        for (let i = 0; i < 7; i++) {
          stripes += '<rect x="0" y="' + (i * (H / 13) * 2).toFixed(2) + '" width="' + W + '" height="' + (H / 13).toFixed(2) + '" fill="#9e302c"/>';
        }
        return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
          '<rect width="' + W + '" height="' + H + '" fill="#ddd8cc"/>' + stripes +
          '<rect width="' + (W * 0.44).toFixed(1) + '" height="' + (H * 0.54).toFixed(1) + '" fill="#243a5e"/>' +
          '<circle cx="' + (W * 0.11).toFixed(1) + '" cy="' + (H * 0.16).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.22).toFixed(1) + '" cy="' + (H * 0.16).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.33).toFixed(1) + '" cy="' + (H * 0.16).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.165).toFixed(1) + '" cy="' + (H * 0.28).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.275).toFixed(1) + '" cy="' + (H * 0.28).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.11).toFixed(1) + '" cy="' + (H * 0.40).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.22).toFixed(1) + '" cy="' + (H * 0.40).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '<circle cx="' + (W * 0.33).toFixed(1) + '" cy="' + (H * 0.40).toFixed(1) + '" r="1.4" fill="#ebe7dc"/>' +
          '</svg>';
      }
      if (nationId === "russia") {
        const h3 = (H / 3).toFixed(2);
        return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
          '<rect width="' + W + '" height="' + h3 + '" y="0" fill="#e3e1da"/>' +
          '<rect width="' + W + '" height="' + h3 + '" y="' + h3 + '" fill="#244880"/>' +
          '<rect width="' + W + '" height="' + (H - (H / 3) * 2).toFixed(2) + '" y="' + ((H / 3) * 2).toFixed(2) + '" fill="#a82c26"/>' +
          '</svg>';
      }
      if (nationId === "china") {
        return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 48 32">' +
          '<rect width="48" height="32" fill="#a82722"/>' +
          '<polygon points="10,5.5 11.4,9.8 15.8,9.8 12.2,12.4 13.6,16.6 10,14 6.4,16.6 7.8,12.4 4.2,9.8 8.6,9.8" fill="#e6c449"/>' +
          '<circle cx="19" cy="6" r="1.35" fill="#e6c449"/>' +
          '<circle cx="21.8" cy="9.2" r="1.35" fill="#e6c449"/>' +
          '<circle cx="21.8" cy="13.5" r="1.35" fill="#e6c449"/>' +
          '<circle cx="19" cy="16.5" r="1.35" fill="#e6c449"/>' +
          '</svg>';
      }
      if (nationId === "vietnam") {
        return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 48 32">' +
          '<rect width="48" height="32" fill="#ad2620"/>' +
          '<polygon points="24,6.5 26.3,13.4 33.6,13.4 27.7,17.7 29.9,24.6 24,20.3 18.1,24.6 20.3,17.7 14.4,13.4 21.7,13.4" fill="#ebc644"/>' +
          '</svg>';
      }
      // israel
      return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 48 32">' +
        '<rect width="48" height="32" fill="#e8e8e4"/>' +
        '<rect width="48" height="4.2" y="3.5" fill="#28589c"/>' +
        '<rect width="48" height="4.2" y="24.3" fill="#28589c"/>' +
        '<polygon points="24,10 29.4,19.4 18.6,19.4" fill="none" stroke="#28589c" stroke-width="1.5"/>' +
        '<polygon points="24,22 29.4,12.6 18.6,12.6" fill="none" stroke="#28589c" stroke-width="1.5"/>' +
        '</svg>';
    },

    // Hình ảnh đại diện quân đội (SVG quân sự sắc nét) cho màn hình chọn Quốc gia
    getArmyArtworkSVG: function (nationId) {
      if (nationId === "usa") {
        // Không quân tàng hình + MBT Mỹ
        return '<svg viewBox="0 0 200 76" class="nation-art-svg">' +
          '<rect width="200" height="76" rx="6" fill="#182026"/>' +
          '<path d="M18 62 L182 62" stroke="#475560" stroke-width="1.5"/>' +
          '<path d="M126 12 L134 26 L168 33 L168 37 L134 34 L132 45 L142 49 L110 49 L120 45 L118 34 L84 37 L84 33 L118 26 Z" fill="#8b9aa6" stroke="#c4a672" stroke-width="1"/>' +
          '<rect x="26" y="47" width="54" height="13" rx="3" fill="#a8936d"/>' +
          '<polygon points="36,47 44,37 68,37 74,47" fill="#8b7855"/>' +
          '<line x1="70" y1="41" x2="98" y2="39" stroke="#d0c1a3" stroke-width="3"/>' +
          '<rect x="29" y="57" width="48" height="5" rx="2" fill="#2c3032"/>' +
          '</svg>';
      }
      if (nationId === "russia") {
        // Xe tăng giáp dày + Pháo phản lực MLRS Nga
        return '<svg viewBox="0 0 200 76" class="nation-art-svg">' +
          '<rect width="200" height="76" rx="6" fill="#192019"/>' +
          '<path d="M18 62 L182 62" stroke="#44523b" stroke-width="1.5"/>' +
          '<rect x="22" y="45" width="60" height="14" rx="3" fill="#465439"/>' +
          '<ellipse cx="52" cy="43" rx="18" ry="8" fill="#526341"/>' +
          '<rect x="18" y="42" width="10" height="7" rx="2" fill="#6d7572"/>' +
          '<line x1="68" y1="42" x2="104" y2="41" stroke="#858f88" stroke-width="3.2"/>' +
          '<rect x="116" y="46" width="56" height="13" rx="2" fill="#465439"/>' +
          '<polygon points="122,46 164,22 170,31 128,51" fill="#5b6669" stroke="#a6493c" stroke-width="1"/>' +
          '<circle cx="128" cy="60" r="4.5" fill="#272b2a"/><circle cx="144" cy="60" r="4.5" fill="#272b2a"/><circle cx="160" cy="60" r="4.5" fill="#272b2a"/>' +
          '</svg>';
      }
      if (nationId === "china") {
        // Đội hình thiết giáp & quân số lớn ngụy trang số
        return '<svg viewBox="0 0 200 76" class="nation-art-svg">' +
          '<rect width="200" height="76" rx="6" fill="#17211f"/>' +
          '<path d="M16 62 L184 62" stroke="#456158" stroke-width="1.5"/>' +
          '<rect x="20" y="48" width="44" height="11" rx="2" fill="#466158"/>' +
          '<polygon points="28,48 34,40 54,40 60,48" fill="#384f47"/><line x1="56" y1="43" x2="78" y2="42" stroke="#9db0a8" stroke-width="2.5"/>' +
          '<rect x="78" y="45" width="48" height="13" rx="2" fill="#4d6d62" stroke="#c4453a" stroke-width="0.9"/>' +
          '<polygon points="86,45 94,36 116,36 122,45" fill="#3b544c"/><line x1="118" y1="40" x2="144" y2="39" stroke="#b5c7bf" stroke-width="2.8"/>' +
          '<rect x="142" y="49" width="40" height="10" rx="2" fill="#466158"/>' +
          '<polygon points="148,49 154,42 172,42 178,49" fill="#384f47"/>' +
          '<path d="M98 16 L100 22 L106 22 L101 25.5 L103 31 L98 27.5 L93 31 L95 25.5 L90 22 L96 22 Z" fill="#c4453a"/>' +
          '</svg>';
      }
      if (nationId === "vietnam") {
        // Bộ binh & Trinh sát tinh nhuệ giữa rừng cây + mũ quân đội
        return '<svg viewBox="0 0 200 76" class="nation-art-svg">' +
          '<rect width="200" height="76" rx="6" fill="#182217"/>' +
          '<polygon points="28,60 40,22 52,60" fill="#2b4024"/><polygon points="148,60 162,18 176,60" fill="#2b4024"/>' +
          '<polygon points="16,62 26,34 36,62" fill="#354d2b"/><polygon points="164,62 175,32 186,62" fill="#354d2b"/>' +
          '<path d="M14 62 L186 62" stroke="#6e583d" stroke-width="2"/>' +
          '<ellipse cx="82" cy="30" rx="11" ry="4.5" fill="#587344"/><path d="M74 30 Q82 18 90 30" fill="#4a6139"/>' +
          '<rect x="76" y="34" width="12" height="18" rx="3" fill="#4a6139"/><line x1="86" y1="40" x2="108" y2="36" stroke="#c8c2a8" stroke-width="2.4"/>' +
          '<ellipse cx="122" cy="34" rx="10" ry="4" fill="#587344"/><path d="M115 34 Q122 23 129 34" fill="#384d2d"/>' +
          '<rect x="116" y="38" width="12" height="16" rx="3" fill="#384d2d"/><line x1="126" y1="44" x2="146" y2="41" stroke="#c8c2a8" stroke-width="2.2"/>' +
          '<polygon points="100,11 101.6,15.8 106.5,15.8 102.5,18.7 104,23.5 100,20.5 96,23.5 97.5,18.7 93.5,15.8 98.4,15.8" fill="#ebc644"/>' +
          '</svg>';
      }
      // israel: Tổ hợp Phòng không radar + xe phản ứng nhanh
      return '<svg viewBox="0 0 200 76" class="nation-art-svg">' +
        '<rect width="200" height="76" rx="6" fill="#192126"/>' +
        '<path d="M16 62 L184 62" stroke="#63737a" stroke-width="1.5"/>' +
        '<rect x="26" y="48" width="46" height="12" rx="2" fill="#a89b7c"/>' +
        '<polygon points="34,48 54,24 64,28 46,48" fill="#7c8567" stroke="#63a4de" stroke-width="1"/>' +
        '<path d="M62 24 Q88 10 112 20" fill="none" stroke="#63a4de" stroke-width="1.8" stroke-dasharray="4 2"/>' +
        '<circle cx="116" cy="21" r="3" fill="#e8c864"/>' +
        '<path d="M126 58 A18 18 0 0 1 162 58 Z" fill="#cfd6d9" stroke="#63737a" stroke-width="1.5"/>' +
        '<rect x="122" y="56" width="44" height="6" fill="#7c8567"/>' +
        '</svg>';
    }
  };

  Game.NationSystem = NationSystem;
})(window);
