import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {initialLevel,onScreen} from '../../../render/levels.js'
import {Batch,kamppiWestEnd,type Point} from '../../parts/platforms/frame.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

export const west=12.18,east=90.91,coreStart=32,coreEnd=77,coreHalf=8.4
export const cornerRadius=1.04
const ultra=initialLevel.passes===3
const outer=21.55,lip=3.04

function shotcrete(){
  return batchArtwork(512,512,function*(c){
    let seed=217
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
    const pixels=c.createImageData(512,512)
    const grey=new Float32Array(512*512).fill(205)
    for(let n=4;n<=512;n*=2){
      const samples=Float32Array.from({length:n*n},random)
      const sample=(x:number,y:number)=>samples[(y%n)*n+x%n]
      const weight=n===512?58:n>=128?25:22
      for(let y=0;y<512;y++){
        if(y%64===0)yield
        const v=y*n/512,b=Math.floor(v),t=v-b
        for(let x=0;x<512;x++){
          const u=x*n/512,a=Math.floor(u),s=u-a
          const p=sample(a,b)*(1-s)+sample(a+1,b)*s
          const q=sample(a,b+1)*(1-s)+sample(a+1,b+1)*s
          grey[y*512+x]+=weight*(p*(1-t)+q*t)
        }
      }
    }
    for(let i=0;i<grey.length;i++){
      if(i%32768===0)yield
      pixels.data.fill(grey[i],4*i,4*i+3)
      pixels.data[4*i+3]=255
    }
    c.putImageData(pixels,0,0)
  })
}

const pulse=(x:number)=>Math.exp(-x*x)
const cut=(x:number)=>x>=west&&x<=coreStart||x>=coreEnd&&x<=east
const arcade=(x:number)=>Math.max(0,Math.min(1,x-42,67-x))
function crossing(x:number){
  const t=x<=coreStart?(coreStart-x)/(coreStart-west):(x-coreEnd)/(east-coreEnd)
  return lip+3.45*Math.sqrt(Math.max(0,1-(1-1.42*t)**2))
}

function healthArch(z:number){
  return 3.04+2.55*Math.sqrt(Math.max(0,1-(z/6)**4))+.054*Math.sin(z*1.53)*Math.cos(.73*z)
}

export const terminalHalf=4.65
export function terminalArch(z:number){
  const t=z/terminalHalf
  return 3.54+2.29*Math.sqrt(Math.max(0,1-t**4))+.04*Math.cos(16.5*(t+1))+.024*Math.sin(45.5*(t+1))
}

function vaultHeight(x:number,z:number,inner:number,across=cut(x)){
  const w=Math.abs(z),spring=inner-1.42*arcade(x)
  const v=Math.max(0,Math.min(1,(w-spring)/(outer-spring)))
  const barrel=lip+3.98*2*Math.sqrt(v*(1-v))
  const cross=across?crossing(x)-.19*Math.max(0,w-inner)**2:lip
  const shoulder=Math.max(0,1-Math.abs(barrel-cross))
  const raw=Math.max(barrel,cross)+.24*shoulder*shoulder*Math.min(1,Math.max(0,(Math.min(barrel,cross)-lip)*2))
  const ripple=.092*Math.sin(x*1.95+z)*Math.cos(1.7*z)+.039*Math.sin(4.5*x-3.1*z)+.11*Math.sin(.63*x+.54*z)
  const h=raw+ripple*Math.min(1,(raw-lip)*2)
  if(across&&x<=east&&x>east-4.8&&w<=inner){
    const t=1-(east-x)/4.8,blend=Math.min(1,(inner-w)/(inner-terminalHalf))
    return h+(terminalArch(z)-h)*t*t*blend
  }
  if(across&&x>=west&&x<west+3.8&&w<=inner){
    const t=Math.max(0,1-(x-west)/3.8)
    const blend=Math.min(1,(inner-w)/2.8)
    return h+(healthArch(z)-h)*t*t*blend
  }
  return h
}

const clusters=[30.44,78.35,88.36].flatMap(x=>[-6.4,-3.16,0,3.16,6.4].map(z=>[x+.56*Math.sin(z+x),z]))

