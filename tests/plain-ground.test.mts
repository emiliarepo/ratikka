import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {levelled} from '../web/town/ground/level.js'

const side=193,end=side-1
/** A tile of ground with these heights, lit by its slopes. */
function ground(height:(x:number,z:number)=>number){
  const position=new Float32Array(3*side*side),normal=new Float32Array(position.length)
  for(let z=0;z<side;z++)for(let x=0;x<side;x++){
    const i=3*(z*side+x),dx=(height(x+1,z)-height(x-1,z))/2,dz=(height(x,z+1)-height(x,z-1))/2,l=Math.hypot(dx,1,dz)
    position.set([x,height(x,z),z],i)
    normal.set([-dx/l,1/l,-dz/l],i)
  }
  return {position,normal,side}
}
const at=(v:number)=>[v%side,Math.floor(v/side)] as const
/** Checks that the triangles look up and leave no gap, never stand over the points, and returns how far they lie under them at most. */
function check(g:ReturnType<typeof ground>,out=new Set<number>()){
  const surveyed=g.position.slice(),faces=complete(levelled(g,out)),edges=new Map<string,number>()
  let area=0,far=0
  for(let i=0;i<faces.length;i+=3){
    const corners=faces.slice(i,i+3),[[ax,az],[bx,bz],[cx,cz]]=corners.map(at)
    const twice=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
    assert.ok(twice>0)
    area+=twice/2
    corners.forEach((a,k)=>{
      const b=corners[(k+1)%3],key=Math.min(a,b)+' '+Math.max(a,b)
      edges.set(key,(edges.get(key)??0)+1)
    })
    const y=corners.map(v=>g.position[3*v+1])
    for(let z=Math.min(az,bz,cz);z<=Math.max(az,bz,cz);z++)for(let x=Math.min(ax,bx,cx);x<=Math.max(ax,bx,cx);x++){
      const b=((z-az)*(cx-ax)-(x-ax)*(cz-az))/twice,c=((bz-az)*(x-ax)-(bx-ax)*(z-az))/twice
      if(b<0||c<0||b+c>1)continue
      const under=surveyed[3*(z*side+x)+1]-(y[0]+b*(y[1]-y[0])+c*(y[2]-y[0]))
      assert.ok(under>-1e-4,`${under} at ${x} ${z}`)
      far=Math.max(far,under)
    }
  }
  assert.equal(area,end*end-out.size)
  // An edge with one triangle lies on the border of the tile or of what was left out.
  const loose=[...edges].filter(([,n])=>n!==2)
  for(const [key,n] of loose){
    assert.equal(n,1)
    const [[ax,az],[bx,bz]]=key.split(' ').map(v=>at(Number(v)))
    assert.equal(Math.abs(ax-bx)+Math.abs(az-bz),1)
    const beside=ax===bx?[Math.min(az,bz)*end+ax,Math.min(az,bz)*end+ax-1]:[az*end+Math.min(ax,bx),(az-1)*end+Math.min(ax,bx)]
    assert.ok(ax===bx&&(ax===0||ax===end)||az===bz&&(az===0||az===end)||beside.some(cell=>out.has(cell)),key)
  }
  return {triangles:faces.length/3,far}
}

test('even ground takes few triangles',()=>{
  const flat=check(ground(()=>4)),slope=check(ground((x,z)=>x*.05-z*.02))
  assert.ok(flat.triangles<4000&&slope.triangles<4000,flat.triangles+' '+slope.triangles)
  assert.ok(slope.far<1e-5)
})

test('hills and kerbs keep their shape',()=>{
  const hill=check(ground((x,z)=>3*Math.sin(x/40)*Math.cos(z/33)))
  assert.ok(hill.triangles<20000&&hill.far<.03,hill.triangles+' '+hill.far)
  const kerb=check(ground(x=>x>90&&x<97?.12:0))
  assert.ok(kerb.far<.001,String(kerb.far))
})

test('rough ground stays whole',()=>{
  assert.equal(check(ground((x,z)=>(x*7+z*13)%5*.2)).triangles,2*end*end)
})

test('what others draw is left out and nothing around it opens',()=>{
  check(ground(()=>0),new Set([5,6,70+50*end,70+51*end,end*end-1]))
})
