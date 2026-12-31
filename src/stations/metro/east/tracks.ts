import {Float32BufferAttribute,Group} from 'three'
import {lampLit} from '../../../render/lamplight.js'
import {Batch,type LinePose} from '../../../render/mesh.js'
import type {Node} from 'three/webgpu'
import {abs,attribute,float,mix,normalView,normalize,positionWorld,round,smoothstep,texture,varying,vec3} from 'three/tsl'
import {ink,raised} from '../../../render/dress.js'
import {initialLevel} from '../../../render/levels.js'
import {ballast} from '../../../render/gpu/ballast.js'
import type {DeckUniforms} from '../../../town/bridges/finish.js'
import {rail,trackFace,type TrackSection} from '../../../town/bridges/metro/rail.js'
import {alignment,type Direction} from '../../tunnel/alignment.js'
import type {Station} from '../../parts/platforms/frame.js'
import {eastRailDrawPlan} from './track-bounds.js'
import {createItisWestApproach} from '../itakeskus/west-approach.js'

function openTrack({grains,rain,snow}:DeckUniforms){
  const mat=lampLit({vertexColors:false})
  const section=varying(attribute<'vec2'>('trackSection','vec2'))
  const offset=abs(section.x),face=round(section.y)
  const bed=face.equal(trackFace.ballast),tie=face.equal(trackFace.sleeper),steel=face.equal(trackFace.crown)
  const p=positionWorld.xz,noise=texture(grains.value)
  const grain=(scale:number)=>(noise.sample(p.mul(scale)) as unknown as Node<'vec4'>).r.sub(.5)
  const grit=grain(.18),patch=grain(.009)
  // The passing wheels scour two channels. Keep a dark fastening line
  // even where wind has covered the ties and banked up the shoulders.
  const railGap=abs(offset.sub(.76))
  const clear=smoothstep(.06,.32,railGap.add(patch.mul(.11)))
  const bank=smoothstep(.9,1.55,offset)
  const cover=bed.select(clear.mul(.62).add(.29).add(bank.mul(.08)),
    tie.select(clear.mul(.58).add(.19),face.equal(trackFace.guard).select(.9,0))).mul(snow)
  const wet=rain.mul(snow.oneMinus())
  const stone=grit.mul(1.35).add(patch.mul(.48)).add(.95)
  const concrete=grit.mul(.42).add(patch.mul(.26)).add(1)
  const mineral=bed.or(tie)
  const shade=clear.mul(.44).add(.56).mul(bank.mul(.28).add(1))
  const stones=initialLevel.passes===3?ballast(p,offset):undefined
  const matter=stones?bed.select(stones.colour.mul(.8),tie.select(stones.sleeper.mul(.62),face.equal(trackFace.guard).select(ink.mul(vec3(.42,.27,.1)),ink))):ink
  const pigment=matter.mul(mineral.select((stones?float(1).add(patch.mul(.5)):bed.select(stone,concrete)).mul(shade).mul(wet.mul(-.44).add(1)),1))
  mat.colorNode=mix(pigment,vec3(.73,.79,.86).mul(grit.mul(.14).add(patch.mul(.16)).add(1)),cover)
  mat.roughnessNode=mix(steel.select(.24,bed.select(.94,.77)).sub(wet.mul(steel.select(.1,.32))),.92,cover)
  mat.normalNode=stones?normalize(mix(bed.select(stones.normal,normalView),normalView,cover)):raised(grit.mul(bed.select(.018,tie.select(.003,0))).mul(cover.oneMinus()))
  return mat
}

/** Under a roof the bed lies in the light of the platform, brown from the brakes of forty years. */
function roofedTrack(){
  const mat=lampLit({vertexColors:false}),section=varying(attribute<'vec2'>('trackSection','vec2'))
  const face=round(section.y),bed=face.equal(trackFace.ballast),tie=face.equal(trackFace.sleeper)
  const stones=ballast(positionWorld.xz,abs(section.x))
  const paint=bed.select(stones.colour,tie.select(stones.sleeper,ink)).toVar()
  mat.colorNode=paint
  mat.emissiveNode=paint.mul(vec3(.62,.57,.49))
  mat.roughnessNode=face.equal(trackFace.crown).select(.24,.95)
  mat.normalNode=bed.select(stones.normal,normalView)
  return mat
}

