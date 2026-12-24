import * as THREE from 'three';
import {
  createRack,
  predictTrajectory,
  SPOTS,
  TABLE,
} from './PhysicsCore.js';
import {
  normalizeAngle,
  tableLocalDirectionToWorld,
  worldDirectionToTableLocal,
} from './AimingCoordinateSystem.js';
import { CameraRelativeAimingController } from './CameraRelativeAimingController.js';
import { DeviceOrientationService } from './DeviceOrientationService.js';

const CLOTH_COLORS = {
  'classic-green': 0x087b54,
  emerald: 0x0a9b68,
  'dark-green': 0x07523d,
  blue: 0x0a4c77,
  burgundy: 0x6f2135,
  black: 0x171c1b,
};

const CUE_STYLES = {
  'classic-wood': { shaft: 0xb47a34, handle: 0x3b2115, tip: 0x3b9bd3 },
  'professional-dark': { shaft: 0x1c2526, handle: 0x080b0b, tip: 0x51a9d2 },
  'premium-gold': { shaft: 0xd4af37, handle: 0x2f2411, tip: 0x63b8df },
  carbon: { shaft: 0x17191a, handle: 0x0e1010, tip: 0x4cc7f1 },
};

const BALL_COLORS = {
  cue: 0xf8f7ef,
  red: 0xc91f24,
  yellow: 0xe4bd18,
  green: 0x168b45,
  brown: 0x70452b,
  blue: 0x0a61a5,
  pink: 0xe74a88,
  black: 0x121212,
};

function makeBox(width, height, depth, material) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCueMesh(style) {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.105, 8.5, 18),
    new THREE.MeshStandardMaterial({
      color: style.shaft,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  shaft.name = 'cue-shaft';
  shaft.position.y = 0;
  group.add(shaft);

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.19, 1.25, 18),
    new THREE.MeshStandardMaterial({
      color: style.handle,
      roughness: 0.4,
      metalness: 0.12,
    }),
  );
  handle.name = 'cue-butt';
  handle.position.y = -4.15;
  group.add(handle);

  const tip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.22, 16),
    new THREE.MeshStandardMaterial({
      color: style.tip,
      roughness: 0.45,
    }),
  );
  tip.name = 'cue-tip';
  tip.position.y = 4.25;
  group.add(tip);

  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.07, 0.28, 18),
    new THREE.MeshStandardMaterial({
      color: 0xe3c7a5,
      roughness: 0.28,
      metalness: 0.22,
    }),
  );
  ferrule.name = 'cue-ferrule';
  ferrule.position.y = 4.08;
  group.add(ferrule);

  const joint = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.24, 18),
    new THREE.MeshStandardMaterial({
      color: 0x8a6748,
      roughness: 0.25,
      metalness: 0.48,
    }),
  );
  joint.name = 'cue-joint';
  joint.position.y = -3.48;
  group.add(joint);
  group.visible = false;
  return group;
}

function makeArrow(color) {
  const arrow = new THREE.ArrowHelper(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(),
    1,
    color,
    0.32,
    0.18,
  );
  arrow.visible = false;
  arrow.line.material.transparent = true;
  arrow.line.material.opacity = 0.92;
  arrow.cone.material.transparent = true;
  arrow.cone.material.opacity = 0.92;
  return arrow;
}

function makeLine(color, opacity = 0.9) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
  });
  const line = new THREE.Line(geometry, material);
  line.visible = false;
  return line;
}

function updateLine(line, points) {
  line.geometry.dispose();
  line.geometry = new THREE.BufferGeometry().setFromPoints(
    points.map((point) => new THREE.Vector3(point.x, 0.31, point.z)),
  );
  line.visible = points.length > 1;
}

function setArrow(arrow, origin, direction, length) {
  arrow.position.set(origin.x, 0.34, origin.z);
  arrow.setDirection(
    new THREE.Vector3(direction.x, 0, direction.z).normalize(),
  );
  arrow.setLength(Math.max(0.1, length), 0.32, 0.18);
  arrow.visible = true;
}

