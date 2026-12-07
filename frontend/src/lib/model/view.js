// One published 3D model drawn in a container: the manifest's package through sbscene,
// lit by the studio rig the published pictures use, with orbit controls.
// Camera, framing and lighting follow model-poc viewer.html (adopt / setView).
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { applyPoseFrame, loadPackage } from './sbscene.js'
import { createStudio } from './studio.js'

// VITE_MODEL_ROOT points a local build at a local copy of a release's 3d/ folder.
export const MODEL_ROOT = import.meta.env.VITE_MODEL_ROOT || 'https://renders.scbridge.app/3d/'

// The studio the picture of `view` was lit with (side_render.mjs PRESET): an iso picture, or any
// picture of a ship, under the ship studio; side and worn pictures of everything else under the FPS one.
export const presetFor = (kind, view) => (view === 'iso' || kind === 'vehicle' ? 'ship' : 'fps')
// Render kinds whose side pictures use the gun camera (side_render.mjs GUN_RULE).
const GUN_KINDS = new Set(['fps_weapon', 'fps_attachment', 'ship_weapon', 'vehicle'])
// Margin round the model, as the pictures' framing leaves (side_render.mjs).
const MARGIN = 1.06
// Vertical field of view, degrees.
const FOV = 15

async function fetchJson(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.json()
}

/**
 * The camera a published picture was taken from (model-poc side_render.mjs sideView): `eye` points
 * from the model to the camera, `right` and `up` are the picture's screen axes. `view` is the
 * picture's view; `size` the model's Box3.setFromObject size, as the renderer measured it.
 * - iso, and the worn pictures: from the right front quarter and above, horizon level (ISO_RULE).
 * - side, gun kinds: from +X, barrel (-Z) to the right.
 * - side, anything else: the longest axis left to right, its - end on the right, looking along the
 *   shortest; a model standing on +Y stays standing, seen level from its broader side.
 */
export function pictureBasis(kind, view, size) {
  const axis = (k) => new THREE.Vector3(+(k === 'x'), +(k === 'y'), +(k === 'z'))
  let eye
  let right
  if (view !== 'side') {
    eye = new THREE.Vector3(1, 0.75, -1).normalize()
    right = new THREE.Vector3().crossVectors(axis('y'), eye).normalize()
  } else if (GUN_KINDS.has(kind)) {
    eye = axis('x')
    right = axis('z').negate()
  } else {
    const axes = ['x', 'y', 'z'].sort((a, b) => size[b] - size[a])
    if (axes[0] === 'y') {
      eye = axis(size.x <= size.z ? 'x' : 'z')
      right = new THREE.Vector3().crossVectors(axis('y'), eye)
    } else {
      right = axis(axes[0]).negate()
      eye = axis(axes[2])
    }
  }
  return { eye, right, up: new THREE.Vector3().crossVectors(eye, right) }
}

/**
 * Frames the points forEachPoint(fn) gives as a picture is framed: seen along -basis.eye, as large
 * as the view allows with the margin, the drawn edges equally far from the view's edges. With a
 * perspective lens the near end of a model looks larger, so the camera is placed by solving each
 * screen axis: a point (r, u, e) fits when |r - cr|·m ≤ (d - e)·tan·aspect (and the same for u),
 * the tightest d for an axis is (A + B) / 2 with A = max(e + r/k), B = max(e - r/k), at
 * cr = k(A - B)/2. The camera stands at the larger of the two axes' d.
 * Returns { position, target }: target is on the view's axis at the model's middle depth, for orbiting.
 */
