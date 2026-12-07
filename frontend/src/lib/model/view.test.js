import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'
import { poseWorn } from './view.js'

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
