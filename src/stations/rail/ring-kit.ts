import type {Group,MeshLambertMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {cameraPosition,materialEmissive,normalize,positionWorld,vec3} from 'three/tsl'
import {contactShade,dress,painted} from '../../render/dress.js'
import type {Work} from '../../core/works.js'
import {Batch,paint,xyz,type LinePose} from '../../render/mesh.js'
import {rockFinish} from '../metro/finnoo/rock.js'
import {adverts} from '../parts/adverts/index.js'
import {CAST,PIERCED,Sheets,castConcrete,chips,granite,piercedMetal} from './lentoasema-finish.js'
import type {PrintSheet} from './print-sheet.js'
import {slabs} from './slabs.js'
import type {StationBatch} from './station-batch.js'

/** Polished stone throws back the pale ceiling at a low angle. */
export function polish<M extends MeshLambertMaterial>(material:M,strength=.6){
  const facing=normalize(positionWorld.sub(cameraPosition)).y.abs().min(1).oneMinus()
  return dress(material,{colorNode:painted,emissiveNode:(materialEmissive as unknown as Node<'vec3'>).add(vec3(.5,.49,.46).mul(facing.pow(5).mul(strength).add(.02)))})
}
/** Metres that one repeat of the stone chips covers. */
const CHIPS=1.6
/** Metres that one repeat of the tiles of the street hall covers. */
const TILES=4.8
/** What the deep hall of a station on the Ring Rail Line and its ways out share: one mesh and one picture for each
 * kind of surface. `title` names them, and `sheet` holds all that is printed there. */
export function* ringKit<N extends string>(title:string,sheet:PrintSheet<N>){
  const own:{dispose():void}[]=[]
  const keep=<T extends {dispose():void}>(o:T)=>{own.push(o);return o}
  const pictured=(map:Texture)=>keep(paint({map:keep(map)}))
  const rock:Texture=keep(yield* rockFinish())
  yield
  const cast=new Sheets(...CAST),pierced=new Sheets(...PIERCED),rough=new Sheets(4.2,2.1),floor=new Sheets(CHIPS,CHIPS),tiles=new Sheets(TILES,TILES),print=new Sheets()
  const seats=new Sheets(),shade=new Batch()
  const posters=adverts(p=>p,'4')
  const polished=polish(pictured(chips()))
  const prints=keep(sheet.material())
  if(prints.map)keep(prints.map)
  const concrete=castConcrete(),holes=piercedMetal()
  const surfaces=[[cast,pictured(concrete),'betoni'],[pierced,pictured(holes),'reikälevyt'],
    [rough,keep(paint({map:rock})),'käytävien kallio'],[floor,polished,'lattiat'],[tiles,pictured(slabs('#6d6c69',(i,j)=>158+(i*7+j*5)%6*4,false,4)),'laatat'],[print,prints,'opasteet']] as const
  let takeDown:(()=>void)|undefined
  return {seats,shade,cast,pierced,rough,floor,tiles,print,rock,concrete,holes,posters,printed:sheet.printed,
    /** An upright print. `way` tells whether its front looks back along the line or on along it. */
    facing(name:N,p:LinePose,s:number,r:number,h:number,w:number,tall:number,way:-1|1,light=1){
      const d=-way*w/2
      print.sheet([xyz(p,r-d,h-tall/2,s),xyz(p,r+d,h-tall/2,s),xyz(p,r+d,h+tall/2,s),xyz(p,r-d,h+tall/2,s)],sheet.printed(name),0xffffff,[light,light,light,light])
    },
    /** A sign in a black case, with a picture on each side. */
    sign(m:StationBatch,p:LinePose,s:number,r:number,h:number,w:number,tall:number,front:N,back:N){
      m.axis(p,r,h,s,w+.06,tall+.06,.12,0x17191a)
      this.facing(front,p,s-.066,r,h,w,tall,-1,1.25)
      this.facing(back,p,s+.066,r,h,w,tall,1,1.25)
    },
    *hang(root:Group):Work<void>{
      for(const [sheets,material,name] of surfaces)yield* sheets.hang(root,material,title+' '+name)
      if(seats.p.length){
        yield* seats.hang(root,polish(pictured(granite()),.16),title+' istuinkivet')
        shade.add(root,keep(contactShade()),title+' istuinkivien varjot')
      }
      const steps=posters.finishing(root)
      for(;;){
        const step=steps.next()
        if(step.done){takeDown=step.value;break}
        yield
      }
    },
    dispose(){
      takeDown?.()
      for(const o of own)o.dispose()
    }
  }
}
export type RingKit<N extends string=string>=ReturnType<typeof ringKit<N>> extends Generator<unknown,infer T,void>?T:never
