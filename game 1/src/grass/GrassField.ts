import * as THREE from 'three';
import type { MowMap } from './MowMap';
import { createRng } from './shapes';

export interface GrassOptions {
  density: number;
  lodNear: number;
  lodFar: number;
  lodMinFraction: number;
  /** Ab dieser Distanz schrumpfen die Halme … */
  fadeStart: number;
  /** … bis sie hier verschwunden sind; weiter weg zeichnet nur noch der Rasenboden. */
  fadeEnd: number;
  standardMaterial: boolean;
  /** Basishöhe hoher Grashalme in Metern. */
  bladeHeight?: number;
  /**
   * baked = Gras-Eigenschatten aus einer vorberechneten Textur (verschwindet beim Mähen),
   * realtime = Gras wirft echte Schatten in die Schattenkarte der Sonne.
   */
  shadowMode?: 'baked' | 'realtime';
  /** Richtung vom Boden zur Sonne (für den vorberechneten Gras-Schatten). */
  sunDirection?: THREE.Vector3;
  chunkSize?: number;
  seed?: number;
}

interface Chunk {
  mesh: THREE.Mesh;
  geometry: THREE.InstancedBufferGeometry;
  cx: number;
  cz: number;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  total: number;
}

/** Gemeinsame Uniforms für Gras und Rasenboden. */
export interface GrassUniforms {
  uMowMap: { value: THREE.Texture };
  uMowBounds: { value: THREE.Vector4 };
  uTime: { value: number };
  uLod: { value: THREE.Vector2 };
  /** x = Beginn, y = Ende des Halm-Ausblendens (horizontale Distanz zur Kamera). */
  uFade: { value: THREE.Vector2 };
  uGrassShadow: { value: THREE.Texture | null };
  uGrassShadowOn: { value: number };
  uGrassShadowTile: { value: number };
}

const GRASS_VERTEX_HEADER = /* glsl */ `
attribute vec4 aOffset; // x, z, Rotation, Höhe
attribute vec2 aBlade;  // Zufallswert, Breite
uniform sampler2D uMowMap;
uniform vec4 uMowBounds;
uniform float uTime;
uniform vec2 uLod;
uniform vec2 uFade;
varying float vT;
varying float vRand;
varying float vMowed;
varying float vStripe;
varying vec2 vRoot;
`;

const GRASS_BEGINNORMAL = /* glsl */ `
vec2 gUv = (aOffset.xy - uMowBounds.xy) / uMowBounds.zw;
vec4 gMow = texture2D(uMowMap, gUv);
float gTall = gMow.r;
float gH = aOffset.w * gTall;
float gFadeH = 1.0;
vec2 gDir = gMow.ga * 2.0 - 1.0;
float gDirLen = length(gDir);
gDir = gDirLen > 0.08 ? gDir / gDirLen : vec2(0.0);
float gMowed = 1.0 - smoothstep(0.32, 0.62, gTall);
float gC = cos(aOffset.z);
float gS = sin(aOffset.z);
vec2 gToCam = cameraPosition.xz - aOffset.xy;
float gDist = length(gToCam);
gFadeH = 1.0 - smoothstep(uFade.x, uFade.y, gDist);
vT = position.y;
vRoot = aOffset.xy;
vRand = aBlade.x;
vMowed = gMowed;
vStripe = dot(gDir, gToCam / max(gDist, 0.001)) * gMowed;
vec3 objectNormal = normalize(mix(vec3(gS, 0.0, gC), vec3(0.0, 1.0, 0.0), 0.6));
`;

const GRASS_BEGIN_VERTEX = /* glsl */ `
float gT = position.y;
gH *= gFadeH;
float gWidth = aBlade.y * mix(1.0, 2.6, smoothstep(uLod.x, uLod.y, gDist));
vec3 gLocal = vec3(position.x * gWidth, 0.0, gT * gT * 0.28 * gH);
vec3 transformed = vec3(gLocal.x * gC + gLocal.z * gS, gT * gH, -gLocal.x * gS + gLocal.z * gC);
transformed.xz += gDir * gMowed * gT * gH * 0.55;
transformed += vec3(aOffset.x, 0.0, aOffset.y);
`;

const GRASS_FRAGMENT_HEADER = /* glsl */ `
uniform sampler2D uGrassShadow;
uniform float uGrassShadowOn;
uniform float uGrassShadowTile;
varying vec2 vRoot;
varying float vT;
varying float vRand;
varying float vMowed;
varying float vStripe;
`;

