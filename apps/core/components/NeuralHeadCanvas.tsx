"use client";

import { useEffect, useRef } from "react";

export type NeuralVisualState = "idle" | "listening" | "thinking" | "speaking";

export interface NeuralTelemetryRef {
  neuralState: NeuralVisualState;
  level: number;
  jawOpen: number;
  mouthRound: number;
}

interface NeuralHeadCanvasProps {
  telemetryRef: React.MutableRefObject<NeuralTelemetryRef>;
  reducedMotion: boolean;
  onError?: (msg: string) => void;
}

const POINTS_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute float aGroup;
  attribute float aBrightness;
  attribute float aSeed;

  uniform mat4 uProjection;
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uLevel;
  uniform float uMouthOpen;
  uniform float uMouthRound;
  uniform float uBlink;
  uniform float uSquint;
  uniform float uThinking;
  uniform float uSpeaking;
  uniform vec2 uEyeLook;

  varying float vBrightness;
  varying float vGroup;
  varying float vDepth;
  varying float vPulse;

  void main() {
    vec3 pos = position;
    float grp = aGroup;
    float bri = aBrightness;
    float pulse = 0.0;

    float breath = sin(uTime * 1.35) * 0.006;
    pos.y += breath * smoothstep(-0.85, 0.25, pos.y);
    float shimmer = 0.90 + 0.10 * sin(uTime * 2.4 + aSeed * 62.83);

    float mouthY = -0.4826;

    // Upper lip arch (group 6): lifts upward & curls slightly forward on spoken syllables
    if (grp > 5.5) {
      float lipW = 1.0 - smoothstep(0.03, 0.26, abs(pos.x));
      pos.y += uMouthOpen * 0.044 * lipW;
      pos.z += uMouthOpen * 0.016 * lipW;
      pos.x *= 1.0 - uMouthRound * 0.095 * lipW;
      bri *= 1.0 + uMouthOpen * 0.18 * lipW;
      pulse += lipW * uMouthOpen * 0.35;
    }

    // Lower lip + jaw + chin (group 2): drops cleanly down to part lips open
    if (grp > 1.5 && grp < 2.5) {
      float latW = 1.0 - smoothstep(0.08, 0.44, abs(pos.x));
      float isLowerLip = 1.0 - smoothstep(0.0, 0.14, max(0.0, mouthY - pos.y));
      float dropDist = mix(0.072, 0.108, isLowerLip);
      pos.y -= uMouthOpen * dropDist * latW;
      pos.z -= uMouthOpen * mix(0.030, 0.012, isLowerLip) * latW;
      pos.x *= 1.0 - uMouthRound * 0.085 * isLowerLip * latW;
      bri *= 1.0 + uMouthOpen * 0.16 * isLowerLip * latW;
      pulse += isLowerLip * uMouthOpen * 0.28;
    }

    // Optical eye irises (group 3): cursor gaze tracking + blink + squint
    if (grp > 2.5 && grp < 3.5) {
      float eyeCenterY = 0.0552;
      float closeAmt = clamp(uBlink + uSquint * (1.0 - uBlink), 0.0, 0.94);
      pos.x += uEyeLook.x * 0.020;
      pos.y = eyeCenterY + (pos.y - eyeCenterY) * (1.0 - closeAmt * 0.92) + uEyeLook.y * 0.011;
      bri *= (0.98 + uLevel * 0.28) * (1.0 - closeAmt * 0.72);
      pulse += 0.40 + uThinking * 0.35;
    }

    // Cranial inner neural cortex nodes (group 4)
    if (grp > 3.5 && grp < 4.5) {
      float brainWave = sin(pos.x * 9.0 + pos.y * 7.5 - uTime * (3.6 + uThinking * 4.2) + aSeed * 12.0) * 0.5 + 0.5;
      float fire = pow(clamp(brainWave, 0.0, 1.0), 3.2);
      bri *= 0.36 + fire * (0.48 + uThinking * 1.15 + uSpeaking * 0.45);
      pulse += fire * (0.42 + uThinking * 0.65);
    }

    // Ambient dust motes around floating head (group 5)
    if (grp > 4.5 && grp < 5.5) {
      pos.y += mod(uTime * 0.028 + aSeed * 2.0, 1.6) * 0.14 - 0.10;
      pos.x += sin(uTime * 0.7 + aSeed * 31.4) * 0.018;
      bri *= 0.45 + 0.28 * sin(uTime * 1.5 + aSeed * 40.0);
    }

    // Gentle vertical thinking scan wave
    if (uThinking > 0.01 && grp < 4.5) {
      float scanY = sin(uTime * 2.5) * 0.80;
      float ringD = (pos.y - scanY) * 5.2;
      float band = exp(-(ringD * ringD));
      pulse += band * uThinking * 0.55;
      bri *= 1.0 + band * uThinking * 0.52;
    }

    vec4 worldPos = uModel * vec4(pos, 1.0);
    vec4 mvPos = uView * worldPos;
    float dist = max(0.9, -mvPos.z);

    float baseSize = 3.05;
    if (grp > 0.5 && grp < 1.5) baseSize = 3.55;
    else if (grp > 1.5 && grp < 2.5) baseSize = 3.85;
    else if (grp > 5.5) baseSize = 4.0;
    else if (grp > 2.5 && grp < 3.5) baseSize = 4.25;
    else if (grp > 3.5 && grp < 4.5) baseSize = 4.35 + pulse * 1.8;
    else if (grp > 4.5 && grp < 5.5) baseSize = 2.5;

    gl_PointSize = clamp((baseSize + bri * 1.55 + uLevel * 0.60) * uPixelRatio * (2.6 / dist), 1.35, 7.8);
    gl_Position = uProjection * mvPos;

    vDepth = smoothstep(-0.55, 0.52, worldPos.z);
    vBrightness = bri * shimmer;
    vGroup = grp;
    vPulse = clamp(pulse, 0.0, 1.0);
  }
