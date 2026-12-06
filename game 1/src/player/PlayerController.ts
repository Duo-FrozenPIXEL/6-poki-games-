import * as THREE from 'three';
import type { Input } from '../core/Input';
import { type PhysicsWorld, RAPIER, quatY } from '../core/Physics';
import type { Settings } from '../core/Settings';
import { type MowerVisual, createPushMower } from '../mowers/MowerModel';
import type { MowerStats } from '../mowers/MowerDefinitions';
import { mat, mesh } from '../render/materials';

const EYE_HEIGHT = 1.68;
const ARM_REACH = 0.4;

/**
 * Ego-Spieler, der einen Schiebemäher vor sich herschiebt.
 * Ein einziger kinematischer Quader-Kollider umfasst Spieler + Mäher.
 */
export class PlayerController {
  readonly rig = new THREE.Group();
  readonly head = new THREE.Group();
  readonly mower: MowerVisual;
  yaw: number;
  pitch = -0.42;
  /** Aktuelle Geschwindigkeit über Grund (m/s). */
  groundSpeed = 0;
  /** true für einen Frame, wenn der Mäher gegen ein Hindernis gefahren ist. */
  bumped = false;

  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly shape: RAPIER.Cuboid;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly colliderOffset: THREE.Vector3;
  private readonly velocity = new THREE.Vector2();
  private bobPhase = 0;
  private bobAmount = 0;
  private readonly deckLocalZ: number;
  readonly cutRadius: number;
  private readonly shadowProxy: THREE.Mesh;
  private bumpCooldown = 0;

  constructor(
    private readonly physics: PhysicsWorld,
    readonly camera: THREE.PerspectiveCamera,
    readonly stats: MowerStats,
    catcherLevel: number,
    spawn: { x: number; z: number; yaw: number },
  ) {
    this.yaw = spawn.yaw;
    this.rig.position.set(spawn.x, 0, spawn.z);
    this.rig.rotation.y = this.yaw;
    this.head.position.y = EYE_HEIGHT;
    this.rig.add(this.head);
    this.head.add(camera);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);

    // Mäher vor dem Spieler
    this.mower = createPushMower(stats, catcherLevel);
    this.deckLocalZ = -(this.mower.handleReach + ARM_REACH);
    this.mower.root.position.set(0, 0, this.deckLocalZ);
    this.rig.add(this.mower.root);
    this.cutRadius = stats.cutWidth / 2 + 0.04;
    this.buildArms();