/** Long dark crystals burst from the vault. Every face takes the light in its own way, and a few of them flash like mirrors. */
function crystals(solid:Batch,x:number,h:number,z:number,phase:number){
  const luck=(i:number)=>{const s=Math.sin(i*91.7+phase*13.3)*43758.5453;return s-Math.floor(s)}
  const lamp=[.31,-.72,.62]
  for(let i=0;i<46;i++){
    const turn=i*2.39996+luck(i)*.5,tilt=.25+.95*Math.sqrt((i+.5)/46),out=Math.sin(tilt)
    const d:Point=[Math.cos(turn)*out,-Math.cos(tilt),Math.sin(turn)*out]
    const e:Point=[-Math.sin(turn),0,Math.cos(turn)],f:Point=[d[1]*e[2]-d[2]*e[1],d[2]*e[0]-d[0]*e[2],d[0]*e[1]-d[1]*e[0]]
    const long=.8+luck(i+50)**1.5*1,thick=.06+luck(i+90)**2*.09,spin=luck(i+130)*6.28,cut=.12+luck(i+170)*.2
    const at=(n:number,u:number,r:number):Point=>{
      const q=spin+n*Math.PI*2/5,c=Math.cos(q)*r,s=Math.sin(q)*r*.75
      return [x+d[0]*u+e[0]*c+f[0]*s,h+.08+d[1]*u+e[1]*c+f[1]*s,z+d[2]*u+e[2]*c+f[2]*s]
    }
    // The end is broken off at a slant.
    const end=(n:number)=>long+cut*Math.cos(n*Math.PI*2/5)
    const color=[0x3a3a3d,0x29292c,0x4b4a4c,0x6a6866,0x38383a][i%5]
    for(let n=0;n<5;n++){
      const q=spin+(n+.5)*Math.PI*2/5,c=Math.cos(q),s=Math.sin(q),normal=[0,1,2].map(k=>e[k]*c+f[k]*s)
      const facing=normal[0]*lamp[0]+normal[1]*lamp[1]+normal[2]*lamp[2],glint=Math.max(0,facing)**5*7*luck(i*5+n),l=.75+1.5*Math.max(0,facing)+glint
      solid.quad(at(n,0,thick*.8),at(n+1,0,thick*.8),at(n+1,end(n+1),thick),at(n,end(n),thick),color,[l*.3,l*.3,l,l*1.2])
      const tip=1+3*luck(i+210)**3
      solid.quad(at(n,end(n),thick),at(n+1,end(n+1),thick),at(0,long,0),at(0,long,0),0x5d5b5a,[tip,tip,tip,tip])
    }
  }
}

function roots({solid,high}:PlatformInterior,x:number,z:number,phase:number){
  const h=vaultHeight(x,z,coreHalf)
  if(ultra)return crystals(solid,x,h,z,phase)
  const n=high?57:29
  for(let i=0;i<n;i++){
    const a=phase+i*2.4,tilt=.22+1.21*((i*17)%47)/46
    const l=.72+.85*Math.sin(2.23*i+phase)**2
    const p=(u:number,v:number,t=0):Point=>{
      const r=.096+.66*u*Math.sin(tilt)+t*Math.cos(tilt)
      return [x+r*Math.cos(a)-v*Math.sin(a)+.37*u*Math.sin(phase),h-.022-u*Math.cos(tilt)+t*Math.sin(tilt),z+r*Math.sin(a)+v*Math.cos(a)+.38*u*Math.cos(phase)]
    }
    const color=onScreen([0x2b2a2d,0x928e8a,0x4c4743,0xb8b2ab,0x3c3835],[0x464349,0xdbd6d3,0x928982,0xeee9e4,0x706763])[i%5]
    const g=.76+1.91*Math.cos(a+phase)**6
    solid.quad(p(-.36,-.081),p(l,-.081),p(l,.081),p(-.36,.081),color,[.12,g,g*.83,.18])
    solid.quad(p(l,-.081),p(l+.115,0),p(l+.115,0),p(l,.081),color,[g,g,g,g*.83])
    if(high){
      solid.quad(p(.08,.081),p(l,.081),p(l,.081,.022),p(.08,.081,.022),0x554e49)
      solid.quad(p(.09,-.081),p(l,-.081),p(l,-.059,-.014),p(.09,-.059,-.014),0xffead9,[.21,g,g,.21])
      if(i%3===0)for(let j=0;j<7;j++){
        const s=l-.1-j*.064
        solid.quad(p(s,-.022,-.005),p(s+.036,-.022,-.005),p(s+.036,.025,-.005),p(s,.025,-.005),0x564f49)
      }
    }
  }
}

