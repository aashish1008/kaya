import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type CameraSpec = {
  /** Degrees around the figure: 0 = in front, 90 = his left side, 180 = behind. */
  yaw: number;
  /** Camera height in metres. */
  height: number;
  dist: number;
  target: [number, number, number];
};

/** Renderer, lights, floor and drag-to-turn camera for one exercise view. */
export type Stage = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  setCamera(c: CameraSpec): void;
  resize(width: number, height: number): void;
  render(): void;
  dispose(): void;
};

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true, // lets the stills (Reduce Motion) be copied from the canvas
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xdfe7ff, 0x202226, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.8, 3.2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -1.6,
    right: 1.6,
    top: 2.6,
    bottom: -0.2,
    near: 0.5,
    far: 9,
  });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb4ff, 1.0);
  rim.position.set(-2.5, 2.2, -2);
  scene.add(rim);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 48),
    new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = true;
  // Turn only (no tilt), so a vertical swipe scrolls the page instead of the camera.
  canvas.style.touchAction = 'pan-y';

  return {
    renderer,
    scene,
    camera,
    controls,
    setCamera(c) {
      const yaw = (c.yaw * Math.PI) / 180;
      const [tx, ty, tz] = c.target;
      camera.position.set(tx + Math.sin(yaw) * c.dist, c.height, tz + Math.cos(yaw) * c.dist);
      controls.target.set(tx, ty, tz);
      controls.update();
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    render() {
      controls.update();
      renderer.render(scene, camera);
    },
    dispose() {
      controls.dispose();
      env.dispose();
      renderer.dispose();
      // Give the WebGL context back now; Safari caps how many can be open at once.
      renderer.forceContextLoss();
    },
  };
}
