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

const MASK_SIZE = 1.95;
const MASK_OFFSET_Y = -0.02;
const JAW_PIVOT_LOCAL_Y = -0.24375;
const DEPTH_SCALE = 0.42;
const DEPTH_SAMPLE_RES = 256;

const COLOR_ORANGE: [number, number, number] = [1.0, 0.471, 0.22]; // #ff7838
const COLOR_AMBER: [number, number, number] = [0.984, 0.749, 0.141]; // #fbbf24
const COLOR_SPEAK: [number, number, number] = [1.0, 0.588, 0.353]; // #ff965a

const EMBER_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute vec2 aUv;
  uniform mat4 uProjection;
  uniform mat4 uModelView;
  varying vec2 vUv;

  void main() {
    vUv = aUv;
    gl_Position = uProjection * uModelView * vec4(position, 1.0);
  }
`;

const EMBER_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform float uTime;
  uniform float uMouthOpen;
  uniform float uLevel;
  uniform vec3 uGlowColor;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 p = (vUv - vec2(0.5, 0.56)) * vec2(2.05, 2.35);
    float dist = length(p);
    float oval = smoothstep(1.0, 0.14, dist);
    if (oval <= 0.005) discard;

    float bands = sin(vUv.x * 22.0 + uTime * 9.0) * 0.12 + sin(vUv.y * 18.0 - uTime * 11.0) * 0.12;
    float core = smoothstep(0.95, 0.05, dist + bands * 0.25);
    vec3 glowLin = pow(max(uGlowColor, vec3(0.0)), vec3(2.2));
    vec3 deepEmber = vec3(0.32, 0.025, 0.002);
    vec3 hotCore = mix(glowLin, vec3(1.0, 0.42, 0.04), core * 0.55);
    vec3 col = mix(deepEmber, hotCore, core);

    float intensity = (0.18 + uMouthOpen * 1.15 + uLevel * 0.25) * oval;
    vec3 mapped = pow(acesFilm(col * intensity * 1.04), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mapped, oval * (0.32 + uMouthOpen * 0.68));
  }
`;

const MASK_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute vec2 aUv;
  attribute vec3 aNormal;
  attribute float aDepth;

  uniform mat4 uProjection;
  uniform mat4 uModelView;

  varying vec2 vUv;
  varying float vDepth;
  varying vec3 vNormalView;

  void main() {
    vUv = aUv;
    vDepth = aDepth;
    vNormalView = normalize(mat3(uModelView) * aNormal);
    gl_Position = uProjection * uModelView * vec4(position, 1.0);
  }
