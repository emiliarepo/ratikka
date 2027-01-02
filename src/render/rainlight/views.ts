import * as T from 'three'
import {uniform,vec4} from 'three/tsl'
import {Pass,depthOf,metresOf,passPicture,pick,pictureNode,place,scenePicture} from '../gpu/passes.js'
import type {Display} from '../gpu/display.js'
import {ultraShare} from '../levels.js'
import {GLIMPSED} from '../shadows.js'
import {FAR,HIGH,LAST,LONG,MARGIN,WIDE,around,aroundEye,eyes,nothing,sheet,showing,texel,viewing} from './around.js'
import {above,indoors,sunbeam} from './met.js'
import {skyIn,street,windowSun} from './shaders.js'
import {last} from './trace.js'
import {CORNER,TALL,createYou} from './yourself.js'
import {walked} from './walked.js'
import {PLOT} from '../water/seen.js'
import {createStreaks} from './streaks.js'
import type {SkyUniforms} from '../weather.js'

type Uniforms={showMirror:{value:number};sunBright:{value:number};night?:{value:number}}
/** The smallest radius that a shape is drawn with, as a share of its distance. That is three texels, which no pane or puddle shows. */
const LEAST=.007
/** Upright strips to a view. */
export const STRIPS=4
/** Above this many seconds from picture to picture only one strip is drawn, and otherwise two. */
const SLOW=1/45
interface View {axis:number;row:number;/** For its strips, from left to right. */cameras:readonly T.PerspectiveCamera[];aim:T.Vector3;/** Frames since it was drawn. */age:number;/** How often its new picture had holes and the old one stayed. */late:number}

/** As often a view keeps its old picture while the shaders of the new one are built. Something may never get one. */
const PATIENCE=4

/** On wet ground lies what is ahead, and its lamps move. So that view has its turn again after about 5 pictures instead of 20. */
const AHEAD=6

/** Which view should have the next turn: the one worth most. A pane that faces the eye shows what is behind it, and the last picture has none
 * of that. Little moves in the sky and on the ground. */
export const worth=({axis,aim,age}:Pick<View,'axis'|'aim'|'age'>,forward:T.Vector3,wet:boolean)=>{
  const ahead=forward.dot(aim)
  return age*(axis===1?.7:1.5-ahead+(wet?AHEAD*Math.max(0,ahead)**2:0))
}

