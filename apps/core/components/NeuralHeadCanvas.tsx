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

const MAGIC_ZOD3 = 0x5a4f4433; // "ZOD3"

const DEFORM_GLSL = `
  vec3 deformPos(
    vec3 pos,
    float grp,
    float uTime,
    float uMouthOpen,
    float uMouthRound,
    float uBlink,
    float uSquint,
    float uThinking,
    float uSpeaking,
    float uLevel,
    vec2 uEyeLook
  ) {
    float breath = sin(uTime * 1.35) * 0.006;
    pos.y += breath * smoothstep(-1.25, 0.25, pos.y);
    float mouthY = -0.432;

    // Upper lip & brooding mustache (group 6)
    if (grp > 5.5 && grp < 6.5) {
      float lipW = 1.0 - smoothstep(0.03, 0.30, abs(pos.x));
      pos.y += uMouthOpen * 0.044 * lipW;
      pos.z += uMouthOpen * 0.016 * lipW;
      pos.x *= 1.0 - uMouthRound * 0.08 * lipW;
    }

    // Lower lip, jaw, chin (group 2) & beard/3-point goatee (group 8)
    if ((grp > 1.5 && grp < 2.5) || (grp > 7.5 && grp < 8.5)) {
      float latW = 1.0 - smoothstep(0.10, 0.52, abs(pos.x));
      float isLowerLip = 1.0 - smoothstep(0.0, 0.14, max(0.0, mouthY - pos.y));
      float dropDist = mix(0.072, 0.108, isLowerLip);
      pos.y -= uMouthOpen * dropDist * latW;
      pos.z -= uMouthOpen * mix(0.022, 0.008, isLowerLip) * latW;
      pos.x *= 1.0 - uMouthRound * 0.07 * isLowerLip * latW;
    }

    // Heavy angry eyebrows (group 7)
    if (grp > 6.5 && grp < 7.5) {
      float innerW = 1.0 - smoothstep(0.05, 0.32, abs(pos.x));
      pos.y += uSpeaking * 0.009 * (0.5 + 0.5 * uMouthOpen) - uThinking * 0.022 * innerW;
    }

    // Crimson eye slits (group 3) & radiating orbital red pathways (group 9)
    if ((grp > 2.5 && grp < 3.5) || (grp > 8.5 && grp < 9.5)) {
      float eyeCenterY = 0.052;
      float closeAmt = clamp(uBlink + uSquint * (1.0 - uBlink), 0.0, 0.90);
      pos.x += uEyeLook.x * 0.014;
      pos.y = eyeCenterY + (pos.y - eyeCenterY) * (1.0 - closeAmt * 0.88) + uEyeLook.y * 0.008;
      if (grp > 8.5 && grp < 9.5) {
        pos.z += uLevel * 0.018 + uThinking * 0.012 + uSpeaking * 0.014;
      }
    }

    return pos;
  }
`;

// 1. Dark sculpted volumetric bust substrate (deep navy/black anatomy + rim + eye socket red bounce)
const BUST_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute vec3 normal;
  attribute float aGroup;
  attribute float aPack;

  uniform mat4 uProjection;
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform float uTime;
  uniform float uMouthOpen;

  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosObj;
  varying float vRegion;

  void main() {
    float region = floor((aPack + 0.5) / 10.0);
    float lipW = aPack - region * 10.0;
    vec3 pos = position;
    if (aGroup > 1.5 && aGroup < 2.5) {
      pos.y -= uMouthOpen * 0.088 * lipW;
      pos.z -= uMouthOpen * 0.016 * lipW;
    } else {
      pos.y += sin(uTime * 1.35) * 0.006 * smoothstep(-1.25, 0.25, pos.y);
    }
    vec4 wp = uModel * vec4(pos, 1.0);
    gl_Position = uProjection * uView * wp;
    vPosW = wp.xyz;
    vPosObj = pos;
    vNormalW = normalize(mat3(uModel) * normal);
    vRegion = region;
  }
`;

const BUST_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform float uThinking;
  uniform float uLevel;

  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosObj;
  varying float vRegion;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(vec3(0.0, 0.0, 4.2) - vPosW);
    float ndv = max(0.0, dot(N, V));
    float fres = pow(1.0 - ndv, 2.5);
    vec3 L = normalize(vec3(-0.18, 0.52, 0.84));
    float diff = max(0.0, dot(N, L));

    vec3 baseCol = vec3(0.012, 0.028, 0.068);
    vec3 litCol = vec3(0.028, 0.082, 0.175) * diff * 0.72;
    vec3 rimCol = vec3(0.09, 0.42, 0.88) * fres * (0.48 + uThinking * 0.24);

    if (vRegion > 0.5 && vRegion < 1.5) {
      baseCol = vec3(0.004, 0.010, 0.028);
      litCol *= 0.22;
      rimCol *= 0.55;
    } else if (vRegion > 2.5 && vRegion < 3.5) {
      baseCol = vec3(0.006, 0.015, 0.042);
      litCol *= 0.30;
    } else if (vRegion > 1.5 && vRegion < 2.5) {
      baseCol = vec3(0.022, 0.003, 0.012);
    }

    float dEyeL = length((vPosObj.xy - vec2(-0.232, 0.052)) * vec2(0.92, 2.1));
    float dEyeR = length((vPosObj.xy - vec2( 0.232, 0.052)) * vec2(0.92, 2.1));
    float dEye = min(dEyeL, dEyeR);
    float eyeBounce = exp(-dEye * dEye * 20.0) * smoothstep(0.18, 0.44, vPosObj.z);
    vec3 redBounce = vec3(0.76, 0.04, 0.08) * eyeBounce * (0.78 + uLevel * 0.38 + uThinking * 0.25);

    float alpha = 0.96 * smoothstep(-1.44, -1.12, vPosObj.y) * smoothstep(1.38, 1.02, abs(vPosObj.x));
    gl_FragColor = vec4(baseCol + litCol + rimCol + redBounce, alpha);
  }
`;

