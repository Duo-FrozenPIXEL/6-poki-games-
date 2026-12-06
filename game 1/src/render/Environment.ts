import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import type { QualityPreset } from '../core/Settings';
import type { Bounds } from '../grass/shapes';

export interface SunConfig {
  elevation: number; // Grad
  azimuth: number; // Grad
}

/** Himmel, Sonne, Umgebungslicht, Nebel. */
export class Environment {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly sky: Sky;
  private envMap: THREE.Texture | null = null;
  private readonly sunDir = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    preset: QualityPreset,
    sunCfg: SunConfig = { elevation: 38, azimuth: 150 },
  ) {
    const phi = THREE.MathUtils.degToRad(90 - sunCfg.elevation);
    const theta = THREE.MathUtils.degToRad(sunCfg.azimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);

    this.sky = new Sky();
    this.sky.scale.setScalar(900);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3;
    u.rayleigh.value = 1.2;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    u.cloudCoverage.value = 0.35;
    u.cloudDensity.value = 0.45;
    u.sunPosition.value.copy(this.sunDir);
    scene.add(this.sky);

    // Umgebungs-Reflexionen aus dem Himmel
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyCopy = new Sky();
    skyCopy.scale.setScalar(900);
    for (const key of Object.keys(u)) skyCopy.material.uniforms[key].value = u[key].value;
    skyCopy.material.uniforms.showSunDisc.value = 0;
    envScene.add(skyCopy);
    this.envMap = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();
    skyCopy.geometry.dispose();
    skyCopy.material.dispose();
    scene.environment = this.envMap;
    scene.environmentIntensity = 0.55;

    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x56682c, 1.15);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d8, 3.1);
    this.sun.castShadow = preset.shadows;
    this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun);
    scene.add(this.sun.target);

    scene.fog = new THREE.Fog(0xc4d6e0, 60, 300);
  }

  /** Einheitsvektor vom Boden zur Sonne. */
  get sunDirection(): THREE.Vector3 {
    return this.sunDir;
  }

  /** Schattenkamera an das Grundstück anpassen. */
  fitShadow(bounds: Bounds): void {
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    const r = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2 + 4;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx, 0, cz).addScaledVector(this.sunDir, 80);
    const cam = this.sun.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 1;
    cam.far = 200;
    cam.updateProjectionMatrix();
    this.sun.target.updateMatrixWorld();
  }

  update(time: number): void {
    this.sky.material.uniforms.time.value = time;
  }

  dispose(): void {
    this.scene.remove(this.sky, this.sun, this.sun.target, this.hemi);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sun.shadow.map?.dispose();
    this.envMap?.dispose();
    this.scene.environment = null;
  }
}
