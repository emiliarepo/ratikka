import type {BridgeBatch,UV,Lights} from './mesh.js'
import {lerp3} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import type {Point} from '../../core/route.js'
import {profile,length,crown,stations,pylon,type Strip,type DeckProfile} from './profile.js'
import {frame} from './mesh.js'

type DeckBatch=Pick<BridgeBatch,'quad'|'box'|'along'>
type Row=ReturnType<typeof row>

const pale=0xd4d3c9, steel=0x9ca5a9, shadow=0x505c66, paint=0xfff9e6
const uv=(u:number,v:number,U:number,V:number):UV=>[u,v,U,v,U,V,u,V]

function row(b:DeckProfile,s:number){
  const {left,right,strips}=profile(b,s)
  const p=frame(b,s), step=strips.find(l=>l.kind==='cycle')
  return {s,p,strips,left,right,step}
}

function rail(m:DeckBatch,a:Row,b:Row,sign:number,divider:boolean,wind:boolean) {
  function edge(t:Row) {
    const strip=divider?t.strips.find(l=>l.b===4.55):sign<0?t.strips[0]:t.strips.at(-1)
    if(!strip)throw new Error('Missing bridge railing strip')
    const x=divider?4.47:sign<0?-t.left+.18:t.right-.18
    const y=sign<0?strip.low:strip.high
    return (offset:number,h:number)=>t.p(x+offset*sign,y+h)
  }
  const p=edge(a), q=edge(b)
  const lean=divider?0:wind?-.165:.115
  const top=divider?1.12:wind?1.48:1.28
  function face(x:number,y:number,X:number,Y:number,color:number,key?:'fins'|'strip',tex?:UV){
    m.quad(p(x,y),q(x,y),q(X,Y),p(X,Y),color,key,tex)
  }
  function bar(x:number,y:number,w:number,h:number,color:number) {
    m.along(p(x,y),q(x,y),()=>{
      face(x-w,y-h,x+w,y-h,shadow)
      face(x+w,y-h,x+w,y+h,color)
      face(x+w,y+h,x-w,y+h,pale)
      face(x-w,y+h,x-w,y-h,color)
    })
  }
  bar(0,.085,.135,.09,steel)
  const blade=wind?-.098:.034
  face(0,.17,lean*.71+blade,.96,0xd1d4d1,'fins',uv(a.s/1.04,0,b.s/1.04,.7))
  face(lean*.71+blade,.96,lean,top,0xecefe9,'fins',uv(a.s/1.04,.7,b.s/1.04,1))
  bar(lean,top,.069,.046,0xb5b7b5)
  bar(lean*.71+blade-.043,.94,.05,.036,0xc0c4bf)
  face(lean*.71+blade-.095,.902,lean*.71+blade-.095,.976,0xc0c4bf,'strip',uv(0,0,1,1))
  if(wind){
    face(0,.16,-.05,.44,0xaab3b7)
    bar(-.077,.38,.034,.036,0xc4a258)
  }
  const n=Math.floor(a.s/2.6)+1
  if(n*2.6<=b.s){
    const t=(n*2.6-a.s)/(b.s-a.s)
    const at=(x:number,h:number)=>lerp3(p(x,h),q(x,h),t)
    m.along(at(0,.16),at(lean,top),()=>{m.quad(at(-.046,.16),at(.046,.16),at(lean+.046,top),at(lean-.046,top),steel)})
  }
}

function graniteRail(m:DeckBatch,a:Row,b:Row,sign:number) {
  const edge=(t:Row)=>(x:number,h:number)=>t.p(sign*(11-x),(sign>0?t.strips[t.strips.length-1].high:t.strips[0].low)+h)
  const p=edge(a), q=edge(b)
  function face(x:number,y:number,X:number,Y:number,color:number,key:'plain'|'stone'='plain') {
    m.quad(p(x,y),q(x,y),q(X,Y),p(X,Y),color,key,key==='stone'?uv(a.s/9,y/3.2,b.s/9,Y/3.2):null)
  }
  face(-.02,-.6,-.02,-.4,0x776762)
  face(-.02,-.6,.09,-.6,0x463c39)
  face(.05,.835,.46,.835,0x64514a)
  face(-.02,-.4,.05,-.34,0xbcaba0)
  for(const x of [.05,.46])face(x,-.34,x,.89,0x958177,'stone')
  face(-.01,.88,-.01,1.05,0x907c72)
  face(.52,.88,.52,1.05,0x826d64)
  face(-.01,1.05,.52,1.05,0xb4a295)
  face(-.01,.88,.52,.88,0x473c39)
}