`;

const POINTS_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform vec3 uPrimaryColor;
  uniform vec3 uCoreColor;
  uniform float uLevel;

  varying float vBrightness;
  varying float vGroup;
  varying float vDepth;
  varying float vPulse;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv);
    if (r > 0.5) discard;

    float r2 = r * r;
    float pin = exp(-r2 * 16.5);
    float halo = exp(-r2 * 5.8) * 0.30;
    float alpha = (pin + halo) * vBrightness * 0.80 * mix(0.32, 1.0, vDepth);

    vec3 col = mix(uPrimaryColor * 0.84, uCoreColor, clamp(vBrightness * 0.66 + vPulse * 0.35, 0.0, 1.0));
    if (vGroup > 2.5 && vGroup < 3.5) {
      col = mix(col, vec3(1.0, 0.94, 0.84), 0.45);
      alpha *= 1.12;
    } else if (vGroup > 4.5 && vGroup < 5.5) {
      alpha *= 0.45;
    }

    gl_FragColor = vec4(col * (0.94 + uLevel * 0.14), clamp(alpha, 0.0, 0.92));
  }
`;

const LINES_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute float aSeed;

  uniform mat4 uProjection;
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform float uTime;
  uniform float uThinking;
  uniform float uSpeaking;

  varying float vAlpha;
  varying float vPulse;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 1.35) * 0.006 * smoothstep(-0.85, 0.25, pos.y);
    float wave = sin(pos.x * 7.5 + pos.y * 6.0 - uTime * (2.4 + uThinking * 4.2) + aSeed * 18.8) * 0.5 + 0.5;
    float p = pow(clamp(wave, 0.0, 1.0), 4.0);
    vPulse = p;
    vAlpha = 0.042 + p * (0.088 + uThinking * 0.20 + uSpeaking * 0.10);
    gl_Position = uProjection * uView * uModel * vec4(pos, 1.0);
  }
