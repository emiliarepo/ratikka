export type Corner=readonly [x:number,y:number,z:number]
type Put=(colour:number,a:Corner,b:Corner,c:Corner,d:Corner)=>void
interface Leaf {
  /** Where the leaf hangs, and the way it points from there. */
  x:number;z:number;dx:number;dz:number
  width:number;low:number;high:number
  /** The panes are square on the side of the hall and eight-sided on the side of the street. */
  round?:boolean
}
const wood=0x74452a,edge=0x4c2c1b,trim=0x9a6a3f,brass=0xc79a52
const THICK=.05,PANES=5

/** One leaf of the main doors. Its five panes are real openings, so that the street shows in the hall and the hall in the street. */
export function doorLeaf(put:Put,{x,z,dx,dz,width,low,high,round=false}:Leaf){
  const p=(a:number,h:number,d:number):Corner=>[x+dx*a-dz*d,h,z+dz*a+dx*d]
  const tall=high-low,mid=width/2,r=Math.min(tall*.056,width*.19),cut=round?r*.586:0
  const centres=Array.from({length:PANES},(_,k)=>high-tall*(.175+.17*k))
  const sides=[-THICK/2,THICK/2]
  const plate=(a:number,b:number,h0:number,h1:number,colour=wood,out=0)=>{
    for(const d of sides){const q=d+Math.sign(d)*out;put(colour,p(a,h0,q),p(b,h0,q),p(b,h1,q),p(a,h1,q))}
  }
  plate(0,mid-r,low,high)
  plate(mid+r,width,low,high)
  let top=high
  for(const h of centres){plate(mid-r,mid+r,h+r,top);top=h-r}
  plate(mid-r,mid+r,low,top)
  for(const [k,h] of centres.entries()){
    const ring:(readonly [number,number])[]=round
      ?[[r,-r+cut],[r,r-cut],[r-cut,r],[-r+cut,r],[-r,r-cut],[-r,-r+cut],[-r+cut,-r],[r-cut,-r]]:[[r,-r],[r,r],[-r,r],[-r,-r]]
    ring.forEach(([a,b],i)=>{
      const [c,e]=ring[(i+1)%ring.length],w=1.13
      put(edge,p(mid+a,h+b,sides[0]),p(mid+c,h+e,sides[0]),p(mid+c,h+e,sides[1]),p(mid+a,h+b,sides[1]))
      for(const d of sides){
        const q=d*1.25
        put(trim,p(mid+a,h+b,q),p(mid+c,h+e,q),p(mid+c*w,h+e*w,q),p(mid+a*w,h+b*w,q))
      }
    })
    if(round)for(const s of [-1,1])for(const t of [-1,1])for(const d of sides)
      put(wood,p(mid+s*r,h+t*r,d),p(mid+s*r,h+t*(r-cut),d),p(mid+s*(r-cut/2),h+t*(r-cut/2),d),p(mid+s*(r-cut),h+t*r,d))
    // Bars cross the lower panes.
    if(k>1)for(const s of [-1,1]){
      const t=s*r*.38,b=.011
      put(edge,p(mid+t-b,h-r,0),p(mid+t+b,h-r,0),p(mid+t+b,h+r,0),p(mid+t-b,h+r,0))
      put(edge,p(mid-r,h+t-b,0),p(mid+r,h+t-b,0),p(mid+r,h+t+b,0),p(mid-r,h+t+b,0))
    }
  }
  for(const a of [0,width])put(edge,p(a,low,sides[0]),p(a,low,sides[1]),p(a,high,sides[1]),p(a,high,sides[0]))
  // The long brass handle at the free edge.
  plate(width-.13,width-.095,low+.85,low+1.4,brass,.05)
}

interface Row {middle:number;pitch:number;half:number;low:number;high:number}
/** A row of double doors with equal bays. The open pairs stand at a right angle to it, on the side of `out`. */
export function doorRow(put:Put,{middle,pitch,half,low,high}:Row,open:readonly number[],z:number,out:-1|1,round:boolean){
  for(let i=-2;i<=2;i++)for(const s of [-1,1]){
    const x=middle+i*pitch+s*(half-.002),stands=open.includes(i)
    // Closed leaves meet in the middle, so that no light shows between them.
    doorLeaf(put,{x,z,dx:stands?0:-s,dz:stands?out:0,width:half-(stands?.004:.002),low:low+.02,high:high-.01,round})
  }
}