// Markings are cut at the same stations as the strips they sit on.
function span(b:DeckProfile,m:DeckBatch,a:Row,c:Row) {
  const {quad}=m, granite=b.kind==='granite'
  function stripe(i:number,start:(l:Strip)=>number,width:number,color=paint,period=0,painted=0){
    function point(t:Row,dx:number){
      const l=t.strips[i], x=start(l)+dx
      return t.p(x,l.low+(l.high-l.low)*(x-l.a)/(l.b-l.a)+.006)
    }
    if(!period)return quad(point(a,0),point(c,0),point(c,width),point(a,width),color)
    const at=(s:number,w:number):Point=>{
      const p=point(a,w),q=point(c,w)
      const value=(k:number)=>p[k]+(q[k]-p[k])*(s-a.s)/(c.s-a.s)
      return [value(0),value(1),value(2)]
    }
    for(let s=Math.floor(a.s/period)*period;s<c.s;s+=period){
      const lo=Math.max(s,a.s),hi=Math.min(s+painted,c.s)
      if(hi>lo)quad(at(lo,0),at(hi,0),at(hi,width),at(lo,width),color)
    }
  }
  const n=Math.ceil((c.s-a.s)*2)
  const sub=b.heights?Array.from({length:n},(_,i)=>i===n-1?c:row(b,a.s+(c.s-a.s)*(i+1)/n)):null
  for(const [i,l] of a.strips.entries()){
    const k=c.strips[i], scale=l.map==='pave'?3.2:3
    let light:Lights|undefined
    if(!granite && l.kind==='walk'){
      if(!i)light=[0,0,k.b-k.a,l.b-l.a]
      if(i===a.strips.length-1)light=[l.b-l.a,k.b-k.a,0,0]
    }
    if(l.kind==='track' && sub){
      let prev=a
      for(const next of sub){
        const v=prev.strips[i],w=next.strips[i]
        quad(prev.p(v.a,v.low),next.p(w.a,w.low),next.p(w.b,w.high),prev.p(v.b,v.high),
          l.color,l.map,[prev.s/scale,v.a/scale,next.s/scale,w.a/scale,next.s/scale,w.b/scale,prev.s/scale,v.b/scale],light,l.kind)
        prev=next
      }
    } else quad(a.p(l.a,l.low),c.p(k.a,k.low),c.p(k.b,k.high),a.p(l.b,l.high),l.color,l.map,
      [a.s/scale,l.a/scale,c.s/scale,k.a/scale,c.s/scale,k.b/scale,a.s/scale,l.b/scale],light,l.kind)
    if(i>0){
      const y=a.strips[i-1].high, z=c.strips[i-1].high
      if(y!==l.low || z!==k.low)
        quad(a.p(l.a,y),c.p(k.a,z),c.p(k.a,k.low),a.p(l.a,l.low),0x837f78)
    }
    if(i===0)stripe(i,v=>v.a+(granite ? .54 : .32),.072,0x757675)
    if(i===a.strips.length-1)stripe(i,v=>v.b-(granite ? .61 : .39),.072,0x757675)
    if(l.kind==='cycle'&&!granite){
      const edge=l.b<0?-1:1
      stripe(i,v=>edge<0?v.a:v.b-.11,.11)
      const j=i+edge
      stripe(j,v=>edge<0?v.b-.125:v.a,.125,0xe2dfd3)
      if(!b.pairedPaths)stripe(i,v=>(v.a+v.b)/2-.04,.08,paint,3,1)
    }
    if(l.kind==='road'&&!granite){
      const side=l.a>0?1:-1
      stripe(i,v=>side===1?v.b-.27:v.a+.17,.10)
      stripe(i,v=>side===1?v.a+.05:v.b-.15,.10,paint,6,3)
      if(!b.pairedPaths && l.b-l.a>5) stripe(i,v=>(v.b+v.a)/2,.1)
    }
  }
  for(const side of [-1,1]){
    if(granite){graniteRail(m,a,c,side);continue}
    rail(m,a,c,side,false,crown(b)&&side>0)
    const p=(t:Row)=>(inset:number,h:number)=>t.p(side*((side>0?t.right:t.left)-inset),h)
    const y=side>0?a.strips[a.strips.length-1].high:a.strips[0].low
    const z=side>0?c.strips[c.strips.length-1].high:c.strips[0].low
    const A=p(a),B=p(c)
    const bottom=crown(b)?-1.11:b.kind==='slab'?-1.27:-.94
    // V records how much reflected light reaches each edge of the deck.
    // The closed underside alone casts the shadow of the whole deck.
    quad(A(0,y),B(0,z),B(0,z-.32),A(0,y-.32),0xafb3b0,'hull',uv(0,0,1,.09))
    quad(A(0,y-.32),B(0,z-.32),B(1.86,bottom),A(1.86,bottom),0x757e81,'hull',uv(0,.54,1,.36))
    quad(A(0,y-.23),B(0,z-.23),B(-.035,z-.27),A(-.035,y-.27),shadow)
    quad(A(1.86,bottom),B(1.86,bottom),c.p(0,bottom),a.p(0,bottom),0x686f74,'hull',uv(0,.36,1,.08))
  }
  if(crown(b))rail(m,a,c,1,true,false)
}

