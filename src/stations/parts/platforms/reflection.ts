import {BEGIN,works,type Steps} from '../../../core/works.js'
import {waiting} from '../../../render/prime.js'
import {AmbientLight,Color,Group,LinearMipmapLinearFilter,Matrix4,Mesh,MeshBasicMaterial,Plane,
  PerspectiveCamera,Quaternion,Scene,Vector3,WebGLRenderTarget,type Object3D,type Texture,type WebGLRenderer} from 'three'
import {cityDepth,reversed} from '../../../render/depth.js'
import {drawReflection,reflectFloor} from '../../../render/rainlight/reflection.js'
import {stationFrame,type Station} from './frame.js'
import {exactCompiledIsland,type createStations} from './index.js'
import {tapiolaId} from '../../metro/tapiola/layout.js'

const stone=`
  uniform sampler2D platformImage;
  uniform mat4 platformClip;
  uniform float platformHeight;
  uniform float platformGloss;
  varying vec3 platformPoint;
  vec3 polishPlatform(vec3 base){
    if(platformGloss<=.0||abs(platformPoint.y-platformHeight)>.018)return base;
    vec4 projected=platformClip*vec4(platformPoint,1.);
    vec2 uv=projected.xy/max(.01,projected.w)*.5+.5;
    vec2 edge=min(uv,1.-uv);
    float valid=smoothstep(.0,.062,min(edge.x,edge.y))*step(.02,projected.w);
    vec3 ray=platformPoint-cameraPosition;
    float grazing=pow(1.-abs(normalize(ray).y),2.);
    float grain=texture2D(map,vMapUv).g;
    float blur=1.35+.9*grazing+.5*(1.-grain);
    vec2 smear=vec2(.0,.012+.008*grazing);
    uv+=vec2(.001,.006)*(grain-.68);
    vec3 image=textureLod(platformImage,uv,blur).rgb*.5+
      .25*(textureLod(platformImage,uv+smear,blur).rgb+textureLod(platformImage,uv-smear,blur).rgb);
    float strength=platformGloss*(.075+.25*grazing)*valid*(.72+.35*grain);
    return mix(base,image*(1.+.74*smoothstep(.62,1.,min(image.r,min(image.g,image.b)))),strength);
  }
`

export function platformReflections(renderer:WebGLRenderer,camera:PerspectiveCamera,stations:readonly Station[],models:ReturnType<typeof createStations>){
  const target=new WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter,
    ...(reversed(renderer)&&{depthTexture:cityDepth(renderer)})})
  const image={value:null as Texture|null},clip={value:new Matrix4()},gloss={value:0},height={value:0}
  const eye=new PerspectiveCamera(),pass=new Scene(),ambient=new AmbientLight(0xfff7f1,3.3)
  pass.background=new Color(0x413b39)
  const planes=[new Plane(new Vector3(0,1,0))]
  const floors=stations.flatMap(station=>{
    const room=station.id===tapiolaId?models.tapiola?.group:exactCompiledIsland(models,station)
    if(!room)return []
    let active=false
    room.traverse(o=>{
      if(!(o instanceof Mesh&&o.material instanceof MeshBasicMaterial&&o.material.userData.platformFloor&&o.material.map))return
      active=true
      const m=o.material,compile=m.onBeforeCompile,key=m.customProgramCacheKey()
      m.onBeforeCompile=(shader,renderer)=>{
        compile.call(m,shader,renderer)
        Object.assign(shader.uniforms,{platformImage:image,platformClip:clip,platformHeight:height,platformGloss:gloss})
        shader.vertexShader='varying vec3 platformPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\nplatformPoint=(modelMatrix*vec4(transformed,1.)).xyz;')
        shader.fragmentShader=shader.fragmentShader.replace('void main() {',stone+'\nvoid main() {').replace('#include <opaque_fragment>',
          'outgoingLight=polishPlatform(outgoingLight);\n#include <opaque_fragment>')
      }
      m.customProgramCacheKey=()=>key+'|platform-reflection'
      m.needsUpdate=true
    })
    if(!active)return []
    const {centre,length,half}=stationFrame(station)
    const [x,y,z]=centre
    return [{room,x,y,z,radius:length/2+half(0)+4}]
  })
  const position=new Vector3(),rotation=new Quaternion()
  let last:typeof floors[number]|undefined,age=0
  // The room without its lights needs shaders of its own. Compile them on the way there.
  const ready=new Set<typeof floors[number]>()
  let job:ReturnType<typeof works.add>|undefined
  function* compile(display:WebGLRenderer,floor:typeof floors[number],actors:()=>Object3D[]):Steps{
    const shapes:Mesh[]=[],one=new Group()
    for(const root of [floor.room,...actors()])root.traverse(o=>{if(o instanceof Mesh)shapes.push(o)})
    one.traverseVisible=()=>{}
    const programs=()=>display.info.programs??[],old=new Set(programs())
    for(let i=0;i<shapes.length;i+=8){
      const next=shapes.slice(i,i+8),saved=display.clippingPlanes,was=display.getRenderTarget()
      one.traverse=visit=>next.forEach(visit)
      pass.children.push(ambient)
      try{
        display.clippingPlanes=planes
        display.setRenderTarget(target)
        display.compile(one,eye,pass)
      }finally{
        pass.children.length=0
        display.setRenderTarget(was)
        display.clippingPlanes=saved
      }
      yield
      while(programs().filter(waiting).length>5)yield 'wait'
    }
    while(programs().some(waiting))yield 'wait'
    for(const p of [...programs()])if(!old.has(p)){p.getUniforms();yield}
    ready.add(floor)
    job=undefined
  }
  /** `now` when nobody sees this frame, or none came before it. */
  function update(display:WebGLRenderer,quality:number,actors:()=>Object3D[],now=false){
    const {x,y,z}=camera.position
    if(quality>0&&!now&&!job){
      const next=floors.find(f=>!ready.has(f)&&Math.abs(y-f.y)<20&&Math.hypot(x-f.x,z-f.z)<BEGIN)
      if(next)job=works.add(()=>compile(display,next,actors),works.secondsTo(BEGIN))
    }
    const here=quality>0&&floors.find(f=>f.room.visible&&y>f.y+.05&&y-f.y<6&&Math.hypot(x-f.x,z-f.z)<f.radius)
    if(!here||!now&&!ready.has(here)){last=undefined;gloss.value=0;return}
    const high=quality>1
    gloss.value=1-Math.max(0,y-here.y-3)/3
    if(here===last&&++age<(high?3:5)&&position.distanceToSquared(camera.position)<.49&&Math.abs(rotation.dot(camera.quaternion))>.997)return
    position.copy(camera.position)
    rotation.copy(camera.quaternion)
    last=here;age=0
    reflectFloor(camera,eye,here.y)
    eye.updateMatrixWorld()
    clip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    height.value=here.y
    target.setSize(high?384:256,high?216:144)
    const saved=display.clippingPlanes
    planes[0].constant=-here.y-.023
    image.value=null
    pass.children.push(ambient,here.room,...actors())
    try{
      display.clippingPlanes=planes
      drawReflection(display,pass,eye,target)
    }finally{
      display.clippingPlanes=saved
      image.value=target.texture
    }
  }
  return {update,dispose(){
    if(job)works.cancel(job)
    target.dispose()
  }}
}
