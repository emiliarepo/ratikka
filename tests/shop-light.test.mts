import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {float,select,vec3,vec4} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {valueOf} from './tsl-value.mjs'

startGraphics(5)
const {Lamplight,MOST,WINDOW}=await import('../web/render/gpu/lamplight.js'),{between,fades,gleam,nearby,past,seen}=await import('../web/render/gpu/panes.js'),{window}=await import('../web/render/optics/lamps.js')
const {boxShade}=await import('../web/render/gpu/box-shade.js'),{createShopShade,nearest}=await import('../web/render/optics/shop-shade.js'),{frontLights}=await import('../web/town/buildings/shopfronts/model.js')

type P=readonly [number,number,number]
/** The front of a café 10 m wide that looks along +Z, with its middle 1.5 m up. */
const cafe=window(0,1.5,0,0,1,10,.4)
/** What it gives to a place, for each watt. */
function given(p:P,n:P=[0,1,0]){
  const [x,y,z,reach,watt,,,,turn,pane]=cafe,[wide,tall,face,parts]=pane!
  return watt*valueOf(Lamplight.fromPane(vec4(x,y,z,Math.round((reach+wide)*16)),float(turn!-WINDOW),vec4(wide,tall,face,parts),vec3(...p),vec3(...n)))[0]
}
/** The same added up over the glass, as the light followed ray by ray has it. */
function traced([px,py,pz]:P,[nx,ny,nz]:P=[0,1,0]){
  const [,y,,,watt,,,,,pane]=cafe,[wide,tall,face]=pane!,n=80
  let sum=0
  for(let i=0;i<n;i++)for(let j=0;j<20;j++){
    const x=((i+.5)/n*2-1)*wide-px,h=y+((j+.5)/20*2-1)*tall-py,z=-pz,d=x*x+h*h+z*z
    sum+=Math.max(0,x*nx+h*ny+z*nz)*pz/(d*d)*4*wide*tall/(n*20)
  }
  return watt*face*.11*sum
}

test('the light of a shop crosses the street and falls off as that of its whole front does',()=>{
  for(const far of [6,9,12])assert.ok(Math.abs(given([0,0,far])/traced([0,0,far])-1)<1/3,`${far} m: ${given([0,0,far])} for ${traced([0,0,far])}`)
  // The front across the street and somebody who looks at the window from the far kerb.
  for(const far of [8,14])assert.ok(Math.abs(given([0,1.5,far],[0,0,-1])/traced([0,1.5,far],[0,0,-1])-1)<1/3,`${far} m, upright`)
  const most=given([0,0,3])
  let last=most
  for(let far=3.25;far<34;far+=.25){
    const now=given([0,0,far])
    assert.ok(now<=last&&last-now<most*.2,`an edge at ${far} m: ${last} to ${now}`)
    last=now
  }
  assert.equal(last,0)
})

test('it comes in low, so the side of a sett that faces the shop is far brighter than its top',()=>{
  const near=.35,lean=(back:number):P=>[0,Math.sqrt(1-back*back),-back]
  assert.ok(given([0,0,8],lean(near))>2*given([0,0,8]))
  assert.ok(given([0,0,8],lean(-near))<.2*given([0,0,8]))
})

test('the windows of a tram end where they did',()=>{
  const at=(gap:number,room:number)=>valueOf(fades(float(gap),float(room)))
  for(const gap of [0,9,40,64,90]){
    const left=Math.max(0,1-gap/64)**2
    for(const v of at(gap,8))assert.ok(Math.abs(v-left)<1e-9)
  }
  assert.ok(at(64,26)[0]>.95&&at(64,26)[1]===0)
})

test('a tram before a shop keeps its light from the road behind it, and somebody at the glass throws a soft shadow',()=>{
  const group={position:{x:0,y:0,z:5},quaternion:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}}
  const shade=createShopShade({active:new Map()})
  shade.gather({cars:[{train:{sections:[{group,length:14}],halfWidth:1.2}}],people:[{x:1,y:0,z:1.5,pose:'stand'},{x:1,y:0,z:-1,pose:'stand'}]} as unknown as Parameters<typeof shade.gather>[0])
  const pane=shade.before(...cafe)!
  assert.equal(pane[5]!.length,1)
  assert.deepEqual(pane[4]!.map(([x,,z])=>[x,z]),[[1,1.5]],'and nobody inside the shop')
  const [bx,by,bz,high,...own]=pane[5]![0],left=(p:P)=>valueOf(past(vec3(p[0]-bx,p[1]-by,p[2]-bz),vec3(-p[0],1.5-p[1],-p[2]),vec3(5,0,0),float(5),float(high),vec4(...own)))[0]
  assert.ok(left([0,0,7])<.15,`${left([0,0,7])} right behind the tram`)
  assert.equal(left([0,0,2.5]),1,'none before it')
  assert.ok(left([20,0,7])>.8,'and none past its end')
})

