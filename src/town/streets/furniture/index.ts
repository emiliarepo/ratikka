import * as T from 'three'
import {uniform,vec4} from 'three/tsl'
import {Pass,depthOf,metresOf,passPicture,pick,pictureNode,place,scenePicture} from '../../../render/gpu/passes.js'
import type {Display} from '../../../render/gpu/display.js'
import {FAR,SIZE,around,aroundEye,nothing,showing} from './shader.js'

type Uniforms={showMirror:{value:number}}
// One view along each axis, in a grid with the positive axes above.
const views=[0,1].flatMap(row=>[0,1,2].map(axis=>({row,axis})))

// Ultra draws the live street all the way round the eye for the windows.
export function createSurroundings(display:Display,scene:T.Scene,u:Uniforms){
  // Two views a frame go into a grid that nobody sees. Once whole it is copied, as
  // houses are slow to take up another texture.
  const grid=passPicture(),shown=passPicture(),metres=uniform(new T.Vector2()),side=uniform(new T.Vector2(SIZE,SIZE))
  const view=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1,display.reversedDepthBuffer?T.FloatType:T.UnsignedIntType)})
  view.texture.name='Street around'
  const distance=metres.x.div(pick(depthOf(view),place,side).r.add(metres.y))
  // Three resolves the samples of the colour. The distance is that of the first one.
  const keep=new Pass('Surroundings',vec4(pick(pictureNode(view.texture),place,side).rgb,distance))
  let next=0,open=false
  const here=new T.Vector3(),centre=new T.Vector3()
  const eyes=views.map(({row,axis})=>{
    const eye=new T.PerspectiveCamera(90,1,.1,FAR),aim=new T.Vector3().setComponent(axis,row?-1:1)
    if(axis===1)eye.up.set(0,0,1)
    eye.lookAt(aim)
    return eye
  })

  function close(){
    open=false
    for(const target of [view,grid,shown])target.dispose()
    showing.value=0
    around.value=nothing
    display.rebind()
  }

  /** Draw the whole street anew in the next frame. */
  function again(){showing.value=0}

  // Lift the point when it rides inside a tram, so the roof does not hide the street.
  function update(camera:T.PerspectiveCamera,wanted:boolean,lift:number,hide:readonly T.Object3D[]){
    if(!wanted){
      if(open)close()
      return
    }
    if(!open){
      open=true
      view.setSize(SIZE,SIZE)
      for(const target of [grid,shown]){
        target.setSize(SIZE*3,SIZE*2)
        display.initRenderTarget(target)
      }
      around.value=shown.texture
      display.rebind()
    }
    const seen=showing.value
    here.copy(camera.position)
    here.y+=lift
    // A jump to another place needs the whole picture at once.
    const all=!seen||here.distanceToSquared(aroundEye.value)>400
    if(all)next=0
    if(!next)centre.copy(here)
    const last=all?6:next+2
    const previous=display.getRenderTarget(),shadow=display.shadowMap,{autoClear}=display
    const auto=shadow.autoUpdate,needs=shadow.needsUpdate,water=u.showMirror.value
    const visible=hide.map(o=>o.visible),matrices=scene.matrixWorldAutoUpdate
    try{
      shadow.autoUpdate=shadow.needsUpdate=false
      u.showMirror.value=0
      // Panes seen in a pane show plain sky.
      showing.value=0
      for(const o of hide)o.visible=false
      scene.updateMatrixWorld()
      scene.matrixWorldAutoUpdate=false
      for(;next<last;next++){
        const {row,axis}=views[next],eye=eyes[next]
        eye.position.copy(centre)
        eye.updateMatrixWorld()
        display.setRenderTarget(view)
        display.render(scene,eye)
        metresOf(eye,metres.value)
        grid.viewport.set(axis*SIZE,row*SIZE,SIZE,SIZE)
        display.autoClear=false
        keep.draw(display,grid)
        display.autoClear=autoClear
      }
    }finally{
      hide.forEach((o,i)=>{o.visible=visible[i]})
      showing.value=seen
      u.showMirror.value=water
      scene.matrixWorldAutoUpdate=matrices
      display.autoClear=autoClear
      display.setRenderTarget(previous)
      shadow.autoUpdate=auto
      shadow.needsUpdate=needs
    }
    if(next===6){
      display.copyTextureToTexture(grid.texture,shown.texture)
      aroundEye.value.copy(centre)
      showing.value=1
      next=0
    }
  }
  return {update,again}
}
