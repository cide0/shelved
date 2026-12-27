// Everything in the workshop is built with this, so that all of it can be thrown away at once.
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3,
  type BufferGeometry, type Material, type MeshStandardMaterialParameters, type Object3D,
} from 'three'
import { paint } from '../wheel/coinPicture.ts'

export type Point = [x: number, y: number, z: number]
/** A mesh with one material, whose color and picture can change. */
export type Piece = Mesh<BufferGeometry, MeshStandardMaterial>

export const group = (...things: Object3D[]): Group => {
  const all = new Group()
  if (things.length) all.add(...things)
  return all
}

export function openWorkshop() {
  const trash: { dispose: () => void }[] = []
  const keep = <Thing extends { dispose: () => void }>(thing: Thing): Thing => {
    trash.push(thing)
    return thing
  }

  /** `color` can also be a variable of the app. */
  const matt = (color: string, more: MeshStandardMaterialParameters = {}) =>
    keep(new MeshStandardMaterial({ color: color.startsWith('--') ? paint(`var(${color})`) : color, roughness: 0.82, metalness: 0, ...more }))
  function textured(canvas: HTMLCanvasElement, more?: MeshStandardMaterialParameters) {
    const map = keep(new CanvasTexture(canvas))
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    return matt('--color-text', { map, ...more })
  }

  function mesh<Look extends Material | Material[]>(geometry: BufferGeometry, material: Look, hasShadow = true) {
    const made = new Mesh(keep(geometry), material)
    made.castShadow = made.receiveShadow = hasShadow
    return made
  }
  const box = (x: number, y: number, z: number, material: MeshStandardMaterial) => mesh(new BoxGeometry(x, y, z), material)
  /** A flat picture that lies on the table, its top away from the viewer. */
  function flat(width: number, height: number, material: MeshStandardMaterial, strips = 1) {
    const made = mesh(new PlaneGeometry(width, height, strips), material)
    made.rotation.x = -Math.PI / 2
    made.castShadow = false
    return made
  }
  function rod(from: Point, to: Point, radius: number, material: MeshStandardMaterial) {
    const [start, end] = [new Vector3(...from), new Vector3(...to)]
    const made = mesh(new CylinderGeometry(radius, radius, start.distanceTo(end), 16), material)
    made.position.copy(start).lerp(end, 0.5)
    made.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), end.sub(start).normalize()))
    return made
  }

  return {
    keep, matt, textured, mesh, box, flat, rod,
    steel: matt('--color-steel', { metalness: 0.55, roughness: 0.32 }),
    handle: matt('--color-handle', { roughness: 0.45 }),
    beech: matt('--color-beech', { roughness: 0.6 }),
    paper: matt('--color-paper'),
    close: () => trash.forEach((thing) => thing.dispose()),
  }
}
export type Workshop = ReturnType<typeof openWorkshop>
