import * as THREE from 'three';

export function createTablePreview(canvas) {
  if (!canvas) {
    throw new Error('Table preview canvas was not found');
  }

  const stage = canvas.parentElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(10.5, 10.8, 12.5);
  camera.lookAt(0, 0, 0);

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
  renderer.toneMappingExposure = 1.15;

  scene.add(new THREE.HemisphereLight(0xb6fff1, 0x06110d, 1.45));
  const keyLight = new THREE.DirectionalLight(0xffefd1, 4);
  keyLight.position.set(-5, 12, 8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x15e5a7, 22, 30);
  rimLight.position.set(8, 4, -7);
  scene.add(rimLight);

  const table = new THREE.Group();
  table.rotation.y = -0.16;
  scene.add(table);

  const wood = new THREE.MeshStandardMaterial({
    color: 0x372312,
    roughness: 0.38,
    metalness: 0.12,
  });
  const woodEdge = new THREE.MeshStandardMaterial({
    color: 0x6a4124,
    roughness: 0.32,
    metalness: 0.08,
  });
  const felt = new THREE.MeshStandardMaterial({
    color: 0x087b54,
    roughness: 0.92,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x050706,
    roughness: 0.65,
  });

  const bed = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.55, 6.4), wood);
  bed.position.y = -0.45;
  bed.castShadow = true;
  bed.receiveShadow = true;
  table.add(bed);

  const playingSurface = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.16, 5.2), felt);
  playingSurface.position.y = 0.1;
  playingSurface.receiveShadow = true;
  table.add(playingSurface);

  const railGeometry = new THREE.BoxGeometry(1.15, 0.42, 5.25);
  [-5.95, 5.95].forEach((x) => {
    const rail = new THREE.Mesh(railGeometry, woodEdge);
    rail.position.set(x, 0.18, 0);
    rail.castShadow = true;
    table.add(rail);
  });

  const endRailGeometry = new THREE.BoxGeometry(10.85, 0.42, 1.15);
  [-3.15, 3.15].forEach((z) => {
    const rail = new THREE.Mesh(endRailGeometry, woodEdge);
    rail.position.set(0, 0.18, z);
    rail.castShadow = true;
    table.add(rail);
  });

  const pocketGeometry = new THREE.CylinderGeometry(0.42, 0.5, 0.18, 32);
  const pocketPositions = [
    [-5.95, -3.15], [0, -3.15], [5.95, -3.15],
    [-5.95, 3.15], [0, 3.15], [5.95, 3.15],
  ];
  pocketPositions.forEach(([x, z]) => {
    const pocket = new THREE.Mesh(pocketGeometry, dark);
    pocket.position.set(x, 0.02, z);
    table.add(pocket);
  });

  const ballColors = [
    0xd8d8d4, 0xe1bd12, 0x137c39, 0x70452a, 0x075fa1,
    0xe74673, 0x111111, 0xd82922,
  ];
  const ballGeometry = new THREE.SphereGeometry(0.25, 28, 20);
  const balls = [];

  function addBall(color, x, z) {
    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
    });
    const ball = new THREE.Mesh(ballGeometry, material);
    ball.position.set(x, 0.43, z);
    ball.castShadow = true;
    table.add(ball);
    balls.push(ball);
  }

  addBall(0xf7f7ef, -3.2, 0.35);
  addBall(ballColors[7], 1.2, -0.15);
  addBall(ballColors[7], 1.7, -0.42);
  addBall(ballColors[7], 1.7, 0.11);
  addBall(ballColors[7], 2.2, -0.67);
  addBall(ballColors[7], 2.2, -0.15);
  addBall(ballColors[7], 2.2, 0.38);
  addBall(ballColors[1], 3.7, 0.25);
  addBall(ballColors[2], 3.7, -0.25);
  addBall(ballColors[3], 3.7, 0.75);
  addBall(ballColors[4], 3.7, -0.75);
  addBall(ballColors[5], 3.7, 1.25);
  addBall(ballColors[6], 3.7, -1.25);

  const cueMaterial = new THREE.MeshStandardMaterial({
    color: 0xb47a34,
    roughness: 0.35,
  });
  const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 8.5, 16), cueMaterial);
  cue.rotation.z = Math.PI / 2;
  cue.rotation.y = -0.18;
  cue.position.set(-4.6, 0.48, 0.35);
  cue.castShadow = true;
  table.add(cue);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(16, 64),
    new THREE.MeshStandardMaterial({ color: 0x061510, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.78;
  floor.receiveShadow = true;
  scene.add(floor);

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

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let animationFrameId = 0;

  function render(time) {
    const elapsed = time * 0.001;
    if (!reducedMotion) {
      table.rotation.y = -0.16 + Math.sin(elapsed * 0.32) * 0.055;
      table.position.y = Math.sin(elapsed * 0.7) * 0.035;
      balls.forEach((ball, index) => {
        ball.position.y = 0.43 + Math.sin(elapsed * 1.2 + index) * 0.012;
      });
    }
    renderer.render(scene, camera);
    animationFrameId = requestAnimationFrame(render);
  }

  animationFrameId = requestAnimationFrame(render);

  return () => {
    cancelAnimationFrame(animationFrameId);
    resizeObserver.disconnect();
    renderer.dispose();
  };
}