// 2. Camera-facing SDF volumetric neural fiber ribbons
const RIBBON_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute vec3 aTangent;
  attribute float aSide;
  attribute float aWidth;
  attribute float aT;
  attribute float aSeed;
  attribute float aGroup;
  attribute float aColorKind;
  attribute float aBri;

  uniform mat4 uProjection;
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform vec2 uViewport;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uLevel;
  uniform float uMouthOpen;
  uniform float uMouthRound;
  uniform float uBlink;
  uniform float uSquint;
  uniform float uThinking;
  uniform float uSpeaking;
  uniform vec2 uEyeLook;

  varying float vSide;
  varying float vT;
  varying float vSeed;
  varying float vGroup;
  varying float vColorKind;
  varying float vBri;
  varying float vDepth;
  varying float vObjY;
  varying float vObjX;

  ${DEFORM_GLSL}

  void main() {
    vec3 p0 = deformPos(position, aGroup, uTime, uMouthOpen, uMouthRound, uBlink, uSquint, uThinking, uSpeaking, uLevel, uEyeLook);
    vec3 p1 = deformPos(position + aTangent * 0.018, aGroup, uTime, uMouthOpen, uMouthRound, uBlink, uSquint, uThinking, uSpeaking, uLevel, uEyeLook);

    vec4 wp0 = uModel * vec4(p0, 1.0);
    vec4 wp1 = uModel * vec4(p1, 1.0);
    vec4 mv0 = uView * wp0;
    vec4 mv1 = uView * wp1;
    float zBias = ((aGroup > 2.5 && aGroup < 3.5) || (aGroup > 8.5 && aGroup < 9.5)) ? 0.072 : 0.048;
    mv0.z += zBias;
    mv1.z += zBias;

    vec4 cp0 = uProjection * mv0;
    vec4 cp1 = uProjection * mv1;
    vec2 ndc0 = cp0.xy / max(0.001, cp0.w);
    vec2 ndc1 = cp1.xy / max(0.001, cp1.w);
    vec2 dir = (ndc1 - ndc0) * uViewport;
    float dlen = length(dir);
    vec2 nrm = dlen > 0.0001 ? vec2(-dir.y, dir.x) / dlen : vec2(0.0, 1.0);

    float dist = max(0.8, -mv0.z);
    float cssH = uViewport.y / max(1.0, uPixelRatio);
    float pxWidth = clamp(
      aWidth * 310.0 * min(1.0, cssH / 680.0) * (3.9 / dist) * uPixelRatio,
      1.05 * uPixelRatio,
      18.0 * uPixelRatio
    );
    vec2 offsetNdc = (nrm * aSide * pxWidth * 1.40) / uViewport * 2.0;
    gl_Position = vec4(cp0.xy + offsetNdc * cp0.w, cp0.z, cp0.w);

    vSide = aSide;
    vT = aT;
    vSeed = aSeed;
    vGroup = aGroup;
    vColorKind = aColorKind;
    vBri = aBri;
    vDepth = smoothstep(-0.46, 0.56, wp0.z);
    vObjY = p0.y;
    vObjX = p0.x;
  }
