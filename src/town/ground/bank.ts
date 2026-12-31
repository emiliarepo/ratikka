import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh} from 'three'
import {MeshLambertNodeMaterial,type Node} from 'three/webgpu'
import {attribute,mix,normalWorldGeometry,smoothstep,vec3} from 'three/tsl'
import {random} from '../../core/random.js'
import {rockAt,type Boulder} from './rock/field.js'
import {SIZE,type Tile} from './spatial.js'

type Bank=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'|'h'>&Partial<Pick<Tile,'blocked'|'bedrock'>>
type Point=readonly [number,number,number]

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
  const stones:Boulder[]=[]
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
  // Sample a three-metre grid. Require both a low natural surface and
  // open water. Leave bathing beaches, quays and paved edges clear.
  for(let z=3;z<SIZE-3;z+=3)for(let x=3;x<SIZE-3;x+=3){
    const p=z*stride+x,y=h[p]
    if(y<21||y>152)continue
    const id=kind(x,z)
    // Where the waves washed the granite bare, stones lie as on mapped rock.
    const rock=id===4||rockAt(tile,tile.x+x,tile.z+z)>.5
    if(id<1||id>4||!rock&&y>65)continue
    const dx=h[p-3]<0?-1:h[p+3]<0?1:0
    const dz=h[p-3*stride]<0?-1:h[p+3*stride]<0?1:0
    if(!dx&&!dz)continue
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
      const r=.4+next()*.78,ox=u+dx*.78,oz=v+dz*.78
      stones.push([ox,y*.004,oz,r,next()])
      for(let j=0;j<3;j++){
        const along=next()*2.6-1.3
        stones.push([ox+dz*along+dx*next(),.12,oz-dx*along+dz*next(),r*(.26+next()*.42),next()])
      }
    }else if(Math.sin(u*.19+v*.17)+Math.sin(v*.41-u*.1)>-.3){
      for(let i=0;i<4;i++)reeds(u+dx*(.4+next()*1.7)+next()-.5,v+dz*(.4+next()*1.7)+next()-.5,next)
    }
  }
  if(!positions.length)return stones.length?{stones,reeds:null}:null
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('bank',new Float32BufferAttribute(colours,3))
  geometry.computeVertexNormals()
  const material=new MeshLambertNodeMaterial()
  const tint=attribute<'vec3'>('bank','vec3')
  const cover=smoothstep(.22,.88,normalWorldGeometry.y).mul(snow)
  const dry=mix(tint,tint.mul(vec3(1.47,.78,.72)),autumn)
  material.colorNode=mix(dry,vec3(.78,.82,.86),cover)
  material.side=DoubleSide
  const mesh=new Mesh(geometry,material)
  mesh.receiveShadow=true
  mesh.name='Reeds'
  return {stones,reeds:mesh}
}
