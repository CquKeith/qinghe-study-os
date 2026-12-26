import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Cube, WarningCircle } from '@phosphor-icons/react';
import type { ThemeMode } from '../../types';

export interface ThreeViewportContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  contentRoot: THREE.Group;
  isDark: boolean;
  resetCamera: () => void;
}

export interface ThreeViewportCoreProps {
  /** Container Tailwind classes (including height, e.g. 'h-[400px]') */
  className?: string;
  /** Optional explicit height in pixels if not controlled by className */
  height?: number;
  /** Initial camera position [x, y, z] */
  cameraPosition?: [number, number, number];
  /** Initial camera & OrbitControls target [x, y, z] */
  cameraTarget?: [number, number, number];
  /** Vertical field of view in degrees */
  fov?: number;
  /** Render a subtle botanical laboratory grid floor */
  showGrid?: boolean;
  /** GridHelper [size, divisions] */
  gridConfig?: [number, number];
  /** GridHelper vertical offset */
  gridY?: number;
  /** Enable gentle OrbitControls auto-rotation */
  autoRotate?: boolean;
  /** OrbitControls auto-rotation speed */
  autoRotateSpeed?: number;
  /** External pause signal (combined with document.hidden & IntersectionObserver) */
  paused?: boolean;
  /** Incrementing token to reset camera back to initial cameraPosition/cameraTarget */
  resetSignal?: number;
  /** Optional theme override (defaults to live observation of documentElement.dataset.theme) */
  theme?: ThemeMode;
  /** Invoked once when Three.js viewport initializes; may return a cleanup function */
  onReady?: (ctx: ThreeViewportContext) => void | (() => void);
  /** Invoked on each active animation frame (delta clamped <= 0.05s) */
  onFrame?: (delta: number, elapsed: number, ctx: ThreeViewportContext) => void;
  /** Optional mesh click callback via Three.js Raycaster */
  onMeshClick?: (
    hit: THREE.Intersection<THREE.Object3D>,
    ctx: ThreeViewportContext
  ) => void;
  /** Custom 2D fallback content when WebGL is unavailable */
  fallback?: React.ReactNode;
  /** Title for default 2D Botanical fallback card */
  fallbackTitle?: string;
  /** Description for default 2D Botanical fallback card */
  fallbackDescription?: string;
  /** Overlay HUD controls positioned over the viewport */
  children?: React.ReactNode;
  /** Accessible aria-label */
  ariaLabel?: string;
}

const LIGHT_CLEAR_HEX = 0xf3f7f4;
const DARK_CLEAR_HEX = 0x0f1915;

/**
 * Recursively disposes geometries, materials, and attached textures inside a Three.js subtree
 * so dynamic scene rebuilds and component unmounts never leak GPU memory or WebGL buffers.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const meshLike = obj as THREE.Mesh & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (meshLike.geometry && typeof meshLike.geometry.dispose === 'function') {
      meshLike.geometry.dispose();
    }
    if (meshLike.material) {
      const mats = Array.isArray(meshLike.material)
        ? meshLike.material
        : [meshLike.material];
      for (const mat of mats) {
        if (!mat) continue;
        // Dispose any texture slots on standard/basic/physical materials
        const matRecord = mat as unknown as Record<string, unknown>;
        for (const value of Object.values(matRecord)) {
          if (value instanceof THREE.Texture) {
            value.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

function readDocumentTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function createStudioGrid(
  size: number,
  divisions: number,
  y: number,
  isDark: boolean
): THREE.GridHelper {
  const centerColor = isDark ? 0x2d4a3f : 0xb8ccc0;
  const lineColor = isDark ? 0x1c3128 : 0xd6e3db;
  const grid = new THREE.GridHelper(size, divisions, centerColor, lineColor);
  grid.position.y = y;
  grid.name = '__qh_studio_grid__';
  const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const m of mats) {
    m.transparent = true;
    m.opacity = isDark ? 0.52 : 0.65;
    m.depthWrite = false;
  }
  return grid;
}

/**
 * Shared power-safe Three.js viewport for 青禾学律 v3.0.0:
 * - Pauses requestAnimationFrame whenever document.hidden, out-of-viewport, or paused=true.
 * - Adapts clear color, matte studio 3-point lighting, and grid floor to Light (#F3F7F4) & Dark (#0F1915).
 * - Full GPU disposal on unmount (zero WebGL context leaks).
 * - Graceful Botanical 2D fallback card if WebGL is unavailable or context is lost.
 */
