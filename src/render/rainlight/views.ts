import * as T from 'three'
import {uniform,vec4} from 'three/tsl'
import {Pass,depthOf,metresOf,pick,pictureNode,place,scenePicture} from '../gpu/passes.js'
import type {Display} from '../gpu/display.js'
import {FAR,HIGH,LAST,MARGIN,SIZES,STARTS,WIDE,around,aroundEye,eyes,nothing,sheet,showing,texel,viewing} from './around.js'
import {street,tones} from './shaders.js'
import {last} from './trace.js'
import {createStreaks} from './streaks.js'

type Uniforms={showMirror:{value:number}}
interface View {axis:number;row:number;camera:T.PerspectiveCamera;aim:T.Vector3;/** Frames since it was drawn. */age:number}

// Ultra draws the live street all the way round the eye, one view a frame, for all that mirrors it.
export function createSurroundings(display:Display,scene:T.Scene,u:Uniforms){
  const metres=uniform(new T.Vector2()),side=uniform(new T.Vector2())
  const view=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,display.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  const nearness=pick(depthOf(view),place,side).r.add(metres.y).div(metres.x)
  // Three resolves the samples of the colour. The distance is that of the first one.
  const keep=new Pass('Surroundings',vec4(pick(pictureNode(view.texture),place,side).rgb,nearness))
  const streaks=createStreaks(tones.horizon),here=new T.Vector3(),forward=new T.Vector3(),screen=new T.Vector2()
  let open=false
  const views=[0,1].flatMap(row=>[0,1,2].map((axis):View=>{
    const camera=new T.PerspectiveCamera(2*Math.atan(MARGIN)*T.MathUtils.RAD2DEG,1,.1,FAR),aim=new T.Vector3().setComponent(axis,row?-1:1)
    if(axis===1)camera.up.set(0,0,1)
    camera.lookAt(aim)
    return {axis,row,camera,aim,age:0}
  }))

  function close(){
    open=false
    for(const target of [view,sheet])target.dispose()
    streaks.release()
    showing.value=last.live.value=0
    around.value=nothing
    street.image.value=street.target.texture
    display.rebind()
  }

  /** Draw the whole street anew in the next frame. */
  function again(){showing.value=0}

  /** A pane that faces the eye shows what is behind it, and the last picture has none of that. Little moves in the sky and on the ground. */
  const worth=({axis,aim,age}:View)=>age*(axis===1?.7:1.5-forward.dot(aim))

  function draw({axis,row,camera}:View){
    const size=SIZES[axis]
    camera.position.copy(here)
    camera.updateMatrixWorld()
    view.viewport.set(0,0,size,size)
    display.setRenderTarget(view)
    display.autoClear=true
    display.render(scene,camera)
    display.autoClear=false
    metresOf(camera,metres.value)
    side.value.set(size,size)
    sheet.viewport.set(STARTS[axis],row*HIGH,size,size)
    keep.draw(display,sheet)
    eyes[row*3+axis].value.copy(here)
  }

  // Lift the point when it rides inside a tram, so the roof does not hide the street.
  function update(camera:T.PerspectiveCamera,wanted:boolean,lift:number,hide:readonly T.Object3D[]){
    if(!wanted||display.api!=='WebGPU'){
      if(open)close()
      return
    }
    display.getDrawingBufferSize(screen)
    const w=Math.min(WIDE,screen.x),h=Math.round(w*screen.y/screen.x)
    if(!open||last.size.value.x!==w||last.size.value.y!==h){
      open=true
      last.size.value.set(w,h)
      showing.value=last.live.value=0
      view.setSize(HIGH,HIGH)
      sheet.setSize(WIDE,LAST+h)
      texel.value.set(1/sheet.width,1/sheet.height)
      display.initRenderTarget(sheet)
      around.value=street.image.value=sheet.texture
      display.rebind()
    }
    const seen=showing.value,wet=street.live.value
    here.copy(camera.position)
    here.y+=lift
    camera.getWorldDirection(forward)
    for(const one of views)one.age++
    // A jump to another place needs the whole picture at once.
    const all=!seen||here.distanceToSquared(aroundEye.value)>9
    const drawn=all?views:[views.reduce((best,one)=>worth(one)>worth(best)?one:best)]
    aroundEye.value.copy(here)
    const previous=display.getRenderTarget(),shadow=display.shadowMap
    const auto=shadow.autoUpdate,needs=shadow.needsUpdate,water=u.showMirror.value
    const {autoClear}=display,visible=hide.map(o=>o.visible),matrices=scene.matrixWorldAutoUpdate
    try{
      shadow.autoUpdate=shadow.needsUpdate=false
      u.showMirror.value=0
      // Panes seen in a pane show plain sky.
      showing.value=street.live.value=0
      viewing.value=1
      for(const o of hide)o.visible=false
      scene.updateMatrixWorld()
      scene.matrixWorldAutoUpdate=false
      for(const one of drawn){
        // The smaller copies are made once a frame, here. Made later, a new view had the blur of the old one for a frame, and panes flashed.
        sheet.texture.mipmapsAutoUpdate=one===drawn.at(-1)
        draw(one)
        one.age=0
      }
      sheet.texture.mipmapsAutoUpdate=false
      if(wet)streaks.draw(display)
    }finally{
      display.autoClear=autoClear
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
  return {update,again}
}