function createTable(scene) {
  const table = new THREE.Group();
  table.name = 'snooker-table';
  scene.add(table);

  const wood = new THREE.MeshStandardMaterial({
    color: 0x45291b,
    roughness: 0.38,
    metalness: 0.12,
  });
  const edgeWood = new THREE.MeshStandardMaterial({
    color: 0x704020,
    roughness: 0.32,
    metalness: 0.08,
  });
  const felt = new THREE.MeshStandardMaterial({
    color: CLOTH_COLORS['classic-green'],
    roughness: 0.9,
  });
  const pocketMaterial = new THREE.MeshStandardMaterial({
    color: 0x050706,
    roughness: 0.72,
  });

  const bed = makeBox(12.2, 0.65, 6.4, wood);
  bed.position.y = -0.45;
  table.add(bed);

  const feltMesh = makeBox(TABLE.width, 0.16, TABLE.height, felt);
  feltMesh.position.y = 0.07;
  table.add(feltMesh);

  const sideRail = makeBox(1.05, 0.42, TABLE.height + 0.2, edgeWood);
  const leftRail = sideRail.clone();
  const rightRail = sideRail.clone();
  leftRail.position.set(-TABLE.width / 2 - 0.34, 0.19, 0);
  rightRail.position.set(TABLE.width / 2 + 0.34, 0.19, 0);
  table.add(leftRail, rightRail);

  const endRail = makeBox(TABLE.width + 0.2, 0.42, 1.05, edgeWood);
  const nearRail = endRail.clone();
  const farRail = endRail.clone();
  nearRail.position.set(0, 0.19, TABLE.height / 2 + 0.34);
  farRail.position.set(0, 0.19, -TABLE.height / 2 - 0.34);
  table.add(nearRail, farRail);

  const cushionMaterial = new THREE.MeshStandardMaterial({
    color: 0x0d8a5d,
    roughness: 0.78,
  });
  const sideCushion = makeBox(0.22, 0.32, TABLE.height - 0.92, cushionMaterial);
  const leftCushion = sideCushion.clone();
  const rightCushion = sideCushion.clone();
  leftCushion.position.set(-TABLE.width / 2 + 0.18, 0.31, 0);
  rightCushion.position.set(TABLE.width / 2 - 0.18, 0.31, 0);
  table.add(leftCushion, rightCushion);

  const endCushion = makeBox(TABLE.width - 0.92, 0.32, 0.22, cushionMaterial);
  const nearCushion = endCushion.clone();
  const farCushion = endCushion.clone();
  nearCushion.position.set(0, 0.31, TABLE.height / 2 - 0.18);
  farCushion.position.set(0, 0.31, -TABLE.height / 2 + 0.18);
  table.add(nearCushion, farCushion);

  const pocketGeometry = new THREE.CylinderGeometry(0.43, 0.5, 0.18, 28);
  [
    [-TABLE.width / 2, -TABLE.height / 2],
    [0, -TABLE.height / 2],
    [TABLE.width / 2, -TABLE.height / 2],
    [-TABLE.width / 2, TABLE.height / 2],
    [0, TABLE.height / 2],
    [TABLE.width / 2, TABLE.height / 2],
  ].forEach(([x, z]) => {
    const pocket = new THREE.Mesh(pocketGeometry, pocketMaterial);
    pocket.position.set(x, 0.1, z);
    pocket.castShadow = true;
    table.add(pocket);
  });

  const legMaterial = new THREE.MeshStandardMaterial({
    color: 0x321d13,
    roughness: 0.52,
  });
  [
    [-5.25, -2.35], [5.25, -2.35],
    [-5.25, 2.35], [5.25, 2.35],
  ].forEach(([x, z]) => {
    const leg = makeBox(0.72, 3.0, 0.72, legMaterial);
    leg.position.set(x, -1.5, z);
    table.add(leg);
  });

  const markMaterial = new THREE.LineBasicMaterial({
    color: 0xe9e4c7,
    transparent: true,
    opacity: 0.62,
  });
  const baulkLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-3.05, 0.19, -TABLE.height / 2),
      new THREE.Vector3(-3.05, 0.19, TABLE.height / 2),
    ]),
    markMaterial,
  );
  table.add(baulkLine);

  const dPoints = [];
  for (let index = 0; index <= 32; index += 1) {
    const angle = Math.PI * (index / 32);
    dPoints.push(new THREE.Vector3(
      -3.05 + Math.cos(angle) * 0.82,
      0.19,
      Math.sin(angle) * 0.82,
    ));
  }
  table.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(dPoints),
    markMaterial,
  ));

  const spotMaterial = new THREE.MeshBasicMaterial({
    color: 0xeee4c7,
    transparent: true,
    opacity: 0.72,
  });
  Object.values(SPOTS).forEach((spot) => {
    const marker = new THREE.Mesh(
      new THREE.CircleGeometry(0.055, 18),
      spotMaterial,
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(spot.x, 0.19, spot.z);
    table.add(marker);
  });

  return { table, feltMesh };
}

