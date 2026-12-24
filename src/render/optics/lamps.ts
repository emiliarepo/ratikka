import * as T from 'three'
import {viewDepth} from './shaders.js'
import type {Weather} from '../weather.js'

export interface LightTime {night:number,weather:Weather,dynamicLamps?:readonly Lamp[],cabin?:{front:boolean}|null}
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
  rata?:{lamps:readonly Lamp[]}|null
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
  carSide:T.IUniform<T.Vector4>
  carAhead:T.IUniform<T.Vector4>
  pane:T.IUniform<T.Vector4>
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
// Light one settled surface per pixel, not the raw depth. A crown between two
// detail levels alternates their depths in a screen-door pattern, and a wire
// thinner than a pixel is hit and missed along its length. Normals and
// distances taken from either turn lamplight into dots.
// Pack it into 32 bits: 14 of logarithmic distance, then an octahedral normal
// in 9 and 9. Foliage has no normal and takes the spare code 511.
const surfaceShader=viewDepth+`
  varying vec2 vUv;
  uniform sampler2D image;
  uniform vec2 pixel;
  uniform vec4 frustum;
  vec3 at(vec2 uv){
    return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.)*distanceAt(uv);
  }
  vec3 slope(vec3 p,vec2 uv,vec2 d){
    vec3 a=at(uv+d)-p,b=p-at(uv-d);
    return abs(a.z)<abs(b.z)?a:b;
  }
  vec4 pack(vec3 n,float z){
    uvec2 q=uvec2(511u,0u);
    if(dot(n,n)>.25){
      n/=abs(n.x)+abs(n.y)+abs(n.z);
      vec2 o=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);
      q=uvec2(round((o*.5+.5)*510.));
    }
    uint v=uint(round(clamp(log2(1.+z)/12.,0.,1.)*16383.))<<18u|q.x<<9u|q.y;
    return vec4(v>>24u,v>>16u&255u,v>>8u&255u,v&255u)/255.;
  }
  void main(){
    vec2 uv=vUv;
    float z=distanceAt(uv);
    // Foliage writes zero alpha. Average its depth over the pattern and leave
    // out the normal, so a crown is lit as a volume.
    if(texture2D(image,uv).a<.98){
      float sum=0.,share=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 q=uv+vec2(x,y)*pixel;
        float d=distanceAt(q),w=(1.-min(texture2D(image,q).a,1.))*step(abs(d-z),9.)+.0001;
        sum+=d*w;
        share+=w;
      }
      gl_FragColor=pack(vec3(0.),sum/share);
      return;
    }
    // Something under about four pixels wide takes the light of what is behind.
    float gap=z+.3+.02*z,behind=z;
    vec2 shift=vec2(0.);
    for(int i=0;i<4;i++){
      vec2 d=(i==0?vec2(2.,0.):i==1?vec2(0.,2.):i==2?vec2(2.,2.):vec2(2.,-2.))*pixel;
      float a=distanceAt(uv+d),b=distanceAt(uv-d);
      if(min(a,b)>gap&&max(a,b)>behind){
        behind=max(a,b);
        shift=a>b?d:-d;
      }
    }
    uv+=shift;
    if(shift!=vec2(0.)&&texture2D(image,uv).a<.98){
      gl_FragColor=pack(vec3(0.),behind);
      return;
    }
    vec3 p=at(uv);
    vec3 n=cross(slope(p,uv,vec2(pixel.x,0.)),slope(p,uv,vec2(0.,pixel.y)));
    gl_FragColor=pack(n*inversesqrt(max(dot(n,n),1.e-18)),-p.z);
  }`
