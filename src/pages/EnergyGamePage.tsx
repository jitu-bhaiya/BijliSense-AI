import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import {
  listGameHighScoresFromCloud,
  saveGameHighScoreToCloud,
  type CloudGameScore,
} from '../lib/firebase.ts';

type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

interface ApplianceNode {
  id: number;
  keyHint: string;
  name: string;
  loadKw: number;
  active: boolean;
  demandTimer: number; // > 0 means household needs this appliance running!
  demandMax: number;
  cycleProgress: number; // 0..1 when running during demand
  flashTimer: number;
  color: string;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playToggle(on: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 440 : 300, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(on ? 660 : 200, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  }

  playScore(combo: number) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = 520 + Math.min(combo, 8) * 55;
    [base, base * 1.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.12, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.17);
    });
  }

  playBoost() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.22);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  }

  playTrip() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(170, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(65, ctx.currentTime + 0.24);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  }
}

const INITIAL_APPLIANCES = (): ApplianceNode[] => [
  { id: 0, keyHint: '1', name: 'Split AC 1.5T', loadKw: 1.8, active: false, demandTimer: 0, demandMax: 9, cycleProgress: 0, flashTimer: 0, color: '#38bdf8' },
  { id: 1, keyHint: '2', name: 'Water Geyser', loadKw: 2.0, active: false, demandTimer: 0, demandMax: 8, cycleProgress: 0, flashTimer: 0, color: '#fb923c' },
  { id: 2, keyHint: '3', name: 'EV Charger', loadKw: 2.2, active: false, demandTimer: 0, demandMax: 10, cycleProgress: 0, flashTimer: 0, color: '#2dd4bf' },
  { id: 3, keyHint: '4', name: 'Washer', loadKw: 1.1, active: false, demandTimer: 0, demandMax: 8.5, cycleProgress: 0, flashTimer: 0, color: '#a78bfa' },
  { id: 4, keyHint: '5', name: 'Induction', loadKw: 1.4, active: false, demandTimer: 0, demandMax: 7.5, cycleProgress: 0, flashTimer: 0, color: '#f472b6' },
];