const GRASS_COLOR_FRAGMENT = /* glsl */ `
vec3 gBase = vec3(0.005, 0.05, 0.004);
vec3 gTip = mix(vec3(0.03, 0.24, 0.006), vec3(0.06, 0.36, 0.01), vRand);
vec3 gCol = mix(gBase, gTip, smoothstep(0.0, 1.0, vT));
gCol *= 0.8 + 0.4 * vRand;
gCol = mix(gCol, gCol * vec3(0.95, 1.08, 0.9), vMowed * vT);
gCol *= 1.0 - 0.32 * vStripe;
diffuseColor.rgb = gCol * 0.7;
`;

/**
 * Vorberechneter Gras-Eigenschatten: Halme liegen im Schatten ihrer Nachbarn, unten stärker als an der
 * Spitze. Hängt an der Halmhöhe – gemähtes Gras hat ihn nicht mehr.
 */
const GRASS_SHADOW_LIGHTS = /* glsl */ `
if (uGrassShadowOn > 0.5) {
  float gsTex = texture2D(uGrassShadow, vRoot / uGrassShadowTile).r;
  float gsDepth = 1.0 - vT;
  float gsAmt = (1.0 - vMowed) * mix(0.3, 1.0, gsDepth);
  float gsF = mix(1.0, gsTex * mix(1.0, 0.5, gsDepth * gsDepth), gsAmt);
  reflectedLight.directDiffuse *= gsF;
  reflectedLight.directSpecular *= gsF;
  reflectedLight.indirectDiffuse *= mix(1.0, gsF, 0.5);
}
`;

/** Kantenlänge der kachelbaren Gras-Schattentextur in Metern. */
const GRASS_SHADOW_TILE = 3.2;
const GRASS_SHADOW_RES = 128;

