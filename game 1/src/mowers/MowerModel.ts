import * as THREE from 'three';
import { boxGeo, mat, mesh } from '../render/materials';
import { cloneModel, localBounds } from '../render/models';
import type { MowerStats } from './MowerDefinitions';

/**
 * Schiebemäher: GLTF-Modell (public/models/mower.glb), mit prozeduralem Platzhalter als Rückfall.
 * Lokales System: Ursprung = Mitte des Mähdecks auf dem Boden, vorne = -Z, Griff Richtung +Z.
 */
export interface MowerVisual {
  root: THREE.Group;
  /** Lokale Position der Griffe (für Hände). */
  gripLeft: THREE.Vector3;
  gripRight: THREE.Vector3;
  /** Abstand Deckmitte → Griffmitte entlang +Z. */
  handleReach: number;
  setFill(f: number): void;
  setEngine(on: boolean): void;
  update(dt: number, groundSpeed: number, rpm: number): void;
  dispose(): void;
}

const RED = 0xc73b22;

function roundedRectShape(w: number, l: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -l / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + l - r);
  s.quadraticCurveTo(x + w, y + l, x + w - r, y + l);
  s.lineTo(x + r, y + l);
  s.quadraticCurveTo(x, y + l, x, y + l - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function tube(points: THREE.Vector3[], radius: number, material: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  return mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), material);
}

function labelTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1b1b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#f2b632';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPushMower(stats: MowerStats, catcherLevel = 0, withLabel = true): MowerVisual {
  return createModelMower(stats, catcherLevel) ?? createProceduralMower(stats, catcherLevel, withLabel);
}

