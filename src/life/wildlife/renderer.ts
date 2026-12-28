import {shape,transform} from '../people/kit.js'
import {flockLimit, silhouette, wheel, type perches} from './roost.js'
import * as T from 'three'
import {instantiateWildlifeRig, poseWildlife, type WildlifeRigInstance} from './animate.js'
import {createWildlifeRigs, type AnimalRigDef, type Species} from './models.js'
import type {Animal} from './motion.js'
import {dress} from '../../render/dress.js'
import {streetLight} from '../../render/lamplight.js'

export const maxVisible = 88
const waterline: Partial<Record<Species, number>> = {swan:.305, goose:.21, duck:.14, mallard_hen:.14, seagull:.18}

function distantPose(def: AnimalRigDef, rig: WildlifeRigInstance) {
  poseWildlife(rig, def.species, 'idle', 0)
  rig.root.updateMatrixWorld(true)
  const scale = 12 / def.height
  const cells = new Map<number, number>()
  const pos: number[] = [], rgb: number[] = [], counts: number[] = [], triangles: number[] = []
  const p = new T.Vector3()
  for (const {name, geometry} of def.parts) {
    const node = rig.parts[name]
    if (!node.visible) continue
    const {position, color} = geometry.attributes
    const map = new Uint32Array(position.count)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
      const key = Math.round(p.x * scale) * 65536 + Math.round(p.y * scale) * 256 + Math.round(p.z * scale)
      let n = cells.get(key)
      if (n === undefined) {
        n = counts.length
        cells.set(key, n)
        pos.push(0, 0, 0)
        rgb.push(0, 0, 0)
        counts.push(0)
      }
      map[i] = n
      const j = 3 * n
      counts[n]++
      pos[j] += p.x; pos[j+1] += p.y; pos[j+2] += p.z
      rgb[j] += color.getX(i); rgb[j+1] += color.getY(i); rgb[j+2] += color.getZ(i)
    }
    const idx = geometry.index!.array
    for (let i = 0; i < idx.length; i += 3) {
      const a = map[idx[i]], b = map[idx[i+1]], c = map[idx[i+2]]
      if (a !== b && a !== c && b !== c) triangles.push(a, b, c)
    }
  }
  for (let i = 0; i < pos.length; i++) {
    pos[i] /= counts[Math.floor(i/3)]
    rgb[i] /= counts[Math.floor(i/3)]
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  return geo
}

export function wildlifeRenderer() {
  const group = new T.Group()
  group.name = 'City wildlife'
  const material = dress(new T.MeshLambertMaterial({vertexColors:true}), {}, streetLight())
  const ripple = new T.MeshBasicMaterial({color:0xc2e0dc, transparent:true, opacity:.28, depthWrite:false})
  const batches: T.InstancedMesh[] = []
  function batch(name: string, geo: T.BufferGeometry, cast: boolean, surface: T.Material = material, capacity = maxVisible) {
    const mesh = new T.InstancedMesh(geo, surface, capacity)
    mesh.name = name
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow = surface === material
    mesh.castShadow = cast
    group.add(mesh)
    batches.push(mesh)
    return mesh
  }
  function model(def: AnimalRigDef) {
    const {species, height} = def
    const rig = instantiateWildlifeRig(def, material)
    const parts = def.parts.map(({name, geometry}) => ({
      node:rig.parts[name],
      mesh:batch(species + ':' + name, geometry, name === 'body' || name === 'neck' || name === 'head' || name.startsWith('flight')),
    }))
    const far = batch(species + ':distant', distantPose(def, rig), height > .5)
    return {rig, parts, far}
  }
  const animals = new Map(Object.values(createWildlifeRigs()).map(def => [def.species, model(def)]))
  const flock = batch('Evening flock', silhouette(), false, material, flockLimit)
  const wake = batch('Wake', new T.RingGeometry(.975, 1, 24).rotateX(-Math.PI/2), false, ripple)
  let down:T.InstancedMesh|undefined,feet:T.InstancedMesh|undefined
  function gosling(a:Animal){
    down??=batch('Gosling',shape(({ball})=>{
      ball(0xc3c6c5,0,.235,0,.182,.171,.213)
      ball(0xf0f0de,0,.193,.095,.154,.118,.145)
      ball(0xcecfca,0,.385,.134,.133,.132,.132)
      ball(0xf7f5e8,0,.374,.19,.127,.112,.104)
      ball(0x48433a,0,.355,.304,.055,.036,.065)
      for(const side of [-1,1])ball(0x1f2221,.101*side,.406,.239,.018,.018,.018)
    }),true,material,4)
    feet??=batch('Gosling feet',shape(({box})=>{
      box(0x48433a,0,.054,0,.033,.108,.031)
      box(0x48433a,0,.014,.036,.064,.027,.093)
    }),false,material,8)
    const stride=Math.sin(a.phase*2*Math.PI),scale=a.scale
    const base=transform(null,a.x,a.y,a.z,0,a.yaw,0,scale,scale,scale)
    down.setMatrixAt(down.count++,transform(base,0,.022*stride*stride,0,.05,0,.067*stride))
    for(const side of [-1,1])feet.setMatrixAt(feet.count++,transform(base,side*.074,
      .062*Math.max(0,side*Math.cos(a.phase*2*Math.PI)),side*.097*stride))
  }
  const ring = new T.Object3D()
  function draw(a: Animal, light: boolean) {
    if(a.species==='goose'&&a.scale<.6)return gosling(a)
    const {rig, parts, far} = animals.get(a.species)!
    const {root, height} = rig
    const depth = a.swimming ? waterline[a.species] ?? 0 : 0
    root.position.set(a.x, a.y - depth * a.scale, a.z)
    root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ')
    root.scale.setScalar(a.scale)
    if (a.swimming && a.d2 < 1800) {
      const size = (depth + .11) * a.scale * (1.25 + .09 * Math.sin(a.phase * 6.28))
      ring.position.set(a.x - size * .5 * Math.sin(a.yaw), a.y + .008, a.z - size * .5 * Math.cos(a.yaw))
      ring.rotation.y = a.yaw
      ring.scale.set(size, 1, size * 1.67)
      ring.updateMatrix()
      wake.setMatrixAt(wake.count++, ring.matrix)
    }
    const limit = (light ? 12 : 20) + height * (light ? 24 : 43)
    if (a.d2 > limit * limit && !a.flight) {
      root.updateMatrix()
      far.setMatrixAt(far.count++, root.matrix)
      return
    }
    poseWildlife(rig, a.species, a.swimming ? 'swim' : a.sentinel && a.state==='idle' ? 'alert' : a.state, a.phase, a.spread)
    root.updateMatrixWorld(true)
    for (const {mesh, node} of parts) {
      if (node.visible && node.parent!.visible) mesh.setMatrixAt(mesh.count++, node.matrixWorld)
    }
  }
  return {
    group, draw,
    roost(seats:ReturnType<typeof perches>,clock:number) { wheel(flock,seats,clock) },
    reset() { for (const b of batches) b.count = 0 },
    flush() {
      for (const b of batches) {
        b.visible = b.count > 0
        if (!b.visible) continue
        b.instanceMatrix.clearUpdateRanges()
        b.instanceMatrix.addUpdateRange(0, b.count * 16)
        b.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      for (const mesh of batches) {
        mesh.dispose()
        mesh.geometry.dispose()
      }
      material.dispose()
      ripple.dispose()
      group.clear()
    },
  }
}
