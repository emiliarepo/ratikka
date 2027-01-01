import {initialLevel} from '../../render/levels.js'
import {WIDTH,CELL,ROW,PPM,BASE,facingCab} from '../../vehicles/saloon/portraits.js'
import {streetBones,UNIT} from './body/clay.js'
import {lookOf} from './body/look.js'
import {buildFigure} from './body/figure.js'
import {strike} from './body/pose.js'

/** Looks across each point of the picture. An edge that fills half of a point is half there, or it would be a staircase. */
const FINE=2,WIDE=CELL*FINE,TALL=ROW*FINE

const ids=[40,35,28,46,73,45,104,60]
export function paintPassengers(pixels:Uint8Array){
  for(const [i,id] of ids.entries()){
    portrait(pixels,i,true,id)
    portrait(pixels,i,false,id)
  }
}

/** Pose the person once. The close carriage and the distant window
 * then agree on their clothes, proportions and direction of gaze. */
function posedPassenger(column:number,sit:boolean,id:number,close:boolean,season="autumn",front=false){
  const look=lookOf(id,season),bones=new Float32Array(streetBones*12)
  // A profile needs one visible eye, a nose and a mouth even at the
  // window texture's resolution. Some stand turned towards the window.
  const {position,skin,color,index,vertices}=buildFigure(look,close?1:0,{},sit)
  const turn=close&&!sit&&facingCab.includes(column)?1.21:0
  const c=Math.cos(turn),s=Math.sin(turn)
  const gaze=front?0:close?turn?-.35:-[.51,.85,.39,.69,.97,.59,.78,.34][column]:undefined
  strike({id,x:0,y:0,z:0,speed:0,yaw:0,pose:sit?'sit':'stand',aboard:true,look:gaze===undefined?undefined:[gaze,0],seat:.46,windowSide:1},look,1,0,bones,0)
  const points=new Float32Array(vertices*3)
  for(let i=0;i<vertices;i++){
    const j=i*4,x=position[j]/UNIT,y=position[j+1]/UNIT,z=position[j+2]/UNIT
    const t=skin[j+2]/65535
    function axis(r:number){
      const read=(k:number)=>{
        const o=skin[j+k]*12+r*4
        return bones[o]*x+bones[o+1]*y+bones[o+2]*z+bones[o+3]
      }
      return read(0)*(1-t)+read(1)*t
    }
    const across=axis(0),back=axis(2)
    points[3*i]=c*across-s*back
    points[3*i+1]=axis(1)
    points[3*i+2]=s*across+c*back
  }
  return {points,color,index}
}
const passengers=new Map<number,ReturnType<typeof posedPassenger>>()
export function passenger(column:number,sit:boolean){
  const key=column+(sit?0:8)
  const cached=passengers.get(key)
  if(cached)return cached
  const rider=posedPassenger(column,sit,ids[column],true)
  passengers.set(key,rider)
  return rider
}

function portrait(pixels:Uint8Array,column:number,sit:boolean,id:number){
  const {points:xyz,color,index}=initialLevel.deep?passenger(column,sit):posedPassenger(column,sit,id,false)
  draw(pixels,xyz,color,index,false,WIDTH,column,sit?0:1)
}

/** A seated rider seen from the driver's end. The front of a person
 * faces -z, so smaller z is closer to the mirror. */
export function seatedFace(pixels:Uint8Array,id:number,season:string,width:number,column:number,row:number){
  const {points,color,index}=posedPassenger(column,true,id,true,season,true)
  draw(pixels,points,color,index,true,width,column,row)
}
function draw(pixels:Uint8Array,xyz:Float32Array,color:Uint8Array,index:Uint16Array,front:boolean,width:number,column:number,row:number){
  const points=Array.from({length:xyz.length/3},(_,i)=>({
    u:FINE*(CELL/2+PPM*xyz[i*3+(front?0:2)]),v:FINE*PPM*(xyz[i*3+1]-BASE),depth:front?-xyz[i*3+2]:xyz[i*3],
  }))
  const depth=new Float32Array(WIDE*TALL).fill(-Infinity),seen=new Uint8Array(WIDE*TALL*3)
  for(let k=0;k<index.length;k+=3){
    const a=points[index[k]],b=points[index[k+1]],c=points[index[k+2]]
    const x=b.u-a.u,y=b.v-a.v,w=c.u-a.u,h=c.v-a.v,area=x*h-y*w
    if(Math.abs(area)<.001)continue
    const left=Math.max(FINE,Math.floor(Math.min(a.u,b.u,c.u))),right=Math.min(WIDE-FINE-1,Math.ceil(Math.max(a.u,b.u,c.u)))
    const low=Math.max(FINE,Math.floor(Math.min(a.v,b.v,c.v))),high=Math.min(TALL-FINE-1,Math.ceil(Math.max(a.v,b.v,c.v)))
    const slope=FINE*PPM*((b.depth-a.depth)*w-(c.depth-a.depth)*x)/area
    const light=.76+.28*slope/Math.hypot(1,slope)
    for(let v=low;v<=high;v++)for(let u=left;u<=right;u++){
      const s=((u-a.u)*h-(v-a.v)*w)/area,t=((v-a.v)*x-(u-a.u)*y)/area
      if(s<0||t<0||s+t>1)continue
      const d=a.depth*(1-s-t)+b.depth*s+c.depth*t
      const at=v*WIDE+u
      if(d<depth[at])continue
      depth[at]=d
      for(let j=0;j<3;j++){
        const channel=(p:number)=>color[index[k+p]*4+j]
        const value=channel(0)*(1-s-t)+channel(1)*s+channel(2)*t
        seen[at*3+j]=Math.min(255,light*value*value/255)
      }
    }
  }
  // Each look adds its share to the point that it lies in.
  const sums=new Float32Array(CELL*ROW*4)
  for(let v=0,at=0;v<TALL;v++)for(let u=0;u<WIDE;u++,at++){
    if(depth[at]===-Infinity)continue
    const to=(Math.floor(v/FINE)*CELL+Math.floor(u/FINE))*4
    for(let j=0;j<3;j++)sums[to+j]+=seen[at*3+j]/FINE/FINE
    sums[to+3]+=255/FINE/FINE
  }
  for(let v=0;v<ROW;v++)pixels.set(sums.subarray(v*CELL*4,(v+1)*CELL*4),((v+row*ROW)*width+column*CELL)*4)
}
