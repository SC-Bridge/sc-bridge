// Copied from research-development/model-poc/sbscene.js at commit bff8d8d (Stage C9).
// Do not edit here: change model-poc first, then copy it again with a new header.

// Loads a StarBreaker decomposed GLB package (scene.json + Data/) and builds three.js
// materials from its material sidecars and palettes, so paints switch at runtime.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Pose a loaded body with a still frame of a game clip. A worn package's parts each carry their own
// copy of the player skeleton (same bone names and bind pose), and the exporter drops body clips from
// GLB packages, so the clip comes from a separate GLB (`armour export --kind glb --body-anim`): sample its
// first clip at `time` seconds and copy each animated bone's local transform onto every skeleton node of
// that name under `object`. The pose GLBs hold a whole body (45 MB and more), so the site uses a frame
// baked from one (samplePose, pipeline/c9_pose.mjs) with applyPoseFrame; applyPose is the two in turn.
const poseCache = new Map();
export async function applyPose(object, url, time = 0) {
  if (!poseCache.has(url)) poseCache.set(url, new GLTFLoader().loadAsync(encodeURI(url)));
  return applyPoseFrame(object, samplePose(await poseCache.get(url), time));
}

// One frame of a pose GLB's first clip: animated bone name -> [px, py, pz, qx, qy, qz, qw, sx, sy, sz]
// (its local transform at `time` seconds). Where a name occurs twice, the last node in traversal wins.
export function samplePose(gltf, time = 0) {
  const clip = gltf.animations[0];
  if (!clip) throw Error('no clip in the pose GLB');
  const source = cloneSkinned(gltf.scene);
  const mixer = new THREE.AnimationMixer(source);
  mixer.clipAction(clip).play();
  mixer.setTime(Math.min(time, clip.duration));
  const animated = new Set(clip.tracks.map(t => t.name.split('.')[0]));
  const bones = {};
  source.traverse(o => {
    if (animated.has(o.name)) bones[o.name] = [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];
  });
  return bones;
}

// Set every skeleton node under `object` named in `bones` (samplePose's shape) to that local transform.
export function applyPoseFrame(object, bones) {
  // A part's skin lists only the joints it is weighted to, so a joint between two of them (Spine2 in a
  // shirt) loads as a plain node, not a Bone. Left at rest it bends everything below it, so pose every
  // node that is a bone or has one beneath it.
  const skeletal = new Set();
  object.traverse(o => { if (o.isBone) for (let p = o; p && p !== object; p = p.parent) skeletal.add(p); });
  let posed = 0;
  object.traverse(o => {
    const t = skeletal.has(o) && Object.hasOwn(bones, o.name) && bones[o.name];
    if (!t) return;
    o.position.fromArray(t, 0); o.quaternion.fromArray(t, 3); o.scale.fromArray(t, 7);
    posed++;
  });
  object.updateMatrixWorld(true);
  return posed;
}

const json = url => fetch(url).then(r => { if (!r.ok) throw Error(`${r.status} ${url}`); return r.json(); });
const optionalJson = url => json(url).catch(() => null);
const attr = (sub, name) => sub.authored_attributes?.find(a => a.name === name)?.value;
const rgb = text => (text || '1,1,1').split(',').map(Number);
const mul = (a, b) => a.map((v, i) => v * b[i]);
const linear = c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);

