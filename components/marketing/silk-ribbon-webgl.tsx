"use client";

import React, { useEffect, useRef, useState } from "react";

interface SilkRibbonWebGLProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  row1Ref?: React.RefObject<HTMLDivElement | null>;
  row2Ref?: React.RefObject<HTMLDivElement | null>;
  row3Ref?: React.RefObject<HTMLDivElement | null>;
}

const CFG = {
  waveAmp: 0.011,
  waveTurns: 11,
  revealStart: 0.42,
  revealEndAt: 0.72,
  scrub: 1.2,
};

const VS = `attribute vec2 a; varying vec2 v;
void main(){ v = vec2(a.x+1.0, 1.0-a.y)*0.5; gl_Position = vec4(a,0.0,1.0); }`;

const FS = `precision mediump float;
varying vec2 v; uniform sampler2D tex; uniform float phase, amp, reveal;
void main(){
  float edge = smoothstep(0.0,0.1,v.y) * smoothstep(1.0,0.9,v.y);
  vec2 w = vec2(sin(v.y*10.0 + phase) + 0.4*sin(v.y*23.0 - phase*1.6),
                sin(v.x*8.0 + phase*1.25) * edge);
  vec4 c = texture2D(tex, v + w*amp);
  c.rgb += c.a * 0.045 * sin(v.x*9.0 + v.y*13.0 - phase*1.8);
  float y = v.y + 0.035*sin(v.x*7.0 + phase);
  gl_FragColor = c * (1.0 - smoothstep(reveal-0.16, reveal, y));
}`;

