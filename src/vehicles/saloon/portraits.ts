import {DataTexture,LinearFilter,LinearMipmapLinearFilter,type Object3D} from 'three'

// The top two rows hold the same eight people sitting and standing. Project
// the far figure once, in metres above the floor, with light from the window.
export const WIDTH=512,HEIGHT=256,CELL=64,ROW=112,PPM=80,BASE=.65
// These three standing passengers look out of the window. Their heads
// and shoulders also face the driver in the Valmet's interior mirror.
export const facingCab:readonly number[]=[2,3,4]
const pixels=new Uint8Array(WIDTH*HEIGHT*4)
export const profiles=new DataTexture(pixels,WIDTH,HEIGHT)
profiles.generateMipmaps=true
profiles.magFilter=LinearFilter
profiles.minFilter=LinearMipmapLinearFilter

interface Place {x:number;localZ:number;facing:number;floor:number}
const plans=new Map<string,number>()
// Standalone models can lay out seats before the scene supplies the painter.
// In play, defer the work until the first light tram needs the texture.
let paint:((pixels:Uint8Array)=>void)|undefined
export function setPassengerPainter(draw:(pixels:Uint8Array)=>void){
  paint=draw
  if(plans.size){
    draw(pixels)
    profiles.needsUpdate=true
  }
}

// The remaining scanlines map local z to a window seat on either side.
// Each texel names its row centre, facing and floor, including raised seats.
// Leave the gaps empty at doors and articulation joints.
export function seating(group:Object3D,places:Place[]){
  const key=JSON.stringify(places)
  let line=plans.get(key)
  if(line===undefined){
    if(!plans.size)paint?.(pixels)
    line=ROW*2+plans.size*2
    if(line+1>=HEIGHT)throw Error('No room for another tram seating plan')
    plans.set(key,line)
    const count=[0,0]
    for(const {x,localZ,facing,floor} of places){
      if(Math.abs(x)<.6)continue
      const centre=Math.round(localZ*40)+WIDTH/2,side=Number(x>0)
      const slot=1+count[side]++
      for(let i=centre-11;i<=centre+11;i++){
        const at=((line+side)*WIDTH+i)*4
        pixels[at]=128+centre-i
        pixels[at+1]=facing>0?255:0
        pixels[at+2]=Math.round(floor*100)
        pixels[at+3]=slot
      }
    }
    profiles.needsUpdate=true
  }
  group.userData.seating=line
}