export default function EnergyGamePage() {
  const { user, firebaseUser } = useAuth();
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef(new ArcadeAudio());

  const [phase, setPhase] = useState<GamePhase>('title');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({
    score: 0,
    wave: 1,
    combo: 0,
    hearts: 3,
    unitsSaved: 0,
    batteryPct: 60,
    boostActive: false,
  });
  const [cloudScores, setCloudScores] = useState<CloudGameScore[]>([]);
  const [scoreSaved, setScoreSaved] = useState(false);

  const gameRef = useRef({
    phase: 'title' as GamePhase,
    score: 0,
    wave: 1,
    combo: 0,
    hearts: 3,
    unitsSaved: 0,
    elapsed: 0,
    solarKw: 3.4,
    gridSafeLimitKw: 4.4,
    batteryCharge: 60, // 0..100
    boostTimer: 0,
    overloadMeter: 0, // 0..100 -> trips at 100
    spawnCooldown: 1.0,
    shakeTime: 0,
    hitstopTimer: 0,
    appliances: INITIAL_APPLIANCES(),
    particles: Array.from({ length: 80 }, (): Particle => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#2dd4bf',
    })),
    floatTexts: [] as FloatingText[],
    cardRects: [] as Array<{ id: number; x: number; y: number; w: number; h: number }>,
  });

  useEffect(() => {
    if (!firebaseUser) return;
    listGameHighScoresFromCloud()
      .then(setCloudScores)
      .catch(() => {});
  }, [firebaseUser]);

  const spawnParticles = (x: number, y: number, color: string, count = 12) => {
    const pool = gameRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i += 1) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.4;
        const speed = 55 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(angle) * speed;
        pool[i].vy = Math.sin(angle) * speed - 35;
        pool[i].life = 0.55 + Math.random() * 0.25;
        pool[i].maxLife = pool[i].life;
        pool[i].size = 2.5 + Math.random() * 3.5;
        pool[i].color = color;
        spawned += 1;
      }
    }
  };

  const triggerGameOver = useCallback(() => {
    const g = gameRef.current;
    g.phase = 'gameover';
    setPhase('gameover');
    setScoreSaved(false);

    if (firebaseUser && g.score > 0) {
      saveGameHighScoreToCloud({
        playerName: user?.fullName || firebaseUser.displayName || 'Player',
        score: g.score,
        waveReached: g.wave,
        unitsSavedKwh: Math.round(g.unitsSaved * 10) / 10,
      })
        .then(() => {
          setScoreSaved(true);
          return listGameHighScoresFromCloud();
        })
        .then((scores) => {
          if (scores) setCloudScores(scores);
        })
        .catch(() => {});
    }
  }, [firebaseUser, user?.fullName]);

  const startGame = useCallback(() => {
    const g = gameRef.current;
    g.phase = 'playing';
    g.score = 0;
    g.wave = 1;
    g.combo = 0;
    g.hearts = 3;
    g.unitsSaved = 0;
    g.elapsed = 0;
    g.solarKw = 3.6;
    g.batteryCharge = 65;
    g.boostTimer = 0;
    g.overloadMeter = 0;
    g.spawnCooldown = 0.8;
    g.shakeTime = 0;
    g.hitstopTimer = 0;
    g.appliances = INITIAL_APPLIANCES();
    g.floatTexts = [];
    g.particles.forEach((p) => {
      p.active = false;
    });

    // Kick off first demand right away so action begins immediately
    g.appliances[0].demandTimer = 8.5;
    g.appliances[0].demandMax = 8.5;

    setScoreSaved(false);
    setPhase('playing');
    setHud({
      score: 0,
      wave: 1,
      combo: 0,
      hearts: 3,
      unitsSaved: 0,
      batteryPct: 65,
      boostActive: false,
    });
    audioRef.current.playBoost();
  }, []);

  const toggleAppliance = useCallback((idx: number) => {
    const g = gameRef.current;
    if (g.phase !== 'playing') return;
    const node = g.appliances[idx];
    if (!node) return;
    node.active = !node.active;
    node.flashTimer = 0.14;
    audioRef.current.playToggle(node.active);
    const rect = g.cardRects.find((r) => r.id === idx);
    if (rect) {
      spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, node.active ? node.color : '#94a3b8', 8);
    }
  }, []);

  const triggerBatteryBoost = useCallback(() => {
    const g = gameRef.current;
    if (g.phase !== 'playing') return;
    if (g.batteryCharge >= 35 && g.boostTimer <= 0) {
      g.boostTimer = 5.0;
      g.batteryCharge = Math.max(0, g.batteryCharge - 35);
      g.overloadMeter = Math.max(0, g.overloadMeter - 30);
      audioRef.current.playBoost();
      const canvas = canvasRef.current;
      if (canvas) {
        g.floatTexts.push({
          x: canvas.width / 2,
          y: canvas.height * 0.34,
          text: t('SOLAR BOOST +2.5 kW (2x SCORE)!', 'सोलर बूस्ट +2.5 किलोवाट (दोगुना स्कोर)!'),
          color: '#fde047',
          life: 1.3,
        });
      }
    }
  }, [t]);

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'playing') {
      g.phase = 'paused';
      setPhase('paused');
    } else if (g.phase === 'paused') {
      g.phase = 'playing';
      setPhase('playing');
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current.muted = next;
      return next;
    });
  }, []);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const g = gameRef.current;

      if (e.key === 'm' || e.key === 'M') {
        toggleMute();
        return;
      }

      if (g.phase === 'title' || g.phase === 'gameover') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }

      if (g.phase !== 'playing') return;

      if (e.key >= '1' && e.key <= '5') {
        toggleAppliance(Number(e.key) - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        triggerBatteryBoost();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startGame, toggleAppliance, toggleMute, togglePause, triggerBatteryBoost]);

  // Canvas pointer click handler
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    const g = gameRef.current;
    if (g.phase !== 'playing') return;

    for (const card of g.cardRects) {
      if (cx >= card.x && cx <= card.x + card.w && cy >= card.y && cy <= card.y + card.h) {
        toggleAppliance(card.id);
        return;
      }
    }
  };

  // Main Canvas Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(460, container.clientHeight);
      canvas.width = w;
      canvas.height = h;
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const g = gameRef.current;
      const W = canvas.width;
      const H = canvas.height;

      // Update Simulation
      if (g.phase === 'playing') {
        if (g.hitstopTimer > 0) {
          g.hitstopTimer = Math.max(0, g.hitstopTimer - rawDt);
        } else {
          const dt = rawDt;
          g.elapsed += dt;
          g.wave = 1 + Math.floor(g.elapsed / 22);

          // Fluctuating rooftop solar generation curve (2.2 kW .. 4.6 kW)
          g.solarKw = 3.3 + Math.sin(g.elapsed * 0.45) * 1.15 + Math.cos(g.elapsed * 0.19) * 0.35;
          const boostBonus = g.boostTimer > 0 ? 2.5 : 0;
          if (g.boostTimer > 0) g.boostTimer = Math.max(0, g.boostTimer - dt);

          const effectiveLimit = g.gridSafeLimitKw + boostBonus;
          const activeLoad = g.appliances.reduce((sum, a) => sum + (a.active ? a.loadKw : 0), 0);

          // Surplus solar charges battery
          if (activeLoad < g.solarKw && g.boostTimer <= 0) {
            const surplus = g.solarKw - activeLoad;
            g.batteryCharge = Math.min(100, g.batteryCharge + surplus * 4.2 * dt);
            g.unitsSaved += surplus * 0.08 * dt;
          }

          // Overload check
          if (activeLoad > effectiveLimit) {
            const excess = activeLoad - effectiveLimit;
            g.overloadMeter = Math.min(100, g.overloadMeter + (24 + excess * 22) * dt);
            if (g.overloadMeter >= 100) {
              g.overloadMeter = 0;
              g.hearts -= 1;
              g.combo = 0;
              g.shakeTime = 0.28;
              g.hitstopTimer = 0.045;
              g.appliances.forEach((a) => {
                a.active = false;
              });
              audioRef.current.playTrip();
              spawnParticles(W / 2, H * 0.36, '#ef4444', 22);
              g.floatTexts.push({
                x: W / 2,
                y: H * 0.32,
                text: 'MCB BREAKER TRIPPED!',
                color: '#f87171',
                life: 1.2,
              });
              if (g.hearts <= 0) {
                triggerGameOver();
              }
            }
          } else {
            g.overloadMeter = Math.max(0, g.overloadMeter - 22 * dt);
          }

          // Spawn new appliance demand cycles
          g.spawnCooldown -= dt;
          const activeDemands = g.appliances.filter((a) => a.demandTimer > 0).length;
          const maxConcurrent = Math.min(4, 2 + Math.floor(g.wave / 2));
          if (g.spawnCooldown <= 0 && activeDemands < maxConcurrent) {
            const idle = g.appliances.filter((a) => a.demandTimer <= 0);
            if (idle.length > 0) {
              const pick = idle[Math.floor(Math.random() * idle.length)];
              const dur = Math.max(5.5, 9.5 - g.wave * 0.45);
              pick.demandTimer = dur;
              pick.demandMax = dur;
              pick.cycleProgress = 0;
              pick.flashTimer = 0.2;
            }
            g.spawnCooldown = Math.max(1.4, 3.6 - g.wave * 0.24);
          }

          // Advance appliance cycles
          for (const a of g.appliances) {
            if (a.flashTimer > 0) a.flashTimer = Math.max(0, a.flashTimer - dt);
            if (a.demandTimer > 0) {
              if (a.active) {
                a.cycleProgress += dt / 3.1; // 3.1s running completes demand cycle
                if (a.cycleProgress >= 1) {
                  a.cycleProgress = 0;
                  a.demandTimer = 0;
                  a.active = false;
                  a.flashTimer = 0.22;
                  g.combo += 1;
                  const cleanSolar = activeLoad <= g.solarKw + boostBonus;
                  const mult = (g.boostTimer > 0 ? 2 : 1) * (cleanSolar ? 1.5 : 1);
                  const pts = Math.round((120 + g.combo * 25) * mult);
                  g.score += pts;
                  g.unitsSaved += a.loadKw * 0.35;
                  g.hitstopTimer = 0.035;
                  audioRef.current.playScore(g.combo);
                  const card = g.cardRects.find((r) => r.id === a.id);
                  if (card) {
                    spawnParticles(card.x + card.w / 2, card.y + card.h / 2, '#2dd4bf', 14);
                    g.floatTexts.push({
                      x: card.x + card.w / 2,
                      y: card.y - 8,
                      text: cleanSolar ? `+${pts} SOLAR!` : `+${pts}`,
                      color: cleanSolar ? '#34d399' : '#38bdf8',
                      life: 1.05,
                    });
                  }
                }
              } else {
                a.demandTimer -= dt;
                if (a.demandTimer <= 0) {
                  a.demandTimer = 0;
                  a.cycleProgress = 0;
                  g.combo = 0;
                  g.hearts -= 1;
                  g.shakeTime = 0.22;
                  audioRef.current.playTrip();
                  const card = g.cardRects.find((r) => r.id === a.id);
                  if (card) {
                    g.floatTexts.push({
                      x: card.x + card.w / 2,
                      y: card.y - 8,
                      text: 'MISSED DEMAND!',
                      color: '#fbbf24',
                      life: 1.0,
                    });
                  }
                  if (g.hearts <= 0) {
                    triggerGameOver();
                  }
                }
              }
            }
          }
        }
      } else {
        // Gentle idle backdrop motion on Title / Pause / GameOver
        g.elapsed += rawDt * 0.6;
        g.solarKw = 3.5 + Math.sin(g.elapsed * 0.9) * 0.9;
      }

      // Update Particles & Floating Texts
      if (g.shakeTime > 0) g.shakeTime = Math.max(0, g.shakeTime - rawDt);
      for (const p of g.particles) {
        if (!p.active) continue;
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
        p.vy += 260 * rawDt;
        p.life -= rawDt;
        if (p.life <= 0) p.active = false;
      }
      g.floatTexts = g.floatTexts.filter((ft) => {
        ft.y -= 42 * rawDt;
        ft.life -= rawDt;
        return ft.life > 0;
      });

      // Sync React HUD at ~10Hz
      hudTick += rawDt;
      if (hudTick > 0.1) {
        hudTick = 0;
        setHud({
          score: g.score,
          wave: g.wave,
          combo: g.combo,
          hearts: g.hearts,
          unitsSaved: Math.round(g.unitsSaved * 10) / 10,
          batteryPct: Math.round(g.batteryCharge),
          boostActive: g.boostTimer > 0,
        });
      }

      // ======================= RENDER =======================
      ctx.save();
      if (g.shakeTime > 0) {
        const mag = g.shakeTime * 28;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Deep Solar Navy Sky Gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#071426');
      bg.addColorStop(0.55, '#0c2340');
      bg.addColorStop(1, '#081829');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural grid lines
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Animated Sun & Rooftop Solar Supply Arc (Top-Center Playfield)
      const hubX = W / 2;
      const hubY = Math.max(150, H * 0.30);
      const boostBonus = g.boostTimer > 0 ? 2.5 : 0;
      const activeLoad = g.appliances.reduce((sum, a) => sum + (a.active ? a.loadKw : 0), 0);
      const safeLimit = g.gridSafeLimitKw + boostBonus;
      const overloaded = activeLoad > safeLimit;

      // Glowing Solar Aura
      const aura = ctx.createRadialGradient(hubX, hubY, 18, hubX, hubY, 130);
      aura.addColorStop(0, overloaded ? 'rgba(239,68,68,0.34)' : g.boostTimer > 0 ? 'rgba(250,204,21,0.38)' : 'rgba(20,184,166,0.30)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(hubX, hubY, 130, 0, Math.PI * 2);
      ctx.fill();

      // Power Meter Ring
      const ringR = Math.min(82, W * 0.13);
      ctx.lineWidth = 12;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.beginPath();
      ctx.arc(hubX, hubY, ringR, Math.PI * 0.78, Math.PI * 2.22);
      ctx.stroke();

      // Solar generation green arc
      const maxScaleKw = 7.5;
      const solarFrac = Math.min(1, (g.solarKw + boostBonus) / maxScaleKw);
      ctx.strokeStyle = g.boostTimer > 0 ? '#facc15' : '#14b8a6';
      ctx.beginPath();
      ctx.arc(hubX, hubY, ringR, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * solarFrac));
      ctx.stroke();

      // Current Load inner arc
      const loadFrac = Math.min(1, activeLoad / maxScaleKw);
      ctx.lineWidth = 7;
      ctx.strokeStyle = overloaded ? '#ef4444' : activeLoad <= g.solarKw + boostBonus ? '#34d399' : '#fb923c';
      ctx.beginPath();
      ctx.arc(hubX, hubY, ringR - 14, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * loadFrac));
      ctx.stroke();

      // Center Hub Readout
      ctx.textAlign = 'center';
      ctx.fillStyle = overloaded ? '#fca5a5' : '#f8fafc';
      ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${activeLoad.toFixed(1)} kW`, hubX, hubY + 4);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(`SOLAR ${g.solarKw.toFixed(1)} kW · LIMIT ${safeLimit.toFixed(1)} kW`, hubX, hubY + 24);

      // Overload Danger Bar under Hub
      const barW = Math.min(280, W * 0.5);
      const barX = hubX - barW / 2;
      const barY = hubY + ringR + 18;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(barX, barY, barW, 10);
      ctx.fillStyle = g.overloadMeter > 65 ? '#ef4444' : '#f59e0b';
      ctx.fillRect(barX, barY, barW * (g.overloadMeter / 100), 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, barW, 10);

      // Appliance Grid Cards (Bottom half, responsive 5-column or 3+2 layout)
      const count = g.appliances.length;
      const padX = Math.max(18, W * 0.04);
      const gap = 14;
      const cardW = Math.min(185, (W - padX * 2 - gap * (count - 1)) / count);
      const cardH = Math.min(156, H * 0.27);
      const totalRowW = cardW * count + gap * (count - 1);
      const startX = (W - totalRowW) / 2;
      const cardY = H - cardH - 36;

      g.cardRects = [];

      g.appliances.forEach((a, idx) => {
        const cx = startX + idx * (cardW + gap);
        const cy = cardY;
        g.cardRects.push({ id: a.id, x: cx, y: cy, w: cardW, h: cardH });

        // Power line from Hub to Appliance Card
        ctx.strokeStyle = a.active ? a.color : a.demandTimer > 0 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = a.active ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(hubX, hubY + ringR - 6);
        ctx.quadraticCurveTo(cx + cardW / 2, hubY + ringR + 40, cx + cardW / 2, cy);
        ctx.stroke();

        // Moving pulse dot along active cable
        if (a.active) {
          const tPulse = (g.elapsed * 2.2 + idx * 0.2) % 1;
          const px = (1 - tPulse) * (1 - tPulse) * hubX + 2 * (1 - tPulse) * tPulse * (cx + cardW / 2) + tPulse * tPulse * (cx + cardW / 2);
          const py = (1 - tPulse) * (1 - tPulse) * (hubY + ringR - 6) + 2 * (1 - tPulse) * tPulse * (hubY + ringR + 40) + tPulse * tPulse * cy;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Card Container
        ctx.fillStyle = a.flashTimer > 0 ? 'rgba(255,255,255,0.22)' : a.active ? 'rgba(15, 118, 110, 0.42)' : 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = a.active ? a.color : a.demandTimer > 0 ? '#f59e0b' : 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = a.active || a.demandTimer > 0 ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 14);
        ctx.fill();
        ctx.stroke();

        // Keycap badge
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(cx + 10, cy + 10, 22, 20);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(a.keyHint, cx + 21, cy + 24);

        // Status label
        ctx.textAlign = 'right';
        ctx.fillStyle = a.active ? '#34d399' : a.demandTimer > 0 ? '#fbbf24' : '#64748b';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.fillText(a.active ? 'ON' : a.demandTimer > 0 ? 'NEEDED' : 'OFF', cx + cardW - 10, cy + 23);

        // Name & Load
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.fillText(a.name, cx + cardW / 2, cy + 60);
        ctx.fillStyle = a.color;
        ctx.font = '700 15px ui-monospace, monospace';
        ctx.fillText(`${a.loadKw.toFixed(1)} kW`, cx + cardW / 2, cy + 82);

        // Progress bar (Cycle completion OR countdown urgency)
        const pBarW = cardW - 24;
        const pBarX = cx + 12;
        const pBarY = cy + cardH - 28;
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(pBarX, pBarY, pBarW, 10);

        if (a.demandTimer > 0) {
          if (a.active) {
            ctx.fillStyle = '#2dd4bf';
            ctx.fillRect(pBarX, pBarY, pBarW * Math.min(1, a.cycleProgress), 10);
          } else {
            const urgency = Math.max(0, a.demandTimer / Math.max(0.1, a.demandMax));
            ctx.fillStyle = urgency < 0.35 ? '#ef4444' : '#f59e0b';
            ctx.fillRect(pBarX, pBarY, pBarW * urgency, 10);
          }
        }
      });

      // Draw Particles
      for (const p of g.particles) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw Floating Score Texts
      ctx.textAlign = 'center';
      ctx.font = '800 14px system-ui, sans-serif';
      for (const ft of g.floatTexts) {
        ctx.globalAlpha = Math.min(1, ft.life);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [triggerGameOver]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[calc(100vh-8.5rem)] min-h-[580px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#071426] select-none"
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="w-full h-full block cursor-pointer"
      />

      {/* Slim Low-Occlusion Top HUD (No backdrop-filter over canvas) */}
      {phase !== 'title' && (
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-3 bg-[#0B1F3A]/90 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white tabular-nums pointer-events-auto">
            <div>
              <span className="text-slate-400 mr-1.5">{t('SCORE', 'स्कोर')}</span>
              <strong className="text-teal-300 text-sm">{hud.score.toLocaleString('en-IN')}</strong>
            </div>
            <span className="text-white/20">|</span>
            <div>
              <span className="text-slate-400 mr-1">{t('WAVE', 'वेव')}</span>
              <strong>{hud.wave}</strong>
            </div>
            {hud.combo > 1 && (
              <>
                <span className="text-white/20">|</span>
                <span className="font-bold text-amber-300">{hud.combo}x</span>
              </>
            )}
            <span className="text-white/20">|</span>
            <div className="flex items-center gap-1" aria-label="Breaker Lives">
              {[0, 1, 2].map((i) => (
                <Heart
                  key={i}
                  className={`h-3.5 w-3.5 ${
                    i < hud.hearts ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={triggerBatteryBoost}
              disabled={hud.batteryPct < 35 || hud.boostActive}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors tabular-nums ${
                hud.boostActive
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : hud.batteryPct >= 35
                    ? 'bg-teal-600 hover:bg-teal-500 text-white border-teal-400'
                    : 'bg-[#0B1F3A]/90 text-slate-400 border-white/10'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {hud.boostActive
                  ? t('BOOST LIVE', 'बूस्ट चालू')
                  : `${t('Boost', 'बूस्ट')} (${hud.batteryPct}%)`}
              </span>
            </button>

            <button
              type="button"
              onClick={togglePause}
              aria-label="Pause or Resume"
              className="p-2 rounded-xl bg-[#0B1F3A]/90 border border-white/15 text-white hover:bg-slate-800"
            >
              {phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle Sound"
              className="p-2 rounded-xl bg-[#0B1F3A]/90 border border-white/15 text-white hover:bg-slate-800"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-teal-300" />}
            </button>
          </div>
        </div>
      )}

      {/* Title Overlay */}
      {phase === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#071426]/65">
          <div className="max-w-lg w-full space-y-6">
            {/* Bespoke SVG Title Lockup */}
            <svg viewBox="0 0 420 96" className="w-full max-w-md mx-auto" aria-label="BijliGrid Rush">
              <defs>
                <linearGradient id="bgTitleGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#5eead4" />
                  <stop offset="55%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#fde047" />
                </linearGradient>
              </defs>
              <rect x="6" y="10" width="408" height="76" rx="16" fill="#0B1F3A" stroke="#14b8a6" strokeWidth="2.5" />
              <path d="M46 28 L32 52 H44 L38 72 L60 44 H47 Z" fill="#fde047" />
              <text
                x="78"
                y="54"
                fill="url(#bgTitleGrad)"
                fontSize="32"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
                letterSpacing="1.5"
              >
                BIJLIGRID RUSH
              </text>
              <text
                x="79"
                y="74"
                fill="#94a3b8"
                fontSize="11"
                fontWeight="600"
                fontFamily="system-ui, sans-serif"
                letterSpacing="2.2"
              >
                SOLAR LOAD BALANCER ARCADE
              </text>
            </svg>

            <p className="text-sm text-slate-200 leading-relaxed">
              {t(
                'Power surging home appliances using rooftop solar without tripping your MCB breaker. Charge your battery during surplus sun and unleash 2x Solar Boost!',
                'रूफटॉप सोलर से घरेलू उपकरणों को समय पर चलाएं और एमसीबी ब्रेकर ट्रिप होने से बचाएं। अतिरिक्त धूप से बैटरी चार्ज करें और दोगुना सोलर बूस्ट उपयोग करें!'
              )}
            </p>

            <button
              type="button"
              onClick={startGame}
              className="inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-base shadow-lg transition-colors"
            >
              <Play className="h-5 w-5 fill-slate-950" />
              <span>{t('Start Game', 'गेम शुरू करें')}</span>
            </button>

            <p className="text-xs text-slate-400 font-mono">
              {t(
                'Click cards or press 1–5 to toggle · Space: Solar Boost · P: Pause · M: Mute',
                'कार्ड क्लिक करें या 1–5 दबाएं · स्पेस: सोलर बूस्ट · पी: रोकें · एम: आवाज़ बंद'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#071426]/80">
          <div className="bg-[#0B1F3A] border border-white/15 rounded-2xl p-6 max-w-sm w-full text-center space-y-4 text-white">
            <h3 className="font-display text-xl font-bold">{t('Grid Paused', 'गेम रुका हुआ है')}</h3>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm"
              >
                <Play className="h-4 w-4" />
                <span>{t('Resume', 'जारी रखें')}</span>
              </button>
              <button
                type="button"
                onClick={startGame}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t('Restart', 'पुनः शुरू')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay + Firestore Personal Best */}
      {phase === 'gameover' && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#071426]/85">
          <div className="bg-[#0B1F3A] border border-white/15 rounded-2xl p-6 max-w-md w-full text-white space-y-5 shadow-2xl">
            <div className="text-center space-y-1">
              <Trophy className="h-9 w-9 text-amber-400 mx-auto" />
              <h3 className="font-display text-2xl font-bold">{t('Grid Shift Complete!', 'ग्रिड शिफ्ट समाप्त!')}</h3>
              <p className="text-xs text-slate-300">
                {scoreSaved
                  ? t('High score synced to Firebase Firestore.', 'हाई स्कोर फ़ायरबेस क्लाउड में सहेजा गया।')
                  : t('Sign in with Google to save scores to your cloud leaderboard.', 'क्लाउड लीडरबोर्ड के लिए गूगल से साइन इन करें।')}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[11px] text-slate-400">{t('Score', 'स्कोर')}</p>
                <p className="text-lg font-bold text-teal-300">{hud.score.toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[11px] text-slate-400">{t('Wave', 'वेव')}</p>
                <p className="text-lg font-bold text-amber-300">{hud.wave}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[11px] text-slate-400">{t('Saved', 'बचत')}</p>
                <p className="text-lg font-bold text-emerald-300">
                  {hud.unitsSaved} {t('kWh', 'यूनिट')}
                </p>
              </div>
            </div>

            {cloudScores.length > 0 && (
              <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('Your Cloud Best Scores', 'आपके सर्वश्रेष्ठ क्लाउड स्कोर')}
                </p>
                {cloudScores.slice(0, 3).map((s, idx) => (
                  <div key={s.id} className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-200">
                      #{idx + 1} · {s.playerName} ({t('W', 'वेव ')}{s.waveReached})
                    </span>
                    <span className="font-bold text-teal-300">{s.score.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={startGame}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-sm transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('Play Again (Enter)', 'फिर से खेलें (एंटर)')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
