import {Color,DataTexture,InstancedBufferAttribute,InstancedMesh,LinearFilter,LinearMipmapLinearFilter,Object3D,PlaneGeometry,RGFormat,type Vector3} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {attribute,texture,uv,vec2,vec3} from 'three/tsl'
import {xyz} from '../../../render/mesh.js'
import type {Lamp} from '../../../render/optics/lamps.js'
import {HEIGHT,LENS,SIDE,facing} from './posts.js'
import type {Head,TramHead} from './roadside.js'

// The glass that is lit. Everything else about a signal belongs to the street and stands still.
const COLUMNS=3,ROWS=2,CELL=128
const symbols=['disc','S','bar','arrow','stands','walks'] as const
type Symbol=(typeof symbols)[number]
/** The distance to a line between two places, all in shares of the lens. */
function stroke(x:number,y:number,[ax,ay,bx,by]:readonly [number,number,number,number]){
  const u=bx-ax,v=by-ay,t=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v)/(u*u+v*v)))
  return Math.hypot(x-ax-t*u,y-ay-t*v)
}
const figure={
  stands:[[0,.25,0,-.06],[-.055,-.1,-.06,-.72],[.055,-.1,.06,-.72],[-.19,.24,-.21,-.16],[.19,.24,.21,-.16]],
  walks:[[.02,.25,-.02,-.06],[-.02,-.1,.2,-.4],[.2,-.4,.2,-.72],[-.03,-.1,-.14,-.42],[-.14,-.42,-.34,-.68],[.05,.24,.27,.02],[-.02,.24,-.24,0]],
} as const
/** Whether a place on the lens is lit. Trams have the signs of Traficom 12-5, which are 210 mm wide. */
const lit:Record<Symbol,(x:number,y:number)=>boolean>={
  disc:(x,y)=>Math.hypot(x,y)<.94,
  S(x,y){
    const u=x*105,v=y*105,d=Math.hypot(u,Math.abs(v)-36)
    return d>=23.5&&d<=48.5&&(Math.abs(v)>=36||u*v<=0)
  },
  bar:(x,y)=>Math.abs(x)<=.71&&Math.abs(y)<=.12,
  arrow(x,y){
    const a=Math.abs(x)*105,v=y*105
    return a<=12.5&&v>=-90&&v<=15||a+v<=91&&a+v>=56&&a-v<=79
  },
  stands:(x,y)=>Math.hypot(x,y-.55)<.15||figure.stands.some((row,i)=>stroke(x,y,row)<(i?i>2?.052:.075:.13)),
  walks:(x,y)=>Math.hypot(x-.03,y-.55)<.15||figure.walks.some((row,i)=>stroke(x,y,row)<(i?i>4?.052:.075:.115)),
}
/** Light in red and the round of the lens in green. The small maps keep thin strokes from vanishing far away. */
function sheet(){
  const width=COLUMNS*CELL,height=ROWS*CELL,pixels=new Uint8Array(width*height*2)
  symbols.forEach((name,n)=>{
    for(let j=0;j<CELL;j++)for(let i=0;i<CELL;i++){
      const x=(i+.5)/CELL*2-1,y=(j+.5)/CELL*2-1,r=Math.hypot(x,y),at=2*(i+n%COLUMNS*CELL+(j+Math.floor(n/COLUMNS)*CELL)*width)
      // Round lenses are brighter in the middle, where the lamp sits.
      pixels[at]=lit[name](x,y)?name==='disc'?Math.round(255*(1-.32*r*r)):255:r<.94?3:0
      pixels[at+1]=r<.97?255:0
    }
  })
  const map=new DataTexture(pixels,width,height,RGFormat)
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}
const red=[1,.055,.025],amber=[1,.42,.02],green=[.05,.95,.42],white=[.95,.97,1]
/** What a head shows, as rows of symbol, colour and the lens that it is on, counted from the middle upwards. */
const looks={
  drive:{stop:[['disc',red,1]],ready:[['disc',red,1],['disc',amber,0]],go:[['disc',green,-1]],slow:[['disc',amber,0]],blink:[]},
  walk:{stop:[['stands',red,1]],go:[['walks',green,-1]],blink:[['walks',green,-1]],ready:[],slow:[]},
  tram:{stop:[['S',white,1]],slow:[['bar',white,0]],go:[['arrow',white,-1]],ready:[],blink:[]},
} as const satisfies Record<string,Record<string,readonly (readonly [Symbol,readonly number[],-1|0|1])[]>>
export type Lit=readonly [head:Head|TramHead,look:keyof (typeof looks)['drive'],kind:keyof typeof looks]

export function createLamps(most=640){
  const quad=new PlaneGeometry(1,1),cells=new InstancedBufferAttribute(new Float32Array(most*2),2),map=sheet()
  quad.setAttribute('cell',cells)
  const material=new MeshBasicNodeMaterial({toneMapped:false,alphaTest:.5})
  const lens=texture(map,uv().add(attribute<'vec2'>('cell','vec2')).div(vec2(COLUMNS,ROWS)))
  material.colorNode=vec3(lens.r)
  material.opacityNode=lens.g
  const mesh=new InstancedMesh(quad,material,most),place=new Object3D(),ink=new Color()
  mesh.name='signal lamps'
  mesh.frustumCulled=false
  mesh.count=0
  mesh.visible=false
  mesh.setColorAt(0,ink)
  const glows:Lamp[]=[]
  function update(rows:Iterable<Lit>,clock:number,night:number,eye:Vector3,mains?:(x:number,z:number)=>number){
    let n=0
    glows.length=0
    for(const [head,look,kind] of rows){
      // About as fast as a heart.
      if(look==='blink'&&clock%1>.5)continue
      if(mains&&mains(head.x,head.z)<.5)continue
      const p=facing(head),walk=kind==='walk',reach='reach' in head?head.reach??0:0
      const side=reach||('shared' in head&&head.shared?-SIDE:0)
      const middle=reach?HEIGHT.arm:HEIGHT[kind],out=(walk?LENS.walkOut:LENS.out)+.004
      for(const [name,[r,g,b],row] of looks[kind][look]){
        if(n>=most)break
        const [x,y,z]=xyz(p,side,middle+row*(walk?LENS.walk:LENS.drive),out),i=symbols.indexOf(name)
        // Behind the glare of a lamp the eye makes it larger than its glass.
        const far=Math.hypot(x-eye.x,y-eye.y,z-eye.z),size=(walk?.185:.21)*(1+.45*Math.min(1,Math.max(0,(far-25)/90)))
        glows.push([x,y,z,0,kind==='walk'?9:22,r,g,b])
        place.position.set(x,y,z)
        place.rotation.y=Math.atan2(p.tx,p.tz)
        place.scale.setScalar(size)
        place.updateMatrix()
        mesh.setMatrixAt(n,place.matrix)
        mesh.setColorAt(n,ink.setRGB(r,g,b).multiplyScalar(2.9-1.6*night))
        cells.setXY(n++,i%COLUMNS,Math.floor(i/COLUMNS))
      }
    }
    mesh.count=n
    mesh.visible=n>0
    mesh.instanceMatrix.needsUpdate=cells.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  return {mesh,glows,update,dispose(){mesh.dispose();quad.dispose();material.dispose();map.dispose()}}
}
