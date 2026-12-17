import { HAK_APRON_HALF } from './hakaniemi-bank.js'
import type { HallBatches, TicketHall } from '../passage/hall.js'
import { carbon, light, paper, red, shopShell, sides, steel } from './retail.js'

// The northern entrance is an indoor extension of the Lyyra retail frontage.
// Do not carry the northern patterned skylight over to the square-side hall.
export function hakaniemiRoom(h:TicketHall,b:HallBatches,high:boolean){
  const {plain,hallSigns}=b
  const {a,e,w,y,mid,length,box,flat,face,label,paving,lintel,reader,pillar}=shopShell(h,b,high)
  const north=h.activeExit==='A'
  const wood=north?0x4c3025:0x5c534c, bronze=north?0x975e42:0xa79d89
  const ink=0x413d3b, fascia=2.61
  paving(north?0xdad1c2:0xbdb9b2,.47,north?3.7:4.6)
  // From the stair landing the tactile route runs by the shops, with a
  // second transverse link into the platform bank.
  const guide=north?-1.31:-.39,cross=e-2.21
  flat(a,cross+.145,guide-.144,guide+.144,.005,ink)
  flat(cross-.144,cross+.144,guide+.144,w-.14,.005,ink)
  flat(cross+.144,e,-.144,.144,.005,ink)
  for(const x of [a+.74,cross]){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const u=x+i*.086,z=guide+j*.086
      flat(u,u+.039,z,z+.039,.009,steel)
    }
  }
  for(const z of [-.54,1.08]){
    flat(mid-.16,mid+.16,z-.16,z+.16,.005,0x645f5a)
    for(let i=0;i<5;i++)flat(mid-.13,mid+.13,z-.13+i*.057,z-.1+i*.057,.007,ink)
  }

  flat(a,e,-w,w,y,0x201e1c)
  const luminaire=north?2.74:2.33
  for(const s of sides){
    box(mid,y-.17,s*luminaire,length,.17,.08,ink)
    for(let i=0;i<5;i++){
      const x=a+length*(i+.5)/5,z=s*(luminaire+.37)
      box(x,y-.062,z,.186,.06,.153,0x2d2925)
      flat(x-.047,x+.047,z-.036,z+.036,y-.068,paper,true)
    }
  }
  if(north){
    // Perforated white metal over a luminous diffuser. Use the filtered
    // atlas, not thousands of aliasing triangles in the walking camera.
    const n=Math.ceil(length/.84)
    for(let i=0;i<n;i++){
      const x=a+length*i/n,u=a+length*(i+1)/n
      const t=.84+.16*Math.cos(Math.PI*i/n)
      hallSigns.quad([x,y-.149,-luminaire],[x,y-.149,luminaire],
        [u,y-.149,luminaire],[u,y-.149,-luminaire],paper,[t,.93,t,1.18],1,.196,.202)
    }
  }else{
    for(let i=0;i<5;i++){
      const x=a+length*(i+.5)/5
      box(x,y-.19,0,.62,.18,w*2,0x706b63)
      flat(x-.26,x+.26,-w+.07,w-.07,y-.193,paper,true)
    }
    for(let i=-22;i<23;i++)box(mid,y-.074,i*w/23,length,.071,.036,0xc0ad95)
  }

  // Set shop interiors behind the glazing so the tills, lights and shelves
  // move at a different speed to the outer mullions on a walking approach.
  const shop=-w, back=shop-1.42
  face(a,e,back,0,fascia,0x3e3734)
  flat(a,e,back,shop,0,0x555354)
  flat(a,e,back,shop,fascia,0x9d8b72)
  for(const x of [a,e])plain.quad([x,0,back],[x,0,shop],[x,fascia,shop],[x,fascia,back],ink)
  const palette=[0xac4029,0x646e8c,0x899352,0xebca84,0x815e40,0xba8e51,0xd7d5ca,0x3a5a58]
  const bays=Math.ceil(length/1.1), step=length/bays
  for(let i=0;i<bays;i++){
    const x=a+i*step,u=x+step
    if(i===2||i===bays-2){
      face(x+.06,u-.05,back+.16,.1,2.4,0x508fad,[.5,.4,.88,1.42])
      face(x+.18,u-.17,back+.17,.52,1.58,0xffdb9c,light)
    }else{
      for(let j=0;j<4;j++){
        const d=.34+j*.395, n=high?8:4
        for(let k=0;k<n;k++){
          const l=x+k*step/n,r=l+step/n
          face(l+.009,r-.008,back+.116,d,d+.189+((i+j+k)%4)*.042,palette[(i+3*j+5*k)%8])
          if(high)face(l+.029,r-.012,back+.12,d+.104,d+.152,0xd7d4ca)
        }
        box(x+step/2,d-.038,back+.09,step,.038,.25,0x9a9791)
      }
    }
    box(x,.02,shop,.058,fascia-.02,.082,0x3a3b3e)
    box(x+step*.5,.02,shop,step,.13,.08,0x524e4f)
    for(let j=0;j<5;j++)box(x+(j+.5)*step/5,1.29,shop+.013,.039,.037,.012,0xf5ebd6)
    // Reflected strip of light along each glazed shop door.
    face(x+.045,u-.05,shop+.048,1.91,1.942,0xd7eadf,[.36,.71,.76,.41])
    if(i%2===0)flat(x+.05,u-.05,back+.38,back+.53,2.56,0xffe8bc,true)
    box(x+.095,.36,shop,.012,2.1,.015,0x95836d)
  }
  box(mid,.06,shop-.22,length*.4,.79,.38,0x124b7d)
  box(mid,.85,shop-.22,length*.4,.072,.46,steel)
  box(mid,2.13,shop-.08,length*.61,.067,.1,0xf9ca25)
  label([mid-1.21,2.19,shop+.07],[mid+1.21,2.19,shop+.07],.377,2)
  box(mid,2.17,shop-.02,2.49,.43,.15,0x134e7d)

  for(const s of sides){
    const z=s*w
    face(a,e,z,fascia,y,wood)
    const n=Math.floor(length/(high?.083:.146))
    for(let i=0;i<n;i++){
      const x=a+i*length/n
      face(x,x+length/n*.44,z-s*.029,3.04,y,bronze)
    }
    if(s<0){
      box(mid,2.54,z,length,.09,.19,steel)
      face(a,e,z+.09,fascia,2.84,paper,light)
      face(a,e,z+.09,2.84,3.08,red,light)
      label([a+.06,fascia,z+.102],[a+length*.48,fascia,z+.102],.47,1)
      label([mid+.11,fascia,z+.102],[e-.06,fascia,z+.102],.47,1)
    }else{
      // The lift side has a high copper-toned return behind the steel column.
      face(a,e,z,0,fascia,north?0x415963:0x736e69)
      for(let i=0;i<7;i++){
        const x=a+length*i/7
        box(x,.01,z-.03,.055,2.66,.08,carbon)
        box(x+length/14,2.47,z-.027,length/7,.065,.09,steel)
        if(north){
          const l=x+.06,r=x+length/7-.08
          const edge=(x:number)=>1.4+.42*Math.cos(8*(x-a)/length)
          plain.quad([l,.03,z-.054],[r,.03,z-.054],[r,edge(r),z-.054],[l,edge(l),z-.054],
            i%2?0x67807a:0x42565b)
          face(l,r,z-.058,2.16,2.209,0xb6b8ae,[.37,.64,.59,.31])
          face(l,r,z-.058,2.11,2.16,0xba6647,[.33,.68,.59,.38])
        }
      }
      face(a,e,z-.07,.01,.095,steel)
      label([a+2.54,.99,z-.1],[a+.15,.99,z-.1],1.16,4)
      box(e-1.31,.012,z-.12,2.31,2.45,.14,carbon)
      for(const k of sides)box(e-1.31+.51*k,.05,z-.21,.98,2.23,.06,steel)
      box(e-1.31,1.06,z-.25,.29,.12,.02,carbon)
    }
  }
  for(const [x,dir] of [[a,1],[e,-1]]){
    if(north&&x===e){
      // A slatted return, not two glazed doors boxing in the main bank.
      for(const side of sides){
        const edge=side*w,open=side*HAK_APRON_HALF
        plain.quad([x,0,open],[x,0,edge],[x,y,edge],[x,y,open],wood,[.46,.46,.88,.88])
        for(let i=1;i<=13;i++){
          const z=open+(edge-open)*i/14
          box(x-.018,.08,z,.035,y-.11,.037,bronze)
        }
      }
      continue
    }
    lintel(x,wood)
    box(x+dir*.035,3.015,0,.065,y-3.015,3.65,wood)
    for(const s of sides){
      const z=1.8*s,edge=s*w
      plain.quad([x,0,z],[x,0,edge],[x,y,edge],[x,y,z],wood,[.46,.32,1.1,.87])
      const d=x+dir*.067,centre=(z+edge)/2
      box(d,0,centre,.072,2.57,w-1.8,0x373c40)
      for(const k of sides){
        const c=centre+k*.67
        box(d+dir*.055,.12,c,.046,2.33,1.24,0x5a5a58)
        // Highlights reflected off the recessed shopfront.
        const v=d+dir*.082
        plain.quad([v,.17,c-.57],[v,.17,c+.57],[v,2.43,c+.57],[v,2.43,c-.57],
          0x7f8883,[.28,.6,.77,.19])
        box(d+dir*.091,.22,c-.22,.009,2.14,.043,0x9b957f)
        box(d+dir*.093,1.13,c,.028,.068,1.19,steel)
        box(d+dir*.093,1.82,c,.028,.058,1.19,0x9b8162)
      }
      box(d,2.57,centre,.12,.48,w-1.8,paper)
      box(d+dir*.07,2.83,centre,.028,.225,w-1.8,red)
      box(d,.02,z,.11,3.08,.094,steel)
    }
    const p=x+dir*.16
    box(x+dir*.08,2.54,0,.12,.533,3.62,ink)
    label([p,2.59,1.78*dir],[p,2.59,-1.78*dir],.463,x===a?0:1)
  }
  for(const f of h.fixtures){
    if(f.kind==='pillar')pillar(f.s,f.offset,.302,false)
    if(f.kind==='reader'){
      reader(f.s,f.offset)
      flat(f.s-.19,f.s+.19,f.offset-.19,f.offset+.19,.007,0x587ca3)
    }
  }
}
