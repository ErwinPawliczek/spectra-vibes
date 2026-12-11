"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { emailViewAngle } from "./viewAngle";

const COLS = 24;
const ROWS = 16;
const PEAK = 2.5;
const TWEEN_MS = 600;
const STOPS = ["#22c55e", "#22d3ee", "#3b82f6"];

/** A 384-d embedding as a 16×24 surface; heights tween when `vector` changes. */
export default function VectorTerrain({
  vector,
  className = "h-64",
}: {
  vector: number[];
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const morph = useRef<((v: number[]) => void) | null>(null);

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
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
    camera.position.set(0, 17, 29.44); // 30° elevation
    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-8, 14, 6);
    scene.add(sun);

    // 24×16 vertices, row by row, so vertex i is value i.
    const geometry = new THREE.PlaneGeometry(23, 15, COLS - 1, ROWS - 1);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    const colors = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
    geometry.setAttribute("color", colors);

    const surface = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: false,
      roughness: 0.65,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const wire = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    });
    scene.add(new THREE.Mesh(geometry, surface), new THREE.Mesh(geometry, wire));

    const grid = new THREE.GridHelper(28, 14, 0x3a3a3a, 0x242424);
    scene.add(grid);

    const stops = STOPS.map((c) => new THREE.Color(c));
    const color = new THREE.Color();
    const from = new Float32Array(positions.count);
    const to = new Float32Array(positions.count);
    const sorted = new Float32Array(positions.count);
    let start = 0;
    let tweening = false;

    const paint = (k: number) => {
      for (let i = 0; i < positions.count; i++) {
        const y = from[i] + (to[i] - from[i]) * k;
        positions.setY(i, y);
        sorted[i] = y;
      }
      sorted.sort();
      // Colors span the 3rd..97th percentile: a lone outlier dimension would
      // otherwise squash everything else into one hue.
      const lo = sorted[Math.floor(sorted.length * 0.03)];
      const hi = sorted[Math.floor(sorted.length * 0.97)];
      for (let i = 0; i < positions.count; i++) {
        const t = Math.min(1, Math.max(0, (positions.getY(i) - lo) / (hi - lo || 1))) * 2;
        color.lerpColors(stops[t < 1 ? 0 : 1], stops[t < 1 ? 1 : 2], t < 1 ? t : t - 1);
        colors.setXYZ(i, color.r, color.g, color.b);
      }
      grid.position.y = sorted[0] - 0.4;
      positions.needsUpdate = true;
      colors.needsUpdate = true;
      geometry.computeVertexNormals();
    };

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    morph.current = (v) => {
      const max = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
      for (let i = 0; i < positions.count; i++) {
        from[i] = positions.getY(i);
        to[i] = ((v[i] ?? 0) / max) * PEAK;
      }
      start = performance.now();
      tweening = true;
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false; // the wheel keeps scrolling the column
    controls.autoRotateSpeed = 2.4; // 25 s per turn; update(delta) keeps it fps independent
    // Vertical swipes still scroll the sheet; horizontal ones rotate.
    renderer.domElement.style.touchAction = "pan-y";

    const resize = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // Pull back on narrow boxes, so the whole surface stays in frame.
      camera.position.setLength(Math.max(34, 48 / camera.aspect));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    resize();

    let last = performance.now();
    renderer.setAnimationLoop((now: number) => {
      if (tweening) {
        const t = still.matches
          ? 1
          : Math.min(1, Math.max(0, (now - start) / TWEEN_MS));
        paint(1 - (1 - t) ** 3);
        tweening = t < 1;
      }
      controls.autoRotate = !still.matches;
      controls.update(Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      emailViewAngle.azimuth = controls.getAzimuthalAngle();
      emailViewAngle.polar = controls.getPolarAngle();
      renderer.render(scene, camera);
    });

    return () => {
      morph.current = null;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      geometry.dispose();
      surface.dispose();
      grid.dispose();
      wire.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => morph.current?.(vector), [vector]);

  return (
    <figure className="flex flex-col gap-2">
      <div
        ref={host}
        role="img"
        aria-label="3D surface of the email's embedding"
        className={`${className} cursor-grab overflow-hidden border border-white/15 bg-black text-xs text-white/50 active:cursor-grabbing`}
      />
      <figcaption className="text-xs text-white/50">
        384-d embedding · 16×24 · height = value
      </figcaption>
    </figure>
  );
}
