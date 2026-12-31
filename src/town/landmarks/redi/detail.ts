import {hour} from '../hour.js'
import {drawnPicture} from '../../../render/drawn.js'
import * as T from 'three'
import {If,abs,atan,cameraPosition,clamp,cos,diffuseColor,dot,float,floor,fract,fwidth,max,min,mix,normalView,normalWorld,normalize,positionLocal,positionViewDirection,
  positionWorld,reflect,select,smoothstep,step,vec3} from 'three/tsl'
import {dress,onMains} from '../../../render/dress.js'
import {seen} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {spend} from '../../../render/panels.js'
import type {Point} from '../../../render/mesh.js'

export type Kit=ReturnType<typeof detailKit>
export type Wall=ReturnType<Kit['wall']>
export type Label=keyof typeof labels
type Board=[number,number,number,number,number,number,number,Label]

const one=float(1),p=positionLocal
const shapes=(dusk:ReturnType<typeof number>)=>({
  // Use local positions after the instance matrix. Keep the indirect shop and
  // platform light on the architecture, with no scene lights or extra passes.
  bounced:seen(sum=>{
    const seam=smoothstep(.035,.18,fwidth(p.y)).toVar()
    If(p.y.lessThan(10.5),()=>{
      const shop=step(19.55,p.x).mul(step(p.x,23)).mul(step(-68,p.z)).mul(step(p.z,88)).toVar()
      const lobby=step(p.x,-20.56).mul(step(-23.6,p.x)).mul(step(-24,p.z)).mul(step(p.z,-2)).toVar()
      const inside=max(shop.mul(smoothstep(20.1,20.64,p.x)),lobby.mul(smoothstep(21.1,21.64,p.x.negate()))).toVar()
      const wave=cos(p.z.mul(1.47)).mul(.5).add(.5).toVar(),pool=wave.mul(wave).mul(.52).add(.48).toVar()
      const hall=p.z.greaterThan(-23).and(p.z.lessThan(35)).and(p.x.lessThan(19.55)).and(p.x.greaterThan(-23.6))
      const bounce=max(shop,lobby).mul(.2).add(inside.mul(pool.mul(.87).add(.67))).add(select(hall,smoothstep(3,10,p.y).mul(.22).add(.062),0))
      sum.addAssign(diffuseColor.rgb.mul(vec3(1,.72,.42)).mul(bounce).mul(dusk.mul(1.2).add(hour.oneMinus().mul(.32))))
      sum.addAssign(vec3(.11,.062,.025).mul(inside).mul(pool))
    }).ElseIf(p.y.lessThan(18.4).and(p.z.lessThan(-4)).and(p.z.greaterThan(-23)).and(p.x.lessThan(20)),()=>{
      sum.addAssign(diffuseColor.rgb.mul(vec3(.59,.61,.52)).mul(dusk.mul(.81).add(hour.oneMinus().mul(.22))))
    })
    // Fine sheet seams fade with distance.
    If(p.y.greaterThan(10.5).and(p.y.lessThan(25.1)).and(p.x.greaterThan(19)).and(p.x.lessThan(90)).and(p.z.lessThan(-23).or(p.z.greaterThan(35))),()=>{
      const joint=one.sub(smoothstep(.007,.018,abs(fract(p.y.mul(.51)).sub(.5))))
      sum.mulAssign(one.sub(joint.mul(.41).mul(one.sub(seam))))
    })
  }),
  mirrored:seen(sum=>{
    const eye=positionViewDirection,ray=reflect(normalize(positionWorld.sub(cameraPosition)),normalWorld).toVar()
    const rim=one.sub(abs(dot(eye,normalView))).toVar(),azimuth=atan(ray.x,ray.z).mul(6).toVar()
    const roof=fract(floor(azimuth).mul(.73)).mul(.21).add(.05).toVar(),sky=smoothstep(roof.sub(.018),roof.add(.018),ray.y)
    const office=smoothstep(.15,.23,min(fract(azimuth.mul(8)),fract(ray.y.mul(21))))
    const mirror=mix(vec3(.016,.038,.047).add(vec3(.075,.085,.092).mul(office)),vec3(.34,.54,.67),sky)
    sum.assign(sum.mul(.34).add(mirror.mul(one.sub(hour.mul(.94)))))
    diffuseColor.a.assign(clamp(diffuseColor.a.mul(.64).add(rim.mul(rim).mul(.39)),.08,.72))
  })
})