const fragmentShader=`
  varying vec4 source, emission;
  uniform sampler2D surface,image;
  uniform vec2 pixel;
  uniform vec4 frustum;
  uniform vec3 up,skyFill;
  uniform float wet,high,air,film,cabin;
  uniform vec4 carSide,carAhead,pane;
  // Average a crown's own colour over the pattern. Four linear taps cover it.
  vec3 crown(vec2 uv){
    vec4 sum=vec4(0.);
    for(int i=0;i<4;i++){
      vec4 c=texture2D(image,uv+(vec2(i&1,i>>1)-.5)*pixel);
      sum+=vec4(c.rgb,1.)*(1.001-min(c.a,1.));
    }
    return sum.rgb/sum.a;
  }
  void main(){
    vec2 uv=gl_FragCoord.xy*pixel;
    uvec4 b=uvec4(texture2D(surface,uv)*255.+.5);
    uint packed32=b.x<<24u|b.y<<16u|b.z<<8u|b.w,east=packed32>>9u&511u;
    vec3 p=vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.)*(exp2(float(packed32>>18u)*(12./16383.))-1.);
    vec3 delta=source.xyz-p;
    bool leaves=east==511u;
    vec2 o=vec2(east,packed32&511u)/255.-1.;
    vec3 normal=vec3(o,1.-abs(o.x)-abs(o.y));
    if(normal.z<0.)normal.xy=(1.-abs(o.yx))*vec2(o.x>=0.?1.:-1.,o.y>=0.?1.:-1.);
    normal=normalize(normal);
    float d=dot(delta,delta);
    float reach=source.w*source.w;
    // Light scattered by damp air between the eye and the surface. Closed
    // form along the view ray, so near lamps have a round, soft glow.
    vec3 haze=vec3(0.);
    if(air>.0){
      // The glow of a lamp right beside the eye would fill the picture. Seen
      // from less than 10 m, it looks as it does from there.
      float eye=length(source.xyz),push=max(1.,10./max(eye,.1)),range=length(p);
      vec3 ray=p/range;
      float far=range*push,along=dot(source.xyz,ray)*push;
      float h2=max(.03,eye*eye*push*push-along*along);
      float edge=max(0.,1.-h2/reach);
      float h=sqrt(h2);
      haze=emission.rgb*(emission.w*air*edge*edge*(atan((far-along)/h)+atan(along/h))/h);
    }
    // The tram's own roof keeps street lamps off its desk, seats and floor.
    float height=dot(p,up)+pane.w;
    bool roofed=cabin>.0&&abs(dot(p,carSide.xyz)+carSide.w)<1.5&&height>.25&&height<3.9&&abs(dot(p,carAhead.xyz))<cabin;
    if(!(d<reach)||roofed){
      if(air<=.0)discard;
      gl_FragColor=vec4(haze,1.);
      return;
    }
    vec3 l=delta*inversesqrt(max(d,.00001));
    float cone=smoothstep(-.2,.52,dot(l,up));
    float cosine=leaves?.5:max(dot(l,normal),.0);
    float a=1.-d/(source.w*source.w);
    vec3 base=leaves?crown(uv):texture2D(image,uv).rgb;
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
    if(wet>.01&&!leaves){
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

/** Every lamp that is lit around the eye, with its power now. */
export function eachLamp(city:LightCity,ctx:LightTime,eye:T.Vector3,shownOnly:boolean,visit:(...lamp:Lamp)=>void){
  const glow=Math.max(ctx.night,ctx.weather==='rain'?.94:0)
  if(glow<=.002)return
  for(const [x,y,z,range,power,r,g,b] of city.rata?.lamps??[])visit(x,y,z,range,ctx.night*power,r,g,b)
  if(city.layers.landmarks.visible)for(const item of city.square)
    if(item.group.visible&&item.lamps)for(const [x,y,z,range,power,r,g,b] of item.lamps)visit(x,y,z,range,glow*power,r,g,b)
  if(city.layers.objects.visible&&ctx.night>.005)for(const row of city.active.values()){
    const lamps=row.props?.userData.lamps
    if(!lamps||shownOnly&&row.props?.visible===false)continue
    if(Math.abs(eye.x-row.tile.x-96)>180||Math.abs(eye.z-row.tile.z-96)>180)continue
    for(const [x,y,z,range,watt,r,g,b] of lamps)visit(x,y,z,range,watt*ctx.night,r,g,b)
  }
  for(const lamp of ctx.dynamicLamps??[])visit(...lamp)
}

const COUNT=160,POOL=1024,REST=20_000
export function localLights(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,
                            city:LightCity|undefined,shared:Inputs){
  // A phone keeps lamplight in 4 bytes a pixel, not 8, which pays for the
  // surface. Nothing reads its alpha.
  const map=new T.WebGLRenderTarget(1,1,{depthBuffer:false,...matchMedia('(pointer:coarse)').matches?
    {format:T.RGBFormat,type:T.UnsignedInt101111Type}:{type:T.HalfFloatType}})
  const surface=new T.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  // Both take memory from the first lit lamp until lamps have been off for a while.
  // A timer also covers a pause or a setting that skips this pass.
  let used=0,timer:ReturnType<typeof setTimeout>|undefined
  function rest(){
    const left=used+REST-performance.now()
    timer=left>0?setTimeout(rest,left):undefined
    if(timer)return
    map.dispose()
    surface.dispose()
  }
  const screenGeometry=new T.BufferGeometry()
  screenGeometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const settle=new T.ShaderMaterial({uniforms:{...shared},fragmentShader:surfaceShader,depthTest:false,depthWrite:false,
    blending:T.NoBlending,vertexShader:'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position,1.);}'})
  const settler=new T.Mesh(screenGeometry,settle)
  settler.frustumCulled=false
  const g=new T.InstancedBufferGeometry()
  const centres=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  const colours=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
  g.setAttribute('centerView',centres)
  g.setAttribute('colour',colours)
  g.setIndex([0,1,2,2,1,3])
  const up=new T.Vector3(),v=new T.Vector3()
  const params={...shared,up:{value:up},wet:{value:0},air:{value:0},cabin:{value:0},
    surface:{value:surface.texture}}
  const shader=new T.ShaderMaterial({uniforms:params,vertexShader,fragmentShader,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false})
  const mesh=new T.Mesh(g,shader),screen=new T.OrthographicCamera()
  mesh.frustumCulled=false
  const empty=new T.DataTexture(new Uint8Array(4),1,1)
  empty.needsUpdate=true
  shared.spill.value=empty
  let count=0,limit=80,sight=82
  // View position, reach, colour and power of each lamp in sight, then its distance squared.
  const pool=new Float32Array(POOL*9),order:number[]=[]
  let found=0
  function send(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number){
    if(found===POOL)return
    v.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
    const lengthSq=v.lengthSq()
    if(v.z>reach||lengthSq>sight**2)return
    if(Math.abs(v.x)-reach>Math.max(0,reach-v.z)*shared.frustum.value.x*1.12)return
    const i=found++*9
    pool[i]=v.x;pool[i+1]=v.y;pool[i+2]=v.z;pool[i+3]=reach
    pool[i+4]=r;pool[i+5]=g;pool[i+6]=b;pool[i+7]=watt;pool[i+8]=lengthSq
  }
  // A busy street has more lamps than the pass draws. Keep the nearest and
  // draw in the fade, so the farthest lamp is dark before it drops out.
  function choose(){
    order.length=found
    for(let i=0;i<found;i++)order[i]=i*9
    let end=sight**2
    if(found>limit){
      order.sort((a,b)=>pool[a+8]-pool[b+8])
      end=pool[order[limit]+8]
    }
    for(let k=0;k<found&&count<limit;k++){
      const i=order[k]
      const weight=pool[i+7]*(1-T.MathUtils.smoothstep(pool[i+8],end*.573**2,end))
      if(weight<=.004)continue
      centres.setXYZW(count,pool[i],pool[i+1],pool[i+2],pool[i+3])
      colours.setXYZW(count,pool[i+4],pool[i+5],pool[i+6],weight)
      count++
    }
  }
  function draw(ctx:LightTime,w:number,h:number){
    const wet=ctx.weather==='rain'?1:0
    count=found=0
    // High keeps the row of lamps down the street lit.
    sight=shared.film.value>0?150:82
    limit=shared.film.value>0?COUNT:80
    if(city){
      eachLamp(city,ctx,camera.position,shared.high.value>0,send)
    }
    choose()
    shared.spill.value=count?map.texture:empty
    shared.hasSpill.value=count?1:0
    if(!count)return
    used=performance.now()
    timer??=setTimeout(rest,REST)
    map.setSize(w,h)
    surface.setSize(w,h)
    renderer.setRenderTarget(surface)
    renderer.render(settler,screen)
    centres.needsUpdate=colours.needsUpdate=true
    g.instanceCount=count
    up.set(0,1,0).transformDirection(camera.matrixWorldInverse)
    params.wet.value=wet
    // Metres of car beside the eye. The road starts just past the windscreen.
    params.cabin.value=ctx.cabin?ctx.cabin.front?3.5:30:0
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
  function release(){
    clearTimeout(timer)
    timer=undefined
    map.dispose()
    surface.dispose()
  }
  function dispose(){
    clearTimeout(timer)
    for(const resource of [g,shader,map,empty,surface,screenGeometry,settle])resource.dispose()
  }
  return {draw,dispose,release}
}
