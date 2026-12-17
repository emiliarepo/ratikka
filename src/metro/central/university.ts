import type {HallBatches,TicketHall} from '../passage/hall.js'
import type {Point} from '../stations/frame.js'
import {pave} from './paving.js'

const ink=0x25282b,steel=0xa7a6a0,cream=0xece7da,warm=0xfff0cc
const sides=[-1,1]

// A shared, low retail concourse at level −1. From the bank, Kaisaniemenkatu
// continues along the hall while Vilhonkatu branches to the passenger's right.
// Opintoputki is the distinct continuation toward Yliopistonkatu, not this hall.
export function universityHall(hall:TicketHall,{plain:b,tiles,hallSigns}:HallBatches,high:boolean){
  const {start:a,end:e,halfWidth:w,ceiling:h}=hall
  const mx=(a+e)/2,box=b.box.bind(b)
  const quad=(p:Point,q:Point,y:number,row:number)=>
    hallSigns.quad(p,q,[q[0],q[1]+y,q[2]],[p[0],p[1]+y,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
  pave(tiles,hall)
  b.quad([a,h,-w],[e,h,-w],[e,h,w],[a,h,w],0xc2bdb2,[.81,.94,1,.94])

  // The wall returns are shops and a lift lobby, not solid texture panels
  // filling the entire view. Keep the public throat open at either end.
  for(const [s,invert,l,r] of [[a,1,-3.27,3.27],[e,-1,-3.82,2.02]]){
    const y=s===a?2.95:3.58
    for(const [z,u] of [[-w,l],[r,w]]){
      const f=s+invert*.018,zt=(z+u)/2
      b.quad([s,0,z],[s,0,u],[s,h,u],[s,h,z],s===a?0x4e4c47:0xb6b0a7)
      box(f,0,zt,.06,.142,u-z,ink)
      if(s===a){
        box(f,2.43,zt,.071,.32,u-z,ink)
        for(let off=z+.55;off<u-.16;off+=.99){
          const colour=off<0?0xaf9667:0x5d6e72
          b.quad([f,.16,off-.42],[f,.16,off+.42],[f,2.42,off+.42],[f,2.42,off-.42],
            colour,[.41,.63,1.34,.88])
          box(f+.023,.16,off-.44,.055,2.31,.04,steel)
          box(f+.024,1.99,off,.061,.079,.81,warm)
        }
      }else{
        // Photographed upper bank is a glazed island with two lift doors to
        // the right when facing down, not a tunnel punched through bare rock.
        const f=s-.079
        b.quad([f,.16,z],[f,.16,u],[f,2.77,u],[f,2.77,z],0x526266,[.41,.63,1.08,.87])
        const n=Math.max(2,Math.round((u-z)/1.11))
        for(let i=0;i<n;i++){
          const wd=(u-z)/n,d=z+(i+.5)*wd
          box(f-.041,.12,d-wd/2,.055,2.65,.05,steel)
          if(d>2){
            box(f-.059,.09,d,.091,2.33,wd-.134,ink)
            for(const k of sides){
              box(f-.117,.14,d+k*(wd-.2)*.24,.032,2.22,(wd-.2)*.47,0x80969a)
              box(f-.137,1.08,d+k*(wd-.19)*.36,.017,.19,.037,steel)
            }
          }else{
            b.quad([f-.056,.25,d-wd*.43],[f-.056,.25,d+wd*.43],
              [f-.056,2.58,d+wd*.43],[f-.056,2.58,d-wd*.43],0x31564f,[.36,.57,1.24,.93])
            box(f-.069,2.12,d,.022,.028,wd*.89,0xa5c7be)
          }
        }
        box(f-.07,2.49,zt,.06,.24,u-z,0xbd3020)
        box(f-.081,2.41,zt,.07,.08,u-z,0xe6e1d7)
        if(z>0)quad([f-.12,2.437,z+.49],[f-.12,2.437,z+3.04],.275,3)
      }
    }
    b.quad([s,y,l],[s,y,r],[s,h,r],[s,h,l],cream)
    box(s+invert*.05,y-.085,(l+r)/2,.18,.11,r-l+.19,ink)
    box(s+invert*.1,y-.102,(l+r)/2,.085,.014,r-l-.19,warm)
  }

  for(const k of sides){
    const d=k*w
    box(mx,0,d,e-a,h,.16,0x44413c)
    const bays=k<0?[[.18,3.8,0xf5c03a],[4.02,8.61,0xaf9834],[8.93,11.38,0x4f5356],[11.74,15.87,0x6a6b60]]:
      [[.16,4.87,0x425453],[5.16,8.95,0xb93157],[9.32,13.33,0x727975],[13.62,15.84,0x42423c]]
    for(const [lo,hi,ribbon] of bays){
      const left=a+lo,right=a+hi,x=(left+right)/2,span=right-left
      const lit=ribbon===0xf5c03a||ribbon===0xaf9834||ribbon===0xb93157
      const face=d-k*.262,inner=d-k*.154
      box(x,.04,inner,span,2.59,.036,lit?0x9b8064:0x44494a)
      box(x,2.54,(face+inner)/2,span,.34,.284,ink)
      box(x,2.61,face-k*.204,span-.15,.146,.057,ribbon)
      box(x,2.47,face-k*.205,span*.96,.04,.05,lit?warm:0xd9e3da)
      box(x,.01,face,span,.123,.048,steel)
      for(let i=left+.37;i<right-.14;i+=.92){
        box(i,.1,face,.038,2.45,.042,steel)
        const n=Math.min(right-.026,i+.85),glass=(lit?0xcacfbc:0x71949b)
        b.quad([i+.03,.17,face-k*.03],[n,.17,face-k*.03],[n,2.49,face-k*.03],[i+.03,2.49,face-k*.03],
          glass,lit?[.49,.62,1.38,1.12]:[.16,.22,.85,.67])
        box((i+n)/2,2.22,face-k*.037,n-i-.07,.035,.02,lit?0xffdda6:0xbbc5c6)
        if(lit){
          for(let j=0;j<3;j++){
            const y=.43+j*.44
            box((i+n)/2,y,face-k*.057,n-i-.08,.035,.056,0x857866)
            for(let u=0;u<(high?5:3);u++){
              const v=(u+j+(i>mx?2:0))%5
              box(i+.123+u*(n-i-.16)/(high?5:3),y+.041,face-k*.068,.063,.14+(v%3)*.035,.068,
                [0xf8d9a1,0x9a4935,0xd18d35,0x529294,0x747f59][v])
            }
          }
        }
      }
      if(ribbon===0xaf9834){
        // Lit café counter, appliances and an open return between columns.
        const z=face-k*.73
        box(x-.41,0,z,span-.92,.97,.86,0x6e5c4c)
        box(x-.41,.97,z,span-.81,.087,.91,0xeee4cd)
        box(x-.72,1.06,z,1.54,.48,.56,0x726658)
        for(const y of [1.21,1.39])box(x-.72,y,z-k*.296,1.48,.057,.032,0xf9d89b)
        for(const u of [x+.61,x+1.18]){
          box(u,2.24,z,.482,.3,.099,0x536e75)
          for(const y of [2.28,2.36,2.44])box(u,y,z-k*.059,.41,.026,.027,0xe2e7d0)
        }
      }
    }
  }

  // Localised warm metal slats in a lit, asymmetrical ceiling recess, with
  // stamped downturned saddles in the central white perforated-metal field.
  const point=(s:number,z:number,y:number):Point=>[s,y,z]
  const reps=high?28:15
  const c=a+3.1,r=3.35,zc=.6
  for(let i=0;i<reps;i++){
    const t=i*Math.PI*2/reps,u=(i+1)*Math.PI*2/reps
    const arc=(v:number,rad:number,y:number)=>point(c+Math.sin(v)*rad*.76,zc+Math.cos(v)*rad*1.41,y)
    b.quad(arc(t,0,h-.172),arc(u,0,h-.172),arc(u,r,h-.19),arc(t,r,h-.19),0x6f5849)
    b.quad(arc(t,r,h-.21),arc(u,r,h-.21),arc(u,r+.36,h-.23),arc(t,r+.36,h-.23),
      0xf6e5e3,[1.34,1.34,.63,.63])
  }
  for(let i=-reps;i<=reps;i++){
    const z=zc+i*r*1.4/reps,reach=r*.76*Math.sqrt(Math.max(0,1-(i/reps)**2))
    if(reach>0.1)box(c,h-.206,z,reach*2,.03,.046,0xcea987)
  }
  function saddle(s:number,d:number){
    const n=high?10:4,r=.51
    const f=(t:number,z:number):Point=>[s+r*t,h-.041-.115*(1-t*t),d+z]
    for(let i=0;i<n;i++){
      const t=2*i/n-1,u=2*(i+1)/n-1
      const q=.83+.5*Math.abs(t)**2,v=.83+.5*Math.abs(u)**2
      b.quad(f(t,-.31),f(u,-.31),f(u,.31),f(t,.31),cream,[q,v,v,q])
    }
    for(const k of sides)b.quad(f(-1,k*.316),f(1,k*.316),point(s+r,d+k*.452,h-.082),
      point(s-r,d+k*.452,h-.082),warm,[1.25,1.25,.84,.84])
  }
  for(let s=a+.66;s<e-.58;s+=1.36)for(const d of [-5.47,-2.77,.68,3.8,6.32]){
    if(s<a+6&&Math.abs(d-zc)<4.88)continue
    if(Math.round((s-a)/1.36+d)%3===0){saddle(s,d);continue}
    box(s,h-.087,d,.41,.075,.29,ink)
    for(const k of sides){
      const t=s+k*.09
      b.quad([t-.06,h-.091,d-.077],[t+.06,h-.091,d-.077],[t+.06,h-.091,d+.077],[t-.06,h-.091,d+.077],
        0xfffcf4,[1.42,1.42,1.42,1.42])
    }
  }
  for(const s of [a+.24,a+6.46,e-.35]){
    box(s,h-.205,0,.26,.196,2*w,cream)
    box(s-.171,h-.217,0,.04,.024,2*w-.33,steel)
  }

  // Sign double-face has different information in each travel direction.
  // Downward: Metro. Looking out from the bank: A ahead, B right.
  const s=a+.61
  box(s,2.76,.04,.109,.57,9.21,ink)
  quad([s-.059,2.8,-4.45],[s-.059,2.8,4.45],.48,1)
  quad([s+.059,2.8,4.45],[s+.059,2.8,-4.45],.48,0)
  const lip=e-.43
  box(lip,2.81,-.9,.13,.5,5.91,ink)
  box(lip+.04,3.33,-.9,.055,.4,.06,steel)
  // Clock in the left-hand approach as in the actual 2024/25 photographs.
  const cz=-5.66,cy=2.69,cx=e-1.42
  for(let i=0;i<24;i++){
    const p=(j:number,r:number,x:number):Point=>[x,cy+r*Math.sin(j*Math.PI/12),cz+r*Math.cos(j*Math.PI/12)]
    b.quad(p(i,0,cx),p(i+1,0,cx),p(i+1,.304,cx),p(i,.304,cx),0xf3ebd7)
    b.quad(p(i,.305,cx),p(i+1,.305,cx),p(i+1,.348,cx),p(i,.348,cx),ink)
    b.quad(p(i,.348,cx),p(i+1,.348,cx),p(i+1,.348,cx+.064),p(i,.348,cx+.064),ink)
    if(i%2===0)b.quad(p(i,.27,cx-.008),p(i+.18,.27,cx-.008),p(i+.24,.299,cx-.008),p(i,.299,cx-.008),ink)
  }
  box(cx-.01,cy,cz,.021,.19,.031,ink)
  box(cx-.016,cy-.012,cz+.068,.024,.024,.142,ink)
  box(cx+.05,cy+.35,cz,.055,h-cy-.35,.056,ink)
  // Suspended service display below the identity sign, above head height.
  box(e-.238,2.512,-.85,.126,.31,1.07,0x283241)
  b.quad([e-.307,2.54,-1.34],[e-.307,2.54,-.36],[e-.307,2.79,-.36],[e-.307,2.79,-1.34],
    0x346ed0,[.74,.81,1.09,1.24])
  for(let j=0;j<4;j++)box(e-.316,2.57+j*.053,-.88,.016,.018,.82,0xbadefb)
  quad([lip-.068,2.84,-3.78],[lip-.068,2.84,1.98],.441,1)
  for(const f of hall.fixtures){
    const {s,offset:d,kind}=f
    if(kind==='reader'){
      box(s,0,d,.16,1.14,.186,steel)
      box(s-.017,1.12,d,.231,.26,.237,0x007bc6)
      box(s-.138,1.19,d,.021,.081,.174,0xb8dbe5)
    }else if(kind==='pillar'){
      box(s,0,d,.41,h,.41,0x9c9b96)
      box(s,.02,d,.44,.082,.44,steel)
    }else if(kind==='machine'){
      box(s,0,d,.85,1.78,.79,0x1265a0)
      box(s,1.03,d-.406,.56,.45,.041,0xc0e1e6)
      box(s,.48,d-.408,.62,.25,.035,0x4d666b)
      box(s,1.62,d-.411,.74,.1,.041,0xe7eeef)
    }else if(kind==='lift'){
      box(s,0,d,2.02,2.66,.08,ink)
      for(const k of sides)box(s+k*.439,.025,d-.048,.852,2.27,.048,steel)
      quad([s+.889,2.335,d-.062],[s-.889,2.335,d-.062],.27,3)
    }
  }
}
