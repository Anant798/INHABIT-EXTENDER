// The phone catalogue's 3D view: a fitting's real model (blender/export_models.py -> /assets/model-*.glb) that a
// finger turns (drag), zooms (pinch) and that slowly turns by itself until touched. Studio reflections, a soft
// floor shadow and physically based finishes, rendered at the screen's own resolution.
// Bundled with three.js into tablet/assets/model3d.js by tools/viewer3d/build.js.
//   const v = InhabitModel.show(container, "/assets/model-tap-A.glb", "Chrome");  v.finish("Brass");  v.dispose();
// A model with a lid of its own (commodes D, E: its lid is exported as a material named "Lid") takes a second finish:
//   v.finish("White", "Black") = white base, black lid.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// The finishes, as the room has them (Blender render_variants.py, Unreal's materials): linear colour,
// roughness, metal; ceramics get a clear glaze; the brushed metals a satin sheen (rougher).
const FINISHES = {
  Chrome: { color: [0.92, 0.92, 0.92], roughness: 0.06, metalness: 1 },
  Black: { color: [0.018, 0.018, 0.018], roughness: 0.42, metalness: 0.6 },
  Brass: { color: [0.8, 0.6, 0.33], roughness: 0.3, metalness: 1 },
  Bronze: { color: [0.36, 0.23, 0.14], roughness: 0.38, metalness: 1 },
  White: { color: [0.92, 0.92, 0.9], roughness: 0.15, metalness: 0, clearcoat: 1 },
  Biscuit: { color: [0.81, 0.72, 0.55], roughness: 0.15, metalness: 0, clearcoat: 1 },
  Dune: { color: [0.58, 0.48, 0.33], roughness: 0.15, metalness: 0, clearcoat: 1 },
  BlackCeramic: { color: [0.02, 0.02, 0.02], roughness: 0.12, metalness: 0, clearcoat: 1 },
};
const loader = new GLTFLoader();
const cache = new Map(); // url -> Promise<gltf scene>: switching models back and forth loads each once

// opts: lid (the lid's finish, for a model with one; default = the base's), ceramic (Black is glazed, not metal), front (radians about up: where the fitting faces, 0 = glTF +Z),
// below (open looking up at it: a shower head's spray face).
function show(container, url, finishName, { ceramic = false, front = 0, below = false, lid: lidFinishName = finishName } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3)); // sharp on high-density screens
  renderer.toneMapping = THREE.NeutralToneMapping; // Khronos PBR Neutral: true product colours
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none";
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; // a softbox studio to reflect
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.002;
  scene.add(key, key.target, new THREE.HemisphereLight(0xffffff, 0xd9d2c5, 0.5));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShadowMaterial({ opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotateSpeed = 1.6;
  controls.addEventListener("start", () => { controls.autoRotate = false; });

  const finishMat = new THREE.MeshPhysicalMaterial(), lidMat = new THREE.MeshPhysicalMaterial();
  function paint(mat, name) {
    const f = FINISHES[ceramic && name === "Black" ? "BlackCeramic" : name] || FINISHES.Chrome;
    mat.color.setRGB(...f.color, THREE.LinearSRGBColorSpace);
    mat.roughness = f.roughness;
    mat.metalness = f.metalness;
    mat.clearcoat = f.clearcoat || 0;
    mat.clearcoatRoughness = 0.04;
    mat.needsUpdate = true;
  }
  function finish(name, lidName = name) {
    paint(finishMat, name);
    paint(lidMat, lidName);
  }
  finish(finishName, lidFinishName);

  let model = null, alive = true, raf = 0;
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url).then((g) => g.scene));
  const ready = cache.get(url).then((src) => {
    if (!alive) return;
    model = src.clone(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const swapped = mats.map((m) => (m && m.name === "Finish" ? finishMat : m && m.name === "Lid" ? lidMat : m));
      o.material = Array.isArray(o.material) ? swapped : swapped[0];
    });
    // Stand it on the floor, centred, and frame it whatever its size.
    const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    scene.add(model);
    const r = size.length() / 2, h = size.y / 2;
    floor.scale.setScalar(r * 3);
    controls.target.set(0, h, 0);
    // Fits the narrower way: up and down on a wide screen, across on a portrait phone.
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, aspect));
    const dist = r / Math.sin(half) * 0.95;
    camera.position.set(0, h + dist * (below ? -0.25 : 0.35), dist).applyAxisAngle(new THREE.Vector3(0, 1, 0), front - 0.5); // three-quarter front
    camera.near = dist / 100; camera.far = dist * 10; camera.updateProjectionMatrix();
    controls.minDistance = r * 1.1; controls.maxDistance = dist * 2.2;
    controls.maxPolarAngle = Math.PI * 0.62; // a little below the horizon: you can look up at a shower head
    key.position.set(r * 2, r * 4 + h, r * 2.5);
    key.target.position.set(0, h, 0);
    Object.assign(key.shadow.camera, { left: -r * 2, right: r * 2, top: r * 2, bottom: -r * 2, near: 0.01, far: r * 12 });
    key.shadow.camera.updateProjectionMatrix();
  });

  function size() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(size);
  ro.observe(container);
  size();
  (function loop() {
    if (!alive) return;
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  })();

  return {
    ready,
    finish,
    turn(deg) { // keyboard: arrow keys turn it
      controls.autoRotate = false;
      camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg)).add(controls.target);
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

window.InhabitModel = { show };
