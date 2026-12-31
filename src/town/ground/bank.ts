import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh} from 'three'
import {MeshLambertNodeMaterial,type Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cos,distance,fract,mix,normalWorldGeometry,positionGeometry,sin,smoothstep,step,time,transformNormalToView,varyingProperty,vec2,vec3} from 'three/tsl'
import {random} from '../../core/random.js'
import {initialLevel} from '../../render/levels.js'
import {blow,wind,yields} from '../../render/wind.js'
import {rockAt,type Boulder} from './rock/field.js'
import {SIZE,type Tile} from './spatial.js'

type Bank=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'|'h'>&Partial<Pick<Tile,'blocked'|'bedrock'>>
type Point=readonly [number,number,number]

/** Reeds in the wind. They are green with brown plumes in summer and yellow brown in October. In winter they stand dead and straw yellow, and half of them are broken. */
function stalkMaterial(snow:Node<'float'>,autumn:Node<'float'>){
  const material=new MeshLambertNodeMaterial(),root=attribute<'vec3'>('reedRoot','vec3'),stalk=attribute<'vec3'>('reedStalk','vec3')
  const up=varyingProperty('float','reedUp'),cold=snow.clamp(0,1)
  material.positionNode=Fn(()=>{
    const p=positionGeometry.toVar(),place=root.xy.toVar() as unknown as Node<'vec2'>,share=p.y.max(0).div(root.z).toVar(),lot=stalk.y
    up.assign(p.y)
    // A stalk is never thinner than a point of the picture, or a bed would glitter from afar.
    p.xz.addAssign(attribute<'vec2'>('reedSide','vec2').mul(distance(cameraPosition.xz,place).mul(.075).max(1)))
    const shake=sin(time.mul(lot.mul(1.7).add(2.1)).add(lot.mul(70))).mul(.22).add(.9)
    const broken=step(.5,fract(lot.mul(37.7))).mul(cold).toVar(),turn=lot.mul(251),fall=vec2(cos(turn),sin(turn))
    p.xz.addAssign(wind.way.mul(yields(blow(place)).mul(shake).mul(.62).add(.09)).mul(share.mul(share)).mul(root.z).mul(broken.oneMinus()))
    p.xz.addAssign(fall.mul(share.mul(root.z).mul(broken.mul(.72).add(.07))))
    p.y.mulAssign(broken.mul(fract(lot.mul(91.3)).mul(.35).add(.3)).oneMinus())
    return p
  })()
  const green=mix(vec3(.105,.15,.034),vec3(.2,.215,.07),fract(stalk.y.mul(13.7))),stem=mix(mix(green,vec3(.34,.225,.08),autumn),vec3(.4,.305,.165),cold)
  const plume=mix(mix(vec3(.125,.088,.055),vec3(.2,.135,.085),autumn),vec3(.33,.26,.18),cold)
  // The foot of a bed is dark, and in winter it stands in snow.
  const lit=mix(stem,plume,stalk.x).mul(stalk.z).mul(smoothstep(-.1,1.3,up).mul(.75).add(.25))
  material.colorNode=mix(lit,vec3(.78,.82,.86),smoothstep(.52,.22,up.add(stalk.y.mul(.2))).mul(cold))
  // Seen from either side it takes the light of the open sky.
  material.normalNode=transformNormalToView(vec3(0,1,0))
  material.side=DoubleSide
  return material
}

/** Loose granite on exposed rock and reed beds in sheltered pockets.
 * Only their submerged toes extend beyond the surveyed waterline. */