function hasStickyBlockingAncestor(el: HTMLElement | null): boolean {
  let cur = el?.parentElement ?? null;
  while (cur && cur !== document.documentElement) {
    const cs = window.getComputedStyle(cur);
    const ox = cs.overflowX;
    const oy = cs.overflowY;
    if (
      ox === "hidden" || ox === "auto" || ox === "scroll" ||
      oy === "hidden" || oy === "auto" || oy === "scroll"
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

export function SilkRibbonWebGL({ sectionRef }: SilkRibbonWebGLProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackMidRef = useRef<HTMLImageElement | null>(null);
  const [noWebGL, setNoWebGL] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const outerWrap = outerRef.current;
    const stickyWrap = stickyRef.current;
    const canvas = canvasRef.current;
    if (!section || !outerWrap || !stickyWrap) return;

    const mqMobile = window.matchMedia("(max-width: 760px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let still = mqReduced.matches;
    let mobile = mqMobile.matches;
    setIsMobile(mobile);

    let manualPin = hasStickyBlockingAncestor(stickyWrap);
    const applyPinMode = () => {
      if (manualPin) {
        stickyWrap.style.position = "absolute";
        stickyWrap.style.top = "0px";
        stickyWrap.style.left = "0px";
      } else {
        stickyWrap.style.position = "sticky";
        stickyWrap.style.top = "0px";
        stickyWrap.style.left = "";
        stickyWrap.style.transform = "";
      }
    };
    applyPinMode();

    let gl: WebGLRenderingContext | null = null;
    let prog: WebGLProgram | null = null;
    let vbo: WebGLBuffer | null = null;
    let tex: WebGLTexture | null = null;
    let uPhase: WebGLUniformLocation | null = null;
    let uAmp: WebGLUniformLocation | null = null;
    let uReveal: WebGLUniformLocation | null = null;
    let glReady = false;
    let disposed = false;
    let loadToken = 0;

    const state = { p: 0, targetP: 0 };

    const getScrollProgress = () => {
      const sRect = section.getBoundingClientRect();
      const oRect = outerWrap.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const sectionScrollable = Math.max(1, sRect.height - vh);
      if (manualPin) {
        const outerScrollable = Math.max(1, oRect.height - vh);
        const pinnedY = Math.max(0, Math.min(outerScrollable, -oRect.top));
        stickyWrap.style.transform = `translate3d(0, ${pinnedY}px, 0)`;
      }
      return Math.max(0, Math.min(1, -sRect.top / sectionScrollable));
    };

    const applyParallax = (p: number) => {
      const backEl = backRef.current;
      const midEl = noWebGL ? fallbackMidRef.current : canvasRef.current;

      if (still) {
        if (backEl) backEl.style.transform = "translate3d(0%, 0%, 0) scale(1.07)";
        if (midEl) midEl.style.transform = "translate3d(0, 0%, 0)";
        return;
      }

      if (backEl) {
        const bx = 3 - 4 * p;
        const by = 2 - 3 * p;
        const bs = 1.05 + 0.05 * p;
        backEl.style.transform = `translate3d(${bx.toFixed(3)}%, ${by.toFixed(3)}%, 0) scale(${bs.toFixed(4)})`;
      }
      if (midEl) {
        const my = 2.5 - 5 * p;
        midEl.style.transform = `translate3d(0, ${my.toFixed(3)}%, 0)`;
      }
    };

    const drawGL = () => {
      if (!gl || !glReady || disposed) return;
      const t = Math.min(state.p / CFG.revealEndAt, 1);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uPhase, state.p * CFG.waveTurns);
      gl.uniform1f(uAmp, still ? 0 : CFG.waveAmp);
      gl.uniform1f(uReveal, still ? 2 : CFG.revealStart + t * (1.25 - CFG.revealStart));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const resize = () => {
      if (disposed) return;
      manualPin = hasStickyBlockingAncestor(stickyWrap);
      applyPinMode();
      if (canvas && gl) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
      }
      state.targetP = getScrollProgress();
      if (still) state.p = state.targetP;
      applyParallax(state.p);
      drawGL();
    };

    const initGLProgram = () => {
      if (!gl || prog) return Boolean(prog);
      const p = gl.createProgram();
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!p || !vs || !fs) return false;

      gl.shaderSource(vs, VS);
      gl.compileShader(vs);
      gl.shaderSource(fs, FS);
      gl.compileShader(fs);
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        gl.deleteProgram(p);
        return false;
      }

      prog = p;
      gl.useProgram(prog);

      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );
      const a = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      uPhase = gl.getUniformLocation(prog, "phase");
      uAmp = gl.getUniformLocation(prog, "amp");
      uReveal = gl.getUniformLocation(prog, "reveal");
      return true;
    };

    const loadRibbonTexture = (useMobileAsset: boolean) => {
      if (!gl || disposed) return;
      const myToken = ++loadToken;
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (disposed || !gl || myToken !== loadToken) return;
        if (!initGLProgram() || !tex) {
          setNoWebGL(true);
          return;
        }
        gl.useProgram(prog);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        glReady = true;
        resize();
      };
      img.onerror = () => {
        if (!disposed && myToken === loadToken) setNoWebGL(true);
      };
      img.src = useMobileAsset ? "/marketing/ribbon-mobile.webp" : "/marketing/ribbon-main.webp";
    };

    if (canvas && !noWebGL) {
      try {
        gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true });
      } catch {
        gl = null;
      }

      if (!gl) {
        setNoWebGL(true);
      } else {
        loadRibbonTexture(mobile);
      }
    }

    let rafId = 0;
    let lastTs = 0;

    const step = (ts: number) => {
      rafId = 0;
      if (disposed) return;

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;

      state.targetP = getScrollProgress();

      if (still) {
        state.p = state.targetP;
        applyParallax(state.p);
        drawGL();
        return;
      }

      const k = 1 - Math.exp((-dt * 4.2) / CFG.scrub);
      const diff = state.targetP - state.p;
      if (Math.abs(diff) < 0.00035) {
        state.p = state.targetP;
      } else {
        state.p += diff * k;
      }

      applyParallax(state.p);
      drawGL();

      if (Math.abs(state.targetP - state.p) >= 0.00035) {
        rafId = window.requestAnimationFrame(step);
      } else {
        lastTs = 0;
      }
    };

    const schedule = () => {
      if (disposed) return;
      state.targetP = getScrollProgress();
      if (!rafId) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onMobileChange = (e: MediaQueryListEvent) => {
      mobile = e.matches;
      setIsMobile(mobile);
      if (gl) {
        loadRibbonTexture(mobile);
      } else {
        resize();
      }
    };

    const onReducedChange = (e: MediaQueryListEvent) => {
      still = e.matches;
      resize();
    };

    state.targetP = getScrollProgress();
    state.p = state.targetP;
    applyParallax(state.p);

    const ro = new ResizeObserver(() => resize());
    ro.observe(section);
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    mqMobile.addEventListener?.("change", onMobileChange);
    mqReduced.addEventListener?.("change", onReducedChange);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule);
      mqMobile.removeEventListener?.("change", onMobileChange);
      mqReduced.removeEventListener?.("change", onReducedChange);
      if (gl) {
        if (tex) gl.deleteTexture(tex);
        if (vbo) gl.deleteBuffer(vbo);
        if (prog) gl.deleteProgram(prog);
      }
    };
  }, [sectionRef, noWebGL]);

  return (
    <div
      ref={outerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -bottom-44 md:-bottom-40 z-0 overflow-x-clip"
    >
      <div ref={stickyRef} className="sticky top-0 h-screen w-full overflow-visible">
        <div className="fnv-ribbon-stage">
          {/* Layer 1: Soft background shadow parallax (desktop only) */}
          <img
            ref={backRef}
            src="/marketing/ribbon-back.webp"
            alt=""
            className="fnv-ribbon-back absolute inset-0 h-full w-full origin-center opacity-40 will-change-transform"
          />

          {/* Layer 2: Main WebGL ribbon (desktop: ribbon-main.webp, mobile <=760px: ribbon-mobile.webp) */}
          {noWebGL ? (
            <img
              ref={fallbackMidRef}
              src={isMobile ? "/marketing/ribbon-mobile.webp" : "/marketing/ribbon-main.webp"}
              alt=""
              className="absolute inset-0 h-full w-full will-change-transform"
            />
          ) : (
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full will-change-transform"
            />
          )}
        </div>
      </div>
    </div>
  );
}