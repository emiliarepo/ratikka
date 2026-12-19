import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint,terrazzo} from '../stations/finishes.js'

type World=(p:Point)=>Point
type Surface='island'|'west'|'east'|'terminal'

export function polishedFloor(group:Group,world:World,surface:Surface){
  const floor=group.children.at(-1)
  if(!(floor instanceof Mesh&&floor.material instanceof MeshBasicMaterial&&floor.material.map))return
  const [x,,z]=world([0,0,0]),[u,,v]=world([1,0,0])
  const material=floor.material
  material.customProgramCacheKey=()=>`kamppi-floor-${surface}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.deckAxis={value:[u-x,v-z]}
    shader.vertexShader='uniform vec2 deckAxis; varying vec3 deckView;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 sight = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      deckView = vec3(dot(sight.xz,deckAxis),sight.y,dot(sight.zx,deckAxis*vec2(1.,-1.)));
      `)
    shader.fragmentShader=`
      varying vec3 deckView;
      float spot(float d,float s){return exp(-d*d/(s*s));}
      float band(float u,float a,float b){return smoothstep(a-.35,a+.35,u)*(1.-smoothstep(b-.35,b+.35,u));}
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float grain = texture2D(map,vMapUv).g;
      vec2 deck = vMapUv * ${surface==='island'?'2.56':'2.'};
      vec2 slope = deckView.xz/max(-deckView.y,.18);
      vec2 ray = slope+(grain-.72)*vec2(.34,.18);
      vec2 hit = deck + 3.79*ray;
      float gloss = (.16+.84*pow(1.-abs(normalize(deckView).y),2.))*grain;
      vec3 lamps = vec3(0.);
      ${surface==='island'?`
        float az=abs(hit.y);
        float span=band(hit.x,0.,120.)*(hit.y<0.?band(hit.x,16.5,81.):1.);
        span*=smoothstep(6.7,9.,min(abs(deck.y),abs(hit.y)))*step(0.,deck.y*hit.y);
        float ceiling=spot(abs(az-13.81)-1.67,.33);
        float run=.72+.28*cos(hit.x*4.189)*exp(-.12*abs(ray.x));
        lamps+=span*run*vec3(.39,.42,.49)*(ceiling+.24*spot(az-13.81,2.4));
        vec2 rim=deck+2.55*ray;
        float corner=band(rim.x,32.,77.);
        float fascia=spot(abs(rim.y)-8.4,.77)*corner;
        float end=(spot(rim.x-32.,.68)+spot(rim.x-77.,.68))*(1.-smoothstep(8.,8.7,abs(rim.y)));
        float glazed=band(rim.x,43.,66.);
        vec3 panel=mix(vec3(.27,.12,.08),vec3(.21,.24,.25),glazed);
        lamps+=panel*(fascia+end)*(.76+.24*cos(rim.x*5.464));
        lamps+=vec3(.27,.47,.72)*spot(rim.x-90.91,1.12)*spot(rim.y+12.,1.61);
        vec2 poster=deck+1.46*ray;
        lamps+=vec3(.86,.21,.18)*spot(poster.x-90.65,1.17)*spot(poster.y+8.66,.82);
        lamps+=vec3(.61,.23,.41)*spot(abs(poster.y)-21.05,1.28)*spot(abs(poster.x-60.)-30.,2.34);
        lamps+=vec3(.58,.46,.34)*(spot(hit.x-18.5,.36)+spot(hit.x-26.5,.36)
          +spot(hit.x-81.,.36)+spot(hit.x-86.,.36))*pow(abs(cos(hit.y*1.047)),32.);
        float casing=length(max(abs(deck-vec2(54.5,0.))-vec2(22.5,8.4),vec2(0.)));
        outgoingLight*=(.76+.023*cos(4.189*deck.x))*(1.-.4*spot(casing,.65));
      `:surface==='west'?`
        float row=spot(hit.x+14.45,.21)+spot(hit.x+11.4,.21)+spot(hit.x+7.85,.21)+spot(hit.x+5.14,.21);
        float lamp=row*pow(abs(cos(hit.y*1.46)),32.)*band(hit.y,-4.75,2.7);
        vec2 wall=deck+ray*1.88;
        lamps+=vec3(.85,.84,.83)*lamp+vec3(.02,.16,.35)*spot(wall.y+5.45,.75)*band(wall.x,-9.6,-3.85);
        float red=spot(wall.x+8.21,.68)*band(wall.y,-2.16,1.43)+spot(wall.y+7.5,.57)*band(wall.x,-13.,-10.34);
        lamps+=vec3(.69,.09,.04)*red;
        float rails=spot(abs(hit.x+13.16)-.898,.14)*band(hit.y,7.27,17.13)
          +spot(abs(hit.x+11.39)-.898,.14)*band(hit.y,-14.54,-5.18);
        float side=spot(abs(hit.y-8.92)-.898,.17)*band(hit.x,-35.68,-16.13);
        lamps+=vec3(.86,.85,.82)*(rails*pow(abs(cos(hit.y*2.685)),13.)+side*pow(abs(cos(hit.x*2.685)),13.));
        outgoingLight*=.71+.18*row;
      `:surface==='east'?`
        float cove=length((hit-vec2(-50.36,13.925))*vec2(.855,1.));
        float aisle=band(hit.x,-88.,0.)*spot(hit.y-40.9,.37);
        lamps+=vec3(.51,.43,.34)*(spot(cove-2.27,.41)+aisle);
        lamps+=vec3(.05,.21,.38)*band(hit.x,-88.,-39.)*spot(hit.y-42.6,.59);
        outgoingLight*=.64+.59*spot(deck.y-40.88,2.42)+.47*spot(length(deck-vec2(-50.36,13.925)),3.49);
      `:`
        float centre=abs(hit.y-13.928);
        lamps+=vec3(.23,.22,.21)*(spot(centre-2.77,.4)+.47*spot(centre,2.8));
        float strip=spot(centre-7.43,.17)*(.5+.5*cos((hit.x+113.)*2.205));
        lamps+=vec3(.83,.74,.66)*strip+vec3(.08,.15,.25)*spot(centre-7.9,.72)*pow(abs(cos((hit.x+.16)*.5483)),6.);
        outgoingLight*=.95+.13*spot(abs(deck.y-13.928)-2.87,.93);
      `}
      outgoingLight+=lamps*gloss;
      #include <opaque_fragment>
      `)
  }
}

