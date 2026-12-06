import * as THREE from 'three';
import type { Bounds } from '../grass/shapes';

/*
 * Vorberechnete Bodenschatten.
 *
 * Haus, Bäume, Zaun usw. stehen still und die Sonne auch – ihre Schatten auf dem Boden werden deshalb
 * einmal beim Laden in eine grobe, weichgezeichnete Textur gerendert (R = Sonnenlicht 0..1). Boden-
 * materialien (Gras, Rasenboden, Wege, Straße) lesen diese Textur und dämpfen damit nur das direkte
 * Sonnenlicht. Zur Laufzeit gibt es keinen Schatten-Pass mehr.
 *
 * Zusätzlich ein weicher Kontaktschatten-Kreis (uBlob) unter dem Mäher, im selben Shader-Code.
 */

export interface BakedShadowUniforms {
  uBSTex: { value: THREE.Texture };
  /** minX, minZ, sizeX, sizeZ */
  uBSBounds: { value: THREE.Vector4 };
  uBSEnabled: { value: number };
  /** x, z, Radius, Stärke */
  uBlob: { value: THREE.Vector4 };
}

/** Schatten-Bodenebene liegt knapp über y = 0; alles darunter wird nicht gebacken. */
const BAKE_PLANE_Y = 0.02;
/** Meshes, deren Oberkante darunter liegt, gelten als Boden und bekommen den Bodenschatten. */
const GROUND_MAX_Y = 0.3;
const BAKE_LAYER = 1;

let whiteTex: THREE.DataTexture | null = null;
function white(): THREE.DataTexture {
  if (!whiteTex) {
    whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    whiteTex.needsUpdate = true;
  }
  return whiteTex;
}

export function createBakedShadowUniforms(): BakedShadowUniforms {
  return {
    uBSTex: { value: white() },
    uBSBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
    uBSEnabled: { value: 0 },
    uBlob: { value: new THREE.Vector4(0, 0, 0.5, 0) },
  };
}

// ------------------------------------------------------------------ Shader-Patch

const BS_VERTEX_HEADER = /* glsl */ `
varying vec3 vBSWorld;
`;

const BS_VERTEX_BODY = /* glsl */ `
{
  vec4 bsPos = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  bsPos = instanceMatrix * bsPos;
  #endif
  vBSWorld = (modelMatrix * bsPos).xyz;
}
`;

const BS_FRAGMENT_HEADER = /* glsl */ `
uniform sampler2D uBSTex;
uniform vec4 uBSBounds;
uniform float uBSEnabled;
uniform vec4 uBlob;
varying vec3 vBSWorld;

float bsSun(vec2 p) {
  vec2 uv = (p - uBSBounds.xy) / uBSBounds.zw;
  if (uBSEnabled < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  return texture2D(uBSTex, vec2(uv.x, 1.0 - uv.y)).r;
}

float bsBlob(vec2 p) {
  float d = length(p - uBlob.xy);
  return 1.0 - uBlob.w * (1.0 - smoothstep(uBlob.z * 0.3, uBlob.z, d));
}
`;

const BS_LIGHTS = /* glsl */ `
{
  float bsS = bsSun(vBSWorld.xz);
  float bsB = bsBlob(vBSWorld.xz);
  reflectedLight.directDiffuse *= bsS * bsB;
  reflectedLight.directSpecular *= bsS * bsB;
  reflectedLight.indirectDiffuse *= mix(1.0, bsB, 0.6);
}
`;

