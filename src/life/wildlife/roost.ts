import * as T from 'three'
import type {Tile} from '../../town/ground/spatial.js'
import {random} from './habitat.js'

export const flockLimit = 120
type Point = {x:number; y:number; z:number}
const places = new WeakMap<Tile, Point[]>()

/** Cache perches on deciduous crowns and the actual lamp spans of this block. */
export function perches(tile:Tile) {
  let seats = places.get(tile)
  if (seats) return seats
  seats = []
  places.set(tile,seats)
  const trees = (tile.plants ?? []).filter(([, , ,h,kind])=>h>=8&&!/pine|spruce|fir/.test(kind))
  // Keep the descent local even when a tile spans several blocks.
  const centre = trees.slice(0,12).find(([x,,z])=>{
    let count = 0
    for (const [u,,v] of trees) if ((x-u)**2+(z-v)**2<32**2 && ++count>=7) return true
    return false
  })
  for (const [x,y,z,h] of trees) {
    if (!centre || (centre[0]-x)**2+(centre[2]-z)**2>32**2) continue
    for (let i=0;i<10;i++) seats.push({x:x+1.32*Math.cos(i*2.4),y:y+h*.93-i*.11,z:z+1.32*Math.sin(i*2.4)})
    if (seats.length >= 100) break
  }
  if (Array.isArray(tile.lamps)) for (const row of tile.lamps) {
    if (!Array.isArray(row) || row[1]!=='span') continue
    const [,,x,y,z,end] = row
    if (!Array.isArray(end) || seats.length && (seats[0].x-x)**2+(seats[0].z-z)**2>32**2) continue
    for (let i=1;i<=10;i++) seats.push({x:x+(end[0]-x)*i/11,y:y+(end[1]-y)*i/11+.08,z:z+(end[2]-z)*i/11})
    if (seats.length >= flockLimit) break
  }
  return seats
}

export function silhouette() {
  const geo = new T.BufferGeometry()
  const points = [0,0,.24, -.1,0,0, 0,0,-.23, .1,0,0, -.46,.21,-.12, .46,.21,-.12, 0,-.09,0]
  const faces = [0,1,6, 1,2,6, 2,3,6, 3,0,6, 0,4,2, 0,2,5]
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(points.map(()=>.035),3))
  geo.setIndex([...faces,...faces.reverse()])
  geo.computeVertexNormals()
  return geo
}

const matrix = new T.Matrix4()
export function wheel(mesh:T.InstancedMesh,seats:Point[],clock:number) {
  const anchor = seats[0]
  if (!anchor) return
  const time = clock + Math.abs(anchor.x)%30
  for (let i=0;i<Math.min(flockLimit,seats.length);i++) {
    const seat = seats[i], lag = random(i+37)
    const cycle = (time+lag*8)%36
    const land = Math.max(0,Math.min(1,(cycle-23)/5,(36-cycle)/4))
    const blend = land*land*(3-2*land)
    const angle = time*.37 + lag*1.6 + Math.sin(i*7+time*.33)*.45
    const swoop = Math.max(0,Math.cos(angle*2))**3
    const r = 17 + 10*random(i+71) + 8*swoop
    const x = anchor.x + r*Math.cos(angle), z = anchor.z + r*.68*Math.sin(angle)
    const y = anchor.y + 16 + 6*Math.sin(angle*2) + 8*random(i+33) - 10*swoop
    const wing = 1-.79*blend
    matrix.makeRotationY(-angle)
    const m = matrix.elements
    m[0]*=wing
    m[2]*=wing
    m[5]=.22+Math.abs(Math.sin(time*12+lag*17))*(1-blend)
    matrix.setPosition(x+(seat.x-x)*blend,y+(seat.y-y)*blend,z+(seat.z-z)*blend)
    mesh.setMatrixAt(mesh.count++,matrix)
  }
}