export function hallMaterials(world:World,hall:Exclude<Surface,'island'>){
  const stone=typeof document==='undefined'?undefined:terrazzo().stone
  if(stone){
    const c=stone.image.getContext('2d')!
    c.fillStyle='rgba(184,180,171,.47)';c.fillRect(0,0,512,512)
    if(hall==='terminal'){
      c.fillStyle='rgba(65,62,54,.36)'
      for(let i=0;i<512;i+=64){
        c.fillRect(0,i,512,1.8)
        for(let j=i%128;j<512;j+=128)c.fillRect(j,i,1.8,64)
      }
    }
    stone.needsUpdate=true
  }
  const {shadow,finish:contact}=contactShadows(world)
  const grid=stone&&paint(512,512,c=>{
    c.fillStyle='#56594f';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i+=256)for(let j=0;j<512;j+=256){
      c.fillStyle='#faf9f7';c.fillRect(i+2,j+2,252,252)
      c.globalAlpha=.33;c.drawImage(stone.image,i+5,j+5,246,246);c.globalAlpha=1
    }
    c.fillStyle='#707478'
    for(let i=6;i<512;i+=8)for(let j=6;j<512;j+=8)c.fillRect(i,j,3,3)
  })
  const steel=hall==='west'&&stone?paint(256,256,c=>{
    c.fillStyle='#f9f8f6';c.fillRect(0,0,256,256)
    for(let x=0;x<256;x+=16)for(let y=0;y<256;y+=16){
      c.fillStyle='#85878b';c.fillRect(x+3,y+3,11,11)
      c.fillStyle='#343235';c.fillRect(x+4,y+4,9,9)
      c.fillStyle='#dad9d7';c.fillRect(x+3,y+14,11,1)
    }
  }):undefined
  const floor=new Batch(world,stone,undefined,([a,,b])=>[a/2,b/2])
  const ceiling=new Batch(world,grid,undefined,([a,,b])=>[a/1.6,b/1.6])
  const wave=new Batch(world,steel,undefined,([a,,b])=>[a/.77,b/.74])
  function finish(group:Group){
    const cleanup=[floor.finish(group)]
    polishedFloor(group,world,hall)
    cleanup.push(ceiling.finish(group))
    cleanup.push(contact(group))
    return ()=>{for(const drop of cleanup)drop();stone?.dispose();grid?.dispose();steel?.dispose()}
  }
  return {floor,ceiling,wave,finish,shadow}
}

