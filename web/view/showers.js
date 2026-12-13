import * as T from 'three'

// Tile a seeded 30 metre cube about the observer. World-space drift avoids
// gluing the drops to the windscreen. The opaque depth buffer hides indoor rain.
export function showers(scene){
  let state=1292
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const steps=4400, data=new Float32Array(steps*4)
  for(let i=0;i<steps;i++)data.set([rand()*30,rand()*30,rand()*30,rand()],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=steps
  const u={tm:{value:0},flakes:{value:0},night:{value:0},roof:{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec4 seed;
      uniform float tm,flakes,roof;
      varying float alpha;
      varying vec2 uv0;
      void main(){
        float snow=flakes;
        vec3 p=seed.xyz+vec3(1.43,-mix(11.9,1.08,snow)*(.83+seed.w*.26),-.64)*tm;
        p.xz+=snow*.53*vec2(sin(seed.y+.78*tm),cos(seed.z+tm));
        p=mod(p-cameraPosition+15.,30.)-15.;
        float range=length(p);
        alpha=smoothstep(mix(.17,2.1,roof),mix(1.3,3.8,roof),range)*
          (1.-smoothstep(10.,15.,range))*(.36+.6*seed.w);
        vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);
        mv.xy+=vec2(position.x*mix(.016,.043,snow),position.y*mix(.278,.044,snow))*(.68+seed.w*.76);
        mv.x-=position.y*(1.-snow)*.044;
        gl_Position=projectionMatrix*mv;
        uv0=vec2(position.x,position.y-.5);
      }
    `,
    fragmentShader:`
      uniform float night,flakes;
      varying float alpha;
      varying vec2 uv0;
      void main(){
        float v=alpha*(1.-smoothstep(.15,.55,length(uv0)))*mix(.44,.9,flakes);
        gl_FragColor=vec4(mix(vec3(.81,.88,.95),vec3(.46,.61,.8),night),v);
        #include <colorspace_fragment>
      }
    `
  })
  const rain=new T.Mesh(g,mat)
  rain.name='Sade'
  rain.renderOrder=9000
  rain.frustumCulled=false
  scene.add(rain)
  return function update(ctx,g){
    rain.visible=ctx.weather==='rain'||ctx.weather==='snow'
    if(!rain.visible)return
    u.tm.value=ctx.time
    u.night.value=ctx.night
    u.flakes.value=ctx.weather==='snow'?1:0
    u.roof.value=['cab','saloon','aisle'].includes(g.view)?1:0
  }
}
