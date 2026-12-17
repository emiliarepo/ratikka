import type { HallBatches, TicketHall } from '../passage/hall.js'
import { carbon, light, paper, shopShell, sides, steel } from './retail.js'

// Hermannin rantatie: street doors are part of REDI. These are the inner
// thresholds and a shop-side return, not a fictional bridge between platforms.
export function rediHall(h:TicketHall,b:HallBatches,high:boolean){
  const {plain}=b
  const {a,e,w,y,mid,length,box,flat,face,label,paving,lintel,reader,pillar}=shopShell(h,b,high)
  const glass=0x789da7, deep=0x1c2b33, mat=0x514f50
  paving(0xc9bdac,.39,4.52)
  flat(a,e,-w,w,y,0xd1cdc4)
  flat(a,e,.57,w,y-.016,0x353c44)
  for(let i=0;i<8;i++){
    const x=a+length*i/8,r=x+length/8
    for(const [z,d,c] of [[.72,.47,0x8a928b],[1.22,.72,0x5e6671],[1.96,.28,0x8f8c88],[2.25,.84,0x3a434c],
      [3.11,.26,0x67757d],[3.38,.73,0x45535e],[4.12,.34,0x728b91]]){
      const t=y-.025
      plain.quad([x,t,z],[r,t,z],[r,t,z+d],[x,t,z+d],c,[.58,.29,.71,.31])
    }
  }
  // The white diagonals double back in the mirrored strip above the glazing.
  for(let i=0;i<4;i++){
    const x=a+length*i/4,u=x+length/4,z=i%2===0?-1.42:2.13
    plain.quad([x,y-.05,z-.09],[u,y-.05,.7-z-.09],[u,y-.05,.7-z+.09],[x,y-.05,z+.09],paper,light)
    plain.quad([x,y-.04,2.38+z*.51],[u,y-.04,2.73-z*.51],
      [u,y-.04,2.85-z*.51],[x,y-.04,2.5+z*.51],0xc6ceca)
    plain.quad([x,y-.061,2.48-z*.54],[u,y-.061,2.11+z*.54],
      [u,y-.061,2.19+z*.54],[x,y-.061,2.56-z*.54],0xd4e2eb)
    box(x,y-.054,2.53,.031,.034,3.8,carbon)
    box(x+length/8,y-.123,-w+.72,.19,.123,.19,carbon)
    flat(x+length/8-.069,x+length/8+.069,-w+.65,-w+.79,y-.125,paper,true)
  }
  for(const z of [-1.17,1.17]){
    for(let i=0;i<32;i++){
      const x=a+length*i/32,u=a+length*(i+1)/32
      const d=z-.35*Math.sin(i*Math.PI/32),v=z-.35*Math.sin((i+1)*Math.PI/32)
      plain.quad([x,.005,d-.022],[x,.005,d+.022],[u,.005,v+.022],[u,.005,v-.022],
        i%2?0xebe0c6:0x78746b)
    }
    flat(a+.053,a+1.94,z-.8,z+.81,.005,mat)
  }
  flat(e-1.6,e-.08,-1.6,1.6,.005,mat)
  flat(a+2.01,a+2.069,-w,w,.007,0xd79842)

  // Tall metal curtain wall with a second layer of framing, bright public
  // gallery behind, and reflected diagonal tubes. Outside the walk envelope.
  const back=w+1.57
  face(a,e,back,0,y,glass,[.35,.76,1.51,.91])
  flat(a,e,w,back,.001,0x687b75)
  flat(a,e,w,back,y,0x787b80)
  for(const x of [a,e])plain.quad([x,0,w],[x,0,back],[x,y,back],[x,y,w],deep)
  for(let i=0;i<8;i++){
    const x=a+length*i/8,r=x+length/8
    box(x,0,w,.061,y,.113,steel)
    box(x+.033,0,w,.021,y,.13,carbon)
    box(x+.3,0,back-.08,.097,y,.12,0x456062)
    face(x,r,back-.04,.25,1.02,0x40535a)
    face(x+.088,r-.072,back-.09,1.28,2.43,i%3===0?0xc2b792:0x8bc4ce)
    box((x+r)/2,1.12,w,(r-x),.041,.09,steel)
    box((x+r)/2,2.61,w,(r-x),.061,.12,carbon)
    plain.quad([x,2.8,w-.012],[x,2.831,w-.012],[r,3.27,w-.012],[r,3.239,w-.012],paper)
  }
  box(mid,.005,w,length,.12,.133,carbon)
  box(mid,2.92,w,length,.04,.083,steel)
  // Dark shop recess and adjacent blank metal doors.
  face(a,e,-w,0,y,0x9e9a92)
  face(mid-1.36,mid+1.36,-w+.018,.01,2.68,0x313236)
  for(let i=-1;i<2;i++)box(mid+i*1.25,0,-w+.038,.061,2.68,.081,carbon)
  flat(mid-1.47,mid+1.47,-w+.08,-w+1.34,.005,carbon)
  box(mid,2.68,-w+.38,3.32,.19,.84,0x24262a)
  for(let i=-1;i<2;i++)flat(mid-1.63,mid+1.63,-w+.51+i*.13,-w+.56+i*.13,2.676,paper,true)
  for(const side of sides){
    const c=mid+side*2.85
    box(c,0,-w+.032,2.1,2.52,.045,0x2d3034)
    for(const k of sides){
      box(c+k*.5,.05,-w+.076,.956,2.4,.046,0x53555a)
      box(c+k*.43,1.03,-w+.12,.71,.043,.041,steel)
    }
    box(c,2.61,-w+.061,.37,.14,.08,0x2b795e)
    face(c-.055,c+.055,-w+.11,2.63,2.73,0x8de4ae,light)
  }

  for(const [x,dir] of [[a,1],[e,-1]]){
    lintel(x,carbon)
    box(x+dir*.061,2.7,0,.107,y-2.7,3.61,0x4e5e60)
    // High window above the two sliding leaves, reflecting the lower
    // shell and the red registration strip in the ceiling.
    for(const k of sides){
      const t=x+dir*.127
      plain.quad([t,2.71,0],[t,2.71,1.78*k],[t,y,1.78*k],[t,y,0],0x85969a,[.4,.63,.24,.17])
      box(t,2.71,1.76*k,.055,y-2.71,.078,steel)
      box(x+dir*.149,3.18,.88*k,.017,.041,1.75,0x815e52)
    }
    box(x+dir*.146,2.71,0,.035,y-2.71,.048,0x424746)
    for(const s of sides){
      const z=s*1.8,outer=s*w
      plain.quad([x,0,z],[x,0,outer],[x,y,outer],[x,y,z],x===e?glass:0x5d747b,[.32,.46,.91,.63])
      for(let j=0;j<3;j++){
        const d=z+s*(w-1.8)*j/3
        box(x+dir*.046,.01,d,.088,y,.061,steel)
        if(x===a){
          const q=x+dir*.098
          box(q,1.44,d+s*.43,.018,.124,.129,j===0?0xc63828:0x167047)
          // Side lights carry a subdued image of the overhead rails.
          plain.quad([q,.1,d],[q,.1,d+.14*s],[q,2.49,d+.25*s],[q,2.49,d+.11*s],
            0x7f8e93,[.13,.37,.79,.43])
          box(q,2.071,d+s*.439,.025,.054,.825,0x8e9ba1)
          box(q,.351,d+s*.439,.025,.091,.825,0x374649)
        }
      }
      box(x+dir*.051,.09,(z+outer)/2,.094,.12,w-1.8,steel)
      box(x+dir*.051,1.06,(z+outer)/2,.094,.061,w-1.8,steel)
      box(x+dir*.051,2.56,(z+outer)/2,.094,.14,w-1.8,carbon)
    }
    // Sliding leaves sit behind the jambs; no closed glass across the route.
    for(const side of sides){
      const v=x+dir*.036
      box(v,.01,side*1.824,.11,2.48,.113,steel)
      box(v+.03*dir,.12,side*1.763,.076,2.34,.037,0x2a3134)
      box(v+.063*dir,1.32,side*1.904,.044,.091,.097,0xbf3926)
      box(v,.01,side*1.824,.19,.085,.19,carbon)
    }
    box(x+dir*.13,2.48,0,.25,.268,4.46,0x505257)
    box(x+dir*.13,2.49,0,.272,.024,4.44,steel)
    const p=x+dir*.56
    for(const side of sides)box(p,3.32,side*1.27,.026,y-3.32,.026,carbon)
    box(p,2.81,0,.102,.517,3.39,carbon)
    const d=p+dir*.053
    label([d,2.84,1.67*dir],[d,2.84,-1.67*dir],.463,x===a?0:1)
  }
  for(const f of h.fixtures){
    const {s:x,offset:z}=f
    if(f.kind==='pillar'){
      pillar(x,z,.274,true)
      if(x>mid)continue
      // A low landscape departures panel and a vertical map on the column.
      box(x+.28,2.16,z-.35,.15,.61,1.46,carbon)
      label([x+.361,2.19,z+.34],[x+.361,2.19,z-1.04],.53,2)
      box(x-.49,.07,z,.53,2.04,.21,carbon)
      label([x-.74,.52,z-.113],[x-.25,.52,z-.113],1.45,4)
    }else if(f.kind==='reader'){
      reader(x,z)
      flat(x-.21,x+.21,z-.24,z+.24,.009,0x3886bc)
      if(z<0){
        box(x,.02,z-1.13,.061,1.05,.061,steel)
        box(x,1.031,z-.56,.055,.048,1.13,steel)
        box(x,.57,z-.56,.032,.43,1.04,0x2871ac)
      }
    }
  }
}
