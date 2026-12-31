import {Frustum,Matrix4,type BufferGeometry,type Camera,type Object3D,type Scene,type Texture} from 'three'
import {drawable,missing} from '../render/hold.js'
import {paintAhead} from '../render/drawn.js'
import type {Display} from '../render/gpu/display.js'

/** Bytes that go to the graphics card together, and after how many the copies that stayed behind are collected. */
const LOAD=4<<20,COPIES=32<<20
/** Milliseconds in which Safari returns what the last collection found. */
const REST=700
const bytes=({image}:Texture)=>{
  const {width=1,height=1,depth=1}=(image??{}) as {width?:number;height?:number;depth?:number}
  return width*height*Math.max(1,depth)*4
}
/** What this eye sees, as far as it is not on the graphics card yet. */
export function unsent(display:Pick<Display,'holds'>&Partial<Pick<Display,'behind'|'sheets'>>,root:Object3D,eye:Camera){
  const maps=new Set<Texture>(),shapes=new Set<BufferGeometry>()
  root.updateMatrixWorld()
  const {coordinateSystem,reversedDepth}=eye as Camera&{reversedDepth:boolean}
  const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),coordinateSystem,reversedDepth)
  root.traverseVisible(o=>{
    if(!drawable(o)||!o.layers.test(eye.layers)||o.frustumCulled&&!view.intersectsObject(o)||display.behind?.hides(o))return
    shapes.add(o.geometry)
    display.sheets?.meet(o,eye)
    for(const material of [o.material].flat())if(material.visible)for(const map of missing(display,material))maps.add(map)
  })
  return {maps,shapes}
}

/** Build the shaders of what the first picture of a journey shows on a phone, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them.
 * `again` has the reflections drawn anew, and `tidy` makes room before much arrives. `sift` tells what the picture needs. */
export function createWarmup(display:Display,scene:Scene,again:()=>void,tidy:()=>Promise<unknown>=async()=>{},rest=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms)),
  sift?:(eye:Camera)=>Promise<(o:Object3D)=>boolean>|undefined){
  /** Run a whole frame, but only collect what one of its views of the city would
   * draw. The list has to be taken at that moment: right after it, rooms that are
   * far away show again and Three would put all of them on the graphics card. */
  function collect(view:number,frame:()=>void,note:(step:string)=>void,keep?:(o:Object3D)=>boolean){
    const {render}=display
    let seen=0,tidying=false,ready:Promise<void>|undefined
    again()
    display.render=(root,eye)=>{
      if(root===scene){
        if(seen++!==view)return
        const batch='shader view '+(view+1)
        note(batch+' start')
        // Three reports work items, several of which can share a pipeline.
        const build=()=>display.compileAsync(root,eye,null,({loaded,total})=>{
          if(loaded===1||loaded===Math.ceil(total/2)||loaded===total-1)
            note(`${batch} ${total-loaded}/${total} left`)
          // Hundreds of megabytes of text pass through here. Let it go on the way and not only at the end.
          if(!tidying&&loaded%Math.ceil(total/5)===0&&loaded<total){
            tidying=true
            void tidy().finally(()=>{tidying=false})
          }
        })
        ready=(keep?display.withKeep(keep,build):build()).then(()=>note(batch+' done'))
      }
      // This picture shows the same materials.
      else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    return ready
  }
  /** What the picture has to wait for. Mirrors have eyes of their own, and `sift` knows which it wants. */
  async function needed(frame:()=>void){
    let keep:Promise<(o:Object3D)=>boolean>|undefined
    const {render}=display
    display.render=(root,eye)=>{
      if(root===scene){
        display.render=render
        try{keep??=sift?.(eye)}finally{display.render=stand}
      }else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    const stand=display.render
    try{frame()}finally{display.render=render}
    return keep
  }
  /** Safari sends nothing to the graphics card before the shaders that were ordered earlier are done. All pictures and shapes
   * of the street would then arrive at once at the end, with a copy of each on its way, which is more than a phone has room
   * for. So they go first, a few at a time. */
  async function send(frame:()=>void,note:(step:string)=>void){
    const {render}=display
    let found:ReturnType<typeof unsent>|undefined
    display.render=(root,eye)=>{
      if(root===scene)found??=unsent(display,root,eye)
      else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    // The first frame gets a good part of the street ready.
    note('room for pictures')
    await tidy()
    await rest(REST)
    note('to the graphics card')
    let load=0,copies=0
    const sent=async(more:number)=>{
      copies+=more
      if((load+=more)<LOAD)return
      load=0
      await display.drawn()
      if(copies<COPIES)return
      copies=0
      await tidy()
    }
    for(const map of found?.maps??[]){
      const steps=paintAhead(map)
      while(!steps.next().done);
      display.initTexture(map)
      await sent(bytes(map))
    }
    note('pictures sent')
    for(const shape of found?.shapes??[])await sent(display.sendShape(shape))
    await display.drawn()
  }
  return async function warm(frame:()=>void,note:(step:string)=>void=()=>{}){
    if(document.hidden)return
    const target=display.getRenderTarget()
    // Mirrors look other ways than the eye does. Three can prepare one view at a time.
    note('pictures')
    await send(frame,note)
    const keep=sift&&await needed(frame)
    if(sift)note('what the picture needs')
    let view=0
    const next=()=>display.alone(async()=>{
      const ready=collect(view++,frame,note,keep)
      await ready
      return !!ready
    })
    try{while(await next()&&!document.hidden);}
    finally{
      await tidy()
      // Three leaves the target of the last shader in place when it is done.
      display.setRenderTarget(target)
      again()
    }
  }
}
