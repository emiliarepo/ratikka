import * as T from 'three'
import {Batch,paint,type Ink,type Vertex} from '../../../render/mesh.js'

export const tile=1,glass=2,lamp=3,soffit=4,paving=5
export const cream=0xe7e3d8,frame=0xefece0,steel=0x475159,sill=0x94938c
export class Parts extends Batch {
  private kinds:number[]=[]
  kind=0
  override vertex(p:Vertex,color:Ink){
    super.vertex(p,color)
    this.kinds.push(this.kind)
  }
  panel(x:number,z:number,w:number,lo:number,hi:number,color:number,kind=0){
    this.kind=kind
    this.quad([x,lo,z],[x+w,lo,z],[x+w,hi,z],[x,hi,z],color)
    this.kind=0
  }
  box(x:number,z:number,w:number,d:number,lo:number,hi:number,color:number,kind=0){
    this.kind=kind
    this.axis({x,y:0,z,tx:0,tz:-1},0,(hi+lo)/2,0,w,hi-lo,d,color)
    this.kind=0
  }
  build(group:T.Group,material:T.Material,name:string,shadow=false){
    const mesh=this.add(group,material,name,shadow)
    if(!mesh)throw Error('Missing Olympia geometry')
    mesh.geometry.setAttribute('finish',new T.Uint8BufferAttribute(this.kinds,1))
    return mesh
  }
}

// One opaque pass. All coordinates here are metres in the terminal frame.
// Fade the clinker joints before they can sparkle through the tram window.
export function finish(night:{value:number}){
  const mat=paint()
  mat.onBeforeCompile=shader=>{
    shader.uniforms.olympiaNight=night
    const varying='varying vec4 vOlympia;\n'
    shader.vertexShader=varying+'attribute float finish;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvOlympia=vec4(position,finish);')
    shader.fragmentShader=varying+`
      uniform float olympiaNight;
      float fleck(vec2 cell){
        vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float joint(vec2 q){
        vec2 f=abs(fract(q)-.5);
        vec2 w=max(fwidth(q),vec2(.001));
        vec2 g=smoothstep(.467-w*.55,.467+w*.55,f);
        return max(g.x,g.y)*(1.-smoothstep(.35,1.1,max(w.x,w.y)));
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 p=vOlympia.xyz;
      float k=vOlympia.w,n=olympiaNight;
      vec2 uv=vec2(p.x+p.z,p.y);
      // Soft spill at the lintel and brushed-metal sliding door frames.
      float vestibule=(1.-smoothstep(5.2,6.,abs(p.x-40.39)))*
        (1.-smoothstep(2.4,3.5,abs(p.z-3.4)))*step(p.y,11.78);
      outgoingLight+=n*vestibule*diffuseColor.rgb*vec3(.39,.29,.19);
      if(k>.5 && k<1.5){
        vec2 q=uv/vec2(.31,.196);
        float tone=fleck(floor(q))-.5;
        float detail=1.-smoothstep(.38,1.1,length(fwidth(q)));
        outgoingLight*=1.+tone*detail*vec3(.24,.32,.4)-.25*joint(q);
        outgoingLight*=1.-.12*joint(q/vec2(4.,6.));
      }else if(k>1.5 && k<2.5){
        float a=uv.x*.46;
        float bay=fleck(vec2(floor(a),floor(p.y*.16)));
        float inner=smoothstep(8.7,11.85,p.y);
        float stripe=step(.16,fract(a*.72+.2))*(1.-smoothstep(.025,.092,abs(p.y-11.12)));
        float room=.28+.64*step(.14,fract(a))+.08*bay;
        float counter=step(p.y,9.52+.39*bay)*step(.25,fract(uv.x*.232));
        float nearDoor=1.-smoothstep(4.,12.,abs(p.x-40.4));
        float lit=(.32+.6*bay+.37*nearDoor)*(1.-.58*counter);
        vec3 sky=mix(vec3(.022,.035,.045),vec3(.16,.27,.39),inner);
        float hall=step(.0,p.z)*step(8.,p.y)*step(p.y,12.);
        float reflection=1.-smoothstep(.0,.08,abs(p.y-9.78-.04*sin(uv.x*1.6)));
        float rail=1.-smoothstep(.014,.035,abs(p.y-9.24));
        float treeline=smoothstep(.04,.11,p.y-10.05+.19*bay+.07*sin(uv.x*2.7));
        sky*=.47+.53*treeline;
        outgoingLight=outgoingLight*.39+sky*(.54+.15*bay)*(1.-.94*n);
        outgoingLight+=hall*(1.-n)*(.08*reflection+.13*stripe+.064*rail);
        // Hints of the departure boards, lamps and counters behind the doors.
        float board=step(.22,fract(uv.x*.46))*step(10.27,p.y)*step(p.y,10.71);
        board*=1.-smoothstep(4.,6.,abs(p.x-40.4));
        float close=1.-smoothstep(.028,.13,length(fwidth(uv)));
        float typebar=step(.67,fract(p.y*13.))*step(.38,fract(uv.x*7.));
        vec3 display=vec3(.015,.07,.155)+vec3(.47,.45,.28)*mix(.25,typebar,close);
        float veneer=step(9.03,p.y)*step(p.y,9.71)*step(.38,fract(a*.72));
        outgoingLight+=vec3(.072,.048,.03)*veneer*hall;
        outgoingLight+=vec3(1.,.61,.28)*lit*room*((.13+.39*inner)*n+.042*hall+stripe*(.07+.55*n));
        outgoingLight=mix(outgoingLight,display,hall*board*(.32+.43*n));
      }else if(k>2.5 && k<3.5){
        outgoingLight+=vec3(1.,.77,.47)*(.18+n*2.15);
      }else if(k>3.5 && k<4.5){
        float pool=max(0.,1.-abs(p.z-7.35)*.27);
        pool=max(pool,.47*step(44.,p.x));
        outgoingLight+=vec3(.31,.185,.092)*n*(.23+pool*pool);
      }else if(k>4.5){
        if(abs(p.x-40.4)>8.95 || p.z<.31 || p.z>10.47)discard;
        vec2 q=p.xz/vec2(.32,.54);
        float band=min(abs(p.x-40.4),abs(p.z-5.3));
        outgoingLight*=1.+.13*(fleck(floor(q))-.5)-.27*joint(q);
        if(band<.13)outgoingLight*=vec3(1.09,.77,.63);
        float grate=1.-smoothstep(.012,.065,fwidth(p.x));
        if(p.z<4.35 && abs(p.x-40.4)<5.22){
          outgoingLight*=.41+.13*grate*(smoothstep(.2,.8,fract(p.x*17.))-.5);
        }
        if(abs(p.z-4.39)<.05)outgoingLight*=.32+.28*grate*(step(.43,fract(p.x*21.))-.5);
        float pool=1.-smoothstep(0.,6.,length((p.xz-vec2(40.4,4.))*vec2(.68,1.)));
        outgoingLight+=vec3(.22,.135,.064)*pool*n;
      }
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey=()=>'olympia-1'
  return mat
}