// Repeated sections share one unit mesh per batch. Width goes right as
// seen from outside, depth points outwards. Only solid masses cast shadows.
export function detailKit(group:T.Group,night:ReturnType<typeof number>){
  const matrix=new T.Matrix4(),tint=new T.Color()
  const {bounced,mirrored}=shapes(night),trim=new T.MeshStandardMaterial({roughness:.67})
  const lit=onMains(new T.MeshBasicMaterial({toneMapped:false}))
  const glass=new T.MeshPhongMaterial({transparent:true,opacity:.31,depthWrite:false,
    side:T.DoubleSide,specular:0x9ebdce,shininess:64})
  glass.forceSinglePass=true
  steady(dress(trim,{},bounced))
  // Its opacity follows the night too.
  steady(dress(glass,{},mirrored),night)
  const windows:number[]=[],lamps:number[]=[],boards:Board[]=[]
  const parts:number[]=[]
  function part(x:number,y:number,z:number,w:number,h:number,d:number,color:number,dx=1,dz=0,list=parts){
    matrix.set(dx*w,0,-dz*d,x, 0,h,0,y, dz*w,0,dx*d,z, 0,0,0,1)
    list.push(...matrix.elements,...tint.set(color).toArray())
  }
  // Ribs, pergola rails and sloping panes share the existing trim and glass draws.
  const along=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3()
  function beam([x,y,z]:Point,[a,h,b]:Point,w:number,d:number,color:number){
    along.set(a-x,h-y,b-z)
    const length=along.length()
    if(length<.001)return
    across.set(z-b,0,a-x)
    if(across.lengthSq()<1e-8)across.set(0,0,1)
    across.setLength(w)
    up.crossVectors(across,along).setLength(d)
    matrix.makeBasis(along,up,across).setPosition((x+a)/2,(y+h)/2,(z+b)/2)
    parts.push(...matrix.elements,...tint.set(color).toArray())
  }
  function sheet([x,y,z]:Point,[a,h,b]:Point,length:number,color:number){
    const inv=1/Math.hypot(h-y,b-z)
    matrix.set(length,a-x,0,(x+a+length)/2, 0,h-y,(z-b)*inv,(y+h)/2, 0,b-z,(h-y)*inv,(z+b)/2, 0,0,0,1)
    windows.push(...matrix.elements,...tint.set(color).toArray())
  }
  type Profile='closed'|'openEnds'|'wall'
  function instances(data:number[],material:T.Material,name:string,range:number,profile:Profile='closed'){
    const open=profile==='openEnds'
    // A pane needs one two-sided sheet. Strip lights show the face and the
    // underside. The canopy's long hollow sections meet at their open ends.
    const unit=material===glass?new T.PlaneGeometry():new T.BoxGeometry()
    const index=unit.getIndex()
    if(index&&(material===lit||profile!=='closed')){
      const faces=Array.from(index.array)
      // Wall trim is backed by the facade. Its local -Z face would sit on the glazing.
      unit.setIndex(profile==='wall'?faces.slice(0,30):open?faces.slice(12):faces.slice(18,30))
      unit.clearGroups()
    }
    const mesh=new T.InstancedMesh(unit,material,data.length/19)
    // Keep fine sections at the tail. Changing the instance count sheds
    // shelves, ties and fine trim without another draw or buffer upload.
    const tiers:number[][]=[[],[],[]]
    for(let i=0;i<data.length;i+=19){
      const len=(k:number)=>Math.hypot(data[k],data[k+1],data[k+2])
      const w=len(i),h=len(i+4),d=len(i+8)
      const longest=Math.max(w,h,d),area=w*h+w*d+h*d
      if(open&&h>w){
        // Keep the open axis along tall columns as well as long rafters.
        for(let j=0;j<3;j++){
          const a=data[i+j]
          data[i+j]=data[i+4+j]
          data[i+4+j]=-a
        }
      }
      const tier=material!==trim||area>4||longest>11?0:longest>=2.1&&area>.49?1:2
      tiers[tier].push(i)
    }
    let count=0
    mesh.userData.counts=tiers.map(tier=>{
      for(const i of tier){
        mesh.setMatrixAt(count,matrix.fromArray(data,i))
        mesh.setColorAt(count++,tint.fromArray(data,i+16))
      }
      return count
    })
    mesh.name=name
    mesh.userData.range=range
    mesh.receiveShadow=material===trim
    group.add(mesh)
    spend(data)
    return mesh
  }
  // Coordinates use bottom and top levels in N2000. Offset is the outer face.
  function wall(x:number,z:number,dx:number,dz:number){
    const section=(list:number[])=>(u:number,w:number,lo:number,hi:number,out:number,d:number,color:number)=>{
      part(x+dx*u-dz*(out-d/2),(lo+hi)/2,z+dz*u+dx*(out-d/2),w,hi-lo,d,color,dx,dz,list)
    }
    const panel=section(parts),lamp=section(lamps),pane=section(windows)
    function label(u:number,w:number,lo:number,hi:number,out:number,key:Label){
      panel(u,w+.08,lo-.04,hi+.04,out,.12,0x212933)
      boards.push([x+dx*u-dz*(out+.008),z+dz*u+dx*(out+.008),dx,dz,w,lo,hi,key])
    }
    return {panel,lamp,pane,label,x,z,dx,dz}
  }
  function flush(name:string,range:number,profile:Profile='closed'){return instances(parts,trim,name,range,profile)}
  function finish(){
    instances(windows,glass,'Lasiseinät',420)
    instances(lamps,lit,'Valonauhat',560)
    const signs=signMesh(boards)
    signs.userData.range=600
    group.add(signs)
    return {
      update(){
        lit.color.setScalar(.87+.13*night.value)
        glass.opacity=.36-.16*night.value
      },
      dispose(){
        trim.dispose();lit.dispose();glass.dispose()
        signs.material.map?.dispose()
        signs.material.dispose()
      }
    }
  }
  return {wall,part,beam,sheet,flush,finish}
}

