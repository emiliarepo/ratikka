import * as T from 'three'
import {SIZE,localSurface,type Tile} from '../../ground/spatial.js'
import {xyz,type Batch,type LinePose,type Point} from '../../../render/mesh.js'

const angle=Math.atan2(.222,.975),c=Math.cos(angle),s=Math.sin(angle)
const ink=0x343f46,zinc=0x98a4a8,granite=0x777679,white=0xe7e4d7

// Original temporary artwork for the cleared site facing Leonkatu. One
// repeating strip scaled to whole panels on each side of the opening.
function mural(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const g=canvas.getContext('2d')
  if(!g)throw Error('Leonkatu mural requires a 2D canvas')
  g.fillStyle='#17536a';g.fillRect(0,0,1024,256)
  g.fillStyle='#88c7ce';g.beginPath();g.arc(810,118,92,0,Math.PI*2);g.fill()
  for(let i=0;i<16;i++){
    const x=430+i*38,h=[53,88,103,156,78,171,87,68,106,82,147,107,48,60,78,38][i]
    g.fillStyle=i%3?'#38889a':'#d68459';g.fillRect(x,220-h,34,h)
    g.fillStyle='#243f51';g.fillRect(x+24,220-h,10,h)
    g.fillStyle='#ffda91'
    for(let j=12;j<h-10;j+=13)g.fillRect(x+4,220-h+j,14,4)
  }
  g.fillStyle='#faf8ed';g.font='bold 54px sans-serif'
  g.fillText('Kalasatama',32,93)
  g.font='42px sans-serif';g.fillText('Fiskehamnen',34,149)
  for(let j=0;j<3;j++){
    g.fillStyle=['#113748','#4fa599','#d9eae3'][j]
    g.beginPath();g.moveTo(0,256)
    for(let x=0;x<=1024;x+=8)g.lineTo(x,193+19*j+12*Math.sin(Math.PI*x/128+j))
    g.lineTo(1024,256);g.fill()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function works(tile:Tile,level:number,root:T.Group,props:Batch){
  const pos=[],uv=[],index=[]
  for(const [key,[ring]] of tile.walls||[]){
    if(!key.startsWith('w1094782827-fence-'))continue
    // Draw the same segment the walking sweep sees, including the returns.
    const centre=(a:readonly number[],b:readonly number[])=>a.map((n,i)=>(n+b[i])/2)
    const [x,z]=centre(ring[2],ring[3]),[a,b]=centre(ring[0],ring[1])
    const length=Math.hypot(a-x,b-z),tx=(a-x)/length,tz=(b-z)/length
    const n=Math.max(1,Math.round(length/2.5)),pitch=length/n
    const at=(i:number)=>{
      const u=x+i*pitch*tx,v=z+i*pitch*tz
      return {x:u,y:localSurface(tile,u,v).y,z:v,tx,tz}
    }
    for(let i=0;i<=n;i++){
      const p=at(i)
      props.axis(p,0,1,0,.2,2.18,.075,zinc)
      if(!level){
        props.axis(p,0,.11,0,.41,.25,.58,granite)
        props.axis(p,0,1.53,0,.21,.23,.084,i%2?white:0xf2a234)
      }
      if(i===n)continue
      const q=at(i+1)
      props.beam(xyz(p,0,2.05),xyz(q,0,2.05),.19,.07,ink)
      props.beam(xyz(p,0,.17),xyz(q,0,.17),.18,.22,granite)
      props.quad(xyz(p,.06,.24),xyz(p,.06,2.04),xyz(q,.06,2.04),xyz(q,.06,.24),ink)
      const k=pos.length/3,repeat=Math.round(n/4)||1
      pos.push(...xyz(p,-.085,.24),...xyz(q,-.085,.24),...xyz(q,-.085,2.04),...xyz(p,-.085,2.04))
      const l=i*repeat/n,r=(i+1)*repeat/n
      uv.push(-l,0,-r,0,-r,1,-l,1)
      index.push(k,k+2,k+1,k,k+3,k+2)
    }
  }
  if(!pos.length)return
  const g=new T.BufferGeometry(),map=mural()
  map.wrapS=T.RepeatWrapping
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index);g.computeVertexNormals()
  const mat=new T.MeshLambertMaterial({map})
  const mesh=new T.Mesh(g,mat)
  mesh.name='Leonkatu – työmaa'
  mesh.receiveShadow=true
  mesh.userData.dispose=()=>{g.dispose();mat.dispose();map.dispose()}
  root.add(mesh)
}

export function leonkatu(tile:Tile,level:number,root:T.Group,props:Batch,paint:Batch){
  if(tile.key==='9_-10')works(tile,level,root,props)
  if(level||!['8_-11','9_-11','9_-10','9_-12'].includes(tile.key))return
  // Recessed drain channels, ribbed stone guides and entrance mats. Sample
  // the compiled triangle at each corner rather than projecting a flat plane.
  function point(u:number,v:number,h:number):Point{
    const x=1742+c*u-s*v,z=-1942+s*u+c*v
    return [x,localSurface(tile,x,z).y+h,z]
  }
  function owns(u:number,v:number){
    const x=1742+c*u-s*v,z=-1942+s*u+c*v
    return x>=tile.x&&x<tile.x+SIZE&&z>=tile.z&&z<tile.z+SIZE
  }
  function strip(l:number,r:number,a:number,b:number,color:number,h=.016){
    if(!owns((l+r)/2,(a+b)/2))return
    paint.quad(point(l,a,h),point(l,b,h),point(r,b,h),point(r,a,h),color)
  }
  for(const [x,v,dir] of [[20,-8.63,-1],[20,49.5,-1],[-21,-10.56,1],[-21,-16.9,1]]){
    const u=x+dir*.72
    for(let i=-4;i<4;i++){
      const a=v+i*.56
      strip(u-.58,u+.58,a,a+.55,ink,.02)
      for(let j=-2;j<=2;j++)strip(u+j*.2-.023,u+j*.2+.023,a,a+.55,zinc,.032)
    }
    for(let i=-2;i<=2;i++)strip(x+dir*1.35,x+dir*2.7,v+i*.091-.025,v+i*.091+.025,white,.025)
  }
  for(let v=-22;v<72;v++){
    // The recessed loading bay widens the eastern kerb south of the entrance.
    if(v<2||(v>=14&&v<62)){
      const edge=v<2?11.62:13.68
      strip(edge,edge+.16,v,v+.98,ink)
      for(let j=0;j<4;j++)strip(edge,edge+.16,v+j*.24,v+j*.24+.044,zinc,.027)
    }
    if(v%3===0)strip(8.94,9.04,v,v+1.55,white,.026)
  }
  // Northbound arrows on the mapped one-way cycle lane w816748133.
  for(const [u,v] of [[13.6,-194],[14.5,-153],[14.9,-118],[13.2,-48],[10.1,-19],[9.8,27],[9.9,57]]){
    const p=(a:number,b:number)=>point(u+a,v+b,.028)
    if(owns(u,v))paint.quad(p(0,-1.05),p(-.43,-.11),p(0,-.31),p(.43,-.11),white)
    strip(u-.085,u+.085,v-.31,v+.78,white,.027)
  }
}

// Keep the mapped row at Leonkatu. Elsewhere the rack position decides
// occupancy, direction and frame, including after a tile reload.
export function parkedBike(p:LinePose,props:Batch,key:string){
  const square=/^w(99693699[0-3]|1075173612)-row-/.test(key)
  const seed=(Math.imul(Math.round(p.x*100),73856093)^Math.imul(Math.round(p.z*100),19349663))>>>0
  if(square?!key.endsWith('-1'):seed%7<4)return
  bicycle(p,props,seed)
}

export function bicycle(p:LinePose,props:Batch,seed:number){
  const tube=[0xb95b36,0x487677,0x455973,0x753938,0xe6b548,0x283335][seed%6]
  const dir=seed&8?1:-1,z=dir*.25
  const at=(x:number,y:number,d=0)=>xyz(p,dir*x,y,z+d)
  for(const x of [-.51,.51]){
    const rim=(i:number,r:number,d=0)=>at(x+r*Math.cos(i*Math.PI/10),.34+r*Math.sin(i*Math.PI/10),d)
    for(let i=0;i<20;i++){
      props.quad(rim(i,.34,-.018),rim(i+1,.34,-.018),rim(i+1,.34,.018),rim(i,.34,.018),ink)
      for(const d of [-.018,.018])props.quad(rim(i,.34,d),rim(i+1,.34,d),rim(i+1,.301,d),rim(i,.301,d),ink)
      if(i%2===0)props.quad(at(x,.34),rim(i,.302),rim(i+.09,.302),at(x,.345),zinc)
    }
  }
  const rear=at(-.51,.34),hub=at(-.08,.32),seat=at(-.18,.79),stem=at(.36,.79)
  for(const [a,b] of [[rear,hub],[rear,seat],[hub,seat],[hub,stem],[seed&16?seat:at(-.122,.52),stem],[stem,at(.51,.34)]])
    props.beam(a,b,.038,.038,tube)
  props.beam(seat,at(-.2,.92),.031,.031,zinc)
  props.axis(p,-.2*dir,.93,z,.22,.059,.139,ink)
  props.beam(stem,at(.32,1),.032,.032,zinc)
  props.axis(p,.32*dir,1,z,.039,.037,.39,zinc)
  for(const d of [-1,1]){
    props.beam(at(.32,1,d*.19),at(.23,1.034,d*.226),.043,.038,ink)
    props.beam(hub,at(-.08+d*.127,.32+d*.064,d*.086),.021,.021,zinc)
    props.axis(p,dir*(-.08+d*.127),.32+d*.064,z+d*.1,.067,.028,.091,ink)
  }
  props.beam(at(-.51,.34,.046),at(-.08,.32,.046),.022,.069,ink)
}
