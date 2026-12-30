import {AddEquation,BufferGeometry,CustomBlending,DoubleSide,DynamicDrawUsage,Float32BufferAttribute,InstancedBufferAttribute,InstancedBufferGeometry,MaxEquation,Mesh,OneFactor,OrthographicCamera,Scene,SrcAlphaFactor,SrcColorFactor,ZeroFactor,type RenderTarget} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,attribute,clamp,dot,length,max,positionGeometry,varying,varyingProperty,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {four,pair} from '../gpu/nodes.js'

/** What a stroke leaves at a place: `from` is its middle line, 0, to its edge, 1, and `ink` the three numbers it was drawn with. */
export type Nib=(from:Node<'float'>,ink:Node<'vec3'>)=>Node<'vec4'>

/** A picture of `wide` by `high` metres that forgets. Strokes are laid into it, the stronger one stays where two cross, and each channel fades
 * at a pace of its own. It repeats in both directions, so it can lie still in the world while the eye moves on. `most` strokes fit into a frame. */
export function createTrails(name:string,wide:number,high:number,most:number,nib:Nib){
  const size=pair(wide,high),fade=four(1,1,1,1),plane=new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3)
  const old=new BufferGeometry()
  old.setAttribute('position',plane)
  old.setIndex([0,1,2,2,1,3])
  const forget=new NodeMaterial()
  Object.assign(forget,{name:`${name}, fading`,vertexNode:vec4(positionGeometry.xy,0,1),fragmentNode:fade,transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:DoubleSide,
    blending:CustomBlending,blendEquation:AddEquation,blendSrc:ZeroFactor,blendDst:SrcColorFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:SrcAlphaFactor})
  const g=new InstancedBufferGeometry()
  g.setAttribute('position',plane)
  g.setIndex([0,1,2,2,1,3])
  const [way,ink]=['way','ink'].map(row=>{
    const a=new InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(DynamicDrawUsage)
    g.setAttribute(row,a)
    return a
  })
  const across=varyingProperty('vec2','strokeAcross'),long=varyingProperty('float','strokeLong'),given=varying(attribute<'vec4'>('ink','vec4'))
  const draw=new NodeMaterial()
  Object.assign(draw,{name:`${name}, strokes`,transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:DoubleSide,
    blending:CustomBlending,blendEquation:MaxEquation,blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:OneFactor,blendDstAlpha:OneFactor})
  draw.vertexNode=Fn(()=>{
    const ends=attribute<'vec4'>('way','vec4'),half=attribute<'vec4'>('ink','vec4').x,d=ends.zw.sub(ends.xy).toVar(),l=length(d).toVar(),along=d.div(max(l,1e-5)).toVar(),corner=positionGeometry.xy
    const u=corner.x.mul(l.mul(.5).add(half)).toVar(),v=corner.y.mul(half)
    across.assign(vec2(u,v).div(half))
    long.assign(l.mul(.5).div(half))
    const p=ends.xy.add(ends.zw).mul(.5).add(along.mul(u)).add(vec2(along.y.negate(),along.x).mul(v))
    return vec4(p.div(size).mul(2).sub(1),0,1)
  })()
  draw.fragmentNode=Fn(()=>{
    // The way to the nearest place of the line, in parts of the half width. A stroke has round ends.
    const off=vec2(max(across.x.abs().sub(long),0),across.y)
    return nib(clamp(dot(off,off).sqrt(),0,1),given.yzw)
  })()
  const scene=new Scene(),strokes=new Mesh(g,draw),still=new Mesh(old,forget),eye=new OrthographicCamera()
  strokes.renderOrder=1
  for(const mesh of [still,strokes]){mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;scene.add(mesh)}
  let count=0
  const lay=(x0:number,y0:number,x1:number,y1:number,half:number,a:number,b:number,c:number)=>{
    if(count===most)return
    way.setXYZW(count,x0,y0,x1,y1)
    ink.setXYZW(count++,half,a,b,c)
  }
  return {
    /** Lay a stroke from one place to another, in metres anywhere in the world. Over an edge of the picture it goes on at the other one. */
    add(x0:number,y0:number,x1:number,y1:number,half:number,a:number,b=0,c=0){
      const x=Math.floor(x1/wide)*wide,y=Math.floor(y1/high)*high,u=x1-x,v=y1-y
      const spill=(at:number,from:number,all:number)=>Math.min(at,from)<half?all:Math.max(at,from)>all-half?-all:0
      const right=spill(u,x0-x,wide),up=spill(v,y0-y,high)
      for(const dx of right?[0,right]:[0])for(const dy of up?[0,up]:[0])lay(x0-x+dx,y0-y+dy,u+dx,v+dy,half,a,b,c)
    },
    /** Fade what is there by the shares that `rates` lose in `seconds`, and draw the new strokes into `target`, at its viewport. */
    draw(display:Display,target:RenderTarget,seconds:number,rates:readonly [number,number,number,number]){
      const left=rates.map(rate=>Math.exp(-rate*seconds))
      fade.value.set(left[0],left[1],left[2],left[3])
      g.instanceCount=count
      strokes.visible=count>0
      if(count)for(const row of [way,ink]){
        row.clearUpdateRanges()
        row.addUpdateRange(0,count*4)
        row.needsUpdate=true
      }
      count=0
      const {autoClear}=display,before=display.getRenderTarget()
      display.autoClear=false
      try{
        display.setRenderTarget(target)
        display.render(scene,eye)
      }finally{
        display.autoClear=autoClear
        display.setRenderTarget(before)
      }
    },
    dispose(){g.dispose();old.dispose();draw.dispose();forget.dispose()}
  }
}
export type Trails=ReturnType<typeof createTrails>
