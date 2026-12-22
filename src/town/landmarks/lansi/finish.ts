import * as T from 'three'
import {Batch,type Ink,type Point,type Vertex} from '../../../render/mesh.js'
import type {Plan} from './site.js'

export const pearl=0xecf1ef,aluminium=0xc4d0d5,frame=0x30414d,seal=0x1d2b37,steel=0x667882
export const blue=0x6799a7,green=0x7ab1b0,smoke=0x486573,light=0xffe6b2
export class Shell {
  readonly metal=new Batch()
  readonly glass=new Batch()
  readonly lights=new Batch()
  constructor(readonly detail:boolean){}
}

export const at=([u,v]:Plan,y:number):Point=>[u,y,v]
export function panel(m:Batch,a:Plan,b:Plan,low:number,high:number,ink:Ink){
  m.quad(at(a,low),at(b,low),at(b,high),at(a,high),ink)
}
export function box(m:Batch,u:number,v:number,w:number,d:number,lo:number,hi:number,ink:Ink){
  m.axis({x:u,y:(lo+hi)*.5,z:v,tx:0,tz:-1},0,0,0,w,hi-lo,d,ink)
}
export function triangle(m:Batch,a:Vertex,b:Vertex,c:Vertex,ink:Ink){
  const n=m.p.length/3
  m.vertex(a,ink);m.vertex(b,ink);m.vertex(c,ink)
  m.i.push(n,n+1,n+2)
}

// Opaque curtain walls. An analytic horizon and a recessed layer for the
// lights and escalators give parallax without cubemaps, sorting or extra passes.
// Keep Three's fog, colour management and clipping in the shared renderer.
export function glazing(night:T.IUniform<number>){
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTwilight=night
    const varyings='varying vec3 vTerminal, vToEye, vWall;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTerminal = position;
      vWall = normal;
      vec3 eye = cameraPosition - (modelMatrix * vec4(position,1.0)).xyz;
      vToEye = (vec4(eye,0.0) * modelMatrix).xyz;
    `)
    shader.fragmentShader=varyings+'uniform float uTwilight;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p = vTerminal, n = normalize(vWall), eye = normalize(vToEye);
        vec3 ray = reflect(-eye,n);
        float angle = abs(dot(n,eye));
        float angle2 = (1.0-angle)*(1.0-angle);
        vec3 tint = diffuseColor.rgb;
        bool entrance = p.z < 0.1 && abs(p.x) < 15.01 && abs(n.z) > 0.8;
        bool doors = entrance && p.y < 7.5;
        float xx = abs(n.x)>0.8 ? p.z : p.x;
        vec2 shift = vec2(abs(n.x)>0.8 ? eye.z : eye.x,eye.y)/max(0.38,angle);
        vec2 uv = vec2(xx,p.y) - 3.2 * shift;
        vec2 farWall = vec2(xx,p.y) - 8.7 * shift;

        // A low quay skyline and foreground paving in the raked glass.
        float az = ray.x*16.3 + ray.z*22.2 + 0.32*xx;
        float face = floor(az);
        float block = fract(face*0.461 + floor(0.35*face)*0.783);
        float elevation = ray.y + (entrance && !doors ? 0.48 : 0.0);
        float skyline = smoothstep(-0.006,0.008,elevation - 0.115*block);
        float paving = smoothstep(-0.28,-0.14,elevation);
        float zenith = smoothstep(0.07,0.63,elevation);
        vec3 sky = mix(vec3(1.14,1.35,1.38),vec3(0.38,0.74,1.18),zenith);
        float windows = step(0.18,fract(az*5.0))*step(0.44,fract(elevation*37.0));
        float quay = 0.23 + block*0.44 - 0.14*windows;
        vec3 reflected = tint * mix(vec3(0.45),mix(vec3(quay),sky,skyline),paving);
        reflected += angle2 * vec3(0.12,0.19,0.21);

        float post = abs(fract(uv.x*0.137)-0.5);
        float frame = smoothstep(0.019,0.032,post);
        float floorLight = smoothstep(5.4,16.0,uv.y);
        float lamp = 0.0;
        float interior = mix(0.11,0.52,floorLight);
        if(entrance && !doors){
          // Two depths of vertical fins, the escalator flight, its handrail
          // and foreshortened strips of light in the suspended ceiling.
          float flight = abs(uv.y + 0.41*uv.x - 10.1);
          float rise = smoothstep(0.62,0.67,flight);
          float beam = abs(fract((farWall.x + farWall.y*0.29)*0.069)-0.5);
          float ceiling = smoothstep(11.9,12.1,farWall.y + 0.22*abs(farWall.x));
          interior *= (0.28+0.72*rise) * (0.54+0.46*smoothstep(0.039,0.051,beam));
          interior *= 0.63+0.37*ceiling;
          reflected *= (0.6+0.4*rise)*(0.72+0.28*frame);
          reflected += vec3(0.066,0.094,0.10)*(1.0-smoothstep(0.035,0.069,abs(flight-0.8)));
          float lampRow = abs(farWall.y-10.1-abs(farWall.x)*0.1);
          lamp = (1.0-smoothstep(0.025,0.08,lampRow)) * step(0.18,fract(farWall.x*0.49));
        }else{
          float row = abs(uv.y-14.4);
          lamp = (1.0-smoothstep(0.018,0.085,row)) * step(0.21,fract(uv.x*0.57));
          interior *= 0.48+0.52*smoothstep(0.09,0.115,fract(uv.x*0.273));
          if(doors){
            float desk = step(4.2,farWall.y)*step(farWall.y,6.1);
            interior = 0.028+0.12*desk+0.07*step(5.65,uv.y);
            lamp = (1.0-smoothstep(0.024,0.072,abs(uv.y-6.02)))*step(0.4,fract(uv.x*0.46));
          }
        }
        interior *= 0.27+0.73*frame;
        vec3 inside = vec3(0.014,0.041,0.06)+vec3(0.96,0.73,0.45)*interior;
        vec3 day = reflected*0.77 + interior*tint*0.68;
        vec3 night = 0.073*reflected+inside*(0.14+0.86*angle);
        diffuseColor.rgb = mix(day,night,uTwilight)
                        + vec3(0.92,0.77,0.56)*lamp*(0.14+uTwilight);
      `)
  }
  material.customProgramCacheKey=()=> 'lansi-curtain-wall-v1'
  return material
}
