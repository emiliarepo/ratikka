import * as T from 'three'
import {viewDepth} from './shaders.js'
import type {Weather} from '../view/weather.js'

export interface LightTime {night:number,weather:Weather,dynamicLamps?:readonly Lamp[]}
export type Lamp=readonly [x:number,y:number,z:number,reach:number,power:number,r:number,g:number,b:number]
type Visible=Pick<T.Object3D,'visible'>
interface LightTile {
  tile:{x:number,z:number}
  props?:(Visible & {userData:{lamps?:readonly Lamp[]}})|null
}
export interface LightCity {
  layers:{landmarks:Visible,objects:Visible}
  square:readonly {group:Visible,lamps?:readonly Lamp[]}[]
  active:ReadonlyMap<string,LightTile>
}
interface Inputs {
  image:T.IUniform<T.Texture>
  depthMap:T.IUniform<T.DepthTexture|null>
  spill:T.IUniform<T.Texture|null>
  hasSpill:T.IUniform<number>
  pixel:T.IUniform<T.Vector2>
  clipRange:T.IUniform<T.Vector2>
  frustum:T.IUniform<T.Vector4>
  high:T.IUniform<number>
  film:T.IUniform<number>
  skyFill:T.IUniform<T.Color>
}

// One instanced quad per visible pool. Recover local surface position from the
// resolved scene depth. These lights neither add shadow passes nor introduce a
// new shader variant every time the number of nearby lamps changes.
const vertexShader=`
  attribute vec4 centerView, colour;
  varying vec4 source, emission;
  uniform vec4 frustum;
  void main(){
    source=centerView;
    emission=colour;
    float z=-centerView.z;
    vec2 p=centerView.xy/max(z,.1);
    // Project the sphere conservatively from tangent bounds. The near
    // hemisphere may intersect the eye when standing below a street lamp.
    vec2 h=(abs(p)+1.)*centerView.w/max(z-centerView.w,.001);
    vec2 a=clamp((p-h)/frustum.xy-frustum.zw,-1.,1.);
    vec2 b=clamp((p+h)/frustum.xy-frustum.zw,-1.,1.);
    gl_Position=vec4(mix(a,b,position.xy),0.,1.);
  }`
const fragmentShader=viewDepth+`
  varying vec4 source, emission;
  uniform sampler2D image;
  uniform vec2 pixel;
  uniform vec4 frustum;
  uniform vec3 up,skyFill;
  uniform float wet,high,air,film;
  void main(){
    vec2 uv=gl_FragCoord.xy*pixel;
    float z=distanceAt(uv);
    vec3 p=vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.)*z;
    vec3 delta=source.xyz-p;
    vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
    float d=dot(delta,delta);
    float reach=source.w*source.w;
    // Light scattered by damp air between the eye and the surface. Closed
    // form along the view ray, so near lamps have a round, soft glow.
    vec3 haze=vec3(0.);
    if(air>.0){
      float far=length(p);
      vec3 ray=p/far;
      float along=dot(source.xyz,ray);
      float h2=max(.03,dot(source.xyz,source.xyz)-along*along);
      float edge=max(0.,1.-h2/reach);
      float h=sqrt(h2);
      haze=emission.rgb*(emission.w*air*edge*edge*(atan((far-along)/h)+atan(along/h))/h);
    }
    if(!(d<reach)){
      if(air<=.0)discard;
      gl_FragColor=vec4(haze,1.);
      return;
    }
    vec3 l=delta*inversesqrt(max(d,.00001));
    float cone=smoothstep(-.2,.52,dot(l,up));
    float cosine=max(dot(l,normal),.0);
    float a=1.-d/(source.w*source.w);
    vec3 base=texture2D(image,uv).rgb;
    float fade=a*a*(.1+.90*cone);
    float k=fade*emission.w/(3.5+d);
    vec3 illum=k*(.016+min(base*1.38,vec3(.26)))*(.14+.86*cosine);
    if(film>.0){
      // Undo the night sky's fill to recover the surface's own colour, so
      // a lamp lights pale stone and dark asphalt by the right amounts.
      vec3 albedo=min(base*3.1416/max(skyFill,vec3(.02)),vec3(.42));
      illum=k*(.006+.42*albedo)*(.10+.90*cosine);
    }
    if(high>.0){
      // A soft shoulder where the existing fixture meets the pavement.
      // Keep the screen-space light bounded by its compiled position/range.
      illum*=1.+high*(.21+.18*(1.-a))*cone;
    }
    if(wet>.01){
      float flatness=smoothstep(.72,.96,dot(normal,up));
      vec3 halfVector=normalize(l-normalize(p));
      // A long shallow lobe on damp ground and a smaller, brighter centre.
      float spec=pow(max(0.,dot(halfVector,normal)),26.);
      illum+=wet*flatness*k*spec*(.19+.57*spec*spec);
      if(high>.0){
        // Grazing light spreads along the reflection, across fewer stones
        // sideways. Reject silhouette edges using the surface normal.
        vec3 across=cross(normal,normalize(p));
        float lateral=dot(across,halfVector);
        float lobe=exp(-116.*lateral*lateral)*sqrt(spec);
        illum+=high*wet*flatness*k*lobe*(.14+.26*spec);
      }
    }
    gl_FragColor=vec4(illum*emission.rgb+haze,1.);
  }`