function canopy({solid:b,frame:{length},high}:PlatformInterior,k:number,screen:Batch){
  const box=b.box.bind(b),z=(u:number)=>k*(13.81+u)
  const count=Math.round(length/1.5)
  const start=Math.ceil(kamppiWestEnd/1.5),end=count
  const panel=(a:number,r:number,y:number,d:number,t:number,c:number,l=1)=>{
    b.quad([a,y,z(d)],[r,y,z(d)],[r,y,z(t)],[a,y,z(t)],c,[l,l,l,l])
  }
  const mid=(end+start)*.75,run=(end-start)*1.5
  box(mid,3.83,z(0),run,.145,3.87,0x716e69)
  for(const d of [-1.87,-1.47,0,1.47,1.87])box(mid,3.798,z(d),run,.042,.026,0xafa99c)
  for(let i=start;i<end;i++){
    const x=i*1.5
    for(const s of [-1,1]){
      const join=x+.75
      for(let j=0;j<2;j++){
        const a=x+j*.75+.01,r=a+.736,y=3.815
        const l=.66+.055*Math.cos(join)
        screen.quad([a,y,z(s*.016)],[r,y,z(s*.016)],[r,y,z(s*1.454)],[a,y,z(s*1.454)],
          onScreen(0xbdb9b1,0xe7e1d5),[l*.7,l*.76,l*1.39,l*1.24],1,2)
      }
      if(high)panel(x+.04,x+1.46,3.8,s*1.47,s*1.867,0xc7c8c0,.71)
      if(i%7!==6)panel(x+.072,x+1.428,3.79,s*1.505,s*1.84,0xfffcf6,1.48)
      if(i%2===0)box(x+.08,3.97,z(s*1.74),.021,3.36,.021,0x393a3b)
      if(i%7===6){
        box(x+.72,3.681,z(s*1.68),.19,.15,.22,0x5a5757)
        panel(x+.66,x+.78,3.675,s*1.61,s*1.75,0xfff8ec,1.65)
      }
    }
    if(i%10===0){
      box(x+.1,3.87,z(-2.78),.052,.065,1.77,0x504b49)
      box(x+.1,3.68,z(-3.55),.14,.214,.14,0x333234)
      panel(x+.045,x+.155,3.67,-3.605,-3.495,0xfff1de,1.74)
    }
  }
  const from=kamppiWestEnd,to=length
  const steps=high?12:8
  for(const [d,h,r] of [[3.06,5.67,.285],[3.77,5.53,.184]]){
    const p=(x:number,a:number):Point=>[x,h+r*Math.sin(a),z(d+r*Math.cos(a))]
    const light=(a:number)=>.5+.14*Math.cos(a)+.21*Math.sin(a)**6
    for(let j=0;j<steps;j++){
      const a=j*2*Math.PI/steps,e=(j+1)*2*Math.PI/steps
      b.quad(p(from,a),p(to,a),p(to,e),p(from,e),0xb3aea5,[light(a),light(a),light(e),light(e)])
      for(const x of [from,to]){
        const mid:Point=[x,h,z(d)]
        b.quad(p(x,a),p(x,e),mid,mid,0x716f68)
      }
    }
  }
  for(let x=from+1;x<to;x+=5){
    box(x,5.3,z(3.42),.095,.09,1.44,0x65645f)
    for(const d of [2.78,4.07])box(x,5.31,z(d),.026,1.76,.026,0x53514b)
  }
}

