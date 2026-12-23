import {BufferAttribute,BufferGeometry,Mesh,MeshBasicMaterial,SRGBColorSpace,type Group} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'

export type Arrow='up'|'down'|'left'|'right'
interface Words {text:string,sv?:string,arrow?:Arrow,colour?:string}
/** A sign with two faces. Without its own words, the back says the same as the front, and its arrow points at the same place. */
export interface Sign extends Words {
  /** The middle of the sign, with its height. */
  at:Point
  /** A point that the front looks towards. */
  towards:readonly [x:number,z:number]
  /** Metres. The height is a quarter of it, or the same for a square sign. */
  width:number,square?:true
  back?:Words
  /** Against a wall, so without a back. */
  flat?:true
  /** On two posts that stand at this height. Other signs with two faces hang on rods. */
  ground?:number
}

const FIELD='#1d2f66',WIDE=512,HIGH=128,TURN={up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}
const mirrored:Record<Arrow,Arrow>={up:'up',down:'down',left:'right',right:'left'}

type Face=Words & Pick<Sign,'square'>
function face(c:CanvasRenderingContext2D,{text,sv,arrow,square,colour=FIELD}:Face,x:number,y:number){
  const w=square?HIGH:WIDE
  c.save()
  c.translate(x,y)
  c.fillStyle=colour
  c.fillRect(0,0,WIDE,HIGH)
  c.fillStyle=c.strokeStyle='white'
  let left=20
  if(arrow){
    c.save()
    c.translate(60,HIGH/2)
    c.rotate(TURN[arrow])
    c.lineWidth=12
    c.beginPath()
    c.moveTo(0,38);c.lineTo(0,-34);c.moveTo(-28,-6);c.lineTo(0,-36);c.lineTo(28,-6)
    c.stroke()
    c.restore()
    left=118
  }
  c.textBaseline='middle'
  if(square){
    c.textAlign='center'
    c.font='bold 96px Arial'
    c.fillText(text,w/2,HIGH/2+6,w-16)
  }else{
    c.font=`bold ${sv?58:76}px Arial`
    c.fillText(text,left,sv?42:HIGH/2+4,WIDE-left-16)
    if(sv){c.font='44px Arial';c.fillText(sv,left,96,WIDE-left-16)}
  }
  c.restore()
}

/** The way a sign looks. Its right hand is on the left of someone who reads the front. */
export function signPose({at:[x,y,z],towards:[u,v]}:Pick<Sign,'at'|'towards'>):LinePose{
  const d=Math.hypot(u-x,v-z)
  return {x,y,z,tx:(u-x)/d,tz:(v-z)/d}
}

/** All signs of a station share one picture and one mesh. The same words are painted once. */
export function coastSigns(signs:readonly Sign[],m:Batch,root:Group){
  if(!signs.length)return
  const cells:Face[]=[],known=new Map<string,number>()
  const cell=({text,sv,arrow,colour}:Words,square?:true)=>{
    const key=[text,sv,arrow,colour,square].join('|')
    let i=known.get(key)
    if(i===undefined){known.set(key,i=cells.length);cells.push({text,sv,arrow,colour,square})}
    return i
  }
  const faces=signs.flatMap(sign=>{
    const {arrow,square,back={...sign,arrow:arrow&&mirrored[arrow]}}=sign,front={sign,side:1,cell:cell(sign,square)}
    return sign.flat?[front]:[front,{sign,side:-1,cell:cell(back,square)}]
  })
  const columns=cells.length>8?2:1,rows=Math.ceil(cells.length/columns)
  const p:number[]=[],uv:number[]=[],index:number[]=[]
  for(const {sign,side,cell} of faces){
    const q=signPose(sign),w=sign.width/2,h=sign.square?w:w/4,k=p.length/3
    const u=(cell%columns)/columns,v=1-Math.floor(cell/columns)/rows,wide=(sign.square?HIGH/WIDE:1)/columns
    // Seen from the front, the left edge lies to the right of the direction it looks.
    for(const [r,t] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
      p.push(...xyz(q,r*side*w,t*h,side*.045))
      uv.push(u+(r===1?0:wide),v-(t===1?0:1/rows))
    }
    index.push(k,k+3,k+1,k+1,k+3,k+2)
  }
  for(const sign of signs){
    const h=sign.square?sign.width:sign.width/4
    const p=signPose(sign),{ground,width}=sign
    m.axis(p,0,0,0,width+.04,h+.04,.08,0x29354a)
    if(ground!==undefined)for(const e of [-1,1])m.post(xyz(p,e*(width/2+.06),ground-p.y),.05,p.y+h/2-ground,0x3b4247)
    else if(!sign.flat)for(const e of [-1,1])m.axis(p,e*width*.35,h/2+.22,0,.03,.44,.03,0x3b4247)
  }
  const map=drawnPicture(columns*WIDE,rows*HIGH,c=>{
    cells.forEach((words,i)=>face(c,words,(i%columns)*WIDE,Math.floor(i/columns)*HIGH))
  })
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  const g=new BufferGeometry(),material=new MeshBasicMaterial({map})
  g.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  g.setIndex(index)
  const mesh=new Mesh(g,material)
  mesh.name='Opasteet'
  mesh.userData.dispose=()=>{g.dispose();material.dispose();map.dispose()}
  root.add(mesh)
}
