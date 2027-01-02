(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  // REALISTIC BATTLE AUDIO ENGINE (G11)
  // - Thay thế hoàn toàn white-noise rè/sôi & sawtooth chói tai bằng brown/pink noise lọc mềm,
  //   xung nén có kiểm soát, reverb ngoài trời nhẹ, suy giảm theo khoảng cách camera + hấp thụ không khí,
  //   giới hạn đa âm (polyphony) chống vỡ tiếng và mixer âm lượng riêng từng nhóm.
  const SoundManager = {
    STORAGE_KEY: "chien_truong_3d_audio_prefs_v1",
    ctx: null,
    masterGain: null,
    masterFilter: null,
    compressor: null,
    reverbNode: null,
    reverbGain: null,
    buses: {},

    enabled: true,
    unlocked: false,
    hasUserGesture: false,
    paused: false,

    volumes: {
      master: 0.82,
      combat: 0.90,
      vehicles: 0.68,
      ambient: 0.36,
      ui: 0.65
    },

    buffers: {},
    lastPlayed: {},
    activeVoices: 0,
    maxVoices: 18,

    // Các kênh âm thanh động (chỉ phát khi thực sự có hoạt động tương ứng & tắt hẳn khi dừng/xa)
    dyn: {
      initialized: false,
      windGain: null, windFilter: null, windPhase: 0,
      jetGain: null, jetFilter: null,
      heliGain: null, heliFilter: null, heliLfoGain: null, heliLfo: null,
      engineGain: null, engineFilter: null,
      fireGain: null, fireRumbleGain: null,
      distantBattleTimer: 0,
      distantBattleEnergy: 0,
      fireGroanTimer: 0
    },

    init: function () {
      this.enabled = true;
      this.unlocked = false;
      this.hasUserGesture = false;
      this.paused = false;
      this.lastPlayed = {};
      this.activeVoices = 0;
      this.loadPrefs();
      this.bindUnlockHandlers();
    },

    loadPrefs: function () {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (!raw) return;
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          if (typeof p.enabled === "boolean") this.enabled = p.enabled;
          ["master", "combat", "vehicles", "ambient", "ui"].forEach(k => {
            if (typeof p[k] === "number" && isFinite(p[k])) {
              this.volumes[k] = Math.max(0, Math.min(1, p[k]));
            }
          });
        }
      } catch (e) {}
    },

    savePrefs: function () {
      try {
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify({
          enabled: this.enabled,
          master: this.volumes.master,
          combat: this.volumes.combat,
          vehicles: this.volumes.vehicles,
          ambient: this.volumes.ambient,
          ui: this.volumes.ui
        }));
      } catch (e) {}
    },

    setGroupVolume: function (group, val) {
      const v = Math.max(0, Math.min(1, Number(val)));
      if (!isFinite(v) || !this.volumes.hasOwnProperty(group)) return;
      this.volumes[group] = v;
      this.applyBusVolumes();
      this.savePrefs();
    },

    applyBusVolumes: function () {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const activeMult = this.enabled ? 1 : 0.0001;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volumes.master * activeMult), now, 0.03);
      }
      ["combat", "vehicles", "ambient", "ui"].forEach(k => {
        if (this.buses[k]) {
          this.buses[k].gain.setTargetAtTime(Math.max(0.0001, this.volumes[k]), now, 0.04);
        }
      });
    },

    // Mở khóa Web Audio đúng chuẩn Chrome Autoplay Policy (click / touchend / pointerup / keydown)
    bindUnlockHandlers: function () {
      const detach = () => {
        window.removeEventListener("click", unlock, true);
        window.removeEventListener("touchend", unlock, true);
        window.removeEventListener("pointerup", unlock, true);
        window.removeEventListener("keydown", unlock, true);
      };

      const onRunning = () => {
        this.unlocked = true;
        detach();
        if (this.enabled && !this.dyn.initialized) {
          this.initDynamicLoops();
        }
      };

      const unlock = () => {
        if (!this.enabled) return;
        this.hasUserGesture = true;
        const ctx = this.ensureContext(true);
        if (!ctx) return;

        if (ctx.state === "running") {
          onRunning();
        } else if (ctx.state === "suspended") {
          try {
            const p = ctx.resume();
            if (p && p.then) {
              p.then(() => {
                if (this.ctx && this.ctx.state === "running") onRunning();
              }).catch(() => {});
            }
          } catch (e) {}
        }
      };

      window.addEventListener("click", unlock, { capture: true, passive: true });
      window.addEventListener("touchend", unlock, { capture: true, passive: true });
      window.addEventListener("pointerup", unlock, { capture: true, passive: true });
      window.addEventListener("keydown", unlock, { capture: true, passive: true });
    },

    ensureContext: function (fromUserGesture) {
      if (!this.enabled) return null;
      if (!fromUserGesture && !this.hasUserGesture) return null;

      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        const now = this.ctx.currentTime;

        // Bộ lọc cắt tần số chói (>6.2kHz) bảo vệ tai & loa điện thoại khỏi tiếng rít/xì
        this.masterFilter = this.ctx.createBiquadFilter();
        this.masterFilter.type = "lowpass";
        this.masterFilter.frequency.setValueAtTime(6200, now);
        this.masterFilter.Q.setValueAtTime(0.65, now);

        // Bộ nén động học chống vỡ tiếng khi nhiều vụ nổ xảy ra đồng thời
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, now);
        this.compressor.knee.setValueAtTime(20, now);
        this.compressor.ratio.setValueAtTime(5.5, now);
        this.compressor.attack.setValueAtTime(0.004, now);
        this.compressor.release.setValueAtTime(0.16, now);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volumes.master, now);

        this.masterFilter.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Tạo 4 bus âm lượng độc lập
        ["combat", "vehicles", "ambient", "ui"].forEach(k => {
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(this.volumes[k], now);
          g.connect(this.masterFilter);
          this.buses[k] = g;
        });

        // Reverb ngoài trời ấm (lowpass 1600Hz, dài 0.9s) cho tiếng súng/pháo/nổ có chiều sâu không gian
        this.buildBuffers(this.ctx);
        if (this.buffers.outdoorIR) {
          this.reverbNode = this.ctx.createConvolver();
          this.reverbNode.buffer = this.buffers.outdoorIR;
          this.reverbGain = this.ctx.createGain();
          this.reverbGain.gain.setValueAtTime(0.24, now);
          this.reverbNode.connect(this.reverbGain);
          this.reverbGain.connect(this.buses.combat);
        }
      }

      if (this.ctx.state === "suspended") {
        if (!fromUserGesture) return null;
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return this.ctx;
    },

    // Khởi tạo các buffer tiếng hữu cơ ấm (Brownian, Pink, Fire Crackle, Outdoor Reverb IR)
    // TUYỆT ĐỐI KHÔNG dùng white noise thô gây rè/sôi!
    buildBuffers: function (ctx) {
      const sr = ctx.sampleRate;

      // 1. Brown noise (tần số thấp ấm, độ dốc -6dB/oct — cực kỳ sạch, không có tiếng xì)
      const bLen = Math.floor(sr * 3.0);
      const brown = ctx.createBuffer(1, bLen, sr);
      const bData = brown.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.024 * white) / 1.024;
        bData[i] = lastOut * 3.4;
      }
      // Làm mượt điểm nối vòng lặp (crossfade 60ms) để không bao giờ kêu "tách" khi loop
      const cf = Math.floor(sr * 0.06);
      for (let i = 0; i < cf; i++) {
        const t = i / cf;
        bData[i] = bData[i] * t + bData[bLen - cf + i] * (1 - t);
      }
      this.buffers.brown = brown;

      // 2. Pink noise (Paul Kellet 7-pole, tự nhiên như âm thanh vật lý ngoài đời)
      const pLen = Math.floor(sr * 2.5);
      const pink = ctx.createBuffer(1, pLen, sr);
      const pData = pink.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < pLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      this.buffers.pink = pink;

      // 3. Fire crackle buffer (các tiếng nổ lép bép ngẫu nhiên ấm của lửa cháy xác xe, không sôi liên tục)
      const cLen = Math.floor(sr * 2.8);
      const crackle = ctx.createBuffer(1, cLen, sr);
      const cData = crackle.getChannelData(0);
      for (let i = 0; i < cLen; i++) {
        const r = Math.random();
        if (r > 0.9972) {
          const amp = (0.35 + Math.random() * 0.65) * (Math.random() < 0.5 ? 1 : -1);
          const decLen = Math.min(cLen - i, Math.floor(sr * (0.002 + Math.random() * 0.006)));
          for (let k = 0; k < decLen; k++) {
            cData[i + k] += amp * Math.exp(-k / (decLen * 0.32));
          }
        }
      }
      this.buffers.crackle = crackle;

      // 4. Outdoor battlefield impulse response (tiếng vang thung lũng/sa mạc ấm 0.9s)
      const irLen = Math.floor(sr * 0.90);
      const ir = ctx.createBuffer(2, irLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const chData = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const env = Math.pow(1 - t, 2.8) * (i < sr * 0.015 ? i / (sr * 0.015) : 1);
          const sample = (Math.random() * 2 - 1) * env;
          // Lọc thông thấp mềm trong IR để tiếng vang ấm, tự nhiên
          lp = lp * 0.78 + sample * 0.22;
          chData[i] = lp * 0.75;
        }
      }
      this.buffers.outdoorIR = ir;
    },

    // Khởi tạo các nguồn âm thanh động (tất cả bắt đầu ở gain = 0.0001 -> IM LẶNG hoàn toàn khi chưa có hoạt động!)
    initDynamicLoops: function () {
      const ctx = this.ensureContext(false);
      if (!ctx || ctx.state !== "running" || this.dyn.initialized) return;
      const now = ctx.currentTime;

      try {
        // A. Gió chiến trường siêu êm (Brown noise qua Lowpass 180Hz -> không bao giờ sôi hay rè)
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = this.buffers.brown;
        windSrc.loop = true;
        const windFilt = ctx.createBiquadFilter();
        windFilt.type = "lowpass";
        windFilt.frequency.setValueAtTime(175, now);
        windFilt.Q.setValueAtTime(0.6, now);
        const windGain = ctx.createGain();
        windGain.gain.setValueAtTime(0.0001, now);
        windSrc.connect(windFilt);
        windFilt.connect(windGain);
        windGain.connect(this.buses.ambient);
        windSrc.start(now);

        // B. Động cơ phản lực máy bay bay qua (chỉ lên tiếng khi máy bay đang bay gần camera)
        const jetSrc = ctx.createBufferSource();
        jetSrc.buffer = this.buffers.brown;
        jetSrc.loop = true;
        const jetFilt = ctx.createBiquadFilter();
        jetFilt.type = "bandpass";
        jetFilt.frequency.setValueAtTime(320, now);
        jetFilt.Q.setValueAtTime(0.9, now);
        const jetGain = ctx.createGain();
        jetGain.gain.setValueAtTime(0.0001, now);
        jetSrc.connect(jetFilt);
        jetFilt.connect(jetGain);
        jetGain.connect(this.buses.vehicles);
        jetSrc.start(now);

        // C. Cánh quạt trực thăng ("phành phành" đều tự nhiên ở tần số trầm 11.5Hz, chỉ chạy khi trực thăng đang bay)
        const heliSrc = ctx.createBufferSource();
        heliSrc.buffer = this.buffers.brown;
        heliSrc.loop = true;
        const heliFilt = ctx.createBiquadFilter();
        heliFilt.type = "lowpass";
        heliFilt.frequency.setValueAtTime(165, now);
        const heliMod = ctx.createGain();
        heliMod.gain.setValueAtTime(0.55, now);
        const heliLfo = ctx.createOscillator();
        heliLfo.type = "sine";
        heliLfo.frequency.setValueAtTime(11.5, now);
        const heliLfoDepth = ctx.createGain();
        heliLfoDepth.gain.setValueAtTime(0.45, now);
        heliLfo.connect(heliLfoDepth);
        heliLfoDepth.connect(heliMod.gain);
        const heliGain = ctx.createGain();
        heliGain.gain.setValueAtTime(0.0001, now);
        heliSrc.connect(heliFilt);
        heliFilt.connect(heliMod);
        heliMod.connect(heliGain);
        heliGain.connect(this.buses.vehicles);
        heliSrc.start(now);
        heliLfo.start(now);

        // D. Tiếng động cơ phương tiện cơ giới chạy ở khoảng cách gần/trung (rất trầm, tắt khi xe đứng yên)
        const engSrc = ctx.createBufferSource();
        engSrc.buffer = this.buffers.brown;
        engSrc.loop = true;
        const engFilt = ctx.createBiquadFilter();
        engFilt.type = "bandpass";
        engFilt.frequency.setValueAtTime(86, now);
        engFilt.Q.setValueAtTime(1.8, now);
        const engGain = ctx.createGain();
        engGain.gain.setValueAtTime(0.0001, now);
        engSrc.connect(engFilt);
        engFilt.connect(engGain);
        engGain.connect(this.buses.ambient);
        engSrc.start(now);

        // E. Tiếng lửa cháy & lép bép từ xác xe/công trình đang cháy (chỉ phát khi có xác cháy gần camera)
        const crackSrc = ctx.createBufferSource();
        crackSrc.buffer = this.buffers.crackle;
        crackSrc.loop = true;
        const crackFilt = ctx.createBiquadFilter();
        crackFilt.type = "bandpass";
        crackFilt.frequency.setValueAtTime(1450, now);
        crackFilt.Q.setValueAtTime(0.7, now);
        const fireGain = ctx.createGain();
        fireGain.gain.setValueAtTime(0.0001, now);
        crackSrc.connect(crackFilt);
        crackFilt.connect(fireGain);
        fireGain.connect(this.buses.vehicles);
        crackSrc.start(now);

        const rumbleSrc = ctx.createBufferSource();
        rumbleSrc.buffer = this.buffers.brown;
        rumbleSrc.loop = true;
        const rumbleFilt = ctx.createBiquadFilter();
        rumbleFilt.type = "lowpass";
        rumbleFilt.frequency.setValueAtTime(135, now);
        const fireRumbleGain = ctx.createGain();
        fireRumbleGain.gain.setValueAtTime(0.0001, now);
        rumbleSrc.connect(rumbleFilt);
        rumbleFilt.connect(fireRumbleGain);
        fireRumbleGain.connect(this.buses.vehicles);
        rumbleSrc.start(now);

        this.dyn.windGain = windGain;
        this.dyn.windFilter = windFilt;
        this.dyn.jetGain = jetGain;
        this.dyn.jetFilter = jetFilt;
        this.dyn.heliGain = heliGain;
        this.dyn.heliFilter = heliFilt;
        this.dyn.heliLfo = heliLfo;
        this.dyn.engineGain = engGain;
        this.dyn.engineFilter = engFilt;
        this.dyn.fireGain = fireGain;
        this.dyn.fireRumbleGain = fireRumbleGain;
        this.dyn.initialized = true;
      } catch (e) {}
    },

    // Tính suy giảm âm lượng & độ lọc không khí (air absorption) theo khoảng cách từ Camera tới nguồn phát
    getSpatial: function (worldPos, maxDist) {
      const limit = maxDist || 420;
      if (!worldPos || !Game.CameraController || !Game.CameraController.target) {
        return { gain: 0.78, cutoff: 4200, dist: 120, isDistant: false };
      }
      const camT = Game.CameraController.target;
      const zoomH = (Game.CameraController.zoom || 115) * 0.42;
      const dx = (worldPos.x || 0) - camT.x;
      const dz = (worldPos.z || 0) - camT.z;
      const dist = Math.hypot(dx, dz, zoomH * 0.55);

      if (dist >= limit) {
        return { gain: 0, cutoff: 320, dist: dist, isDistant: true };
      }
      const norm = Math.max(0, Math.min(1, dist / limit));
      // Suy giảm mượt kiểu vật lý: gần nghe rõ uy lực, xa nhỏ dần & ấm trầm đi
      const gain = Math.pow(1 - norm, 1.85);
      const cutoff = Math.round(5200 * Math.pow(1 - norm, 1.65) + 340);
      return { gain: gain, cutoff: cutoff, dist: dist, isDistant: dist > limit * 0.58 };
    },

    acquireVoice: function (durationSec, highPriority) {
      const q = (Game.SimState && Game.SimState.qualityLevel) || "high";
      const cap = q === "low" ? 11 : (q === "medium" ? 15 : this.maxVoices);
      if (this.activeVoices >= cap && !highPriority) return false;
      if (this.activeVoices >= cap + 4) return false;
      this.activeVoices++;
      setTimeout(() => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }, Math.max(60, Math.ceil(durationSec * 1000) + 40));
      return true;
    },

    canPlay: function (key, minGapMs) {
      const now = performance.now();
      const prev = this.lastPlayed[key] || 0;
      if (now - prev < minGapMs) return false;
      this.lastPlayed[key] = now;
      return true;
    },

    setEnabled: function (val) {
      this.enabled = !!val;
      this.applyBusVolumes();
      this.savePrefs();
      if (this.enabled && this.unlocked && !this.dyn.initialized) {
        this.initDynamicLoops();
      }
    },

    setAmbientActive: function (active) {
      this.paused = !active;
      if (!this.ctx || !this.dyn.initialized) return;
      if (!active) {
        const now = this.ctx.currentTime;
        [this.dyn.windGain, this.dyn.jetGain, this.dyn.heliGain, this.dyn.engineGain, this.dyn.fireGain, this.dyn.fireRumbleGain].forEach(g => {
          if (g) g.gain.setTargetAtTime(0.0001, now, 0.12);
        });
      }
    },

    // Cập nhật mỗi khung hình mô phỏng: gió, máy bay bay qua, trực thăng, động cơ xa, cháy xác xe & tiếng pháo vọng xa
    update: function (simDt) {
      if (!this.enabled || this.paused || !this.ctx || this.ctx.state !== "running") return;
      if (!this.dyn.initialized) {
        this.initDynamicLoops();
        if (!this.dyn.initialized) return;
      }

      const now = this.ctx.currentTime;
      const camT = (Game.CameraController && Game.CameraController.target) ? Game.CameraController.target : { x: 0, z: 0 };
      const zoom = Game.CameraController ? Game.CameraController.zoom : 115;

      // 1. Gió chiến trường êm dịu, thay đổi nhẹ theo nhịp thở tự nhiên & độ cao camera
      this.dyn.windPhase += simDt * 0.28;
      const isDesert = !Game.SimState || Game.SimState.mapId === "desert_front";
      const windBreath = 0.72 + 0.28 * Math.sin(this.dyn.windPhase);
      const zoomBoost = Math.min(1.25, 0.75 + (zoom / 240) * 0.5);
      const windVol = (isDesert ? 0.095 : 0.072) * windBreath * zoomBoost;
      this.dyn.windFilter.frequency.setTargetAtTime((isDesert ? 210 : 165) + Math.sin(this.dyn.windPhase * 1.4) * 35, now, 0.25);
      this.dyn.windGain.gain.setTargetAtTime(Math.max(0.0001, windVol), now, 0.25);

      // 2. Quét máy bay, trực thăng và xe cơ giới đang di chuyển quanh camera
      let bestJetDist = Infinity;
      let bestHeliDist = Infinity;
      let movingVehEnergy = 0;

      const units = (Game.UnitManager && Game.UnitManager.units) ? Game.UnitManager.units : [];
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u || u.hp <= 0) continue;
        const d = Math.hypot(u.x - camT.x, u.z - camT.z);

        if (u.typeId === "fighter_jet" && u.airState && u.airState !== "parked" && u.airState !== "resupplying") {
          if (d < bestJetDist) bestJetDist = d;
        } else if (u.typeId === "helicopter" && u.airState && u.airState !== "parked" && u.airState !== "resupplying") {
          if (d < bestHeliDist) bestHeliDist = d;
        } else if (u.spec && u.spec.domain === "land" && u.spec.cat !== "infantry" && u.moveTarget && d < 320) {
          movingVehEnergy += Math.pow(1 - d / 320, 1.6);
        }
      }

      // Máy bay phản lực bay qua (thay đổi rõ độ sáng âm & âm lượng theo khoảng cách, tắt hẳn khi đỗ/xa)
      if (bestJetDist < 310) {
        const t = Math.pow(1 - bestJetDist / 310, 1.5);
        this.dyn.jetFilter.frequency.setTargetAtTime(220 + t * 540, now, 0.12);
        this.dyn.jetGain.gain.setTargetAtTime(0.0001 + t * 0.26, now, 0.12);
      } else {
        this.dyn.jetGain.gain.setTargetAtTime(0.0001, now, 0.22);
      }

      // Trực thăng (nhịp cánh quạt trầm tự nhiên, tắt hẳn khi đỗ/xa)
      if (bestHeliDist < 280) {
        const t = Math.pow(1 - bestHeliDist / 280, 1.55);
        this.dyn.heliFilter.frequency.setTargetAtTime(125 + t * 130, now, 0.14);
        this.dyn.heliGain.gain.setTargetAtTime(0.0001 + t * 0.28, now, 0.14);
      } else {
        this.dyn.heliGain.gain.setTargetAtTime(0.0001, now, 0.22);
      }

      // Động cơ phương tiện mặt đất ở khoảng cách xa/trung (tắt hẳn khi không có xe nào chạy!)
      const engLvl = Math.min(1, movingVehEnergy * 0.45);
      this.dyn.engineGain.gain.setTargetAtTime(engLvl > 0.02 ? (0.0001 + engLvl * 0.16) : 0.0001, now, 0.22);

      // 3. Tiếng cháy xác xe & công trình (chỉ phát khi còn xác đang cháy gần camera; tắt khi lửa tàn)
      let bestFireIntensity = 0;
      let nearestFirePos = null;
      const wrecks = (Game.EffectsManager && Game.EffectsManager.wrecks) ? Game.EffectsManager.wrecks : [];
      for (let i = 0; i < wrecks.length; i++) {
        const w = wrecks[i];
        if (w.age >= w.fireDuration) continue;
        const d = Math.hypot(w.x - camT.x, w.z - camT.z);
        if (d < 240) {
          const burnFade = Math.max(0, 1 - (w.age / w.fireDuration) * 0.85);
          const prox = Math.pow(1 - d / 240, 1.5) * burnFade;
          if (prox > bestFireIntensity) {
            bestFireIntensity = prox;
            nearestFirePos = { x: w.x, z: w.z };
          }
        }
      }
      this.dyn.fireGain.gain.setTargetAtTime(bestFireIntensity > 0.02 ? (0.0001 + bestFireIntensity * 0.28) : 0.0001, now, 0.2);
      this.dyn.fireRumbleGain.gain.setTargetAtTime(bestFireIntensity > 0.02 ? (0.0001 + bestFireIntensity * 0.14) : 0.0001, now, 0.2);

      // Thỉnh thoảng phát tiếng kim loại biến dạng / nổ nhỏ từ xác xe đang cháy gần camera
      if (nearestFirePos && bestFireIntensity > 0.18) {
        this.dyn.fireGroanTimer -= simDt;
        if (this.dyn.fireGroanTimer <= 0) {
          this.dyn.fireGroanTimer = 3.2 + Math.random() * 4.5;
          this.playBurningPopOrGroan(nearestFirePos, Math.random() < 0.55);
        }
      }

      // 4. Tiếng súng/pháo vọng lại từ xa CHỈ khi có giao tranh thật xảy ra ngoài tầm nghe trực tiếp
      if (this.dyn.distantBattleEnergy > 0.05) {
        this.dyn.distantBattleEnergy = Math.max(0, this.dyn.distantBattleEnergy - simDt * 0.45);
        this.dyn.distantBattleTimer -= simDt;
        if (this.dyn.distantBattleTimer <= 0) {
          this.dyn.distantBattleTimer = 1.6 + Math.random() * 2.4;
          this.playDistantBattleEcho(Math.min(1, this.dyn.distantBattleEnergy));
        }
      }
    },

    // Gọi khi có giao tranh ở xa (> 340m) để tạo âm thanh chiến trường vọng lại tự nhiên
    registerDistantCombat: function (weight) {
      this.dyn.distantBattleEnergy = Math.min(1.2, this.dyn.distantBattleEnergy + (weight || 0.35));
    },

    playDistantBattleEcho: function (intensity) {
      const ctx = this.ensureContext(false);
      if (!ctx || !this.buffers.brown || !this.acquireVoice(0.65, false)) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.buffers.brown;
      const offset = Math.random() * 1.6;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(220 + Math.random() * 140, now);

      const g = ctx.createGain();
      const peak = 0.06 + intensity * 0.09;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      src.connect(lp);
      lp.connect(g);
      g.connect(this.buses.ambient);
      src.start(now, offset, 0.62);
    },

    playBurningPopOrGroan: function (worldPos, isPop) {
      const sp = this.getSpatial(worldPos, 230);
      if (sp.gain <= 0.04) return;
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.45, false)) return;
      const now = ctx.currentTime;

      if (isPop) {
        // Tiếng nổ nhỏ (đạn/nhiên liệu lép bép trong xác xe cháy)
        const src = ctx.createBufferSource();
        src.buffer = this.buffers.pink;
        const filt = ctx.createBiquadFilter();
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(Math.min(sp.cutoff, 950), now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.14 * sp.gain, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.buses.vehicles);
        src.start(now, Math.random() * 1.5, 0.18);
      } else {
        // Tiếng kim loại biến dạng trầm êm khi khung xe nóng đỏ
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(190 + Math.random() * 70, now);
        osc.frequency.exponentialRampToValueAtTime(105 + Math.random() * 35, now + 0.40);
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(420, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055 * sp.gain, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.buses.vehicles);
        osc.start(now);
        osc.stop(now + 0.44);
      }
    },

    // Helper: phát lớp tiếng ồn được định hình sạch (chỉ dùng brown / pink, KHÔNG white noise)
    playShapedNoise: function (bus, bufName, startTime, dur, vol, freqStart, freqEnd, filterType, qVal, sendReverb) {
      const ctx = this.ctx;
      const buf = this.buffers[bufName] || this.buffers.pink;
      if (!ctx || !buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const maxOff = Math.max(0.01, buf.duration - dur - 0.05);
      const offset = Math.random() * maxOff;

      const filt = ctx.createBiquadFilter();
      filt.type = filterType || "lowpass";
      filt.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
      if (freqEnd && freqEnd !== freqStart) {
        filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + dur);
      }
      if (qVal) filt.Q.setValueAtTime(qVal, startTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), startTime + Math.min(0.012, dur * 0.15));
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      src.connect(filt);
      filt.connect(g);
      g.connect(bus);
      if (sendReverb && this.reverbNode) {
        g.connect(this.reverbNode);
      }
      src.start(startTime, offset, dur + 0.03);
    },

    // ==================== 1. ÂM THANH VŨ KHÍ CHIẾN ĐẤU THỰC TẾ ====================

    // 1.1 Tiếng súng bộ binh: ngắn, dứt khoát, thân súng ấm, có độ vang ngoài trời nhẹ (KHÔNG rè)
    playRifleFire: function (worldPos) {
      if (!this.canPlay("rifle", 85)) return;
      const sp = this.getSpatial(worldPos, 380);
      if (sp.gain <= 0.02) {
        if (sp.dist < 760) this.registerDistantCombat(0.18);
        return;
      }
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.28, false)) return;
      const now = ctx.currentTime;

      const shots = [0, 0.085, 0.17];
      shots.forEach((off, idx) => {
        const t0 = now + off;
        const v = sp.gain * (idx === 0 ? 0.24 : 0.20);
        // Xung nổ đầu nòng gọn chắc (thân trầm 220->75Hz)
        const punch = ctx.createOscillator();
        const pGain = ctx.createGain();
        punch.type = "triangle";
        punch.frequency.setValueAtTime(240 + Math.random() * 35, t0);
        punch.frequency.exponentialRampToValueAtTime(68, t0 + 0.048);
        pGain.gain.setValueAtTime(v * 0.95, t0);
        pGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
        punch.connect(pGain);
        pGain.connect(this.buses.combat);
        punch.start(t0);
        punch.stop(t0 + 0.06);

        // Tiếng đanh khô của thuốc súng (pink noise cắt gọn 48ms, không xì kéo dài)
        this.playShapedNoise(
          this.buses.combat, "pink", t0, 0.058, v * 1.15,
          Math.min(sp.cutoff, 2100 + Math.random() * 300),
          Math.min(sp.cutoff, 480),
          "bandpass", 0.9, idx === 2
        );
      });
    },

    // 1.2 Tiếng súng máy / pháo tự động: chuỗi tiếng nổ nhanh, rõ nhịp (5 phát đều nhịp)
    playMachineGunBurst: function (worldPos) {
      if (!this.canPlay("mg_burst", 140)) return;
      const sp = this.getSpatial(worldPos, 420);
      if (sp.gain <= 0.02) {
        if (sp.dist < 820) this.registerDistantCombat(0.24);
        return;
      }
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.36, false)) return;
      const now = ctx.currentTime;

      const count = 5;
      const gap = 0.058;
      for (let i = 0; i < count; i++) {
        const t0 = now + i * gap;
        const v = sp.gain * 0.22;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(195 + (i % 2) * 18, t0);
        osc.frequency.exponentialRampToValueAtTime(58, t0 + 0.042);
        g.gain.setValueAtTime(v, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.046);
        osc.connect(g);
        g.connect(this.buses.combat);
        osc.start(t0);
        osc.stop(t0 + 0.05);

        this.playShapedNoise(
          this.buses.combat, "pink", t0, 0.048, v * 0.95,
          Math.min(sp.cutoff, 1850), 520, "lowpass", 0.8, i === count - 1
        );
      }
    },

    // 1.3 Pháo xe tăng 120mm: tiếng nổ trầm uy lực, có độ vang chiến trường
    playCannonFire: function (worldPos) {
      if (!this.canPlay("cannon", 110)) return;
      const sp = this.getSpatial(worldPos, 540);
      if (sp.gain <= 0.02) {
        if (sp.dist < 950) this.registerDistantCombat(0.45);
        return;
      }
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.55, true)) return;
      const now = ctx.currentTime;
      const v = sp.gain;

      // Xung chấn nòng pháo sub-bass dày
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(132, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.34);
      sGain.gain.setValueAtTime(0.52 * v, now);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      sub.connect(sGain);
      sGain.connect(this.buses.combat);
      sub.start(now);
      sub.stop(now + 0.40);

      // Cú đánh cơ khí mở đầu gọn chắc
      this.playShapedNoise(this.buses.combat, "pink", now, 0.14, 0.38 * v, Math.min(sp.cutoff, 1250), 220, "lowpass", 0.7, true);
      // Đuôi rền trầm của khí thuốc súng thoát đầu nòng
      this.playShapedNoise(this.buses.combat, "brown", now + 0.01, 0.48, 0.44 * v, Math.min(sp.cutoff, 520), 95, "lowpass", 0.6, true);
    },

    // 1.4 Tiếng đạn bộ binh trúng mục tiêu (đất vs giáp kim loại)
    playBulletImpact: function (worldPos, isMetal) {
      if (!this.canPlay(isMetal ? "metal_hit" : "dirt_hit", 130)) return;
      const sp = this.getSpatial(worldPos, 240);
      if (sp.gain <= 0.03) return;
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.14, false)) return;
      const now = ctx.currentTime;

      if (isMetal) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1280 + Math.random() * 480, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.08);
        g.gain.setValueAtTime(0.075 * sp.gain, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(g);
        g.connect(this.buses.combat);
        osc.start(now);
        osc.stop(now + 0.095);
      } else {
        this.playShapedNoise(this.buses.combat, "brown", now, 0.09, 0.11 * sp.gain, 420, 110, "lowpass", 0.7, false);
      }
    },

    playMetalImpact: function (worldPos) {
      this.playBulletImpact(worldPos, true);
    },

    // 1.5 Bom rơi: chỉ nghe tiếng gió xé trầm mềm khi ở gần camera (KHÔNG còi hoạt hình!)
    playBombDrop: function (worldPos) {
      if (!this.canPlay("bomb_drop", 180)) return;
      const sp = this.getSpatial(worldPos, 260);
      if (sp.gain <= 0.04) return;
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.68, false)) return;
      const now = ctx.currentTime;

      // Luồng khí rít trầm mềm của vỏ bom rơi qua không khí (pink noise lọc bandpass hẹp nhẹ, âm lượng vừa phải)
      this.playShapedNoise(
        this.buses.combat, "pink", now, 0.62, 0.14 * sp.gain,
        Math.min(sp.cutoff, 620), 210, "bandpass", 2.2, false
      );
    },

    // 1.6 Tên lửa phóng (MLRS / SAM): tiếng đánh lửa "phụt" trầm + luồng đẩy ấm gọn, KHÔNG rít chói tai
    playMissileLaunch: function (worldPos) {
      if (!this.canPlay("missile", 160)) return;
      const sp = this.getSpatial(worldPos, 480);
      if (sp.gain <= 0.02) {
        if (sp.dist < 880) this.registerDistantCombat(0.32);
        return;
      }
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.75, false)) return;
      const now = ctx.currentTime;
      const v = sp.gain;

      // Xung đánh lửa rời ống phóng
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = "sine";
      thump.frequency.setValueAtTime(145, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      tGain.gain.setValueAtTime(0.28 * v, now);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      thump.connect(tGain);
      tGain.connect(this.buses.combat);
      thump.start(now);
      thump.stop(now + 0.17);

      // Luồng động cơ phóng gọn (0.68s, cắt hết tần số chói > 1100Hz)
      this.playShapedNoise(this.buses.combat, "brown", now, 0.68, 0.34 * v, Math.min(sp.cutoff, 580), 170, "lowpass", 0.7, true);
      this.playShapedNoise(this.buses.combat, "pink", now + 0.02, 0.45, 0.16 * v, Math.min(sp.cutoff, 980), 340, "bandpass", 1.1, false);
    },

    playRocketSalvo: function (worldPos) {
      this.playMissileLaunch(worldPos);
    },

    playAAMissile: function (worldPos) {
      if (!this.canPlay("aa_missile", 160)) return;
      const sp = this.getSpatial(worldPos, 460);
      if (sp.gain <= 0.02) return;
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.62, false)) return;
      const now = ctx.currentTime;
      const v = sp.gain;

      const kick = ctx.createOscillator();
      const kG = ctx.createGain();
      kick.type = "sine";
      kick.frequency.setValueAtTime(185, now);
      kick.frequency.exponentialRampToValueAtTime(62, now + 0.10);
      kG.gain.setValueAtTime(0.24 * v, now);
      kG.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      kick.connect(kG);
      kG.connect(this.buses.combat);
      kick.start(now);
      kick.stop(now + 0.13);

      // Tiếng đẩy tên lửa phòng không nhanh, mượt, không rít cao
      this.playShapedNoise(this.buses.combat, "pink", now, 0.56, 0.22 * v, Math.min(sp.cutoff, 1250), 380, "bandpass", 1.2, true);
      this.playShapedNoise(this.buses.combat, "brown", now, 0.52, 0.26 * v, 460, 160, "lowpass", 0.7, false);
    },

    // 1.7 ICBM phóng: động cơ tên lửa chiến lược trầm cực mạnh, dâng uy lực rồi nhỏ dần khi bay lên cao
    playICBMLaunch: function (worldPos) {
      const sp = this.getSpatial(worldPos, 950);
      const v = Math.max(0.28, sp.gain); // Vũ khí chiến lược vẫn nghe thấy tiếng rền trầm từ xa
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(2.3, true)) return;
      const now = ctx.currentTime;

      // Hai tần số rung trầm sâu (seismic ignition)
      [52, 78].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.72, now + 1.85);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime((i === 0 ? 0.34 : 0.18) * v, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);
        osc.connect(g);
        g.connect(this.buses.combat);
        osc.start(now);
        osc.stop(now + 2.10);
      });

      // Tiếng động cơ đẩy phản lực khổng lồ bằng brown noise ấm
      this.playShapedNoise(this.buses.combat, "brown", now, 2.25, 0.58 * v, Math.min(sp.cutoff, 420), 115, "lowpass", 0.65, true);
      this.playShapedNoise(this.buses.combat, "pink", now + 0.08, 1.55, 0.18 * v, Math.min(sp.cutoff, 780), 220, "lowpass", 0.8, false);
    },

    // 1.8 Máy bay / Trực thăng cất cánh: luồng gió tuabin ấm, không rít
    playAircraftTakeoff: function (isJet, worldPos) {
      if (!this.canPlay("air_takeoff", 380)) return;
      const sp = this.getSpatial(worldPos, 460);
      if (sp.gain <= 0.03) return;
      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(0.85, false)) return;
      const now = ctx.currentTime;
      if (isJet) {
        this.playShapedNoise(this.buses.vehicles, "brown", now, 0.82, 0.26 * sp.gain, 180, Math.min(sp.cutoff, 680), "lowpass", 0.8, false);
      } else {
        this.playShapedNoise(this.buses.vehicles, "brown", now, 0.72, 0.22 * sp.gain, 130, 260, "lowpass", 1.2, false);
      }
    },

    // 1.9 Vụ nổ phân cấp theo từng loại vũ khí: tank / small, missile / medium, bomb, icbm / large
    playExplosion: function (tier, worldPos) {
      const t = tier || "medium";
      const minGap = (t === "tank" || t === "small") ? 95 : 150;
      if (!this.canPlay("exp_" + t, minGap)) return;

      const maxDist = (t === "icbm" || t === "large") ? 1150 : (t === "bomb" ? 720 : 560);
      const sp = this.getSpatial(worldPos, maxDist);
      if (sp.gain <= 0.02) {
        if (sp.dist < maxDist * 1.4) this.registerDistantCombat(t === "bomb" || t === "icbm" ? 0.85 : 0.48);
        return;
      }

      const isICBM = (t === "icbm" || t === "large");
      const isBomb = (t === "bomb");
      const isSmall = (t === "small" || t === "tank");
      const dur = isICBM ? 2.15 : (isBomb ? 1.45 : (isSmall ? 0.62 : 1.05));
      const baseVol = isICBM ? 0.68 : (isBomb ? 0.56 : (isSmall ? 0.34 : 0.46));

      const ctx = this.ensureContext(false);
      if (!ctx || !this.acquireVoice(dur, isICBM || isBomb)) return;
      const now = ctx.currentTime;
      const v = Math.min(1, sp.gain * (isICBM ? 1.15 : 1.0));

      // Lớp 1: Sóng xung kích sub-bass (cảm nhận lực nổ trầm mạnh)
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = "sine";
      const startHz = isICBM ? 66 : (isBomb ? 86 : (isSmall ? 115 : 98));
      const endHz   = isICBM ? 18 : (isBomb ? 22 : (isSmall ? 34 : 26));
      sub.frequency.setValueAtTime(startHz, now);
      sub.frequency.exponentialRampToValueAtTime(endHz, now + dur * 0.68);
      sGain.gain.setValueAtTime(baseVol * v, now);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.76);
      sub.connect(sGain);
      sGain.connect(this.buses.combat);
      sub.start(now);
      sub.stop(now + dur * 0.80);

      // Lớp 2: Xung vỡ nổ ban đầu (pink noise lọc mượt theo khoảng cách)
      this.playShapedNoise(
        this.buses.combat, "pink", now, dur * 0.36, baseVol * 0.72 * v,
        Math.min(sp.cutoff, isICBM ? 920 : 1280), 160, "lowpass", 0.7, true
      );

      // Lớp 3: Đuôi rền chấn động và đất đá vỡ (brown noise ấm kéo dài tự nhiên)
      this.playShapedNoise(
        this.buses.combat, "brown", now + 0.015, dur, baseVol * 0.96 * v,
        Math.min(sp.cutoff, isICBM ? 440 : 540), 72, "lowpass", 0.6, true
      );

      // Lớp 4 (Bom & ICBM): Xung chấn thứ cấp tạo cảm giác công phá nhiều tầng
      if (isBomb || isICBM) {
        this.playShapedNoise(
          this.buses.combat, "brown", now + 0.14, dur * 0.82, baseVol * 0.54 * v,
          280, 62, "lowpass", 0.8, true
        );
      }
    },

    playBuildingCollapse: function (worldPos) {
      if (!this.canPlay("collapse", 380)) return;
      this.playExplosion("bomb", worldPos);
    },

    // ==================== 2. ÂM THANH GIAO DIỆN, MỆNH LỆNH & CĂN CỨ (GỌN, SẠCH, KHÔNG CHÓI) ====================
    playUIClick: function () {
      if (!this.canPlay("ui_click", 45)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.05);
    },

    playHudToggle: function (opening) {
      if (!this.canPlay("hud_toggle", 60)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(opening ? 400 : 560, now);
      osc.frequency.exponentialRampToValueAtTime(opening ? 600 : 380, now + 0.065);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.08);
    },

    playUnitSelect: function (cat) {
      if (!this.canPlay("select", 75)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      if (cat === "air") {
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
      } else if (cat === "armor" || cat === "strategic") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(290, now + 0.065);
      } else {
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.setValueAtTime(660, now + 0.035);
      }
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.10);
    },

    playError: function () {
      if (!this.canPlay("error", 140)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      // Dùng triangle trầm ấm thay cho sawtooth rè chói
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(230, now);
      osc.frequency.setValueAtTime(165, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.19);
    },

    playMoveOrder: function (category) {
      if (!this.canPlay("move_order", 90)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(category === "air" ? 580 : 440, now);
      osc.frequency.exponentialRampToValueAtTime(category === "air" ? 760 : 560, now + 0.075);
      gain.gain.setValueAtTime(0.068, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.10);

      // Tiếng nhích ga diesel trầm ấm bằng brown noise (thay sawtooth cũ!)
      if (category === "armor" || category === "logistics" || category === "missile_aa" || category === "strategic") {
        this.playShapedNoise(this.buses.vehicles, "brown", now + 0.02, 0.28, 0.14, 140, 95, "bandpass", 1.8, false);
      }
    },

    playAttackOrder: function () {
      if (!this.canPlay("atk_order", 100)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.075].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(i === 0 ? 480 : 640, now + offset);
        gain.gain.setValueAtTime(0.085, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.065);
        osc.connect(gain);
        gain.connect(this.buses.ui);
        osc.start(now + offset);
        osc.stop(now + offset + 0.07);
      });
    },

    playPlace: function (category) {
      if (!this.canPlay("place", 70)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(category === "infantry" ? 320 : 165, now);
      osc.frequency.exponentialRampToValueAtTime(category === "infantry" ? 170 : 78, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    playBuildStart: function () {
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.11].forEach((t, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(idx === 0 ? 150 : 195, now + t);
        osc.frequency.exponentialRampToValueAtTime(58, now + t + 0.10);
        g.gain.setValueAtTime(0.14, now + t);
        g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.12);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + t);
        osc.stop(now + t + 0.13);
      });
    },

    playBuildComplete: function () {
      if (!this.canPlay("build_done", 250)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.095, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.24);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.26);
      });
    },

    playRecruitStart: function () {
      if (!this.canPlay("rec_start", 80)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(587, now + 0.06);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(this.buses.ui);
      osc.start(now);
      osc.stop(now + 0.15);
    },

    playRecruitReady: function () {
      if (!this.canPlay("rec_ready", 200)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [587.33, 880.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);
        g.gain.setValueAtTime(0.08, now + idx * 0.075);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.18);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.19);
      });
    },

    playOilDelivered: function () {
      if (!this.canPlay("oil_deliv", 400)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [587.33, 783.99].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.06);
        g.gain.setValueAtTime(0.055, now + idx * 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.13);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.14);
      });
    },

    playWeldingSpark: function (worldPos) {
      if (!this.canPlay("weld", 850)) return;
      const sp = this.getSpatial(worldPos, 180);
      if (sp.gain <= 0.06) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      this.playShapedNoise(this.buses.vehicles, "crackle", ctx.currentTime, 0.11, 0.09 * sp.gain, 1800, 1100, "bandpass", 1.2, false);
    },

    playOilPump: function (worldPos) {
      if (!this.canPlay("oil_pump", 1400)) return;
      const sp = this.getSpatial(worldPos, 190);
      if (sp.gain <= 0.06) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(88, now);
      osc.frequency.exponentialRampToValueAtTime(56, now + 0.16);
      g.gain.setValueAtTime(0.06 * sp.gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(g);
      g.connect(this.buses.vehicles);
      osc.start(now);
      osc.stop(now + 0.19);
    },

    playUnderAttackAlert: function () {
      if (!this.canPlay("under_attack", 9500)) return;
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      // Dùng sine ấm 2 nhịp thay cho sawtooth chói
      [0, 0.24].forEach(off => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(560, now + off);
        osc.frequency.linearRampToValueAtTime(420, now + off + 0.16);
        g.gain.setValueAtTime(0.09, now + off);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.19);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + off);
        osc.stop(now + off + 0.20);
      });
    },

    playVictory: function () {
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.13);
        g.gain.setValueAtTime(0.12, now + idx * 0.13);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.52);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.55);
      });
    },

    playDefeat: function () {
      const ctx = this.ensureContext(false);
      if (!ctx) return;
      const now = ctx.currentTime;
      [392.0, 349.23, 311.13, 261.63].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.18);
        g.gain.setValueAtTime(0.10, now + idx * 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 0.44);
        osc.connect(g);
        g.connect(this.buses.ui);
        osc.start(now + idx * 0.18);
        osc.stop(now + idx * 0.18 + 0.46);
      });
    }
  };

  Game.SoundManager = SoundManager;
})(window);