export function pillar(batch:Batch,s:number,d:number,y:number,r:number){
  for(let i=0;i<24;i++){
    const at=(a:number,h:number,radius:number):Point=>[s+radius*Math.cos(a),y+h,d+radius*Math.sin(a)]
    const a=i*Math.PI/12,b=a+Math.PI/12
    for(const [lo,hi,radius,tint] of [[0,.82,r+.019,0xadb2b4],[.82,3.77,r,0xe4e0d9]]){
      const light=(t:number)=>.72+.21*Math.cos(t)+.82*Math.cos(t*4)**16*(lo===0?1:.09)
      batch.quad(at(a,lo,radius),at(b,lo,radius),at(b,hi,radius),at(a,hi,radius),tint,
        [light(a)*.67,light(b)*.67,light(b),light(a)])
    }
  }
}

export function validator(batch:Batch,s:number,d:number,h:number){
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=a+Math.PI/8
    const point=(t:number,y:number,r:number):Point=>[s+r*Math.cos(t),h+y,d+r*Math.sin(t)]
    const steel=(t:number)=>.58+.29*Math.cos(t)+.77*Math.sin(3*t)**8
    for(const [lo,hi,r] of [[0,.033,.116],[.033,1.31,.077]]){
      batch.quad(point(a,lo,r),point(b,lo,r),point(b,hi,r),point(a,hi,r),0xc4c4bf,
        [steel(a)*.71,steel(b)*.71,steel(b),steel(a)])
    }
  }
  batch.box(s,h+1.303,d,.11,.015,.11,0xc0c0be)
  batch.box(s,h+.922,d,.194,.337,.207,0x07549c)
  for(const side of [-1,1]){
    const p=(u:number,y:number,z:number):Point=>[s+side*u,h+y,d+z]
    batch.box(s+.102*side,h+.983,d,.019,.214,.178,0x122135)
    batch.box(s+.114*side,h+1.11,d,.008,.035,.126,0x49a3df)
    batch.box(s+.114*side,h+1.167,d,.008,.012,.097,0x89ecbc)
    batch.box(s+.134*side,h+.931,d,.097,.04,.205,0x0061b0)
    batch.quad(p(.11,.992,-.091),p(.188,.956,-.091),p(.188,.956,.091),p(.11,.992,.091),0x127dcc)
    batch.box(s+.159*side,h+.968,d,.031,.009,.074,0xb7d2ef)
    for(const z of [-.107,.107])batch.box(s+.127*side,h+.953,d+z,.048,.29,.017,0x0764ac)
  }
}

export function contactShadows(world:(p:Point)=>Point){
  const shade=typeof document==='undefined'?undefined:paint(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'rgba(24,21,20,.75)')
    radial.addColorStop(.38,'rgba(28,26,27,.3)')
    radial.addColorStop(1,'rgba(24,21,20,0)')
    c.fillStyle=radial;c.fillRect(0,0,128,128)
  })
  const shadows=new Batch(world,shade)
  const shadow=(s:number,d:number,h:number,w:number,r=w)=>{
    if(shade)shadows.quad([s-w,h,d-r],[s+w,h,d-r],[s+w,h,d+r],[s-w,h,d+r],0xffffff)
  }
  return {shadow,finish(group:Group){
    const release=shade?shadows.finish(group,.86):undefined
    return ()=>{release?.();shade?.dispose()}
  }}
}

export function blueGlass(){
  if(typeof document==='undefined')return
  return paint(512,256,c=>{
    const pixels=c.createImageData(512,256)
    let seed=21733
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
    for(let i=0;i<512*256;i++){
      const x=i%512,y=Math.floor(i/512)
      let u=x/31,v=y/29
      for(let j=0;j<7;j++){
        u+=.44*Math.sin(v+j*3)+.29*Math.cos(1.38*u+j)
        v+=.48*Math.cos(1.48*u+j*7)+.23*Math.sin(v*2)
        u*=1.13;v*=1.127
      }
      const veins=Math.sin(u+v)+.42*Math.cos(v*1.6)+.25*Math.sin(u*3.71)+.14*noise()
      const glint=88*Math.exp(-32*veins*veins)+55*Math.exp(-3.1*veins*veins)
      const l=.64+.49*Math.cos(.037*x)**6+1.14*noise()
      const t=glint*l+72*noise()**2+21*Math.sin(u)*Math.cos(v)
      pixels.data.set([11+t*.86,37+t*1.12,78+t*1.65,255],i*4)
    }
    c.putImageData(pixels,0,0)
    for(let i=15;i<512;i+=51){
      const cone=c.createRadialGradient(i,7,0,i,25,48)
      cone.addColorStop(0,'rgba(189,224,255,.43)');cone.addColorStop(1,'rgba(72,144,238,0)')
      c.fillStyle=cone;c.fillRect(i-50,0,100,86)
      c.fillStyle='#9acbe523';c.fillRect(i+11,54,18,173)
      c.fillStyle='#bcdeff34';c.fillRect(i+27,54,1,173)
    }
  })
}