export const ThreeViewportCore: React.FC<ThreeViewportCoreProps> = ({
  className = 'h-[380px]',
  height,
  cameraPosition = [4.2, 3.1, 4.4],
  cameraTarget = [0, 0, 0],
  fov = 42,
  showGrid = true,
  gridConfig = [10, 20],
  gridY = -1.25,
  autoRotate = false,
  autoRotateSpeed = 0.85,
  paused = false,
  resetSignal = 0,
  theme,
  onReady,
  onFrame,
  onMeshClick,
  fallback,
  fallbackTitle = '当前环境暂不支持 WebGL 3D 硬件渲染',
  fallbackDescription = '系统已安全降级为 2D 静态视图。你仍可阅读完整 KaTeX 解析与高频考点，或在「设置 → 外观与专注」中随时切换 2D 省电模式。',
  children,
  ariaLabel = '3D 交互实验视口',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [isLoopSleeping, setIsLoopSleeping] = useState(false);
  const [activeTheme, setActiveTheme] = useState<ThemeMode>(
    () => theme ?? readDocumentTheme()
  );

  // Latest callback & config refs so the Three.js instance stays stable across re-renders
  const onReadyRef = useRef(onReady);
  const onFrameRef = useRef(onFrame);
  const onMeshClickRef = useRef(onMeshClick);
  const cameraPosRef = useRef<[number, number, number]>(cameraPosition);
  const cameraTargetRef = useRef<[number, number, number]>(cameraTarget);
  const pausedRef = useRef(paused);
  const autoRotateRef = useRef(autoRotate);
  const autoRotateSpeedRef = useRef(autoRotateSpeed);

  onReadyRef.current = onReady;
  onFrameRef.current = onFrame;
  onMeshClickRef.current = onMeshClick;
  cameraPosRef.current = cameraPosition;
  cameraTargetRef.current = cameraTarget;
  pausedRef.current = paused;
  autoRotateRef.current = autoRotate;
  autoRotateSpeedRef.current = autoRotateSpeed;

  // Imperative handles for reactive theme / camera / loop updates
  const ctxRef = useRef<ThreeViewportContext | null>(null);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const syncLoopRef = useRef<(() => void) | null>(null);

  // Sync theme from prop or document.documentElement.dataset.theme
  useEffect(() => {
    if (theme) {
      setActiveTheme(theme);
      return;
    }
    setActiveTheme(readDocumentTheme());
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const observer = new MutationObserver(() => {
      setActiveTheme(readDocumentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, [theme]);

  // Mount Three.js renderer, studio lighting, OrbitControls, power-saving observers & cleanup
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let rafId: number | null = null;
    let readyCleanup: void | (() => void);

    const initWidth = Math.max(container.clientWidth || 640, 120);
    const initHeight = Math.max(container.clientHeight || height || 380, 120);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
      const gl = renderer.getContext();
      if (!gl) {
        renderer.dispose();
        setWebglUnavailable(true);
        return;
      }
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const isDarkInit = (theme ?? readDocumentTheme()) === 'dark';

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDarkInit ? 1.08 : 1.02;
    renderer.setClearColor(isDarkInit ? DARK_CLEAR_HEX : LIGHT_CLEAR_HEX, 1);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.outline = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDarkInit ? DARK_CLEAR_HEX : LIGHT_CLEAR_HEX);

    const camera = new THREE.PerspectiveCamera(fov, initWidth / initHeight, 0.08, 120);
    camera.position.set(...cameraPosRef.current);

    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.6;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = autoRotateSpeedRef.current;
    controls.target.set(...cameraTargetRef.current);
    controls.update();

    // Soft matte laboratory 3-point lighting (Botanical Precision — zero neon glare)
    const hemi = new THREE.HemisphereLight(
      isDarkInit ? 0xd9efe4 : 0xfafdfb,
      isDarkInit ? 0x162821 : 0xd5e3da,
      isDarkInit ? 0.92 : 1.05
    );
    const ambient = new THREE.AmbientLight(
      isDarkInit ? 0xd4ebe0 : 0xffffff,
      isDarkInit ? 0.42 : 0.48
    );
    const key = new THREE.DirectionalLight(
      isDarkInit ? 0xf3faf6 : 0xfffdf8,
      isDarkInit ? 1.32 : 1.25
    );
    key.position.set(5.5, 8.0, 6.0);

    const rim = new THREE.DirectionalLight(
      isDarkInit ? 0x5ad4a4 : 0x6bae94,
      isDarkInit ? 0.58 : 0.42
    );
    rim.position.set(-6.0, 3.8, -5.5);

    scene.add(hemi, ambient, key, rim);
    lightsRef.current = { hemi, ambient, key, rim };

    if (showGrid) {
      const grid = createStudioGrid(gridConfig[0], gridConfig[1], gridY, isDarkInit);
      scene.add(grid);
      gridRef.current = grid;
    }

    const contentRoot = new THREE.Group();
    contentRoot.name = '__qh_content_root__';
    scene.add(contentRoot);

    const resetCamera = () => {
      if (!controls) return;
      camera.position.set(...cameraPosRef.current);
      controls.target.set(...cameraTargetRef.current);
      controls.update();
    };

    const viewportCtx: ThreeViewportContext = {
      scene,
      camera,
      renderer,
      controls,
      contentRoot,
      isDark: isDarkInit,
      resetCamera,
    };
    ctxRef.current = viewportCtx;

    // Power-saving state: automatically halt rAF when tab hidden, off-screen, or paused
    let isDocHidden = typeof document !== 'undefined' ? document.hidden : false;
    let isInView = true;
    let lastTimestamp = performance.now();
    let elapsedTotal = 0;

    const shouldRun = () =>
      !disposed && !isDocHidden && isInView && !pausedRef.current;

    const renderFrame = (now: number) => {
      rafId = null;
      if (!shouldRun() || !renderer || !controls) {
        setIsLoopSleeping(true);
        return;
      }

      const delta = Math.min(Math.max((now - lastTimestamp) / 1000, 0), 0.05);
      lastTimestamp = now;
      elapsedTotal += delta;

      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = autoRotateSpeedRef.current;
      controls.update();

      if (onFrameRef.current) {
        onFrameRef.current(delta, elapsedTotal, viewportCtx);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const syncLoop = () => {
      if (disposed || !renderer || !controls) return;
      if (shouldRun()) {
        setIsLoopSleeping(false);
        if (rafId === null) {
          lastTimestamp = performance.now();
          rafId = window.requestAnimationFrame(renderFrame);
        }
      } else {
        setIsLoopSleeping(true);
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        // Render one clean static frame when paused so UI parameter changes stay visible
        if (!isDocHidden && isInView) {
          controls.update();
          renderer.render(scene, camera);
        }
      }
    };
    syncLoopRef.current = syncLoop;

    const handleVisibilityChange = () => {
      isDocHidden = document.hidden;
      syncLoop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInView = entry.isIntersecting && entry.intersectionRatio > 0.01;
          syncLoop();
        },
        { threshold: [0, 0.02, 0.1] }
      );
      intersectionObserver.observe(container);
    }

    const handleResize = () => {
      if (disposed || !renderer) return;
      const w = Math.max(container.clientWidth, 120);
      const h = Math.max(container.clientHeight, 120);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', handleResize);
    }

    // Handle WebGL context loss gracefully without console errors
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    // Optional mesh click raycasting (distinguish clean clicks from orbit drags)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };
    const handlePointerUp = (ev: PointerEvent) => {
      if (!pointerDownPos || !onMeshClickRef.current) return;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (dx * dx + dy * dy > 36) return; // Dragged orbit, not a click

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(contentRoot.children, true);
      if (hits.length > 0) {
        onMeshClickRef.current(hits[0], viewportCtx);
      }
    };
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);

    const handleControlChange = () => {
      if (!disposed && !isDocHidden && isInView && rafId === null && renderer) {
        renderer.render(scene, camera);
      }
    };
    controls.addEventListener('change', handleControlChange);

    // Let consumer populate contentRoot
    if (onReadyRef.current) {
      readyCleanup = onReadyRef.current(viewportCtx);
    }

    // Kick off initial render & active loop
    renderer.render(scene, camera);
    syncLoop();

    return () => {
      disposed = true;
      syncLoopRef.current = null;
      ctxRef.current = null;
      lightsRef.current = null;
      gridRef.current = null;

      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intersectionObserver) intersectionObserver.disconnect();
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', handleResize);
      }

      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      controls?.removeEventListener('change', handleControlChange);

      if (typeof readyCleanup === 'function') {
        readyCleanup();
      }

      controls?.dispose();
      disposeObject3D(scene);
      scene.clear();

      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
    // Intentionally initialize renderer once per viewport mount (grid & fov rarely change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fov, showGrid, gridY]);

  // React cleanly to Light <-> Deep Forest Dark theme toggles without rebuilding WebGL context
  useEffect(() => {
    const ctx = ctxRef.current;
    const lights = lightsRef.current;
    if (!ctx || !lights) return;

    const isDark = activeTheme === 'dark';
    ctx.isDark = isDark;
    const clearHex = isDark ? DARK_CLEAR_HEX : LIGHT_CLEAR_HEX;
    ctx.renderer.setClearColor(clearHex, 1);
    ctx.renderer.toneMappingExposure = isDark ? 1.08 : 1.02;
    ctx.scene.background = new THREE.Color(clearHex);

    lights.hemi.color.setHex(isDark ? 0xd9efe4 : 0xfafdfb);
    lights.hemi.groundColor.setHex(isDark ? 0x162821 : 0xd5e3da);
    lights.hemi.intensity = isDark ? 0.92 : 1.05;

    lights.ambient.color.setHex(isDark ? 0xd4ebe0 : 0xffffff);
    lights.ambient.intensity = isDark ? 0.42 : 0.48;

    lights.key.color.setHex(isDark ? 0xf3faf6 : 0xfffdf8);
    lights.key.intensity = isDark ? 1.32 : 1.25;

    lights.rim.color.setHex(isDark ? 0x5ad4a4 : 0x6bae94);
    lights.rim.intensity = isDark ? 0.58 : 0.42;

    if (showGrid && gridRef.current) {
      ctx.scene.remove(gridRef.current);
      disposeObject3D(gridRef.current);
      const nextGrid = createStudioGrid(gridConfig[0], gridConfig[1], gridY, isDark);
      ctx.scene.add(nextGrid);
      gridRef.current = nextGrid;
    }

    ctx.renderer.render(ctx.scene, ctx.camera);
  }, [activeTheme, showGrid, gridConfig, gridY]);

  // React to pause or autoRotate changes
  useEffect(() => {
    const ctx = ctxRef.current;
    if (ctx) {
      ctx.controls.autoRotate = autoRotate;
      ctx.controls.autoRotateSpeed = autoRotateSpeed;
    }
    syncLoopRef.current?.();
  }, [paused, autoRotate, autoRotateSpeed]);

  // React to explicit camera reset signal
  useEffect(() => {
    if (resetSignal > 0 && ctxRef.current) {
      ctxRef.current.resetCamera();
      ctxRef.current.renderer.render(ctxRef.current.scene, ctxRef.current.camera);
    }
  }, [resetSignal]);

  if (webglUnavailable) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return (
      <div
        className={`relative w-full overflow-hidden rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-6 flex flex-col items-center justify-center text-center gap-3 ${className}`}
        style={height ? { height } : undefined}
        role="region"
        aria-label={ariaLabel}
      >
        <div className="w-11 h-11 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] flex items-center justify-center text-[var(--qh-accent-ink)]">
          <Cube size={22} weight="duotone" />
        </div>
        <div className="space-y-1 max-w-md">
          <p className="text-sm font-semibold text-[var(--qh-ink)] flex items-center justify-center gap-1.5">
            <WarningCircle size={16} weight="duotone" className="text-[var(--qh-warn)]" />
            <span>{fallbackTitle}</span>
          </p>
          <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
            {fallbackDescription}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[12px] border border-[var(--qh-border)] select-none ${className}`}
      style={{
        ...(height ? { height } : {}),
        backgroundColor: activeTheme === 'dark' ? '#0F1915' : '#F3F7F4',
      }}
      role="region"
      aria-label={ariaLabel}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {isLoopSleeping && paused && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)]/90 px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
          渲染已暂停（零 GPU 占用）
        </div>
      )}
      {children}
    </div>
  );
};

export default ThreeViewportCore;