/** Periodisches Wertrauschen auf einem n×n-Gitter (kachelbar), Ergebnis 0..1. */
function periodicNoise(rng: () => number, cells: number, res: number): Float32Array {
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng();
  const out = new Float32Array(res * res);
  for (let y = 0; y < res; y++) {
    const fy = (y / res) * cells;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < res; x++) {
      const fx = (x / res) * cells;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = lattice[(y0 % cells) * cells + (x0 % cells)];
      const b = lattice[(y0 % cells) * cells + ((x0 + 1) % cells)];
      const c = lattice[((y0 + 1) % cells) * cells + (x0 % cells)];
      const d = lattice[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)];
      out[y * res + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}

/**
 * Gras-Schatten einmal vorberechnen: zufällige Halmbüschel als Höhenfeld, Schatten per Strahl Richtung
 * Sonne, leicht weichgezeichnet. Kachelbar (Welt-XZ / GRASS_SHADOW_TILE). R = Sonnenlicht 0..1.
 */
export function createGrassShadowTexture(sunDir: THREE.Vector3, bladeHeight: number, seed: number): THREE.DataTexture {
  const res = GRASS_SHADOW_RES;
  const texel = GRASS_SHADOW_TILE / res;
  const rng = createRng(seed);
  const coarse = periodicNoise(rng, 12, res);
  const mid = periodicNoise(rng, 28, res);
  const height = new Float32Array(res * res);
  for (let i = 0; i < height.length; i++) {
    const n = coarse[i] * 0.55 + mid[i] * 0.3 + rng() * 0.15;
    height[i] = bladeHeight * (0.45 + n * 0.9);
  }
  const horiz = Math.hypot(sunDir.x, sunDir.z) || 1e-4;
  const dx = sunDir.x / horiz;
  const dz = sunDir.z / horiz;
  const slope = Math.max(0.15, sunDir.y / horiz);
  const steps = Math.ceil((bladeHeight * 1.4) / slope / texel);
  const sample = (x: number, z: number): number => {
    const ix = ((Math.round(x) % res) + res) % res;
    const iz = ((Math.round(z) % res) + res) % res;
    return height[iz * res + ix];
  };
  const lit = new Float32Array(res * res);
  for (let z = 0; z < res; z++) {
    for (let x = 0; x < res; x++) {
      const h0 = height[z * res + x] * 0.55;
      let occ = 0;
      for (let s = 1; s <= steps; s++) {
        const over = sample(x + dx * s, z + dz * s) - (h0 + s * texel * slope);
        if (over > occ) occ = over;
      }
      lit[z * res + x] = 1 - 0.8 * Math.min(1, occ / (bladeHeight * 0.35));
    }
  }
  const data = new Uint8Array(res * res * 4);
  for (let z = 0; z < res; z++) {
    for (let x = 0; x < res; x++) {
      let sum = 0;
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) sum += lit[(((z + oz) % res + res) % res) * res + (((x + ox) % res + res) % res)];
      }
      const v = Math.round((sum / 9) * 255);
      const i = (z * res + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, res, res);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createGrassUniforms(mowMap: MowMap, lodNear: number, lodFar: number, fadeStart = 1e4, fadeEnd = 1e4 + 1): GrassUniforms {
  return {
    uMowMap: { value: mowMap.texture },
    uMowBounds: { value: mowMap.boundsVec },
    uTime: { value: 0 },
    uLod: { value: new THREE.Vector2(lodNear, lodFar) },
    uFade: { value: new THREE.Vector2(fadeStart, fadeEnd) },
    uGrassShadow: { value: null },
    uGrassShadowOn: { value: 0 },
    uGrassShadowTile: { value: GRASS_SHADOW_TILE },
  };
}

/** Ein Halm: 3 Segmente + Spitze, beidseitig (zwei Windungsrichtungen, gleiche Normalen). */
function createBladeGeometry(): THREE.BufferGeometry {
  const levels = [0, 0.38, 0.72];
  const widths = [1, 0.82, 0.55];
  const pos: number[] = [];
  for (let l = 0; l < levels.length; l++) {
    pos.push(-0.5 * widths[l], levels[l], 0, 0.5 * widths[l], levels[l], 0);
  }
  pos.push(0, 1, 0);
  const idx: number[] = [];
  for (let l = 0; l < levels.length - 1; l++) {
    const a = l * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const top = (levels.length - 1) * 2;
  idx.push(top, top + 1, top + 2);
  const front = idx.length;
  for (let i = 0; i < front; i += 3) idx.push(idx[i], idx[i + 2], idx[i + 1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  geo.setIndex(idx);
  return geo;
}

export class GrassField {
  readonly group = new THREE.Group();
  readonly uniforms: GrassUniforms;
  readonly bladeCount: number;
  private readonly chunks: Chunk[] = [];
  private readonly material: THREE.Material;
  private readonly depthMaterial: THREE.MeshDepthMaterial | null = null;
  private readonly shadowTexture: THREE.DataTexture | null = null;
  private readonly blade: THREE.BufferGeometry;
  private readonly opts: Required<GrassOptions>;
  private readonly camPos = new THREE.Vector3();

  constructor(mowMap: MowMap, options: GrassOptions) {
    this.opts = {
      bladeHeight: 0.24,
      chunkSize: 5,
      seed: 1234,
      shadowMode: 'baked',
      sunDirection: new THREE.Vector3(0.4, 0.8, 0.3).normalize(),
      ...options,
    };
    this.uniforms = createGrassUniforms(mowMap, this.opts.lodNear, this.opts.lodFar, this.opts.fadeStart, this.opts.fadeEnd);
    this.blade = createBladeGeometry();
    this.material = this.createMaterial();
    const realtime = this.opts.shadowMode === 'realtime';
    if (realtime) {
      this.depthMaterial = this.createDepthMaterial();
    } else {
      this.shadowTexture = createGrassShadowTexture(this.opts.sunDirection, this.opts.bladeHeight, this.opts.seed + 71);
      this.uniforms.uGrassShadow.value = this.shadowTexture;
      this.uniforms.uGrassShadowOn.value = 1;
    }
    this.group.name = 'grass';

    const rng = createRng(this.opts.seed);
    const cs = this.opts.chunkSize;
    const minX = mowMap.minX;
    const minZ = mowMap.minZ;
    const nx = Math.ceil(mowMap.sizeX / cs);
    const nz = Math.ceil(mowMap.sizeZ / cs);
    let total = 0;

    for (let cz = 0; cz < nz; cz++) {
      for (let cx = 0; cx < nx; cx++) {
        const x0 = minX + cx * cs;
        const z0 = minZ + cz * cs;
        const w = Math.min(cs, mowMap.minX + mowMap.sizeX - x0);
        const d = Math.min(cs, mowMap.minZ + mowMap.sizeZ - z0);
        const candidates = Math.round(w * d * this.opts.density);
        const offsets: number[] = [];
        const blades: number[] = [];
        for (let n = 0; n < candidates; n++) {
          const x = x0 + rng() * w;
          const z = z0 + rng() * d;
          if (!mowMap.isLawn(x, z)) continue;
          const r = rng();
          offsets.push(x, z, rng() * Math.PI * 2, this.opts.bladeHeight * (0.7 + rng() * 0.6));
          blades.push(r, 0.032 + rng() * 0.026);
        }
        const count = offsets.length / 4;
        if (count === 0) continue;
        total += count;

        const geo = new THREE.InstancedBufferGeometry();
        geo.index = this.blade.index;
        geo.setAttribute('position', this.blade.getAttribute('position'));
        geo.setAttribute('normal', this.blade.getAttribute('normal'));
        geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(offsets), 4));
        geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(new Float32Array(blades), 2));
        geo.instanceCount = count;
        const centerX = x0 + w / 2;
        const centerZ = z0 + d / 2;
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(centerX, 0.2, centerZ), Math.hypot(w, d) / 2 + 0.6);
        geo.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - 0.3, 0, z0 - 0.3), new THREE.Vector3(x0 + w + 0.3, 0.6, z0 + d + 0.3));

        const mesh = new THREE.Mesh(geo, this.material);
        mesh.receiveShadow = true;
        mesh.userData.bakedShadowReceiver = true;
        // Schattenwurf schaltet die Session erst nach dem Vorberechnen ein (sonst landet Gras im Bodenschatten)
        mesh.castShadow = false;
        if (this.depthMaterial) mesh.customDepthMaterial = this.depthMaterial;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        this.chunks.push({ mesh, geometry: geo, cx: centerX, cz: centerZ, minX: x0, minZ: z0, maxX: x0 + w, maxZ: z0 + d, total: count });
      }
    }
    this.bladeCount = total;
  }

  private createMaterial(): THREE.Material {
    const mat = this.opts.standardMaterial
      ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0 })
      : new THREE.MeshLambertMaterial();
    mat.side = THREE.FrontSide;
    mat.defines = { NO_SATURATE: '' };
    const uniforms = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${GRASS_VERTEX_HEADER}`)
        .replace('#include <beginnormal_vertex>', GRASS_BEGINNORMAL)
        .replace('#include <begin_vertex>', GRASS_BEGIN_VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${GRASS_FRAGMENT_HEADER}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${GRASS_COLOR_FRAGMENT}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${GRASS_SHADOW_LIGHTS}`);
    };
    mat.customProgramCacheKey = () => 'grass-blades-v5';
    return mat;
  }

  /** Tiefenmaterial für die Schattenkarte: gleiche Halmform wie beim Zeichnen, ohne LOD-Verbreiterung. */
  private createDepthMaterial(): THREE.MeshDepthMaterial {
    const mat = new THREE.MeshDepthMaterial();
    const uniforms = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${GRASS_VERTEX_HEADER}`)
        .replace('#include <begin_vertex>', `${GRASS_BEGINNORMAL}\ngDist = 0.0;\ngFadeH = 1.0;\n${GRASS_BEGIN_VERTEX}`);
    };
    mat.customProgramCacheKey = () => 'grass-depth-v2';
    return mat;
  }

  /**
   * LOD je Chunk: weiter entfernte Chunks rendern nur einen Teil ihrer (zufällig sortierten) Halme;
   * Chunks komplett hinter fadeEnd werden gar nicht gezeichnet (dort sind alle Halme auf Höhe 0 geschrumpft).
   */
  update(camera: THREE.Camera, time: number): void {
    this.uniforms.uTime.value = time;
    // Die Kamera hängt im Kopf des Spielers: Weltposition statt lokaler Position verwenden
    camera.getWorldPosition(this.camPos);
    const px = this.camPos.x;
    const pz = this.camPos.z;
    const { lodNear, lodFar, lodMinFraction, chunkSize, fadeEnd } = this.opts;
    const half = chunkSize * 0.5;
    for (const c of this.chunks) {
      // Kleinster Abstand Kamera → Chunk-Rechteck (Halme stehen innerhalb, die Spitzen kippen max. ~0.3 m heraus)
      const ex = Math.max(c.minX - px, 0, px - c.maxX);
      const ez = Math.max(c.minZ - pz, 0, pz - c.maxZ);
      const visible = Math.hypot(ex, ez) < fadeEnd + 0.3;
      c.mesh.visible = visible;
      if (!visible) continue;
      const d = Math.max(0, Math.hypot(c.cx - px, c.cz - pz) - half);
      let f = 1;
      if (d > lodNear) {
        const t = Math.min(1, (d - lodNear) / (lodFar - lodNear));
        f = 1 + (lodMinFraction - 1) * Math.sqrt(t);
      }
      c.geometry.instanceCount = Math.max(1, Math.floor(c.total * f));
    }
  }

  dispose(): void {
    for (const c of this.chunks) c.geometry.dispose();
    this.blade.dispose();
    this.material.dispose();
    this.depthMaterial?.dispose();
    this.shadowTexture?.dispose();
  }
}

/** Wertrauschen + Helligkeitsfaktoren für den Fern-Rasen (Boden statt Halme). */
const LAWN_NOISE = /* glsl */ `
#define FAR_TALL 0.4
#define FAR_MOWED 0.8
#define FAR_SHADOW 0.8
float lawnHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lawnNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lawnHash(i), lawnHash(i + vec2(1.0, 0.0)), f.x), mix(lawnHash(i + vec2(0.0, 1.0)), lawnHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** Material für den Boden unter dem Rasen: zeigt Mähstreifen und dunkleren Untergrund unter hohem Gras. */
export function createLawnGroundMaterial(uniforms: GrassUniforms, map: THREE.Texture, standard: boolean): THREE.Material {
  const mat = standard
    ? new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 })
    : new THREE.MeshLambertMaterial({ map });
  mat.defines = { NO_SATURATE: '' };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vGWorld;\nuniform sampler2D uMowMap;\nuniform vec4 uMowBounds;\nuniform vec2 uFade;\nuniform sampler2D uGrassShadow;\nuniform float uGrassShadowOn;\nuniform float uGrassShadowTile;\n${LAWN_NOISE}`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        vec4 gMow = texture2D(uMowMap, (vGWorld.xz - uMowBounds.xy) / uMowBounds.zw);
        float gLawn = gMow.b;
        float gMowed = (1.0 - smoothstep(0.32, 0.62, gMow.r)) * gLawn;
        vec2 gDir = gMow.ga * 2.0 - 1.0;
        float gLen = length(gDir);
        gDir = gLen > 0.08 ? gDir / gLen : vec2(0.0);
        vec2 gToCam = normalize(cameraPosition.xz - vGWorld.xz + 1e-4);
        float gStripe = dot(gDir, gToCam) * gMowed;
        vec3 gLawnCol = mix(vec3(0.008, 0.06, 0.006), vec3(0.03, 0.2, 0.008), gMowed);
        gLawnCol *= 0.5 * (1.0 - 0.32 * gStripe);
        // Fern-Rasen: dort stehen keine Halme mehr, der Boden übernimmt ihr Aussehen (Halmspitzen bzw. gemähte Halme)
        float gFar = smoothstep(uFade.x, uFade.y, length(cameraPosition.xz - vGWorld.xz));
        float gN = lawnNoise(vGWorld.xz * 1.9) * 0.65 + lawnNoise(vGWorld.xz * 6.1) * 0.35;
        vec3 gFarTall = mix(vec3(0.03, 0.24, 0.006), vec3(0.06, 0.36, 0.01), gN) * (0.6 + 0.8 * gN) * FAR_TALL;
        vec3 gFarMowed = gFarTall * vec3(0.95, 1.08, 0.9) * FAR_MOWED;
        vec3 gFarCol = mix(gFarTall, gFarMowed, gMowed) * (1.0 - 0.32 * gStripe);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(gLawnCol, gFarCol, gFar), gLawn);
        `,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        if (uGrassShadowOn > 0.5) {
          float gsTall = gLawn * smoothstep(0.32, 0.62, gMow.r);
          float gsTex = texture2D(uGrassShadow, vGWorld.xz / uGrassShadowTile).r;
          // nah: Boden tief unter den Halmen; fern: wie die oberen Halmabschnitte
          float gsF = mix(1.0, mix(gsTex * 0.45, gsTex * 0.95, gFar), gsTall * mix(1.0, FAR_SHADOW, gFar));
          reflectedLight.directDiffuse *= gsF;
          reflectedLight.directSpecular *= gsF;
          reflectedLight.indirectDiffuse *= mix(1.0, gsF, 0.5);
        }
        `,
      );
  };
  mat.customProgramCacheKey = () => 'lawn-ground-v3';
  return mat;
}
