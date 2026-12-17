import type {Batch,Point} from '../stations/frame.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'

const zinc=0x657980,steel=0xc6cece,ink=0x1d3035,wood=0xeabf89

// Ribs over the existing surveyed door recess. Local -z faces out to the street.
function pavilion(batch:Batch,sea:boolean){
  const box=batch.box.bind(batch)
  const left=sea?-7.22:-7.52,right=sea?2.16:3.26
  const lip=sea?-4.23:-1.6
  const arc=(x:number)=>sea?7.11-.045*(x+2.7)**2:5.82-1.26*Math.abs((x+1.9)/5.64)**5
  const n=28
  for(let i=0;i<n;i++){
    const a=left+(right-left)*i/n,b=left+(right-left)*(i+1)/n
    const p=(x:number,y:number,d:number):Point=>[x,arc(x)+y,d]
    batch.quad(p(a,.21,.23),p(b,.21,.23),p(b,.21,lip),p(a,.21,lip),zinc)
    batch.quad(p(a,-.045,.22),p(b,-.045,.22),p(b,-.045,lip),p(a,-.045,lip),0xc09966,[.61,.64,.98,.98])
    batch.quad(p(a,-.045,lip),p(b,-.045,lip),p(b,.21,lip),p(a,.21,lip),steel,[.59,.66,1,1])
    if(i%2===0)box(a,arc(a)-.245,lip/2,.112,.206,-lip-.18,wood)
    if(i%3===0)box(a,arc(a)-.04,lip-.012,.028,.25,.026,zinc)
  }
  for(const x of [left,right]){
    const y=arc(x)
    batch.quad([x,y-.045,.23],[x,y-.045,lip],[x,y+.21,lip],[x,y+.21,.23],zinc)
  }
  if(sea){
    for(let i=0;i<5;i++){
      const x=-6.93+i*1.35
      box(x,-.45,-3.04,.12,6.65,.097,wood)
      box(x,-.45,-3.12,.18,.98,.13,0x964f42)
    }
    for(const x of [-1.57,1.56]){
      box(x,-.45,-.102,.14,arc(x)+.26,.15,wood)
      box(x,-.45,-.18,.19,1.13,.14,0x945549)
    }
    // Return the freestanding edge to the zinc roof, rather than a cut pane.
    for(let i=0;i<4;i++){
      const z=2.14*i
      batch.quad([1.66,-.42,z],[1.66,-.42,z+2.14],[1.66,6.4,z+2.14],[1.66,6.4,z],0x61868d,[.25,.25,.88,.84])
      box(1.69,-.45,z+.16,.12,6.88,.12,ink)
      box(1.72,-.45,z+1.07,.2,1.18,2.14,0x875348)
    }
  }else{
    box(0,-.29,-.47,6.12,.404,.67,0x948e88)
    // Split slate at Gyldénintie; darker joints beneath the timber shoulder.
    for(let i=0;i<23;i++){
      const y=-.35+i*.227
      box(-5.27,y,-.12,4.23,.206,.106,0x47535d+(i%4)*0x080808)
      box(-6.14+(i%3)*.65,y,-.178,.026,.207,.027,ink)
    }
    for(const x of [-2.84,-1.34,1.34,2.84]){
      const y=arc(x)
      box(x,-.31,-.215,.185,y+.09,.184,wood)
      box(x,-.31,-.223,.21,.72,.205,zinc)
      box(x,y-.33,-.74,.19,.16,1.165,wood)
    }
  }
}

function lauttis(batch:Batch){
  const box=batch.box.bind(batch)
  // Sloped paving across the mall threshold where the packed grass climbs
  // on the plaza side. Return its edges to the terrain; leave the doors level.
  const height=(x:number,z:number)=>.196+.055*z+.063*Math.max(0,-x-1.26)
  box(0,.01,-.21,2.56,.246,.419,0x939597)
  for(let i=0;i<16;i++){
    const a=-5.12+i*.64,b=a+.64
    const p=(x:number,z:number):Point=>[x,height(x,z),z]
    for(let j=0;j<6;j++){
      const u=-.01-j*.62,v=u-.62
      batch.quad(p(a,u),p(b,u),p(b,v),p(a,v),(i+j)%3===0?0x9ca09b:0xafb1ab,[.75,.74,.91,.92])
    }
    batch.quad(p(a,-3.73),p(b,-3.73),[b,-.53,-3.73],[a,-.53,-3.73],zinc)
  }
  for(const x of [-5.12,5.12])batch.quad([x,-.55,-.13],[x,-.55,-3.73],[x,height(x,-3.73),-3.73],[x,height(x,-.13),-.13],zinc)
  // Two-storey white reveal against the black mullions of the shopping centre.
  for(const side of [-1,1]){
    box(side*4.86,-.42,-.22,.47,6.26,.46,0xf2eee6)
    box(side*4.86,-.42,-.25,.51,.99,.47,0x888d91)
    box(side*1.39,-.44,-.16,.19,4.14,.17,ink)
  }
  box(0,5.46,-.19,10.18,.46,.54,0xf2eee6)
  for(let j=0;j<12;j++){
    const x=(j-5.5)*.753
    batch.quad([x-.346,4.18,-.22],[x+.346,4.18,-.22],[x+.346,5.4,-.22],[x-.346,5.4,-.22],
      0x7d9bac,[.32,.42,.71,.83])
    if(j%3===1)box(x,4.37,-.241,.54,.052,.04,0xffe6be)
  }
  for(let i=0;i<13;i++)box((i-6)*.461,3.83,-.86,.079,.087,1.47,steel)
}