`;

const MASK_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform sampler2D uMap;
  uniform sampler2D uEyes;
  uniform sampler2D uEmissive;
  uniform float uTime;
  uniform float uLevel;
  uniform float uGlowPower;
  uniform float uMouthOpen;
  uniform float uScanPhase;
  uniform float uBlink;
  uniform float uSquint;
  uniform vec2 uEyeLook;
  uniform vec3 uGlowColor;
  uniform vec3 uLightDir;
  uniform float uIsJaw;

  varying vec2 vUv;
  varying float vDepth;
  varying vec3 vNormalView;

  // Pixel-calibrated eye socket centers & half-extents for prev_mempo_backup (1024x1024)
  const vec2 LEFT_EYE_C = vec2(0.3638, 0.5631);
  const vec2 RIGHT_EYE_C = vec2(0.6353, 0.5632);
  const vec2 EYE_HALF = vec2(0.0545, 0.0229);

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.04) discard;

    // Decode sRGB texture & glow tint to linear color space
    vec3 col = pow(max(tex.rgb, vec3(0.0)), vec3(2.2));
    vec3 glowLin = pow(max(uGlowColor, vec3(0.0)), vec3(2.2));
    vec3 nView = normalize(vNormalView);

    // Brushed Damascus steel specular sheen shifting with cursor tilt (kept rich & dark)
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(uLightDir + viewDir);
    float spec = pow(max(dot(nView, halfVec), 0.0), 48.0);
    float rim = pow(1.0 - max(dot(nView, viewDir), 0.0), 3.4);
    col += vec3(1.0, 0.85, 0.68) * spec * 0.05 * tex.a;
    col += glowLin * rim * (0.05 + uLevel * 0.14) * vDepth;

    if (uIsJaw > 0.5) {
      // Lower mandible: fiery bounce light on lower teeth & inner lip only when jaw opens
      float lipZone = smoothstep(0.24, 0.34, vUv.y) * smoothstep(0.20, 0.04, abs(vUv.x - 0.5));
      col += glowLin * lipZone * (0.03 + uMouthOpen * 0.36);
      float em = texture2D(uEmissive, vUv).r;
      col += glowLin * em * (0.18 + uMouthOpen * 0.52);
    } else {
      // Upper mask: cheek vents & upper mouth glow
      float em = texture2D(uEmissive, vUv).r;
      float eyeMask = texture2D(uEyes, vUv).r;
      float nonEyeEm = max(0.0, em - eyeMask * 0.95);
      float isMouthUpper = smoothstep(0.42, 0.34, vUv.y);
      float ventBoost = mix(uGlowPower * 0.42, uGlowPower * 0.34 + uMouthOpen * 0.95, isMouthUpper);
      col += glowLin * nonEyeEm * ventBoost;

      // Articulated eyes: gaze-tracking iris/pupil + dark forged-steel eyelid blink & squint
      if (eyeMask > 0.02) {
        vec2 eyeC = (vUv.x < 0.5) ? LEFT_EYE_C : RIGHT_EYE_C;
        vec2 local = (vUv - eyeC) / EYE_HALF;
        float tilt = (vUv.x < 0.5) ? -0.18 : 0.18;
        float ct = cos(tilt);
        float st = sin(tilt);
        vec2 rotLocal = vec2(local.x * ct - local.y * st, local.x * st + local.y * ct);

        vec2 shifted = rotLocal - uEyeLook * vec2(0.56, 0.42);
        vec2 irisCoord = vec2(shifted.x * 1.55, shifted.y * 0.72);
        float dIris = length(irisCoord);

        float socketShade = smoothstep(1.18, 0.25, abs(rotLocal.x)) * 0.35 + 0.65;
        vec3 sclera = mix(vec3(0.18, 0.02, 0.002), glowLin * 0.85, socketShade);

        float irisRing = smoothstep(0.58, 0.24, dIris);
        float irisBright = exp(-pow((dIris - 0.34) * 5.2, 2.0));
        vec2 pupilCoord = vec2(shifted.x * 3.1, shifted.y * 0.75);
        float pupil = smoothstep(0.30, 0.10, length(pupilCoord));

        vec3 eyeCol = mix(sclera, vec3(1.0, 0.46, 0.06), irisRing * 0.78);
        eyeCol += vec3(1.0, 0.76, 0.22) * irisBright * (0.62 + uLevel * 0.38);
        eyeCol = mix(eyeCol, vec3(0.02, 0.004, 0.001), pupil * 0.96);

        if (uScanPhase > 0.01) {
          float wave = sin(vUv.x * 26.0 - uTime * 9.0) * 0.5 + 0.5;
          eyeCol *= mix(1.0, 0.52 + wave * 0.85, uScanPhase);
        }

        eyeCol *= (0.72 + uGlowPower * 0.52);

        float closeAmt = clamp(uBlink + uSquint * (1.0 - uBlink), 0.0, 1.0);
        float topEdge = mix(1.18, -0.35, closeAmt);
        float botEdge = mix(-1.18, 0.15, closeAmt * 0.95);
        float lidOpen =
          smoothstep(topEdge, topEdge - 0.14, rotLocal.y) *
          smoothstep(botEdge, botEdge + 0.14, rotLocal.y);
        float seam = (1.0 - lidOpen) * (1.0 - closeAmt * 0.85) * smoothstep(0.14, 0.0, abs(rotLocal.y)) * 0.30;
        vec3 eyelidMetal = vec3(0.009, 0.007, 0.006) + vec3(1.0, 0.72, 0.52) * spec * 0.12 + glowLin * seam;

        vec3 finalEye = mix(eyelidMetal, eyeCol, lidOpen);
        col = mix(col, finalEye, clamp(eyeMask * 1.15, 0.0, 1.0));
      }
    }

    // ACES Filmic tone mapping (exposure 1.06) + encode linear back to sRGB
    vec3 mapped = pow(acesFilm(col * 1.02), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mapped, tex.a);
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

function mulMat4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4 + 0];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function makeTranslation(x: number, y: number, z: number): Float32Array {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    x, y, z, 1,
  ]);
}

function makeRotationX(rx: number): Float32Array {
  const c = Math.cos(rx);
  const s = Math.sin(rx);
  return new Float32Array([
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1,
  ]);
}

function makeRotationXYAndTranslate(rx: number, ry: number, tx: number, ty: number, tz: number): Float32Array {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  return new Float32Array([
    cy, sx * sy, -cx * sy, 0,
    0, cx, sx, 0,
    sy, -sx * cy, cx * cy, 0,
    tx, ty, tz, 1,
  ]);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar imagem ${url}`));
    img.src = url;
  });
}

function uploadTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error("Falha ao criar textura WebGL.");
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const isPot =
    (img.naturalWidth & (img.naturalWidth - 1)) === 0 &&
    (img.naturalHeight & (img.naturalHeight - 1)) === 0;
  if (isPot) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  return tex;
}

function buildDepthBuffer(depthImg: HTMLImageElement): Float32Array {
  const c = document.createElement("canvas");
  c.width = DEPTH_SAMPLE_RES;
  c.height = DEPTH_SAMPLE_RES;
  const ctx = c.getContext("2d");
  if (!ctx) return new Float32Array(DEPTH_SAMPLE_RES * DEPTH_SAMPLE_RES);
  ctx.drawImage(depthImg, 0, 0, DEPTH_SAMPLE_RES, DEPTH_SAMPLE_RES);
  const pixels = ctx.getImageData(0, 0, DEPTH_SAMPLE_RES, DEPTH_SAMPLE_RES).data;
  const buf = new Float32Array(DEPTH_SAMPLE_RES * DEPTH_SAMPLE_RES);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = pixels[i * 4] / 255;
  }
  return buf;
}

function sampleDepthBilinear(buf: Float32Array, u: number, v: number): number {
  const max = DEPTH_SAMPLE_RES - 1;
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));
  const fx = cu * max;
  const fy = (1 - cv) * max; // row 0 is top (v=1), row max is bottom (v=0)
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(max, x0 + 1);
  const y1 = Math.min(max, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d00 = buf[y0 * DEPTH_SAMPLE_RES + x0];
  const d10 = buf[y0 * DEPTH_SAMPLE_RES + x1];
  const d01 = buf[y1 * DEPTH_SAMPLE_RES + x0];
  const d11 = buf[y1 * DEPTH_SAMPLE_RES + x1];
  return (d00 * (1 - tx) + d10 * tx) * (1 - ty) + (d01 * (1 - tx) + d11 * tx) * ty;
}

interface DisplacedPlaneCpu {
  verts: Float32Array;
  indices: Uint16Array;
}

function buildDisplacedPlane(depthBuf: Float32Array, segs: number): DisplacedPlaneCpu {
  const cols = segs + 1;
  const verts = new Float32Array(cols * cols * 9);
  const indices = new Uint16Array(segs * segs * 6);
  const eps = 1 / DEPTH_SAMPLE_RES;

  let vi = 0;
  for (let j = 0; j < cols; j++) {
    const v = j / segs;
    const py = (v - 0.5) * MASK_SIZE;
    for (let i = 0; i < cols; i++) {
      const u = i / segs;
      const px = (u - 0.5) * MASK_SIZE;
      const d = sampleDepthBilinear(depthBuf, u, v);
      const pz = (d - 0.35) * DEPTH_SCALE;

      const dL = sampleDepthBilinear(depthBuf, u - eps, v);
      const dR = sampleDepthBilinear(depthBuf, u + eps, v);
      const dD = sampleDepthBilinear(depthBuf, u, v - eps);
      const dU = sampleDepthBilinear(depthBuf, u, v + eps);
      let nx = (dL - dR) * 5.2;
      let ny = (dD - dU) * 5.2;
      let nz = 1.0;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;

      verts[vi++] = px;
      verts[vi++] = py;
      verts[vi++] = pz;
      verts[vi++] = u;
      verts[vi++] = v;
      verts[vi++] = nx;
      verts[vi++] = ny;
      verts[vi++] = nz;
      verts[vi++] = d;
    }
  }

  let ii = 0;
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = d;
      indices[ii++] = c;
    }
  }
  return { verts, indices };
}

