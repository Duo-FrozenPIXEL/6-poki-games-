import * as THREE from 'three';
import { type MowerVisual, createPushMower } from '../mowers/MowerModel';
import type { MowerStats } from '../mowers/MowerDefinitions';
import { TITLE_BG } from '../ui/assets';

/** 3D-Hintergrund für Menü und Werkstatt: Mäher auf einer Drehscheibe. */
export class Showroom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private mower: MowerVisual | null = null;
  private readonly turntable = new THREE.Group();
  private angle = 0.6;
  private offsetX = 0;
  private backdrop: THREE.Texture | null = null;
  private aspect = 1;

  constructor() {
    // Gemalter Garten als Hintergrund (Fallback: dunkles Grün, solange er lädt oder fehlt).
    this.scene.background = new THREE.Color(0x142118);
    new THREE.TextureLoader().load(TITLE_BG, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.backdrop = tex;
      this.scene.background = tex;
      this.fitBackdrop();
    });
    // Warmes Abendlicht passend zum Hintergrundbild (Sonne hinten rechts).
    const hemi = new THREE.HemisphereLight(0xfff0d6, 0x3a5a2a, 1.5);
    const key = new THREE.DirectionalLight(0xffe2b8, 3.0);
    key.position.set(2.5, 4, 2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -2;
    key.shadow.camera.right = key.shadow.camera.top = 2;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xffc27a, 2.2);
    rim.position.set(-3, 2, -3);
    this.scene.add(hemi, key, rim);

    // Der Mäher steht direkt auf dem gemalten Rasen: unsichtbarer Boden, der nur den Schatten zeigt.
    const shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(2, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.45 }));
    shadowCatcher.receiveShadow = true;
    shadowCatcher.position.y = 0.002;
    this.scene.add(shadowCatcher, this.turntable);
  }

  setMower(stats: MowerStats, catcherLevel: number): void {
    if (this.mower) {
      this.turntable.remove(this.mower.root);
      this.mower.dispose();
    }
    this.mower = createPushMower(stats, catcherLevel);
    this.mower.root.position.z = -0.35;
    this.mower.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.turntable.add(this.mower.root);
  }

  /** Verschiebt das Bild, wenn links ein Panel liegt (Anteil der Breite). */
  setPanelOffset(fraction: number): void {
    this.offsetX = fraction;
  }

  /** Hintergrundbild wie CSS "background-size: cover" einpassen. */
  private fitBackdrop(): void {
    const tex = this.backdrop;
    const img = tex?.image as { width: number; height: number } | undefined;
    if (!tex || !img) return;
    const imgAspect = img.width / img.height;
    if (this.aspect > imgAspect) {
      tex.repeat.set(1, imgAspect / this.aspect);
    } else {
      // Bei schmalen Bildschirmen den rechten Teil (Haus, Beete) im Bild behalten.
      tex.repeat.set(this.aspect / imgAspect, 1);
    }
    tex.offset.set((1 - tex.repeat.x) * 0.6, (1 - tex.repeat.y) / 2);
  }

  resize(w: number, h: number): void {
    this.aspect = w / h;
    this.fitBackdrop();
    this.camera.aspect = w / h;
    if (this.offsetX > 0 && w > h) {
      this.camera.setViewOffset(w, h, -w * this.offsetX * 0.5, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    this.angle += dt * 0.25;
    this.turntable.rotation.y = this.angle;
    const portrait = this.camera.aspect < 1;
    const dist = portrait ? 5.2 : 3.7;
    this.camera.position.set(Math.sin(0.5) * dist, portrait ? 1.7 : 1.25, Math.cos(0.5) * dist);
    this.camera.lookAt(0, portrait ? 0.55 : 0.5, 0);
    this.mower?.update(dt, 0, 0);
  }
}