function createProceduralMower(stats: MowerStats, catcherLevel: number, withLabel: boolean): MowerVisual {
  const root = new THREE.Group();
  root.name = 'push-mower';
  const body = new THREE.Group(); // vibriert bei laufendem Motor
  root.add(body);

  const deckW = stats.cutWidth + 0.1;
  const deckL = stats.cutWidth * 0.85 + 0.16;
  const deckY = 0.07;
  const deckH = 0.1;

  const red = mat(RED, { roughness: 0.38, metalness: 0.35 });
  const black = mat(0x161616, { roughness: 0.9 });
  const darkMetal = mat(0x2d2f31, { roughness: 0.45, metalness: 0.6 });
  const steel = mat(0x9aa1a6, { roughness: 0.3, metalness: 0.9 });
  const handleMat = mat(0x2a2a2a, { roughness: 0.4, metalness: 0.7 });

  // Mähdeck
  const deckGeo = new THREE.ExtrudeGeometry(roundedRectShape(deckW, deckL, 0.12), {
    depth: deckH,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 8,
  });
  deckGeo.rotateX(-Math.PI / 2);
  const deck = mesh(deckGeo, red);
  deck.position.y = deckY;
  body.add(deck);

  // Deck-Wölbung oben
  const dome = mesh(new THREE.CylinderGeometry(deckW * 0.36, deckW * 0.44, 0.05, 28), red);
  dome.position.set(0, deckY + deckH + 0.045, -0.02);
  body.add(dome);

  // Motor
  const engine = new THREE.Group();
  engine.position.set(0, deckY + deckH + 0.07, -0.02);
  body.add(engine);
  const block = mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.15, 20), darkMetal);
  block.position.y = 0.075;
  engine.add(block);
  const shroud = mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.07, 24), black);
  shroud.position.y = 0.185;
  engine.add(shroud);
  const airFilter = mesh(boxGeo(0.13, 0.08, 0.09), mat(0x3a3a3a, { roughness: 0.6 }));
  airFilter.position.set(-0.1, 0.12, 0.05);
  engine.add(airFilter);
  const fuelCap = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 14), mat(0xd8b21f, { roughness: 0.5 }));
  fuelCap.position.set(0.07, 0.235, 0.03);
  engine.add(fuelCap);
  const pullHandle = mesh(boxGeo(0.07, 0.02, 0.02), black);
  pullHandle.position.set(0.11, 0.2, 0.09);
  engine.add(pullHandle);
  if (withLabel) {
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.045),
      new THREE.MeshStandardMaterial({ map: labelTexture('RASENFUCHS'), roughness: 0.5 }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.222, 0);
    engine.add(label);
  }
  // Auspuff
  const exhaust = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 12), steel);
  exhaust.rotation.z = Math.PI / 2;
  exhaust.position.set(0.15, 0.06, -0.06);
  engine.add(exhaust);

  // Räder
  const wheels: THREE.Object3D[] = [];
  const tireGeoF = new THREE.CylinderGeometry(0.095, 0.095, 0.05, 22);
  tireGeoF.rotateZ(Math.PI / 2);
  const tireGeoR = new THREE.CylinderGeometry(0.11, 0.11, 0.055, 22);
  tireGeoR.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6);
  hubGeo.rotateZ(Math.PI / 2);
  for (const [side, front] of [
    [-1, true],
    [1, true],
    [-1, false],
    [1, false],
  ] as const) {
    const r = front ? 0.095 : 0.11;
    const w = new THREE.Group();
    w.position.set(side * (deckW / 2 + 0.008), r, front ? -deckL / 2 + 0.09 : deckL / 2 - 0.08);
    const tire = mesh(front ? tireGeoF : tireGeoR, black);
    const hub = mesh(hubGeo, mat(0xd2d2d2, { roughness: 0.4, metalness: 0.3 }));
    w.add(tire, hub);
    body.add(w);
    wheels.push(w);
  }

  // Holm (Griffbügel)
  const rearZ = deckL / 2 - 0.02;
  const handleReach = rearZ + 0.62;
  const gripY = 0.94;
  const gripHalf = 0.25;
  for (const side of [-1, 1]) {
    body.add(
      tube(
        [
          new THREE.Vector3(side * (deckW / 2 - 0.05), deckY + 0.08, rearZ - 0.06),
          new THREE.Vector3(side * (gripHalf - 0.02), 0.38, rearZ + 0.2),
          new THREE.Vector3(side * gripHalf, 0.7, rearZ + 0.45),
          new THREE.Vector3(side * gripHalf, gripY, handleReach),
        ],
        0.014,
        handleMat,
      ),
    );
  }
  const crossbar = mesh(new THREE.CylinderGeometry(0.014, 0.014, gripHalf * 2, 10), handleMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, gripY, handleReach);
  body.add(crossbar);
  const foam = mesh(new THREE.CylinderGeometry(0.02, 0.02, gripHalf * 2 - 0.04, 12), black);
  foam.rotation.z = Math.PI / 2;
  foam.position.copy(crossbar.position);
  body.add(foam);
  const midbar = mesh(new THREE.CylinderGeometry(0.011, 0.011, gripHalf * 2 - 0.02, 8), handleMat);
  midbar.rotation.z = Math.PI / 2;
  midbar.position.set(0, 0.62, rearZ + 0.4);
  body.add(midbar);

  // Sicherheitsbügel (wird bei laufendem Motor an den Griff gezogen)
  const bail = new THREE.Group();
  bail.position.set(0, gripY - 0.015, handleReach - 0.02);
  const bailMat = mat(0xe1b12c, { roughness: 0.4, metalness: 0.4 });
  bail.add(
    tube(
      [
        new THREE.Vector3(-gripHalf + 0.03, 0, 0),
        new THREE.Vector3(-gripHalf + 0.05, -0.04, -0.06),
        new THREE.Vector3(0, -0.06, -0.09),
        new THREE.Vector3(gripHalf - 0.05, -0.04, -0.06),
        new THREE.Vector3(gripHalf - 0.03, 0, 0),
      ],
      0.008,
      bailMat,
    ),
  );
  body.add(bail);

  // Fangkorb
  const catcher = buildCatcher(catcherLevel, black);
  catcher.bag.position.set(0, 0.2, rearZ + 0.24);
  body.add(catcher.bag);

  let engineOn = false;
  let bailT = 0;
  let wheelAngle = 0;
  let t = 0;

  const visual: MowerVisual = {
    root,
    gripLeft: new THREE.Vector3(-gripHalf + 0.06, gripY, handleReach),
    gripRight: new THREE.Vector3(gripHalf - 0.06, gripY, handleReach),
    handleReach,
    setFill: catcher.setFill,
    setEngine(on) {
      engineOn = on;
    },
    update(dt, groundSpeed, rpm) {
      t += dt;
      bailT += ((engineOn ? 1 : 0) - bailT) * Math.min(1, dt * 12);
      bail.rotation.x = -bailT * 0.75;
      wheelAngle -= (groundSpeed * dt) / 0.1;
      for (const w of wheels) w.rotation.x = wheelAngle;
      if (engineOn) {
        const amp = 0.0012 + rpm * 0.0012;
        body.position.set(Math.sin(t * 173) * amp, Math.sin(t * 211) * amp * 0.7, Math.sin(t * 157) * amp);
        body.rotation.z = Math.sin(t * 97) * amp * 0.6;
      } else {
        body.position.set(0, 0, 0);
        body.rotation.z = 0;
      }
    },
    dispose() {
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
      catcher.dispose();
    },
  };
  visual.setFill(0);
  return visual;
}

