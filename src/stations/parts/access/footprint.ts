import type {Point} from '../platforms/frame.js'

type Plan=readonly [number,number]
const floats=(a:Plan)=>a.map(n=>n.toFixed(7)).join(',')

// Use the same convex wall faces for ground, water and contact probes.
// Subtract the origin before projecting to retain precision far from the city centre.
export function footprint(rims:readonly (readonly Plan[])[],low:number,high:number,pad=.014,grade?:Plan){
  const planes=rims.map(r=>{
    const [a,b,c]=r
    const sign=Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
    return r.map((p,i)=>{
      const q=r[(i+1)%r.length],x=q[0]-p[0],z=q[1]-p[1],d=Math.hypot(x,z)
      if(!sign||!d)throw Error('Degenerate station opening')
      return {p,n:[-z*sign/d,x*sign/d] as Plan}
    })
  })
  const limits=rims.flat()
  const origin=limits[0]
  const top=(x:number,z:number)=>grade?high+(x-origin[0])*grade[0]+(z-origin[1])*grade[1]:high
  const contains=([x,y,z]:Readonly<Point>)=>y>low&&y<top(x,z)&&planes.some(r=>
    r.every(({p,n})=>(x-p[0])*n[0]+(z-p[1])*n[1]>-pad))
  // A body needs the margin. In the ground it would leave a line of sky along every wall.
  function cut(pos:string,pad:number){
    // Behind every wall if the nearest one is. Metal takes half a minute over an outline joined with `&&`.
    const shapes=planes.map(r=>r.map(({p,n})=>`dot(${pos}.xz-vec2(${floats(p)}),vec2(${floats(n)}))`)
      .reduce((a,b)=>`min(${a},${b})`)+`>-${pad.toFixed(5)}`)
    const ceiling=high.toFixed(5)+(grade?`+dot(${pos}.xz-vec2(${floats(origin)}),vec2(${floats(grade)}))`:'')
    return `{if(${pos}.y>${low.toFixed(5)}&&${pos}.y<${ceiling}&&(${shapes.map(s=>'('+s+')').join('||')}))discard;}`
  }
  const shader=cut('worldPos',Math.min(pad,.001))
  function terrain(x?:number,z?:number,size=0){
    if(x!==undefined&&z!==undefined&&(limits.every(p=>p[0]<x-pad)||limits.every(p=>p[0]>x+size+pad)||
       limits.every(p=>p[1]<z-pad)||limits.every(p=>p[1]>z+size+pad)))return ''
    return shader
  }
  return {low,high,contains,terrain,water:()=>cut('vSurface',pad)}
}
