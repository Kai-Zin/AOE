(function (global) {
  "use strict";

  const Game = global.Game = global.Game || {};

  const SoundManager = {
    ctx: null,
    masterGain: null,
    compressor: null,
    enabled: true,
    unlocked: false,
    noiseCache: {},
    lastPlayed: {},
    ambientNode: null,
    ambientGain: null,
    ambientFilter: null,
    ambientRunning: false,

    init: function () {
      this.enabled = true;
      this.unlocked = false;
      this.lastPlayed = {};
      this.bindUnlockHandlers();
    },

    // Tự động mở khóa Web Audio ngay cú chạm/click đầu tiên (bắt buộc trên Android Chrome & iOS Safari)
    bindUnlockHandlers: function () {
      const unlock = () => {
        if (this.unlocked) return;
        const ctx = this.ensureContext();
        if (ctx) {
          this.unlocked = true;
          if (this.enabled && !this.ambientRunning) {
            this.startAmbient();
          }
        }
      };
      window.addEventListener("touchstart", unlock, { passive: true });
      window.addEventListener("mousedown", unlock, { passive: true });
      window.addEventListener("keydown", unlock, { passive: true });
    },

    ensureContext: function () {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Bộ nén động học (Compressor) giúp loa điện thoại KHÔNG bị rè/vỡ khi 10 xe tăng nổ súng cùng lúc
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.78, this.ctx.currentTime);

        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return this.ctx;
    },

    getOut: function () {
      return this.compressor || (this.ctx ? this.ctx.destination : null);
    },

    // Bộ giới hạn tần suất âm thanh tránh chồng quá nhiều tiếng cùng loại trong 1 khung hình
    canPlay: function (key, minGapMs) {
      const now = performance.now();
      const prev = this.lastPlayed[key] || 0;
      if (now - prev < minGapMs) return false;
      this.lastPlayed[key] = now;
      return true;
    },

    setEnabled: function (val) {
      this.enabled = !!val;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.enabled ? 0.78 : 0.0001, this.ctx.currentTime, 0.04);
      }
      if (!this.enabled) {
        this.stopAmbient();
      } else if (this.unlocked) {
        this.startAmbient();
      }
    },

    // Âm thanh nền gió sa mạc / chiến trường rất êm, tự động dịu xuống khi Tạm dừng
    startAmbient: function () {
      const ctx = this.ensureContext();
      if (!ctx || this.ambientRunning) return;
      try {
        const buffer = this.getNoiseBuffer(ctx, 3.0);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        const isDesert = !Game.SimState || Game.SimState.mapId === "desert_front";
        filter.frequency.setValueAtTime(isDesert ? 340 : 250, ctx.currentTime);
        filter.Q.setValueAtTime(2.4, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.022, ctx.currentTime);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.getOut());
        src.start();

        this.ambientNode = src;
        this.ambientFilter = filter;
        this.ambientGain = gain;
        this.ambientRunning = true;
      } catch (e) {}
    },

    setAmbientActive: function (active) {
      if (!this.ambientGain || !this.ctx) return;
      const isDesert = !Game.SimState || Game.SimState.mapId === "desert_front";
      if (this.ambientFilter) {
        this.ambientFilter.frequency.setTargetAtTime(isDesert ? 340 : 240, this.ctx.currentTime, 0.25);
      }
      const targetGain = (this.enabled && active) ? 0.024 : 0.004;
      this.ambientGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.2);
    },

    stopAmbient: function () {
      if (this.ambientNode) {
        try { this.ambientNode.stop(); } catch (e) {}
        this.ambientNode = null;
      }
      this.ambientRunning = false;
    },

    getNoiseBuffer: function (ctx, duration) {
      const key = String(duration);
      if (this.noiseCache[key]) return this.noiseCache[key];
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseCache[key] = buffer;
      return buffer;
    },

    // ==================== 1. ÂM THANH GIAO DIỆN & PHẢN HỒI CHỌN QUÂN ====================
    playUIClick: function () {
      if (!this.canPlay("ui_click", 45)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.055);
    },

    playHudToggle: function (opening) {
      if (!this.canPlay("hud_toggle", 60)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(opening ? 420 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(opening ? 680 : 380, now + 0.07);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.085);
    },

    // Tiếng bộ đàm quân sự khi chọn đơn vị / công trình
    playUnitSelect: function (cat) {
      if (!this.canPlay("select", 75)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(this.getOut());

      if (cat === "air") {
        // Radar ping thanh gọn cho Không quân
        osc.type = "sine";
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.08);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (cat === "armor" || cat === "strategic") {
        // Tiếng khóa cơ khí trầm cho Xe tăng / Tên lửa
        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.07);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.10);
      } else if (cat === "building") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(660, now + 0.045);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
        osc.start(now);
        osc.stop(now + 0.11);
      } else {
        // Tiếng bíp bộ đàm ngắn cho Bộ binh / Công binh
        osc.type = "sine";
        osc.frequency.setValueAtTime(840, now);
        osc.frequency.setValueAtTime(640, now + 0.035);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    },

    playError: function () {
      if (!this.canPlay("error", 140)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.setValueAtTime(145, now + 0.08);
      gain.gain.setValueAtTime(0.10, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.21);
    },

    // Tiếng xác nhận lệnh di chuyển kèm hiệu ứng động cơ/bộ đàm đặc trưng từng binh chủng
    playMoveOrder: function (category) {
      if (!this.canPlay("move_order", 90)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(category === "air" ? 640 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(category === "air" ? 860 : 620, now + 0.08);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.11);

      // Tiếng rồ nhẹ động cơ diesel khi ra lệnh cho xe tăng / cơ giới
      if (category === "armor" || category === "logistics" || category === "missile_aa" || category === "strategic") {
        const eng = ctx.createOscillator();
        const eFilt = ctx.createBiquadFilter();
        const eGain = ctx.createGain();
        eng.type = "sawtooth";
        eng.frequency.setValueAtTime(58, now + 0.03);
        eng.frequency.linearRampToValueAtTime(92, now + 0.18);
        eng.frequency.linearRampToValueAtTime(68, now + 0.34);
        eFilt.type = "lowpass";
        eFilt.frequency.setValueAtTime(220, now);
        eGain.gain.setValueAtTime(0.001, now + 0.03);
        eGain.gain.linearRampToValueAtTime(0.09, now + 0.10);
        eGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        eng.connect(eFilt);
        eFilt.connect(eGain);
        eGain.connect(this.getOut());
        eng.start(now + 0.03);
        eng.stop(now + 0.38);
      }
    },

    // Tiếng xác nhận lệnh TẤN CÔNG (2 xung radio dứt khoát)
    playAttackOrder: function () {
      if (!this.canPlay("atk_order", 100)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.08].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(i === 0 ? 520 : 680, now + offset);
        gain.gain.setValueAtTime(0.075, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);
        osc.connect(gain);
        gain.connect(this.getOut());
        osc.start(now + offset);
        osc.stop(now + offset + 0.07);
      });
    },

    // ==================== 2. ÂM THANH CĂN CỨ, KINH TẾ & HẬU CẦN ====================
    playPlace: function (category) {
      if (!this.canPlay("place", 70)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(this.getOut());

      if (category === "infantry") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (category === "air") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
        gain.gain.setValueAtTime(0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.18);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    },

    playBuildStart: function () {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Tiếng đóng cọc / đặt móng bê tông chắc nịch
      [0, 0.11].forEach((t, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(idx === 0 ? 160 : 210, now + t);
        osc.frequency.exponentialRampToValueAtTime(55, now + t + 0.10);
        g.gain.setValueAtTime(0.18, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.12);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + t);
        osc.stop(now + t + 0.13);
      });
    },

    playBuildComplete: function () {
      if (!this.canPlay("build_done", 250)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Hợp âm báo hiệu hoàn thành xây dựng (C5 -> E5 -> G5)
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.11, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.26);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.28);
      });
    },

    playRecruitStart: function () {
      if (!this.canPlay("rec_start", 80)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(587, now + 0.06);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g);
      g.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.16);
    },

    playRecruitReady: function () {
      if (!this.canPlay("rec_ready", 200)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [587.33, 880.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);
        g.gain.setValueAtTime(0.095, now + idx * 0.075);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.19);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.20);
      });
    },

    playOilDelivered: function () {
      if (!this.canPlay("oil_deliv", 350)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [660, 990].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        g.gain.setValueAtTime(0.07, now + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.14);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.15);
      });
    },

    playWeldingSpark: function () {
      if (!this.canPlay("weld", 650)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 0.12);
      const filt = ctx.createBiquadFilter();
      filt.type = "highpass";
      filt.frequency.setValueAtTime(3200, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(filt);
      filt.connect(g);
      g.connect(this.getOut());
      noise.start(now);
      noise.stop(now + 0.12);
    },

    playOilPump: function () {
      if (!this.canPlay("oil_pump", 1200)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.16);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.19);
    },

    // ==================== 3. ÂM THANH VŨ KHÍ & CHIẾN ĐẤU CHI TIẾT ====================
    // Loạt súng trường bộ binh 3 phát giòn gọn
    playRifleFire: function () {
      if (!this.canPlay("rifle", 95)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const shots = [0, 0.075, 0.15];
      shots.forEach(off => {
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx, 0.09);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1950 + Math.random() * 350, now + off);
        filter.Q.value = 1.4;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.16, now + off);
        gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.085);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.getOut());
        noise.start(now + off);
        noise.stop(now + off + 0.09);
      });
    },

    // Pháo xe tăng 120mm: xung trầm sub-bass + tiếng nổ đầu nòng uy lực
    playCannonFire: function () {
      if (!this.canPlay("cannon", 130)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.36);
      oGain.gain.setValueAtTime(0.36, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(oGain);
      oGain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.40);

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 0.50);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1150, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.45);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.getOut());
      noise.start(now);
      noise.stop(now + 0.50);
    },

    playMetalImpact: function () {
      if (!this.canPlay("metal_hit", 160)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1450 + Math.random() * 400, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.10);
    },

    playBombDrop: function () {
      if (!this.canPlay("bomb_drop", 180)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.62);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.67);
    },

    // Tiếng máy bay phản lực / trực thăng cất cánh
    playAircraftTakeoff: function (isJet) {
      if (!this.canPlay("air_takeoff", 400)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 0.9);
      const filt = ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.setValueAtTime(isJet ? 520 : 180, now);
      filt.frequency.exponentialRampToValueAtTime(isJet ? 1450 : 320, now + 0.85);
      filt.Q.value = isJet ? 1.2 : 3.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.20);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
      noise.connect(filt);
      filt.connect(g);
      g.connect(this.getOut());
      noise.start(now);
      noise.stop(now + 0.9);
    },

    // Nổ 3 cấp độ: small (đạn pháo), medium (bom/xe nổ), large (ICBM/sập nhà)
    playExplosion: function (tier) {
      const t = tier || "medium";
      if (!this.canPlay("exp_" + t, t === "small" ? 110 : 180)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const dur = t === "large" ? 1.45 : (t === "small" ? 0.45 : 0.90);
      const vol = t === "large" ? 0.46 : (t === "small" ? 0.22 : 0.34);

      // Xung chấn trầm (Sub-bass shockwave)
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(t === "large" ? 95 : 120, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + dur * 0.72);
      sGain.gain.setValueAtTime(vol, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.78);
      sub.connect(sGain);
      sGain.connect(this.getOut());
      sub.start(now);
      sub.stop(now + dur * 0.8);

      // Tiếng nổ rền vỡ nát
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, dur);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(t === "large" ? 680 : 540, now);
      filter.frequency.exponentialRampToValueAtTime(75, now + dur * 0.92);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol * 0.92, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.96);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOut());
      noise.start(now);
      noise.stop(now + dur);
    },

    playBuildingCollapse: function () {
      if (!this.canPlay("collapse", 400)) return;
      this.playExplosion("large");
    },

    playMissileLaunch: function () {
      if (!this.canPlay("missile", 180)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 1.25);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(980, now);
      filter.frequency.exponentialRampToValueAtTime(290, now + 1.2);
      filter.Q.value = 1.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.22);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOut());
      noise.start(now);
      noise.stop(now + 1.25);
    },

    playRocketSalvo: function () {
      this.playMissileLaunch();
    },

    playAAMissile: function () {
      if (!this.canPlay("aa_missile", 160)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 0.95);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + 0.9);
      filter.Q.value = 2.0;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.20, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOut());
      noise.start(now);
      noise.stop(now + 0.95);
    },

    playICBMLaunch: function () {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const beep = ctx.createOscillator();
      const bGain = ctx.createGain();
      beep.type = "sine";
      beep.frequency.setValueAtTime(520, now);
      beep.frequency.setValueAtTime(740, now + 0.16);
      bGain.gain.setValueAtTime(0.11, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      beep.connect(bGain);
      bGain.connect(this.getOut());
      beep.start(now);
      beep.stop(now + 0.38);

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 2.4);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(360, now + 0.18);
      filter.frequency.exponentialRampToValueAtTime(110, now + 2.35);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.36, now + 0.42);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.38);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOut());
      noise.start(now + 0.14);
      noise.stop(now + 2.45);
    },

    // ==================== 4. CẢNH BÁO CHIẾN THUẬT & THẮNG/THUA ====================
    playUnderAttackAlert: function () {
      if (!this.canPlay("under_attack", 9500)) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.24].forEach(off => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(640, now + off);
        osc.frequency.linearRampToValueAtTime(460, now + off + 0.18);
        g.gain.setValueAtTime(0.09, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.20);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + off);
        osc.stop(now + off + 0.21);
      });
    },

    playVictory: function () {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.13);
        g.gain.setValueAtTime(0.14, now + idx * 0.13);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.55);
        osc.connect(g);
        g.connect(this.getOut());
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.58);
      });
    },

    playDefeat: function () {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392.0, 349.23, 311.13, 261.63];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now + idx * 0.18);
        const filt = ctx.createBiquadFilter();
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(700, now + idx * 0.18);
        g.gain.setValueAtTime(0.10, now + idx * 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.45);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.getOut());
        osc.start(now + idx * 0.18);
        osc.stop(now + idx * 0.18 + 0.48);
      });
    }
  };

  Game.SoundManager = SoundManager;
})(window);
