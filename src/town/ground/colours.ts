import {Color,Vector3} from 'three'
import {int,uniformArray} from 'three/tsl'
import type {Node} from 'three/webgpu'

// Material identities come from the compiler. These are colour swatches in sRGB,
// not orthophotography. All procedural detail is in world metres across seams.
const palette=[
  0x818e70,0x788761,0x566e50,0x70825a,0x8e8983,0xd4ba8a,0xb7b3aa,0x75726d,
  0x995646,0xb8a790,0xbbafa4,0x998e85,0xc0b7ad,0x888684,0x957641,0x8c7661,
  0xb7aba0,0x8e837c,0xc8c3b9,0xa7a39a,0x786e62,0xa89176,0x807d79,
  0x92918e,0x84827f,0x938f89
]
/** The same colours as light. */
export const groundColours:readonly (readonly number[])[]=palette.map(v=>new Color(v).toArray())

// Keep the 32 swatches in uniforms. A texture here would leave no slot for the sky on WebGPU.
const colours=Array.from({length:32},(_,i)=>new Vector3().fromArray(groundColours[i]??[0,0,0]))
const swatches=uniformArray(colours,'vec3') as unknown as {element(i:Node<'int'>):Node<'vec3'>}
export const groundTint=(id:Node<'float'>)=>swatches.element(int(id))
