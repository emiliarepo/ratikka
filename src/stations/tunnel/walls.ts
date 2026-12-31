import type {MeshBasicMaterial} from 'three'
import {cos,exp,float,length,fwidth,materialColor,mix,positionWorld,smoothstep,step,uv,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,ink} from '../../render/dress.js'
import {grain} from '../../render/gpu/grain.js'
import {ballast} from '../../render/gpu/ballast.js'
import {alongTrack,ride} from '../../vehicles/saloon/mouth.js'

/* The bore as somebody at a window of a train sees it on Ultra: sprayed concrete with its lumps, water that has run down it, and the light of the train's
 * own windows, which goes along the wall with it. */

const one=float(1),pixel=length(fwidth(positionWorld))
const high=positionWorld.y.sub(ride.y),from=alongTrack.sub(ride.x)
const windows=cos(from.mul(6.2832/3.5)).mul(.16).add(.84).mul(smoothstep(45,43,from.abs())).mul(exp(high.sub(1.75).mul(high.sub(1.75)).mul(-.85))).mul(ride.z)
const glow=vec3(1,.92,.79).mul(windows)
const paint=(materialColor as unknown as Node<'vec4'>).rgb.mul(ink)
const at=vec2(alongTrack,positionWorld.y.add(positionWorld.x.add(positionWorld.z).mul(.21)))
// Each octave is turned against the one before, so that no row of lumps shows.
const turned=(q:Node<'vec2'>,by:number)=>vec2(q.x.mul(Math.cos(by)).sub(q.y.mul(Math.sin(by))),q.x.mul(Math.sin(by)).add(q.y.mul(Math.cos(by))))
const lumps=(q:Node<'vec2'>)=>{
  const bent=q.add(vec2(grain(q.mul(1.3)),grain(q.mul(1.3).add(17))).sub(.5).mul(.4))
  return grain(turned(bent,.6).mul(1.9)).mul(.9).add(grain(turned(bent,1.5).mul(5.3)).mul(.42)).add(grain(turned(bent,2.6).mul(13)).mul(.19)).add(grain(turned(q,3.9).mul(31)).mul(.08))
}
// Lamps stand along the wall, so each lump is bright on the side that looks at one.
const relief=lumps(at).sub(lumps(at.add(vec2(.028,-.024)))).mul(2.9).mul(one.sub(smoothstep(.015,.07,pixel))).add(grain(turned(at,.9).mul(.7)).mul(.3).add(.85)).clamp(.4,1.7)
const run=smoothstep(.6,.86,grain(vec2(at.x.mul(1.9),positionWorld.y.mul(.23)))).mul(step(.2,high)),lime=smoothstep(.7,.9,grain(vec2(at.x.mul(3.7).add(40),positionWorld.y.mul(.31)))).mul(step(.2,high))
const stained=mix(vec3(1),vec3(.42,.41,.4),run.mul(.8)).add(vec3(.32,.31,.28).mul(lime))
const rough=paint.mul(relief).mul(stained).add(vec3(.2,.19,.175).mul(relief).mul(stained).mul(glow).mul(.42))
const plain=paint.add(paint.mul(1.6).add(.012).mul(glow).mul(.6))
const stones=ballast(positionWorld.xz,uv().y.abs())
/** The stones that the track lies in. */
export const bedded=(m:MeshBasicMaterial)=>dress(m,{colorNode:stones.colour.mul(ink.mul(1.35).add(glow.mul(.5))).mul(stones.height.mul(.5).add(.75))})
/** Give the materials of a bore that light. Those with a picture are the rock. */
export const bored=(m:MeshBasicMaterial)=>dress(m,{colorNode:m.map?rough:plain})