// Ultra draws the live street all the way round the eye, a strip or two of one view a frame, for all that mirrors it.
export function createSurroundings(display:Display,scene:T.Scene,u:Uniforms,sun:Pick<T.DirectionalLight,'color'|'intensity'>){
  if('mirrored' in u)above.sky=u as unknown as SkyUniforms
  const metres=uniform(new T.Vector2()),side=uniform(new T.Vector2())
  const view=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,display.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  const nearness=pick(depthOf(view),place,side).r.add(metres.y).div(metres.x)
  // Three resolves the samples of the colour. The distance is that of the first one.
  const keep=new Pass('Surroundings',vec4(pick(pictureNode(view.texture),place,side).rgb,nearness))
  // The first strips wait here for the last one. Only a whole view may replace the old one, as each has one place that it was seen from.
  const left=passPicture(),join=new Pass('Surroundings, first strips',pick(pictureNode(left.texture),place,side)),from=new T.Vector3()
  let begun:View|undefined,strip=0,holes=0,lastWall=0
  const you=createYou(scene),streaks=createStreaks(skyIn,windowSun),here=new T.Vector3(),forward=new T.Vector3(),screen=new T.Vector2()
  sheet.texture.mipmapsAutoUpdate=false
  let open=false
  const views=[0,1].flatMap(row=>[0,1,2].map((axis):View=>{
    const aim=new T.Vector3().setComponent(axis,row?-1:1),cameras=Array.from({length:STRIPS},(_,n)=>{
      const camera=new T.PerspectiveCamera(2*Math.atan(MARGIN)*T.MathUtils.RAD2DEG,1,.1,FAR)
      if(axis===1)camera.up.set(0,0,1)
      camera.lookAt(aim)
      camera.layers.enable(GLIMPSED)
      camera.setViewOffset(STRIPS,STRIPS,n,0,1,STRIPS)
      return camera
    })
    return {axis,row,cameras,aim,age:0,late:0}
  }))

  function close(){
    open=false
    begun=undefined
    for(const target of [view,left,sheet])target.dispose()
    streaks.release()
    you.release()
    showing.value=last.live.value=walked.live.value=0
    around.value=nothing
    street.image.value=street.target.texture
    display.rebind()
  }

  /** Draw the whole street anew in the next frame. */
  function again(){showing.value=0}

  /** `all` is for the first picture, when there is no old one. */
  function draw(one:View,all:boolean){
    const {axis,row,cameras}=one,wide=HIGH/STRIPS
    if(begun!==one)strip=0
    const camera=cameras[strip],before=strip*wide
    if(!strip){
      from.copy(here)
      holes=0
    }
    camera.position.copy(from)
    camera.updateMatrixWorld()
    view.viewport.set(0,0,wide,HIGH)
    display.setRenderTarget(view)
    display.autoClear=true
    const {missed}=display
    display.withLeast(LEAST,()=>display.render(scene,camera))
    holes+=display.missed-missed
    display.autoClear=false
    metresOf(camera,metres.value)
    side.value.set(wide,HIGH)
    if(++strip<STRIPS){
      begun=one
      left.viewport.set(before,0,wide,HIGH)
      keep.draw(display,left)
      return
    }
    begun=undefined
    one.age=0
    if(holes>0&&!all&&one.late<PATIENCE){
      one.late++
      return
    }
    one.late=0
    sheet.viewport.set(axis*HIGH+before,row*HIGH,wide,HIGH)
    keep.draw(display,sheet)
    side.value.set(before,HIGH)
    sheet.viewport.set(axis*HIGH,row*HIGH,before,HIGH)
    join.draw(display,sheet)
    eyes[row*3+axis].value.copy(from)
  }

  // Lift the point when it rides inside a tram, so the roof does not hide the street.
  function update(camera:T.PerspectiveCamera,wanted:boolean,lift:number,hide:readonly T.Object3D[],seconds:number,yourself?:{group:T.Object3D;feet?:Readonly<{x:number;y:number;z:number}>}){
    if(!wanted||display.api!=='WebGPU'){
      if(open)close()
      return
    }
    display.getDrawingBufferSize(screen)
    // The last picture needs no more points than the city is drawn with. A ray takes a step for so many of them.
    const w=Math.round(Math.min(LONG,screen.x)*ultraShare),h=Math.round(w*screen.y/screen.x)
    if(!open||last.size.value.x!==w||last.size.value.y!==h){
      open=true
      last.size.value.set(w,h)
      showing.value=last.live.value=0
      view.setSize(HIGH/STRIPS,HIGH)
      left.setSize(HIGH-HIGH/STRIPS,HIGH)
      // Beside the last picture lie the waves of the street, and below those whoever plays.
      walked.live.value=0
      walked.row.value=LAST+Math.max(h,PLOT)
      walked.size.value.set(w>>1,h>>1)
      sheet.setSize(WIDE,Math.max(walked.row.value+(h>>1),CORNER[1]+TALL))
      texel.value.set(1/sheet.width,1/sheet.height)
      display.initRenderTarget(sheet)
      around.value=street.image.value=sheet.texture
      display.rebind()
    }
    indoors.value=u.night?.value??0
    // By night the same lamp is the moon, which stands elsewhere.
    sunbeam.value.copy(sun.color).multiplyScalar(u.sunBright.value>0?sun.intensity/Math.PI:0)
    const seen=showing.value,wet=street.live.value
    here.copy(camera.position)
    here.y+=lift
    camera.getWorldDirection(forward)
    for(const one of views)one.age++
    // A jump to another place needs the whole picture at once.
    const all=!seen||here.distanceToSquared(aroundEye.value)>9
    if(all)begun=undefined
    const best=()=>begun??views.reduce((best,one)=>worth(one,forward,wet>0)>worth(best,forward,wet>0)?one:best)
    aroundEye.value.copy(here)
    const previous=display.getRenderTarget(),shadow=display.shadowMap
    const auto=shadow.autoUpdate,needs=shadow.needsUpdate,water=u.showMirror.value
    const {autoClear,patient}=display,visible=hide.map(o=>o.visible),matrices=scene.matrixWorldAutoUpdate
    try{
      shadow.autoUpdate=shadow.needsUpdate=false
      display.patient='all'
      u.showMirror.value=0
      // Panes seen in a pane show plain sky.
      showing.value=street.live.value=0
      viewing.value=1
      for(const o of hide)o.visible=false
      scene.updateMatrixWorld()
      scene.matrixWorldAutoUpdate=false
      const now=typeof performance!=='undefined'?performance.now():0
      const slow=seconds>SLOW||(lastWall>0&&now-lastWall>SLOW*1000)
      lastWall=now
      if(all)for(const one of views)for(let n=0;n<STRIPS;n++)draw(one,true)
      else for(let n=slow?1:2;n>0;n--)draw(best(),false)
      you.draw(display,yourself?.group,yourself?.feet,camera)
      // The smaller copies are made once a frame, here. Made later, a new view had the blur of the old one for a frame, and panes flashed.
      ;(display.backend as unknown as {generateMipmaps(map:T.Texture):void}).generateMipmaps(sheet.texture)
      // Wet stone and the lacquer of trams show lamps as lines, and lacquer does so in dry streets too.
      streaks.draw(display,seconds,all)
    }finally{
      Object.assign(display,{autoClear,patient})
      hide.forEach((o,i)=>{o.visible=visible[i]})
      street.live.value=wet
      viewing.value=0
      u.showMirror.value=water
      scene.matrixWorldAutoUpdate=matrices
      display.setRenderTarget(previous)
      shadow.autoUpdate=auto
      shadow.needsUpdate=needs
    }
    showing.value=1
  }
  return {update,again,cameras:views.flatMap(one=>one.cameras)}
}
