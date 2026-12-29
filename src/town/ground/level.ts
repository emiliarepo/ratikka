import type {Work} from '../../core/works.js'

/** How far the ground may move between two sizes of triangle, in metres, and how far its slope may turn. */
const HIGH=.01,TURN=Math.PI/180

export interface Grid {position:Float32Array;normal:ArrayLike<number>;/** Points along a side: three times a power of two, and one. */side:number}

/** Triangles over a square grid of ground, large where it is even and small where it is not. They use the points of the grid, and
 * meet without gaps: a point stays with all that hangs on it. The outer edges stay whole. The squares named in `out` are left out, and all around them stays whole.
 * The points sink by so much that the ground covers nothing that lies on it: paint is only a few millimetres high. */
export function* levelled({position,normal,side}:Grid,out:ReadonlySet<number>):Work<number[]>{
  const end=side-1,block=end/3,keep=new Uint8Array(side*side),fixed=new Uint8Array(out.size&&side*side)
  for(let i=0;i<side;i++)keep[i]=keep[i*side]=keep[end*side+i]=keep[i*side+end]=1
  for(const cell of out){
    const a=cell+Math.floor(cell/end)
    for(const v of [a,a+1,a+side,a+side+1])keep[v]=fixed[v]=1
  }
  yield
  /** Would it show if this point gave way to the middle of these two? */
  const shows=(m:number,a:number,b:number)=>{
    m*=3;a*=3;b*=3
    if(Math.abs((position[a+1]+position[b+1])/2-position[m+1])>HIGH)return true
    const x=normal[m]-(normal[a]+normal[b])/2,z=normal[m+2]-(normal[a+2]+normal[b+2])/2
    return x*x+z*z>TURN*TURN
  }
  for(let q=1;q<block;q*=2){
    // The middles of the sides of a square, which belong to two squares.
    for(let z=0;z<side;z+=q)for(let x=z/q&1?0:q;x<side;x+=2*q){
      const m=z*side+x,along=x/q&1,step=along?q:q*side
      if(!keep[m]&&!shows(m,m-step,m+step))continue
      keep[m]=1
      if(along){
        if(z)keep[m-q*side]=1
        if(z<end)keep[m+q*side]=1
      }else{
        if(x)keep[m-q]=1
        if(x<end)keep[m+q]=1
      }
    }
    // The middles of squares.
    for(let z=q;z<side;z+=2*q)for(let x=q;x<side;x+=2*q){
      const m=z*side+x,down=q*side+q,up=q*side-q
      if(!keep[m]&&!(((x-q)/(2*q)+(z-q)/(2*q))&1?shows(m,m-up,m+up):shows(m,m-down,m+down)))continue
      keep[m]=keep[m-down]=keep[m+down]=keep[m-up]=keep[m+up]=1
    }
    yield
  }
  yield* sink()
  const faces:number[]=[]
  /** Every point between two sizes of triangle, with the way to the two that it lies between. */
  function between(q:number,see:(m:number,way:number)=>void){
    for(let z=0;z<side;z+=q){
      const odd=z/q&1
      for(let x=odd?0:q;x<side;x+=odd?q:2*q){
        const m=z*side+x
        see(m,!odd?q:!(x/q&1)?q*side:((x-q)/(2*q)+(z-q)/(2*q))&1?q*side-q:q*side+q)
      }
    }
  }
  /** Lowers the points that stay until the ground stands nowhere above the surveyed one. */
  function* sink():Work{
    // How high the triangles pass over each point, and so how far their corners have to go down.
    const over=new Float32Array(side*side)
    for(let q=block/2;q>=1;q/=2){
      between(q,(m,way)=>{
        if(!keep[m])over[m]=(over[m-way]+over[m+way]+position[3*(m-way)+1]+position[3*(m+way)+1])/2-position[3*m+1]
      })
      yield
    }
    for(let q=1;q<block;q*=2){
      between(q,(m,way)=>{
        if(keep[m]||over[m]<=0)return
        over[m-way]=Math.max(over[m-way],over[m])
        over[m+way]=Math.max(over[m+way],over[m])
      })
      yield
    }
    for(let m=0;m<over.length;m++)if(keep[m]&&!fixed[m])position[3*m+1]-=over[m]
  }
  /** A right triangle with its long side from a to b. */
  function split(ax:number,az:number,bx:number,bz:number,cx:number,cz:number){
    const m=(az+bz)/2*side+(ax+bx)/2,unit=Math.abs(ax-cx)+Math.abs(az-cz)===1
    if(!unit&&keep[m]){
      split(cx,cz,ax,az,(ax+bx)/2,(az+bz)/2)
      split(bx,bz,cx,cz,(ax+bx)/2,(az+bz)/2)
    }else if(!unit||!out.has(Math.min(az,bz)*end+Math.min(ax,bx)))faces.push(az*side+ax,bz*side+bx,cz*side+cx)
  }
  for(let z=0;z<end;z+=block){
    for(let x=0;x<end;x+=block){
      const u=x+block,w=z+block
      if((x+z)/block&1){split(x,w,u,z,x,z);split(u,z,x,w,u,w)}
      else{split(x,z,u,w,u,z);split(u,w,x,z,x,w)}
    }
    yield
  }
  return faces
}
