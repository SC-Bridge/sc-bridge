// Copied from research-development/model-poc/studio.js at commit 4bb625e (Stage C1).
// Do not edit here: change model-poc first, then copy it again with a new header.

// Studio lighting rigs matching The Impound's two viewers (measured 2026-11-19):
//   ship — theimpound.com/pages/paint-viewer  (warm RoomEnvironment, world-fixed lights, cove backdrop)
//   fps  — theimpound.com/pages/fps-weapon-viewer (softbox cards, camera-following rig, warmth slider)
// Light values, colours and placements are read from their scripts; the code here is our own.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---- warmth: cool → neutral → warm key colour, normalised to constant luminance ----------
const luminance = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const WARMTH_STOPS = [[0, [0.78, 0.88, 1]], [35, [1, 1, 1]], [55, [1, 0.9, 0.78]], [100, [1, 0.65, 0.38]]]
  .map(([at, rgb]) => { const c = new THREE.Color().setRGB(...rgb); return { at, colour: c.multiplyScalar(1 / luminance(c)) }; });
export const DEFAULT_WARMTH = 55;
export function warmthColour(value = DEFAULT_WARMTH) {
  const v = THREE.MathUtils.clamp(Number(value), 0, 100);
  const upper = Math.max(1, WARMTH_STOPS.findIndex(s => s.at >= v));
  const a = WARMTH_STOPS[upper - 1], b = WARMTH_STOPS[upper];
  return a.colour.clone().lerp(b.colour, (v - a.at) / (b.at - a.at));
}

// ---- environment bakes ---------------------------------------------------------------------
// Ship: three's RoomEnvironment with its six emissive panels enlarged, moved and tinted
// (warm on the left, cool on the right). The room's point light stays at three's physical 900:
// Impound runs r160 with legacy lights off, so their RoomEnvironment takes that branch too.
function shipEnvironment(pmrem) {
  const panels = [
    { position: [-16.116, 10, 7], scale: [0.1, 5, 7], intensity: 14 },
    { position: [-16.109, 12, -8], scale: [0.1, 4, 6], intensity: 10 },
    { position: [14.904, 10, -2], scale: [0.15, 6, 8], intensity: 8 },
    { position: [-0.462, 9, 14.52], scale: [7, 5, 0.088], intensity: 14 },
    { position: [-3, 10, -12.541], scale: [8, 4, 0.1], intensity: 10 },
    { position: [-2, 20, -2], scale: [8, 0.1, 6], intensity: 7 },
  ];
  const room = new RoomEnvironment();
  let n = 0;
  room.traverse(o => {
    if (!o.isMesh || !o.material.isMeshBasicMaterial) return;
    const tint = new THREE.Color(o.position.x < 0 ? 0xffead5 : o.position.x > 0 ? 0xdde8ff : 0xfff5e8);
    const panel = panels[n++];
    if (!panel) return;
    o.position.fromArray(panel.position);
    o.scale.fromArray(panel.scale);
    o.material.color.copy(tint).multiplyScalar(panel.intensity);
  });
  const texture = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  return texture;
}

// FPS: six feathered softbox cards. The two "key" cards are baked into their own map so the
// warmth slider can tint them in the shader; everything else is the always-on fill map.
function fpsEnvironments(pmrem) {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / (size * 0.2), i = (y * size + x) * 4;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
    pixels[i + 3] = Math.round(THREE.MathUtils.smoothstep(edge, 0, 1) * 255);
  }
  const feather = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  feather.minFilter = feather.magFilter = THREE.LinearFilter;
  feather.needsUpdate = true;
  const room = new THREE.Scene(), plane = new THREE.PlaneGeometry(1, 1);
  // x, y, z, width, height, power, rgb, isKey
  const cards = [
    [-2.3, 1.8, 4.5, 4.5, 5.8, 8, [1, 1, 1], true],      // big key, front left
    [3.4, 2, -2.5, 1.3, 5.2, 7.5, [0.94, 0.97, 1], false], // tall cool rim strip, back right
    [0, 4.8, 0.5, 5.5, 1.5, 5, [1, 1, 1], false],         // overhead strip
    [3, -0.5, 4, 3, 4, 1, [1, 1, 1], false],              // low front-right fill
    [0, 0.1, 5.5, 4.4, 3.3, 1.4, [1, 1, 1], false],       // frontal fill
    [-2, -3, -1, 3.5, 1.3, 0.65, [1, 1, 1], true],        // floor bounce
  ].map(([x, y, z, w, h, power, rgb, key]) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...rgb.map(c => c * power)), map: feather, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, y, z); mesh.scale.set(w, h, 1); mesh.lookAt(0, 0, 0);
    room.add(mesh);
    return { mesh, key };
  });
  room.background = new THREE.Color().setRGB(0.022, 0.023, 0.025);
  cards.forEach(c => { c.mesh.visible = !c.key; });
  const fill = pmrem.fromScene(room, 0.025).texture;
  room.background = new THREE.Color(0);
  cards.forEach(c => { c.mesh.visible = c.key; });
  const key = pmrem.fromScene(room, 0.025).texture;
  plane.dispose(); feather.dispose(); cards.forEach(c => c.mesh.material.dispose());
  return { fill, key };
}

