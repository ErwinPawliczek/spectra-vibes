"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { emailViewAngle } from "./viewAngle";

const COLS = 24;
const ROWS = 16;
const PEAK = 2.5;
const TWEEN_MS = 600;
const LINKS = 14;

/**
 * Original vector (white wireframe) and the manipulated/rewritten vector (solid)
 * in one scene. The solid surface is white where unchanged and red where it
 * moved most; thin red lines join the biggest changes.
 */
export default function CompareTerrain({
  original,
  current,
  className = "h-56",
  currentLabel = "manipulated",
  active = true,
}: {
  original: number[];
  current: number[];
  className?: string;
  currentLabel?: string;
  /** False while the popup is closed; turning true re-syncs the angle to the email view. */
  active?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const update = useRef<((o: number[], c: number[]) => void) | null>(null);
  const sync = useRef<(() => void) | null>(null);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      box.textContent = "3D view unavailable";
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x000000);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "pan-y";
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
    camera.position.set(0, 17, 29.44);
    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-8, 14, 6);
    scene.add(sun);

    const makeGeometry = () => {
      const g = new THREE.PlaneGeometry(23, 15, COLS - 1, ROWS - 1);
      g.rotateX(-Math.PI / 2);
      return g;
    };
    const N = COLS * ROWS;

    // Original: white wireframe, slightly lifted so it reads on top of the solid.
    const origGeo = makeGeometry();
    const origMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.55 });
    scene.add(new THREE.Mesh(origGeo, origMat));
    const origPos = origGeo.getAttribute("position") as THREE.BufferAttribute;

    // Current: solid surface with per-vertex change colors.
    const curGeo = makeGeometry();
    const curColors = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    curGeo.setAttribute("color", curColors);
    const curMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(curGeo, curMat));
    const curPos = curGeo.getAttribute("position") as THREE.BufferAttribute;

    // Red connectors at the biggest changes.
    const linkPos = new THREE.BufferAttribute(new Float32Array(LINKS * 6), 3);
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute("position", linkPos);
    const linkMat = new THREE.LineBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.9 });
    const links = new THREE.LineSegments(linkGeo, linkMat);
    links.frustumCulled = false;
    scene.add(links);

    const grid = new THREE.GridHelper(28, 14, 0x3a3a3a, 0x242424);
    scene.add(grid);

    const oFrom = new Float32Array(N), oTo = new Float32Array(N);
    const cFrom = new Float32Array(N), cTo = new Float32Array(N);
    const oCur = new Float32Array(N), cCur = new Float32Array(N);
    let start = 0;
    let tweening = false;
    const white = new THREE.Color("#f5f5f5");
    const red = new THREE.Color("#ff1a1a");
    const tmp = new THREE.Color();

    const paint = (k: number) => {
      let low = Infinity;
      for (let i = 0; i < N; i++) {
        oCur[i] = oFrom[i] + (oTo[i] - oFrom[i]) * k;
        cCur[i] = cFrom[i] + (cTo[i] - cFrom[i]) * k;
        origPos.setY(i, oCur[i]);
        curPos.setY(i, cCur[i]);
        low = Math.min(low, oCur[i], cCur[i]);
      }
      let maxDiff = 0;
      for (let i = 0; i < N; i++) maxDiff = Math.max(maxDiff, Math.abs(cCur[i] - oCur[i]));
      for (let i = 0; i < N; i++) {
        const t = maxDiff > 1e-6 ? Math.min(1, Math.abs(cCur[i] - oCur[i]) / maxDiff) : 0;
        tmp.lerpColors(white, red, Math.pow(t, 0.8));
        curColors.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
      // Biggest changes get red vertical connectors.
      const order = Array.from({ length: N }, (_, i) => i).sort(
        (a, b) => Math.abs(cCur[b] - oCur[b]) - Math.abs(cCur[a] - oCur[a]),
      );
      for (let j = 0; j < LINKS; j++) {
        const i = order[j];
        const show = maxDiff > 1e-4;
        linkPos.setXYZ(j * 2, curPos.getX(i), show ? oCur[i] : 0, curPos.getZ(i));
        linkPos.setXYZ(j * 2 + 1, curPos.getX(i), show ? cCur[i] : 0, curPos.getZ(i));
      }
      grid.position.y = low - 0.4;
      origPos.needsUpdate = true;
      curPos.needsUpdate = true;
      curColors.needsUpdate = true;
      linkPos.needsUpdate = true;
      curGeo.computeVertexNormals();
    };

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    update.current = (o, c) => {
      // One shared scale so both surfaces are comparable.
      const max = Math.max(...o.map(Math.abs), ...c.map(Math.abs), 1e-6);
      for (let i = 0; i < N; i++) {
        oFrom[i] = origPos.getY(i);
        cFrom[i] = curPos.getY(i);
        oTo[i] = ((o[i] ?? 0) / max) * PEAK;
        cTo[i] = ((c[i] ?? 0) / max) * PEAK;
      }
      start = performance.now();
      tweening = true;
    };
    

    const controls = new OrbitControls(camera, renderer.domElement);
    // Start (and re-sync on open) at the email view's current angle.
    sync.current = () => {
      if (emailViewAngle.azimuth === null || emailViewAngle.polar === null) return;
      const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      sph.theta = emailViewAngle.azimuth;
      sph.phi = emailViewAngle.polar;
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
      camera.lookAt(controls.target);
      controls.update();
    };
    sync.current();
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.autoRotateSpeed = 2.4;

    const resize = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.position.setLength(Math.max(34, 48 / camera.aspect));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    resize();

    let last = performance.now();
    renderer.setAnimationLoop((now: number) => {
      if (tweening) {
        const t = still.matches ? 1 : Math.min(1, Math.max(0, (now - start) / TWEEN_MS));
        paint(1 - (1 - t) ** 3);
        tweening = t < 1;
      }
      controls.autoRotate = !still.matches;
      controls.update(Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      renderer.render(scene, camera);
    });

    return () => {
      update.current = null;
      sync.current = null;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      origGeo.dispose();
      origMat.dispose();
      curGeo.dispose();
      curMat.dispose();
      linkGeo.dispose();
      linkMat.dispose();
      grid.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => update.current?.(original, current), [original, current]);
  useEffect(() => {
    if (active) sync.current?.();
  }, [active]);

  return (
    <figure className="flex flex-col gap-2">
      <div
        ref={host}
        role="img"
        aria-label={`3D comparison of the original vector and the ${currentLabel} vector`}
        className={`${className} cursor-grab overflow-hidden border border-white/15 bg-black text-xs text-white/50 active:cursor-grabbing`}
      />
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 border border-white" /> original (white wireframe)
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 bg-[#ff1a1a]" /> change in {currentLabel} vector
        </span>
      </figcaption>
    </figure>
  );
}