export function* cavern(room:PlatformInterior){
  const {frame:{world,length},group,high,solid}=room
  const map=shotcrete()
  const mesh=paint(128,128,c=>{
    c.fillStyle='#fffcfa';c.fillRect(0,0,128,128)
    c.fillStyle='#504f50'
    for(let i=0;i<128;i+=4)for(let j=0;j<128;j+=4)c.fillRect(i,j,1.45,1.45)
  })
  const screen=new Batch(world,mesh).ofRoom()
  const roof=new Batch(world,map,undefined,([x,y,z])=>{
    if(Math.abs(z)<coreHalf&&cut(x)){
      const u=z/coreHalf
      return [(x+.12*y)/4.65,(z+.78*u*Math.abs(u)*(crossing(x)-lip))/4.65]
    }
    const d=Math.min(1,Math.max(-1,(Math.abs(z)-15)/6.55))
    return [(x+.12*y)/4.65,(z-Math.sign(z)*d*(y-lip)*.78)/4.65]
  }).ofRoom()
  const ends=new Batch(world,map,undefined,([,y,z])=>[z/4.5,y/4.5]).ofRoom()
  const light=([x,y,z]:Point)=>{
    const crown=clusters.reduce((sum,[u,v])=>{
      const r=(x-u)**2+(z-v)**2
      return sum+(r>6?0:.65*Math.exp(-r*.9)-1.33*Math.exp(-r*4.45))
    },0)
    const spots=1.33*(pulse((x-coreEnd-1.7)/2.35)+pulse((x-coreStart+1.7)/2.35))*(.54+.46*Math.cos(z*1.36)**6)
    const opening=1-.96*pulse((x-west)/2.05)*pulse(z/7.6)
    // The two diffusers flank the canopy. Its back cuts off their light
    // directly above the rail, and the spring of the vault catches it.
    const across=Math.abs(z)-13.81
    const strip=Math.abs(across)-1.67
    const spill=1/(1+.53*strip*strip+.13*(y-3.79)**2)
    const shadow=.28+.72*(1-pulse(across/1.26))
    const relief=.72+.28*Math.sin(.54*x+.61*z)+.15*Math.sin(z*1.6-x*.8)
    const lamp=1.65*spill*shadow*relief
    return opening*Math.max(.065,(ultra?.17:.087)+lamp+.14*pulse((Math.abs(z)-10)/2)
      +spots+crown+.58*pulse((x-east)/2)*pulse(z/3))*(1-.76*pulse((Math.abs(z)-19.45)/3.43))*(1-.66*pulse(y-lip))
  }
  for(const k of [-1,1]){
    yield
    canopy(room,k,screen)
    for(const [a,b] of [[kamppiWestEnd,west],[west,coreStart],[coreStart,42],[42,43],[43,66],[66,67],[67,coreEnd],[coreEnd,east],[east,length]]){
      yield
      const inner=coreHalf,nx=Math.ceil((b-a)/(high?.67:1.28))
      const across=(a===west||a===coreEnd)
      const nz=Math.ceil((outer-inner)/(high?.56:.95))
      const edges=Array.from({length:nz+1},(_,j)=>inner+(outer-inner)*(.5-.5*Math.cos(Math.PI*j/nz)))
      const start=across?-(high?28:14):0
      const sample=(i:number,j:number):Point=>{
        const x=i===nx?b:a+(b-a)*i/nx
        const z=k*(j<0?inner*(1-j/start):edges[j])
        return [x,vaultHeight(x,z,inner,across),z]
      }
      if(a===42||a===66)for(let i=0;i<nx;i++){
        const l=sample(i,0),r=sample(i+1,0)
        ends.quad(l,r,[r[0],lip,r[2]],[l[0],lip,l[2]],0x857a6b)
      }
      for(let j=start;j<nz;j++){
        for(let i=0;i<nx;i++){
          const q=[sample(i,j),sample(i+1,j),sample(i+1,j+1),sample(i,j+1)] as const
          roof.quad(...q,across?0xffead0:0xe4d9c9,q.map(light))
        }
        for(const [i,x] of [[0,a],[nx,b]]){
          const p=sample(i,j),q=sample(i,j+1)
          if(x===kamppiWestEnd||x===length){
            const f=(z:number):Point=>[x,4.15,z]
            ends.quad(p,q,f(q[2]),f(p[2]),0xa29483,[.34,.34,.18,.18])
          }else if(across&&(x===west||x===east)){
            const at=(z:number):Point=>[x,x===west&&Math.abs(z)<6?Math.min(3.43,healthArch(z)):vaultHeight(x,z,inner,false),z]
            if(j<0||p[1]!==at(p[2])[1]||q[1]!==at(q[2])[1]){
              const d=(z:number)=>.56+.42*pulse((Math.abs(z)-9.8)/2)
              if(x===west&&Math.abs(p[2])<=6)solid.quad(p,q,at(q[2]),at(p[2]),0x0d0e13,[.29,.29,1,1])
              else ends.quad(p,q,at(q[2]),at(p[2]),0xbcb2a2,[d(p[2]),d(q[2]),.49,.49])
            }
          }
        }
      }
    }
  }
  // The core's walls turn inwards at each corner. Carry the vault's edge over the floor outside the curve.
  const steps=high?8:4
  for(const [x,s] of [[coreStart,1],[coreEnd,-1]])for(const k of [-1,1]){
    const corner:Point=[x,lip,k*coreHalf]
    const p=(i:number):Point=>{
      const angle=Math.PI/2*i/steps,r=cornerRadius
      return [x+s*(cornerRadius-r*Math.cos(angle)),lip,k*(coreHalf-cornerRadius+r*Math.sin(angle))]
    }
    for(let i=0;i<steps;i++){
      const q=[p(i),p(i+1),corner,corner] as const
      roof.quad(...q,0xe4d9c9,q.map(light))
    }
  }
  for(const [x,z] of clusters)roots(room,x,z,x+z)
  for(const x of [18.5,26.5,81,86]){
    yield
    solid.box(x,4.56,0,.048,.045,20.7,0x726d65)
    for(let j=-3;j<=3;j++){
      yield
      const z=3*j
      solid.box(x,4.55,z,.018,vaultHeight(x,z,coreHalf)-4.5,.018,0x605e58)
      solid.box(x,4.38,z,.126,.18,.126,0x242326)
      solid.box(x,4.365,z,.109,.019,.109,0xffffff)
    }
  }
  const free=yield* roof.finishing(group),release=yield* ends.finishing(group),grille=yield* screen.finishing(group)
  return ()=>{free();release();grille();mesh.dispose();map.dispose()}
}
