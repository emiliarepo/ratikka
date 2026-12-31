import {MeshStandardMaterial,type MeshLambertMaterial,type MeshPhongMaterial} from 'three'
import {Batch,group,xyz,linePose,paint,porcelain,lerp3,type Vertex} from '../../src/render/mesh.js'
import type {Point,Pose,RouteData} from '../../src/core/route.js'
import {deck} from '../../src/town/bridges/deck.js'
import type {BridgeBatch} from '../../src/town/bridges/mesh.js'
import {Levels} from '../../src/town/ground/spatial.js'
import {deckFinish,studyWeather} from '../../src/town/bridges/finish.js'
import {createBridges,fitBridges,section} from '../../src/town/bridges/index.js'
import type {RenderBridge} from '../../src/town/bridges/profile.js'
import {railings} from '../../src/town/bridges/raised/railings.js'

type Check<T extends true>=T
type Typed<T>=0 extends (1 & T)?false:true
type Position=Check<Typed<ReturnType<typeof xyz>[number]>>
type RequireZ=Check<[number,number] extends Vertex?false:true>
type Empty=Check<null extends ReturnType<Batch['mesh']>?true:false>
type Cleanup=Check<Typed<ReturnType<typeof group>['userData']['dispose']>>
type GeometryCleanup=Check<Typed<NonNullable<ReturnType<Batch['mesh']>>['userData']['dispose']>>

declare const pose:Pose, routes:Record<string,RouteData>
declare const spans:(RenderBridge & {s0:number;s1:number;r0:number;r1:number})[]
const root=group('test'), batch=new Batch(),finish=paint({transparent:true,opacity:.75})
const a:Point=xyz(pose), b:Point=lerp3(a,[12,3,7,1],.75)
batch.axis(linePose(...a,0),0,1,2,3,4,5,{r:.1,g:.2,b:.3})
batch.beam(a,b,.2,.3,'#454545')
const mesh=batch.add(root,finish,'beam')
if(mesh){
  const material:MeshLambertMaterial=mesh.material
  const railing=railings([[a,b]],material,'fixture')
  if(railing)root.add(railing)
  mesh.userData.dispose()
}
const phong:MeshPhongMaterial|undefined=batch.mesh(porcelain(),'trim')?.material
root.userData.dispose()
const u=studyWeather()
const secondary:MeshLambertMaterial=deckFinish(finish,'SECONDARY',u)
const grain:MeshStandardMaterial=deckFinish(new MeshStandardMaterial(),'GRAIN',u)
const bridges=fitBridges(spans,routes)
const height:[number,number]=bridges[0].heights[0]
declare const inspection:Pick<BridgeBatch,'quad'|'box'|'along'>
deck(bridges[0],inspection)
const view=createBridges(bridges,{u})
new Levels({bridges,platforms:[]},section)
view.update({time:1,night:.75,weather:'rain'})
view.dispose()