interface Catcher {
  bag: THREE.Group;
  setFill(f: number): void;
  dispose(): void;
}

/** Fangkorb mit Füllstandsanzeige auf dem Deckel (diegetisches UI). Ursprung = Korbmitte unten. */
function buildCatcher(catcherLevel: number, black: THREE.Material): Catcher {
  const catcherScale = 0.8 + Math.sqrt(catcherLevel) * 0.2; // Start klein, wächst degressiv
  const bag = new THREE.Group();
  bag.scale.set(catcherScale, catcherScale, catcherScale);
  const fabric = mat(0x34433a, { roughness: 1 });
  const bagBody = mesh(boxGeo(0.38, 0.26, 0.42), fabric);
  bagBody.position.set(0, 0.04, 0.02);
  bag.add(bagBody);
  const lid = mesh(boxGeo(0.4, 0.035, 0.44), black);
  lid.position.set(0, 0.185, 0.02);
  lid.rotation.x = -0.18;
  bag.add(lid);
  // Füllstandsanzeige auf dem Deckel (diegetisches UI)
  const gauge = new THREE.Group();
  gauge.position.set(0, 0.21, 0.02);
  gauge.rotation.x = -0.18;
  bag.add(gauge);
  const gaugeBg = mesh(boxGeo(0.26, 0.006, 0.05), mat(0xe8e8e0, { roughness: 0.4 }), false, false);
  gauge.add(gaugeBg);
  const gaugeFillMat = new THREE.MeshStandardMaterial({ color: 0x5fbf3a, roughness: 0.5, emissive: 0x112200 });
  const gaugeFill = mesh(boxGeo(0.25, 0.008, 0.04), gaugeFillMat, false, false);
  gaugeFill.position.y = 0.002;
  gauge.add(gaugeFill);

  const fillColor = new THREE.Color();
  const tmpGreen = new THREE.Color(0x5fbf3a);
  const tmpRed = new THREE.Color(0xe0402a);


  const setFill = (f: number) => {
    const c = Math.max(0.001, Math.min(1, f));
    gaugeFill.scale.x = c;
    gaugeFill.position.x = -0.125 * (1 - c);
    fillColor.copy(tmpGreen).lerp(tmpRed, Math.max(0, (c - 0.6) / 0.4));
    gaugeFillMat.color.copy(fillColor);
  };
  return { bag, setFill, dispose: () => gaugeFillMat.dispose() };
}

/** Grifthöhe des Modell-Mähers (Meter über Boden). */
const MODEL_GRIP_HEIGHT = 0.9;
/** Deckbreite, auf die das Modell zunächst gleichmäßig skaliert wird. */
const MODEL_BASE_DECK = 0.7;

