import {initialLevel} from '../../../render/levels.js'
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

const steel=0xa7a6a6,ink=0x23222a,white=0xfaffff
/** A round steel post. */
export function post(batch:Batch,high:boolean,x:number,z:number,r:number,y:number,h:number,taper=1){
  const n=high?16:10
  for(let i=0;i<n;i++){
    const p=(j:number,w:number,t:number):Point=>[x+w*Math.cos(j*2*Math.PI/n),t,z+w*Math.sin(j*2*Math.PI/n)]
    const glow=.31+1.23*Math.cos(3.43*i/n*Math.PI)**6
    batch.quad(p(i,r,y),p(i+1,r,y),p(i+1,r*taper,y+h),p(i,r*taper,y+h),steel,[glow*.6,glow*.6,glow,glow])
    if(r>.1)batch.quad(p(i,r*taper,y+h),p(i+1,r*taper,y+h),p(i+1,r*taper-.012,y+h-.014),p(i,r*taper-.012,y+h-.014),white)
    batch.quad(p(i,r*taper,y+h-.014),p(i+1,r*taper,y+h-.014),p(i,0,y+h-.014),p(i,0,y+h-.014),ink)
  }
}

/** A round steel bin on a foot, with a dark mouth. */
export function bin(batch:Batch,x:number,z:number){
  post(batch,true,x,z,.035,0,.4)
  post(batch,true,x,z,.15,.38,.52,1.06)
}

/** The case of the map that `islandDirectory` puts on both sides of it. */
export function mapCase(batch:Batch,x:number){
  batch.box(x,0,0,.27,.1,1.06,0x525355)
  batch.box(x,.1,0,.205,2.1,1.02,0x202327)
  batch.box(x,2.2,0,.22,.025,1.04,0x898c8b)
}

/** An iron grating in the floor. */
export function drain(batch:Batch,x:number,z:number){
  const quad=(l:number,r:number,b:number,f:number,y:number,color:number)=>batch.quad([l,y,b],[l,y,f],[r,y,f],[r,y,b],color)
  quad(x-.3,x+.3,z-.19,z+.19,.006,0x4c4d4e)
  for(let k=0;k<11;k++)quad(x-.27+k*.05,x-.245+k*.05,z-.16,z+.16,.008,0x101112)
}

/** The wooden seats of Hakaniemi and Sörnäinen, five in a row, on steel feet. They stand back to back or along a wall:
 * `sides` says which ways they look, and (x,z) is behind their backs. */
export function curvedSeats(batch:Batch,x:number,z:number,sides:readonly number[],high:boolean){
  const lone=sides.length===1
  for(const k of [-1,1]){
    batch.box(x+k*1.1,.268,lone?z+sides[0]*.24:z,.068,.078,lone?.42:.81,steel)
    for(const s of sides)post(batch,high,x+k*1.1,z+s*.31,.039,0,.32)
  }
  const curve=[[.62,.415],[.61,.444],[.557,.46],[.209,.409],[.165,.423],[.132,.47],[.065,.843],[.043,.862],[.012,.854]]
  const grooves=initialLevel.passes===3?[.24,.49,.74]:[1/3,2/3]
  for(const s of sides){
    batch.box(x,.31,z+.36*s,2.71,.075,.09,0x67636a)
    batch.box(x,.34,z+.19*s,2.71,.065,.09,steel)
    for(let j=-2;j<=2;j++){
      const at=(u:number,d:number,h:number):Point=>[x+j*.55+u,h,z+s*d]
      for(let i=1;i<curve.length;i++){
        const [a,y]=curve[i-1],[b,h]=curve[i],r=.257
        const glow=[.31,.86,1.53,1.05,.87,.96,1.16,1.46,.61]
        batch.quad(at(-r,a,y),at(r,a,y),at(r,b,h),at(-r,b,h),0xbc874a,[glow[i-1],glow[i-1],glow[i],glow[i]])
        for(const k of [-1,1])batch.quad(at(k*r,a,y),at(k*r,b,h),at(k*r,b-.018,h-.021),at(k*r,a-.018,y-.021),0x7d512c)
      }
      for(const i of [3,6]){
        const [a,y]=curve[i-1],[b,h]=curve[i]
        const seam=(k:number,t:number)=>at(k*.256,a+(b-a)*t+(i===6?.004:0),y+(h-y)*t+.003)
        for(const t of grooves)batch.quad(seam(-1,t),seam(1,t),seam(1,t+.028),seam(-1,t+.028),0x513321)
      }
      for(const k of [-1,1]){
        const u=k*.178
        batch.quad(at(u,.174,.37),at(u,.106,.37),at(u,.023,.82),at(u,.046,.82),0x6a6867)
      }
    }
  }
}

/** A machine with cold drinks. The goods stand on lit shelves behind a pane, and invented wrappers are all it sells.
 * `rear` is where its back is, which two machines back to back share. */
export function drinksMachine(batch:Batch,glass:Batch,x:number,z:number,front:readonly [number,number],base=0,rear=-.42){
  const at=facing(x,z,front,base),red=0xa8161c,dark=0x1b1d21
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
