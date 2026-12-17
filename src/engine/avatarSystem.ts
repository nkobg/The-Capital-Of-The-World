import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AvatarProfileConfig } from '../config/gameConfig';

const sharedDraco = new DRACOLoader();
sharedDraco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const sharedGltfLoader = new GLTFLoader();
sharedGltfLoader.setDRACOLoader(sharedDraco);
const sharedTexLoader = new THREE.TextureLoader();

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDefaultFaceTexture(skinTone: string, hairColor: string, isPartner: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek warmth
  ctx.fillStyle = 'rgba(220, 120, 105, 0.22)';
  ctx.beginPath();
  ctx.arc(74, 152, 24, 0, Math.PI * 2);
  ctx.arc(182, 152, 24, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = hairColor;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 96);
  ctx.quadraticCurveTo(86, 86, 106, 95);
  ctx.moveTo(150, 95);
  ctx.quadraticCurveTo(170, 86, 192, 96);
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#1f1b18';
  ctx.beginPath();
  ctx.arc(88, 120, 10, 0, Math.PI * 2);
  ctx.arc(168, 120, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(91, 117, 3.2, 0, Math.PI * 2);
  ctx.arc(171, 117, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Nose subtle shadow
  ctx.strokeStyle = 'rgba(130, 82, 58, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 122);
  ctx.lineTo(124, 148);
  ctx.lineTo(132, 150);
  ctx.stroke();

  // Friendly warm smile
  ctx.strokeStyle = isPartner ? '#a14348' : '#7c3f36';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 165, 24, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CharacterRig {
  public readonly root = new THREE.Group();
  public config: AvatarProfileConfig;

  private stylizedGroup = new THREE.Group();
  private glbGroup: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private glbActions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
  } = {};

  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private faceMaterial: THREE.MeshStandardMaterial;
  private contactShadow: THREE.Mesh;

  private walkPhase = 0;
  private activeGlbMode = false;
  private statusCallback?: (msg: string) => void;

  constructor(config: AvatarProfileConfig, onStatus?: (msg: string) => void) {
    this.config = { ...config };
    this.statusCallback = onStatus;

    // Grounded contact shadow
    const shadowTex = createContactShadowTexture();
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.03;
    this.root.add(this.contactShadow);

    this.faceMaterial = new THREE.MeshStandardMaterial({
      map: createDefaultFaceTexture(
        config.skinTone,
        config.hairColor,
        config.id === 'partner',
      ),
      roughness: 0.58,
      metalness: 0.02,
    });

    this.buildStylizedRig();
    this.root.add(this.stylizedGroup);

    if (config.faceTextureUrl) {
      this.setFaceTexture(config.faceTextureUrl);
    }
    if (config.glbUrl) {
      this.loadGlbModel(config.glbUrl);
    }
  }

  private buildStylizedRig() {
    const scale = this.config.heightMeters / 1.75;
    this.stylizedGroup.scale.setScalar(scale);

    const jacketMat = new THREE.MeshStandardMaterial({
      color: this.config.jacketColor,
      roughness: 0.72,
      metalness: 0.08,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: '#e7e2da',
      roughness: 0.8,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: this.config.pantsColor,
      roughness: 0.85,
      metalness: 0.04,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: '#1b1918',
      roughness: 0.48,
      metalness: 0.15,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: this.config.skinTone,
      roughness: 0.62,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: this.config.hairColor,
      roughness: 0.78,
      metalness: 0.08,
    });

    // Legs (pivoted at hip y = 0.82)
    const legGeo = new THREE.CapsuleGeometry(0.085, 0.56, 6, 12);
    const shoeGeo = new THREE.BoxGeometry(0.16, 0.1, 0.27);

    const lLeg = new THREE.Mesh(legGeo, pantsMat);
    lLeg.position.y = -0.34;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.74, 0.04);
    lShoe.castShadow = true;
    this.leftLegPivot.position.set(-0.12, 0.8, 0);
    this.leftLegPivot.add(lLeg, lShoe);

    const rLeg = new THREE.Mesh(legGeo, pantsMat);
    rLeg.position.y = -0.34;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.74, 0.04);
    rShoe.castShadow = true;
    this.rightLegPivot.position.set(0.12, 0.8, 0);
    this.rightLegPivot.add(rLeg, rShoe);

    // Torso jacket + collar + inner tee + optional backpack
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), jacketMat);
    torso.position.y = 1.1;
    torso.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.255), shirtMat);
    collar.position.y = 1.34;
    this.bodyGroup.add(torso, collar);

    if (this.config.hasBackpack) {
      const packMat = new THREE.MeshStandardMaterial({
        color: '#222429',
        roughness: 0.88,
        metalness: 0.06,
      });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.16), packMat);
      pack.position.set(0, 1.11, -0.18);
      pack.castShadow = true;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.06), packMat);
      pocket.position.set(0, 1.0, -0.27);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.11, 12), shirtMat);
      hood.position.set(0, 1.38, -0.06);
      this.bodyGroup.add(pack, pocket, hood);
    }

    // Arms (pivoted at shoulder y = 1.32)
    const armGeo = new THREE.CapsuleGeometry(0.068, 0.44, 6, 10);
    const handGeo = new THREE.SphereGeometry(0.065, 10, 10);

    const lArm = new THREE.Mesh(armGeo, jacketMat);
    lArm.position.y = -0.25;
    lArm.castShadow = true;
    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.position.y = -0.52;
    this.leftArmPivot.position.set(-0.28, 1.32, 0);
    this.leftArmPivot.add(lArm, lHand);

    const rArm = new THREE.Mesh(armGeo, jacketMat);
    rArm.position.y = -0.25;
    rArm.castShadow = true;
    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.position.y = -0.52;
    this.rightArmPivot.position.set(0.28, 1.32, 0);
    this.rightArmPivot.add(rArm, rHand);

    // Neck + Sculpted Head + Dedicated Front Face Photo Slot
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 12), skinMat);
    neck.position.y = 1.42;
    this.bodyGroup.add(neck);

    this.headGroup.position.set(0, 1.59, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), skinMat);
    skull.scale.set(0.92, 1.08, 0.96);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Front-facing photo portrait plate curved flush onto front of head (+Z forward)
    const facePlateGeo = new THREE.CircleGeometry(0.135, 28);
    const facePlate = new THREE.Mesh(facePlateGeo, this.faceMaterial);
    facePlate.position.set(0, 0.0, 0.148);
    facePlate.scale.set(0.88, 1.02, 1);
    this.headGroup.add(facePlate);

    // Hair cap + back sweep
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.172, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat,
    );
    hairCap.scale.set(0.95, 1.06, 1.02);
    hairCap.rotation.x = -0.25;
    hairCap.position.set(0, 0.02, -0.01);
    hairCap.castShadow = true;
    this.headGroup.add(hairCap);

    if (this.config.id === 'partner') {
      const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.16, 6, 12), hairMat);
      backHair.position.set(0, -0.05, -0.09);
      backHair.castShadow = true;
      this.headGroup.add(backHair);
    }

    this.stylizedGroup.add(
      this.leftLegPivot,
      this.rightLegPivot,
      this.bodyGroup,
      this.leftArmPivot,
      this.rightArmPivot,
      this.headGroup,
    );
  }

  public setFaceTexture(url: string) {
    this.config.faceTextureUrl = url;
    if (!url || url.trim() === '') {
      this.faceMaterial.map = createDefaultFaceTexture(
        this.config.skinTone,
        this.config.hairColor,
        this.config.id === 'partner',
      );
      this.faceMaterial.needsUpdate = true;
      return;
    }

    sharedTexLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.center.set(0.5, 0.5);
        this.faceMaterial.map = tex;
        this.faceMaterial.needsUpdate = true;
        this.statusCallback?.(`${this.config.displayName}: Face photo applied`);
      },
      undefined,
      () => {
        this.statusCallback?.(`${this.config.displayName}: Could not load face image`);
      },
    );
  }

  public async loadGlbModel(url: string): Promise<boolean> {
    this.config.glbUrl = url;
    if (!url || url.trim() === '') {
      if (this.glbGroup) {
        this.root.remove(this.glbGroup);
        this.glbGroup = null;
      }
      this.mixer = null;
      this.glbActions = {};
      this.activeGlbMode = false;
      this.stylizedGroup.visible = true;
      return true;
    }

    try {
      this.statusCallback?.(`Loading ${this.config.displayName} .glb avatar...`);
      const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
        (resolve, reject) => {
          sharedGltfLoader.load(url, resolve, undefined, reject);
        },
      );

      if (this.glbGroup) {
        this.root.remove(this.glbGroup);
      }

      const model = gltf.scene;
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });

      // Normalize height to configured meters & ground pivot at bottom-center
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const scaleFactor = size.y > 0.01 ? this.config.heightMeters / size.y : 1;
      model.scale.setScalar(scaleFactor);
      model.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

      this.glbGroup = model;
      this.root.add(model);
      this.stylizedGroup.visible = false;
      this.activeGlbMode = true;

      if (gltf.animations && gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(model);
        const idleClip =
          gltf.animations.find((c) => /idle|stand/i.test(c.name)) || gltf.animations[0];
        const walkClip = gltf.animations.find((c) => /walk/i.test(c.name));
        const runClip = gltf.animations.find((c) => /run|sprint/i.test(c.name));

        if (idleClip) {
          this.glbActions.idle = this.mixer.clipAction(idleClip);
          this.glbActions.idle.play();
        }
        if (walkClip) {
          this.glbActions.walk = this.mixer.clipAction(walkClip);
          this.glbActions.walk.play();
          this.glbActions.walk.setEffectiveWeight(0);
        }
        if (runClip) {
          this.glbActions.run = this.mixer.clipAction(runClip);
          this.glbActions.run.play();
          this.glbActions.run.setEffectiveWeight(0);
        }
      }

      this.statusCallback?.(`${this.config.displayName}: 3D .glb avatar ready`);
      return true;
    } catch {
      this.statusCallback?.(`${this.config.displayName}: .glb load failed — using stylized rig`);
      this.activeGlbMode = false;
      this.stylizedGroup.visible = true;
      return false;
    }
  }

  public updateAnimation(
    dt: number,
    horizontalSpeed: number,
    isSprinting: boolean,
    inVehicle: boolean,
    isSwimming = false,
  ) {
    if (inVehicle) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    this.contactShadow.visible = !isSwimming;

    if (this.activeGlbMode && this.mixer) {
      this.mixer.update(dt);
      const moving = horizontalSpeed > 0.35;
      if (this.glbActions.idle && this.glbActions.walk) {
        const walkWeight = moving && !isSprinting ? 1 : 0;
        const runWeight = moving && isSprinting && this.glbActions.run ? 1 : 0;
        const idleWeight = moving ? 0 : 1;
        this.glbActions.idle.setEffectiveWeight(idleWeight);
        this.glbActions.walk.setEffectiveWeight(
          moving && !this.glbActions.run ? 1 : walkWeight,
        );
        if (this.glbActions.run) {
          this.glbActions.run.setEffectiveWeight(runWeight);
        }
      }
      if (this.glbGroup) {
        this.glbGroup.rotation.x = THREE.MathUtils.damp(
          this.glbGroup.rotation.x,
          isSwimming ? (horizontalSpeed > 0.35 ? 0.92 : 0.15) : 0,
          8,
          dt,
        );
      }
      return;
    }

    // Swimming posture & arm/leg flutter strokes
    if (isSwimming) {
      const strokeRate = horizontalSpeed > 0.35 ? (isSprinting ? 9.5 : 6.4) : 2.6;
      this.walkPhase += dt * strokeRate;
      const forwardLean = horizontalSpeed > 0.35 ? 1.12 : 0.18;
      this.stylizedGroup.rotation.x = THREE.MathUtils.damp(
        this.stylizedGroup.rotation.x,
        forwardLean,
        8,
        dt,
      );
      this.headGroup.rotation.x = THREE.MathUtils.damp(
        this.headGroup.rotation.x,
        horizontalSpeed > 0.35 ? -0.78 : -0.1,
        8,
        dt,
      );

      if (horizontalSpeed > 0.35) {
        const stroke = Math.sin(this.walkPhase);
        const flutter = Math.sin(this.walkPhase * 2.0) * 0.48;
        this.leftArmPivot.rotation.x = -1.65 + stroke * 1.15;
        this.rightArmPivot.rotation.x = -1.65 - stroke * 1.15;
        this.leftArmPivot.rotation.z = -0.35;
        this.rightArmPivot.rotation.z = 0.35;
        this.leftLegPivot.rotation.x = flutter;
        this.rightLegPivot.rotation.x = -flutter;
      } else {
        // Gentle treading water
        const tread = Math.sin(this.walkPhase) * 0.32;
        this.leftArmPivot.rotation.x = -0.5 + tread * 0.6;
        this.rightArmPivot.rotation.x = -0.5 - tread * 0.6;
        this.leftArmPivot.rotation.z = -0.55 - Math.cos(this.walkPhase) * 0.2;
        this.rightArmPivot.rotation.z = 0.55 + Math.cos(this.walkPhase) * 0.2;
        this.leftLegPivot.rotation.x = tread;
        this.rightLegPivot.rotation.x = -tread;
      }
      return;
    }

    // Reset swim tilt smoothly back to upright ground posture
    this.stylizedGroup.rotation.x = THREE.MathUtils.damp(this.stylizedGroup.rotation.x, 0, 10, dt);
    this.headGroup.rotation.x = THREE.MathUtils.damp(this.headGroup.rotation.x, 0, 10, dt);
    this.leftArmPivot.rotation.z = THREE.MathUtils.damp(this.leftArmPivot.rotation.z, 0, 10, dt);
    this.rightArmPivot.rotation.z = THREE.MathUtils.damp(this.rightArmPivot.rotation.z, 0, 10, dt);

    // Procedural articulated walk/run/idle gait for stylized rig
    const moveFactor = THREE.MathUtils.clamp(horizontalSpeed / 5.5, 0, 1.4);
    if (moveFactor > 0.08) {
      this.walkPhase += dt * (isSprinting ? 13.5 : 8.5);
      const swing = Math.sin(this.walkPhase) * 0.68 * Math.min(moveFactor, 1.15);
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.045;
      this.headGroup.position.y = 1.59 + Math.abs(Math.cos(this.walkPhase)) * 0.045;
      this.bodyGroup.rotation.x = isSprinting ? 0.14 : 0.05;
    } else {
      this.walkPhase += dt * 2.1;
      const damp = 1 - Math.exp(-10 * dt);
      this.leftLegPivot.rotation.x *= 1 - damp;
      this.rightLegPivot.rotation.x *= 1 - damp;
      this.leftArmPivot.rotation.x *= 1 - damp;
      this.rightArmPivot.rotation.x *= 1 - damp;
      this.bodyGroup.rotation.x *= 1 - damp;
      const breath = Math.sin(this.walkPhase) * 0.012;
      this.bodyGroup.position.y = breath;
      this.headGroup.position.y = 1.59 + breath;
    }
  }
}