function bike(m:DeckBatch,t:Row,sign:number) {
  if(!t.step)throw new Error('Missing bridge cycle strip')
  const l=t.step, x=(l.a+l.b)/2+sign*(l.b-l.a)*.25
  const p=(u:number,v:number)=>t.p(x+u*sign,l.low+(l.high-l.low)*(x+u*sign-l.a)/(l.b-l.a)+.013,sign*v)
  function line(a:number,b:number,c:number,d:number,w=.024){
    const n=w/Math.hypot(c-a,d-b),u=(b-d)*n,v=(c-a)*n
    m.quad(p(a+u,b+v),p(c+u,d+v),p(c-u,d-v),p(a-u,b-v),paint)
  }
  for(const z of [-.42,.42])for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=a+Math.PI/8
    line(-.13+.174*Math.cos(a),z+.237*Math.sin(a),-.13+.174*Math.cos(b),z+.237*Math.sin(b))
  }
  line(-.13,-.42,-.11,0);line(-.11,0,.13,-.19);line(.13,-.19,-.13,-.42)
  line(.13,-.19,.13,.22);line(.13,.22,-.11,0);line(-.13,.42,.26,.12)
  line(.26,.12,.26,.3);line(.19,-.28,.19,-.09,.035)
  line(0,.86,0,1.53,.042);line(-.18,1.28,0,1.55,.043);line(.18,1.28,0,1.55,.043)
}

/** Two steel combs over a rubber seal, where a bridge grows and shrinks with the weather. Tyres keep the steel bright, and salt makes its edges brown. */
function comb(m:DeckBatch,l:Strip,at:(x:number,h:number,q:number)=>Point) {
  const level=(x:number)=>l.low+(l.high-l.low)*(x-l.a)/(l.b-l.a||1)
  const plate=(a:number,b:number,q:number,Q:number,color:number,lift=0)=>
    m.quad(at(a,level(a)+lift,q),at(b,level(b)+lift,q),at(b,level(b)+lift,Q),at(a,level(a)+lift,Q),color)
  plate(l.a,l.b,-.02,.46,0x3a332e)
  plate(l.a,l.b,.02,.15,0x77736d,.002)
  plate(l.a,l.b,.29,.42,0x706c67,.002)
  const teeth=Math.max(1,Math.round((l.b-l.a)/.11)),wide=(l.b-l.a)/teeth
  for(let i=0;i<teeth;i++){
    const x=l.a+i*wide
    plate(x,x+wide*.46,.15,.265,0x827e78,.002)
    plate(x+wide*.5,x+wide*.96,.175,.29,0x7b7772,.002)
  }
}

export function deck(b:DeckProfile,m:DeckBatch) {
  const L=length(b),rows=stations(b).map(s=>row(b,s))
  for(let i=1;i<rows.length;i++)span(b,m,rows[i-1],rows[i])
  // A steel nose runs down to the bank. This closes the small visible
  // underside left when the ground is capped below the deck, even on curves.
  for(const t of [rows[0],rows[rows.length-1]]){
    if(crown(b)&&(b.kind==='cable')===(t.s===0))continue
    for(const l of t.strips){
      m.quad(t.p(l.a,l.low),t.p(l.b,l.high),t.p(l.b,l.high-.48),t.p(l.a,l.low-.48),0x6d6c68)
      const side=t.s===0?1:-1
      const Y=(x:number,h:number,q:number)=>t.p(x,h+.002,q*side)
      if(initialLevel.passes===3){
        comb(m,l,Y)
        continue
      }
      m.quad(Y(l.a,l.low,0),Y(l.b,l.high,0),Y(l.b,l.high,.098),Y(l.a,l.low,.098),0x4c4946)
      m.quad(Y(l.a,l.low,.098),Y(l.b,l.high,.098),Y(l.b,l.high,.13),Y(l.a,l.low,.13),0x868786)
    }
  }
  // The deck material draws the five-metre joints and centre seal
  // under the snow. Raised strips here would cut through that cover.
  if(!b.pairedPaths && rows[0].step && L>30 && b.kind!=='granite')for(let s=13;s<L-5;s+=82){
    for(const sign of [-1,1])bike(m,row(b,s),sign)
  }
  if(b.kind==='granite'){
    for(const s of [.65,16.5,37.5,58.5,L-.65])for(const side of [-1,1]){
      const p=frame(b,s)
      m.box(p,side*10.67,.66,0,.81,1.56,1.02,0x867169)
      m.box(p,side*10.67,1.45,0,.92,.16,1.13,0xb39c89)
      m.box(p,side*10.67,1.56,0,.76,.08,.98,0x927c71)
    }
  }
  if(b.kind==='cable')for(const d of [-91,-68,68,91]){
    const s=pylon(b)+d,p=frame(b,s), t=row(b,s)
    const x=t.right-.94,y=t.strips[t.strips.length-1].high
    for(const z of [-1.22,1.22])m.box(p,x,y+.21,z,.59,.42,.16,shadow)
    for(let i=0;i<6;i++)m.box(p,x-.28+i*.105,y+.445,0,.09,.08,3.38,i%2?0xa66940:0xbe8051)
    for(const z of [-1.22,1.22])m.box(p,x+.26,y+.59,z,.05,.42,.09,shadow)
    for(let i=0;i<3;i++)m.box(p,x+.26,y+.59+i*.106,0,.07,.092,3.38,0xad7249)
  }
}
