import type {MeshLambertMaterial} from 'three'

// Light falling down the walls from the under-eave fittings, with separate
// pools for the entrance piers. Keep the rig local to the building.
export function lighting(walls:MeshLambertMaterial[],glass:MeshLambertMaterial){
  const dusk={value:0}
  const varying='varying vec3 hallLocal;\n'
  const vertex=(source:string)=>varying+source.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nhallLocal=position;')
  for(const material of walls)material.onBeforeCompile=shader=>{
    shader.uniforms.hallDusk=dusk
    shader.vertexShader=vertex(shader.vertexShader)
    shader.fragmentShader=varying+'uniform float hallDusk;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=abs(hallLocal);
      float y=p.y;
      float endWall=smoothstep(42.15,42.57,p.z);
      float transept=1.-smoothstep(5.52,5.75,p.z);
      float street=smoothstep(7.7,8.,p.x);
      float doorway=max(transept*street,endWall);
      float offset=mix(p.z,p.x,endWall);
      float pier=abs(offset-2.03);
      float spots=1./(1.+pier*pier*.91+pow(abs(y-6.64)*.57,2.));
      float flood=.25+.92*spots+.45/(1.+pow(abs(y-11.35),2.));
      float eaves=.47+.23*cos(1.02*(p.z-7.11));
      float falloff=1.-smoothstep(0.,4.45,abs(y-6.23));
      float wash=mix(street*eaves*falloff, flood,doorway);
      #ifndef USE_MAP
        // Carry the brick coursing over the returns and the red arch stones.
        float red=step(diffuseColor.g*2.9,diffuseColor.r)*step(.083,diffuseColor.r);
        vec2 uv=vec2((hallLocal.x+hallLocal.z)*4.85,y*12.98);
        uv.x+=floor(uv.y)*.5;
        vec2 aa=max(vec2(.001),fwidth(uv));
        vec2 grout=1.-smoothstep(vec2(0.),aa+.081,abs(fract(uv+.5)-.5));
        float block=sin(dot(floor(uv),vec2(4.21,.86)));
        diffuseColor.rgb*=1.+red*(1.-smoothstep(.26,.64,aa.y))*(.145*max(grout.x,grout.y)+.066*block);
      #endif
      // Darker courses below the drip line, under the eaves and by the piers.
      float grime=.5+.3*sin(1.81*p.z)+.2*sin(4.5*p.z-.81*y);
      diffuseColor.rgb*=mix(.54+.2*grime,1.,smoothstep(2.21,3.54+.96*grime,y));
      float side=street*(1.-max(endWall,transept));
      float cornice=1.-smoothstep(.0,.38,abs(y-6.73));
      float reveal=1.-smoothstep(0.,.31,abs(p.z-5.67));
      diffuseColor.rgb*=1.-side*(.35*cornice+.25*reveal);

      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.817,.57)*(.036+hallDusk*wash);
    `)
  }
  glass.onBeforeCompile=shader=>{
    shader.vertexShader=vertex(shader.vertexShader)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=hallLocal;
      float u=p.x+p.z;
      float post=smoothstep(.013,.099,abs(fract(u*.31)-.47));
      float vault=.62+.38*smoothstep(.01,.12,abs(fract((p.y+.13*u)*.33)-.41));
      float sky=smoothstep(.09,.83,.5+.48*sin(u*1.1+.44*p.y));
      float shade=.56+.44*post;
      float counter=1.-smoothstep(3.21,3.98,p.y);
      float glow=.34+1.6*vColor.g+.23*sin(u*1.1);
      totalEmissiveRadiance*=shade*glow*vault*(1.-.6*counter);
      diffuseColor.rgb*=shade*(.69+.87*sky);
      totalEmissiveRadiance+=vec3(.039,.065,.09)*sky*shade;
    `)
  }
  return (night:number)=>{
    dusk.value=night
    glass.emissive.setHex(0xffcb8a).multiplyScalar(.016+.89*night)
  }
}