export function waterline(tile:Bank,snow:Node<'float'>,autumn:Node<'float'>){
  const {h,dim,factor,ground,blocked}=tile,stride=SIZE+1
  const positions:number[]=[],colours:number[]=[]
  const kind=(x:number,z:number)=>ground[(z*factor+1)*dim+x*factor+1]
  function vertex(p:Point,colour:Point,light:number){
    positions.push(...p)
    colours.push(colour[0]*light,colour[1]*light,colour[2]*light)
  }
  const stones:Boulder[]=[],fine=initialLevel.passes===3
  function reeds(x:number,z:number,next:()=>number){
    const tall=.84+next()*.93
    for(let i=0;i<23;i++){
      const a=next()*Math.PI*2,r=next()*1.34
      const u=x+Math.sin(a)*r,v=z+Math.cos(a)*r
      const w=.047+next()*.08,dx=Math.sin(a)*w,dz=Math.cos(a)*w
      const tip=tall*(.81+next()*.51)-r*.21
      const straw=next(),colour:Point=[.15+straw*.21,.22+straw*.11,.042+straw*.049]
      vertex([u-dx,-.12,v-dz],colour,.2)
      vertex([u+dx,-.12,v+dz],colour,.2)
      vertex([u+.24+dx*3,tip,v+.11+dz*3],colour,1.52)
    }
  }
  // On Ultra a bed is some hundred thin stalks a site. The sites overlap, so the bed has no clumps, and it thins out into the water.
  const roots:number[]=[],sides:number[]=[],stalks:number[]=[]
  function stand(u:number,v:number,dx:number,dz:number,next:()=>number){
    const high=1.75+.55*Math.sin(u*.13+v*.21)
    for(let i=0;i<200;i++){
      const out=next()**1.5*5.6-.7,along=(next()-.5)*4.6,x=u+dx*out+(dx?0:along),z=v+dz*out+(dz&&dx?along:dz?0:along)
      const tall=Math.max(1,high*(.8+next()*.4)-Math.max(0,out-2.6)*.22),a=next()*Math.PI,c=Math.cos(a),s=Math.sin(a),lot=next(),shade=.72+next()*.5
      const point=(y:number,wide:number,far:number,plume:number)=>{
        positions.push(x+c*far,y,z+s*far)
        roots.push(x,z,tall)
        sides.push(c*wide,s*wide)
        stalks.push(plume,lot,shade)
      }
      point(-.15,-.0075,0,0);point(-.15,.0075,0,0);point(tall,.0045,0,0)
      point(-.15,-.0075,0,0);point(tall,.0045,0,0);point(tall,-.0045,0,0)
      if(next()<.42){
        // The plume hangs to one side of its stalk.
        const long=.17+next()*.15,y=tall-long*.6
        point(y,-.007,0,1);point(y+long*.55,.027,.03,1);point(y+long*1.5,0,.085,1)
      }
      if(next()<.6){
        const from=tall*(.3+next()*.4),far=.2+next()*.22,turn=next()<.5?-1:1
        point(from,-.007,0,0);point(from+.03,.007,0,0);point(from+.2+next()*.2,0,far*1.2*turn,0)
      }
    }
  }
  // Sample a three-metre grid. Require both a low natural surface and
  // open water. Leave bathing beaches, quays and paved edges clear.
  for(let z=3;z<SIZE-3;z+=3)for(let x=3;x<SIZE-3;x+=3){
    const p=z*stride+x,y=h[p]
    if(y<21||y>152)continue
    const id=kind(x,z)
    // Where the waves washed the granite bare, stones lie as on mapped rock.
    const rock=id===4||rockAt(tile,tile.x+x,tile.z+z)>.5
    const laid=fine&&rock&&(id<1||id>4)&&id!==5
    if(!laid&&(id<1||id>4||!rock&&y>(fine?110:65)))continue
    const dx=h[p-3]<0?-1:h[p+3]<0?1:0
    const dz=h[p-3*stride]<0?-1:h[p+3*stride]<0?1:0
    if(!dx&&!dz)continue
    if(laid){
      // Loose blocks lie along the foot of a bank below paving.
      const lot=random(Math.imul(tile.x+x,374761393)^Math.imul(tile.z+z,668265263))
      if(!blocked||!(blocked[p>>3]&1<<(p&7)))for(let j=0;j<5;j++){
        const out=1.1+lot()*1.9,along=(lot()-.5)*3.4,r=.28+lot()**2*.6
        stones.push([tile.x+x+dx*out+(dx?0:along),.5-out*.17,tile.z+z+dz*out+(dx?along:0),r,lot()])
      }
      continue
    }
    let clear=true
    for(let b=-2;b<=2&&clear;b++)for(let a=-2;a<=2;a++){
      const q=p+a+b*stride
      // The stones of a narrow bank lie right beside its path, but never on it.
      if(kind(x+a,z+b)>=5&&h[q]>20&&(!rock||id===4||Math.abs(a)+Math.abs(b)<2)||blocked&&(blocked[q>>3]&1<<(q&7))){clear=false;break}
    }
    if(!clear)continue
    const u=tile.x+x,v=tile.z+z,next=random(Math.imul(u,374761393)^Math.imul(v,668265263))
    if(rock){
      // Tuck a group of loose stones into the flooded side of the
      // bank. Use the same granite as the exposed face behind them.
      if(next()<.42)continue
      const r=.4+next()*.78+(next()<.16?.7:0),ox=u+dx*.78,oz=v+dz*.78
      stones.push([ox,y*.004,oz,r,next()])
      for(let j=0;j<3;j++){
        const along=next()*2.6-1.3
        stones.push([ox+dz*along+dx*next(),.12,oz-dx*along+dz*next(),r*(.26+next()*.42),next()])
      }
    }else if(Math.sin(u*.19+v*.17)+Math.sin(v*.41-u*.1)>(fine?-.9:-.3)){
      if(fine){
        stand(u,v,dx,dz,next)
        continue
      }
      for(let i=0;i<4;i++)reeds(u+dx*(.4+next()*1.7)+next()-.5,v+dz*(.4+next()*1.7)+next()-.5,next)
    }
  }
  if(!positions.length)return stones.length?{stones,reeds:null}:null
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  if(fine){
    geometry.setAttribute('reedRoot',new Float32BufferAttribute(roots,3))
    geometry.setAttribute('reedSide',new Float32BufferAttribute(sides,2))
    geometry.setAttribute('reedStalk',new Float32BufferAttribute(stalks,3))
    geometry.setAttribute('normal',new Float32BufferAttribute(positions.map((_,i)=>i%3===1?1:0),3))
    const mesh=new Mesh(geometry,stalkMaterial(snow,autumn))
    mesh.receiveShadow=true
    mesh.name='Reeds'
    return {stones,reeds:mesh}
  }
  geometry.setAttribute('bank',new Float32BufferAttribute(colours,3))
  geometry.computeVertexNormals()
  const material=new MeshLambertNodeMaterial()
  const tint=attribute<'vec3'>('bank','vec3')
  const cover=smoothstep(.22,.88,normalWorldGeometry.y).mul(snow)
  const dry=mix(tint,vec3(.36,.235,.085).mul(tint.g.mul(2).add(.3)),autumn)
  // Reeds stand dead and straw yellow above the ice until the spring.
  material.colorNode=mix(mix(dry,vec3(.33,.262,.15).mul(tint.g.mul(1.9).add(.35)),snow.min(1)),vec3(.78,.82,.86),cover)
  material.side=DoubleSide
  const mesh=new Mesh(geometry,material)
  mesh.receiveShadow=true
  mesh.name='Reeds'
  return {stones,reeds:mesh}
}
