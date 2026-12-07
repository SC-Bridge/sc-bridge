import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'
import { fitView, pictureBasis, poseWorn, presetFor } from './view.js'

const round = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000 + 0)
const size = (x, y, z) => new THREE.Vector3(x, y, z)

// Expected vectors are the cameras the published pictures recorded (model-poc renders/*/frames.json).
// side_render.mjs: --view iso, or a run of ships, renders under the ship studio; side and worn
// pictures of everything else under the FPS studio.
describe('presetFor', () => {
  it('lights an iso picture as a ship whatever the kind', () => {
    expect(presetFor('ship_component', 'iso')).toBe('ship')
    expect(presetFor('missile', 'iso')).toBe('ship')
    expect(presetFor('vehicle', 'iso')).toBe('ship')
  })

  it('lights a ship side-on as a ship', () => {
    expect(presetFor('vehicle', 'side')).toBe('ship')
  })

  it('lights side and worn pictures of everything else with the FPS studio', () => {
    expect(presetFor('fps_weapon', 'side')).toBe('fps')
    expect(presetFor('fps_armour', 'worn_male')).toBe('fps')
    expect(presetFor('fps_clothing', 'worn_female')).toBe('fps')
  })
})

describe('pictureBasis', () => {
  it('puts iso and worn pictures at the right front quarter, above, horizon level', () => {
    for (const [kind, view] of [['vehicle', 'iso'], ['fps_armour', 'worn_male'], ['fps_clothing', 'worn_female'], ['cargo_crate', 'iso']]) {
      const b = pictureBasis(kind, view, size(3, 1, 9))
      expect(round(b.eye)).toEqual([0.625, 0.469, -0.625])
      expect(round(b.up)).toEqual([-0.331, 0.883, 0.331])
      expect(round(b.right)).toEqual([-0.707, 0, -0.707])
    }
  })

  it('takes side pictures of gun kinds from +X with the barrel (-Z) to the right', () => {
    for (const kind of ['fps_weapon', 'fps_attachment', 'ship_weapon', 'vehicle']) {
      const b = pictureBasis(kind, 'side', size(0.1, 0.3, 1))
      expect(round(b.eye)).toEqual([1, 0, 0])
      expect(round(b.up)).toEqual([0, 1, 0])
      expect(round(b.right)).toEqual([0, 0, -1])
    }
  })

  it('lays other side pictures along the longest axis, looking along the shortest', () => {
    expect(round(pictureBasis('fps_melee', 'side', size(1, 0.02, 0.1)).up)).toEqual([0, 0, 1])
    expect(round(pictureBasis('fps_melee', 'side', size(1, 0.02, 0.1)).eye)).toEqual([0, 1, 0])
    expect(round(pictureBasis('carryable', 'side', size(0.1, 0.02, 1)).up)).toEqual([-1, 0, 0])
    const flat = pictureBasis('carryable', 'side', size(1, 0.3, 0.1))
    expect(round(flat.eye)).toEqual([0, 0, 1])
    expect(round(flat.up)).toEqual([0, -1, 0])
  })

  it('keeps a model standing on +Y upright, seen level from its broader side', () => {
    const bottle = pictureBasis('consumable', 'side', size(0.08, 0.3, 0.1))
    expect(round(bottle.eye)).toEqual([1, 0, 0])
    expect(round(bottle.right)).toEqual([0, 0, -1])
    const wide = pictureBasis('consumable', 'side', size(0.2, 0.3, 0.1))
    expect(round(wide.eye)).toEqual([0, 0, 1])
    expect(round(wide.up)).toEqual([0, 1, 0])
  })
})

