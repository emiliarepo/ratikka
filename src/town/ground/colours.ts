import {Color,Vector3} from 'three'
import {int,renderGroup,uniformArray} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {initialLevel} from '../../render/levels.js'

// Material identities come from the compiler. These are colour swatches in sRGB,
// not orthophotography. All procedural detail is in world metres across seams.
export const groundPalette:readonly number[]=[
  0x818e70,0x788761,0x566e50,0x70825a,0x8e8983,0xd4ba8a,0x9c9891,0x5f5c58,
  0x995646,0xb8a790,0x9f958b,0x867c74,0xa49c93,0x888684,0x957641,0x8c7661,
  0x9c9188,0x7c736c,0xaaa69e,0x8e8b83,0x786e62,0xa89176,0x716f6c,
  0x92918e,0x6d6a66,0x938f89
]
/** What decades of soles and soot leave of a colour. Beside a photograph the plain swatches are bright and blue, so Ultra mixes this in. */
const WORN:Readonly<Record<number,readonly number[]>>={
  6:[.52,.485,.425],10:[.51,.475,.425],11:[.365,.325,.305],13:[.35,.28,.235],16:[.62,.59,.54],17:[.42,.385,.355],19:[.6,.57,.51],22:[.53,.425,.365],23:[.88,.855,.82],25:[.54,.5,.44]
}
/** The same colours as light. Ask once the step of the graphics is known. */
export const groundColours=():readonly (readonly number[])[]=>
  groundPalette.map((v,i)=>new Color(v).toArray().map((part,k)=>part*(initialLevel.passes===3?WORN[i]?.[k]??1:1)))

// Keep the 32 swatches in uniforms. A texture here would leave no slot for the sky on WebGPU.
let swatches:{element(i:Node<'int'>):Node<'vec3'>}|undefined
export function groundTint(id:Node<'float'>){
  if(!swatches){
    const light=groundColours()
    swatches=uniformArray(Array.from({length:32},(_,i)=>new Vector3().fromArray(light[i]??[0,0,0])),'vec3').setGroup(renderGroup) as unknown as NonNullable<typeof swatches>
  }
  return swatches.element(int(id))
}
