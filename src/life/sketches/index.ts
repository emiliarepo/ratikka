import {Group,type Matrix4} from 'three'
import type {Antic} from '../../audio/index.js'
import type {Ground} from '../../town/ground/spatial.js'
import {clamp,mod} from '../../core/route.js'
import {isGateOpen,type GateContext} from '../encounters/choreography.js'
import {pickMoment,visitChoice} from '../encounters/kamppi.js'
import type {StreetPerson} from '../people/index.js'
import {batches,transform} from '../people/kit.js'
import type {Lamp} from '../../render/optics/lamps.js'
import {streetLight} from '../../render/lamplight.js'
import {scenes} from './scenes.js'
import type {Play,Scene} from './staging.js'

type Point={x:number;y:number;z:number}
type Surfaces=Pick<Ground,'surface'>
export interface Moment extends GateContext {
  stories?:import('../stories.js').Stories
  clock:number
  /** The player on foot. */
  walker?:Point|null
  /** Everyone else on the street, last frame. */
  people?:readonly Pick<StreetPerson,'id'|'x'|'y'|'z'>[]
  /** Where the camera looks. */
  forward?:{x:number;z:number}
  crowd?:0|1|2
}
interface Run {scene:Scene;play:Play;pool:ReturnType<typeof batches>;t:number;said:Set<string>;base:Matrix4;y:number}

const SEEN=96,KEPT=104,START=32,FIRST=71000000
const nobody:readonly StreetPerson[]=[]
const open=new Set(['granite','setts','ground','gravel','meadow','pavement','asphalt pavement','concrete','sand','garden','shrub','soil'])

/** Level, dry ground without walls, rails or platforms across the whole scene. */
export function fits(scene:Scene,ground:Surfaces){
  const middle=ground.surface(scene.x,scene.z,scene.y)
  if(middle.missing||middle.blocked||!open.has(middle.kind)||Math.abs(middle.y-scene.y)>1.2)return
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,r=i%2?scene.room:scene.room*.5
    const p=ground.surface(scene.x+r*Math.cos(a),scene.z+r*Math.sin(a),middle.y)
    if(p.blocked||!open.has(p.kind)||Math.abs(p.y-middle.y)>.8)return
  }
  return middle.y
}

/**
 * Street scenes with a beginning and an ending. The cast joins the ordinary
 * street people. Props live only while a scene does.
 */
