import type {Batch,Point} from './frame.js'

/* The things a passenger walks past in every hall, close enough to touch. */

type Place=(along:number,y:number,out:number)=>Point
type Light=[number,number,number,number]
/** A place beside (x,z), seen from the front: `along` to the right and `out` towards the viewer. */
const facing=(x:number,z:number,[u,v]:readonly [number,number],base:number):Place=>(along,y,out)=>[x+out*u+along*v,base+y,z+out*v-along*u]

function panel(batch:Batch,at:Place,l:number,r:number,y:number,top:number,out:number,color:number,light:Light=[1,1,1,1]){
  batch.quad(at(l,y,out),at(r,y,out),at(r,top,out),at(l,top,out),color,light)
}
function block(batch:Batch,at:Place,l:number,r:number,y:number,top:number,back:number,front:number,color:number,shine=1){
  panel(batch,at,l,r,y,top,front,color,[.62*shine,.62*shine,.95*shine,.95*shine])
  panel(batch,at,l,r,y,top,back,color,[.4,.4,.6,.6])
  for(const u of [l,r])batch.quad(at(u,y,back),at(u,y,front),at(u,top,front),at(u,top,back),color,[.4,.45,.78*shine,.66*shine])
  batch.quad(at(l,top,back),at(r,top,back),at(r,top,front),at(l,top,front),color)
  batch.quad(at(l,y,back),at(r,y,back),at(r,y,front),at(l,y,front),color,[.3,.3,.3,.3])
}

/** Single wooden seats on a steel beam. The slats run along the beam and bend up into the back, as in the photographs. */
export function woodenSeats(batch:Batch,x:number,z:number,side:number,count:number,base=0){
  const at=facing(x,z,[0,side],base),steel=0x8f9496,wood=[0xd0a666,0xc79a59,0xd8b074,0xc29353],pitch=.6
  // From the rounded front edge over the hollow of the seat to the top of the back.
  const line:[number,number][]=[[.292,.372],[.3,.412],[.272,.441],[.2,.449],[.125,.44],[.05,.43],[-.03,.424],[-.108,.428],[-.17,.452],[-.207,.505],[-.228,.575],[-.246,.648],[-.264,.72],[-.283,.792],[-.306,.858]]
  for(let i=0;i<count;i++){
    const mid=(i-(count-1)/2)*pitch,l=mid-.27,r=mid+.27
    for(const [k,b] of line.slice(1).entries()){
      const a=line[k],dy=b[1]-a[1],dz=b[0]-a[0],n=Math.hypot(dy,dz),gap=.0045/n,p=[a[0]+dz*gap,a[1]+dy*gap],q=[b[0]-dz*gap,b[1]-dy*gap]
      // Slats that look up are bright, those of the back and of the front edge less so.
      const up=Math.abs(dz)/n,shade=.6+.5*up,tone=wood[(i*5+k*3)%4],deep:[number,number]=[dy/n*.022,-dz/n*.022]
      const face=(o:number,light:number)=>batch.quad(at(l,p[1]+deep[1]*o,p[0]+deep[0]*o),at(r,p[1]+deep[1]*o,p[0]+deep[0]*o),at(r,q[1]+deep[1]*o,q[0]+deep[0]*o),at(l,q[1]+deep[1]*o,q[0]+deep[0]*o),tone,[light*.94,light,light*1.04,light*.97])
      face(0,shade);face(-1,.36)
      for(const u of [l,r])batch.quad(at(u,p[1],p[0]),at(u,q[1],q[0]),at(u,q[1]-deep[1],q[0]-deep[0]),at(u,p[1]-deep[1],p[0]-deep[0]),tone,[.62,.62,.5,.5])
    }
    // Two flat irons carry each seat.
    for(const u of [mid-.17,mid+.17]){
      block(batch,at,u-.018,u+.018,.375,.405,-.18,.24,steel)
      batch.quad(at(u-.018,.4,-.2),at(u+.018,.4,-.2),at(u+.018,.82,-.325),at(u-.018,.82,-.325),steel,[.6,.6,.9,.9])
    }
  }
  const half=count*pitch/2
  block(batch,at,-half+.06,half-.06,.3,.375,-.04,.045,steel,1.15)
  const feet=count>3?[-pitch*(count/2-.95),pitch*(count/2-.95)]:[-.4,.4]
  for(const u of feet){
    block(batch,at,u-.045,u+.045,.012,.31,-.045,.045,steel,1.1)
    block(batch,at,u-.1,u+.1,0,.014,-.16,.16,steel)
  }
}

