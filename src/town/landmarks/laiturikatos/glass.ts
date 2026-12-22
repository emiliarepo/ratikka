import * as T from 'three'

// One skin, seen from either side. UVs count panes, even on the end screens.
// Integrate the narrow glazing bars over a pixel before they become subpixel.
export function glazing(dusk: T.IUniform<number>) {
  const mat=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false})
  mat.forceSinglePass=true
  mat.onBeforeCompile=shader=>{
    shader.uniforms.dusk=dusk
    shader.vertexShader='varying vec2 tile; varying vec3 ray; varying vec3 norm;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        tile=uv;
        ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        norm=mat3(modelMatrix)*normal;
      `)
    shader.fragmentShader=`
      varying vec2 tile;
      varying vec3 ray;
      varying vec3 norm;
      uniform float dusk;
      float grid(float x,float w,float pixel){
        float dist=abs(fract(x+.5)-.5);
        float coverage=clamp((w-dist)/max(pixel,.0001)+.5,0.,1.);
        return mix(min(coverage,2.*w/max(pixel,.0001)),2.*w,smoothstep(.35,1.,pixel));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 px=fwidth(tile);
      float bar=max(grid(tile.x,.019,px.x),grid(tile.y,.014,px.y));
      float rib=grid(tile.y*.5,.014,px.y*.5);
      vec3 n=normalize(norm), v=normalize(ray);
      float grazing=pow(1.-abs(dot(n,v)),3.);
      vec3 r=reflect(v,n);
      float gleam=smoothstep(.52,.98,abs(r.y));
      float hash=fract(dot(floor(tile),vec2(.719,.381)));
      float facet=(hash-.5)*(1.-smoothstep(.15,.9,max(px.x,px.y)));
      vec3 blue=mix(vec3(.085,.245,.31),vec3(.57,.81,.87),gleam);
      blue+=vec3(.18,.21,.23)*facet+vec3(.14)*grazing;
      blue=mix(blue,vec3(.012,.036,.076)+vec3(.062,.079,.102)*gleam,dusk);
      vec3 steel=mix(vec3(.054,.11,.14),vec3(.28,.39,.43),rib);
      float frame=max(bar,rib);
      diffuseColor=vec4(mix(blue,steel*(1.-.72*dusk),frame),
        mix(.32+.45*grazing+.12*gleam+.14*facet,.97,frame));
    `)
  }
  return mat
}