`;

const RIBBON_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform float uTime;
  uniform float uLevel;
  uniform float uThinking;
  uniform float uSpeaking;

  varying float vSide;
  varying float vT;
  varying float vSeed;
  varying float vGroup;
  varying float vColorKind;
  varying float vBri;
  varying float vDepth;
  varying float vObjY;
  varying float vObjX;

  void main() {
    float s2 = vSide * vSide;
    float core = exp(-s2 * 13.5);
    float halo = exp(-s2 * 2.8) * 0.28;
    float shape = core + halo;

    float speed = 0.22 + 0.38 * fract(vSeed * 7.31) + uThinking * 0.68 + uSpeaking * 0.28;
    float phase = fract(uTime * speed + vSeed * 19.13);
    float pd = min(abs(vT - phase), 1.0 - abs(vT - phase));
    float spark = exp(-pd * pd * 44.0);
    float phase2 = fract(-uTime * (speed * 0.55) + vSeed * 3.7);
    float pd2 = min(abs(vT - phase2), 1.0 - abs(vT - phase2));
    float pulse = spark + exp(-pd2 * pd2 * 64.0) * 0.40;

    // Thinking scan wave rising vertically through the network
    float scanBoost = 0.0;
    if (uThinking > 0.01) {
      float scanY = sin(uTime * 2.4) * 0.72;
      float rd = (vObjY - scanY) * 4.5;
      scanBoost = exp(-(rd * rd)) * uThinking * 0.42;
    }

    vec3 col;
    float alphaBase;
    float ck = vColorKind;
    if (ck < 0.5) {
      vec3 eBlue = vec3(0.18, 0.58, 1.00);
      vec3 icy = vec3(0.92, 0.97, 1.00);
      col = mix(eBlue, icy, clamp(core * 0.65 + pulse * 0.48 + scanBoost * 0.45, 0.0, 1.0));
      alphaBase = 0.34 + pulse * (0.34 + uThinking * 0.22 + uSpeaking * 0.14) + scanBoost * 0.32;
    } else if (ck < 1.5) {
      vec3 bDeep = vec3(0.08, 0.46, 0.96);
      vec3 cyan = vec3(0.09, 0.85, 0.94);
      vec3 hot = vec3(0.76, 0.96, 1.00);
      col = mix(mix(bDeep, cyan, clamp(vT * 0.65 + core * 0.35, 0.0, 1.0)), hot, clamp(pulse * 0.62 + core * 0.20 + scanBoost * 0.35, 0.0, 1.0));
      alphaBase = 0.23 + pulse * (0.28 + uThinking * 0.18) + scanBoost * 0.22;
    } else if (ck < 2.5) {
      vec3 turq = vec3(0.04, 0.66, 0.64);
      vec3 cyan = vec3(0.10, 0.86, 0.92);
      col = mix(turq, cyan, clamp(core * 0.60 + pulse * 0.50 + scanBoost * 0.28, 0.0, 1.0));
      alphaBase = 0.15 + pulse * 0.22 + scanBoost * 0.16;
    } else if (ck < 3.5) {
      vec3 dNavy = vec3(0.02, 0.15, 0.38);
      vec3 cobalt = vec3(0.06, 0.38, 0.72);
      vec3 hi = vec3(0.28, 0.76, 0.96);
      col = mix(mix(dNavy, cobalt, core * 0.75), hi, clamp(pulse * 0.42 + scanBoost * 0.20, 0.0, 1.0));
      alphaBase = 0.22 + pulse * 0.18;
    } else if (ck < 4.5) {
      vec3 crimson = vec3(1.00, 0.03, 0.10);
      vec3 hotCore = vec3(1.00, 0.84, 0.80);
      float isCore = (vGroup > 2.5 && vGroup < 3.5) ? 1.0 : 0.0;
      col = mix(crimson, hotCore, clamp(core * (0.45 + 0.50 * isCore) + pulse * 0.24, 0.0, 1.0));
      alphaBase = mix(0.28 + pulse * 0.34, 0.56 + uLevel * 0.22 + uThinking * 0.16, isCore);
    } else {
      vec3 icy = vec3(0.84, 0.94, 1.00);
      vec3 rim = vec3(0.24, 0.70, 1.00);
      col = mix(rim, icy, clamp(core * 0.75 + pulse * 0.26, 0.0, 1.0));
      alphaBase = 0.30 + pulse * 0.24;
    }

    float edgeFade = smoothstep(-1.44, -1.12, vObjY) * smoothstep(1.36, 1.00, abs(vObjX));
    float depthFade = (vGroup > 2.5 && vGroup < 3.5) ? 1.0 : mix(0.22, 1.0, vDepth);
    float alpha = shape * alphaBase * vBri * depthFade * edgeFade;
    gl_FragColor = vec4(col * (0.98 + uLevel * 0.12), clamp(alpha, 0.0, 0.95));
  }
`;

// 3. Selective synaptic junction hubs (placed strictly at real primary-to-secondary forks)
const HUB_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec3 position;
  attribute float aGroup;
  attribute float aBri;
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

  varying float vBri;
  varying float vDepth;
  varying float vFire;

  ${DEFORM_GLSL}

  void main() {
    vec3 pos = deformPos(position, aGroup, uTime, uMouthOpen, uMouthRound, uBlink, uSquint, uThinking, uSpeaking, uLevel, uEyeLook);
    vec4 wp = uModel * vec4(pos, 1.0);
    vec4 mv = uView * wp;
    mv.z += 0.056;
    float fire = pow(0.5 + 0.5 * sin(uTime * (2.6 + uThinking * 3.8) + aSeed * 50.0), 4.0);
    gl_PointSize = clamp((4.8 + fire * 4.2 + uThinking * 1.6) * uPixelRatio * (3.8 / max(0.8, -mv.z)), 1.8, 10.5 * uPixelRatio);
    gl_Position = uProjection * mv;
    vBri = aBri;
    vDepth = smoothstep(-0.35, 0.56, wp.z);
    vFire = fire;
  }
`;

const HUB_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  varying float vBri;
  varying float vDepth;
  varying float vFire;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float core = exp(-r * r * 30.0);
    float halo = exp(-r * r * 6.5) * 0.38;
    vec3 col = mix(vec3(0.28, 0.78, 1.0), vec3(0.95, 0.99, 1.0), clamp(core + vFire * 0.4, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp((core + halo) * vBri * (0.42 + vFire * 0.52) * mix(0.2, 1.0, vDepth), 0.0, 0.88));
  }
`;