function harbour(batch:Batch,head:number){
  const box=batch.box.bind(batch)
  const turquoise=0x48535a,red=0xa7a4a0
  const ground=(z:number)=>.156+.024*z
  for(let i=0;i<8;i++){
    const a=-.28-i*.57,b=a-.57
    for(let j=0;j<12;j++){
      const l=-3.45+j*.575,r=l+.575
      batch.quad([l,ground(a),a],[r,ground(a),a],[r,ground(b),b],[l,ground(b),b],(i+j)%3===1?0x9c9b96:0xb1b1aa,
        [.73+.02*i,.71+.02*i,.78+.02*i,.81+.02*i])
    }
  }
  // Paired street bays under the continuous slatted portico. Keep the existing
  // sign above the soffit visible from across the pavement.
  box(0,head-.24,-.8,6.92,.17,2.17,ink)
  box(0,head-.27,-1.88,6.92,.21,.083,turquoise)
  for(let i=0;i<22;i++)box((i-10.5)*.31,head-.34,-.88,.115,.104,1.86,zinc)
  for(const side of [-1,1]){
    const x=side*3.13
    box(x,-.5,-1.39,.5,head+.23,.49,0xc0bdb4)
    for(const y of [.23,1.56,2.89])box(x,y,-1.39,.503,.023,.5,0x7d8281)
    box(x,-.49,-1.39,.54,.86,.54,0x626b6e)
    batch.quad([x,-.4,.15],[x,-.4,-1.29],[x,head-.28,-1.29],[x,head-.28,.15],0x3e7379,[.57,.79,1.15,.84])
    box(side*2.31,head-.37,-.75,.78,.044,.32,0xffffee)
  }
  // Protect the frame from the host block's projecting ground-floor plinth.
  box(0,-.55,-.19,6.91,head+.35,.04,turquoise)
  for(const side of [-1,1]){
    const x=side*2.7
    batch.quad([x-.57,.12,-.23],[x+.57,.12,-.23],[x+.57,head-.38,-.23],[x-.57,head-.38,-.23],0x76a6b0,[.18,.39,.82,.59])
    box(x,.87,-.261,1.12,.06,.05,steel)
    box(x,2.49,-.261,1.12,.06,.05,ink)
  }
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.991
    box(x,-.44,-.33,.976,2.96,.14,red)
    batch.quad([x-.384,.31,-.41],[x+.384,.31,-.41],[x+.384,2.32,-.41],[x-.384,2.32,-.41],0x86a2a3,[.15,.24,.64,.55])
    box(x,1.08,-.49,.77,.081,.094,steel)
    box(x,.02,-.417,.931,.13,.079,steel)
    for(let j=-2;j<=2;j++)box(x+j*.156,1.52,-.432,.041,.046,.026,0xf5f2e7)
    batch.quad([x-.465,2.55,-.33],[x+.465,2.55,-.33],[x+.465,head-.24,-.33],[x-.465,head-.24,-.33],0x628997,[.46,.51,.88,.79])
    box(x+.492,2.51,-.382,.059,head-2.7,.1,turquoise)
  }
  box(0,2.494,-.404,4.22,.083,.162,turquoise)
  box(0,2.61,-.389,5.84,.18,.11,0xf6f3ed)
  box(0,2.79,-.389,5.84,.238,.11,0xce2013)
  for(const z of [-4.84,-.28])box(0,-.3,z,6.9,.3+ground(z),.021,0x787777)
  for(const x of [-3.45,3.45])batch.quad([x,-.4,-4.84],[x,ground(-4.84),-4.84],[x,ground(-.28),-.28],[x,-.4,-.28],0x787777)
}

export function westernEntrance(batch:Batch,id:string,label:string,head:number,standard:()=>void){
  if(id===RUOHOLAHTI)return harbour(batch,head)
  standard()
  if(id===KOIVUSAARI)pavilion(batch,true)
  if(id===LAUTTASAARI){
    if(label==='A')pavilion(batch,false)
    else lauttis(batch)
  }
}
