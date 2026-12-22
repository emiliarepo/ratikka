import * as T from 'three'

/** Breath, falling sand, sand lying on the rail, snow thrown by a plough and sparks. */
export type Puff='breath'|'grain'|'trail'|'spray'|'dust'|'spark'
const kinds:readonly Puff[]=['breath','grain','trail','spray','dust','spark']
const COUNT=640

/** One draw call for everything small that drifts, falls or fades in winter. */
export function createPuffs(){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3))
  g.setIndex([0,1,2,2,1,3])
  const rows=['born','motion','look'].map(name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,a)
    return a
  })
  g.instanceCount=COUNT
  const u={tm:{value:0},night:{value:0}}
  const material=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 born,motion,look;
      uniform float tm;
      varying vec2 at,own;varying float alpha,kind;
      void main(){
        own=born.xz*3.+born.w;
        float age=tm-born.w,life=motion.w;
        kind=look.z;at=position.xy*2.;
        float f=clamp(age/life,0.,1.);
        bool falls=kind==1.||kind==3.||kind==5.;
        // Air stops a puff within half a metre. Sand and snow just fall.
        vec3 p=born.xyz+motion.xyz*(falls?age:(1.-exp(-2.2*age))/2.2);
        if(falls)p.y-=4.9*age*age;
        float size=mix(look.x,look.y,sqrt(f));
        alpha=look.w*(kind==2.?1.-smoothstep(.7,1.,f):smoothstep(0.,.08,f)*(1.-f)*(1.-.4*f));
        if(age<0.||age>=life){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 mv;
        if(kind==2.){
          vec2 d=normalize(motion.xz);
          p.xz+=d*position.x*size*3.4+vec2(-d.y,d.x)*position.y*size;
          mv=viewMatrix*vec4(p,1.);
        }else{
          mv=viewMatrix*vec4(p,1.);
          mv.xy+=position.xy*size;
        }
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      uniform float night;
      varying vec2 at,own;varying float alpha,kind;
      float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4758.5);}
      float wisp(vec2 p){
        vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        #include <logdepthbuf_fragment>
        float r=dot(at,at);
        // Torn edges keep a puff from reading as a ball.
        if(kind<.5||kind>2.5&&kind<4.5)r+=.9*(wisp(at*1.7+own)-.35)+.4*(wisp(at*4.3+own.yx)-.5);
        if(r>1.)discard;
        if(kind>4.5){
          gl_FragColor=vec4(mix(vec3(1.,.86,.5),vec3(1.,.36,.05),1.-alpha),smoothstep(0.,.3,alpha));
          #include <colorspace_fragment>
          return;
        }
        vec3 tone=kind>.5&&kind<2.5||kind>3.5?vec3(.52,.38,.21):vec3(.80,.85,.91);
        gl_FragColor=vec4(tone*mix(1.,.34,night),alpha*(kind>.5&&kind<1.5?1.:(1.-max(r,0.))*(1.-max(r,0.))));
        #include <colorspace_fragment>
      }`})
  const mesh=new T.Mesh(g,material)
  mesh.name='Hengitys ja hiekka'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.renderOrder=20
  mesh.visible=false
  // Seconds of the day do not fit a float exactly, so count from the last quiet moment.
  let next=0,epoch=0,until=-Infinity,first=COUNT,last=-1
  return {
    mesh,
    /** Start one puff at a clock time, which may lie a little ahead. */
    add(kind:Puff,clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number){
      if(clock>until||clock<epoch)epoch=clock-1
      rows[0].setXYZW(next,x,y,z,clock-epoch)
      rows[1].setXYZW(next,vx,vy,vz,life)
      rows[2].setXYZW(next,from,to,kinds.indexOf(kind),alpha)
      first=Math.min(first,next);last=Math.max(last,next)
      next=(next+1)%COUNT
      until=Math.max(until,clock+life)
    },
    update(clock:number,night:number){
      mesh.visible=clock<until&&clock>=epoch
      if(!mesh.visible)return
      u.tm.value=clock-epoch
      u.night.value=night
      if(last>=0)for(const a of rows){
        a.clearUpdateRanges()
        a.addUpdateRange(first*4,(last-first+1)*4)
        a.needsUpdate=true
      }
      first=COUNT;last=-1
    },
    clear(){
      until=-Infinity
      mesh.visible=false
      ;(rows[1].array as Float32Array).fill(0)
      first=0;last=COUNT-1
    },
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()},
  }
}
export type Puffs=ReturnType<typeof createPuffs>