// 4. Smooth radiant crimson eye core slits + bloom
const EYE_QUAD_VERT = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  attribute vec2 aCorner;
  attribute vec3 aCenter;
  attribute float aSide;

  uniform mat4 uProjection;
  uniform mat4 uModel;
  uniform mat4 uView;
  uniform float uTime;
  uniform float uBlink;
  uniform float uSquint;
  uniform vec2 uEyeLook;

  varying vec2 vUv;

  void main() {
    float closeAmt = clamp(uBlink + uSquint * (1.0 - uBlink), 0.0, 0.90);
    float tilt = 0.065 * aSide;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec2 loc = aCorner * vec2(0.195, 0.088 * (1.0 - closeAmt * 0.72));
    vec2 rot = vec2(loc.x * ct - loc.y * st, loc.x * st + loc.y * ct);
    vec3 pos = aCenter + vec3(rot.x + uEyeLook.x * 0.014, rot.y + uEyeLook.y * 0.008 + sin(uTime * 1.35) * 0.006, 0.052);
    vec4 wp = uModel * vec4(pos, 1.0);
    vec4 mv = uView * wp;
    mv.z += 0.082;
    gl_Position = uProjection * mv;
    vUv = aCorner;
  }
`;

const EYE_QUAD_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  uniform float uLevel;
  uniform float uThinking;
  uniform float uSpeaking;

  varying vec2 vUv;

  void main() {
    float x = vUv.x;
    float y = vUv.y;
    float almond = max(0.08, cos(clamp(x, -1.0, 1.0) * 1.48));
    float dSlit = length(vec2(x * 1.36, (y / almond) * 5.8));
    float innerCore = exp(-dSlit * dSlit * 5.2);
    float redSlit = exp(-dSlit * dSlit * 1.45);
    float dBloom = length(vec2(x * 0.94, y * 1.65));
    float bloom = exp(-dBloom * dBloom * 2.9) * 0.66;
    vec3 col = mix(vec3(1.0, 0.03, 0.09), vec3(1.0, 0.90, 0.86), clamp(innerCore * 1.05, 0.0, 1.0));
    float boost = 1.0 + uLevel * 0.25 + uThinking * 0.20 + uSpeaking * 0.14;
    float alpha = (innerCore * 0.92 + redSlit * 0.78 + bloom) * boost * smoothstep(1.0, 0.60, max(abs(x), abs(y)));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
  }
`;

interface RibbonBatchCpu {
  verts: Float32Array;
  indices: Uint16Array;
}

interface RibbonBatchGpu {
  vb: WebGLBuffer;
  ib: WebGLBuffer;
  count: number;
}

