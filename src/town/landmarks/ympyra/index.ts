import * as T from 'three'
type Point = readonly [x:number,y:number,z:number]
type Style = [paint:number,kind?:number,id?:number]

export const replacedIds = ['b792319']

// The two register circles are not quite concentric. Keep their common axis
// within 7 cm. Angles increase clockwise from east, heights are N2000.
const X=163.54, Z=-1166.22, bays=144, step=Math.PI*2/bays
const point=(i: number,r: number,y: number): Point=>[Math.cos(i*step)*r,y,Math.sin(i*step)*r]
const bronze=0x594e45, lip=0x9b9784, dark=0x292a2b, copper=0x83998d
const pane=1, patina=2, shop=3, lamp=4, fluting=5, timber=6

// One opaque pass. Retain the city's hemisphere, shadows, fog and exposure.
// Skylines in the glass are a procedural proxy. The reflected ray moves with
// the eye while the blinds and office partitions stay fixed to the sash.
function facade(night: T.IUniform<number>){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.55})
  m.onBeforeCompile=s=>{
    s.uniforms.uNight=night
    const shared='varying vec4 vPanel; varying vec3 vLocal;\n'
    s.vertexShader=shared+'attribute vec4 panel;\n'+s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvPanel=panel; vLocal=position;')
    s.fragmentShader=shared+`
      uniform float uNight;
      float rnd(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float grain(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),
                   mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);
      }
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uvp=vPanel.xy;
      float k=vPanel.z, id=vPanel.w;
      vec2 cell=vec2(id, 3.);
      float seed=rnd(cell), x=uvp.x, y=uvp.y;
      float foot=max(fwidth(x),fwidth(y));
      float fine=1.-smoothstep(.006,.022,foot);
      if(abs(k-2.)<.25){
        // Folded seams, dark runoff from the cap and blooms of verdigris.
        vec2 p=uvp+vec2(seed*57.,id);
        float bloom=.55*grain(p*vec2(5.,2.))+.3*grain(p*14.)+.15*grain(p*65.);
        float edge=min(x,1.-x);
        float wick=grain(p*vec2(47.,3.));
        float stain=smoothstep(.16,.91,bloom+.15*(seed-.5)-.24*y+.13*wick);
        outgoingLight*=mix(vec3(.68,.65,.63),vec3(.98,1.19,1.09),stain);
        outgoingLight*=.88+.20*wick+.10*seed;
        outgoingLight*=1.-.33*(1.-smoothstep(0.,.024+foot,edge))*fine;
        outgoingLight+=vec3(.08,.095,.07)*fine*(1.-smoothstep(.003,.012,abs(x-.022)))*(1.-uNight);
      }else if(abs(k-1.)<.25 || abs(k-3.)<.25){
        bool retail=k>2.;
        vec3 V=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float fres=pow(1.-abs(dot(V,normal)),3.);
        float az=atan(ray.x,ray.z)*5.;
        float h=ray.y+.024*(seed-.5);
        float block=rnd(vec2(floor(az),17.));
        float skyline=smoothstep(-.05,.02,h-.23*block);
        vec3 sky=vec3(.52,.67,.83);
        #ifdef USE_FOG
          sky=mix(fogColor,vec3(.18,.42,.71)*(1.-uNight),smoothstep(.0,.68,h));
        #endif
        vec3 reflection=mix(vec3(.045,.065,.085)*(.5+block)*(1.-.87*uNight),sky,skyline);
        reflection*=.68+.46*grain(vec2(az*1.6,h*18.));
        reflection*=mix(vec3(.53,.73,.94),vec3(.92,.97,1.),seed);
        float room=rnd(vec2(floor(id/3.),4.));
        float shade=rnd(vec2(id,7.));
        float blind=smoothstep(.99-shade*1.25,1.01-shade*1.25,y)*step(.55,shade);
        float slats=.95+.05*cos(y*300.)*(1.-smoothstep(.003,.016,fwidth(y)));
        float recess=1.-.48*smoothstep(.82,1.,y);
        vec3 inside=mix(vec3(.021,.028,.034),vec3(.27,.29,.28)*slats,blind);
        float lit=smoothstep(.68,.76,room)*(.6+.4*seed);
        // Parallax on an implied shallow display wall behind the glazing.
        vec3 eyeRay=inverseTransformDirection(-V,viewMatrix);
        vec3 worldN=inverseTransformDirection(normal,viewMatrix);
        float shift=dot(eyeRay.xz,vec2(-worldN.z,worldN.x))/max(.35,dot(V,normal));
        float sx=x+.36*shift;
        float strip=step(.16,sx)*step(sx,.84)*step(.48,y)*step(y,.505);
        if(retail){
          float shelfY=y+.17*eyeRay.y;
          float frame=step(.045,fract(sx));
          float aisle=step(.13,shelfY)*step(shelfY,.64)*frame;
          vec2 shelf=vec2(sx*11.,shelfY*8.);
          float jar=rnd(floor(shelf)+id);
          float stock=step(.13,fract(shelf.x))*step(fract(shelf.y),.4+.49*jar);
          float rail=step(.91,fract(shelf.y));
          vec3 merch=mix(vec3(.32,.08,.026),vec3(.09,.24,.21),jar);
          merch=mix(merch,vec3(.52,.38,.16),step(.74,jar));
          float goods=aisle*mix(.45,stock,fine);
          float counter=step(.14,shelfY)*step(shelfY,.32)*step(.45,seed);
          inside=vec3(.044,.037,.03)*(.6+frame)+merch*goods;
          inside=mix(inside,vec3(.13,.072,.032),counter);
          inside+=vec3(.24,.18,.1)*aisle*rail*fine;
          lit=(.52+.46*room)*(.28+.33*frame+.54*goods-.29*counter);
          blind=0.;
          strip=step(.79,shelfY)*step(shelfY,.812);
          reflection*=.56;
        }
        vec3 bulb=mix(vec3(1.,.58,.27),vec3(.84,.88,.94),smoothstep(.84,.98,room));
        vec3 light=bulb*lit*(.04+uNight)*(.28+.26*blind+strip*1.8)*(.65+.45*seed);
        outgoingLight=(inside*(1.-.94*uNight)+light)*recess*(.55+.45*seed)
          +reflection*(.19+.52*fres+.12*seed)*(1.-.5*blind)+outgoingLight*.22;
      }else if(abs(k-4.)<.25){
        outgoingLight+=vec3(1.,.72,.41)*(.32+2.*uNight);
      }else if(abs(k-5.)<.25){
        outgoingLight*=.88+.12*cos(x*31.416)*(1.-smoothstep(.04,.12,fwidth(x)));
        outgoingLight+=vec3(.07,.045,.02)*uNight*(.14+smoothstep(4.,10.6,vLocal.y));
      }else if(abs(k-6.)<.25){
        float radius=length(vLocal.xz);
        outgoingLight*=1.-.24*(1.-smoothstep(.02,.13,fract(radius*9.)))*(1.-smoothstep(.03,.095,fwidth(radius)));
        outgoingLight+=vec3(.09,.042,.016)*uNight*(.14+pow(max(0.,cos((radius-26.)*.785)),6.));
      }else if(abs(k-7.)<.25){
        float radius=length(vLocal.xz);
        vec2 seams=abs(fract(vLocal.xz*1.65)-.5);
        outgoingLight*=1.-.24*smoothstep(.465,.5,max(seams.x,seams.y))*fine;
        outgoingLight*=.52+.48*smoothstep(29.,38.,radius);
        outgoingLight+=vec3(.044,.022,.008)*uNight*(.22+pow(max(0.,cos((radius-26.)*.785)),4.));
      }
      #include <opaque_fragment>
    `)
  }
  return m
}

