import {Float32BufferAttribute,type BufferGeometry,type Mesh} from 'three'
import {studyWeather,type DeckUniforms} from '../bridges/finish.js'
import {paint,type Batch,type Vertex,type Ink} from '../view/mesh.js'

export type PavingWeather={u?:DeckUniforms}

// Coordinates stay in the surveyed deck frame. Distances to both sides of
// each strip follow its taper, even on the approaches and under the paint.
export function paving(batch:Batch){
  const lanes:number[]=[]
  function face(p:Vertex,q:Vertex,r:Vertex,t:Vertex,id:number,color:Ink){
    while(lanes.length<batch.p.length)lanes.push(0,0,0)
    const a=q[2]-p[2],b=r[2]-t[2]
    lanes.push(id,0,a,id,a,0,id,b,0,id,0,b)
    batch.quad(p,q,r,t,color)
  }
  function bind(mesh:Mesh<BufferGeometry>){
    while(lanes.length<batch.p.length)lanes.push(0,0,0)
    mesh.geometry.setAttribute('section',new Float32BufferAttribute(lanes,3))
  }
  return {face,bind}
}

const common=`
varying vec2 deckPoint;
varying vec3 strip;
`
const head=common+`
uniform sampler2D grains;
uniform float rain,snow;
uniform vec3 skyMid;
float band(float x,float halfWidth,float aa){
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(x));
}
float repeatDist(float x,float size){
  return abs(mod(x+.5*size,size)-.5*size);
}
`
const finish=`
if(strip.x>.5){
  vec2 p=deckPoint;
  float aa=max(.002,.55*max(fwidth(p.x),fwidth(p.y)));
  float closeUp=1.-smoothstep(.035,.18,aa);
  float nearEdge=min(strip.y,strip.z);
  float width=strip.y+strip.z;
  float grit=texture2D(grains,p*.31).r-.5;
  float wear=texture2D(grains,p*.022).g-.5;
  float stain=texture2D(grains,p*.0037).b-.5;
  vec3 stone=diffuseColor.rgb;
  float cover=.55;
  if(strip.x<1.5){
    // Sandblasted granite in a stepped pattern with alternating returns.
    vec2 cell=p*vec2(1.25,2.5);
    float course=floor(cell.y);
    cell.x+=.5*abs(mod(course,12.)-6.);
    float shade=textureLod(grains,(floor(cell)+.5)/256.,0.).g;
    float ribbon=mod(floor(cell.x)+floor(course/12.)*3.,6.);
    vec2 joint=abs(fract(cell)-.5)*vec2(.8,.4);
    float mortar=min(.4-joint.x,.2-joint.y);
    stone*=1.+closeUp*((shade-.5)*.49-.43*band(mortar,.007,aa));
    stone*=1.-.24*(1.-smoothstep(.05,.4,aa))*step(4.5,ribbon);
    if(width<8.&&p.y>14.&&p.y<21.){
      stone=mix(stone,vec3(.42,.4,.37),band(strip.y,.19,aa));
      stone*=1.-.62*closeUp*band(strip.y-.24,.036,aa);
    }
    // Linear drainage at the taxi court and an inset approach to the doors.
    if(p.x> -9.&&p.x<58.&&p.y< -20.){
      float d=min(abs(p.y+46.),min(abs(p.x-53.),abs(p.y+26.)));
      float slot=band(d,.092,aa);
      float grate=band(repeatDist(p.x+p.y,.058),.012,aa);
      stone=mix(stone,vec3(.055,.041,.035)*(.62+grate),slot*closeUp);
      float guide=band(p.x-49.,.19,aa)*step(p.y,-46.);
      stone*=1.-guide*(.3+.26*closeUp*band(repeatDist(p.x,.056),.012,aa));
      if(p.x>10.&&p.x<45.){
        float bay=repeatDist(p.x-10.,2.5);
        float end=abs(abs(p.y+34.6)-5.6);
        float line=max(band(bay,.047,aa)*step(end,1.1),band(end,.047,aa)*step(bay,.36));
        stone=mix(stone,vec3(.69,.67,.59),line*.78*closeUp);
      }
    }
  }else if(strip.x<2.5){
    // Carriageways. Keep both tyre paths and lane lines clear of the zebras.
    cover=.1;
    float count=p.y<0.?(p.x> -11.&&p.x<68.?3.:2.):(p.x> -11.?2.:1.);
    float lane=width/count;
    float track=abs(repeatDist(strip.y,lane)-lane*.5);
    stone*=1.+.21*stain-.19*band(track-.84+wear*.06,.155,.14+aa);
    stone*=.68+.32*smoothstep(0.,.42,nearEdge);
    float edgeLine=band(nearEdge-.19,.052,aa);
    float divider=step(1.5,count)*band(repeatDist(strip.y,lane),.06,aa)*step(.5,nearEdge);
    float dash=band(repeatDist(p.x,9.),1.5,.04+aa);
    float clear=min(abs(p.x+147.46)-3.,min(abs(p.x+11.)-4.,abs(p.x-68.)-3.));
    float line=max(edgeLine,divider*dash)*smoothstep(0.,.08,clear);
    stone=mix(stone,vec3(.71,.69,.62),line*(.84+.23*wear)*(1.-smoothstep(.09,.34,aa)));
    float drain=band(nearEdge-.075,.042,aa);
    stone*=1.-.67*drain*closeUp;
    float lid=length(vec2(repeatDist(p.x+3.,28.),strip.y-.83));
    float casting=band(lid,.316,aa);
    float ribs=band(repeatDist(p.x+p.y,.075),.015,aa);
    stone=mix(stone,vec3(.048,.045,.043)*(.76+.4*ribs+.55*band(lid-.27,.016,aa)),casting*closeUp);
  }else if(strip.x<3.5){
    cover=.16;
    stone*=.76+.24*smoothstep(.03,.29,nearEdge);
    float stripe=band(nearEdge-.065,.036,aa);
    stone=mix(stone,vec3(.58,.57,.53),stripe*closeUp);
  }else{
    cover=.14;
    stone*=.85+.15*smoothstep(.0,.13,nearEdge);
  }
  stone*=1.+.56*grit+.26*wear+.16*stain;
  float wet=rain*(1.-snow);
  float grazing=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
  stone*=1.-.27*wet;
  stone=mix(stone,skyMid,wet*(.13+.14*stain)*grazing);
  diffuseColor.rgb=mix(stone,vec3(.79,.83,.88),snow*cover*smoothstep(-.43,.17,stain+.28*wear));
}
`

export function deckMaterial(weather?:PavingWeather|null){
  const u=weather?.u??studyWeather()
  const material=paint()
  material.onBeforeCompile=shader=>{
    for(const key of ['grains','rain','snow','skyMid'] as const)shader.uniforms[key]=u[key]
    shader.vertexShader=common+'attribute vec3 section;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ndeckPoint=position.xz;strip=section;')
    shader.fragmentShader=head+shader.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+finish)
  }
  if(!weather?.u)material.addEventListener('dispose',()=>u.grains.value.dispose())
  return material
}