// ---- material patch --------------------------------------------------------------------------
// One shader patch serves every mode; uniforms switch it between neutral (free), ship and fps.
//   gain     — multiplies all reflected light (ship viewer runs this at 1.4)
//   viewIbl  — look the IBL up in view space, so the softbox reflections turn with the camera (fps)
//   iblScale — scales only the diffuse irradiance term (fps: 0.28)
//   keyOn    — add the warmth-tinted key-card map (fps)
const shared = {
  uStudioGain: { value: 1 }, uStudioViewIbl: { value: 0 }, uStudioIblScale: { value: 1 },
  uStudioKeyOn: { value: 0 }, uStudioKeyEnv: { value: null }, uStudioKeyColour: { value: new THREE.Color(1, 1, 1) },
};
function patchedIblChunk() {
  const swaps = [
    ['vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );',
     'vec3 worldNormal = uStudioViewIbl > 0.5 ? normal : inverseTransformDirection( normal, viewMatrix );'],
    ['reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
     'if ( uStudioViewIbl < 0.5 ) reflectVec = inverseTransformDirection( reflectVec, viewMatrix );'],
    ['vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );',
     'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );\n\t\t\tenvMapColor.rgb += uStudioKeyOn * textureCubeUV( uStudioKeyEnv, envMapRotation * worldNormal, 1.0 ).rgb * uStudioKeyColour;'],
    ['vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
     'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );\n\t\t\tenvMapColor.rgb += uStudioKeyOn * textureCubeUV( uStudioKeyEnv, envMapRotation * reflectVec, roughness ).rgb * uStudioKeyColour;'],
    ['return PI * envMapColor.rgb * envMapIntensity;', 'return PI * envMapColor.rgb * envMapIntensity * uStudioIblScale;'],
  ];
  let chunk = THREE.ShaderChunk.envmap_physical_pars_fragment;
  for (const [from, to] of swaps) {
    if (!chunk.includes(from)) throw new Error('studio.js: three.js IBL chunk changed, cannot find: ' + from);
    chunk = chunk.replace(from, to);
  }
  return chunk;
}
const IBL_CHUNK = patchedIblChunk();
const GAIN = ['directDiffuse', 'indirectDiffuse', 'directSpecular', 'indirectSpecular'].map(k => `reflectedLight.${k} *= uStudioGain;`).join('\n');

export function prepareMaterial(material) {
  if (!material?.isMeshStandardMaterial || material.userData.studioLit) return;
  material.userData.studioLit = true;
  material.userData.baseEnvMapIntensity = material.envMapIntensity;
  const previous = material.onBeforeCompile, cacheKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, shared);
    shader.fragmentShader = 'uniform float uStudioGain, uStudioViewIbl, uStudioIblScale, uStudioKeyOn;\nuniform vec3 uStudioKeyColour;\nuniform sampler2D uStudioKeyEnv;\n'
      + shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', IBL_CHUNK)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + GAIN);
  };
  material.customProgramCacheKey = () => cacheKey + '|studio-v1';
  material.needsUpdate = true;
}