export function createScenes(ground:Surfaces,sound?:{antic(kind:Antic,seconds?:number):void},visitSeed=1+Math.floor(Math.random()*1e9)){
  const group=new Group(),stock=new Group(),lamps:Lamp[]=[]
  group.name='Kohtaukset'
  stock.name='Props of the scenes'
  stock.visible=false
  const props=batches(stock,undefined,streetLight())
  for(const material of Object.keys(props.materials))props.part(1,({box})=>{box(undefined,0,0,0,1,1,1)},material as keyof typeof props.materials)
  let run:Run|undefined,arrivals=0,last=NaN,looked=NaN,was:Point|undefined,wanted:string|undefined,waiting=''
  const visit=visitChoice((id,hour)=>pickMoment([true,true,false],id+'/'+visitSeed+'/'+arrivals++,hour))

  function close(){
    run?.pool.dispose()
    if(run)group.clear()
    lamps.length=0
    run=was=undefined
  }
  function start(scene:Scene,y:number):Run{
    const pool=batches(group,undefined,undefined,false,props.materials)
    return {scene,pool,play:scene.build(pool.part),t:0,said:new Set(),base:transform(null,scene.x,y,scene.z,0,scene.yaw,0),y}
  }
  function update(now:Moment,eye:Point):readonly StreetPerson[]{
    const step=now.clock-last
    last=now.clock
    if(run&&!(Math.abs(step)<180))close()
    const within=(s:Scene,r:number)=>(eye.x-s.x)**2+(eye.z-s.z)**2<r*r&&Math.abs(eye.y-s.y)<22
    if(run&&!within(run.scene,KEPT))close()
    if(!run){
      if(!wanted&&now.stories&&!now.stories.wants())return nobody
      const scene=scenes.find(s=>within(s,SEEN))
      if(scene?.id!==waiting){visit(false,'',0);waiting=scene?.id??'';looked=NaN}
      if(!scene||!isGateOpen(scene.gate,now)||Math.abs(now.clock-looked)<.5)return nobody
      looked=now.clock
      const y=fits(scene,ground)
      if(y===undefined||wanted!==scene.id&&!(now.stories?now.stories.show(scene.id,scene):visit(true,scene.id,mod(now.hour,24))))return nobody
      run=start(scene,y)
      wanted=undefined
    }
    return perform(run,now,eye,step>0?Math.min(step,1):0)
  }
  function perform({scene,play,pool,said,base,y}:Run,now:Moment,eye:Point,dt:number){
    const guests:StreetPerson[]=[],c=Math.cos(scene.yaw),s=Math.sin(scene.yaw)
    const world=(x:number,z:number)=>({x:scene.x+x*c+z*s,z:scene.z-x*s+z*c})
    const near=Math.hypot(eye.x-scene.x,eye.z-scene.z)
    // The curtain goes up once somebody is there to see it.
    if(run!.t===0&&near>START)dt=0
    run!.t+=dt
    const w=now.walker&&Math.abs(now.walker.y-y)<3?now.walker:null
    const dx=w?w.x-scene.x:0,dz=w?w.z-scene.z:0
    const player=w&&{x:dx*c-dz*s,z:dx*s+dz*c,speed:was&&dt?Math.min(8,Math.hypot(w.x-was.x,w.z-was.z)/dt):0}
    if(w&&(dt||!was))was={x:w.x,y:w.y,z:w.z}
    else if(!w)was=undefined
    const heard=near<START+8
    const floor=(x:number,z:number)=>{
      const p=world(x,z)
      return clamp(ground.surface(p.x,p.z,y).y-y,-1,1)
    }
    pool.reset()
    lamps.length=0
    play({
      t:run!.t,dt,clock:now.clock,base,player,floor,season:now.season,crowd:now.crowd??2,
      seen(x,z){
        const f=now.forward,p=world(x,z),u=p.x-eye.x,v=p.z-eye.z,d=Math.hypot(u,v)
        // Wide enough for the corners of a broad window. Straight up or down counts as looking.
        const flat=f?Math.hypot(f.x,f.z):0
        return !f||d<1||flat<.3||(u*f.x+v*f.z)/(d*flat)>.25
      },
      cast(n,f){
        let {x,z}=f
        if(player&&f.pose!=='sit'){
          // Step aside rather than through the player.
          const u=x-player.x,v=z-player.z,d=Math.hypot(u,v)
          if(d<.8){const push=.8/Math.max(d,.05);x=player.x+(d<.05?.05:u)*push;z=player.z+v*push}
        }else if(player&&Math.hypot(x-player.x,z-player.z)<.45)return
        const p=world(x,z),hit=ground.surface(p.x,p.z,y)
        if(hit.blocked||now.people?.some(o=>(o.id<FIRST||o.id>FIRST+99)&&Math.abs(o.y-hit.y)<2&&o.id!==98231&&(o.x-p.x)**2+(o.z-p.z)**2<.25))return
        guests.push({...f,id:FIRST+n,x:p.x,y:hit.y+(f.up??0),z:p.z,yaw:scene.yaw+f.yaw,speed:f.speed??0})
      },
      light(x,up,z,reach,power,colour){
        const p=world(x,z)
        lamps.push([p.x,y+up,p.z,reach,power,...colour])
      },
      say(line){
        if(said.has(line))return
        said.add(line)
        if(heard)api.on?.(line)
      },
      cue(kind,label=kind){
        if(said.has('#'+label))return
        said.add('#'+label)
        if(heard)sound?.antic(kind)
      },
    })
    pool.flush()
    return guests
  }
  const api={
    group,
    /** One hidden shape of each material, so that the shaders can be there before a scene is. */
    stock,
    /** What the scene lit in the last frame. */
    lamps:lamps as readonly Lamp[],
    /** Told about every line that is spoken nearby. */
    on:undefined as ((line:string)=>void)|undefined,
    /** Stage this scene on the next visit, whatever the dice say. Its season and hours still apply. */
    summon(id:string){
      if(!scenes.some(s=>s.id===id))throw Error('No scene '+id)
      close()
      looked=NaN
      wanted=id
    },
    get playing(){return run&&{id:run.scene.id,t:run.t,ended:run.t>=run.scene.length}},
    update,
    reset(){close();visit(false,'',0);waiting='';last=looked=NaN},
    dispose(){close();props.dispose();group.removeFromParent();stock.removeFromParent()},
  }
  return api
}