const COUNT=160
export function localLights(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
                            city:LightCity|undefined,shared:Inputs){
  const map=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
  const g=new T.InstancedBufferGeometry()
  const centres=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  const colours=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
  g.setAttribute('centerView',centres)
  g.setAttribute('colour',colours)
  g.setIndex([0,1,2,2,1,3])
  const up=new T.Vector3(),v=new T.Vector3()
  const params={...shared,up:{value:up},wet:{value:0},air:{value:0}}
  const shader=new T.ShaderMaterial({uniforms:params,vertexShader,fragmentShader,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false})
  const mesh=new T.Mesh(g,shader),screen=new T.Camera()
  mesh.frustumCulled=false
  const empty=new T.DataTexture(new Uint8Array(4),1,1)
  empty.needsUpdate=true
  shared.spill.value=empty
  let count=0,limit=80,sight=82
  function send(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number){
    if(count===limit)return
    v.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
    const lengthSq=v.lengthSq()
    if(v.z>reach||lengthSq>sight**2)return
    if(Math.abs(v.x)-reach>Math.max(0,reach-v.z)*shared.frustum.value.x*1.12)return
    const weight=watt*(1-T.MathUtils.smoothstep(lengthSq,(sight*.573)**2,sight**2))
    if(weight<=.004)return
    centres.setXYZW(count,v.x,v.y,v.z,reach)
    colours.setXYZW(count,r,g,b,weight)
    count++
  }
  function draw(ctx:LightTime,w:number,h:number){
    const wet=ctx.weather==='rain'?1:0
    count=0
    // High keeps the row of lamps down the street lit.
    sight=shared.film.value>0?150:82
    limit=shared.film.value>0?COUNT:80
    const glow=Math.max(ctx.night,wet*.94)
    if(glow>.002&&city){
      if(city.layers.landmarks.visible)for(const item of city.square)
        if(item.group.visible&&item.lamps)for(const light of item.lamps){
          const [x,y,z,range,power,r,g,b]=light
          send(x,y,z,range,glow*power,r,g,b)
        }
      if(city.layers.objects.visible&&ctx.night>.005){
        for(const row of city.active.values()){
          const lamps=row.props?.userData.lamps
          if(!lamps||shared.high.value>0&&row.props?.visible===false)continue
          if((Math.abs(camera.position.x-row.tile.x-96)>180) ||
             (Math.abs(camera.position.z-row.tile.z-96)>180))continue
          for(const [x,y,z,range,watt,r,g,b] of lamps)send(x,y,z,range,watt*ctx.night,r,g,b)
        }
      }
      if(ctx.dynamicLamps){
        for(let i=0;i<ctx.dynamicLamps.length;i++){
          const [x,y,z,range,watt,r,g,b]=ctx.dynamicLamps[i]
          send(x,y,z,range,watt,r,g,b)
        }
      }
    }
    shared.spill.value=count?map.texture:empty
    shared.hasSpill.value=count?1:0
    if(!count)return
    map.setSize(w,h)
    centres.needsUpdate=colours.needsUpdate=true
    g.instanceCount=count
    up.set(0,1,0).transformDirection(camera.matrixWorldInverse)
    params.wet.value=wet
    params.air.value=shared.film.value>0?ctx.night*(ctx.weather==='mist'?.0011:wet||ctx.weather==='snow'?.0007:.0003):0
    renderer.setRenderTarget(map)
    const old=renderer.getClearColor(vColor),alpha=renderer.getClearAlpha()
    renderer.setClearColor(0,0)
    try{
      renderer.render(mesh,screen)
    }finally{
      renderer.setClearColor(old,alpha)
    }
  }
  const vColor=new T.Color()
  function dispose(){g.dispose();shader.dispose();map.dispose();empty.dispose()}
  return {draw,dispose}
}