// ---- backdrops -------------------------------------------------------------------------------
// Ship: a full-screen ray-traced dark studio — sky gradient, a curved cove wall of radius 3.2
// model-radii, and a tiled floor with a soft pool of light and a contact shadow under the hull.
function shipBackdrop(scene, camera) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const colour = hex => ({ value: new THREE.Color(hex) });
  const uniforms = {
    uProjectionInverse: { value: camera.projectionMatrixInverse }, uCameraWorld: { value: camera.matrixWorld },
    uCentre: { value: new THREE.Vector2() }, uRadius: { value: 1 }, uFloor: { value: -0.5 },
    uFootprint: { value: new THREE.Vector2(0.5, 1) }, uShadow: { value: 0.62 },
    uSky: colour(0x080a0d), uHorizon: colour(0x11151b), uGround: colour(0x0b0e12),
    uPool: colour(0x1b2026), uLine: colour(0x080b10), uWarm: colour(0x1b1209),
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      uniform mat4 uProjectionInverse, uCameraWorld;
      varying vec3 vRay;
      void main() {
        vec4 ray = uProjectionInverse * vec4(position.xy, 1.0, 1.0);
        vRay = mat3(uCameraWorld) * ray.xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec2 uCentre, uFootprint;
      uniform float uRadius, uFloor, uShadow;
      uniform vec3 uSky, uHorizon, uGround, uPool, uLine, uWarm;
      varying vec3 vRay;
      const float ROOM = 3.2;

      vec3 floorAt(vec2 p) {
        float r2 = dot(p, p);
        vec3 c = mix(uGround, uPool, 1.0 / (1.0 + r2 * 0.18));
        vec2 tile = p / vec2(1.15, 0.7), width = max(fwidth(tile), vec2(0.0001));
        vec2 toEdge = abs(fract(tile - 0.5) - 0.5) / width;
        float seam = 1.0 - smoothstep(0.2, 1.15, min(toEdge.x, toEdge.y));
        float seamFade = (1.0 - smoothstep(0.15, 0.6, max(width.x, width.y))) / (1.0 + r2 * 0.12);
        c = mix(c, uLine, seam * seamFade * 0.26);
        vec2 s = p / max(uFootprint, vec2(0.08));
        float sr = dot(s, s);
        return c * (1.0 - uShadow / (1.0 + sr * sr * 3.0));
      }

      void main() {
        vec3 rd = normalize(vRay);
        vec3 ro = (cameraPosition - vec3(uCentre.x, 0.0, uCentre.y)) / uRadius;
        vec3 colour = mix(uHorizon, uSky, smoothstep(-0.15, 0.55, rd.y));
        colour += uWarm * pow(max(0.0, dot(rd, normalize(vec3(-0.7, 0.2, -1.0)))), 4.0) * 0.2;
        float aboveFloor = smoothstep(0.0, 0.06, ro.y - uFloor);
        if (ro.y > uFloor) {
          // far side of the cylinder: always a back wall, never a wall in front of the model
          float a = max(dot(rd.xz, rd.xz), 0.00001), b = dot(ro.xz, rd.xz);
          float disc = b * b - a * (dot(ro.xz, ro.xz) - ROOM * ROOM);
          if (disc > 0.0) {
            float t = (-b + sqrt(disc)) / a;
            if (t > 0.0) {
              vec3 w = ro + rd * t;
              float h = max(0.0, w.y - uFloor);
              vec3 wall = mix(mix(uGround, uPool, 0.14), uSky, smoothstep(0.0, 3.8, h));
              vec2 around = w.xz / ROOM;
              wall = mix(wall, uHorizon, (1.0 - smoothstep(0.2, 1.6, abs(around.x - around.y))) * 0.18 / (1.0 + h * 0.4));
              colour = mix(colour, wall, (1.0 - smoothstep(14.0, 30.0, t)) * aboveFloor);
            }
          }
          if (rd.y < -0.0001) {
            float t = (uFloor - ro.y) / rd.y;
            vec2 p = ro.xz + rd.xz * t;
            float cove = 1.0 - smoothstep(ROOM - 0.65, ROOM + 0.35, length(p));
            colour = mix(colour, floorAt(p), cove * (1.0 - smoothstep(10.0, 25.0, t)) * aboveFloor);
          }
        }
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = -1e4; mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    fit(box, radius) {
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      uniforms.uCentre.value.set(centre.x, centre.z);
      uniforms.uRadius.value = Math.max(radius, 0.001);
      uniforms.uFloor.value = box.min.y / radius;
      uniforms.uFootprint.value.set(Math.max(size.x / radius * 0.54, 0.12), Math.max(size.z / radius * 0.54, 0.12));
    },
  };
}

// FPS: a lit charcoal floor (it takes the studio lights) with faint tile seams, fading out.
function fpsFloor(scene) {
  const uniforms = { uUnit: { value: 1 }, uExtent: { value: 16 } };
  const material = new THREE.MeshStandardMaterial({ color: 0x242424, roughness: 0.94, metalness: 0.02, transparent: true, depthWrite: false, envMapIntensity: 0.22 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform float uExtent;\nvarying vec2 vFloor;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xy * uExtent;');
    shader.fragmentShader = 'uniform float uUnit;\nvarying vec2 vFloor;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = vFloor / uUnit;
      float d = length(p);
      vec2 cell = p / 0.9, aa = max(fwidth(cell), vec2(0.0001));
      vec2 line = abs(fract(cell - 0.5) - 0.5) / aa;
      float seam = (1.0 - min(min(line.x, line.y), 1.0)) * (1.0 - smoothstep(1.5, 5.0, d));
      diffuseColor.rgb *= 1.0 - seam * 0.24;
      diffuseColor.a *= (1.0 - smoothstep(2.4, 7.0, d)) * 0.94;`);
  };
  material.customProgramCacheKey = () => 'fps-floor-v1';
  prepareMaterial(material);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 10; mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    fit(box, radius) {
      const centre = box.getCenter(new THREE.Vector3());
      uniforms.uUnit.value = radius; uniforms.uExtent.value = radius * 16;
      mesh.position.set(centre.x, box.min.y - radius * 0.002, centre.z);
      mesh.scale.set(radius * 16, radius * 16, 1);
    },
  };
}

// ---- rig -------------------------------------------------------------------------------------
const PRESETS = {
  ship: {
    exposure: 1.1, envMapIntensity: 0.55, gain: 1.4, viewIbl: 0, iblScale: 1, keyOn: 0, followCamera: false,
    hemisphere: [0xf2f0ed, 0x51545d, 0.65],
    lights: [[[-3, 5, -4], 0xffdfb8, 1.8], [[4, 2, -1.5], 0xdbe7ff, 0.85], [[1, 3, 5], 0xffe8d1, 0.95]],
  },
  fps: {
    exposure: 1.16, envMapIntensity: 1.25, gain: 1, viewIbl: 1, iblScale: 0.28, keyOn: 1, followCamera: true,
    hemisphere: [0xe8ecf1, 0x4b4b4b, 0.24],
    lights: [[[-3.5, 4.5, 5], 'warmth', 2.6], [[4, 1, 4], 0xfffcfa, 1.1], [[2, 3, -4], 0xe5efff, 1.5]],
    brighter: { exposure: 1.5, hemisphere: 0.36, lights: [2.6, 1.2, 1.5] },
  },
};

export function createStudio(renderer, scene, camera) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const shipEnv = shipEnvironment(pmrem), fpsEnv = fpsEnvironments(pmrem);
  pmrem.dispose();
  shared.uStudioKeyEnv.value = fpsEnv.key;

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x000000, 0);
  const rig = new THREE.Group();
  const lights = [0, 1, 2].map(() => { const l = new THREE.DirectionalLight(0xffffff, 0); rig.add(l, l.target); return l; });
  scene.add(hemisphere, rig);
  const backdrop = shipBackdrop(scene, camera), floor = fpsFloor(scene);
  const tracked = new Set();
  const state = { mode: 'free', warmth: DEFAULT_WARMTH, brighter: false };

  function applyMaterials() {
    const preset = PRESETS[state.mode];
    for (const m of tracked) m.envMapIntensity = preset ? preset.envMapIntensity : m.userData.baseEnvMapIntensity;
  }

  // Returns the renderer settings the viewer should adopt (null in free mode).
  function set(mode, { warmth = state.warmth, brighter = state.brighter } = {}) {
    Object.assign(state, { mode, warmth, brighter });
    const preset = PRESETS[mode];
    backdrop.mesh.visible = mode === 'ship';
    floor.mesh.visible = mode === 'fps';
    if (!preset) {
      shared.uStudioGain.value = 1; shared.uStudioViewIbl.value = 0; shared.uStudioIblScale.value = 1; shared.uStudioKeyOn.value = 0;
      hemisphere.intensity = 0; lights.forEach(l => { l.intensity = 0; });
      applyMaterials();
      return null;
    }
    const bright = brighter && preset.brighter;
    const key = warmthColour(warmth);
    shared.uStudioGain.value = preset.gain; shared.uStudioViewIbl.value = preset.viewIbl;
    shared.uStudioIblScale.value = preset.iblScale; shared.uStudioKeyOn.value = preset.keyOn;
    shared.uStudioKeyColour.value.copy(key);
    hemisphere.color.setHex(preset.hemisphere[0]); hemisphere.groundColor.setHex(preset.hemisphere[1]);
    hemisphere.intensity = bright ? bright.hemisphere : preset.hemisphere[2];
    preset.lights.forEach(([position, colour, intensity], i) => {
      lights[i].position.fromArray(position);
      if (colour === 'warmth') lights[i].color.copy(key); else lights[i].color.setHex(colour);
      lights[i].intensity = bright ? bright.lights[i] : intensity;
    });
    scene.environment = mode === 'ship' ? shipEnv : fpsEnv.fill;
    scene.environmentIntensity = 1;
    scene.environmentRotation.set(0, 0, 0);
    applyMaterials();
    return { toneMapping: 'Neutral', exposure: bright ? bright.exposure : preset.exposure, background: mode === 'fps' ? '#121417' : '#080a0d' };
  }

  return {
    get mode() { return state.mode; },
    set,
    // Hand every model material to the studio: patches the shader once and tracks envMapIntensity.
    track(materials) { tracked.clear(); for (const m of materials) { prepareMaterial(m); if (m?.isMeshStandardMaterial) tracked.add(m); } applyMaterials(); },
    prepare: prepareMaterial,
    fit(box, radius) { backdrop.fit(box, radius); floor.fit(box, radius); },
    update(target) {
      rig.position.copy(target);
      if (PRESETS[state.mode]?.followCamera) rig.quaternion.copy(camera.quaternion); else rig.quaternion.identity();
    },
  };
}