`;

const LINES_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform vec3 uPrimaryColor;
  uniform vec3 uCoreColor;
  varying float vAlpha;
  varying float vPulse;

  void main() {
    vec3 col = mix(uPrimaryColor, uCoreColor, vPulse);
    gl_FragColor = vec4(col, vAlpha);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Falha ao criar shader WebGL.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Erro desconhecido de shader";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function linkProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error("Falha ao criar programa WebGL.");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "Erro desconhecido ao linkar shader";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

function makePerspective(fovDeg: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function makeTranslation(x: number, y: number, z: number): Float32Array {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    x, y, z, 1,
  ]);
}

function makeRotationXYAndTranslate(rx: number, ry: number, tx: number, ty: number, tz: number): Float32Array {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  // T * Rx * Ry (column-major)
  return new Float32Array([
    cy, sx * sy, -cx * sy, 0,
    0, cx, sx, 0,
    sy, -sx * cy, cx * cy, 0,
    tx, ty, tz, 1,
  ]);
}

const COLOR_BASE: [number, number, number] = [1.0, 0.604, 0.388]; // #ff9a63
const COLOR_THINK: [number, number, number] = [0.984, 0.749, 0.141]; // #fbbf24
const COLOR_SPEAK: [number, number, number] = [1.0, 0.667, 0.431]; // #ffaa6e
const COLOR_GOLD: [number, number, number] = [1.0, 0.824, 0.557]; // #ffd28e

export function NeuralHeadCanvas({ telemetryRef, reducedMotion, onError }: NeuralHeadCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });

    if (!gl) {
      onErrorRef.current?.("WebGL indisponível neste navegador.");
      return;
    }

    let disposed = false;
    let rafId = 0;
    let pointCount = 0;
    let lineVertexCount = 0;

    let ptProgram: WebGLProgram | null = null;
    let lnProgram: WebGLProgram | null = null;
    let ptBuffer: WebGLBuffer | null = null;
    let lnBuffer: WebGLBuffer | null = null;

    const ptr = { x: 0, y: 0 };
    const orbit = { dragging: false, startX: 0, startY: 0, targetYaw: 0, targetPitch: 0, curYaw: 0, curPitch: 0 };
    const eyeState = {
      lookX: 0,
      lookY: 0,
      sacX: 0,
      sacY: 0,
      nextSac: performance.now() + 1400,
      blinkStart: 0,
      blinkDur: 165,
      nextBlink: performance.now() + 3000,
      squint: 0,
      thinking: 0,
      speaking: 0,
      lastState: "idle" as NeuralVisualState,
    };
    const primary: [number, number, number] = [...COLOR_BASE];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let projMatrix = makePerspective(34, 16 / 10, 0.1, 20);
    const viewMatrix = makeTranslation(0, 0, -2.95);

    const handleGlobalMove = (e: PointerEvent) => {
      ptr.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      ptr.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      if (!orbit.dragging) return;
      const dx = e.clientX - orbit.startX;
      const dy = e.clientY - orbit.startY;
      orbit.startX = e.clientX;
      orbit.startY = e.clientY;
      orbit.targetYaw = Math.max(-1.25, Math.min(1.25, orbit.targetYaw + dx * 0.0075));
      orbit.targetPitch = Math.max(-0.42, Math.min(0.42, orbit.targetPitch + dy * 0.0055));
    };

    const handlePointerDown = (e: PointerEvent) => {
      orbit.dragging = true;
      orbit.startX = e.clientX;
      orbit.startY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const endDrag = () => {
      orbit.dragging = false;
    };

    window.addEventListener("pointermove", handleGlobalMove);
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    const resize = () => {
      const parent = canvas.parentElement;
      const cssW = Math.max(1, parent?.clientWidth ?? 640);
      const cssH = Math.max(1, parent?.clientHeight ?? 360);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      projMatrix = makePerspective(34, cssW / cssH, 0.1, 20);
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    resize();

    try {
      ptProgram = linkProgram(gl, POINTS_VERT, POINTS_FRAG);
      lnProgram = linkProgram(gl, LINES_VERT, LINES_FRAG);
    } catch (err) {
      onErrorRef.current?.(`Erro de shader WebGL: ${err instanceof Error ? err.message : "falha"}`);
      return () => {
        ro.disconnect();
        window.removeEventListener("pointermove", handleGlobalMove);
        canvas.removeEventListener("pointerdown", handlePointerDown);
        window.removeEventListener("pointerup", endDrag);
        window.removeEventListener("pointercancel", endDrag);
      };
    }

    const ptLoc = {
      pos: gl.getAttribLocation(ptProgram, "position"),
      grp: gl.getAttribLocation(ptProgram, "aGroup"),
      bri: gl.getAttribLocation(ptProgram, "aBrightness"),
      seed: gl.getAttribLocation(ptProgram, "aSeed"),
      uProjection: gl.getUniformLocation(ptProgram, "uProjection"),
      uModel: gl.getUniformLocation(ptProgram, "uModel"),
      uView: gl.getUniformLocation(ptProgram, "uView"),
      uTime: gl.getUniformLocation(ptProgram, "uTime"),
      uPixelRatio: gl.getUniformLocation(ptProgram, "uPixelRatio"),
      uLevel: gl.getUniformLocation(ptProgram, "uLevel"),
      uMouthOpen: gl.getUniformLocation(ptProgram, "uMouthOpen"),
      uMouthRound: gl.getUniformLocation(ptProgram, "uMouthRound"),
      uBlink: gl.getUniformLocation(ptProgram, "uBlink"),
      uSquint: gl.getUniformLocation(ptProgram, "uSquint"),
      uThinking: gl.getUniformLocation(ptProgram, "uThinking"),
      uSpeaking: gl.getUniformLocation(ptProgram, "uSpeaking"),
      uEyeLook: gl.getUniformLocation(ptProgram, "uEyeLook"),
      uPrimaryColor: gl.getUniformLocation(ptProgram, "uPrimaryColor"),
      uCoreColor: gl.getUniformLocation(ptProgram, "uCoreColor"),
    };

    const lnLoc = {
      pos: gl.getAttribLocation(lnProgram, "position"),
      seed: gl.getAttribLocation(lnProgram, "aSeed"),
      uProjection: gl.getUniformLocation(lnProgram, "uProjection"),
      uModel: gl.getUniformLocation(lnProgram, "uModel"),
      uView: gl.getUniformLocation(lnProgram, "uView"),
      uTime: gl.getUniformLocation(lnProgram, "uTime"),
      uThinking: gl.getUniformLocation(lnProgram, "uThinking"),
      uSpeaking: gl.getUniformLocation(lnProgram, "uSpeaking"),
      uPrimaryColor: gl.getUniformLocation(lnProgram, "uPrimaryColor"),
      uCoreColor: gl.getUniformLocation(lnProgram, "uCoreColor"),
    };

    fetch("/neural_head.bin", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar neural_head.bin`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (disposed || !gl) return;
        const header = new Uint32Array(buf, 0, 2);
        pointCount = header[0];
        lineVertexCount = header[1];
        const ptData = new Float32Array(buf, 8, pointCount * 6);
        const lineOffset = 8 + pointCount * 6 * 4;
        const lnData = new Float32Array(buf, lineOffset, lineVertexCount * 4);

        ptBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, ptBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, ptData, gl.STATIC_DRAW);

        if (lineVertexCount > 0) {
          lnBuffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, lnBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, lnData, gl.STATIC_DRAW);
        }
      })
      .catch((err) => {
        if (!disposed) {
          onErrorRef.current?.(
            `Falha ao carregar o rosto neural: ${err instanceof Error ? err.message : "erro"}`
          );
        }
      });

    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.disable(gl.DEPTH_TEST);

    let last = performance.now();
    const render = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const t = telemetryRef.current;
      if (t.neuralState !== eyeState.lastState) {
        if (t.neuralState === "speaking" || t.neuralState === "thinking") {
          eyeState.blinkStart = now;
          eyeState.blinkDur = 140;
          eyeState.nextBlink = now + 2600 + Math.random() * 2400;
        }
        eyeState.lastState = t.neuralState;
      }

      if (!orbit.dragging) {
        orbit.targetYaw *= Math.pow(0.28, dt);
        orbit.targetPitch *= Math.pow(0.28, dt);
      }
      const idleYaw = reducedMotion ? 0 : ptr.x * 0.30 + Math.sin(now * 0.00055) * 0.10;
      const idlePitch = reducedMotion ? 0 : ptr.y * 0.12 + Math.cos(now * 0.0004) * 0.03;
      orbit.curYaw += (orbit.targetYaw + idleYaw - orbit.curYaw) * Math.min(1, dt * 5.0);
      orbit.curPitch += (orbit.targetPitch + idlePitch - orbit.curPitch) * Math.min(1, dt * 5.0);
      const bobY = -0.02 + (reducedMotion ? 0 : Math.sin(now * 0.0014) * 0.022);
      const modelMatrix = makeRotationXYAndTranslate(orbit.curPitch, orbit.curYaw, 0, bobY, 0);

      if (!reducedMotion && now >= eyeState.nextSac) {
        eyeState.sacX = (Math.random() - 0.5) * 0.36;
        eyeState.sacY = (Math.random() - 0.5) * 0.22;
        eyeState.nextSac = now + 1200 + Math.random() * 2100;
      }
      const dLookX = reducedMotion ? 0 : Math.max(-1, Math.min(1, ptr.x * 0.85 + eyeState.sacX * 0.4));
      const dLookY = reducedMotion ? 0 : Math.max(-1, Math.min(1, -ptr.y * 0.72 + eyeState.sacY * 0.4));
      eyeState.lookX += (dLookX - eyeState.lookX) * Math.min(1, dt * 11);
      eyeState.lookY += (dLookY - eyeState.lookY) * Math.min(1, dt * 11);

      let blinkVal = 0;
      if (!reducedMotion) {
        if (now >= eyeState.nextBlink) {
          eyeState.blinkStart = now;
          eyeState.blinkDur = 155 + Math.random() * 45;
          eyeState.nextBlink = now + 2900 + Math.random() * 2600;
        }
        const elapsed = now - eyeState.blinkStart;
        if (elapsed >= 0 && elapsed < eyeState.blinkDur) {
          blinkVal = Math.pow(Math.sin((elapsed / eyeState.blinkDur) * Math.PI), 0.75);
        }
      }

      const targetSquint = t.neuralState === "thinking" ? 0.28 : t.neuralState === "speaking" ? 0.12 + t.jawOpen * 0.1 : 0;
      eyeState.squint += (targetSquint - eyeState.squint) * Math.min(1, dt * 7);
      eyeState.thinking += ((t.neuralState === "thinking" ? 1 : 0) - eyeState.thinking) * Math.min(1, dt * 6);
      eyeState.speaking += ((t.neuralState === "speaking" ? 1 : 0) - eyeState.speaking) * Math.min(1, dt * 8);

      const targetCol = t.neuralState === "thinking" ? COLOR_THINK : t.neuralState === "speaking" ? COLOR_SPEAK : COLOR_BASE;
      const lerpAmt = Math.min(1, dt * 6);
      primary[0] += (targetCol[0] - primary[0]) * lerpAmt;
      primary[1] += (targetCol[1] - primary[1]) * lerpAmt;
      primary[2] += (targetCol[2] - primary[2]) * lerpAmt;

      gl.clear(gl.COLOR_BUFFER_BIT);
      const timeSec = now * 0.001;

      if (ptProgram && ptBuffer && pointCount > 0) {
        gl.useProgram(ptProgram);
        gl.bindBuffer(gl.ARRAY_BUFFER, ptBuffer);
        gl.enableVertexAttribArray(ptLoc.pos);
        gl.vertexAttribPointer(ptLoc.pos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(ptLoc.grp);
        gl.vertexAttribPointer(ptLoc.grp, 1, gl.FLOAT, false, 24, 12);
        gl.enableVertexAttribArray(ptLoc.bri);
        gl.vertexAttribPointer(ptLoc.bri, 1, gl.FLOAT, false, 24, 16);
        gl.enableVertexAttribArray(ptLoc.seed);
        gl.vertexAttribPointer(ptLoc.seed, 1, gl.FLOAT, false, 24, 20);

        gl.uniformMatrix4fv(ptLoc.uProjection, false, projMatrix);
        gl.uniformMatrix4fv(ptLoc.uModel, false, modelMatrix);
        gl.uniformMatrix4fv(ptLoc.uView, false, viewMatrix);
        gl.uniform1f(ptLoc.uTime, timeSec);
        gl.uniform1f(ptLoc.uPixelRatio, dpr);
        gl.uniform1f(ptLoc.uLevel, t.level);
        gl.uniform1f(ptLoc.uMouthOpen, reducedMotion ? 0 : t.jawOpen);
        gl.uniform1f(ptLoc.uMouthRound, reducedMotion ? 0 : t.mouthRound);
        gl.uniform1f(ptLoc.uBlink, blinkVal);
        gl.uniform1f(ptLoc.uSquint, eyeState.squint);
        gl.uniform1f(ptLoc.uThinking, eyeState.thinking);
        gl.uniform1f(ptLoc.uSpeaking, eyeState.speaking);
        gl.uniform2f(ptLoc.uEyeLook, eyeState.lookX, eyeState.lookY);
        gl.uniform3f(ptLoc.uPrimaryColor, primary[0], primary[1], primary[2]);
        gl.uniform3f(ptLoc.uCoreColor, COLOR_GOLD[0], COLOR_GOLD[1], COLOR_GOLD[2]);
        gl.drawArrays(gl.POINTS, 0, pointCount);

        gl.disableVertexAttribArray(ptLoc.pos);
        gl.disableVertexAttribArray(ptLoc.grp);
        gl.disableVertexAttribArray(ptLoc.bri);
        gl.disableVertexAttribArray(ptLoc.seed);
      }

      if (lnProgram && lnBuffer && lineVertexCount > 0) {
        gl.useProgram(lnProgram);
        gl.bindBuffer(gl.ARRAY_BUFFER, lnBuffer);
        gl.enableVertexAttribArray(lnLoc.pos);
        gl.vertexAttribPointer(lnLoc.pos, 3, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(lnLoc.seed);
        gl.vertexAttribPointer(lnLoc.seed, 1, gl.FLOAT, false, 16, 12);

        gl.uniformMatrix4fv(lnLoc.uProjection, false, projMatrix);
        gl.uniformMatrix4fv(lnLoc.uModel, false, modelMatrix);
        gl.uniformMatrix4fv(lnLoc.uView, false, viewMatrix);
        gl.uniform1f(lnLoc.uTime, timeSec);
        gl.uniform1f(lnLoc.uThinking, eyeState.thinking);
        gl.uniform1f(lnLoc.uSpeaking, eyeState.speaking);
        gl.uniform3f(lnLoc.uPrimaryColor, primary[0], primary[1], primary[2]);
        gl.uniform3f(lnLoc.uCoreColor, COLOR_GOLD[0], COLOR_GOLD[1], COLOR_GOLD[2]);
        gl.drawArrays(gl.LINES, 0, lineVertexCount);

        gl.disableVertexAttribArray(lnLoc.pos);
        gl.disableVertexAttribArray(lnLoc.seed);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("pointermove", handleGlobalMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      if (ptBuffer) gl.deleteBuffer(ptBuffer);
      if (lnBuffer) gl.deleteBuffer(lnBuffer);
      if (ptProgram) gl.deleteProgram(ptProgram);
      if (lnProgram) gl.deleteProgram(lnProgram);
    };
  }, [reducedMotion, telemetryRef]);

  return (
    <canvas
      ref={canvasRef}
      className="neural-canvas"
      aria-label="Aegis — rosto neural 3D masculino em partículas estilo Jarvis responsivo à voz"
    />
  );
}