// shipPalette: draw every attached child with the ship's palette (stock or painted), even a child that
// names its own. In-game screenshots show a Caterpillar's pod doors, command module, thrusters and turret
// housing taking the ship's paint though each names its own palette (pipeline/out/iso_render_issues.md §3).
// Off by default while it is checked against more ships.
// resolve(path) -> URL: every file is named by its path from the export root (`Packages/<pkg>/scene.json`,
// `Data/...`); the default is exportRoot + path. The site passes one that looks the path up in an item's
// manifest of content-hashed files (tools docs/design/item-3d-design.md).
// skipMeshes: mesh asset paths whose entities are placed as empty nodes (their children still hang from
// them) and whose mesh and sidecar are never fetched: a worn item shown without its wearer.
export async function loadPackage(exportRoot, packageDir, onProgress = () => {}, { shipPalette = false, resolve = null, skipMeshes = [] } = {}) {
  const root = exportRoot.replace(/\/?$/, '/');
  const url = resolve || (path => encodeURI(root + path));
  const skip = new Set(skipMeshes);
  const pkg = packageDir.replace(/\/?$/, '/');
  const [scene, palettesFile, paintsFile, liveriesFile] = await Promise.all([
    json(url(pkg + 'scene.json')), json(url(pkg + 'palettes.json')), optionalJson(url(pkg + 'paints.json')), optionalJson(url(pkg + 'liveries.json')),
  ]);
  const palettes = new Map(palettesFile.palettes.map(p => [p.id, p]));
  const paints = paintsFile?.paint_variants || [];
  const rootPaletteId = scene.root_entity.palette_id;
  const exteriorSidecars = new Set(liveriesFile?.liveries.find(l => l.palette_id === rootPaletteId)?.material_sidecars || [scene.root_entity.material_sidecar]);

  // Published GLBs are meshopt-compressed (plans/stage-c C1); uncompressed ones load the same.
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const textureLoader = new THREE.TextureLoader();
  const gltfCache = new Map(), sidecarCache = new Map(), textureCache = new Map(), materialCache = new Map();
  const stats = { families: {}, missingTextures: 0, unmatchedMaterials: 0 };

  const sidecar = path => {
    if (!sidecarCache.has(path)) sidecarCache.set(path, optionalJson(url(path)));
    return sidecarCache.get(path);
  };
  const mesh = path => {
    if (!gltfCache.has(path)) gltfCache.set(path, gltfLoader.loadAsync(url(path)).then(g => g.scene));
    // SkeletonUtils.clone re-binds skinned meshes to the cloned bones; Object3D.clone leaves them on
    // the cached original's, which is never in the scene, so a mounted skinned part ignores its mount.
    return gltfCache.get(path).then(s => cloneSkinned(s));
  };
  function texture(path, { srgb = false, tiling = 1 } = {}) {
    if (!path) return null;
    const key = `${path}|${srgb}|${tiling}`;
    if (textureCache.has(key)) return textureCache.get(key);
    const t = textureLoader.load(url(path), undefined, undefined, () => { stats.missingTextures++; });
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(tiling || 1);
    t.anisotropy = 8;
    textureCache.set(key, t);
    return t;
  }
  const slot = (sub, role) => sub.texture_slots?.find(t => t.role === role && !t.is_virtual && t.export_path)?.export_path;
  const slotByName = (sub, name) => sub.texture_slots?.find(t => t.slot === name && !t.is_virtual && t.export_path)?.export_path;

  // The object's own smoothness map: the ddna alpha of its normal_gloss slot, exported as a separate image.
  const objectSmoothness = sub => sub.ddna_derivations?.find(d => d.role === 'roughness' && d.status === 'exported' && d.export_path)?.export_path;

  // CryEngine materials are specular/gloss; three.js is metal/rough.
  //  - Metal: a layer flagged metallic, or a dark diffuse with a bright specular (the usual way a
  //    metallic palette finish is authored). Its colour is the specular colour.
  //  - Otherwise a dielectric whose reflectance at normal incidence (F0) is the specular colour.
  //  - smoothness = authored gloss × the layer's smoothness map × the object's smoothness map;
  //    roughness = 1 − smoothness. The exporter writes smoothness maps as sqrt(1 − s), so undo that.
  //  - A specular map (Illum's SPECULAR_MAP slot) scales a dielectric's F0 per texel.
  function specGloss({ diffuse, specular, metallic = false, gloss, map = null, normalMap = null, layerSmooth = null, objectSmooth = null, specMap = null }) {
    const metal = metallic || (Math.max(...diffuse) < 0.1 && Math.max(...specular) > 0.25);
    const useSpecMap = !!specMap && !metal;
    const m = new THREE.MeshStandardMaterial({ color: linear(metal ? specular : diffuse), metalness: metal ? 1 : 0, roughness: 1, map, normalMap, roughnessMap: layerSmooth });
    const u = { sbGloss: { value: gloss }, sbF0: { value: linear(specular) }, sbObjectSmooth: { value: objectSmooth }, sbSpecMap: { value: specMap } };
    if (objectSmooth || useSpecMap) m.defines = { ...m.defines, USE_UV: '' };
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, u);
      let f = 'uniform float sbGloss;\nuniform vec3 sbF0;\n' + (objectSmooth ? 'uniform sampler2D sbObjectSmooth;\n' : '')
        + (useSpecMap ? 'uniform sampler2D sbSpecMap;\n' : '') + shader.fragmentShader;
      f = f.replace('#include <roughnessmap_fragment>', `
        float sbSmooth = sbGloss;
        #ifdef USE_ROUGHNESSMAP
          float sbLayer = texture2D( roughnessMap, vRoughnessMapUv ).g;
          sbSmooth *= 1.0 - sbLayer * sbLayer;
        #endif
        ${objectSmooth ? 'float sbObject = texture2D( sbObjectSmooth, vUv ).g;\n        sbSmooth *= 1.0 - sbObject * sbObject;' : ''}
        float roughnessFactor = clamp( 1.0 - sbSmooth, 0.015, 1.0 );`);
      if (!metal) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        vec3 sbSpec = sbF0${useSpecMap ? ' * texture2D( sbSpecMap, vUv ).rgb' : ''};
        material.specularColor = sbSpec;
        material.specularF90 = 1.0;
        material.diffuseColor = diffuseColor.rgb * ( 1.0 - max( max( sbSpec.r, sbSpec.g ), sbSpec.b ) );`);
      shader.fragmentShader = f;
    };
    m.customProgramCacheKey = () => `sb-specgloss-2|${metal}|${!!objectSmooth}|${useSpecMap}`;
    return m;
  }

  function hardSurface(sub, palette) {
    const layer = sub.layer_manifest?.[0];
    if (!layer) return illum(sub);
    const channel = layer.palette_channel?.name;
    const finish = channel ? palette?.finish?.[channel] : null;
    const snap = layer.layer_snapshot || {};
    // A palette-tinted layer takes the palette colour in place of its authored tint (that grey is only a preview value).
    const tint = (channel && palette?.[channel]) || layer.tint_color || [1, 1, 1];
    const metallic = snap.metallic >= 0.5;
    const tiling = layer.uv_tiling;
    return specGloss({
      diffuse: mul(snap.diffuse || [1, 1, 1], tint),
      // A metal layer's colour is its specular colour, and the layer tint applies to that.
      specular: metallic ? mul(snap.specular || [1, 1, 1], tint) : finish?.specular || snap.specular || [0.04, 0.04, 0.04],
      metallic,
      gloss: (finish?.glossiness ?? (snap.shininess ?? 255) / 255) * (layer.gloss_mult ?? 1),
      map: texture(layer.diffuse_export_path, { srgb: true, tiling }),
      normalMap: texture(slot(sub, 'normal_gloss')) || texture(layer.normal_export_path, { tiling }),
      layerSmooth: texture(layer.roughness_export_path, { tiling }),
      objectSmooth: texture(objectSmoothness(sub)),
      specMap: texture(slot(layer, 'specular_support'), { srgb: true, tiling }),
    });
  }

  // One layer's flat values: the palette colour replaces a palette-tinted layer's authored tint,
  // and a metal layer is coloured by its specular, as in hardSurface. A layer flagged metallic tints
  // its own specular. A metal palette finish (dark diffuse, bright finish specular: chrome) takes the
  // finish specular as it is; tinting that by the near-black palette colour drew chrome black.
  function layerValues(layer, palette) {
    const channel = layer.palette_channel?.name;
    const finish = channel ? palette?.finish?.[channel] : null;
    const snap = layer.layer_snapshot || {};
    const tint = (channel && palette?.[channel]) || layer.tint_color || [1, 1, 1];
    const diffuse = mul(snap.diffuse || [1, 1, 1], tint);
    const flagged = snap.metallic >= 0.5;
    const specular = finish?.specular || snap.specular || [0.04, 0.04, 0.04];
    const metal = flagged || (Math.max(...diffuse) < 0.1 && Math.max(...specular) > 0.25);
    return {
      color: flagged ? mul(snap.specular || [1, 1, 1], tint) : metal ? specular : diffuse,
      f0: specular,
      metal: metal ? 1 : 0,
      gloss: (finish?.glossiness ?? (snap.shininess ?? 255) / 255) * (layer.gloss_mult ?? 1),
    };
  }

  // LayerBlend_V2 (worn armour): BaseLayer4 is the base; BaseLayer3, 2 and 1 mix over it by the
  // blend mask's blue, green and red channels — the StarBreaker Blender add-on's rule.
  function layerBlend(sub, palette) {
    const named = Object.fromEntries((sub.layer_manifest || []).map(l => [l.name, l]));
    const layers = [1, 2, 3, 4].map(i => named[`BaseLayer${i}`]);
    const mask = texture(slot(sub, 'blend_mask'));
    if (!layers[3] || !mask) return hardSurface(sub, palette);
    const v = layers.map(l => l ? layerValues(l, palette) : null);
    const objectSmooth = texture(objectSmoothness(sub));
    const m = new THREE.MeshStandardMaterial({ normalMap: texture(slot(sub, 'normal_gloss')) });
    // Per-layer maps: the detail diffuse multiplies the layer colour, the layer smoothness map its
    // gloss (written as sqrt(1 − s)); each tiles by the layer's UVTiling. Missing maps are white.
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    black.needsUpdate = true;
    const u = {
      sbBlend: { value: mask },
      sbBlendTiling: { value: Number(sub.public_params?.BlendMapTiling ?? 1) },
      sbHas: { value: v.map(x => x ? 1 : 0) },
      sbCol: { value: v.map(x => linear(x?.color || [0, 0, 0])) },
      sbF0s: { value: v.map(x => linear(x?.f0 || [0, 0, 0])) },
      sbMet: { value: v.map(x => x?.metal || 0) },
      sbGl: { value: v.map(x => x?.gloss || 0) },
      sbTile: { value: layers.map(l => l?.uv_tiling || 1) },
      sbObjectSmooth: { value: objectSmooth },
    };
    layers.forEach((l, i) => {
      u[`sbDiff${i}`] = { value: texture(l?.diffuse_export_path, { srgb: true }) || white };
      u[`sbRough${i}`] = { value: texture(l?.roughness_export_path) || black };
    });
    const sample = i => `
          d = texture2D( sbDiff${i}, vUv * sbTile[${i}] ).rgb;
          r = texture2D( sbRough${i}, vUv * sbTile[${i}] ).g;
          c[${i}] = sbCol[${i}] * ( sbMet[${i}] > 0.5 ? vec3( 1.0 ) : d );
          g[${i}] = sbGl[${i}] * ( 1.0 - r * r );`;
    m.defines = { USE_UV: '' };
    m.userData.sbUniforms = u;  // lets a capture script wait for these textures to load
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, u);
      let f = `uniform sampler2D sbBlend; uniform float sbBlendTiling; uniform float sbHas[4];
        uniform vec3 sbCol[4]; uniform vec3 sbF0s[4]; uniform float sbMet[4]; uniform float sbGl[4]; uniform float sbTile[4];
        uniform sampler2D sbDiff0; uniform sampler2D sbDiff1; uniform sampler2D sbDiff2; uniform sampler2D sbDiff3;
        uniform sampler2D sbRough0; uniform sampler2D sbRough1; uniform sampler2D sbRough2; uniform sampler2D sbRough3;
        ${objectSmooth ? 'uniform sampler2D sbObjectSmooth;' : ''}
        vec3 sbF0; float sbMetal; float sbGloss;
        ` + shader.fragmentShader;
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sbMask = texture2D( sbBlend, vUv * sbBlendTiling ).rgb;
        vec3 c[4]; float g[4]; vec3 d; float r;
        ${[0, 1, 2, 3].map(sample).join('')}
        vec3 sbC = c[3]; sbF0 = sbF0s[3]; sbMetal = sbMet[3]; sbGloss = g[3];
        for ( int i = 2; i >= 0; i-- ) {
          float k = sbHas[i] * sbMask[i];
          sbC = mix( sbC, c[i], k ); sbF0 = mix( sbF0, sbF0s[i], k );
          sbMetal = mix( sbMetal, sbMet[i], k ); sbGloss = mix( sbGloss, g[i], k );
        }
        diffuseColor.rgb *= sbC;`);
      f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sbMetal;');
      f = f.replace('#include <roughnessmap_fragment>', `
        float sbSmooth = sbGloss;
        ${objectSmooth ? 'float sbObject = texture2D( sbObjectSmooth, vUv ).g;\n        sbSmooth *= 1.0 - sbObject * sbObject;' : ''}
        float roughnessFactor = clamp( 1.0 - sbSmooth, 0.015, 1.0 );`);
      f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = mix( sbF0, diffuseColor.rgb, sbMetal );
        material.specularF90 = 1.0;
        material.diffuseColor = diffuseColor.rgb * ( 1.0 - sbMetal ) * ( 1.0 - max( max( sbF0.r, sbF0.g ), sbF0.b ) );`);
      shader.fragmentShader = f;
    };
    m.customProgramCacheKey = () => `sb-layerblend-2|${!!objectSmooth}`;
    return m;
  }

  function illum(sub) {
    const map = texture(slot(sub, 'base_color'), { srgb: true });
    const m = specGloss({
      diffuse: rgb(attr(sub, 'Diffuse')), specular: rgb(attr(sub, 'Specular')), gloss: Number(attr(sub, 'Shininess') ?? 128) / 255,
      map, normalMap: texture(slot(sub, 'normal_gloss')), objectSmooth: texture(objectSmoothness(sub)),
      specMap: texture(slot(sub, 'specular_support'), { srgb: true }),
    });
    const e = sub.emissive;
    if (e?.strength > 0) {
      m.emissive = linear(e.color.map(v => v * e.strength));
      m.emissiveMap = e.uses_base_texture ? map : texture(e.emittance_texture?.export_path, { srgb: true });
    }
    alpha(m, sub);
    if (sub.decoded_feature_flags?.tokens?.includes('DECAL')) decalBase(m);
    if (sub.alpha_config?.forward_rendering && e?.strength > 0) { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
    return m;
  }

  // HairPBR, after the game's HairPBR.cfxb (decoded with starbreaker-shadercache `reconstruct`; the
  // source is not committed). Cards and coats are not textured with colour: GetHairColor turns
  // BaseMelanin and its redness into an absorption and back into a colour, times BaseTintColor, and
  // the dye layer is mixed over it. Their TexSlot1 is the opacity mask, read from red: cards clip at
  // the shader's alphaRef 0.25, coats (brow and stubble bases) blend. A HAIR_CAP's TexSlot1 is a
  // colour map whose alpha is the coverage. Per-strand terms are averaged: hairID 0.5 (the noise and
  // ID maps' mid value) and the dye's root-to-tip shift taken mid-strand; no dye mask is bound, so
  // its colour map reads white.
  function hair(sub) {
    const p = sub.public_params || {};
    const num = (name, d) => Number(p[name] ?? d);
    const vec = (name, d) => { const v = p[name] ?? d; return (Array.isArray(v) ? v : rgb(String(v))).slice(0, 3); };
    const tokens = sub.decoded_feature_flags?.tokens || [];
    const path = slot(sub, 'opacity') || slot(sub, 'base_color');
    const tint = vec('BaseTintColor', '1,1,1');
    // Every branch ends multiplied by the material's Diffuse (MatDifColor) and clamped below 0.99:
    // that is what makes a white scalp-cap map dark.
    const finish = c => mul(c, rgb(attr(sub, 'Diffuse'))).map(v => Math.min(Math.max(v, 0.0001), 0.99));
    if (tokens.includes('HAIR_CAP')) {
      return new THREE.MeshStandardMaterial({ map: texture(path, { srgb: true }), color: linear(finish(tint)), roughness: 1,
                                              transparent: true, depthWrite: false });
    }
    const beta = 0.3, denom = ((((0.245 * beta + 5.574) * beta - 10.73) * beta + 2.532) * beta - 0.215) * beta + 5.969;
    const colourFromAbsorption = s => s.map(v => Math.exp(-Math.sqrt(v) * denom));
    const hairColour = (melanin, redness) => {
      const eu = [0.419, 0.697, 1.37].map(v => v * 1.2), pheo = [0.187, 0.4, 1.05].map(v => Math.pow(v * 2.4, 1.35));
      const q = -Math.log(Math.max(1 - melanin * melanin, 0.0001));
      return colourFromAbsorption(eu.map((v, i) => q * (1 - redness) * v + q * redness * pheo[i]));
    };
    const hairID = 0.5, sat = v => Math.min(Math.max(v, 0), 1);
    const melanin = tokens.includes('CARD_ID_MAP') ? num('BaseMelanin', 0.5) + (hairID - 0.5) * num('BaseMelaninVariation', 0.25) * 0.5
                                                  : num('BaseMelanin', 0.5) + hairID * hairID * num('BaseMelaninVariation', 0.25);
    let colour = mul(hairColour(sat(melanin), num('BaseMelaninRedness', 0.5)), tint);
    const dye = num('DyeAmount', 0);
    if (dye > 0) {
      const dyeColour = vec('DyeColor', '1,1,1').map(c => Math.pow(sat(Math.sqrt(c) + (0.5 - hairID) * 0.75 * num('DyePigmentVariation', 0)), 2));
      const perHair = Math.sqrt(sat((dye - hairID) * 2)), w = perHair + (1 - perHair) * dye * dye;
      const dyed = colour.map((c, i) => c + (dyeColour[i] - c) * w);
      const fade = Math.max(num('DyeFadeout', 0), 0.001), x = sat(0.5 - num('DyeShift', 0)) / fade;
      const shift = x >= 1 ? 1 : x * x * (3 - 2 * x);
      colour = colour.map((c, i) => c + (dyed[i] - c) * shift);
    }
    const coat = tokens.includes('HAIR_COAT');
    const m = new THREE.MeshStandardMaterial({ color: linear(finish(colour)), roughness: 1 - num('Smoothness', 0.65), metalness: 0,
                                               alphaMap: texture(path), side: THREE.DoubleSide });
    if (coat) { m.transparent = true; m.depthWrite = false; } else m.alphaTest = 0.25;
    // three reads an alpha map's green channel; the hair mask is in red.
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>',
      '#ifdef USE_ALPHAMAP\n\tdiffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).r;\n#endif'); };
    m.customProgramCacheKey = () => 'sb-hair-1';
    return m;
  }

  function alpha(m, sub) {
    const a = sub.alpha_config || {};
    if (a.alpha_test > 0) m.alphaTest = a.alpha_test;
    if (a.opacity < 1) { m.opacity = a.opacity; m.transparent = true; m.depthWrite = false; }
    if (a.two_sided) m.side = THREE.DoubleSide;
  }

  function decalBase(m) {
    m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
    m.userData.isDecal = true;
    return m;
  }

  function meshDecal(sub, palette) {
    const d = sub.decal || {};
    if (d.kind === 'color_sheet') {
      const path = slotByName(sub, d.slots.base_color);
      if (!path) return null; // render-to-texture text decals carry no image
      // The game multiplies the sheet by the material's Diffuse in every tint mode (MeshDecal's
      // ApplyTintsAndPalette), and shapes its alpha as saturate(pow(a × DecalAlphaMultiplier,
      // DecalFalloff)). Palette tints (ETintModeType 1–6) need the tint-mode map and are not drawn.
      const m = decalBase(new THREE.MeshStandardMaterial({ map: texture(path, { srgb: true }), color: linear(rgb(attr(sub, 'Diffuse'))), roughness: 0.6 }));
      m.alphaTest = sub.alpha_config?.alpha_test || 0.05;
      const u = { sbMult: { value: Number(d.public_params?.DecalAlphaMultiplier ?? 1) }, sbFall: { value: Number(d.public_params?.DecalFalloff ?? 1) } };
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, u);
        shader.fragmentShader = 'uniform float sbMult;\nuniform float sbFall;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.a = clamp( pow( max( diffuseColor.a * sbMult, 0.0 ), sbFall ), 0.0, 1.0 );`);
      };
      m.customProgramCacheKey = () => 'sb-color-sheet-decal-1';
      return m;
    }
    if (d.kind === 'stencil_palette') {
      const stencil = palette?.decal;
      if (!stencil?.export_path) return null;
      const m = decalBase(new THREE.MeshStandardMaterial({ map: texture(stencil.export_path), roughness: 0.6 }));
      const u = { r: { value: linear(stencil.red) }, g: { value: linear(stencil.green) }, b: { value: linear(stencil.blue) }, o: { value: d.public_params?.StencilOpacity ?? 1 } };
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { sbR: u.r, sbG: u.g, sbB: u.b, sbO: u.o });
        shader.fragmentShader = 'uniform vec3 sbR,sbG,sbB;uniform float sbO;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          vec4 sbS = texture2D(map, vMapUv);
          float sbSum = max(sbS.r + sbS.g + sbS.b, 0.0001);
          diffuseColor.rgb = (sbR * sbS.r + sbG * sbS.g + sbB * sbS.b) / sbSum;
          diffuseColor.a *= clamp(max(sbS.r, max(sbS.g, sbS.b)), 0.0, 1.0) * sbO;`);
      };
      m.customProgramCacheKey = () => 'sb-stencil-decal';
      return m;
    }
    if (d.kind === 'relief_only') {
      // Panel-line relief: the host surface keeps its colour. Without parallax, fake the depth by
      // darkening grooves and lifting ridges from the height map, inside the decal's coverage.
      const coverage = slotByName(sub, d.slots.coverage), height = slotByName(sub, d.slots.height);
      if (!coverage) return null;
      const m = decalBase(new THREE.MeshStandardMaterial({ map: texture(coverage, { srgb: true }), normalMap: texture(slotByName(sub, d.slots.normal_gloss)), roughness: 0.5 }));
      if (!height) { m.color.set(0x000000); m.opacity = 0.35; return m; }
      const u = { h: { value: texture(height) }, bias: { value: d.public_params?.PomHeightBias ?? 0.5 } };
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { sbHeight: u.h, sbBias: u.bias });
        shader.fragmentShader = 'uniform sampler2D sbHeight;uniform float sbBias;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          float sbCover = texture2D(map, vMapUv).a;
          float sbDepth = texture2D(sbHeight, vMapUv).r - sbBias;
          diffuseColor.rgb = sbDepth < 0.0 ? vec3(0.0) : vec3(0.55);
          diffuseColor.a *= sbCover * clamp(abs(sbDepth) * (sbDepth < 0.0 ? 2.2 : 0.8), 0.0, 0.7);`);
      };
      m.customProgramCacheKey = () => 'sb-relief-decal';
      return m;
    }
    return null;
  }

  // DECALS: a decal sheet placed by coordinates the game packs into the vertex colour. Its RGB is
  // one 24-bit number holding two 12-bit halves, each scaled by /4095 × 4 − 0.5; an x in (2, 3]
  // samples the diffuse decal sheet at x − 2 and, by its alpha, lays its colour over the surface and
  // sets the surface's specular and gloss to the material's DiffuseDecalSpec and DiffuseDecalGloss
  // (0–255) (the game's UnpackVertexColourDataIndex and ApplyDiffuseDecals). Wraps whatever material
  // the family built, so it applies whether or not the layers resolved.
  function withDecalSheet(m, sub) {
    const sheet = sub.decoded_feature_flags?.tokens?.includes('DECALS') ? texture(slot(sub, 'decal_sheet'), { srgb: true }) : null;
    if (!m || !sheet || m.vertexColors) return m;
    const p = sub.public_params || {};
    const u = {
      sbDecalSheet: { value: sheet },
      // Missing values take the shader's own defaults (LayerBlendParams: 0.04 and 10).
      sbDecalSpec: { value: linear(p.DiffuseDecalSpec ? rgb(p.DiffuseDecalSpec) : [0.04, 0.04, 0.04]) },
      sbDecalGloss: { value: Number(p.DiffuseDecalGloss ?? 10) / 255 },
    };
    m.userData.sbUniforms = { ...m.userData.sbUniforms, ...u };
    const base = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (shader, renderer) => {
      base?.call(m, shader, renderer);
      Object.assign(shader.uniforms, u);
      shader.vertexShader = 'attribute vec4 color;\nvarying vec2 sbDecalTC;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 sbPacked = floor( color.rgb * 255.0 + 0.5 );
        float sbBits = sbPacked.r * 65536.0 + sbPacked.g * 256.0 + sbPacked.b;
        float sbHigh = floor( sbBits / 4096.0 );
        sbDecalTC = vec2( sbHigh, sbBits - sbHigh * 4096.0 ) / 4095.0 * 4.0 - 0.5;`);
      shader.fragmentShader = 'uniform sampler2D sbDecalSheet;\nuniform vec3 sbDecalSpec;\nuniform float sbDecalGloss;\nvarying vec2 sbDecalTC;\n' + shader.fragmentShader
        .replace('#include <emissivemap_fragment>', `
        float sbDecalA = 0.0;
        if ( sbDecalTC.x > 2.0 && sbDecalTC.x <= 3.0 ) {
          vec4 sbDecal = texture2D( sbDecalSheet, vec2( sbDecalTC.x - 2.0, sbDecalTC.y ) );
          sbDecalA = sbDecal.a;
          diffuseColor.rgb = mix( diffuseColor.rgb, sbDecal.rgb, sbDecalA );
          metalnessFactor = mix( metalnessFactor, 0.0, sbDecalA );
          roughnessFactor = mix( roughnessFactor, clamp( 1.0 - sbDecalGloss, 0.015, 1.0 ), sbDecalA );
        }
        #include <emissivemap_fragment>`)
        // After the family's own lights_physical overrides, so the decal's specular wins where it lies.
        .replace('#include <lights_fragment_begin>', `
        material.specularColor = mix( material.specularColor, sbDecalSpec, sbDecalA );
        material.diffuseColor = mix( material.diffuseColor, diffuseColor.rgb * ( 1.0 - max( max( sbDecalSpec.r, sbDecalSpec.g ), sbDecalSpec.b ) ), sbDecalA );
        #include <lights_fragment_begin>`);
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : ''}|sb-decal-sheet-2`;
    return m;
  }

  // A hull stencil (camo and other patterns painted over the base layer): the game's stencilLib
  // ApplyStencil_ThreeChannels, tint path. The mask's R, G and B are distance fields with a hard
  // edge at 0.5; R covers G, G covers B; each channel lays its StencilDiffuseColor over the layer
  // as albedo·(1 − a) + colour·a. The colours are shader constants, so they are used as linear.
  // Drawn unworn: the wear and breakup terms are then ×1 and +0.
  // The colours come from paletteLib's GetPaletteStencilColors: the palette's decal R/G/B when
  // StencilTintOverride is 2 or the material has a TintPaletteDecal slot, the palette's primary,
  // secondary and tertiary when it is 1, otherwise the material's own. A virtual stencil slot
  // ($TintPaletteDecal) samples the palette's decal texture.
  function withStencil(m, sub, palette) {
    const p = sub.public_params || {};
    if (!m || !sub.decoded_feature_flags?.has_stencil_map || sub.shader_family === 'MeshDecal') return m;
    const stencilSlot = sub.texture_slots?.find(t => t.slot === 'TexSlot7') || sub.texture_slots?.find(t => t.role === 'stencil');
    const mask = texture(stencilSlot?.is_virtual ? palette?.decal?.export_path : stencilSlot?.export_path);
    if (!mask) return m;
    const mode = Number(p.StencilTintOverride) || 0;
    const paletteDecal = mode === 2 || sub.texture_slots?.some(t => t.role === 'tint_palette_decal');
    const colours = paletteDecal && palette?.decal ? [palette.decal.red, palette.decal.green, palette.decal.blue].map(linear)
      : mode === 1 && palette?.primary ? [palette.primary, palette.secondary, palette.tertiary].map(linear)
      : [p.StencilDiffuseColor, p.StencilDiffuseColor2, p.StencilDiffuseColor3].map(c => linear(rgb(c)));
    const second = Number(p.UseUV2ForStencil) > 0.5;
    const u = {
      sbStencil: { value: mask },
      sbStencilTiling: { value: Number(p.StencilTiling ?? 1) },
      sbStencilOpacity: { value: Number(p.StencilOpacity ?? 1) },
      sbStencilC1: { value: colours[0] },
      sbStencilC2: { value: colours[1] },
      sbStencilC3: { value: colours[2] },
    };
    m.userData.sbUniforms = { ...m.userData.sbUniforms, ...u };
    const base = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (shader, renderer) => {
      base?.call(m, shader, renderer);
      Object.assign(shader.uniforms, u);
      // The stencil's own UV set, passed through a varying of its own (three declares uv1 only when
      // one of its maps uses channel 1).
      shader.vertexShader = (second ? '#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\n' : '') + 'varying vec2 sbStencilUv;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        sbStencilUv = ${second ? 'uv1' : 'uv'};`);
      shader.fragmentShader = 'varying vec2 sbStencilUv;\nuniform sampler2D sbStencil;\nuniform float sbStencilTiling, sbStencilOpacity;\nuniform vec3 sbStencilC1, sbStencilC2, sbStencilC3;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sbDist = texture2D( sbStencil, sbStencilUv * sbStencilTiling ).rgb;
        vec3 sbEdge = max( fwidth( sbDist ), vec3( 1e-4 ) );
        vec3 sbA = clamp( ( sbDist - 0.5 + 0.5 * sbEdge ) / sbEdge, 0.0, 1.0 );
        sbA.y *= 1.0 - sbA.x;
        sbA.z *= 1.0 - ( sbA.x + sbA.y );
        sbA *= sbStencilOpacity;
        diffuseColor.rgb = diffuseColor.rgb * ( 1.0 - ( sbA.x + sbA.y + sbA.z ) ) + sbStencilC1 * sbA.x + sbStencilC2 * sbA.y + sbStencilC3 * sbA.z;`);
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : ''}|sb-stencil-${second}`;
    return m;
  }

  // Iridescence: the game's iridescence.cfib. A gradient texture (TexSlot10), looked up from the view
  // direction against the surface in tangent space and scaled by IridescenceThicknessU/V, scales the
  // reflectance: tint = (gradient − 0.25) × strength × 3 + 1, reflectance = saturate(reflectance × tint).
  // The surface normal is taken as the unperturbed one. With no tangent frame (no normal map) it uses
  // the game's isotropic lookup, (N·V, 0.5).
  function withIridescence(m, sub) {
    const p = sub.public_params || {};
    const gradient = sub.decoded_feature_flags?.tokens?.includes('IRIDESCENCE')
      ? texture(slotByName(sub, 'TexSlot10') || slot(sub, 'iridescence'), { srgb: true }) : null;
    if (!m || !gradient || sub.shader_family === 'MeshDecal') return m;
    const u = {
      sbIrid: { value: gradient },
      sbIridThickness: { value: new THREE.Vector2(Number(p.IridescenceThicknessU ?? 1), Number(p.IridescenceThicknessV ?? 1)) },
      sbIridStrength: { value: Number(p.IridescenceStrength ?? 1) },
    };
    m.userData.sbUniforms = { ...m.userData.sbUniforms, ...u };
    const base = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (shader, renderer) => {
      base?.call(m, shader, renderer);
      Object.assign(shader.uniforms, u);
      shader.fragmentShader = 'uniform sampler2D sbIrid;\nuniform vec2 sbIridThickness;\nuniform float sbIridStrength;\n' + shader.fragmentShader
        .replace('#include <lights_fragment_begin>', `
        vec3 sbV = normalize( vViewPosition );
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 sbVTS = normalize( vec3( dot( sbV, normalize( tbn[0] ) ), dot( sbV, normalize( tbn[1] ) ), dot( sbV, normalize( tbn[2] ) ) ) );
          vec2 sbIridTC = vec2( abs( 1.0 - abs( sbVTS.x ) ), abs( 1.0 - abs( sbVTS.y ) ) ) * sbIridThickness;
        #else
          vec2 sbIridTC = vec2( clamp( dot( normal, sbV ), 0.0, 1.0 ), 0.5 );
        #endif
        vec3 sbIridTint = ( texture2D( sbIrid, clamp( sbIridTC, 0.002, 0.998 ) ).rgb - 0.25 ) * sbIridStrength * 3.0 + 1.0;
        material.specularColor = clamp( material.specularColor * sbIridTint, 0.0, 1.0 );
        #include <lights_fragment_begin>`);
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : ''}|sb-iridescence-1`;
    return m;
  }

  // Real transmission (three renders what is behind and tints it), coloured by the palette's glass
  // colour when the material routes to it — that is what gives the Marauder its orange canopy.
  function glass(sub, palette) {
    const channel = sub.palette_routing?.material_channel?.name;
    const tint = (channel && palette?.[channel]) || rgb(attr(sub, 'Diffuse'));
    const m = new THREE.MeshPhysicalMaterial({ color: linear(tint), roughness: 0.04, metalness: 0, transmission: 1, ior: 1.5, thickness: 0 });
    m.userData.isGlass = true;
    return m;
  }

  function build(sub, palette) {
    stats.families[sub.shader_family] = (stats.families[sub.shader_family] || 0) + 1;
    if (sub.activation_state?.state !== 'active') return null;
    let m;
    switch (sub.shader_family) {
      case 'LayerBlend_V2': m = layerBlend(sub, palette); alpha(m, sub); break;
      case 'HardSurface': case 'Layer': m = hardSurface(sub, palette); alpha(m, sub); break;
      case 'MeshDecal': m = meshDecal(sub, palette); break;
      case 'GlassPBR': m = glass(sub, palette); break;
      case 'HairPBR': m = hair(sub); break;
      case 'Eye': {
        // Eye.cfxb: the AO and caruncle-blend overlays are discarded in the colour pass, and the
        // specular overlay (the wet film) is blended ONE / SRC_ALPHA over the refracted eye: a clear
        // film that only adds reflection. The eyeball itself is drawn like Illum.
        const t = sub.decoded_feature_flags?.tokens || [];
        if (t.includes('EYE_AO_OVERLAY') || t.includes('EYE_CARUNCLE_BLEND_OVERLAY')) return null;
        m = t.includes('EYE_SPECULAR_OVERLAY')
          ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transmission: 1, ior: 1.376, thickness: 0 })
          : illum(sub);
        break;
      }
      case 'DisplayScreen': case 'UIPlane': m = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.15 }); break;
      default: m = illum(sub);
    }
    m = withIridescence(withStencil(withDecalSheet(m, sub), sub, palette), sub);
    if (m) { m.name = sub.submaterial_name; m.userData.sb = { family: sub.shader_family, decal: sub.decal?.kind, tokens: sub.decoded_feature_flags?.tokens, layers: sub.layer_manifest?.map(l => ({ name: l.name, palette: l.palette_channel?.name, diffuse: l.diffuse_export_path })) }; }
    return m;
  }

  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  async function materialFor(sidecarPath, slotIndex, slotName, paletteId) {
    const data = await sidecar(sidecarPath);
    if (!data) return null;
    let sub = data.submaterials[slotIndex];
    if (slotName && sub?.submaterial_name !== slotName) sub = data.submaterials.find(s => s.submaterial_name === slotName) || sub;
    if (!sub) { stats.unmatchedMaterials++; return null; }
    const key = `${sidecarPath}|${data.submaterials.indexOf(sub)}|${paletteId}`;
    if (!materialCache.has(key)) materialCache.set(key, build(sub, palettes.get(paletteId)) || hidden);
    return materialCache.get(key);
  }

  // Assemble the scene graph: each child hangs off a named node of its parent entity's mesh.
  const group = new THREE.Group();
  const entities = new Map();
  const entityPalettes = new Map();
  const surfaces = [];
  // A finish's own parts carry their own materials: a paint never swaps them for its exterior
  // sidecar, even though they share the root palette (and so its livery's sidecar list).
  const extraParts = new Set(paints.flatMap(p => p.extra_parts || []));
  // A child with no palette of its own inherits its parent's (most hull parts carry none).
  async function place(instance, parent, inheritedPalette = null) {
    const skipped = skip.has(instance.mesh_asset);
    const object = skipped ? new THREE.Group() : await mesh(instance.mesh_asset);
    if (skipped) object.name = instance.entity_name;
    const data = skipped ? null : await sidecar(instance.material_sidecar);
    const palette = instance.palette_id || inheritedPalette;
    entityPalettes.set(instance.entity_name, palette);
    object.traverse(o => {
      if (!o.isMesh) return;
      // Entity names are not unique (a worn backpack shares the wearer root's name, so later parts
      // hang beneath it), so a caller that must pick parts out (side_render --item-only) goes by the
      // mesh file each drawn mesh was placed from.
      o.userData.meshAsset = instance.mesh_asset;
      o.frustumCulled = false;
      const position = Number(o.material.name.match(/_(\d+)$/)?.[1]);
      surfaces.push({ mesh: o, sidecar: instance.material_sidecar, index: position, name: data?.submaterials[position]?.submaterial_name, palette, ownMaterial: extraParts.has(instance.entity_name) });
    });
    if (instance.local_transform_sc) {
      // A child mounted on a node of its parent sits in that node's CryEngine-space frame, so its own Z-up to
      // Y-up wrapper must not apply twice. A child with no parent node (worn armour) hangs off the parent
      // object itself, already Y-up, and keeps its wrapper.
      if (instance.parent_node_name) for (const wrapper of object.children) if (wrapper.name === 'CryEngine_Z_up') { wrapper.matrixAutoUpdate = false; wrapper.matrix.identity(); }
      object.matrixAutoUpdate = false; object.matrix.fromArray(instance.local_transform_sc.flat());
    }
    if (/invisible/i.test(instance.port_flags || '')) object.visible = false;
    parent.add(object);
    entities.set(instance.entity_name, object);
    return { object, palette };
  }
  const rootPlaced = await place(scene.root_entity, group);
  // A ship carries several children with one name (three gimbals, each with a gun on its own
  // hardpoint), so a child names its parent by `parent_instance_id`; null means the root entity.
  // Older manifests have no ids and fall back to the parent's name.
  const placed = new Map();
  const parentOf = c => {
    if (c.instance_id === undefined) {
      const object = entities.get(c.parent_entity_name);
      return object && { object, palette: entityPalettes.get(c.parent_entity_name) };
    }
    if (c.parent_instance_id !== null) return placed.get(c.parent_instance_id);
    // A null id on a child whose parent is not the root: that parent exported nothing.
    return c.parent_entity_name === scene.root_entity.entity_name ? rootPlaced : undefined;
  };
  let done = 0;
  const pending = [...scene.children];
  // Parents can appear after their children in the list, so place in passes.
  for (let pass = 0; pending.length && pass < 8; pass++) {
    const ready = pending.filter(c => parentOf(c));
    if (!ready.length) break;
    await Promise.all(ready.map(async c => {
      const parent = parentOf(c);
      const parentEntity = parent.object;
      // A port whose helper node the parent's mesh lacks (the Gladius fuel port's hardpoint_fuel_port)
      // still carries a CryEngine-space transform, so it mounts on the parent's Z-up frame, not on the
      // Y-up object above it.
      const node = (c.parent_node_name && (parentEntity.getObjectByName(c.parent_node_name)
        || parentEntity.children.find(w => w.name === 'CryEngine_Z_up'))) || parentEntity;
      const result = await place(c, node, parent.palette).catch(e => console.warn('child failed', c.entity_name, e.message));
      if (result && c.instance_id !== undefined) placed.set(c.instance_id, result);
      onProgress(++done / scene.children.length);
    }));
    for (const c of ready) pending.splice(pending.indexOf(c), 1);
  }
  if (pending.length) console.warn('unplaced children', pending.map(c => c.entity_name));

  async function setPaint(paletteId) {
    const paint = paints.find(p => p.palette_id === paletteId);
    const targetPalette = paint ? paint.palette_id : rootPaletteId;
    await Promise.all(surfaces.map(async s => {
      const exterior = !s.ownMaterial && exteriorSidecars.has(s.sidecar);
      const path = exterior && paint?.exterior_material_sidecar ? paint.exterior_material_sidecar : s.sidecar;
      const palette = s.palette === rootPaletteId || shipPalette ? targetPalette : s.palette;
      const m = await materialFor(path, s.index, path === s.sidecar ? null : s.name, palette);
      s.mesh.material = m || hidden;
      s.mesh.renderOrder = m?.userData.isDecal ? 2 : m?.userData.isGlass ? 3 : 0;
    }));
    // A finish drawn from its own geometry adds parts (a shell, glow cables, a charm): shown only with it.
    for (const p of paints) for (const name of p.extra_parts || []) {
      const part = entities.get(name);
      if (part) part.visible = p === paint;
    }
  }
  await setPaint(null);
  hideBlankHolograms();

  // A screen's content is a render-to-texture image the export cannot carry. On a physical screen the
  // viewer draws dark glass in its housing; a screen with no surface behind it (a holographic ammo
  // counter, a cockpit HUD plane) would be a black card floating in the air, so it is hidden. "Behind"
  // = another surface within 15 cm along either side of the screen's face. Measured over 21 models:
  // physical screens sit 0–12 cm from their housing, floating ones 21 cm or more (or nothing at all).
  function hideBlankHolograms() {
    group.updateMatrixWorld(true);
    const screens = surfaces.filter(s => ['DisplayScreen', 'UIPlane'].includes(s.mesh.material?.userData.sb?.family));
    if (!screens.length) return;
    const others = [];
    group.traverse(o => { if (o.isMesh && o.visible && !screens.some(s => s.mesh === o)) others.push(o); });
    // A screen set into its housing faces the housing's inside, i.e. the back of one-sided faces,
    // which three's raycast skips: count both sides for the test.
    const sides = others.flatMap(o => [].concat(o.material)).map(mat => [mat, mat.side]);
    for (const [mat] of sides) mat.side = THREE.DoubleSide;
    const ray = new THREE.Raycaster();
    ray.far = 0.15;
    const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { mesh: m } of screens) {
      if (m.isSkinnedMesh) m.skeleton.update();
      const idx = m.geometry.index, count = idx ? idx.count : m.geometry.attributes.position.count;
      if (count < 3) continue;
      const vertex = (i, out) => m.getVertexPosition(idx ? idx.getX(i) : i, out).applyMatrix4(m.matrixWorld);
      // One mesh often holds several separate panels, so test sample triangles, each from its own
      // centre along its own facing; the screen is backed when most samples are.
      const triangles = count / 3, samples = Math.min(triangles, 12);
      let backedSamples = 0;
      for (let k = 0; k < samples; k++) {
        const t = Math.floor(k * triangles / samples) * 3;
        vertex(t, a); vertex(t + 1, b); vertex(t + 2, c);
        const centre = p.copy(a).add(b).add(c).divideScalar(3).clone();
        const normal = new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)).normalize();
        if (!(normal.lengthSq() > 0)) continue;
        if ([normal, normal.clone().negate()].some(dir => { ray.set(centre, dir); return ray.intersectObjects(others, false).length > 0; })) backedSamples++;
      }
      if (backedSamples * 2 < samples) { m.visible = false; (stats.hiddenScreens ||= []).push(m.name); }
    }
    for (const [mat, side] of sides) mat.side = side;
  }

  return {
    // entities: placed objects by entity name (a later one with a name wins), so a caller can find a
    // node or a default child. root: the root entity's object, kept apart since a child can share its name.
    group, stats, setPaint, entities, root: rootPlaced.object,
    paints: [{ id: '', name: 'Stock' }, ...paints.map(p => ({ id: p.palette_id, name: p.display_name || p.subgeometry_tag || p.palette_id }))],
  };
}