/** Geometry for only the new common passenger track. No terrain cutting,
 * bridge structure or fictional route through the hidden fitted tails. */
export function createEastTracks(directions:readonly Direction[],stations:readonly Station[],high:boolean,formationView=false,weather?:DeckUniforms){
  const group=new Group(),material=lampLit()
  const open=weather?openTrack(weather):material
  const roofed=weather&&initialLevel.passes===3?roofedTrack():material
  group.name='Eastern Metro running rails'
  function chunk(dir:Direction,start:number,end:number,bridge:boolean,covered:boolean){
    const finish=covered?roofed:open
    const section:TrackSection|undefined=finish===material?undefined:{bed:[],ties:[]}
    const map=alignment(dir,stations),main=new Batch(),detail=new Batch()
    const pose=(s:number):LinePose=>{
      const p=map.pose(s),a=map.pose(s-.5),b=map.pose(s+.5)
      const dx=b.x-a.x,dz=b.z-a.z,u=Math.hypot(dx,dz)
      if(u<.001)throw Error('Missing native tangent under eastern railway')
      return {...p,tx:dx/u,tz:dz/u}
    }
    const rows=[start,...dir.points.filter(p=>start<p[0]&&p[0]<end).map(p=>p[0]),end]
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      // Same 1,524 mm running gauge and concrete sleeper strip as the
      // existing eastbound metro. Never manufacture a cut to hide a joint.
      rail(main,detail,pose(a),pose(b),1,bridge?'bridge':'bank',a-(dir.underpass?.[dir.id]??0),b-a,section)
    }
    const bed=main.add(group,finish,'Metro rails · '+dir.id,true)!
    const ties=detail.add(group,finish,'Metro sleepers · '+dir.id)
    if(section){
      bed.geometry.setAttribute('trackSection',new Float32BufferAttribute(section.bed,2))
      if(ties)ties.geometry.setAttribute('trackSection',new Float32BufferAttribute(section.ties,2))
    }
    return {bed,ties,dispose(){
      bed.removeFromParent();bed.userData.dispose()
      if(ties){ties.removeFromParent();ties.userData.dispose()}
    }}
  }
  const chunks=eastRailDrawPlan(directions).map(({d,a,b,s})=>{
    const centre=alignment(d,stations).pose((a+b)/2)
    return {centre,radius:(b-a)/2,model:undefined as ReturnType<typeof chunk>|undefined,
      build:()=>chunk(d,a,b,s.kind==='bridge',s.kind==='covered')}
  })
  const itis=createItisWestApproach(directions,stations,material,formationView)
  group.add(itis.group)
  const result={group,lamps:itis.lamps,westFormation:itis.ground,update({x,y,z}:{x:number;y:number;z:number}){
    itis.update({x,y,z})
    // Prepare one stretch ahead of sight each frame. A jump straight to
    // the line still gets every visible stretch on its first frame.
    let prepared=false
    for(const row of chunks){
      const {centre,radius}=row
      const d=Math.hypot(x-centre.x,z-centre.z)
      const near=Math.abs(y-centre.y)<37
      if(d>1050+radius){
        row.model?.dispose()
        row.model=undefined
        continue
      }
      const visible=near&&d<650+radius
      if(!row.model){
        if(!visible){
          if(prepared||d>=850+radius)continue
          prepared=true
        }
        row.model=row.build()
      }
      const {bed,ties}=row.model
      bed.visible=visible
      bed.castShadow=high&&near&&d<150+radius
      if(ties)ties.visible=near&&d<(high?285:178)+radius
    }
  },dispose(){
    group.removeFromParent()
    for(const row of chunks)row.model?.dispose()
    itis.dispose();material.dispose();if(open!==material)open.dispose();if(roofed!==material)roofed.dispose();group.clear()
  }}
  return result
}