const EMBER_QUAD_VERTS = new Float32Array([
  -0.28, -0.21, 0, 0, 0,
   0.28, -0.21, 0, 1, 0,
   0.28,  0.21, 0, 1, 1,
  -0.28, -0.21, 0, 0, 0,
   0.28,  0.21, 0, 1, 1,
  -0.28,  0.21, 0, 0, 1,
]);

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
    let ready = false;
    let upperIndexCount = 0;
    let jawIndexCount = 0;

    let emberProg: WebGLProgram | null = null;
    let maskProg: WebGLProgram | null = null;

    let emberVbo: WebGLBuffer | null = null;
    let upperVbo: WebGLBuffer | null = null;
    let upperIbo: WebGLBuffer | null = null;
    let jawVbo: WebGLBuffer | null = null;
    let jawIbo: WebGLBuffer | null = null;

    let upperTex: WebGLTexture | null = null;
    let jawTex: WebGLTexture | null = null;
    let eyesTex: WebGLTexture | null = null;
    let emissiveTex: WebGLTexture | null = null;

    const ptr = { x: 0, y: 0 };
    const orbit = { dragging: false, startX: 0, startY: 0, targetYaw: 0, targetPitch: 0, curYaw: 0, curPitch: 0 };
    const eyeState = {
      lookX: 0,
      lookY: 0,
      sacX: 0,
      sacY: 0,
      nextSac: performance.now() + 1800,
      blinkStart: 0,
      blinkDur: 165,
      nextBlink: performance.now() + 3000,
      squint: 0,
      glowPower: 0.44,
      scanPhase: 0,
      glowColor: [...COLOR_ORANGE] as [number, number, number],
      lastState: "idle" as NeuralVisualState,
    };

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let projMatrix = makePerspective(34, 16 / 10, 0.1, 20);
    const viewMatrix = makeTranslation(0, 0, -2.75);
    const upperOffsetMat = makeTranslation(0, MASK_OFFSET_Y, 0);
    const jawNegPivotMat = makeTranslation(0, -JAW_PIVOT_LOCAL_Y, 0);
    const emberOffsetMat = makeTranslation(0, -0.495, -0.04);

    const handleGlobalMove = (e: PointerEvent) => {
      ptr.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      ptr.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      if (!orbit.dragging) return;
      const dx = e.clientX - orbit.startX;
      const dy = e.clientY - orbit.startY;
      orbit.startX = e.clientX;
      orbit.startY = e.clientY;
      orbit.targetYaw = Math.max(-0.85, Math.min(0.85, orbit.targetYaw + dx * 0.0065));
      orbit.targetPitch = Math.max(-0.34, Math.min(0.34, orbit.targetPitch + dy * 0.005));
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
      const cssW = Math.max(1, parent?.clientWidth ?? 760);
      const cssH = Math.max(1, parent?.clientHeight ?? 470);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      projMatrix = makePerspective(34, cssW / cssH, 0.1, 20);
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    resize();

    try {
      emberProg = linkProgram(gl, EMBER_VERT, EMBER_FRAG);
      maskProg = linkProgram(gl, MASK_VERT, MASK_FRAG);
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

    const eLoc = {
      pos: gl.getAttribLocation(emberProg, "position"),
      uv: gl.getAttribLocation(emberProg, "aUv"),
      uProjection: gl.getUniformLocation(emberProg, "uProjection"),
      uModelView: gl.getUniformLocation(emberProg, "uModelView"),
      uTime: gl.getUniformLocation(emberProg, "uTime"),
      uMouthOpen: gl.getUniformLocation(emberProg, "uMouthOpen"),
      uLevel: gl.getUniformLocation(emberProg, "uLevel"),
      uGlowColor: gl.getUniformLocation(emberProg, "uGlowColor"),
    };

    const mLoc = {
      pos: gl.getAttribLocation(maskProg, "position"),
      uv: gl.getAttribLocation(maskProg, "aUv"),
      nrm: gl.getAttribLocation(maskProg, "aNormal"),
      dep: gl.getAttribLocation(maskProg, "aDepth"),
      uProjection: gl.getUniformLocation(maskProg, "uProjection"),
      uModelView: gl.getUniformLocation(maskProg, "uModelView"),
      uMap: gl.getUniformLocation(maskProg, "uMap"),
      uEyes: gl.getUniformLocation(maskProg, "uEyes"),
      uEmissive: gl.getUniformLocation(maskProg, "uEmissive"),
      uTime: gl.getUniformLocation(maskProg, "uTime"),
      uLevel: gl.getUniformLocation(maskProg, "uLevel"),
      uGlowPower: gl.getUniformLocation(maskProg, "uGlowPower"),
      uMouthOpen: gl.getUniformLocation(maskProg, "uMouthOpen"),
      uScanPhase: gl.getUniformLocation(maskProg, "uScanPhase"),
      uBlink: gl.getUniformLocation(maskProg, "uBlink"),
      uSquint: gl.getUniformLocation(maskProg, "uSquint"),
      uEyeLook: gl.getUniformLocation(maskProg, "uEyeLook"),
      uGlowColor: gl.getUniformLocation(maskProg, "uGlowColor"),
      uLightDir: gl.getUniformLocation(maskProg, "uLightDir"),
      uIsJaw: gl.getUniformLocation(maskProg, "uIsJaw"),
    };

    emberVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, emberVbo);
    gl.bufferData(gl.ARRAY_BUFFER, EMBER_QUAD_VERTS, gl.STATIC_DRAW);

    Promise.all([
      loadImage("/mempo_upper.png"),
      loadImage("/mempo_jaw.png"),
      loadImage("/mempo_depth.png"),
      loadImage("/mempo_eyes.png"),
      loadImage("/mempo_emissive_clean.png"),
    ])
      .then(([upperImg, jawImg, depthImg, eyesImg, emissiveImg]) => {
        if (disposed || !gl) return;
        upperTex = uploadTexture(gl, upperImg);
        jawTex = uploadTexture(gl, jawImg);
        eyesTex = uploadTexture(gl, eyesImg);
        emissiveTex = uploadTexture(gl, emissiveImg);

        const depthBuf = buildDepthBuffer(depthImg);
        const upperCpu = buildDisplacedPlane(depthBuf, 128);
        const jawCpu = buildDisplacedPlane(depthBuf, 112);

        upperVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, upperVbo);
        gl.bufferData(gl.ARRAY_BUFFER, upperCpu.verts, gl.STATIC_DRAW);
        upperIbo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, upperIbo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, upperCpu.indices, gl.STATIC_DRAW);
        upperIndexCount = upperCpu.indices.length;

        jawVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, jawVbo);
        gl.bufferData(gl.ARRAY_BUFFER, jawCpu.verts, gl.STATIC_DRAW);
        jawIbo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, jawIbo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, jawCpu.indices, gl.STATIC_DRAW);
        jawIndexCount = jawCpu.indices.length;

        ready = true;
      })
      .catch((err) => {
        if (!disposed) {
          onErrorRef.current?.(
            `Falha ao carregar o rig da máscara Mempo 3D: ${err instanceof Error ? err.message : "erro"}`
          );
        }
      });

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
      const idleYaw = reducedMotion ? 0 : ptr.x * 0.28 + Math.sin(now * 0.00055) * 0.08;
      const idlePitch = reducedMotion ? 0 : ptr.y * 0.13 + Math.cos(now * 0.0004) * 0.03;
      orbit.curYaw += (orbit.targetYaw + idleYaw - orbit.curYaw) * Math.min(1, dt * 4.5);
      orbit.curPitch += (orbit.targetPitch + idlePitch - orbit.curPitch) * Math.min(1, dt * 4.5);
      const bobY = reducedMotion ? 0 : Math.sin(now * 0.0015) * 0.026;
      const maskRootMat = makeRotationXYAndTranslate(orbit.curPitch, orbit.curYaw, 0, bobY, 0);

      if (!reducedMotion && now >= eyeState.nextSac) {
        eyeState.sacX = (Math.random() - 0.5) * 0.38;
        eyeState.sacY = (Math.random() - 0.5) * 0.24;
        eyeState.nextSac = now + 1100 + Math.random() * 2100;
      }
      const desiredLookX = reducedMotion
        ? 0
        : Math.max(-1, Math.min(1, ptr.x * 0.85 + eyeState.sacX * 0.45));
      const desiredLookY = reducedMotion
        ? 0
        : Math.max(-1, Math.min(1, -ptr.y * 0.72 + eyeState.sacY * 0.45));
      eyeState.lookX += (desiredLookX - eyeState.lookX) * Math.min(1, dt * 11);
      eyeState.lookY += (desiredLookY - eyeState.lookY) * Math.min(1, dt * 11);

      let blinkVal = 0;
      if (!reducedMotion) {
        if (now >= eyeState.nextBlink) {
          eyeState.blinkStart = now;
          eyeState.blinkDur = 155 + Math.random() * 45;
          eyeState.nextBlink = now + 2800 + Math.random() * 2600;
        }
        const elapsed = now - eyeState.blinkStart;
        if (elapsed >= 0 && elapsed < eyeState.blinkDur) {
          blinkVal = Math.pow(Math.sin((elapsed / eyeState.blinkDur) * Math.PI), 0.75);
        }
      }

      const jawAmt = reducedMotion ? 0 : Math.max(0, Math.min(1, t.jawOpen));
      const targetSquint =
        t.neuralState === "thinking" ? 0.3 : t.neuralState === "speaking" ? 0.14 + jawAmt * 0.12 : 0;
      eyeState.squint += (targetSquint - eyeState.squint) * Math.min(1, dt * 7);

      const activeColor =
        t.neuralState === "thinking"
          ? COLOR_AMBER
          : t.neuralState === "speaking"
            ? COLOR_SPEAK
            : COLOR_ORANGE;
      const colorLerp = Math.min(1, dt * 6);
      eyeState.glowColor[0] += (activeColor[0] - eyeState.glowColor[0]) * colorLerp;
      eyeState.glowColor[1] += (activeColor[1] - eyeState.glowColor[1]) * colorLerp;
      eyeState.glowColor[2] += (activeColor[2] - eyeState.glowColor[2]) * colorLerp;

      const targetGlow =
        t.neuralState === "listening"
          ? 0.62 + t.level * 1.15
          : t.neuralState === "thinking"
            ? 0.92 + Math.sin(now * 0.01) * 0.35
            : t.neuralState === "speaking"
              ? 0.75 + t.level * 1.25
              : 0.44;
      eyeState.glowPower += (targetGlow - eyeState.glowPower) * Math.min(1, dt * 10);

      const targetScan = t.neuralState === "thinking" ? 1 : 0;
      eyeState.scanPhase += (targetScan - eyeState.scanPhase) * Math.min(1, dt * 6);

      const lx = 0.28 + ptr.x * 0.45;
      const ly = 0.38 - ptr.y * 0.35;
      const lz = 0.88;
      const lLen = Math.hypot(lx, ly, lz) || 1;

      // Always re-enable depth write BEFORE clearing depth buffer
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (!ready || !emberProg || !maskProg || !emberVbo || !upperVbo || !upperIbo || !jawVbo || !jawIbo) {
        return;
      }

      const timeSec = now * 0.001;
      const mvRoot = mulMat4(viewMatrix, maskRootMat);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.DEPTH_TEST);

      // PASS 0: Glowing molten furnace vocal cavity behind mouth opening
      gl.depthMask(false);
      gl.useProgram(emberProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, emberVbo);
      gl.enableVertexAttribArray(eLoc.pos);
      gl.vertexAttribPointer(eLoc.pos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(eLoc.uv);
      gl.vertexAttribPointer(eLoc.uv, 2, gl.FLOAT, false, 20, 12);
      gl.uniformMatrix4fv(eLoc.uProjection, false, projMatrix);
      gl.uniformMatrix4fv(eLoc.uModelView, false, mulMat4(mvRoot, emberOffsetMat));
      gl.uniform1f(eLoc.uTime, timeSec);
      gl.uniform1f(eLoc.uMouthOpen, jawAmt);
      gl.uniform1f(eLoc.uLevel, t.level);
      gl.uniform3f(eLoc.uGlowColor, eyeState.glowColor[0], eyeState.glowColor[1], eyeState.glowColor[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disableVertexAttribArray(eLoc.pos);
      gl.disableVertexAttribArray(eLoc.uv);

      // Bind shared textures for jaw + upper mask passes
      gl.depthMask(true);
      gl.useProgram(maskProg);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, eyesTex);
      gl.uniform1i(mLoc.uEyes, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, emissiveTex);
      gl.uniform1i(mLoc.uEmissive, 2);

      gl.uniformMatrix4fv(mLoc.uProjection, false, projMatrix);
      gl.uniform1f(mLoc.uTime, timeSec);
      gl.uniform1f(mLoc.uLevel, t.level);
      gl.uniform1f(mLoc.uGlowPower, eyeState.glowPower);
      gl.uniform1f(mLoc.uMouthOpen, jawAmt);
      gl.uniform1f(mLoc.uScanPhase, eyeState.scanPhase);
      gl.uniform1f(mLoc.uBlink, blinkVal);
      gl.uniform1f(mLoc.uSquint, eyeState.squint);
      gl.uniform2f(mLoc.uEyeLook, eyeState.lookX, eyeState.lookY);
      gl.uniform3f(mLoc.uGlowColor, eyeState.glowColor[0], eyeState.glowColor[1], eyeState.glowColor[2]);
      gl.uniform3f(mLoc.uLightDir, lx / lLen, ly / lLen, lz / lLen);

      const stride = 9 * 4;

      // PASS 1: Articulated lower jaw (piston hinges tucked cleanly behind upper cheek armor)
      const jawPivotMat = makeTranslation(0, JAW_PIVOT_LOCAL_Y + MASK_OFFSET_Y - jawAmt * 0.092, -0.008);
      const jawRotMat = makeRotationX(jawAmt * 0.18);
      const mvJaw = mulMat4(mvRoot, mulMat4(jawPivotMat, mulMat4(jawRotMat, jawNegPivotMat)));

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, jawTex);
      gl.uniform1i(mLoc.uMap, 0);
      gl.uniform1f(mLoc.uIsJaw, 1.0);
      gl.uniformMatrix4fv(mLoc.uModelView, false, mvJaw);

      gl.bindBuffer(gl.ARRAY_BUFFER, jawVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, jawIbo);
      gl.enableVertexAttribArray(mLoc.pos);
      gl.vertexAttribPointer(mLoc.pos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(mLoc.uv);
      gl.vertexAttribPointer(mLoc.uv, 2, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(mLoc.nrm);
      gl.vertexAttribPointer(mLoc.nrm, 3, gl.FLOAT, false, stride, 20);
      gl.enableVertexAttribArray(mLoc.dep);
      gl.vertexAttribPointer(mLoc.dep, 1, gl.FLOAT, false, stride, 32);
      gl.drawElements(gl.TRIANGLES, jawIndexCount, gl.UNSIGNED_SHORT, 0);

      // PASS 2: Upper Samurai Mempo mask with articulated gaze-tracking eyes & forged-steel eyelids
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, upperTex);
      gl.uniform1i(mLoc.uMap, 0);
      gl.uniform1f(mLoc.uIsJaw, 0.0);
      gl.uniformMatrix4fv(mLoc.uModelView, false, mulMat4(mvRoot, upperOffsetMat));

      gl.bindBuffer(gl.ARRAY_BUFFER, upperVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, upperIbo);
      gl.enableVertexAttribArray(mLoc.pos);
      gl.vertexAttribPointer(mLoc.pos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(mLoc.uv);
      gl.vertexAttribPointer(mLoc.uv, 2, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(mLoc.nrm);
      gl.vertexAttribPointer(mLoc.nrm, 3, gl.FLOAT, false, stride, 20);
      gl.enableVertexAttribArray(mLoc.dep);
      gl.vertexAttribPointer(mLoc.dep, 1, gl.FLOAT, false, stride, 32);
      gl.drawElements(gl.TRIANGLES, upperIndexCount, gl.UNSIGNED_SHORT, 0);

      gl.disableVertexAttribArray(mLoc.pos);
      gl.disableVertexAttribArray(mLoc.uv);
      gl.disableVertexAttribArray(mLoc.nrm);
      gl.disableVertexAttribArray(mLoc.dep);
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
      if (emberVbo) gl.deleteBuffer(emberVbo);
      if (upperVbo) gl.deleteBuffer(upperVbo);
      if (upperIbo) gl.deleteBuffer(upperIbo);
      if (jawVbo) gl.deleteBuffer(jawVbo);
      if (jawIbo) gl.deleteBuffer(jawIbo);
      if (upperTex) gl.deleteTexture(upperTex);
      if (jawTex) gl.deleteTexture(jawTex);
      if (eyesTex) gl.deleteTexture(eyesTex);
      if (emissiveTex) gl.deleteTexture(emissiveTex);
      if (emberProg) gl.deleteProgram(emberProg);
      if (maskProg) gl.deleteProgram(maskProg);
    };
  }, [reducedMotion, telemetryRef]);

  return (
    <canvas
      ref={canvasRef}
      className="neural-canvas"
      aria-label="Zod — máscara samurai Mempo 3D articulada responsiva à voz"
    />
  );
}
