import {DataTexture,LinearFilter,LinearMipmapLinearFilter,type Object3D} from 'three'
import {UNIT} from '../../life/people/body/clay.js'
import {lookOf} from '../../life/people/body/look.js'
import {buildFigure} from '../../life/people/body/figure.js'
import {poseSize,strike} from '../../life/people/body/pose.js'

// The top two rows hold the same eight people sitting and standing. Project
// the far figure once, in metres above the floor, with light from the window.
export const WIDTH=512,HEIGHT=256,CELL=64,ROW=112,PPM=80,BASE=.65
const pixels=new Uint8Array(WIDTH*HEIGHT*4)
export const profiles=new DataTexture(pixels,WIDTH,HEIGHT)
profiles.generateMipmaps=true
profiles.magFilter=LinearFilter
profiles.minFilter=LinearMipmapLinearFilter

function portrait(column:number,sit:boolean,id:number){
  const look=lookOf(id,'autumn'),bones=new Float32Array(poseSize)
  const {position,skin,color,index,vertices}=buildFigure(look,0,{},sit)
  strike({id,x:0,y:0,z:0,speed:0,yaw:0,pose:sit?'sit':'stand',aboard:true,seat:.46,windowSide:1},look,1,0,bones,0)
  const points=Array.from({length:vertices},(_,i)=>{
    const j=i*4,x=position[j]/UNIT,y=position[j+1]/UNIT,z=position[j+2]/UNIT
    const t=skin[j+2]/65535
    function axis(r:number){
      const read=(k:number)=>{
        const o=skin[j+k]*12+r*4
        return bones[o]*x+bones[o+1]*y+bones[o+2]*z+bones[o+3]
      }
      return read(0)*(1-t)+read(1)*t
    }
    return {u:CELL/2+PPM*axis(2),v:PPM*(axis(1)-BASE),depth:axis(0)}
  })
  const depth=new Float32Array(CELL*ROW).fill(-Infinity)
  for(let k=0;k<index.length;k+=3){
    const a=points[index[k]],b=points[index[k+1]],c=points[index[k+2]]
    const x=b.u-a.u,y=b.v-a.v,w=c.u-a.u,h=c.v-a.v,area=x*h-y*w
    if(Math.abs(area)<.001)continue
    const left=Math.max(1,Math.floor(Math.min(a.u,b.u,c.u))),right=Math.min(CELL-2,Math.ceil(Math.max(a.u,b.u,c.u)))
    const low=Math.max(1,Math.floor(Math.min(a.v,b.v,c.v))),high=Math.min(ROW-2,Math.ceil(Math.max(a.v,b.v,c.v)))
    const slope=PPM*((b.depth-a.depth)*w-(c.depth-a.depth)*x)/area
    const light=.76+.28*slope/Math.hypot(1,slope)
    for(let v=low;v<=high;v++)for(let u=left;u<=right;u++){
      const s=((u-a.u)*h-(v-a.v)*w)/area,t=((v-a.v)*x-(u-a.u)*y)/area
      if(s<0||t<0||s+t>1)continue
      const d=a.depth*(1-s-t)+b.depth*s+c.depth*t
      if(d<depth[v*CELL+u])continue
      depth[v*CELL+u]=d
      const at=((v+(sit?0:ROW))*WIDTH+u+column*CELL)*4
      for(let j=0;j<3;j++){
        const channel=(p:number)=>color[index[k+p]*4+j]
        const value=channel(0)*(1-s-t)+channel(1)*s+channel(2)*t
        pixels[at+j]=Math.min(255,light*value*value/255)
      }
      pixels[at+3]=255
    }
  }
}

interface Place {x:number;localZ:number;facing:number;floor:number}
const plans=new Map<string,number>()
// The remaining scanlines map local z to a window seat on either side.
// Each texel names its row centre, facing and floor, including raised seats.
// Leave the gaps empty at doors and articulation joints.
export function seating(group:Object3D,places:Place[]){
  const key=JSON.stringify(places)
  let line=plans.get(key)
  if(line===undefined){
    if(!plans.size){
      for(const [i,id] of [40,35,28,46,73,45,104,60].entries()){
        portrait(i,true,id)
        portrait(i,false,id)
      }
    }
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
