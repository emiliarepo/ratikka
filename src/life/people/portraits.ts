import {WIDTH,CELL,ROW,PPM,BASE} from '../../vehicles/saloon/portraits.js'
import {streetBones,UNIT} from './body/clay.js'
import {lookOf} from './body/look.js'
import {buildFigure} from './body/figure.js'
import {strike} from './body/pose.js'

export function paintPassengers(pixels:Uint8Array){
  for(const [i,id] of [40,35,28,46,73,45,104,60].entries()){
    portrait(pixels,i,true,id)
    portrait(pixels,i,false,id)
  }
}

function portrait(pixels:Uint8Array,column:number,sit:boolean,id:number){
  const look=lookOf(id,'autumn'),bones=new Float32Array(streetBones*12)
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
