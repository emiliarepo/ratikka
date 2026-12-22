import * as T from 'three'
import {cityDepth} from '../../../render/depth.js'

// Fog and the size of a pane hide the rest of the city beyond this.
const SIZE=768,NEAR=.1,FAR=420
type City={changed:number; layers:Record<'buildings',T.Object3D>}
type Uniforms={
  around:T.IUniform<T.Texture|null>; aroundDepth:T.IUniform<T.Texture|null>
  aroundEye:T.IUniform<T.Vector3>; showMirror:T.IUniform<number>
}
// One view along each axis, in a grid with the positive axes below.
const views=[0,1].flatMap(row=>[0,1,2].map(axis=>({row,axis})))

// Colour and distance seen from one point, traced for a reflection that starts
// anywhere near it. A hit is placed in the world, so the picture in a pane does
// not slide when the point moves. Hidden stretches use what lies past them.
export const surroundingsShader=`
#ifdef STREET_MIRROR
  uniform sampler2D around;
  uniform highp sampler2D aroundDepth;
  uniform vec3 aroundEye;
  // Place in the grid, and the distance along the axis of that view.
  vec3 viewOf(vec3 q){
    vec3 m=abs(q);
    float axis=m.x>=m.y&&m.x>=m.z?0.:m.y>=m.z?1.:2.;
    float reach=max(m.x,max(m.y,m.z));
    float side=axis<.5?q.x:axis<1.5?q.y:q.z,way=side<0.?-1.:1.;
    vec2 at=axis<.5?vec2(q.z*way,q.y):axis<1.5?vec2(q.x*way,q.z):vec2(-q.x*way,q.y);
    at=clamp(.5+.5*at/reach,.5/${SIZE}.,1.-.5/${SIZE}.);
    return vec3((at+vec2(axis,way<0.?1.:0.))/vec2(3.,2.),reach);
  }
  float past(vec3 q){
    vec3 v=viewOf(q);
    float seen=textureLod(aroundDepth,v.xy,0.).r;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      return v.z-${NEAR}/mix(${NEAR/FAR},1.,seen);
    #else
      return v.z+1.-exp2(seen*${Math.log2(FAR+1).toFixed(6)});
    #endif
  }
  vec3 streetSeen(vec3 p,vec3 r){
    vec3 a=p-aroundEye,q=a,behind=a;
    // Far panes are small. Longer strides are enough for them.
    float last=0.,t=.3,slipped=0.,stride=1.135+.2*smoothstep(18.,90.,length(a));
    bool open=false,hidden=false;
    for(int i=0;i<52&&t<210.;i++){
      q=a+r*t;
      if(past(q)<0.){
        // A long way behind something is as good as a hit on it.
        if(hidden&&last-slipped>max(6.,.2*last)){q=behind;break;}
        open=true;
        hidden=false;
      }else if(hidden)behind=q;
      else if(open){
        float lo=last,hi=t;
        for(int j=0;j<7;j++){
          float mid=.5*(lo+hi);
          if(past(a+r*mid)>0.)hi=mid; else lo=mid;
        }
        vec3 at=a+r*hi;
        if(past(at)<.06+(hi-lo)*2.+.012*hi){q=at;break;}
        // The ray slipped behind an edge. It may come out again.
        hidden=true;
        slipped=hi;
        behind=q;
      }
      last=t;
      t*=stride;
    }
    return textureLod(around,viewOf(q).xy,0.).rgb;
  }
#endif
`

// Ultra draws the live street all the way round the eye for the windows.
export function createSurroundings(display:T.WebGLRenderer,scene:T.Scene,city:City,u:Uniforms){
  // Two views a frame go into the spare grid. It takes over once whole.
  let grids:T.WebGLRenderTarget[]|undefined
  let next=0,spare=0,changed=-1,on=false
  const here=new T.Vector3(),centre=new T.Vector3()
  const eyes=views.map(({row,axis})=>{
    const eye=new T.PerspectiveCamera(90,1,NEAR,FAR),aim=new T.Vector3().setComponent(axis,row?-1:1)
    if(axis===1)eye.up.set(0,0,1)
    eye.lookAt(aim)
    return eye
  })

  function mark(){
    city.layers.buildings.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      for(const mat of Array.isArray(o.material)?o.material:[o.material]){
        if(!(mat instanceof T.Material)||!mat.userData.panes||!!mat.defines?.STREET_MIRROR===on)continue
        const defines={...mat.defines}
        if(on)defines.STREET_MIRROR=1
        else delete defines.STREET_MIRROR
        mat.defines=defines
        mat.needsUpdate=true
      }
    })
    changed=city.changed
  }
  function open(){
    next=spare=0
    return [0,1].map(()=>{
      const grid=new T.WebGLRenderTarget(SIZE*3,SIZE*2,{
        type:T.HalfFloatType,depthTexture:cityDepth(display,SIZE*3,SIZE*2)
      })
      grid.scissorTest=true
      return grid
    })
  }
  function close(){
    for(const grid of grids??[]){
      grid.depthTexture?.dispose()
      grid.dispose()
    }
    grids=undefined
    u.around.value=u.aroundDepth.value=null
  }

  // Lift the point when it rides inside a tram, so the roof does not hide the street.
  function update(camera:T.PerspectiveCamera,wanted:boolean,lift:number,hide:readonly T.Object3D[]){
    const switched=wanted!==on
    on=wanted
    if(switched||(on&&changed!==city.changed))mark()
    if(!on){
      if(grids)close()
      return
    }
    grids??=open()
    const grid=grids[spare],colour=u.around.value,depth=u.aroundDepth.value
    here.copy(camera.position)
    here.y+=lift
    // A jump to another place needs the whole picture at once.
    const all=!colour||here.distanceToSquared(u.aroundEye.value)>400
    if(all)next=0
    if(!next)centre.copy(here)
    const last=all?6:next+2
    const previous=display.getRenderTarget(),shadow=display.shadowMap
    const auto=shadow.autoUpdate,needs=shadow.needsUpdate,water=u.showMirror.value
    const shown=hide.map(o=>o.visible),matrices=scene.matrixWorldAutoUpdate
    try{
      shadow.autoUpdate=shadow.needsUpdate=false
      u.showMirror.value=0
      // The grid that was on show becomes the target after next. Panes seen in
      // a pane go without, so no view ever reads the picture it draws into.
      u.around.value=u.aroundDepth.value=null
      for(const o of hide)o.visible=false
      scene.updateMatrixWorld()
      scene.matrixWorldAutoUpdate=false
      for(;next<last;next++){
        const {row,axis}=views[next],eye=eyes[next]
        eye.position.copy(centre)
        eye.updateMatrixWorld()
        grid.viewport.set(axis*SIZE,row*SIZE,SIZE,SIZE)
        grid.scissor.copy(grid.viewport)
        display.setRenderTarget(grid)
        display.render(scene,eye)
      }
    }finally{
      hide.forEach((o,i)=>{o.visible=shown[i]})
      u.around.value=colour
      u.aroundDepth.value=depth
      u.showMirror.value=water
      scene.matrixWorldAutoUpdate=matrices
      display.setRenderTarget(previous)
      shadow.autoUpdate=auto
      shadow.needsUpdate=needs
    }
    if(next===6){
      u.around.value=grid.texture
      u.aroundDepth.value=grid.depthTexture
      u.aroundEye.value.copy(centre)
      spare=1-spare
      next=0
    }
  }
  return {update}
}