describe('framing', () => {
  const basis = { right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), eye: new THREE.Vector3(0, 0, 1) }
  const tan = Math.tan(THREE.MathUtils.degToRad(35) / 2)
  const points = (list) => (fn) => list.forEach((p) => fn(new THREE.Vector3(...p)))

  it('fills the view with the wider of height and width-over-aspect, with the margin', () => {
    const wide = fitView(points([[-4, 0, 0], [4, 0, 0], [0, 1, 0]]), basis, 35, 2)
    expect(wide.position.z).toBeCloseTo((2 * 1.06) / tan)
    expect(wide.position.x).toBeCloseTo(0)
    const tall = fitView(points([[-1, 0, 0], [0, 3, 0], [0, -3, 0]]), basis, 35, 2)
    expect(tall.position.z).toBeCloseTo((3 * 1.06) / tan)
  })

  it('centres the drawn model in the view, orbiting about its middle', () => {
    const { position, target } = fitView(points([[2, -1, 1], [6, 1, 1]]), basis, 35, 4)
    expect(position.x).toBeCloseTo(4)
    expect(position.y).toBeCloseTo(0)
    expect(target.toArray().map((v) => Math.round(v * 1000) / 1000)).toEqual([4, 0, 1])
  })

  it('balances a near end against a far one, so both edges fit tightly', () => {
    // A point 2 nearer the camera at the top, one at the bottom: both touch the margin exactly.
    const { position } = fitView(points([[0, 1, 2], [0, -1, 0]]), basis, 35, 1)
    const ku = tan / 1.06
    expect(position.z).toBeCloseTo(1 + 1 / ku)
    expect(position.y).toBeCloseTo(ku)
    expect(Math.abs(1 - position.y)).toBeCloseTo((position.z - 2) * ku)
    expect(Math.abs(-1 - position.y)).toBeCloseTo(position.z * ku)
  })
})

// Two parts of a worn package, each with its own copy of the player skeleton (Hips -> Spine),
// plus a plain node that shares a bone's name but is not part of any skeleton.
function wornGroup() {
  const group = new THREE.Group()
  for (const part of ['body', 'core']) {
    const root = new THREE.Group()
    root.name = part
    const hips = new THREE.Bone()
    hips.name = 'Hips'
    const spine = new THREE.Bone()
    spine.name = 'Spine'
    hips.add(spine)
    root.add(hips)
    group.add(root)
  }
  const stray = new THREE.Object3D()
  stray.name = 'Spine'
  group.add(stray)
  return group
}

const FRAME = {
  bones: {
    Hips: [0, 1, 0, 0, 0, 0, 1, 1, 1, 1],
    Spine: [0, 0.5, 0, 0, 0, Math.SQRT1_2, Math.SQRT1_2, 1, 1, 1],
  },
}
const resolve = (path) => `https://renders.example/3d/${path === 'Poses/proud_male.json' ? 'f/abc.json' : 'missing'}`

describe('poseWorn', () => {
  it('fetches the manifest pose frame and poses every skeleton copy, leaving other nodes alone', async () => {
    const group = wornGroup()
    const fetchFrame = vi.fn().mockResolvedValue(FRAME)
    const posed = await poseWorn(group, { pose: 'Poses/proud_male.json' }, resolve, fetchFrame)

    expect(fetchFrame).toHaveBeenCalledWith('https://renders.example/3d/f/abc.json')
    expect(posed).toBe(4)
    const bones = []
    group.traverse((o) => { if (o.isBone) bones.push(o) })
    for (const b of bones) {
      const t = FRAME.bones[b.name]
      expect(b.position.toArray()).toEqual(t.slice(0, 3))
      expect(b.quaternion.toArray()).toEqual(t.slice(3, 7))
    }
    const stray = group.children.find((o) => !o.isBone && o.name === 'Spine')
    expect(stray.position.toArray()).toEqual([0, 0, 0])
    // World matrices are current, so framing measures the posed body.
    const spine = bones.find((b) => b.name === 'Spine')
    expect(new THREE.Vector3().setFromMatrixPosition(spine.matrixWorld).toArray()).toEqual([0, 1.5, 0])
  })

  it('leaves an item with no pose as loaded and fetches nothing', async () => {
    const group = wornGroup()
    const fetchFrame = vi.fn()
    expect(await poseWorn(group, { options: {} }, resolve, fetchFrame)).toBe(0)
    expect(fetchFrame).not.toHaveBeenCalled()
  })

  it('shows the rest pose when the frame cannot be fetched', async () => {
    const group = wornGroup()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const posed = await poseWorn(group, { pose: 'Poses/proud_male.json' }, resolve,
      vi.fn().mockRejectedValue(new Error('404')))
    expect(posed).toBe(0)
    group.traverse((o) => { if (o.isBone) expect(o.position.toArray()).toEqual([0, 0, 0]) })
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