function createBallMesh(type) {
  const material = new THREE.MeshPhysicalMaterial({
    color: BALL_COLORS[type],
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(TABLE.ballRadius, 24, 18),
    material,
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  return ball;
}

export function createSnookerScene(canvas, options = {}) {
  if (!canvas) throw new Error('ไม่พบ canvas สำหรับโต๊ะสนุกเกอร์');

  let stage = canvas.parentElement;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03140f);
  scene.fog = new THREE.FogExp2(0x03140f, 0.018);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  scene.add(new THREE.HemisphereLight(0xc9fff1, 0x07110d, 1.35));
  const keyLight = new THREE.DirectionalLight(0xffefd1, 3.5);
  keyLight.position.set(-5, 11, 7);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -7;
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x11d19a, 14, 26);
  rimLight.position.set(7, 4, -6);
  scene.add(rimLight);

  const gameRoot = new THREE.Group();
  gameRoot.name = 'snooker-game-root';
  scene.add(gameRoot);

  const { table, feltMesh } = createTable(gameRoot);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(22, 64),
    new THREE.MeshStandardMaterial({
      color: 0x061510,
      roughness: 0.92,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.0;
  floor.receiveShadow = true;
  scene.add(floor);

  const ballMeshes = new Map();
  const targetPositions = new Map();
  createRack().forEach((ball) => {
    const mesh = createBallMesh(ball.type);
    mesh.userData.ballId = ball.id;
    mesh.position.set(ball.x, 0.34, ball.z);
    gameRoot.add(mesh);
    ballMeshes.set(ball.id, mesh);
    targetPositions.set(ball.id, new THREE.Vector3(ball.x, 0.34, ball.z));
  });

  const cueStyle = CUE_STYLES[options.cueStyle ?? 'classic-wood'];
  const cueMesh = makeCueMesh(cueStyle);
  const opponentCue = makeCueMesh(CUE_STYLES['professional-dark']);
  cueMesh.name = 'local-cue';
  opponentCue.name = 'opponent-cue';
  gameRoot.add(cueMesh, opponentCue);

  const cueArrow = makeArrow(0x2de8a0);
  const targetArrow = makeArrow(0xf2d897);
  const opponentArrow = makeArrow(0xff7b66);
  const pocketArrow = makeArrow(0x58aaff);
  gameRoot.add(cueArrow, targetArrow, opponentArrow, pocketArrow);

  const cuePathLine = makeLine(0x2de8a0, 0.84);
  const targetPathLine = makeLine(0xf2d897, 0.86);
  const opponentPathLine = makeLine(0xff7b66, 0.72);
  gameRoot.add(cuePathLine, targetPathLine, opponentPathLine);

  const collisionMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.18, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf2d897,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    }),
  );
  collisionMarker.rotation.x = -Math.PI / 2;
  collisionMarker.visible = false;
  gameRoot.add(collisionMarker);

  const cushionMarker = collisionMarker.clone();
  cushionMarker.material = cushionMarker.material.clone();
  cushionMarker.material.color.set(0x58aaff);
  gameRoot.add(cushionMarker);

  const cameraState = {
    angle: 0.76,
    elevation: 0.9,
    distance: 14.8,
  };

  function updateCamera() {
    const horizontal = Math.cos(cameraState.elevation) * cameraState.distance;
    camera.position.set(
      Math.sin(cameraState.angle) * horizontal,
      Math.sin(cameraState.elevation) * cameraState.distance,
      Math.cos(cameraState.angle) * horizontal,
    );
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resize();
  updateCamera();

  function setRenderStage(nextStage) {
    if (!nextStage || nextStage === stage) return;
    resizeObserver.unobserve(stage);
    stage = nextStage;
    resizeObserver.observe(stage);
    resize();
  }

  let match = null;
  let arManager = null;
  let cueAnimationActive = false;
  let opponentCueAnimationActive = false;
  let activeTurnPlayerId = null;
  const localPlayerId = options.localPlayerId ?? null;
  let aim = { angle: 0, power: 0.5, spin: { x: 0, y: 0 } };
  let opponentAim = {
    angle: 0,
    power: 0.5,
    spin: { x: 0, y: 0 },
  };
  let interactionMode = 'aim';
  let cameraSensitivity = 1;
  const aimingController = new CameraRelativeAimingController({
    mode: options.aimingMode ?? 'independent',
    baseAngle: 0,
  });
  const orientationService = new DeviceOrientationService({
    onUpdate: (relativeYaw) => {
      const angle = aimingController.updateFromSensor(relativeYaw);
      if (aimingController.mode !== 'camera-relative') return;
      setAim({
        ...aim,
        angle,
      });
      callbacks.onAim?.(aim);
    },
  });
  let callbacks = {};
  const pointers = new Map();
  let lastPointer = null;
  let pinchStartDistance = null;
  let pinchStartCameraDistance = null;

  function currentBalls() {
    return match?.balls ?? createRack();
  }

  function isLocalTurn() {
    return activeTurnPlayerId === localPlayerId;
  }

  function isShotInProgress() {
    return Boolean(match?.shotInProgress);
  }

  function updateCueVisibility() {
    const canShowCue = !isShotInProgress();
    cueMesh.visible = cueAnimationActive
      || (canShowCue && isLocalTurn() && interactionMode === 'aim');
    opponentCue.visible = opponentCueAnimationActive
      || (canShowCue && !isLocalTurn());
  }

  function updateCueMesh(cueMeshToUpdate, aimState, visible) {
    if (
      (cueMeshToUpdate === cueMesh && cueAnimationActive)
      || (cueMeshToUpdate === opponentCue && opponentCueAnimationActive)
    ) {
      return;
    }
    const cueBall = currentBalls().find((ball) => ball.id === 'cue');
    if (!cueBall) {
      cueMeshToUpdate.visible = false;
      return;
    }
    const worldDirection = tableLocalDirectionToWorld(
      gameRoot,
      aimState.angle,
    );
    const tableAngle = worldDirectionToTableLocal(
      gameRoot,
      worldDirection,
    );
    const direction = new THREE.Vector3(
      Math.cos(tableAngle),
      0,
      Math.sin(tableAngle),
    );
    const pullDistance = Math.max(
      0,
      Math.min(1, Number(aimState.pullDistance) || 0),
    );
    cueMeshToUpdate.position.set(
      cueBall.x - direction.x * (4.55 + pullDistance * 2.2),
      0.55,
      cueBall.z - direction.z * (4.55 + pullDistance * 2.2),
    );
    cueMeshToUpdate.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction,
    );
    cueMeshToUpdate.visible = visible;
  }

  function updateAimVisuals() {
    const balls = currentBalls();
    const cueBall = balls.find((ball) => ball.id === 'cue');
    if (!cueBall) return;
    const prediction = predictTrajectory(balls, aim);
    updateCueVisibility();
    const showLocalAim = isLocalTurn() && !isShotInProgress();
    updateCueMesh(cueMesh, aim, showLocalAim && interactionMode === 'aim');

    const direction = {
      x: Math.cos(aim.angle),
      z: Math.sin(aim.angle),
    };
    if (showLocalAim) {
      setArrow(cueArrow, cueBall, direction, Math.min(4.2, prediction.cuePath.length * 0.28));
      updateLine(cuePathLine, prediction.cuePath);
    } else {
      cueArrow.visible = false;
      cuePathLine.visible = false;
    }

    if (showLocalAim && prediction.targetBallId) {
      const target = balls.find((ball) => ball.id === prediction.targetBallId);
      setArrow(
        targetArrow,
        target,
        prediction.targetDirection,
        2.8,
      );
      updateLine(targetPathLine, prediction.targetPath);
      collisionMarker.visible = true;
      collisionMarker.position.set(
        prediction.collisionPoint.x,
        0.36,
        prediction.collisionPoint.z,
      );
      targetArrow.visible = true;
    } else {
      targetArrow.visible = false;
      targetPathLine.visible = false;
      collisionMarker.visible = false;
    }

    if (showLocalAim && prediction.pocketDirection) {
      const target = balls.find((ball) => ball.id === prediction.targetBallId);
      const origin = target ?? cueBall;
      const pocketDirection = {
        x: prediction.pocketDirection.x - origin.x,
        z: prediction.pocketDirection.z - origin.z,
      };
      setArrow(pocketArrow, origin, pocketDirection, 2.1);
    } else {
      pocketArrow.visible = false;
    }

    if (showLocalAim && prediction.cushionPoint) {
      cushionMarker.visible = true;
      cushionMarker.position.set(
        prediction.cushionPoint.x,
        0.36,
        prediction.cushionPoint.z,
      );
    } else {
      cushionMarker.visible = false;
    }
  }

  function updateOpponentVisuals() {
    const showOpponentAim = !isLocalTurn() && !isShotInProgress();
    if (!showOpponentAim || !opponentAim) {
      opponentCue.visible = false;
      opponentArrow.visible = false;
      opponentPathLine.visible = false;
      return;
    }
    updateCueMesh(opponentCue, opponentAim, true);
    const cueBall = currentBalls().find((ball) => ball.id === 'cue');
    if (!cueBall) return;
    const direction = {
      x: Math.cos(opponentAim.angle),
      z: Math.sin(opponentAim.angle),
    };
    setArrow(opponentArrow, cueBall, direction, 3.6);
    const prediction = predictTrajectory(currentBalls(), opponentAim);
    updateLine(opponentPathLine, prediction.cuePath);
  }

  function setAim(nextAim) {
    aim = {
      angle: Number(nextAim?.angle) || 0,
      power: Math.max(0.08, Math.min(1, Number(nextAim?.power) || 0.5)),
      spin: {
        x: Math.max(-1, Math.min(1, Number(nextAim?.spin?.x) || 0)),
        y: Math.max(-1, Math.min(1, Number(nextAim?.spin?.y) || 0)),
      },
      pullDistance: Math.max(
        0,
        Math.min(1, Number(nextAim?.pullDistance) || 0),
      ),
      preparing: Boolean(nextAim?.preparing),
      contactPoint: {
        x: Math.max(0, Math.min(1, Number(nextAim?.contactPoint?.x) || 0.5)),
        y: Math.max(0, Math.min(1, Number(nextAim?.contactPoint?.y) || 0.5)),
      },
    };
    aimingController.setAimAngle(aim.angle);
    updateAimVisuals();
  }

  function setOpponentAim(nextAim) {
    opponentAim = nextAim
      ? {
        angle: Number(nextAim.angle) || 0,
        power: Math.max(0.08, Math.min(1, Number(nextAim.power) || 0.5)),
        spin: {
          x: Math.max(-1, Math.min(1, Number(nextAim.spin?.x) || 0)),
          y: Math.max(-1, Math.min(1, Number(nextAim.spin?.y) || 0)),
        },
        pullDistance: Math.max(
          0,
          Math.min(1, Number(nextAim.pullDistance) || 0),
        ),
        preparing: Boolean(nextAim.preparing),
        contactPoint: {
          x: Math.max(0, Math.min(1, Number(nextAim.contactPoint?.x) || 0.5)),
          y: Math.max(0, Math.min(1, Number(nextAim.contactPoint?.y) || 0.5)),
        },
      }
      : null;
    updateOpponentVisuals();
  }

  function updateMatch(nextMatch) {
    match = nextMatch;
    activeTurnPlayerId = nextMatch?.players?.[nextMatch.turnIndex]?.id ?? null;
    nextMatch?.balls?.forEach((ball) => {
      let mesh = ballMeshes.get(ball.id);
      if (!mesh) {
        mesh = createBallMesh(ball.type);
        mesh.userData.ballId = ball.id;
        gameRoot.add(mesh);
        ballMeshes.set(ball.id, mesh);
      }
      targetPositions.set(
        ball.id,
        new THREE.Vector3(ball.x, 0.34, ball.z),
      );
      mesh.visible = Boolean(ball.active);
    });
    updateAimVisuals();
    updateOpponentVisuals();
  }

  function setCloth(clothColor) {
    const color = CLOTH_COLORS[clothColor] ?? CLOTH_COLORS['classic-green'];
    feltMesh.material.color.set(color);
  }

  function setCue(cueStyle) {
    const style = CUE_STYLES[cueStyle] ?? CUE_STYLES['classic-wood'];
    [cueMesh, opponentCue].forEach((cue) => {
      cue.getObjectByName('cue-shaft').material.color.set(style.shaft);
      cue.getObjectByName('cue-butt').material.color.set(style.handle);
      cue.getObjectByName('cue-tip').material.color.set(style.tip);
    });
  }

  function setMode(mode) {
    interactionMode = mode === 'camera' ? 'camera' : 'aim';
    updateCueVisibility();
    callbacks.onMode?.(interactionMode);
  }

  function setAimingMode(mode) {
    aimingController.setMode(mode);
    if (mode === 'camera-relative') {
      aimingController.calibrate(0);
    }
  }

  async function requestOrientationPermission() {
    return orientationService.requestPermission();
  }

  function calibrateOrientation() {
    const calibrated = orientationService.calibrate();
    if (calibrated) {
      aimingController.calibrate(0);
    }
    return calibrated;
  }

  function setAimingSensitivity(sensitivity) {
    orientationService.setSensitivity(sensitivity);
  }

  function setCameraSensitivity(sensitivity) {
    const rawSensitivity = Number(sensitivity) || 1;
    const normalizedSensitivity = rawSensitivity > 2
      ? rawSensitivity / 50
      : rawSensitivity;
    cameraSensitivity = Math.max(
      0.15,
      Math.min(2, normalizedSensitivity),
    );
  }

  function animateCueStrike({
    pullDistance = 0,
    opponent = false,
    onContact = null,
  } = {}) {
    const targetCue = opponent ? opponentCue : cueMesh;
    const aimState = opponent ? opponentAim : aim;
    const cueBall = currentBalls().find((ball) => ball.id === 'cue');
    if (!cueBall) return;

    const direction = new THREE.Vector3(
      Math.cos(aimState.angle),
      0,
      Math.sin(aimState.angle),
    );
    const baseDistance = 4.55;
    const startDistance = baseDistance
      + Math.max(0, Math.min(1, pullDistance)) * 2.2;
    const startPosition = new THREE.Vector3(
      cueBall.x - direction.x * startDistance,
      0.55,
      cueBall.z - direction.z * startDistance,
    );
    const restPosition = new THREE.Vector3(
      cueBall.x - direction.x * baseDistance,
      0.55,
      cueBall.z - direction.z * baseDistance,
    );

    if (opponent) {
      opponentCueAnimationActive = true;
    } else {
      cueAnimationActive = true;
    }
    targetCue.visible = true;
    targetCue.position.copy(startPosition);
    targetCue.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction,
    );

    const startedAt = performance.now();
    const duration = 230 + pullDistance * 90;
    let contactCalled = false;
    function animate(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      targetCue.position.lerpVectors(startPosition, restPosition, eased);
      if (!contactCalled && progress >= 0.68) {
        contactCalled = true;
        onContact?.();
      }
      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        if (opponent) {
          opponentCueAnimationActive = false;
        } else {
          cueAnimationActive = false;
        }
        updateCueVisibility();
        updateCueMesh(targetCue, aimState, true);
      }
    }
    requestAnimationFrame(animate);
  }

  function setARManager(manager) {
    arManager = manager;
  }

  function resetCamera() {
    cameraState.angle = 0.76;
    cameraState.elevation = 0.9;
    cameraState.distance = 14.8;
    updateCamera();
  }

  function setCameraPreset(preset) {
    const presets = {
      overview: { angle: 0.76, elevation: 0.9, distance: 14.8 },
      side: { angle: Math.PI / 2, elevation: 0.62, distance: 12.5 },
      top: { angle: 0, elevation: 1.48, distance: 9.5 },
      close: { angle: 0.55, elevation: 0.55, distance: 8.5 },
    };
    Object.assign(cameraState, presets[preset] ?? presets.overview);
    updateCamera();
  }

  function projectCueBall() {
    const cueBall = currentBalls().find((ball) => ball.id === 'cue');
    if (!cueBall) return null;
    const vector = new THREE.Vector3(cueBall.x, 0.34, cueBall.z).project(camera);
    return {
      x: (vector.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-vector.y * 0.5 + 0.5) * canvas.clientHeight,
    };
  }

  function handlePointerDown(event) {
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    lastPointer = { x: event.clientX, y: event.clientY };
    if (pointers.size === 2) {
      const values = [...pointers.values()];
      pinchStartDistance = Math.hypot(
        values[0].x - values[1].x,
        values[0].y - values[1].y,
      );
      pinchStartCameraDistance = cameraState.distance;
    }
  }

  function handlePointerMove(event) {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2) {
      const values = [...pointers.values()];
      const distance = Math.hypot(
        values[0].x - values[1].x,
        values[0].y - values[1].y,
      );
      if (pinchStartDistance > 0) {
        cameraState.distance = Math.max(
          7,
          Math.min(22, pinchStartCameraDistance * pinchStartDistance / distance),
        );
        updateCamera();
      }
      return;
    }

    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };

    if (interactionMode === 'camera') {
      cameraState.angle -= dx * 0.008 * cameraSensitivity;
      cameraState.elevation = Math.max(
        0.24,
        Math.min(1.48, cameraState.elevation + dy * 0.006 * cameraSensitivity),
      );
      updateCamera();
      if (aimingController.mode === 'camera-relative') {
        const cameraRelativeAngle = normalizeAngle(
          cameraState.angle + Math.PI,
        );
        setAim({
          ...aim,
          angle: cameraRelativeAngle,
        });
        callbacks.onAim?.(aim);
      }
      return;
    }

    const cueScreen = projectCueBall();
    if (!cueScreen) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    aim.angle = Math.atan2(cueScreen.y - y, x - cueScreen.x);
    setAim(aim);
    callbacks.onAim?.(aim);
  }

  function handlePointerUp(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) {
      pinchStartDistance = null;
      pinchStartCameraDistance = null;
    }
    if (pointers.size === 1) {
      const remaining = [...pointers.values()][0];
      lastPointer = remaining;
    }
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerup', handlePointerUp);
  canvas.addEventListener('pointercancel', handlePointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('dblclick', (event) => event.preventDefault());
  canvas.style.touchAction = 'none';

  function render() {
    arManager?.update();
    ballMeshes.forEach((mesh, id) => {
      const target = targetPositions.get(id);
      if (target) mesh.position.lerp(target, 0.22);
    });
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(render);

  return {
    getRenderer() {
      return renderer;
    },
    getScene() {
      return scene;
    },
    getTableGroup() {
      return gameRoot;
    },
    setCallbacks(nextCallbacks) {
      callbacks = nextCallbacks;
    },
    setARManager,
    setAimingMode,
    requestOrientationPermission,
    calibrateOrientation,
    setAimingSensitivity,
    setCameraSensitivity,
    setRenderStage,
    setAim,
    animateCueStrike,
    setOpponentAim,
    updateMatch,
    setCloth,
    setCue,
    setMode,
    resetCamera,
    setCameraPreset,
    getAim() {
      return aim;
    },
    getPrediction() {
      return predictTrajectory(currentBalls(), aim);
    },
    destroy() {
      orientationService.stop();
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      renderer.dispose();
    },
  };
}