export function createYmpyra(){
  const group=new T.Group(), night={value:0}
  group.name='Ympyrätalo · 2078'
  group.position.set(X,0,Z)
  const pos: number[]=[],rgb: number[]=[],panel: number[]=[],indices: number[]=[],color=new T.Color()
  // Lower left, upper left, upper right, lower right as seen from outside.
  function quad(a: Point,b: Point,c: Point,d: Point,paint: number,kind=0,id=0){
    const j=pos.length/3
    pos.push(...a,...b,...c,...d)
    color.setHex(paint)
    for(let i=0;i<4;i++)rgb.push(color.r,color.g,color.b)
    panel.push(0,0,kind,id,0,1,kind,id,1,1,kind,id,1,0,kind,id)
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  // Also describes flashings, soffits and roofs by moving radially inward.
  function sweep(i: number,j: number,r: number,y: number,s: number,h: number,...style: Style){
    quad(point(i,r,y),point(i,s,h),point(j,s,h),point(j,r,y),...style)
  }
  function wall(i: number,j: number,r: number,y: number,h: number,...style: Style){sweep(i,j,r,y,r,h,...style)}
  function drum(r: number,y: number,h: number,paint: number,kind=0,count=bays){
    for(let i=0;i<count;i++)wall(i*bays/count,(i+1)*bays/count,r,y,h,paint,kind,i+813)
  }
  function deck(r: number,s: number,y: number,paint: number,kind=0){
    for(let i=0;i<bays;i++)sweep(i,i+1,r,y,s,y,paint,kind)
  }
  for(let floor=0;floor<7;floor++){
    const r=floor===6?35.32:38.2
    const y=10.68+floor*2.95, top=y+(floor===6?2.9:2.95)
    deck(r-.19,r,y,dark)
    drum(r,y,y+.94,copper,patina)
    drum(r+.012,y+.91,y+.968,lip)
    deck(r,r-.19,y+.968,bronze)
    drum(r-.15,top-.12,top,dark)
    for(let i=0;i<bays;i++){
      wall(i,i+1,r-.18,y+.96,top-.105,0x354956,pane,1+i+floor*bays)
      // Raised bronze caps with side returns.
      wall(i-.056,i+.056,r-.097,y+.958,top-.11,bronze)
      for(const sign of [-1,1]){
        const a=i+sign*.056
        const l=sign>0?r-.097:r-.18, h=sign>0?r-.18:r-.097
        quad(point(a,l,y+.96),point(a,l,top-.11),point(a,h,top-.11),point(a,h,y+.96),dark)
      }
    }
  }
  deck(38.2,35.13,28.38,0x777677)
  deck(35.32,32.62,31.28,0x858585)
  drum(32.68,31.28,35.2,copper,patina,288)
  drum(32.73,31.4,31.54,lip)
  drum(32.8,35.17,35.267,bronze)
  deck(32.8,20.88,35.267,0x666464)
  // Inner eave, radial roof seams and the narrow edge of each setback.
  for(const [r,y,s] of [[38.2,28.38,35.32],[35.32,31.28,32.8],[32.8,35.267,20.88]]){
    drum(r,y,y+.063,bronze)
    deck(r,r-.095,y+.063,lip)
    drum(r-.095,y+.063,y,bronze)
    for(let i=0;i<bays;i+=2)sweep(i,i+.025,r-.1,y+.018,s,y+.018,0x4c4946)
  }
  drum(20.88,35.267,10.68,0x485753)
  for(let f=0;f<7;f++)drum(20.82,13.63+f*2.95,12.65+f*2.95,copper)
  deck(20.88,15.06,10.68,0x74716a)
  drum(15.06,2.9,10.68,dark)
  deck(15.1,14.95,10.68,bronze)
  drum(15.1,4.2,9.96,0x405257,shop,64)
  drum(15.2,6.96,7.26,lip)
  drum(15.2,9.83,10.18,copper)
  // Granite threshold over the blurred under-building ground. Interpolate
  // radial DEM samples every 15 degrees, turning the edge down into grade.
  const grade=[
    [3.81,3.74,3.7,3.65,3.62,3.6,3.6,3.6,3.6,3.62,3.63,3.64,3.67,3.69,3.71,3.73,3.76,3.81,3.84,3.86,3.89,3.9,3.89,3.85],
    [3.83,3.77,3.72,3.65,3.6,3.57,3.56,3.58,3.59,3.59,3.58,3.62,3.67,3.71,3.75,3.78,3.83,3.88,3.93,3.98,4.02,3.99,3.9,3.87],
    [3.83,3.76,3.71,3.62,3.57,3.55,3.53,3.55,3.59,3.57,3.58,3.6,3.66,3.73,3.75,3.78,3.84,3.91,4.05,4.12,4.14,4.09,3.97,3.87],
    [3.71,3.6,3.52,3.54,3.52,3.5,3.47,3.51,3.53,3.48,3.52,3.53,3.62,3.63,3.66,3.73,3.83,4,4.15,4.23,4.22,4.12,4.01,3.88]
  ]
  function slab(i: number,n: number){
    const j=Math.floor(i/6),samples=grade[n]
    return point(i,[15,26,32,38][n],.085+T.MathUtils.lerp(samples[j%24],samples[(j+1)%24],i%6/6))
  }
  for(let i=0;i<bays;i++){
    for(let n=1;n<4;n++)quad(slab(i,n),slab(i,n-1),slab(i+1,n-1),slab(i+1,n),0x998e81,7)
    quad(point(i,38,3),slab(i,3),slab(i+1,3),point(i+1,38,3),0x665d54)
  }

  function column(i: number,r: number){
    const [x,,z]=point(i,r,0)
    for(const [lo,hi,radius,tint] of [[3,4.42,.588,dark],[4.42,10.65,.56,0x83827a],[10.65,10.69,.62,bronze]]){
      const p=(n: number,y: number): Point=>[x+radius*Math.cos(n*step*9),y,z+radius*Math.sin(n*step*9)]
      for(let n=0;n<16;n++)quad(p(n,lo),p(n,hi),p(n+1,hi),p(n+1,lo),tint,fluting)
    }
  }
  deck(15.06,38.2,10.68,0x70462e,timber)
  // Two-storey shopping arcade. Leave the court accessible through the
  // radial passage facing the square, with a second opening to the bay.
  for(let i=0;i<bays;i++){
    const a=i%72
    if(a>=14 && a<26){
      if(a%4===0)for(const r of [36.8,30.1,23.4])column(i+2,r)
      for(const r of [26,34])sweep(i+.42,i+.58,r,10.65,r+.26,10.65,0xffeac3,lamp)
      continue
    }
    const r=36.08
    if(a===13||a===26){
      const u=a===13?i+1:i
      for(let n=0;n<12;n++){
        const s=15.06+n*(r-15.06)/12,t=15.06+(n+1)*(r-15.06)/12
        const l=a===13?t:s, h=a===13?s:t
        quad(point(u,l,3),point(u,l,7.1),point(u,h,7.1),point(u,h,3),0x445157,shop,n+132)
        quad(point(u,l,7.1),point(u,l,10.68),point(u,h,10.68),point(u,h,7.1),0x445157,pane,n+195)
        const side=u+(a===13?.032:-.032)
        quad(point(side,l,6.99),point(side,l,7.17),point(side,h,7.17),point(side,h,6.99),lip)
        const end=l+(h-l)*.06
        quad(point(side,l,3),point(side,l,10.68),point(side,end,10.68),point(side,end,3),bronze)
      }
    }
    const door=i%12<2 || a===26 || a===27, sill=door?3:4.29
    wall(i,i+1,r,2.96,4.29,0x494647)
    wall(i,i+1,r+.02,sill,7.17,0x374146,shop,i)
    wall(i,i+1,r,7.17,10.68,0x353639,pane,i+267)
    wall(i-.041,i+.041,r+.065,3,10.68,0x747674)
    wall(i,i+1,r+.065,7,7.24,bronze)
    wall(i,i+1,r+.072,6.42,6.51,lip)
    if(door){
      const u=i%2===0?i+.85:i+.15
      wall(i,i+1,r+.083,6.17,6.39,dark)
      wall(i,i+1,r+.087,6.18,6.225,0xffdc99,lamp)
      wall(i+.05,i+.95,r+.055,4.22,4.32,bronze)
      wall(i-.056,i+.056,r+.085,3,6.43,lip)
      wall(u-.018,u+.018,r+.13,4.55,5.51,0xd4bc97)
      wall(i,i+1,r+.035,4.98,5.025,0xd3cfc5)
    }
    if(i%12<10 && !door){
      const tint=i%2===0?0xdf7125:0xec792b
      sweep(i+.024,i+.976,38.13,6.43,36.1,7.16,tint)
      sweep(i+.976,i+.024,38.13,6.42,36.1,7.15,0x9f4b24)
      wall(i+.024,i+.976,38.13,6.3,6.43,tint)
      wall(i,i+1,36.16,7.15,7.28,bronze)
    }
  }

  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setAttribute('panel',new T.Float32BufferAttribute(panel,4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const shell=new T.Mesh(geo,facade(night))
  shell.castShadow=shell.receiveShadow=true
  group.add(shell)
  // Newly typeset place and service names only. The alpha-tested atlas
  // follows the curve panel by panel with a narrow stand-off from the metal.
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=512
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new TypeError('Canvas 2D context unavailable')
  const labels=['YMPYRÄTALO','APTEEKKI','KAHVILA','18']
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='600 108px Georgia, serif'
  ctx.fillStyle='#fff7e4'
  ctx.shadowColor='#161819'
  ctx.shadowOffsetY=6
  ctx.shadowOffsetX=4
  labels.forEach((name,n)=>{
    if(n===3)ctx.setTransform(2,0,0,1,-512,0)
    ctx.fillText(name,512,n*128+65)
  })
  const atlas=new T.CanvasTexture(canvas)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=4
  const vertices: number[]=[],uv: number[]=[],faces: number[]=[]
  function letters(label: number,start: number,width: number,y: number,r=38.31){
    for(let n=0;n<width;n++){
      const i=start+n, j=vertices.length/3, v=1-(label+1)/4
      vertices.push(...point(i,r,y),...point(i,r,y+.87),...point(i+1,r,y+.87),...point(i+1,r,y))
      // At the east face +Z is screen-left.
      const u=1-n/width, t=1-(n+1)/width
      uv.push(u,v,u,v+.25,t,v+.25,t,v)
      faces.push(j,j+1,j+2,j,j+2,j+3)
    }
  }
  letters(0,16,8,10.72)
  letters(1,8,6,10.72)
  letters(2,27,6,10.72)
  letters(0,89,8,10.72)
  letters(3,12,2,7.44,36.22)
  letters(3,26,2,7.44,36.22)
  const type=new T.BufferGeometry()
  type.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  type.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  type.setIndex(faces)
  const enamel=new T.MeshBasicMaterial({map:atlas,alphaTest:.32})
  group.add(new T.Mesh(type,enamel))
  return {group,update(ctx: {night: number}){
    night.value=ctx.night
    enamel.color.setScalar(.87+.4*ctx.night)
  },dispose(){
    type.dispose()
    enamel.dispose()
    atlas.dispose()
    geo.dispose()
    shell.material.dispose()
  }}
}
