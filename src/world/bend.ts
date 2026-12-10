import * as THREE from 'three'

// Dunia melengkung ala "rolling log": semua yang jauh dari kamera ditekuk ke bawah,
// sehingga cakrawala dan langit terlihat walau kamera menunduk. Yang dekat (dalam
// BEND_D0) tidak berubah, jadi klik/jalan di sekitar pemain tetap akurat.
// Material yang tidak boleh ditekuk: tambahkan define NO_BEND.
export const BEND_D0 = 18
// dimatikan: lengkungan membuat layar terasa cembung (seperti lensa fisheye) dan kurang nyaman
export const BEND_ON = false
export const BEND_K = 0.0075
export const BEND_FADE = [19, 27] as const

let patched = false
export function patchBend() {
  if (patched || !BEND_ON) return
  patched = true
  const line = 'gl_Position = projectionMatrix * mvPosition;'
  // hanya kamera perspektif (bayangan memakai kamera ortografis dan tidak ditekuk)
  THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(
    line,
    `#ifndef NO_BEND
	if ( projectionMatrix[2][3] < -0.5 ) {
		float bendD = max( 0.0, -mvPosition.z - ${BEND_D0.toFixed(2)} );
		// kamera yang tinggi (bidikan udara di prolog) melihat dunia datar
		float bendFade = 1.0 - smoothstep( ${BEND_FADE[0].toFixed(1)}, ${BEND_FADE[1].toFixed(1)}, cameraPosition.y );
		mvPosition.y -= bendD * bendD * ${BEND_K.toFixed(4)} * bendFade;
	}
#endif
	${line}`,
  )
}
patchBend()

export function bendDrop(depth: number, camY = 0) {
  if (!BEND_ON) return 0
  const d = Math.max(0, depth - BEND_D0)
  const t = Math.min(1, Math.max(0, (camY - BEND_FADE[0]) / (BEND_FADE[1] - BEND_FADE[0])))
  return d * d * BEND_K * (1 - t * t * (3 - 2 * t))
}

// Titik tanah (y = 0) yang tampil di bawah sinar ketukan, dengan memperhitungkan lengkungan.
const tmp = new THREE.Vector3()
export function groundUnderRay(ray: THREE.Ray, camera: THREE.Camera, y = 0): THREE.Vector3 | null {
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
  const r = ray.clone()
  const hit = new THREE.Vector3()
  if (!r.intersectPlane(plane, hit)) return null
  for (let i = 0; i < 8; i++) {
    tmp.copy(hit).applyMatrix4(camera.matrixWorldInverse)
    const drop = bendDrop(-tmp.z, camera.position.y)
    r.origin.copy(ray.origin).addScaledVector(up, drop)
    if (!r.intersectPlane(plane, hit)) return null
  }
  return hit
}