// One local typographic atlas, no network fonts or photographic materials.
// Collision and survey tests also construct the geometry without a DOM.
const labels={
  station:['Kalasatama   Fiskehamnen','#df3924','#fff'],
  metro:['M','#eb341f','#fff'],
  entry:['M   Kalasatama   Fiskehamnen','#df3924','#fff'],
  east:['1   Itäkeskus  →','#183354','#fff'],
  west:['2   Tapiola  →','#183354','#fff'],
  exit:['↗   Ulos  Ut   •   REDI','#222a30','#ffe289'],
  pharmacy:['✚  APTEEKKI','#164d40','#a1ffc3'],
  sport:['STADIUM   •   JYSK','#22374a','#fff'],
  grocery:['K–SUPERMARKET','#26364b','#ffb54d'],
  fashion:['H&M','#412627','#ff6b52'],
  shop:['NORMAL     •     Clas Ohlson','#273f43','#d4fff5'],
  cafe:['KAHVILA','#412d28','#ffe2ad'],
  directory:['RAVINTOLAT    ↗    2','#2e3536','#fff0d6'],
  street:['Hermannin rantatie','#1e3342','#fff'],
  bistro:['BISTRO','#523027','#ffd29a'],
  info:['ⓘ   Infopiste    •    Information','#152e36','#ffffff']
}
function signMesh(boards:Board[]){
  const names=Object.keys(labels)
  let map=null
  if(typeof document!=='undefined'){
    map=drawnPicture(1024,512,ctx=>{
      for(const [i,[text,bg,fg]] of Object.values(labels).entries()){
        const x=i%2*512,y=Math.floor(i/2)*64
        ctx.fillStyle=bg;ctx.fillRect(x,y,512,64)
        ctx.save()
        ctx.translate(x+256,y+33)
        ctx.font='bold 56px Arial, sans-serif'
        ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.scale((text==='M'?385:462)/ctx.measureText(text).width,text==='M'?1.24:1)
        ctx.fillStyle=fg;ctx.fillText(text,0,0)
        ctx.restore()
      }
    })
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
  }
  const pos:number[]=[],uv:number[]=[],idx:number[]=[]
  for(const [x,z,dx,dz,w,lo,hi,key] of boards){
    const i=names.indexOf(key),k=pos.length/3
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(x+dx*w*(a-.5),b?hi:lo,z+dz*w*(a-.5))
      uv.push(((i%2)*512+3+506*a)/1024,1-(Math.floor(i/2)*64+61-58*b)/512)
    }
    idx.push(k,k+1,k+2,k,k+2,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const mesh=new T.Mesh(g,onMains(new T.MeshBasicMaterial({map,toneMapped:false})))
  mesh.name='Kalasatama – Fiskehamnen'
  return mesh
}
