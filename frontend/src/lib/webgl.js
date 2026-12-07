// Whether this browser can create a WebGL2 context. Kept out of the 3D chunk so the
// check runs before three.js is downloaded. The test context is released at once.
export function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