function createModelMower(stats: MowerStats, catcherLevel: number): MowerVisual | null {
  const src = cloneModel('mower');
  if (!src) return null;
  const root = new THREE.Group();
  root.name = 'push-mower';
  const body = new THREE.Group(); // vibriert bei laufendem Motor
  root.add(body);
  const model = new THREE.Group(); // Skalierung + Position
  const orient = new THREE.Group(); // Drehung (innen, damit die Breitenskalierung achsparallel wirkt)
  orient.rotation.y = Math.PI; // Modell schaut nach +Z, im Spiel ist vorne -Z (Feinausrichtung unten)
  orient.add(src);
  model.add(orient);
  body.add(model);

  const deckMesh = src.getObjectByName('lm_red_met_0') ?? src;
  const handleMesh = src.getObjectByName('lm_grey_met_0') as THREE.Mesh | undefined;

  /** Holm-Vertices im Körper-System (gedreht, unskaliert). */
  const handleVerts = (): THREE.Vector3[] => {
    if (!handleMesh) return [];
    body.updateMatrixWorld(true);
    const pos = handleMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert().multiply(handleMesh.matrixWorld);
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(toBody));
    return out;
  };
  /** Mitte (in X) und mittleres Z der Holm-Vertices in einem Höhenband [lo, hi] (Anteil der Gesamthöhe). */
  const band = (verts: THREE.Vector3[], box: THREE.Box3, lo: number, hi: number) => {
    const h = box.max.y - box.min.y;
    let minX = Infinity;
    let maxX = -Infinity;
    let zSum = 0;
    let n = 0;
    for (const v of verts) {
      const f = (v.y - box.min.y) / h;
      if (f < lo || f > hi) continue;
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      zSum += v.z;
      n++;
    }
    return n ? { cx: (minX + maxX) / 2, half: (maxX - minX) / 2, z: zSum / n } : null;
  };

  // Das Modell steht in der Datei leicht schräg: so drehen, dass der Holm genau nach +Z zeigt
  {
    const box = localBounds(src, body);
    const deckBox = localBounds(deckMesh, body);
    const b = band(handleVerts(), box, 0.55, 0.85);
    if (b) {
      const dx = b.cx - (deckBox.min.x + deckBox.max.x) / 2;
      const dz = b.z - (deckBox.min.z + deckBox.max.z) / 2;
      orient.rotation.y += Math.atan2(-dx, dz);
    }
  }

  // Abmessungen nach dem Ausrichten
  const all = localBounds(src, body);
  const deck = localBounds(deckMesh, body);
  const deckCenterX = (deck.min.x + deck.max.x) / 2;
  const deckCenterZ = (deck.min.z + deck.max.z) / 2;
  // Griffbügel: breiteste Stelle im oberen Holmbereich (ganz oben sitzt nur der Gashebel)
  const grip = band(handleVerts(), all, 0.8, 0.97);
  const gripHalfRaw = grip?.half ?? (deck.max.x - deck.min.x) * 0.3;
  const gripZ = grip?.z ?? all.max.z;

  // Gleichmäßige Grundskalierung, dann Breite an die Schnittbreite und Höhe an die Grifthöhe anpassen
  const s = MODEL_BASE_DECK / (deck.max.x - deck.min.x);
  const kx = THREE.MathUtils.clamp((stats.cutWidth + 0.1) / MODEL_BASE_DECK, 0.75, 1.35);
  const ky = THREE.MathUtils.clamp(MODEL_GRIP_HEIGHT / ((all.max.y - all.min.y) * s), 0.9, 1.2);
  const sx = s * kx;
  const sy = s * ky;
  model.scale.set(sx, sy, s);
  model.position.set(-deckCenterX * sx, -all.min.y * sy, -deckCenterZ * s);

  const gripY = (all.max.y - all.min.y) * sy - 0.02;
  const handleReach = (gripZ - deckCenterZ) * s;
  const gripHalf = gripHalfRaw * sx;
  const deckRear = (deck.max.z - deckCenterZ) * s;

  // Fangkorb hinter dem Deck, zwischen den Holmen
  const black = mat(0x161616, { roughness: 0.9 });
  const catcher = buildCatcher(catcherLevel, black);
  catcher.bag.position.set(0, 0.16, deckRear + 0.2);
  body.add(catcher.bag);

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  let engineOn = false;
  let t = 0;
  const visual: MowerVisual = {
    root,
    gripLeft: new THREE.Vector3(-gripHalf + 0.05, gripY, handleReach),
    gripRight: new THREE.Vector3(gripHalf - 0.05, gripY, handleReach),
    handleReach,
    setFill: catcher.setFill,
    setEngine(on) {
      engineOn = on;
    },
    update(dt, _groundSpeed, rpm) {
      t += dt;
      if (engineOn) {
        const amp = 0.0012 + rpm * 0.0012;
        body.position.set(Math.sin(t * 173) * amp, Math.sin(t * 211) * amp * 0.7, Math.sin(t * 157) * amp);
        body.rotation.z = Math.sin(t * 97) * amp * 0.6;
      } else {
        body.position.set(0, 0, 0);
        body.rotation.z = 0;
      }
    },
    dispose() {
      // Modellgeometrie gehört dem Cache; nur den Fangkorb freigeben
      catcher.bag.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
      catcher.dispose();
    },
  };
  visual.setFill(0);
  return visual;
}
