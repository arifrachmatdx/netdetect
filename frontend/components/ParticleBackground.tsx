"use client";

import { useEffect, useRef } from "react";

type Props = {
  className?: string;
};

type Node = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: number;
  pulse: number;
};

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  hue: number;
};

/** Interactive particle network — use on hub/auth pages only (not dense dashboards). */
export function ParticleBackground({ className = "" }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const glow = glowRef.current;
    if (!root || !canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let running = true;
    let visible = document.visibilityState !== "hidden";

    const mouse = {
      x: 0.5,
      y: 0.35,
      tx: 0.5,
      ty: 0.35,
      active: false,
      lastMove: 0,
    };

    const nodes: Node[] = [];
    const sparks: Spark[] = [];
    let linkDist = 140;
    let linkDistSq = linkDist * linkDist;
    let cursorRadius = 220;
    let cursorRadiusSq = cursorRadius * cursorRadius;

    function resize() {
      const parent = root!.parentElement || root!;
      width = parent.clientWidth || window.innerWidth;
      height = parent.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const area = width * height;
      const target = Math.max(36, Math.min(72, Math.floor(area / 18000)));
      linkDist = Math.max(110, Math.min(160, Math.sqrt(area) * 0.08));
      linkDistSq = linkDist * linkDist;
      cursorRadius = linkDist * 1.45;
      cursorRadiusSq = cursorRadius * cursorRadius;

      while (nodes.length < target) {
        nodes.push(makeNode(Math.random() * width, Math.random() * height));
      }
      while (nodes.length > target) nodes.pop();
    }

    function makeNode(x: number, y: number): Node {
      const speed = 0.16 + Math.random() * 0.3;
      const angle = Math.random() * Math.PI * 2;
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.3 + Math.random() * 1.6,
        hue: Math.random() > 0.55 ? 158 : 239,
        pulse: Math.random() * Math.PI * 2,
      };
    }

    function spawnSparks(x: number, y: number, count: number, strength = 1) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = (0.55 + Math.random() * 2) * strength;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 1,
          max: 0.5 + Math.random() * 0.5,
          hue: Math.random() > 0.5 ? 158 : 239,
        });
      }
      if (sparks.length > 80) sparks.splice(0, sparks.length - 80);
    }

    function applyPointer(clientX: number, clientY: number, withSpark = true) {
      const rect = (root!.parentElement || root!).getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const nx = localX / Math.max(rect.width, 1);
      const ny = localY / Math.max(rect.height, 1);
      mouse.tx = Math.min(1, Math.max(0, nx));
      mouse.ty = Math.min(1, Math.max(0, ny));
      mouse.active = true;
      mouse.lastMove = performance.now();

      if (withSpark && Math.random() > 0.78) {
        spawnSparks(mouse.tx * width, mouse.ty * height, 1, 0.65);
      }

      root!.style.setProperty("--mx", `${(mouse.tx * 100).toFixed(2)}%`);
      root!.style.setProperty("--my", `${(mouse.ty * 100).toFixed(2)}%`);
      root!.style.setProperty("--mpx", `${((mouse.tx - 0.5) * 24).toFixed(2)}px`);
      root!.style.setProperty("--mpy", `${((mouse.ty - 0.5) * 16).toFixed(2)}px`);
      root!.dataset.active = "1";

      if (glow) {
        glow.style.opacity = "1";
        glow.style.transform = `translate3d(${localX}px, ${localY}px, 0)`;
      }
    }

    function onMove(e: MouseEvent) {
      applyPointer(e.clientX, e.clientY);
    }

    function onTouch(e: TouchEvent) {
      const t = e.touches[0];
      if (!t) return;
      applyPointer(t.clientX, t.clientY);
    }

    function onLeave() {
      mouse.active = false;
      root!.dataset.active = "0";
      if (glow) glow.style.opacity = "0";
    }

    function onClick(e: MouseEvent) {
      const rect = (root!.parentElement || root!).getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      spawnSparks(x, y, 14, 2);
      for (const n of nodes) {
        const dx = n.x - x;
        const dy = n.y - y;
        const dSq = dx * dx + dy * dy;
        if (dSq < cursorRadiusSq && dSq > 0) {
          const d = Math.sqrt(dSq);
          const f = (1 - d / cursorRadius) * 2.4;
          n.vx += (dx / d) * f;
          n.vy += (dy / d) * f;
        }
      }
    }

    function onVisibility() {
      visible = document.visibilityState !== "hidden";
      if (visible && running && !reduceMotion) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    let last = performance.now();

    function frame(now: number) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (!visible) return;

      const dt = Math.min(32, now - last) / 16.67;
      last = now;

      mouse.x += (mouse.tx - mouse.x) * 0.12;
      mouse.y += (mouse.ty - mouse.y) * 0.12;

      const mx = mouse.x * width;
      const my = mouse.y * height;
      const idle = !mouse.active || now - mouse.lastMove > 2200;

      ctx!.clearRect(0, 0, width, height);

      if (!idle) {
        const g = ctx!.createRadialGradient(mx, my, 0, mx, my, cursorRadius);
        g.addColorStop(0, "rgba(52, 211, 153, 0.025)");
        g.addColorStop(0.55, "rgba(99, 102, 241, 0.012)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx!.fillStyle = g;
        ctx!.fillRect(0, 0, width, height);
      }

      ctx!.lineWidth = 1;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.pulse += 0.03 * dt;

        if (!idle) {
          const dx = mx - n.x;
          const dy = my - n.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < cursorRadiusSq && dSq > 0) {
            const d = Math.sqrt(dSq);
            const pull = (1 - d / cursorRadius) * 0.04;
            n.vx += (dx / d) * pull * dt;
            n.vy += (dy / d) * pull * dt;
          }
        }

        n.vx *= 0.992;
        n.vy *= 0.992;
        n.x += n.vx * dt;
        n.y += n.vy * dt;

        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < linkDistSq) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / linkDist) * 0.4;
            ctx!.beginPath();
            ctx!.strokeStyle = `rgba(148, 163, 184, ${alpha})`;
            ctx!.moveTo(n.x, n.y);
            ctx!.lineTo(m.x, m.y);
            ctx!.stroke();
          }
        }

        if (!idle) {
          const dx = n.x - mx;
          const dy = n.y - my;
          const distSq = dx * dx + dy * dy;
          if (distSq < cursorRadiusSq) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / cursorRadius) * 0.36;
            ctx!.beginPath();
            ctx!.strokeStyle = `hsla(${n.hue}, 70%, 58%, ${alpha})`;
            ctx!.moveTo(n.x, n.y);
            ctx!.lineTo(mx, my);
            ctx!.stroke();
          }
        }
      }

      for (const n of nodes) {
        const near =
          !idle && (n.x - mx) * (n.x - mx) + (n.y - my) * (n.y - my) < cursorRadiusSq * 0.72;
        const glowR = n.r + 1 + Math.sin(n.pulse) * 0.45;
        ctx!.beginPath();
        ctx!.fillStyle = near
          ? `hsla(${n.hue}, 75%, 60%, 0.85)`
          : `hsla(${n.hue}, 65%, 55%, 0.55)`;
        ctx!.arc(n.x, n.y, near ? glowR * 1.1 : glowR, 0, Math.PI * 2);
        ctx!.fill();
      }

      if (!idle) {
        ctx!.beginPath();
        ctx!.fillStyle = "rgba(110, 231, 183, 0.5)";
        ctx!.arc(mx, my, 2, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.beginPath();
        ctx!.strokeStyle = "rgba(52, 211, 153, 0.12)";
        ctx!.arc(mx, my, 11 + Math.sin(now * 0.005) * 2, 0, Math.PI * 2);
        ctx!.stroke();
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= (0.016 * dt) / s.max;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.96;
        s.vy *= 0.96;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx!.beginPath();
        ctx!.fillStyle = `hsla(${s.hue}, 90%, 65%, ${s.life})`;
        ctx!.arc(s.x, s.y, 1.5 * s.life + 0.4, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    resize();
    root.style.setProperty("--mx", "50%");
    root.style.setProperty("--my", "35%");
    root.style.setProperty("--mpx", "0px");
    root.style.setProperty("--mpy", "0px");

    if (!reduceMotion) {
      window.addEventListener("mousemove", onMove, { passive: true });
      window.addEventListener("touchmove", onTouch, { passive: true });
      document.addEventListener("mouseleave", onLeave);
      window.addEventListener("blur", onLeave);
      window.addEventListener("click", onClick);
      window.addEventListener("resize", resize);
      document.addEventListener("visibilitychange", onVisibility);
      raf = requestAnimationFrame(frame);
    } else {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const distSq = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (distSq < linkDistSq) {
            const dist = Math.sqrt(distSq);
            ctx.beginPath();
            ctx.strokeStyle = `rgba(148, 163, 184, ${(1 - dist / linkDist) * 0.3})`;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.beginPath();
        ctx.fillStyle = `hsla(${nodes[i].hue}, 70%, 60%, 0.55)`;
        ctx.arc(nodes[i].x, nodes[i].y, nodes[i].r + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      window.addEventListener("resize", resize);
    }

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onTouch);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={`tech-bg tech-bg--particles pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden
      data-active="0"
    >
      <div className="tech-bg__base" />
      <div className="tech-bg__orb tech-bg__orb--a" />
      <div className="tech-bg__orb tech-bg__orb--b" />
      <div className="tech-bg__orb tech-bg__orb--c" />
      <div className="tech-bg__grid" />
      <canvas ref={canvasRef} className="tech-bg__canvas" />
      <div ref={glowRef} className="tech-bg__cursor-glow" />
      <div className="tech-bg__vignette" />
    </div>
  );
}
