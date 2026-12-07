// One published 3D model drawn in a container: the manifest's package through sbscene,
// lit by the studio rig the published pictures use, with orbit controls.
// Camera, framing and lighting follow model-poc viewer.html (adopt / setView).
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { applyPoseFrame, loadPackage } from './sbscene.js'
import { createStudio } from './studio.js'

// VITE_MODEL_ROOT points a local build at a local copy of a release's 3d/ folder.
export const MODEL_ROOT = import.meta.env.VITE_MODEL_ROOT || 'https://renders.scbridge.app/3d/'

// Same preset choice as the published pictures (side_render.mjs).
const presetFor = (kind) => (kind === 'vehicle' ? 'ship' : 'fps')
// Default angles: viewer.html setView. Worn items face the camera from the front three-quarter.
const DIRECTION = { ship: [-0.85, 0.65, -1], fps: [1, 0.14, -0.24], worn: [-0.55, 0.12, -1] }

async function fetchJson(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.json()
}

// Box of the vertices visible meshes actually draw (parts share vertex buffers; skinned parts
// go through their bones), as viewer.html adopt does.
function visibleBox(object) {
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  object.updateMatrixWorld(true)
  object.traverseVisible((o) => {
    if (!o.isMesh || [].concat(o.material).every((m) => m.visible === false)) return
    if (o.isSkinnedMesh) o.skeleton.update()
    const index = o.geometry.index
    const count = index ? index.count : o.geometry.attributes.position.count
    for (let i = 0; i < count; i += 3) {
      box.expandByPoint(o.getVertexPosition(index ? index.getX(i) : i, point).applyMatrix4(o.matrixWorld))
    }
  })
  return box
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
 * Starts loading `manifestId` into `container`.
 * onProgress(fraction) reports files loaded out of the manifest's file count (the manifest has no
 * per-file sizes); onLost() fires if the WebGL context is lost.
 * Returns { ready, setVariant(variant), dispose() } at once; `ready` settles when the stock model is shown.
 */
export function createModelView(container, { manifestId, kind, variant = '', onProgress = () => {}, onLost = () => {} }) {
  let disposed = false
  let wanted = variant
  let shown = null
  let pack = null
  let manifest = null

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
  const camera = new THREE.PerspectiveCamera(35, (container.clientWidth || 1) / (container.clientHeight || 1), 0.01, 5000)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  const studio = createStudio(renderer, scene, camera)
  const preset = presetFor(kind)
  const look = studio.set(preset)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = look.exposure
  container.style.background = look.background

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

    const box = visibleBox(pack.group)
    const centre = box.getCenter(new THREE.Vector3())
    const radius = box.getSize(new THREE.Vector3()).length() / 2 || 1
    studio.fit(box, radius)
    const worn = Boolean(options.skipMeshes?.length)
    const direction = worn ? DIRECTION.worn : DIRECTION[preset]
    // viewer.html's distance (2.6 radii) suits wide shapes; a posed body is tall and narrow, so it
    // backs off until the body's height fits with a margin.
    let distance = radius * 2.6
    if (worn) {
      const size = box.getSize(new THREE.Vector3())
      const fit = (size.y / 2) * 1.12 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) + Math.max(size.x, size.z) / 2
      distance = Math.max(distance, fit)
    }
    camera.position.copy(centre).add(new THREE.Vector3(...direction).normalize().multiplyScalar(distance))
    camera.near = radius / 500
    camera.far = radius * 100
    camera.updateProjectionMatrix()
    controls.target.copy(centre)
    controls.update()
    await applyVariant()
    onProgress(1)
  })()

  return {
    ready,
    setVariant(next) {
      wanted = next ?? ''
      return applyVariant()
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