    // Schattenwerfer für den (unsichtbaren) Spielerkörper
    const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.shadowProxy = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 4, 8), proxyMat);
    this.shadowProxy.position.set(0, 0.85, 0.05);
    this.shadowProxy.castShadow = true;
    this.rig.add(this.shadowProxy);

    // Kollider: von 0.3 m hinter dem Spieler bis zur Deckvorderkante
    const deckFront = -this.deckLocalZ + (stats.cutWidth * 0.85 + 0.16) / 2 + 0.02;
    const back = 0.3;
    const halfLen = (deckFront + back) / 2;
    const centerZ = -(deckFront - back) / 2;
    const halfW = Math.max(0.3, stats.cutWidth / 2 + 0.08);
    this.colliderOffset = new THREE.Vector3(0, 0.55, centerZ);

    const world = physics.world;
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(spawn.x, 0, spawn.z)
      .setRotation(quatY(this.yaw));
    this.body = world.createRigidBody(bodyDesc);
    this.shape = new RAPIER.Cuboid(halfW, 0.5, halfLen);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfW, 0.5, halfLen).setTranslation(0, 0.55, centerZ);
    this.collider = world.createCollider(colDesc, this.body);
    this.controller = world.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.controller.disableAutostep();
    this.controller.disableSnapToGround();
    this.controller.setMaxSlopeClimbAngle(0.01);
    physics.step();
  }

  private buildArms(): void {
    const sleeve = mat(0x2c3e5a, { roughness: 0.9 });
    const glove = mat(0xd9892b, { roughness: 0.8 });
    const grips = [this.mower.gripLeft, this.mower.gripRight];
    grips.forEach((g, i) => {
      const side = i === 0 ? -1 : 1;
      const grip = new THREE.Vector3(g.x, g.y, g.z + this.deckLocalZ);
      const shoulder = new THREE.Vector3(side * 0.21, EYE_HEIGHT - 0.3, 0.02);
      const dir = new THREE.Vector3().subVectors(grip, shoulder);
      const len = dir.length();
      const arm = mesh(new THREE.CylinderGeometry(0.045, 0.06, len, 10), sleeve, true, false);
      arm.position.copy(shoulder).addScaledVector(dir, 0.5);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      this.rig.add(arm);
      const hand = mesh(new THREE.SphereGeometry(0.05, 12, 10), glove, true, false);
      hand.scale.set(1, 0.8, 1.3);
      hand.position.copy(grip).add(new THREE.Vector3(0, 0.012, 0));
      this.rig.add(hand);
      const cuff = mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.06, 10), glove, true, false);
      cuff.position.copy(grip).addScaledVector(dir, -0.09 / len);
      cuff.quaternion.copy(arm.quaternion);
      this.rig.add(cuff);
    });
  }

  /** Weltposition der Deckmitte. */
  deckPosition(out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    // lokales (0,0,deckLocalZ) rotiert um Y
    return out.set(this.rig.position.x + s * this.deckLocalZ, 0, this.rig.position.z + c * this.deckLocalZ);
  }

  forward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** Prüft, ob der Kollider bei einem anderen Yaw-Winkel frei wäre. */
  private canRotateTo(yaw: number): boolean {
    const p = this.body.translation();
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const o = this.colliderOffset;
    const pos = { x: p.x + o.x * c + o.z * s, y: o.y, z: p.z - o.x * s + o.z * c };
    let hit = false;
    this.physics.world.intersectionsWithShape(
      pos,
      quatY(yaw),
      this.shape,
      () => {
        hit = true;
        return false;
      },
      undefined,
      undefined,
      this.collider,
      this.body,
    );
    return !hit;
  }

  update(dt: number, input: Input, settings: Settings, speedLimit: number, touch: boolean): void {
    // Blickrichtung
    const look = input.consumeLook();
    const sens = (touch ? settings.touchSensitivity * 0.0042 : settings.mouseSensitivity * 0.0022);
    const dYaw = -look.dx * sens;
    this.pitch += (settings.invertY ? 1 : -1) * look.dy * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 0.45);
    if (dYaw !== 0) {
      const target = this.yaw + dYaw;
      if (this.canRotateTo(target)) {
        this.yaw = target;
      } else if (this.canRotateTo(this.yaw + dYaw * 0.3)) {
        this.yaw += dYaw * 0.3;
      }
    }

    // Bewegung (lokal: vorwärts = -Z)
    const move = input.move;
    const fwd = move.y >= 0 ? move.y : move.y * 0.65;
    const targetX = move.x * speedLimit * 0.55;
    const targetY = fwd * speedLimit;
    const accel = Math.abs(targetY) > Math.abs(this.velocity.y) ? 4.5 : 7;
    this.velocity.x += (targetX - this.velocity.x) * Math.min(1, dt * 7);
    this.velocity.y += (targetY - this.velocity.y) * Math.min(1, dt * accel);

    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    // vorwärts = (-s, -c), rechts = (c, -s)
    const wx = -s * this.velocity.y + c * this.velocity.x;
    const wz = -c * this.velocity.y - s * this.velocity.x;
    const desired = { x: wx * dt, y: 0, z: wz * dt };

    this.body.setNextKinematicRotation(quatY(this.yaw));
    this.controller.computeColliderMovement(this.collider, desired);
    const corrected = this.controller.computedMovement();
    const p = this.body.translation();
    const next = { x: p.x + corrected.x, y: 0, z: p.z + corrected.z };
    this.body.setNextKinematicTranslation(next);
    this.physics.step();

    const actual = Math.hypot(corrected.x, corrected.z) / Math.max(dt, 1e-4);
    const wanted = Math.hypot(wx, wz);
    this.bumpCooldown -= dt;
    this.bumped = false;
    if (wanted > 0.8 && actual < wanted * 0.35 && this.bumpCooldown <= 0) {
      this.bumped = true;
      this.bumpCooldown = 0.6;
    }
    // bei Blockade Geschwindigkeit abbauen
    if (wanted > 0.01 && actual < wanted * 0.5) this.velocity.multiplyScalar(0.85);
    this.groundSpeed = actual * Math.sign(this.velocity.y || 1);

    this.rig.position.set(next.x, 0, next.z);
    this.rig.rotation.y = this.yaw;

    // Kopfbewegung beim Gehen
    const speedAbs = Math.abs(actual);
    this.bobAmount += (Math.min(1, speedAbs / 1.5) - this.bobAmount) * Math.min(1, dt * 5);
    this.bobPhase += dt * (4 + speedAbs * 2.2);
    this.head.position.y = EYE_HEIGHT + Math.sin(this.bobPhase * 2) * 0.022 * this.bobAmount;
    this.head.position.x = Math.cos(this.bobPhase) * 0.018 * this.bobAmount;
    this.head.rotation.x = this.pitch;
    this.head.rotation.z = Math.cos(this.bobPhase) * 0.006 * this.bobAmount;
  }

  /** Feines Zittern der Kamera bei laufendem Motor. */
  applyEngineShake(time: number, amount: number): void {
    this.camera.position.set(Math.sin(time * 131) * amount, Math.sin(time * 167) * amount, 0);
  }

  dispose(): void {
    this.mower.dispose();
    this.rig.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    (this.shadowProxy.material as THREE.Material).dispose();
    this.head.remove(this.camera);
    this.physics.world.removeCharacterController(this.controller);
    this.physics.world.removeRigidBody(this.body);
  }
}