test('only vehicles that take no light of a window are skipped, and those are most',()=>{
  let seed=7
  const any=(from:number,to:number)=>from+(seed=seed*48271%2147483647)/2147483647*(to-from)
  let skipped=0,shaded=0
  for(let i=0;i<900;i++){
    const turn=any(0,Math.PI),[wide,long]=i%2?[.9,2.2]:[1.2,7],half=any(.8,6),high=any(.5,1.6),own=(x:number,y:number,z:number):P=>[x*Math.cos(turn)-z*Math.sin(turn),y,x*Math.sin(turn)+z*Math.cos(turn)]
    const at=[any(-25,25),any(0,8),any(.2,26)],box=[any(-12,12),high+.2,any(1,16)],place=vec3(...own(at[0]-box[0],at[1]-box[1],at[2]-box[2])),middle=vec3(...own(-at[0],1.5-at[1],-at[2])),size=vec3(wide,high,long),along=vec3(...own(half,0,0))
    const ways=[-.67,0,.67].map(k=>valueOf(boxShade(place,middle.add(along.mul(k)),size,float(half/3+.3),4))[0]),took=(ways[0]+ways[1]+ways[2])/3,[asked]=valueOf(select(between(place,middle,size,float(half)),1,0))
    if(took>.01)shaded++
    if(asked)continue
    skipped++
    assert.ok(took<.015,`${took} at ${at} beside ${box}`)
  }
  assert.ok(shaded>200&&skipped>(900-shaded)*.6,`${skipped} skipped, ${shaded} in the shade`)
})

test('a parked car stands in the light too, and shadows come and go without a jump',()=>{
  const at=new Matrix4().makeTranslation(2,0,4),shade=createShopShade({changed:1,active:new Map([['a',{props:{userData:{parked:[{at,half:[.9,2.2]}]}}}]])})
  shade.gather({})
  assert.equal(shade.before(...cafe)![5]!.length,1)
  const much=(fars:readonly number[])=>new Map(nearest(fars.map((far,one)=>({far,one})),2))
  assert.equal(much([1,2]).get(1),1)
  assert.ok(much([1,2,2.01]).get(1)===undefined||much([1,2,2.01]).get(1)!<.05,'one that is about to lose its place has faded')
})

test('a long front is one lamp, and a square of a busy street keeps its street lamp',()=>{
  const row={wall:[0,0,40,0],doors:[],shops:[{x:6,y:0,width:10,kind:'cafe',name:'Kahvila',id:'s1'}]} as unknown as Parameters<typeof frontLights>[0]
  assert.equal(frontLights(row,row.shops[0]).length,1)
  const lamps=new Lamplight()
  lamps.begin({x:0,y:1.5,z:0})
  lamps.add(4,8,10,30,60,1,1,1,0,undefined,undefined,-1.5)
  for(let i=0;i<40;i++){
    const side=i%2,[x,y,z,reach,watt,r,g,b,ahead,pane]=window(-40+i*2,1.5,side?20:0,0,side?-1:1,4,.4)
    lamps.add(x,y,z,reach,watt*1.65,r,g,b,0,ahead,pane)
  }
  assert.ok(lamps.end())
  const {data,corner}=lamps.list,cell=(Math.floor(10/8)-corner.y)*48+Math.floor(4/8)-corner.x,ids=Array.from({length:MOST},(_,i)=>{
    const both=data[cell*MOST/2+(i>>1)]
    return i%2?Math.floor(both/1024):both%1024
  })
  assert.ok(ids.includes(0))
})