export function fitView(forEachPoint, basis, fovDegrees, aspect) {
  const tan = Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2)
  const kr = (tan * aspect) / MARGIN
  const ku = tan / MARGIN
  let ar = -Infinity
  let br = -Infinity
  let au = -Infinity
  let bu = -Infinity
  let near = -Infinity
  let far = Infinity
  forEachPoint((p) => {
    const r = p.dot(basis.right)
    const u = p.dot(basis.up)
    const e = p.dot(basis.eye)
    ar = Math.max(ar, e + r / kr)
    br = Math.max(br, e - r / kr)
    au = Math.max(au, e + u / ku)
    bu = Math.max(bu, e - u / ku)
    near = Math.max(near, e)
    far = Math.min(far, e)
  })
  if (!Number.isFinite(ar)) return { position: basis.eye.clone(), target: new THREE.Vector3() }
  const cr = (kr * (ar - br)) / 2
  const cu = (ku * (au - bu)) / 2
  const d = Math.max((ar + br) / 2, (au + bu) / 2)
  const onAxis = (depth) => new THREE.Vector3().addScaledVector(basis.right, cr).addScaledVector(basis.up, cu).addScaledVector(basis.eye, depth)
  return { position: onAxis(d), target: onAxis((near + far) / 2) }
}

// Calls fn(point) for each vertex visible meshes actually draw, in world space (parts share vertex
// buffers; skinned parts go through their bones), as viewer.html adopt does.
function eachVisibleVertex(object, fn) {
  const point = new THREE.Vector3()
  object.updateMatrixWorld(true)
  object.traverseVisible((o) => {
    if (!o.isMesh || [].concat(o.material).every((m) => m.visible === false)) return
    if (o.isSkinnedMesh) o.skeleton.update()
    const index = o.geometry.index
    const count = index ? index.count : o.geometry.attributes.position.count
    for (let i = 0; i < count; i += 3) {
      fn(o.getVertexPosition(index ? index.getX(i) : i, point).applyMatrix4(o.matrixWorld))
    }
  })
}

/**
 * Poses a worn item the way its pictures show it: the manifest's `pose` names a baked frame
 * (bone name -> local transform) of the shop pose, for the body the item is worn on. Items with no
 * `pose` are left as loaded. If the frame cannot be fetched the item stays in its rest pose, which
 * still shows it. Returns the number of nodes posed.
 */
export async function poseWorn(group, manifest, resolve, fetchFrame = fetchJson) {
  if (!manifest.pose) return 0
  try {
    const frame = await fetchFrame(resolve(manifest.pose))
    return applyPoseFrame(group, frame.bones)
  } catch (e) {
    console.warn('3D pose frame failed to load; showing the rest pose', e)
    return 0
  }
}

function disposeTree(object) {
  const textures = new Set()
  object.traverse((o) => {
    o.geometry?.dispose()
    for (const m of [].concat(o.material || [])) {
      for (const k in m) if (m[k]?.isTexture) textures.add(m[k])
      m.dispose()
    }
  })
  for (const t of textures) t.dispose()
}

/**
 * Starts loading `manifestId` into `container`, the camera where the picture of view `view`
 * (iso, side, worn_male...) was taken.
 * onProgress(fraction) reports files loaded out of the manifest's file count (the manifest has no
 * per-file sizes); onLost() fires if the WebGL context is lost.
 * Returns { ready, setVariant(variant), setView(view), dispose() } at once; `ready` settles when the
 * stock model is shown.
 */