function buildRibbonBatches(
  curveViewU32: Uint32Array,
  curveViewF32: Float32Array,
  ribbonPts: Float32Array,
  ribbonCurveCount: number
): RibbonBatchCpu[] {
  const MAX_VERTS = 60000;
  const batches: RibbonBatchCpu[] = [];
  let vArr: number[] = [];
  let iArr: number[] = [];
  let vCursor = 0;

  const flush = () => {
    if (iArr.length === 0) return;
    batches.push({
      verts: new Float32Array(vArr),
      indices: new Uint16Array(iArr),
    });
    vArr = [];
    iArr = [];
    vCursor = 0;
  };

  for (let c = 0; c < ribbonCurveCount; c++) {
    const startIdx = curveViewU32[c * 6 + 0];
    const count = curveViewU32[c * 6 + 1];
    if (count < 2) continue;
    const baseW = curveViewF32[c * 6 + 2];
    const bri = curveViewF32[c * 6 + 3];
    const seed = curveViewF32[c * 6 + 4];
    const meta = curveViewF32[c * 6 + 5];
    const grp = Math.floor(meta + 0.01);
    const ck = Math.round((meta - grp) * 10);

    if (vCursor + count * 2 > MAX_VERTS) flush();
    const baseV = vCursor;

    for (let i = 0; i < count; i++) {
      const pi = (startIdx + i) * 4;
      const px = ribbonPts[pi + 0];
      const py = ribbonPts[pi + 1];
      const pz = ribbonPts[pi + 2];
      const ws = ribbonPts[pi + 3];
      const prevI = (startIdx + Math.max(0, i - 1)) * 4;
      const nextI = (startIdx + Math.min(count - 1, i + 1)) * 4;
      let tx = ribbonPts[nextI + 0] - ribbonPts[prevI + 0];
      let ty = ribbonPts[nextI + 1] - ribbonPts[prevI + 1];
      let tz = ribbonPts[nextI + 2] - ribbonPts[prevI + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;

      const t = i / (count - 1);
      const w = baseW * ws;
      vArr.push(px, py, pz, tx, ty, tz, -1, w, t, seed, grp, ck, bri);
      vArr.push(px, py, pz, tx, ty, tz, 1, w, t, seed, grp, ck, bri);
      vCursor += 2;

      if (i < count - 1) {
        const a = baseV + i * 2;
        iArr.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  flush();
  return batches;
}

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
  return new Float32Array([
    cy, sx * sy, -cx * sy, 0,
    0, cx, sx, 0,
    sy, -sx * cy, cx * cy, 0,
    tx, ty, tz, 1,
  ]);
}

const EYE_QUAD_VERTS = new Float32Array([
  -1, -1, -0.232, 0.052, 0.452, -1,
   1, -1, -0.232, 0.052, 0.452, -1,
   1,  1, -0.232, 0.052, 0.452, -1,
  -1, -1, -0.232, 0.052, 0.452, -1,
   1,  1, -0.232, 0.052, 0.452, -1,
  -1,  1, -0.232, 0.052, 0.452, -1,

  -1, -1,  0.232, 0.052, 0.452,  1,
   1, -1,  0.232, 0.052, 0.452,  1,
   1,  1,  0.232, 0.052, 0.452,  1,
  -1, -1,  0.232, 0.052, 0.452,  1,
   1,  1,  0.232, 0.052, 0.452,  1,
  -1,  1,  0.232, 0.052, 0.452,  1,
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
    let bustIndexCount = 0;
    let hubPointCount = 0;

    let bustProg: WebGLProgram | null = null;
    let ribProg: WebGLProgram | null = null;
    let hubProg: WebGLProgram | null = null;
    let eyeProg: WebGLProgram | null = null;

    let bustVbo: WebGLBuffer | null = null;
    let bustIbo: WebGLBuffer | null = null;
    let hubVbo: WebGLBuffer | null = null;
    let eyeVbo: WebGLBuffer | null = null;
    let ribBatches: RibbonBatchGpu[] = [];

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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let projMatrix = makePerspective(34, 16 / 10, 0.1, 20);
    const viewMatrix = makeTranslation(0, 0.22, -3.85);

    const handleGlobalMove = (e: PointerEvent) => {
      ptr.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      ptr.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      if (!orbit.dragging) return;
      const dx = e.clientX - orbit.startX;
      const dy = e.clientY - orbit.startY;
      orbit.startX = e.clientX;
      orbit.startY = e.clientY;
      orbit.targetYaw = Math.max(-1.05, Math.min(1.05, orbit.targetYaw + dx * 0.0075));
      orbit.targetPitch = Math.max(-0.36, Math.min(0.36, orbit.targetPitch + dy * 0.0055));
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
      bustProg = linkProgram(gl, BUST_VERT, BUST_FRAG);
      ribProg = linkProgram(gl, RIBBON_VERT, RIBBON_FRAG);
      hubProg = linkProgram(gl, HUB_VERT, HUB_FRAG);
      eyeProg = linkProgram(gl, EYE_QUAD_VERT, EYE_QUAD_FRAG);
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

    const bLoc = {
      pos: gl.getAttribLocation(bustProg, "position"),
      nrm: gl.getAttribLocation(bustProg, "normal"),
      grp: gl.getAttribLocation(bustProg, "aGroup"),
      pck: gl.getAttribLocation(bustProg, "aPack"),
      uProjection: gl.getUniformLocation(bustProg, "uProjection"),
      uModel: gl.getUniformLocation(bustProg, "uModel"),
      uView: gl.getUniformLocation(bustProg, "uView"),
      uTime: gl.getUniformLocation(bustProg, "uTime"),
      uLevel: gl.getUniformLocation(bustProg, "uLevel"),
      uMouthOpen: gl.getUniformLocation(bustProg, "uMouthOpen"),
      uThinking: gl.getUniformLocation(bustProg, "uThinking"),
    };

    const rLoc = {
      pos: gl.getAttribLocation(ribProg, "position"),
      tan: gl.getAttribLocation(ribProg, "aTangent"),
      sid: gl.getAttribLocation(ribProg, "aSide"),
      wid: gl.getAttribLocation(ribProg, "aWidth"),
      t: gl.getAttribLocation(ribProg, "aT"),
      sd: gl.getAttribLocation(ribProg, "aSeed"),
      grp: gl.getAttribLocation(ribProg, "aGroup"),
      ck: gl.getAttribLocation(ribProg, "aColorKind"),
      bri: gl.getAttribLocation(ribProg, "aBri"),
      uProjection: gl.getUniformLocation(ribProg, "uProjection"),
      uModel: gl.getUniformLocation(ribProg, "uModel"),
      uView: gl.getUniformLocation(ribProg, "uView"),
      uViewport: gl.getUniformLocation(ribProg, "uViewport"),
      uPixelRatio: gl.getUniformLocation(ribProg, "uPixelRatio"),
      uTime: gl.getUniformLocation(ribProg, "uTime"),
      uLevel: gl.getUniformLocation(ribProg, "uLevel"),
      uMouthOpen: gl.getUniformLocation(ribProg, "uMouthOpen"),
      uMouthRound: gl.getUniformLocation(ribProg, "uMouthRound"),
      uBlink: gl.getUniformLocation(ribProg, "uBlink"),
      uSquint: gl.getUniformLocation(ribProg, "uSquint"),
      uThinking: gl.getUniformLocation(ribProg, "uThinking"),
      uSpeaking: gl.getUniformLocation(ribProg, "uSpeaking"),
      uEyeLook: gl.getUniformLocation(ribProg, "uEyeLook"),
    };

    const hLoc = {
      pos: gl.getAttribLocation(hubProg, "position"),
      grp: gl.getAttribLocation(hubProg, "aGroup"),
      bri: gl.getAttribLocation(hubProg, "aBri"),
      sd: gl.getAttribLocation(hubProg, "aSeed"),
      uProjection: gl.getUniformLocation(hubProg, "uProjection"),
      uModel: gl.getUniformLocation(hubProg, "uModel"),
      uView: gl.getUniformLocation(hubProg, "uView"),
      uTime: gl.getUniformLocation(hubProg, "uTime"),
      uPixelRatio: gl.getUniformLocation(hubProg, "uPixelRatio"),
      uLevel: gl.getUniformLocation(hubProg, "uLevel"),
      uMouthOpen: gl.getUniformLocation(hubProg, "uMouthOpen"),
      uMouthRound: gl.getUniformLocation(hubProg, "uMouthRound"),
      uBlink: gl.getUniformLocation(hubProg, "uBlink"),
      uSquint: gl.getUniformLocation(hubProg, "uSquint"),
      uThinking: gl.getUniformLocation(hubProg, "uThinking"),
      uSpeaking: gl.getUniformLocation(hubProg, "uSpeaking"),
      uEyeLook: gl.getUniformLocation(hubProg, "uEyeLook"),
    };

    const eLoc = {
      cor: gl.getAttribLocation(eyeProg, "aCorner"),
      cen: gl.getAttribLocation(eyeProg, "aCenter"),
      sid: gl.getAttribLocation(eyeProg, "aSide"),
      uProjection: gl.getUniformLocation(eyeProg, "uProjection"),
      uModel: gl.getUniformLocation(eyeProg, "uModel"),
      uView: gl.getUniformLocation(eyeProg, "uView"),
      uTime: gl.getUniformLocation(eyeProg, "uTime"),
      uLevel: gl.getUniformLocation(eyeProg, "uLevel"),
      uBlink: gl.getUniformLocation(eyeProg, "uBlink"),
      uSquint: gl.getUniformLocation(eyeProg, "uSquint"),
      uThinking: gl.getUniformLocation(eyeProg, "uThinking"),
      uSpeaking: gl.getUniformLocation(eyeProg, "uSpeaking"),
      uEyeLook: gl.getUniformLocation(eyeProg, "uEyeLook"),
    };

    eyeVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, eyeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, EYE_QUAD_VERTS, gl.STATIC_DRAW);

    fetch("/neural_head.bin", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar neural_head.bin`);
        return res.arrayBuffer();
      })
      .then((raw) => {
        if (disposed || !gl) return;
        const hdr = new Uint32Array(raw, 0, 8);
        if (hdr[0] !== MAGIC_ZOD3) {
          throw new Error("Formato inválido de neural_head.bin (esperado ZOD3).");
        }
        const bustVertCount = hdr[1];
        bustIndexCount = hdr[2];
        const ribbonPointCount = hdr[3];
        const ribbonCurveCount = hdr[4];
        hubPointCount = hdr[5];

        let off = 32;
        const bustVerts = new Float32Array(raw, off, bustVertCount * 8);
        off += bustVertCount * 32;
        const bustIndices = new Uint16Array(raw, off, bustIndexCount);
        off += bustIndexCount * 2;
        if (off % 4 !== 0) off += 4 - (off % 4);

        const curveViewU32 = new Uint32Array(raw, off, ribbonCurveCount * 6);
        const curveViewF32 = new Float32Array(raw, off, ribbonCurveCount * 6);
        off += ribbonCurveCount * 24;
        const ribbonPts = new Float32Array(raw, off, ribbonPointCount * 4);
        off += ribbonPointCount * 16;
        const hubPts = new Float32Array(raw, off, hubPointCount * 6);

        bustVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, bustVbo);
        gl.bufferData(gl.ARRAY_BUFFER, bustVerts, gl.STATIC_DRAW);

        bustIbo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bustIbo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bustIndices, gl.STATIC_DRAW);

        const cpuBatches = buildRibbonBatches(curveViewU32, curveViewF32, ribbonPts, ribbonCurveCount);
        ribBatches = cpuBatches.map((b) => {
          const vb = gl.createBuffer()!;
          gl.bindBuffer(gl.ARRAY_BUFFER, vb);
          gl.bufferData(gl.ARRAY_BUFFER, b.verts, gl.STATIC_DRAW);
          const ib = gl.createBuffer()!;
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.indices, gl.STATIC_DRAW);
          return { vb, ib, count: b.indices.length };
        });

        if (hubPointCount > 0) {
          hubVbo = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, hubVbo);
          gl.bufferData(gl.ARRAY_BUFFER, hubPts, gl.STATIC_DRAW);
        }
      })
      .catch((err) => {
        if (!disposed) {
          onErrorRef.current?.(
            `Falha ao carregar o rosto neural: ${err instanceof Error ? err.message : "erro"}`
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
      const idleYaw = reducedMotion ? 0 : ptr.x * 0.28 + Math.sin(now * 0.00055) * 0.09;
      const idlePitch = reducedMotion ? 0 : ptr.y * 0.11 + Math.cos(now * 0.0004) * 0.025;
      orbit.curYaw += (orbit.targetYaw + idleYaw - orbit.curYaw) * Math.min(1, dt * 5.0);
      orbit.curPitch += (orbit.targetPitch + idlePitch - orbit.curPitch) * Math.min(1, dt * 5.0);
      const bobY = reducedMotion ? 0 : Math.sin(now * 0.0014) * 0.020;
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

      const targetSquint =
        t.neuralState === "thinking" ? 0.26 : t.neuralState === "speaking" ? 0.12 + t.jawOpen * 0.1 : 0;
      eyeState.squint += (targetSquint - eyeState.squint) * Math.min(1, dt * 7);
      eyeState.thinking += ((t.neuralState === "thinking" ? 1 : 0) - eyeState.thinking) * Math.min(1, dt * 6);
      eyeState.speaking += ((t.neuralState === "speaking" ? 1 : 0) - eyeState.speaking) * Math.min(1, dt * 8);

      const mouthOpen = reducedMotion ? 0 : t.jawOpen;
      const mouthRound = reducedMotion ? 0 : t.mouthRound;
      const timeSec = now * 0.001;

      // Always re-enable depth write BEFORE clearing depth buffer!
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (!bustProg || !bustVbo || !bustIbo || bustIndexCount === 0) return;

      // PASS 1: Dark sculpted volumetric bust substrate
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(3.0, 6.0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(bustProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, bustVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bustIbo);
      gl.enableVertexAttribArray(bLoc.pos);
      gl.vertexAttribPointer(bLoc.pos, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(bLoc.nrm);
      gl.vertexAttribPointer(bLoc.nrm, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(bLoc.grp);
      gl.vertexAttribPointer(bLoc.grp, 1, gl.FLOAT, false, 32, 24);
      gl.enableVertexAttribArray(bLoc.pck);
      gl.vertexAttribPointer(bLoc.pck, 1, gl.FLOAT, false, 32, 28);
      gl.uniformMatrix4fv(bLoc.uProjection, false, projMatrix);
      gl.uniformMatrix4fv(bLoc.uModel, false, modelMatrix);
      gl.uniformMatrix4fv(bLoc.uView, false, viewMatrix);
      gl.uniform1f(bLoc.uTime, timeSec);
      gl.uniform1f(bLoc.uLevel, t.level);
      gl.uniform1f(bLoc.uMouthOpen, mouthOpen);
      gl.uniform1f(bLoc.uThinking, eyeState.thinking);
      gl.drawElements(gl.TRIANGLES, bustIndexCount, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(bLoc.pos);
      gl.disableVertexAttribArray(bLoc.nrm);
      gl.disableVertexAttribArray(bLoc.grp);
      gl.disableVertexAttribArray(bLoc.pck);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // PASS 2: Volumetric neural fiber ribbons
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      if (ribProg && ribBatches.length > 0) {
        gl.useProgram(ribProg);
        gl.uniformMatrix4fv(rLoc.uProjection, false, projMatrix);
        gl.uniformMatrix4fv(rLoc.uModel, false, modelMatrix);
        gl.uniformMatrix4fv(rLoc.uView, false, viewMatrix);
        gl.uniform2f(rLoc.uViewport, canvas.width, canvas.height);
        gl.uniform1f(rLoc.uPixelRatio, dpr);
        gl.uniform1f(rLoc.uTime, timeSec);
        gl.uniform1f(rLoc.uLevel, t.level);
        gl.uniform1f(rLoc.uMouthOpen, mouthOpen);
        gl.uniform1f(rLoc.uMouthRound, mouthRound);
        gl.uniform1f(rLoc.uBlink, blinkVal);
        gl.uniform1f(rLoc.uSquint, eyeState.squint);
        gl.uniform1f(rLoc.uThinking, eyeState.thinking);
        gl.uniform1f(rLoc.uSpeaking, eyeState.speaking);
        gl.uniform2f(rLoc.uEyeLook, eyeState.lookX, eyeState.lookY);

        const stride = 13 * 4;
        for (const batch of ribBatches) {
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.vb);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, batch.ib);
          gl.enableVertexAttribArray(rLoc.pos);
          gl.vertexAttribPointer(rLoc.pos, 3, gl.FLOAT, false, stride, 0);
          gl.enableVertexAttribArray(rLoc.tan);
          gl.vertexAttribPointer(rLoc.tan, 3, gl.FLOAT, false, stride, 12);
          gl.enableVertexAttribArray(rLoc.sid);
          gl.vertexAttribPointer(rLoc.sid, 1, gl.FLOAT, false, stride, 24);
          gl.enableVertexAttribArray(rLoc.wid);
          gl.vertexAttribPointer(rLoc.wid, 1, gl.FLOAT, false, stride, 28);
          gl.enableVertexAttribArray(rLoc.t);
          gl.vertexAttribPointer(rLoc.t, 1, gl.FLOAT, false, stride, 32);
          gl.enableVertexAttribArray(rLoc.sd);
          gl.vertexAttribPointer(rLoc.sd, 1, gl.FLOAT, false, stride, 36);
          gl.enableVertexAttribArray(rLoc.grp);
          gl.vertexAttribPointer(rLoc.grp, 1, gl.FLOAT, false, stride, 40);
          gl.enableVertexAttribArray(rLoc.ck);
          gl.vertexAttribPointer(rLoc.ck, 1, gl.FLOAT, false, stride, 44);
          gl.enableVertexAttribArray(rLoc.bri);
          gl.vertexAttribPointer(rLoc.bri, 1, gl.FLOAT, false, stride, 48);
          gl.drawElements(gl.TRIANGLES, batch.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.disableVertexAttribArray(rLoc.pos);
        gl.disableVertexAttribArray(rLoc.tan);
        gl.disableVertexAttribArray(rLoc.sid);
        gl.disableVertexAttribArray(rLoc.wid);
        gl.disableVertexAttribArray(rLoc.t);
        gl.disableVertexAttribArray(rLoc.sd);
        gl.disableVertexAttribArray(rLoc.grp);
        gl.disableVertexAttribArray(rLoc.ck);
        gl.disableVertexAttribArray(rLoc.bri);
      }

      // PASS 3: Selective synaptic fork junctions
      if (hubProg && hubVbo && hubPointCount > 0) {
        gl.useProgram(hubProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, hubVbo);
        gl.enableVertexAttribArray(hLoc.pos);
        gl.vertexAttribPointer(hLoc.pos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(hLoc.grp);
        gl.vertexAttribPointer(hLoc.grp, 1, gl.FLOAT, false, 24, 12);
        gl.enableVertexAttribArray(hLoc.bri);
        gl.vertexAttribPointer(hLoc.bri, 1, gl.FLOAT, false, 24, 16);
        gl.enableVertexAttribArray(hLoc.sd);
        gl.vertexAttribPointer(hLoc.sd, 1, gl.FLOAT, false, 24, 20);
        gl.uniformMatrix4fv(hLoc.uProjection, false, projMatrix);
        gl.uniformMatrix4fv(hLoc.uModel, false, modelMatrix);
        gl.uniformMatrix4fv(hLoc.uView, false, viewMatrix);
        gl.uniform1f(hLoc.uTime, timeSec);
        gl.uniform1f(hLoc.uPixelRatio, dpr);
        gl.uniform1f(hLoc.uLevel, t.level);
        gl.uniform1f(hLoc.uMouthOpen, mouthOpen);
        gl.uniform1f(hLoc.uMouthRound, mouthRound);
        gl.uniform1f(hLoc.uBlink, blinkVal);
        gl.uniform1f(hLoc.uSquint, eyeState.squint);
        gl.uniform1f(hLoc.uThinking, eyeState.thinking);
        gl.uniform1f(hLoc.uSpeaking, eyeState.speaking);
        gl.uniform2f(hLoc.uEyeLook, eyeState.lookX, eyeState.lookY);
        gl.drawArrays(gl.POINTS, 0, hubPointCount);
        gl.disableVertexAttribArray(hLoc.pos);
        gl.disableVertexAttribArray(hLoc.grp);
        gl.disableVertexAttribArray(hLoc.bri);
        gl.disableVertexAttribArray(hLoc.sd);
      }

      // PASS 4: Intense glowing crimson almond eye cores
      if (eyeProg && eyeVbo) {
        gl.useProgram(eyeProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, eyeVbo);
        gl.enableVertexAttribArray(eLoc.cor);
        gl.vertexAttribPointer(eLoc.cor, 2, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(eLoc.cen);
        gl.vertexAttribPointer(eLoc.cen, 3, gl.FLOAT, false, 24, 8);
        gl.enableVertexAttribArray(eLoc.sid);
        gl.vertexAttribPointer(eLoc.sid, 1, gl.FLOAT, false, 24, 20);
        gl.uniformMatrix4fv(eLoc.uProjection, false, projMatrix);
        gl.uniformMatrix4fv(eLoc.uModel, false, modelMatrix);
        gl.uniformMatrix4fv(eLoc.uView, false, viewMatrix);
        gl.uniform1f(eLoc.uTime, timeSec);
        gl.uniform1f(eLoc.uLevel, t.level);
        gl.uniform1f(eLoc.uBlink, blinkVal);
        gl.uniform1f(eLoc.uSquint, eyeState.squint);
        gl.uniform1f(eLoc.uThinking, eyeState.thinking);
        gl.uniform1f(eLoc.uSpeaking, eyeState.speaking);
        gl.uniform2f(eLoc.uEyeLook, eyeState.lookX, eyeState.lookY);
        gl.drawArrays(gl.TRIANGLES, 0, 12);
        gl.disableVertexAttribArray(eLoc.cor);
        gl.disableVertexAttribArray(eLoc.cen);
        gl.disableVertexAttribArray(eLoc.sid);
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
      if (bustVbo) gl.deleteBuffer(bustVbo);
      if (bustIbo) gl.deleteBuffer(bustIbo);
      if (hubVbo) gl.deleteBuffer(hubVbo);
      if (eyeVbo) gl.deleteBuffer(eyeVbo);
      for (const batch of ribBatches) {
        gl.deleteBuffer(batch.vb);
        gl.deleteBuffer(batch.ib);
      }
      if (bustProg) gl.deleteProgram(bustProg);
      if (ribProg) gl.deleteProgram(ribProg);
      if (hubProg) gl.deleteProgram(hubProg);
      if (eyeProg) gl.deleteProgram(eyeProg);
    };
  }, [reducedMotion, telemetryRef]);

  return (
    <canvas
      ref={canvasRef}
      className="neural-canvas"
      aria-label="Zod — escultura neural 3D em fibras sinápticas azul-elétrico com olhos carmesim responsiva à voz"
    />
  );
}
