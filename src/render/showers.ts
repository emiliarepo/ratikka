import * as T from 'three'
import type {Sky,Weather} from './weather.js'

/** Two rooms in one frame, turned from the axes of the city, where nothing falls. */
export interface Shelter {x:number;z:number;cos:number;sin:number;boxes:readonly {u0:number;u1:number;v0:number;v1:number;top:number}[]}

// Tile a seeded 30 metre cube about the observer. World-space drift avoids
// gluing the drops to the windscreen. The opaque depth buffer hides indoor rain.
export function showers(scene:T.Scene,sky?:Sky,shelter?:Shelter){
  let state=1292
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const steps=2800, data=new Float32Array(steps*4)
  for(let i=0;i<steps;i++)data.set([rand()*30,rand()*30,rand()*30,rand()],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=steps
  const u={tm:{value:0},flakes:{value:0},night:{value:0},roof:{value:0},below:{value:0},
    frame:{value:new T.Vector4(shelter?.x,shelter?.z,shelter?.cos,shelter?.sin)},
    dry:{value:[0,1].map(i=>{const b=shelter?.boxes[i];return b?new T.Vector4(b.u0,b.v0,b.u1,b.v1):new T.Vector4()})},
    ceiling:{value:new T.Vector2(shelter?.boxes[0]?.top??-1e3,shelter?.boxes[1]?.top??-1e3)},
    high:sky?.u.high??{value:0},cover:sky?.u.cover??{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 seed;
      uniform float tm,flakes,roof,below,high,cover;
      uniform vec4 frame,dry[2];
      uniform vec2 ceiling;
      varying float alpha;
      varying vec2 uv0;
      float inside(vec2 q,vec4 room){vec2 a=step(room.xy,q)*step(q,room.zw);return a.x*a.y;}
      void main(){
        float snow=flakes;
        vec3 p=seed.xyz+vec3(1.43,-mix(11.9,1.08,snow)*(.83+seed.w*.26),-.64)*tm;
        p.xz+=snow*.53*vec2(sin(seed.y+.78*tm),cos(seed.z+tm));
        p=mod(p-cameraPosition+15.,30.)-15.;
        float range=length(p);
        alpha=smoothstep(mix(.17,2.1,roof),mix(1.3,3.8,roof),range)*
          (1.-smoothstep(10.,15.,range))*(.36+.6*seed.w);
        vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);
        if(high>.0&&snow<.5){
          // Project a short segment of the actual drop trajectory. Looking
          // sideways changes the wind slope, looking up shortens the streak.
          vec3 trail=mat3(viewMatrix)*vec3(-1.43,11.9*(.83+seed.w*.26),.64)*.019;
          vec2 axis=trail.xy-trail.z*mv.xy/min(mv.z,-.25);
          float extent=max(.0001,length(axis));
          vec2 across=vec2(axis.y,-axis.x)/extent;
          float width=(.007+.009*seed.w)*(.85+.15*smoothstep(1.,8.,range));
          mv.xy+=across*width*position.x+axis*min(1.,.064*range/extent)*position.y;
          alpha*=.70+.30*smoothstep(.04,.21,extent);
        }else{
          mv.xy+=vec2(position.x*mix(.016,.043,snow),position.y*mix(.278,.044,snow))*(.68+seed.w*.76);
          mv.x-=position.y*(1.-snow)*.044;
        }
        vec2 d=p.xz+cameraPosition.xz-frame.xy,q=vec2(d.x*frame.z-d.y*frame.w,d.x*frame.w+d.y*frame.z);
        vec2 under=step(vec2(p.y+cameraPosition.y),ceiling);
        alpha*=1.-max(under.x*inside(q,dry[0]),under.y*inside(q,dry[1]));
        alpha*=(1.-below)*(1.-high*smoothstep(.01,.92,cover));
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
        uv0=vec2(position.x,position.y-.5);
      }
    `,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      uniform float night,flakes,high;
      varying float alpha;
      varying vec2 uv0;
      void main(){
        #include <logdepthbuf_fragment>
        float v=alpha*(1.-smoothstep(.15,.55,length(uv0)))*mix(.50,.92,flakes);
        vec3 tint=mix(vec3(.81,.88,.95),vec3(.46,.61,.8),night);
        if(high>.0&&flakes<.5){
          tint=mix(vec3(.74,.82,.92),vec3(.21,.30,.42),night);
          v*=1.24-.48*uv0.y;
        }
        gl_FragColor=vec4(tint,v);
        #include <colorspace_fragment>
      }
    `
  })
  const rain=new T.Mesh(g,mat)
  rain.name='Sade'
  rain.renderOrder=9000
  rain.frustumCulled=false
  scene.add(rain)
  return function update(ctx:{time:number,night:number,weather:Weather,below?:number},g:{view:string}){
    // Walls hide only the drops behind them. Deep under the ground there are none.
    const below=ctx.below??0
    rain.visible=below<1&&(ctx.weather==='rain'||ctx.weather==='snow')
    if(!rain.visible)return
    u.below.value=below
    u.tm.value=ctx.time
    u.night.value=ctx.night
    u.flakes.value=ctx.weather==='snow'?1:0
    u.roof.value=['cab','saloon','aisle'].includes(g.view)?1:0
  }
}
