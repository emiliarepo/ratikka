import type {atelier} from '../asema/atelier.js'

// The folded screen is opaque. Shade the inner galleries and frit on the
// same surface to avoid sorting dozens of translucent fins in a moving cab.
export function light(materials: ReturnType<ReturnType<typeof atelier>['finish']>){
  const {window,fold,lamp,red,stone}=materials
  if(!window || !fold || !lamp || !red || !stone)throw new TypeError('Incomplete Tripla lighting materials')
  const dusk={value:0}
  const screens: [string,typeof window][]=[['window',window],['fold',fold]]
  for(const [name,mat] of screens){
    mat.customProgramCacheKey=()=> 'pasila-'+name
    mat.onBeforeCompile=shader=>{
      shader.uniforms.pasilaDusk=dusk
      shader.vertexShader='varying vec3 localMetres;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nlocalMetres=position;')
      shader.fragmentShader='varying vec3 localMetres; uniform float pasilaDusk;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=localMetres;
        float tilt=normalize(vViewPosition).x;
        float u=p.x+p.z+.15*p.y+tilt*2.;
        float sky=.5+.5*sin(u*.155+.7*sin(.9*u));
        float sun=pow(max(0.,cos(.41*u+.09*p.y)),32.);
        float slope=smoothstep(.35,.68,fract(u*.062+.016*p.y));
        diffuseColor.rgb*=.72+.35*sky+.28*slope;
        diffuseColor.rgb+=vec3(.21,.23,.24)*sun*sky;
        ${name==='fold'?`
          if(p.y<31.){
            vec2 grid=vec2(p.z+p.x,p.y)*vec2(3.82,3.4);
            vec2 footprint=fwidth(grid);
            grid.x+=.5*mod(floor(grid.y),2.);
            vec2 point=fract(grid)-.5;
            float toss=fract(sin(dot(floor(grid),vec2(17.2,28.5)))*271.92);
            float detail=1.-smoothstep(.08,1.15,max(footprint.x,footprint.y));
            float radius=.18+toss*.3;
            float aa=max(.025,.43*length(footprint));
            float d=length(point);
            float hole=1.-smoothstep(radius-aa,radius+aa,d);
            float edge=1.-smoothstep(0.,.11+aa,abs(d-radius));
            float gleam=max(0.,point.y*.9+point.x*.7)*edge;
            float seam=abs(fract((p.x+p.z)*.73)-.5);
            float fold=sin((p.x+p.z)*15.+2.*sin(p.y*8.));
            float field=mix(.53,.79-.65*hole+gleam*.86,detail);
            field+=.065*fold*(1.-smoothstep(.2,.8,max(footprint.x,footprint.y)));
            field-=.08*(1.-smoothstep(.0,.023+footprint.x*.16,seam))*detail;
            diffuseColor.rgb=vec3(.92,.948,.891)*field;
          }else{
          float storey=fract((p.y-38.)/5.38);
          float rail=smoothstep(.04,.14,storey)*(1.-smoothstep(.88,.96,storey));
          float edge=abs(fract((p.x+11.5)/2.1)-.5);
          float haze=.54+.53*edge+.27*rail;
          float rib=abs(fract(p.x*3.)-.5);
          haze*=1.-.14*(1.-smoothstep(.015,.072+fwidth(p.x),rib))*(1.-smoothstep(.04,.19,fwidth(p.x)));
          diffuseColor.rgb*=haze;
          totalEmissiveRadiance+=pasilaDusk*vec3(1.,.55,.236)*haze*
            (.19+.48*rail+.19*sky)*(1.-smoothstep(47.,56.,p.y)*.87);
          }
        `:`
          float blind=smoothstep(.07,.105,abs(fract((p.x+p.z)*.29)-.5));
          float interior=1.-.56*step(.76,fract(.33*p.y+.18*floor(u*.17)));
          diffuseColor.rgb*=.8+.2*blind;
          if(p.x>59.9 && p.y>37. && p.z< -40.){
            float band=smoothstep(.72,.86,sky);
            float wash=smoothstep(36.,57.,p.y);
            vec3 cloud=vec3(.18,.22,.24)*(.3+.7*band+wash*.38);
            diffuseColor.rgb+=cloud*(1.-pasilaDusk);
          }
          totalEmissiveRadiance+=pasilaDusk*(.025*vColor.rgb+
            vec3(1.,.61,.32)*interior*smoothstep(.14,.41,vColor.r)*(.53+.47*blind));
        `}
      `)
    }
  }
  return (state: number | {night?: number}=0)=>{
    const night=typeof state==='number'?state:state.night??0
    dusk.value=night
    lamp.emissive.setHex(0xffe6bf).multiplyScalar(.28+1.54*night)
    red.emissive.setHex(0xff3048).multiplyScalar(.27+night)
    stone.emissive.setHex(0x71899a).multiplyScalar(.018*night)
  }
}