test('dry stone shows a lit front as brightly as the exact sum over its glass, within a third',()=>{
  const unit=(v:P):P=>{const d=Math.hypot(...v);return [v[0]/d,v[1]/d,v[2]/d]},dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const wide=4.6,tall=1.2,n:P=[0,1,0]
  const exact=(z:number,v:P,rough:number)=>{
    const a=rough**4
    let sum=0
    for(let i=0;i<90;i++)for(let j=0;j<60;j++){
      const at:P=[((i+.5)/45-1)*wide,1.5+((j+.5)/30-1)*tall,z],far=dot(at,at),l=unit(at),h=unit([l[0]+v[0],l[1]+v[1],l[2]+v[2]]),nl=dot(n,l),nv=dot(n,v),nh=dot(n,h)
      const smooth=(x:number)=>Math.sqrt(x*x*(1-a)+a),d=a/(Math.PI*(nh*nh*(a-1)+1)**2),g=.5/(nl*smooth(nv)+nv*smooth(nl))
      sum+=(.04+.96*(1-dot(v,h))**5)*d*g*nl*l[2]/far*4*wide*tall/5400
    }
    return sum
  }
  for(const [z,back] of [[3,2],[5,4],[8,6],[12,6]] as const)for(const rough of [.4,.52,.7]){
    const v=unit([0,1.7,-back]),found=valueOf(gleam(vec3(0,1.5,z),vec3(...n),vec3(...v),float(wide),float(tall),float(rough)))[0],right=exact(z,v,rough)
    assert.ok(Math.abs(found/right-1)<1/3,`${z} m, roughness ${rough}: ${found} for ${right}`)
  }
  // With the glass behind the eye there is next to nothing.
  assert.ok(valueOf(gleam(vec3(0,1.5,5),vec3(...n),vec3(...unit([0,1.7,4])),float(wide),float(tall),float(.52)))[0]<.006)
})

test('in rain a shop takes up only the squares close to it, and a picture that follows the light gets all of them',()=>{
  const squares=(film:number,whole:boolean)=>{
    const lamps=new Lamplight(),[x,y,z,reach,watt,r,g,b,ahead,pane]=window(0,1.5,0,0,1,10,.4)
    lamps.air={place(){}} as unknown as NonNullable<typeof lamps.air>
    lamps.film.value=film
    lamps.begin({x:0,y:1.5,z:0})
    lamps.add(x,y,z,reach,watt,r,g,b,0,ahead,pane)
    // Another one where no points in the air know it.
    lamps.add(x+84,y,z,reach,watt,r,g,b,0,ahead,pane)
    lamps.end()
    const data=whole?lamps.list.data:lamps.picture.image.data as Float32Array,found=[new Set<number>(),new Set<number>()]
    for(let cell=0;cell<48*48;cell++)for(let i=0;i<MOST;i++){
      const both=data[cell*MOST/2+(i>>1)],id=i%2?Math.floor(both/1024):both%1024
      if(id<1023){assert.ok(!found[id].has(cell),'twice in a square');found[id].add(cell)}
    }
    return found
  }
  const dry=squares(0,false),wet=squares(1,false)
  assert.ok(wet[0].size<dry[0].size*.5,`${wet[0].size} of ${dry[0].size}`)
  assert.ok(wet[1].size>dry[1].size*.6)
  assert.deepEqual(squares(1,true).map(found=>[...found].sort((a,b)=>a-b)),dry.map(found=>[...found].sort((a,b)=>a-b)))
})

test('what the points in the air and each pixel add up is the whole light of a shop',()=>{
  const [x,y,z,reach,watt,,,,turn,pane]=cafe,[wide,tall,face,parts]=pane!,n=vec3(0,1,0)
  const own=(far:number,share:number)=>watt*valueOf(Lamplight.fromPane(vec4(x,y,z,Math.round((reach+wide)*16)),float(turn!-WINDOW),vec4(wide,tall,face,parts),vec3(0,0,far),n,float(share)))[0]
  assert.equal(own(6,0),given([0,0,6]),'where there are no points')
  assert.ok(Math.abs(own(2.5,1)/given([0,0,2.5])-1)<1e-6,'sharp beside the glass')
  for(const far of [11,16,24])assert.equal(own(far,1),0)
  for(const far of [4,6,9]){
    const points=watt*face*.3*valueOf(seen(vec3(0,y,far),n,float(wide),float(tall)))[0]*valueOf(fades(float(far*far+y*y),float(reach)))[0]*(1-valueOf(nearby(float(far*far+y*y)))[0])
    assert.ok(Math.abs((own(far,1)+points)/given([0,0,far])-1)<.01,`${far} m`)
  }
})