export function createModelView(container, { manifestId, kind, variant = '', view = 'iso', onProgress = () => {}, onLost = () => {} }) {
  let disposed = false
  let wanted = variant
  let shown = null
  let pack = null
  let manifest = null
  let aimedView = view

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(container.clientWidth || 1, container.clientHeight || 1)
  renderer.domElement.style.display = 'block'
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (!disposed) onLost()
  })
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  // A long lens: the pictures are near-orthographic (4°), and a wide one makes a long ship's near
  // end loom over the rest of it.
  const camera = new THREE.PerspectiveCamera(FOV,(container.clientWidth || 1) / (container.clientHeight || 1), 0.01, 5000)
  // Rebuilt by aim(): OrbitControls orbits about the camera's up as it was when they were made.
  let controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  const studio = createStudio(renderer, scene, camera)
  renderer.toneMapping = THREE.NeutralToneMapping
  // Lights the model as the picture of `pictureView` was lit.
  function light(pictureView) {
    const look = studio.set(presetFor(kind, pictureView))
    renderer.toneMappingExposure = look.exposure
    container.style.background = look.background
  }
  light(view)

  const resize = new ResizeObserver(() => {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  })
  resize.observe(container)

  renderer.setAnimationLoop(() => {
    controls.update()
    studio.update(controls.target)
    renderer.render(scene, camera)
  })

  // Every loader sbscene uses (GLTFLoader, TextureLoader) reports to the default manager.
  const manager = THREE.DefaultLoadingManager
  const previousOnProgress = manager.onProgress
  let filesTotal = 1
  let filesDone = 0
  manager.onProgress = (...args) => {
    previousOnProgress?.(...args)
    if (disposed || !manifest) return
    filesDone += 1
    onProgress(Math.min(1, filesDone / filesTotal))
  }

  // Paint changes run one at a time, so quick switches always end on the last one asked for.
  let painting = Promise.resolve()
  function applyVariant() {
    painting = painting.then(async () => {
      if (!pack || disposed || shown === wanted) return
      shown = wanted
      await pack.setPaint(manifest.variants?.[shown] ?? null)
    }).catch((e) => console.warn('3D paint change failed', e))
    return painting
  }

  const ready = (async () => {
    manifest = await fetchJson(`${MODEL_ROOT}m/${manifestId}.json`)
    if (disposed) return
    // Package JSON is fetched directly (not through the manager); count only what the manager sees.
    filesTotal = Math.max(1, Object.keys(manifest.files).filter((p) => !p.endsWith('.json')).length)
    const lookup = { ...manifest.files, ...manifest.package }
    // A path the manifest lacks (sbscene asks for optional files, and sometimes for none at all)
    // gets a URL that 404s, which sbscene treats as "not there", as the C1 prototype does.
    // Throwing here instead would drop the whole part that asked for it.
    const resolve = (path) => MODEL_ROOT + (lookup[path] ?? `missing/${encodeURIComponent(path)}`)
    const options = manifest.options || {}
    const loaded = await loadPackage('', manifest.packageDir, () => {}, {
      shipPalette: !!options.shipPalette,
      skipMeshes: options.skipMeshes || [],
      resolve,
    })
    // Posed before framing, so the camera fits the posed body.
    await poseWorn(loaded.group, manifest, resolve)
    if (disposed) {
      disposeTree(loaded.group)
      return
    }
    pack = loaded
    shown = ''
    scene.add(pack.group)
    const materials = []
    pack.group.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false
        materials.push(...[].concat(o.material))
      }
    })
    studio.track(materials)

    const { box } = aim(aimedView)
    studio.fit(box, box.getSize(new THREE.Vector3()).length() / 2 || 1)
    await applyVariant()
    onProgress(1)
  })()

  // Puts the camera where the picture of `pictureView` was taken, framing the model as it does.
  function aim(pictureView) {
    aimedView = pictureView
    const basis = pictureBasis(kind, pictureView, new THREE.Box3().setFromObject(pack.group).getSize(new THREE.Vector3()))
    const box = new THREE.Box3()
    const { position, target } = fitView((fn) => eachVisibleVertex(pack.group, (p) => {
      box.expandByPoint(p)
      fn(p)
    }), basis, camera.fov, camera.aspect)
    const radius = box.getSize(new THREE.Vector3()).length() / 2 || 1
    camera.up.copy(basis.up)
    camera.position.copy(position)
    camera.lookAt(target)
    camera.near = radius / 500
    camera.far = (position.distanceTo(target) + radius) * 10
    camera.updateProjectionMatrix()
    controls.dispose()
    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.copy(target)
    controls.update()
    return { box }
  }

  return {
    ready,
    setVariant(next) {
      wanted = next ?? ''
      return applyVariant()
    },
    // A picture of another view picked while in 3D: the camera moves to that picture's.
    setView(next) {
      if (!next || next === aimedView) return
      aimedView = next
      if (disposed) return
      light(next)
      if (pack) aim(next)
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (manager.onProgress !== previousOnProgress) manager.onProgress = previousOnProgress
      renderer.setAnimationLoop(null)
      resize.disconnect()
      controls.dispose()
      if (pack) disposeTree(pack.group)
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