/** A machine with cold drinks. The goods stand on lit shelves behind a pane, and invented wrappers are all it sells.
 * `rear` is where its back is, which two machines back to back share. */
export function drinksMachine(batch:Batch,glass:Batch,x:number,z:number,front:readonly [number,number],base=0,rear=-.42){
  const at=facing(x,z,front,base),red=0xa8161c,dark=0x1b1d21,steel=0x9a9ea1
  const [l,r,low,high,face,back]=[-.41,.2,.56,1.7,.4,-.06]
  // The body around the opening.
  block(batch,at,-.46,.46,.03,.09,rear+.02,.36,dark)
  for(const u of [-.48,.48])batch.quad(at(u,.09,rear),at(u,.09,face),at(u,1.9,face),at(u,1.9,rear),red,[.42,.5,.95,.7])
  panel(batch,at,-.48,.48,.09,1.9,rear,0x3a3a3d,[.5,.5,.8,.8])
  batch.quad(at(-.48,1.9,rear),at(.48,1.9,rear),at(.48,1.9,face),at(-.48,1.9,face),red)
  panel(batch,at,-.48,.48,.09,low,face,red,[.5,.5,.9,.9])
  panel(batch,at,-.48,.48,high,1.9,face,red,[1,1,1.15,1.15])
  panel(batch,at,-.48,l,low,high,face,red,[.9,.9,1,1])
  panel(batch,at,r,.48,low,high,face,dark,[.9,.9,1.5,1.5])
  // The bright box behind the pane.
  panel(batch,at,l,r,low,high,back,0xe6eef2,[.95,.95,1.35,1.35])
  for(const u of [l,r])batch.quad(at(u,low,back),at(u,low,face),at(u,high,face),at(u,high,back),0xd5dde2,[.8,.7,1.1,1.25])
  batch.quad(at(l,low,back),at(r,low,back),at(r,low,face),at(l,low,face),0x9aa2a6,[.7,.7,.6,.6])
  batch.quad(at(l,high,back),at(r,high,back),at(r,high,face),at(l,high,face),0xffffff,[1.7,1.7,1.7,1.7])
  const wrappers=[[0xc8202a,0xf4f1ea],[0x1d5fa8,0xe9eef2],[0x2f8d46,0xf1ecc8],[0xe98a1a,0xfff3d6],[0x20242c,0xc9b06a],[0xf0eee8,0x2a83b8],[0x7b2d82,0xf3d9ea],[0xe7c21e,0xb3262a]]
  const rows=5,rise=(high-low-.06)/rows
  for(let k=0;k<rows;k++){
    const y=low+.03+k*rise,bottles=k<2
    block(batch,at,l+.005,r-.005,y-.012,y,back,.26,steel)
    // Price strips on the edge of the shelf.
    for(let i=0;i<6;i++)panel(batch,at,l+.02+i*.098,l+.09+i*.098,y-.024,y+.006,.263,0xf7f6ef,[1.25,1.25,1.25,1.25])
    for(let i=0;i<6;i++){
      const [skin,label]=wrappers[(k*3+(i>>1)*(k+1)+i%2*(k&1))%wrappers.length],u=l+.055+i*.1
      for(const [depth,dim] of [[.215,1],[.12,.7]]){
        const ring=(n:number,radius:number,h:number)=>at(u+Math.sin(n*Math.PI/5)*radius,y+h,depth+Math.cos(n*Math.PI/5)*radius)
        const tube=(a:number,b:number,p:number,q:number,color:number,shine=1)=>{for(let n=-3;n<3;n++){
          // One tall highlight on the left, as every round thing under a lamp has.
          const s=(m:number)=>dim*shine*(.55+.4*Math.cos(m*Math.PI/5)+.75*Math.exp(-(((m+1.1)/.55)**2)))
          batch.quad(ring(n,p,a),ring(n+1,p,a),ring(n+1,q,b),ring(n,q,b),color,[s(n)*.85,s(n+1)*.85,s(n+1),s(n)])
        }}
        if(bottles){
          tube(0,.05,.029,.032,skin);tube(.05,.115,.032,.032,label);tube(.115,.14,.032,.03,skin)
          tube(.14,.172,.03,.012,skin);tube(.172,.19,.013,.013,label)
        }else{
          tube(0,.008,.026,.032,0xb9bdc0);tube(.008,.045,.032,.032,skin);tube(.045,.082,.032,.032,label);tube(.082,.118,.032,.032,skin);tube(.118,.127,.032,.026,0xc9cdd0,1.2)
          batch.quad(ring(-2,.026,.127),ring(2,.026,.127),ring(3,.026,.127),ring(-3,.026,.127),0xb9bdc0)
        }
      }
    }
  }
  // Lamps up both sides behind the frame.
  for(const [u,v] of [[l+.004,l+.018],[r-.018,r-.004]])panel(batch,at,u,v,low+.02,high-.02,face-.03,0xf4fbff,[2,2,2,2])
  glass.quad(at(l,low,face-.004),at(r,low,face-.004),at(r,high,face-.004),at(l,high,face-.004),0x9fb6c0,[.35,.35,.5,.5])
  // Two slanted streaks of the hall in the pane.
  for(const [a,w] of [[l+.05,.09],[l+.2,.035]])glass.quad(at(a,low+.02,face-.002),at(a+w,low+.02,face-.002),at(a+w+.24,high-.02,face-.002),at(a+.24,high-.02,face-.002),0xffffff,[.35,.35,1.1,1.1])
  for(const [a,b,c,d] of [[l-.014,r+.014,high,high+.014],[l-.014,r+.014,low-.014,low],[l-.014,l,low,high],[r,r+.014,low,high]])panel(batch,at,a,b,c,d,face+.004,0xc3c7ca,[1,1,1.2,1.2])
  // Screen, keys, card reader and the slot for coins.
  panel(batch,at,.255,.425,1.44,1.6,face+.006,0x0e1a22,[1,1,1,1])
  for(let i=0;i<3;i++)panel(batch,at,.27,.38-i*.025,1.555-i*.04,1.573-i*.04,face+.008,0x79d6e8,[1.5,1.5,1.5,1.5])
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)block(batch,at,.268+j*.05,.306+j*.05,1.345-i*.045,1.378-i*.045,face,face+.012,0xb9bdc0,1.2)
  block(batch,at,.262,.418,.98,1.13,face,face+.03,0x2c2f34,1.2)
  panel(batch,at,.28,.4,1.05,1.115,face+.032,0x2b86c4,[1.3,1.3,1.3,1.3])
  panel(batch,at,.325,.355,1.0,1.02,face+.032,0x5fe07a,[1.8,1.8,1.8,1.8])
  block(batch,at,.31,.37,.84,.92,face,face+.014,steel,1.2)
  panel(batch,at,.337,.343,.855,.905,face+.016,0x08090a)
  // The flap one reaches into.
  panel(batch,at,-.36,.15,.2,.4,face+.004,0x0b0c0e,[.8,.8,.3,.3])
  for(const [a,b,c,d] of [[-.38,.17,.4,.418],[-.38,.17,.182,.2],[-.38,-.36,.2,.4],[.15,.17,.2,.4]])block(batch,at,a,b,c,d,face,face+.018,steel,1.2)
  block(batch,at,-.35,.14,.3,.395,face+.004,face+.01,0x3b3f45,1.4)
  // The lit strip over everything: pale ice with bubbles.
  panel(batch,at,-.45,.45,high+.03,1.875,face+.006,0xd6eefb,[1.15,1.15,1.6,1.6])
  for(let i=0;i<11;i++){
    const u=-.4+i*.08,y=high+.055+(i*37%11)/11*.08,s=.008+(i*5%4)*.004
    batch.quad(at(u-s,y,face+.009),at(u,y-s,face+.009),at(u+s,y,face+.009),at(u,y+s,face+.009),0x2f8fc6,[1.2,1.2,1.2,1.2])
  }
}
