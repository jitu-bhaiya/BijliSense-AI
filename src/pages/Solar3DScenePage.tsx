import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Sun,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';

type CameraPreset = 'overview' | 'rooftop' | 'inverter';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [14.5, 9.5, 14.5], target: [0, 2.2, 0] },
  rooftop: { pos: [6.8, 8.8, 7.2], target: [0, 4.6, -0.3] },
  inverter: { pos: [8.5, 3.4, 7.6], target: [3.6, 2.0, 0.5] },
};

function createSolarCellTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c2340';
    ctx.fillRect(0, 0, 512, 512);

    const cols = 6;
    const rows = 10;
    const cw = 512 / cols;
    const rh = 512 / rows;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const grad = ctx.createLinearGradient(c * cw, r * rh, (c + 1) * cw, (r + 1) * rh);
        grad.addColorStop(0, '#102d56');
        grad.addColorStop(0.5, '#173e73');
        grad.addColorStop(1, '#0b1e38');
        ctx.fillStyle = grad;
        ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);

        // Silver busbar lines
        ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
        ctx.fillRect(c * cw + cw * 0.32, r * rh + 3, 1.5, rh - 6);
        ctx.fillRect(c * cw + cw * 0.68, r * rh + 3, 1.5, rh - 6);
      }
    }

    // Outer silver frame border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 502);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3f5d42';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2400; i += 1) {
      const x = (i * 73) % 512;
      const y = (i * 139) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.05)';
      ctx.fillRect(x, y, 4, 4);
    }
    // Courtyard paved tile pad in center
    ctx.fillStyle = '#b6ada0';
    ctx.fillRect(140, 140, 232, 232);
    ctx.strokeStyle = '#9a9082';
    ctx.lineWidth = 2;
    for (let g = 140; g <= 372; g += 29) {
      ctx.beginPath();
      ctx.moveTo(g, 140);
      ctx.lineTo(g, 372);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(140, g);
      ctx.lineTo(372, g);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function Solar3DScenePage() {
  const { language, t } = useLanguage();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [hourOfDay, setHourOfDay] = useState(11.5); // 6.5 to 18.0
  const [tiltDeg, setTiltDeg] = useState(20); // 8 to 35 deg
  const [systemKw, setSystemKw] = useState(4); // 2 to 6 kW
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [dockOpen, setDockOpen] = useState(true);

  // Refs synced into the Three.js render loop without recreating WebGL context
  const stateRef = useRef({ hourOfDay, tiltDeg, systemKw, preset });
  stateRef.current = { hourOfDay, tiltDeg, systemKw, preset };

  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
    active: false,
  });

  const handlePresetClick = (next: CameraPreset) => {
    setPreset(next);
    const cfg = CAMERA_PRESETS[next];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...cfg.pos),
      target: new THREE.Vector3(...cfg.target),
      active: true,
    };
  };

  // Deterministic live solar output calculation
  const metrics = useMemo(() => {
    const sunProgress = Math.max(0, Math.min(1, (hourOfDay - 6) / 12));
    const elevationRad = Math.sin(sunProgress * Math.PI) * (Math.PI / 2.2);
    const optimalTiltFactor = 1 - Math.abs(tiltDeg - 20) * 0.004;
    const instantKw = Math.max(0, systemKw * Math.sin(elevationRad) * 0.88 * optimalTiltFactor);
    const dailyKwh = systemKw * 4.35 * optimalTiltFactor;
    const monthlySavingsInr = Math.round(dailyKwh * 30 * 7.8);
    return {
      instantKw: Math.round(instantKw * 100) / 100,
      dailyKwh: Math.round(dailyKwh * 10) / 10,
      monthlySavingsInr,
      sunEfficiencyPct: Math.round(Math.sin(elevationRad) * optimalTiltFactor * 100),
    };
  }, [hourOfDay, tiltDeg, systemKw]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c8dff2');
    scene.fog = new THREE.FogExp2('#c8dff2', 0.015);

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      140
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // Software WebGL detection per Three.js skill guard
    const gl = renderer.getContext();
    const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererStr);

    if (!isSoftwareGl) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(...CAMERA_PRESETS.overview.target);

    const onControlStart = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Lights
    const hemiLight = new THREE.HemisphereLight('#d6ecff', '#5e6b54', 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff3d6', 2.4);
    sunLight.position.set(12, 18, 8);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 50;
      const d = 14;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    // Visible sun orb
    const sunOrbGeo = new THREE.SphereGeometry(0.9, 20, 20);
    const sunOrbMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const sunOrb = new THREE.Mesh(sunOrbGeo, sunOrbMat);
    scene.add(sunOrb);

    // Ground & Courtyard
    const groundTex = createGroundTexture();
    const groundGeo = new THREE.PlaneGeometry(70, 70);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    // Composite Indian Eco-Home Group
    const homeGroup = new THREE.Group();
    scene.add(homeGroup);

    const plasterMat = new THREE.MeshStandardMaterial({ color: '#efe7da', roughness: 0.84, metalness: 0.02 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#b4533c', roughness: 0.72, metalness: 0.05 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88, metalness: 0.04 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.14, metalness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.85 });

    // Plinth foundation
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.5, 7.4), concreteMat);
    plinth.position.set(0, 0.25, 0);
    plinth.receiveShadow = !isSoftwareGl;
    homeGroup.add(plinth);

    // Main walls
    const walls = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.8, 6.4), plasterMat);
    walls.position.set(0, 2.4, 0);
    walls.castShadow = !isSoftwareGl;
    walls.receiveShadow = !isSoftwareGl;
    homeGroup.add(walls);

    // Roof slab + parapet walls
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.28, 6.9), concreteMat);
    roofSlab.position.set(0, 4.4, 0);
    roofSlab.castShadow = !isSoftwareGl;
    roofSlab.receiveShadow = !isSoftwareGl;
    homeGroup.add(roofSlab);

    const parapetConfigs: Array<[number, number, number, number, number, number]> = [
      [8.3, 0.55, 0.24, 0, 4.78, 3.33],
      [8.3, 0.55, 0.24, 0, 4.78, -3.33],
      [0.24, 0.55, 6.9, -4.03, 4.78, 0],
      [0.24, 0.55, 6.9, 4.03, 4.78, 0],
    ];
    for (const [w, h, d, x, y, z] of parapetConfigs) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
      p.position.set(x, y, z);
      p.castShadow = !isSoftwareGl;
      homeGroup.add(p);
    }

    // Porch canopy & two pillars
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 1.8), trimMat);
    porchRoof.position.set(-1.1, 3.25, 4.0);
    porchRoof.castShadow = !isSoftwareGl;
    homeGroup.add(porchRoof);

    for (const px of [-2.4, 0.2]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 12), plasterMat);
      pillar.position.set(px, 1.85, 4.65);
      pillar.castShadow = !isSoftwareGl;
      homeGroup.add(pillar);
    }

    // Windows & Door
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.2, 0.14),
      new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.7 })
    );
    door.position.set(-1.1, 1.6, 3.22);
    homeGroup.add(door);

    const winPositions: Array<[number, number, number, number]> = [
      [1.8, 2.3, 3.22, 0],
      [-2.5, 2.3, -3.22, 0],
      [1.5, 2.3, -3.22, 0],
      [-3.92, 2.3, 0.6, Math.PI / 2],
    ];
    for (const [wx, wy, wz, ry] of winPositions) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.14), trimMat);
      frame.position.set(wx, wy, wz);
      frame.rotation.y = ry;
      homeGroup.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.16), glassMat);
      pane.position.set(wx, wy, wz);
      pane.rotation.y = ry;
      homeGroup.add(pane);
    }

    // Rooftop Overhead Water Tank (classic Indian home touch)
    const tankStand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), concreteMat);
    tankStand.position.set(-2.9, 4.8, -2.1);
    homeGroup.add(tankStand);
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.15, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 })
    );
    tank.position.set(-2.9, 5.6, -2.1);
    tank.castShadow = !isSoftwareGl;
    homeGroup.add(tank);

    // Side-wall Hybrid Solar Inverter & Battery Pack
    const inverterBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.95, 0.72),
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.3, metalness: 0.35 })
    );
    inverterBox.position.set(4.06, 2.35, 0.6);
    inverterBox.castShadow = !isSoftwareGl;
    homeGroup.add(inverterBox);

    const batteryBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 1.15, 0.95),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.2 })
    );
    batteryBox.position.set(4.1, 1.15, 0.6);
    batteryBox.castShadow = !isSoftwareGl;
    homeGroup.add(batteryBox);

    // Conduit pipe from roof to inverter
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), metalMat);
    conduit.position.set(3.98, 3.6, 0.6);
    homeGroup.add(conduit);

    // Courtyard Trees (Composite Trunk + Layered Foliage)
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2f6f44', roughness: 0.85 });
    const treeCoords: Array<[number, number, number]> = [
      [-6.8, 0, 3.8],
      [6.9, 0, -4.4],
      [-7.2, 0, -4.8],
    ];
    for (const [tx, ty, tz] of treeCoords) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.6, 10), trunkMat);
      trunk.position.y = 1.3;
      trunk.castShadow = !isSoftwareGl;
      tree.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), leafMat);
      crown1.position.set(0, 3.1, 0);
      crown1.castShadow = !isSoftwareGl;
      tree.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafMat);
      crown2.position.set(0.65, 2.75, 0.45);
      tree.add(crown2);

      tree.position.set(tx, ty, tz);
      scene.add(tree);
    }

    // Modular Rooftop Solar Array (up to 12 panels = 6 kW)
    const solarTex = createSolarCellTexture();
    const panelFaceMat = new THREE.MeshStandardMaterial({
      map: solarTex,
      roughness: 0.18,
      metalness: 0.62,
    });
    const panelBackMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5, metalness: 0.4 });
    const panelGroups: THREE.Group[] = [];
    const arrayRoot = new THREE.Group();
    arrayRoot.position.set(0.55, 4.65, 0.2);
    homeGroup.add(arrayRoot);

    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        const unit = new THREE.Group();
        const x = (col - 2.5) * 1.12;
        const z = row === 0 ? -1.1 : 1.15;
        unit.position.set(x, 0, z);

        // Mounting strut legs
        const legFront = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), metalMat);
        legFront.position.set(0, 0.21, 0.55);
        unit.add(legFront);

        const legBack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), metalMat);
        legBack.position.set(0, 0.42, -0.55);
        unit.add(legBack);

        // Tilted panel pivot
        const pivot = new THREE.Group();
        pivot.name = 'panelPivot';
        pivot.position.set(0, 0.62, 0);
        const panelMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.02, 0.06, 1.62),
          [metalMat, metalMat, panelFaceMat, panelBackMat, metalMat, metalMat]
        );
        panelMesh.castShadow = !isSoftwareGl;
        pivot.add(panelMesh);
        unit.add(pivot);

        arrayRoot.add(unit);
        panelGroups.push(unit);
      }
    }

    // Animated golden energy flow orbs from roof conduit down to inverter
    const energyOrbs: THREE.Mesh[] = [];
    const orbGeo = new THREE.SphereGeometry(0.09, 10, 10);
    const orbMat = new THREE.MeshBasicMaterial({ color: '#2dd4bf' });
    for (let i = 0; i < 6; i += 1) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      homeGroup.add(orb);
      energyOrbs.push(orb);
    }

    // ResizeObserver for crisp full-bleed responsiveness
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Render loop with software-WebGL afterDraw pacing
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const skyDay = new THREE.Color('#c8dff2');
    const skyGolden = new THREE.Color('#f6cba4');
    const skyTemp = new THREE.Color();

    const renderFrame = () => {
      if (disposed) return;
      const elapsed = clock.getElapsedTime();
      const { hourOfDay: hr, tiltDeg: tilt, systemKw: kw } = stateRef.current;

      // Update sun arc
      const progress = Math.max(0.03, Math.min(0.97, (hr - 6) / 12));
      const azimuth = (progress - 0.5) * Math.PI * 0.92;
      const elevation = Math.sin(progress * Math.PI) * (Math.PI / 2.35);
      const sunDist = 22;
      const sx = Math.sin(azimuth) * Math.cos(elevation) * sunDist;
      const sy = Math.max(2.2, Math.sin(elevation) * sunDist);
      const sz = Math.cos(azimuth) * Math.cos(elevation) * sunDist * 0.55 + 4;
      sunLight.position.set(sx, sy, sz);
      sunOrb.position.set(sx * 1.4, sy * 1.4, sz * 1.4);

      const sunStrength = Math.sin(progress * Math.PI);
      sunLight.intensity = 1.0 + sunStrength * 1.8;
      skyTemp.copy(skyGolden).lerp(skyDay, Math.min(1, sunStrength * 1.35));
      scene.background = skyTemp;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(skyTemp);
      }

      // Show panel count matching kW (2 panels per kW) and apply tilt
      const visiblePanels = Math.min(12, Math.max(4, Math.round(kw * 2)));
      const tiltRad = THREE.MathUtils.degToRad(tilt);
      panelGroups.forEach((grp, idx) => {
        grp.visible = idx < visiblePanels;
        const pivot = grp.getObjectByName('panelPivot');
        if (pivot) {
          pivot.rotation.x = tiltRad;
        }
      });

      // Animate solar DC energy orbs flowing into inverter
      const speed = 0.4 + sunStrength * 0.85;
      energyOrbs.forEach((orb, idx) => {
        const phase = (elapsed * speed + idx / energyOrbs.length) % 1;
        orb.visible = sunStrength > 0.08;
        if (phase < 0.5) {
          const p = phase / 0.5;
          orb.position.set(0.8 + p * 3.18, 4.75, 0.6);
        } else {
          const p = (phase - 0.5) / 0.5;
          orb.position.set(3.98, 4.75 - p * 2.45, 0.6);
        }
      });

      // Smooth camera preset transition
      if (cameraGoalRef.current.active) {
        camera.position.lerp(cameraGoalRef.current.pos, 0.08);
        controls.target.lerp(cameraGoalRef.current.target, 0.08);
        if (camera.position.distanceTo(cameraGoalRef.current.pos) < 0.08) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const afterDraw = () => {
        if (disposed) return;
        if (isSoftwareGl) {
          timerId = window.setTimeout(() => {
            rafId = requestAnimationFrame(renderFrame);
          }, 55);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      };
      afterDraw();
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      solarTex.dispose();
      groundTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const formattedTime = useMemo(() => {
    const h = Math.floor(hourOfDay);
    const m = Math.round((hourOfDay - h) * 60);
    const suffix = language === 'hi' ? (h >= 12 ? 'अपराह्न' : 'पूर्वाह्न') : h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m === 0 ? '00' : String(m).padStart(2, '0')} ${suffix}`;
  }, [hourOfDay, language]);

  return (
    <div className="relative w-full h-[calc(100vh-8.5rem)] min-h-[580px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Left Minimal Overlay Title */}
      <div className="absolute top-4 left-4 pointer-events-none">
        <div className="bg-[#0B1F3A]/90 text-white rounded-xl px-4 py-2.5 border border-white/15 shadow-lg">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
            {t('Interactive 3D Solar Simulator', 'इंटरैक्टिव ३डी सोलर सिम्युलेटर')}
          </p>
          <h2 className="font-display text-base sm:text-lg font-bold leading-tight">
            {t('Indian Rooftop Solar Array', 'भारतीय रूफटॉप सोलर मॉडल')}
          </h2>
          <p className="text-[11px] text-slate-300 mt-0.5">
            {t('Drag to orbit · Scroll to zoom', 'घुमाने के लिए ड्रैग करें · ज़ूम के लिए स्क्रॉल करें')}
          </p>
        </div>
      </div>

      {/* Top Right Camera Presets */}
      <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-[#0B1F3A]/90 p-1.5 rounded-xl border border-white/15 shadow-lg">
        {(
          [
            { id: 'overview', en: 'Overview', hi: 'पूरा दृश्य' },
            { id: 'rooftop', en: 'Solar Array', hi: 'सोलर पैनल' },
            { id: 'inverter', en: 'Inverter', hi: 'इन्व्हर्टर' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handlePresetClick(item.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              preset === item.id
                ? 'bg-teal-600 text-white'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{t(item.en, item.hi)}</span>
          </button>
        ))}
      </div>

      {/* Collapsible Bottom Inspector Dock (No backdrop-filter over WebGL) */}
      <div className="absolute bottom-4 left-4 right-4 max-w-4xl mx-auto">
        <div className="bg-[#0B1F3A]/95 text-white rounded-2xl border border-white/15 shadow-xl overflow-hidden">
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300 tabular-nums">
                <Sun className="h-4 w-4" />
                {formattedTime}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300 tabular-nums">
                <Zap className="h-4 w-4" />
                {metrics.instantKw.toFixed(2)} {t('kW Live', 'किलोवाट अभी')}
              </span>
              <span className="text-slate-300 tabular-nums">
                {metrics.dailyKwh} {t('kWh/day', 'यूनिट/दिन')}
              </span>
              <span className="text-emerald-300 font-semibold tabular-nums">
                ~₹{metrics.monthlySavingsInr.toLocaleString('en-IN')}/{t('mo', 'माह')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white px-2 py-1 rounded-md hover:bg-white/10"
            >
              <span>{dockOpen ? t('Hide Controls', 'कंट्रोल छिपाएं') : t('Controls', 'कंट्रोल')}</span>
              {dockOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </div>

          {dockOpen && (
            <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 flex items-center gap-1">
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    {t('Sun Time of Day', 'सूर्य का समय')}
                  </span>
                  <span className="font-mono text-amber-300">{formattedTime}</span>
                </div>
                <input
                  type="range"
                  min={6.5}
                  max={17.75}
                  step={0.25}
                  value={hourOfDay}
                  onChange={(e) => setHourOfDay(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 flex items-center gap-1">
                    <Compass className="h-3.5 w-3.5 text-teal-300" />
                    {t('Panel Tilt Angle', 'पैनल झुकाव कोण')}
                  </span>
                  <span className="font-mono text-teal-300">{tiltDeg}°</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={35}
                  step={1}
                  value={tiltDeg}
                  onChange={(e) => setTiltDeg(Number(e.target.value))}
                  className="w-full accent-teal-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5 text-emerald-300" />
                    {t('Array Capacity', 'सोलर क्षमता')}
                  </span>
                  <span className="font-mono text-emerald-300">
                    {systemKw} {t('kW', 'किलोवाट')} ({systemKw * 2} {t('panels', 'पैनल')})
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={6}
                  step={1}
                  value={systemKw}
                  onChange={(e) => setSystemKw(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
