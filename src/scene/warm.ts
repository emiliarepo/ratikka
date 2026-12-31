import {Frustum,Matrix4,type BufferGeometry,type Camera,type Object3D,type RenderTarget,type Scene,type Texture} from 'three'
import {drawable,missing,shapeKey,type Drawn} from '../render/hold.js'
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
  const maps=new Set<Texture>(),shapes=new Set<BufferGeometry>(),drawn:Drawn[]=[]
  root.updateMatrixWorld()
  const {coordinateSystem,reversedDepth}=eye as Camera&{reversedDepth:boolean}
  const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),coordinateSystem,reversedDepth)
  root.traverseVisible(o=>{
    if(!drawable(o)||!o.layers.test(eye.layers)||o.frustumCulled&&!view.intersectsObject(o)||display.behind?.hides(o))return
    shapes.add(o.geometry)
    drawn.push(o)
    display.sheets?.meet(o,eye)
    for(const material of [o.material].flat())if(material.visible)for(const map of missing(display,material))maps.add(map)
  })
  return {maps,shapes,drawn}
}

const sizeOf=(shape:BufferGeometry)=>[...Object.values(shape.attributes),shape.index].reduce((sum,list)=>sum+(list?list.count*list.itemSize*4:0),0)
/** One shape for each shader that the first picture needs for `certain`, the lightest first, as many as travel in one load. */
export function light(display:Pick<Display,'holds'>,drawn:readonly Drawn[],certain:(o:Object3D)=>boolean,room=LOAD){
  const found=new Map<string,{o:Drawn;maps:Texture[];size:number}>()
  for(const o of drawn){
    if(!certain(o)||Array.isArray(o.material))continue
    const key=o.material.uuid+shapeKey(o),maps=missing(display,o.material),size=sizeOf(o.geometry)+maps.reduce((sum,map)=>sum+bytes(map),0)
    const known=found.get(key)
    if(!known||size<known.size)found.set(key,{o,maps,size})
  }
  return [...found.values()].sort((a,b)=>a.size-b.size).filter(({size})=>(room-=size)>=0)
}

/** What one eye would draw into its target. */
export interface View {eye:Camera;target:RenderTarget|null;drawn:readonly Drawn[]}

/** Build the shaders of what the first picture of a journey shows on a phone, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them.
 * `again` has the reflections drawn anew, and `tidy` makes room before much arrives. `sift` tells what the picture needs. */
export function createWarmup(display:Display,scene:Scene,again:()=>void,tidy:()=>Promise<unknown>=async()=>{},rest=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms)),
  sift?:(eye:Camera)=>Promise<(o:Object3D)=>boolean>|undefined,certain?:(o:Object3D)=>boolean){
  /** Run a whole frame, but only collect what one of its views of the city would
   * draw. The list has to be taken at that moment: right after it, rooms that are
   * far away show again and Three would put all of them on the graphics card.
   * `more` tells whether the frame has further views, because another frame only to find that out costs time. */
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
    return {ready,more:seen>view+1}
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
    let found:ReturnType<typeof unsent>|undefined,seen:{eye:Camera;target:RenderTarget|null}|undefined
    display.render=(root,eye)=>{
      if(root===scene){
        seen??={eye,target:display.getRenderTarget()}
        found??=unsent(display,root,eye)
      }
      else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    // The first frame gets a good part of the street ready.
    note('room for pictures')
    await tidy()
    let over=false
    const pause=rest(REST).then(()=>{over=true})
    // Nothing else is on its way now, so the builder of shaders has time for a few that every picture needs.
    if(certain&&found&&seen)for(const {o,maps} of light(display,found.drawn,certain)){
      if(over||document.hidden)break
      for(const map of maps){
        const steps=paintAhead(map)
        while(!steps.next().done);
      }
      await display.ahead(scene,seen.eye,[o],seen.target).ready
    }
    await pause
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
  /** What each eye of the first picture of a journey sees: first what the picture waits for, and then the `rest`. A whole frame
   * runs for that, but nothing of the city is drawn or sent. */
  function ahead(frame:()=>void){
    return display.alone(async()=>{
      const {render}=display,target=display.getRenderTarget(),views:View[]=[]
      let keep:Promise<(o:Object3D)=>boolean>|undefined
      again()
      display.render=(root,eye)=>{
        if(root===scene){
          views.push({eye,target:display.getRenderTarget(),drawn:unsent(display,root,eye).drawn})
          if(keep)return
          display.render=render
          try{keep=sift?.(eye)}finally{display.render=stand}
        }else if(root.name!=='Rainlight')render.call(display,root,eye)
      }
      const stand=display.render
      try{frame()}finally{
        display.render=render
        display.setRenderTarget(target)
        again()
      }
      const needs=await keep
      return {views:needs?views.map(view=>({...view,drawn:view.drawn.filter(needs)})):views,rest:needs?views.slice(0,1).map(view=>({...view,drawn:view.drawn.filter(o=>!needs(o))})):[]}
    })
  }
  async function warm(frame:()=>void,note:(step:string)=>void=()=>{}){
    if(document.hidden)return
    const target=display.getRenderTarget()
    // Mirrors look other ways than the eye does. Three can prepare one view at a time.
    note('pictures')
    await send(frame,note)
    const keep=sift&&await needed(frame)
    if(sift)note('what the picture needs')
    let view=0
    const next=()=>display.alone(async()=>{
      const {ready,more}=collect(view++,frame,note,keep)
      await ready
      return more
    })
    try{while(await next()&&!document.hidden);}
    finally{
      await tidy()
      // Three leaves the target of the last shader in place when it is done.
      display.setRenderTarget(target)
      again()
    }
  }
  return Object.assign(warm,{ahead})
}