/** Hängt den Bodenschatten an ein beleuchtetes Material (behält vorhandene onBeforeCompile-Patches). */
export function patchBakedShadow(material: THREE.Material, uniforms: BakedShadowUniforms): void {
  if (material.userData.bakedShadow) return;
  material.userData.bakedShadow = true;
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BS_VERTEX_HEADER}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${BS_VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${BS_FRAGMENT_HEADER}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${BS_LIGHTS}`);
  };
  material.customProgramCacheKey = function () {
    return `${prevKey.call(this)}|baked-shadow-v1`;
  };
  material.needsUpdate = true;
}

function isLit(m: THREE.Material): boolean {
  const x = m as THREE.Material & { isMeshStandardMaterial?: boolean; isMeshLambertMaterial?: boolean; isMeshPhongMaterial?: boolean };
  return !!(x.isMeshStandardMaterial || x.isMeshLambertMaterial || x.isMeshPhongMaterial);
}

/**
 * Bodenschatten auf alle bodennahen Empfänger unter `root` anwenden.
 * Meshes mit userData.bakedShadowReceiver (Gras, Rasenboden) werden direkt gepatcht; andere bodennahe
 * Meshes bekommen eine gepatchte Kopie ihres Materials (Materialien sind oft geteilt, z. B. mit dem Mäher).
 * Gibt die erzeugten Kopien zurück, damit sie mit dem Level freigegeben werden können.
 */
export function applyBakedShadow(root: THREE.Object3D, uniforms: BakedShadowUniforms): THREE.Material[] {
  root.updateMatrixWorld(true);
  const clones = new Map<THREE.Material, THREE.Material>();
  const box = new THREE.Box3();
  const swap = (m: THREE.Material): THREE.Material => {
    if (!isLit(m) || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return m;
    let c = clones.get(m);
    if (!c) {
      c = m.clone();
      patchBakedShadow(c, uniforms);
      clones.set(m, c);
    }
    return c;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.receiveShadow) return;
    if (mesh.userData.bakedShadowReceiver) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) patchBakedShadow(m, uniforms);
      return;
    }
    box.setFromObject(mesh);
    if (box.isEmpty() || box.max.y > GROUND_MAX_Y) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return [...clones.values()];
}

// ------------------------------------------------------------------ Bake

const BLUR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uStep;
uniform float uSigma;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  float wsum = 0.0;
  for (int i = -8; i <= 8; i++) {
    float fi = float(i);
    float w = exp(-0.5 * fi * fi / (uSigma * uSigma));
    sum += texture2D(tSrc, vUv + uStep * fi).r * w;
    wsum += w;
  }
  float v = sum / wsum;
  gl_FragColor = vec4(v, v, v, 1.0);
}
`;

export interface BakeOptions {
  /** Kantenlänge eines Schatten-Texels in Metern. */
  texelSize: number;
  /** Auflösung der (temporären) Schattenkarte der Sonne. */
  shadowMapSize: number;
  /** Weichzeichnung (Gauß-Sigma) in Metern. */
  blurMeters?: number;
}

/**
 * Rendert die Schatten aller Schattenwerfer unter `casters` auf eine Bodenebene über `bounds`
 * und schreibt das Ergebnis (weichgezeichnet) in `uniforms`. Gibt das Render-Target zurück (zum Freigeben).
 */
export function bakeShadow(
  renderer: THREE.WebGLRenderer,
  casters: THREE.Object3D,
  sunDir: THREE.Vector3,
  bounds: Bounds,
  opts: BakeOptions,
  uniforms: BakedShadowUniforms,
): THREE.WebGLRenderTarget {
  const sizeX = bounds.maxX - bounds.minX;
  const sizeZ = bounds.maxZ - bounds.minZ;
  const cx = bounds.minX + sizeX / 2;
  const cz = bounds.minZ + sizeZ / 2;
  const maxTex = Math.min(2048, renderer.capabilities.maxTextureSize);
  const w = THREE.MathUtils.clamp(Math.ceil(sizeX / opts.texelSize), 8, maxTex);
  const h = THREE.MathUtils.clamp(Math.ceil(sizeZ / opts.texelSize), 8, maxTex);
  const rtOpts = {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: true,
  };
  const rtA = new THREE.WebGLRenderTarget(w, h, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: false });
  rtA.texture.colorSpace = THREE.NoColorSpace;
  rtB.texture.colorSpace = THREE.NoColorSpace;

  // Szene: Schattenwerfer (Ebene 0, nur im Schatten-Pass) + Empfangsebene (Ebene 1, nur in der Bake-Kamera)
  const scene = new THREE.Scene();
  const prevParent = casters.parent;
  scene.add(casters);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.layers.enable(BAKE_LAYER);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.shadowMapSize, opts.shadowMapSize);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  // Schattenkamera nutzt ihre eigenen Ebenen, sobald dort mehr als Ebene 0 gesetzt ist → nur Ebene 0 rendern
  sun.shadow.camera.layers.set(0);
  sun.shadow.camera.layers.enable(31);
  const r = Math.hypot(sizeX, sizeZ) / 2 + 4;
  sun.target.position.set(cx, 0, cz);
  sun.position.set(cx, 0, cz).addScaledVector(sunDir, 80);
  const sc = sun.shadow.camera;
  sc.left = -r;
  sc.right = r;
  sc.top = r;
  sc.bottom = -r;
  sc.near = 1;
  sc.far = 200;
  sc.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const planeGeo = new THREE.PlaneGeometry(sizeX, sizeZ).rotateX(-Math.PI / 2);
  const planeMat = new THREE.ShadowMaterial({ opacity: 1, depthWrite: false });
  const plane = new THREE.Mesh(planeGeo, planeMat);
  plane.position.set(cx, BAKE_PLANE_Y, cz);
  plane.receiveShadow = true;
  plane.layers.set(BAKE_LAYER);
  scene.add(plane);

  const cam = new THREE.OrthographicCamera(-sizeX / 2, sizeX / 2, sizeZ / 2, -sizeZ / 2, 0.1, 10);
  cam.up.set(0, 0, -1); // Bildoben = −Z, Bildrechts = +X
  cam.position.set(cx, 5, cz);
  cam.lookAt(cx, 0, cz);
  cam.layers.set(BAKE_LAYER);
  cam.updateMatrixWorld();

  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  const prevShadowEnabled = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = true;
  renderer.autoClear = true;
  renderer.setClearColor(0xffffff, 1);

  // 1) Schatten auf Ebene (ShadowMaterial deckt Weiß mit Schwarz × Schattenanteil ab)
  renderer.setRenderTarget(rtA);
  renderer.render(scene, cam);

  // 2) Weichzeichnen (separabel, zweimal)
  const sigma = Math.max(0.6, (opts.blurMeters ?? 0.22) / opts.texelSize);
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: BLUR_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    uniforms: { tSrc: { value: rtA.texture }, uStep: { value: new THREE.Vector2(1 / w, 0) }, uSigma: { value: Math.min(sigma, 3.5) } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat);
  quad.frustumCulled = false;
  quad.layers.set(BAKE_LAYER); // gleiche Kamera wie oben, die nur diese Ebene sieht
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  renderer.setRenderTarget(rtB);
  renderer.render(quadScene, cam);
  blurMat.uniforms.tSrc.value = rtB.texture;
  blurMat.uniforms.uStep.value.set(0, 1 / h);
  renderer.setRenderTarget(rtA);
  renderer.render(quadScene, cam);

  // Zustand wiederherstellen und aufräumen
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.autoClear = prevAutoClear;
  renderer.shadowMap.enabled = prevShadowEnabled;
  scene.remove(casters);
  if (prevParent) prevParent.add(casters);
  sun.shadow.map?.dispose();
  sun.dispose();
  planeGeo.dispose();
  planeMat.dispose();
  quad.geometry.dispose();
  blurMat.dispose();
  rtB.dispose();

  uniforms.uBSTex.value = rtA.texture;
  uniforms.uBSBounds.value.set(bounds.minX, bounds.minZ, sizeX, sizeZ);
  uniforms.uBSEnabled.value = 1;
  return rtA;
}
