import {interior,type Stock} from '../web/vehicles/stock.js'
import {stockGeometry,type MetroStock} from '../web/vehicles/metro-stock.js'
import {classicRows} from '../web/vehicles/metro-classic/geometry.js'
import {berth,x34,x54,valmet} from '../web/life/walkers/exchange.js'
import {parked,holdOf} from '../web/life/walkers/wheels.js'
import type {StreetPerson} from '../web/life/people/index.js'
import {lining} from '../web/vehicles/saloon/layout.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Ray,Triangle,Vector3,type DataTexture} from 'three'
import {faults} from '../qa/clothes.mjs'
import {readFileSync} from 'node:fs'
import {sculpt,unpack} from '../web/life/people/body/sculpt.js'
import {headPivot} from '../web/life/people/body/head.js'
import {buildFigure,FORE,handSize,hip,SHOULDER,shoulderOf,SPREAD} from '../web/life/people/body/figure.js'
import {lookOf} from '../web/life/people/body/look.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createLife} from '../web/life/people/index.js'
import {rooms,Skins} from '../web/life/people/skin.js'
import {setSmallCrowd,smallCrowd} from '../web/life/people/budget.js'
import {passengerBag,prepareSculptor} from '../web/life/people/crowd.js'
import {doorFloor,gaitOf,stepping} from '../web/life/people/steps.js'
import {ramp} from '../web/life/walkers/pose.js'
import {poseSize,strike} from '../web/life/people/body/pose.js'
import {knot,looseHair} from '../web/life/people/body/locks.js'
import {Clay,UNIT,boneCount,bones,gazing,ink,limb,smile,stuffs,type Form} from '../web/life/people/body/clay.js'

const data=readFileSync(new URL('../web/people.mesh',import.meta.url))
const model=unpack(Uint8Array.from(data).buffer)

test('all winter model buffers fit the space reserved in the figure cache',()=>{
  const buffers=new Set<ArrayBufferLike>()
  for(const part of model.values()){
    for(const array of [part.rest,part.ordinals,part.triangles,...part.keys.map(k=>k.offset)])buffers.add(array.buffer)
  }
  assert.ok([...buffers].reduce((n,b)=>n+b.byteLength,0)<=400_000)
  // A transfer can end exactly between parts, where no out-of-range read catches it.
  assert.throws(()=>unpack(Uint8Array.from(data.subarray(0,4)).buffer))
})

function posedPoint({skin,position}:Form,b:Float32Array,v:number){
  const i=4*v,t=skin[i+2]/65535
  const axis=(row:number)=>{
    const at=(column:number)=>{
      const offset=row*4+column
      return b[12*skin[i]+offset]*(1-t)+b[12*skin[i+1]+offset]*t
    }
    return at(3)+(position[i]*at(0)+position[i+1]*at(1)+position[i+2]*at(2))/UNIT
  }
  return new Vector3(axis(0),axis(1),axis(2))
}

test('each close jacket and coat fits the page and keeps its accessories',()=>{
  for(const id of [37,107,144,162,184,301]){
    const look=lookOf(id,'winter',{proportions:true})
    const body=sculpt(model,look)
    assert.ok(body)
    assert.ok(body.vertices<=rooms[2].vertices&&body.index.length<=rooms[2].faces*3)
    assert.ok(body.fit&&body.fit.lap>.06&&body.fit.lap<.15)
    assert.equal(body.skin.length,body.vertices*4)
    for(let i=0;i<body.skin.length;i+=4){
      assert.ok(body.skin[i]<boneCount&&body.skin[i+1]<boneCount)
    }
    assert.ok(body.index.every(v=>v<body.vertices))
  }
  // An outfit for which the new surface has no geometry keeps the ordinary shape.
  assert.equal(sculpt(model,lookOf(124,'winter',{wears:'hardhat'})),undefined)
  assert.throws(()=>unpack(new ArrayBuffer(4)))
})

test('dry jacket sleeves stay matte across the stop, while a raincoat keeps its sheen',()=>{
  const base=lookOf(184,'summer',{proportions:true})
  for(const top of ['jacket','puffer','parka','raincoat'] as const){
    const look={...base,top}
    for(const {color,skin} of [sculpt(model,look)!,buildFigure(look,1,{},false,'portrait')]){
      const sleeve=new Set<number>()
      for(let i=0;i<skin.length;i+=4)if(skin[i]===limb(1,'upper'))sleeve.add(color[i+3])
      assert.ok(sleeve.has(top==='raincoat'?stuffs.shell:stuffs.cloth),top)
      assert.equal(sleeve.has(stuffs.shell),top==='raincoat',top)
    }
  }
})

test('a raised collar turns back inside the jacket and the zip stays together below the chest',()=>{
  for(const id of [64755,37,308])for(const top of ['jacket','puffer'] as const){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color}=sculpt(model,{...look,top,second:0x89989a,scarf:undefined,bag:'none',bottom:'jeans'},true)!
    let rim=0
    const centre=new Set<number>()
    for(let i=0;i<p.length;i+=4){
      const x=Math.abs(p[i])/UNIT,y=p[i+1]/UNIT,z=p[i+2]/UNIT
      if(color[i+3]===stuffs.knit&&x<.109&&z<-.05&&y>1.44&&y<1.53)rim++
      if(color[i+3]===stuffs.cloth&&x<.01&&z<-.11&&y>1.21&&y<1.319)centre.add(Math.round(y*100))
    }
    assert.ok(rim>=8&&centre.size>=5)
  }
})

test('a pale T-shirt has stronger shading in the waist folds with the same cut and straight hem',()=>{
  const look=lookOf(57,'summer',{proportions:true})
  const shirt=(topInk:number)=>{
    const {position:p,color}=sculpt(model,{...look,topInk})!
    const dye=255*Math.sqrt(ink(topInk)[1])
    let hollow=1,ridge=0,hem=0
    const shaded=new Set<number>()
    for(let i=0;i<p.length;i+=4){
      const y=p[i+1]/UNIT
      if(color[i+3]!==stuffs.cloth||p[i+2]/UNIT>-.06||Math.abs(p[i])/UNIT>.118)continue
      if(y>.856&&y<.906)hem=Math.max(hem,-p[i+2]/UNIT)
      if(y<.945||y>1.135)continue
      const light=color[i+1]/dye
      if(light<.8)shaded.add(Math.round(p[i]/UNIT/.04))
      hollow=Math.min(hollow,light)
      ridge=Math.max(ridge,light)
    }
    assert.ok(hem>.12&&hem<.133&&ridge>.98&&hollow>.54&&hollow<.75)
    assert.ok(shaded.size>=4)
    return {p,hollow}
  }
  const pale=shirt(0xc4beb1)
  for(const dye of [0x356a9c,0x767a7f]){
    const dark=shirt(dye)
    assert.deepEqual(pale.p,dark.p)
    assert.ok(pale.hollow<dark.hollow-.08)
  }
})

test('a seated passenger gathers cloth in front of the waist while the back lies flat',()=>{
  const look=lookOf(37,'winter',{proportions:true})
  for(const top of ['tee','jacket','hoodie'] as const){
    const outfit={...look,top,bag:'none' as const,scarf:undefined}
    const standing=sculpt(model,outfit)!,sitting=sculpt(model,outfit,true)!
    let front=0,back=0
    for(let i=0;i<standing.position.length;i+=4){
      const x=Math.abs(standing.position[i])/UNIT,y=standing.position[i+1]/UNIT,z=standing.position[i+2]/UNIT
      // Above the jeans and clear of the zip, pocket and both sleeves.
      if(x<.03||x>.1||y<1.02||y>1.17||Math.abs(z)<.08)continue
      const shift=(sitting.position[i+2]-standing.position[i+2])/UNIT
      if(z<0)front=Math.max(front,-shift)
      else back=Math.max(back,shift)
    }
    assert.ok(front>.008&&back<.007,`${top} gathers ${front} m in front and ${back} m behind`)
  }
})

function firstMaterial(form:Form){
  return firstSurface(form,'material')
}

function firstSurface(form:Form,channel:'material'|'blue'){
  const points=Array.from({length:form.vertices},(_,i)=>new Vector3().fromArray(form.position,4*i).divideScalar(UNIT))
  return (ray:Ray,cull=false)=>{
    const hit=new Vector3()
    let nearest=Infinity,value
    for(let j=0;j<form.index.length;j+=3){
      const a=form.index[j],b=form.index[j+1],c=form.index[j+2]
      if(ray.intersectTriangle(points[a],points[b],points[c],cull,hit)&&ray.origin.distanceToSquared(hit)<nearest){
        nearest=ray.origin.distanceToSquared(hit);value=form.color[4*a+(channel==='material'?3:2)]
      }
    }
    return value
  }
}

test('a headscarf or raised hood keeps the close face and covers both ears and the crown',()=>{
  for(const [id,rain] of [[248,false],[49,false],[2,true],[4,true],[6,true]] as const){
    const look=lookOf(id,rain?'spring':'summer',{rain,proportions:true})
    assert.equal(look.hat,rain?'hood':'headscarf')
    const form=sculpt(model,look)
    assert.ok(form?.fit)
    assert.ok(form.vertices<=rooms[2].vertices&&form.index.length<=rooms[2].faces*3)
    const first=firstMaterial(form),material=rain?stuffs.shell:stuffs.cloth
    for(const side of [-1,1])for(const h of [.082,.1,.118]){
      const ray=new Ray(new Vector3(side*.3,1.483+h*look.head,-.036),new Vector3(-side,0,0))
      assert.equal(first(ray),material)
    }
    assert.equal(first(new Ray(new Vector3(.012,1.88,-.036),new Vector3(0,-1,0))),material)
    assert.equal(first(new Ray(new Vector3(0,1.483+.066*look.head,-.4),new Vector3(0,0,1))),stuffs.skin)
    // At the brow the arc rises from either temple to the centre.
    const opening=(x:number)=>{
      let low=.14,high=.2
      for(let i=0;i<7;i++){
        const h=(low+high)/2
        const ray=new Ray(new Vector3(x*look.head,headPivot[1]+h*look.head,-.4),new Vector3(0,0,1))
        if(first(ray,true)===stuffs.skin)low=h
        else high=h
      }
      return low
    }
    const centre=opening(0)
    assert.ok(centre>opening(-.032)&&centre>opening(.032))
    // Look past the far cheek with the renderer's backface culling.
    for(const side of [-1,1]){
      const direction=new Vector3(.36*side,0,1).normalize()
      const at=new Vector3(.056*side,.06,-.065).multiplyScalar(look.head).add(new Vector3(...headPivot))
      assert.equal(first(new Ray(at.addScaledVector(direction,-.4),direction),true),material)
    }
  }
})

test('the headscarf clears a dress neckline and a broad shirt collar at the nape',()=>{
  for(const id of [248,21]){
    const look=lookOf(id,'summer',{proportions:true})
    // The scarf and shirt are both cloth. Give only the scarf a blue dye.
    const form=sculpt(model,{...look,hatInk:0x0000ff,topInk:0x000000})
    assert.ok(form)
    const blue=firstSurface(form,'blue')
    const ray=new Ray(new Vector3(0,headPivot[1]-.024*look.head,.4),new Vector3(0,0,-1))
    assert.ok((blue(ray,true)??0)>100)
  }
})

test('children have a longer forehead, larger eyes and a shorter nose than the same face grown up',()=>{
  for(const id of [67,5,17]){
    const look=lookOf(id,'winter',{proportions:true})
    const heights=(age:number)=>{
      const {position,skin}=sculpt(model,{...look,age})!
      const y=(i:number)=>(position[i+1]/UNIT-headPivot[1])/look.head
      let low=Infinity,high=-Infinity
      for(let i=0;i<skin.length;i+=4)if(skin[i]===gazing.eyes){
        low=Math.min(low,y(i));high=Math.max(high,y(i))
      }
      const eye=(low+high)*.5
      return {eye,iris:high-low,nose:eye-y(landmark(0,81))}
    }
    const young=heights(look.age),adult=heights(32)
    assert.ok(young.eye<adult.eye-.009)
    assert.ok(young.iris>adult.iris*1.14)
    assert.ok(young.nose<adult.nose*.8)
  }
})

test('the light rolls smoothly over both cheeks below a child’s eyes',()=>{
  const {rest,groups,triangles}=model.get('head')!
  // Compare neighbours in the rest mesh, before the sockets move.
  // Allow the tighter curve around the wings of the nose.
  const band=(v:number)=>{
    const x=Math.abs(rest[3*v])/16,y=rest[3*v+1]/16
    if(v>=groups[1].start||rest[3*v+2]>-55*16||y<72||y>90)return
    if(x>=20&&x<=46)return 12
    if(x>=6&&x<=16)return 50
  }
  for(const id of [67,5,17,7,9,56,30,78,98]){
    const {normal}=sculpt(model,lookOf(id,'winter',{proportions:true}))!
    const at=(v:number)=>new Vector3().fromArray(normal,4*v)
    let edges=0
    for(let i=0;i<triangles.length;i++){
      const a=triangles[i],b=triangles[i%3===2?i-2:i+1]
      const limit=band(a)
      if(!limit||band(b)!==limit)continue
      const angle=at(a).angleTo(at(b))*180/Math.PI
      assert.ok(angle<limit,`child ${id} turns ${angle} degrees at ${a}–${b}`)
      edges++
    }
    assert.ok(edges>50)
  }
})

test('relaxed lips turn slightly upwards even on a short jaw and a lined face',()=>{
  for(const id of [5,17,67,144,184,96,105,128,390]){
    const look=lookOf(id,'winter',{proportions:true})
    const {position}=sculpt(model,look)!
    const lip=(x:number)=>position[landmark(x,48)+1]/UNIT/look.head
    const lift=(lip(-22)+lip(22))*.5-lip(0)
    assert.ok(lift>.0007&&lift<.004,`resting lip of ${id} rises ${lift} m`)
  }
})

test('a pale child keeps two continuous brows darker than the forehead',()=>{
  const look=lookOf(16304914,'summer',{proportions:true})
  const {color,grain,skin,position}=sculpt(model,look)!
  const count=[0,0]
  for(let i=0;i<position.length;i+=4){
    if(skin[i+1]!==smile||position[i+1]/UNIT<headPivot[1]+.11*look.head)continue
    count[Number(position[i]>0)]++
    assert.equal(color[i+3],stuffs.skin)
    assert.equal(grain[i/2+1],0)
    assert.ok(position[i+3]<0)
    assert.ok(color[i]<.85*color[landmark(16,151)])
  }
  assert.ok(count.every(n=>n>=33))
})

test('a stooping passenger can look level or down, and a quiet smile moves only a little',()=>{
  const id=766137175,look=lookOf(id,'summer',{proportions:true})
  const form=sculpt(model,look)!,b=new Float32Array(poseSize)
  const corner=landmark(22,48)/4
  function pose(pitch:number,smile:number){
    const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id,pose:'stand',look:[0,pitch]}
    const {head,torso}=strike(actor,{...look,face:{...look.face,smile}},18,0,b,0,undefined,undefined,form.fit)
    return {
      lean:new Vector3(0,0,-1).transformDirection(torso).y,
      gaze:new Vector3(0,0,-1).transformDirection(head).y,
      lip:posedPoint(form,b,corner).applyMatrix4(head.clone().invert()).y
    }
  }
  const level=pose(0,0),smile=pose(0,.8)
  assert.ok(level.lean<-.2&&Math.abs(level.gaze)<.04)
  assert.ok(pose(-.4,0).gaze<-.32)
  assert.ok(smile.lip>level.lip+.0007&&smile.lip<level.lip+.002)
})

test('hair can fall over one shoulder or tuck behind an ear without a board across the neck',()=>{
  const look=lookOf(1233743733,'summer',{proportions:true})
  function lock(cheek:number){
    const form=sculpt(model,{...look,face:{...look.face,cheek,bridge:.8}})!
    let left=Infinity,right=Infinity
    for(let i=0;i<form.color.length;i+=4){
      if(form.color[i+3]!==stuffs.hair)continue
      const x=form.position[i]/UNIT,y=form.position[i+1]/UNIT,z=form.position[i+2]/UNIT
      if(y>headPivot[1]||Math.abs(x)<.062)continue
      if(x<0)left=Math.min(left,z)
      else right=Math.min(right,z)
    }
    const first=firstMaterial(form)
    const ray=new Ray(new Vector3(0,1.455,-.5),new Vector3(0,0,1))
    assert.equal(first(ray,true),stuffs.skin)
    return {left,right}
  }
  const draped=lock(.1),tucked=lock(.9)
  assert.ok(tucked.left>draped.left+.04)
  assert.ok(tucked.right>draped.right+.07)
})

test('a bald crown leaves hair at the back and the receding cut exposes both temples',()=>{
  const look=lookOf(37,'summer',{proportions:true})
  const ray=(x:number,y:number,back=false)=>new Ray(
    new Vector3(x*look.head,headPivot[1]+y*look.head,back?.4:-.4),new Vector3(0,0,back?-1:1))
  for(const hair of ['bald','receding','short'] as const){
    const first=firstMaterial(sculpt(model,{...look,hair,hat:'none'})!)
    assert.equal(first(ray(0,.14,true),true),stuffs.hair)
    assert.equal(first(ray(0,.201),true),hair==='bald'?stuffs.skin:stuffs.hair)
    for(const side of [-1,1]){
      assert.equal(first(ray(side*.042,.19),true),hair==='short'?stuffs.hair:stuffs.skin)
    }
  }
})

test('receding hair clears the temple and tied roots meet the forehead',()=>{
  const temple=(id:number)=>{
    const look=lookOf(id,'summer',{proportions:true})
    const first=firstMaterial(sculpt(model,look,true)!)
    return (angle:number,h:number)=>{
      const from=new Vector3(-Math.sin(angle),0,-Math.cos(angle))
      const origin=new Vector3(...headPivot).addScaledVector(from,.2)
      origin.y+=h*.001*look.head
      return first(new Ray(origin,from.negate()))
    }
  }
  const receding=temple(64760),tied=temple(64812)
  for(const angle of [.97,1.01,1.05])for(let h=125;h<=160;h+=2){
    assert.equal(receding(angle,h),stuffs.skin,`temple at ${h} mm, ${angle} rad`)
  }
  for(const angle of [-.9,.9]){
    assert.equal(tied(angle,165),stuffs.skin)
    assert.equal(tied(angle,184),stuffs.hair)
  }
})

test('tied hair has its own profile and curls fit beside the heaviest school bag',()=>{
  for(const id of [1,821]){
    const look=lookOf(id,id===1?'winter':'summer',{proportions:true})
    for(const hair of ['bun','ponytail','pigtails','curls','afro','short','buzz','undercut','side','thinning'] as const){
      const form=sculpt(model,{...look,age:40,hair,hat:'none',bag:'school',glasses:'square'})!
      assert.ok(form.vertices<=rooms[2].vertices&&form.index.length<=rooms[2].faces*3)
      assert.ok(form.index.every(v=>v<form.vertices))
      const curls=hair==='afro'||hair==='curls'
      let back=0,hem=1,top=0
      for(let v=0;v<form.position.length;v+=4){
        if(form.color[v+3]!==(curls?stuffs.curls:stuffs.hair))continue
        const y=(form.position[v+1]/UNIT-headPivot[1])/look.head
        const z=(form.position[v+2]/UNIT-headPivot[2])/look.head
        if(z>.05)hem=Math.min(hem,y)
        top=Math.max(top,y)
        back=Math.max(back,z)
      }
      if(hair==='bun')assert.ok(back>.13&&hem>.03)
      else if(hair==='ponytail'||hair==='pigtails')assert.ok(back>.115&&hem<-.03)
      else if(curls)assert.ok(top>.253)
      else assert.ok(hem>.045&&hem<.09)
    }
  }
})

test('small curls turn back into the hair with fine outer edges',()=>{
  const look=lookOf(251,'summer',{proportions:true})
  look.bag='none'
  const {vertices}=sculpt(model,look,false,false)!
  const {position,grain,index}=sculpt(model,look)!
  let edges=0
  for(let i=0;i<index.length;i++){
    const a=index[i],b=index[i%3===2?i-2:i+1]
    if(a<vertices||b<vertices||grain[2*a+1]<.4)continue
    const length=Math.hypot(...[0,1,2].map(k=>position[4*a+k]-position[4*b+k]))/UNIT/look.head
    assert.ok(length<.021)
    edges++
  }
  assert.ok(edges>200)
})

test('tied hair clears the neck and separates into fine ends below the tie',()=>{
  const look=lookOf(57,'summer',{proportions:true})
  for(const hair of ['bun','ponytail','pigtails'] as const){
    const {position:p,color,grain}=sculpt(model,{...look,hair,bag:'school'})!
    let roots=0,ends=0,temples=0
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.hair)continue
      const x=Math.abs(p[i])/UNIT/look.head,y=(p[i+1]/UNIT-headPivot[1])/look.head,z=(p[i+2]/UNIT-headPivot[2])/look.head
      if(x<.045&&z>.025&&z<.09&&y<.12){
        assert.ok(y>.074)
        if(y<.08&&grain[i/2+1]>.6)roots++
      }
      if(x>.065&&Math.abs(z)<.02&&y<.132&&grain[i/2+1]>.5)temples++
      if(y<-.01&&z>.094&&grain[i/2+1]>.5)ends++
    }
    assert.ok(roots>5&&temples>10)
    assert.ok(hair==='bun'?ends===0:ends>6)
  }
})

test('tied hair covers the round back of a child’s head down to the nape on both sides of the parting',()=>{
  for(const id of [600001,57]){
    const look=lookOf(id,'summer',{proportions:true})
    for(const hair of ['pigtails','ponytail','bun'] as const){
      const first=firstMaterial(sculpt(model,{...look,hair,hat:'none'},true)!)
      for(const h of [.098,.115,.135,.15])for(const x of [-.045,-.024,-.004,0,.004,.024,.045]){
        const at=new Vector3(x*look.head,headPivot[1]+h*look.head,.4)
        assert.equal(first(new Ray(at,new Vector3(0,0,-1)),true),stuffs.hair,`${hair} at ${x},${h} on ${id}`)
      }
    }
  }
})

test('the last panel of a ponytail carries the same fine grain as the others',()=>{
  const look=lookOf(57,'summer',{proportions:true})
  for(const hair of ['ponytail','pigtails'] as const){
    const clay=new Clay()
    clay.of('hair',()=>knot(clay,{...look,hair},ink(look.hairInk)))
    const {index,grain}=clay.form()
    let panels=0
    for(let i=0;i<index.length;i+=3){
      const ids=[index[i],index[i+1],index[i+2]]
      if(ids.some(v=>!grain[v*2+1]))continue // End caps.
      const across=ids.map(v=>grain[v*2])
      assert.ok(Math.max(...across)-Math.min(...across)<.02)
      panels++
    }
    assert.ok(panels>150)
  }
})

test('loose hair keeps fine strands on both sides and thins at the forehead',()=>{
  const look=lookOf(1486,'summer',{proportions:true})
  const clay=new Clay()
  clay.of('hair',()=>looseHair(clay,look,ink(look.hairInk),[]))
  const {grain,position}=clay.form()
  const sides=[new Set<number>(),new Set<number>()]
  let fringe=0
  for(let i=0;i<position.length;i+=4){
    const across=grain[i/2]
    assert.ok(across>=0&&across<=.3,'strand falls outside the packed range')
    const y=(position[i+1]/UNIT-headPivot[1])/look.head,z=(position[i+2]/UNIT-headPivot[2])/look.head
    if(y<.08)sides[Number(position[i]>0)].add(across)
    if(z<-.055&&y>.14&&y<.205&&grain[i/2+1]>.4)fringe++
  }
  assert.ok(sides.every(side=>side.size>=6))
  assert.ok(fringe>5)
})

test('a fringe and the parting of loose hair follow the forehead in profile',()=>{
  for(const [id,y] of [[1148348330,.18],[16304914,.185],[1422555716,.18],[2026141170,.185]]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position,color,index}=sculpt(model,look)!
    const ray=new Ray(new Vector3(0,headPivot[1]+y*look.head,-.4),new Vector3(0,0,1))
    const points=Array.from({length:position.length/4},(_,i)=>new Vector3().fromArray(position,4*i).divideScalar(UNIT))
    const hit=new Vector3()
    let skin=0,hair=0
    for(let i=0;i<index.length;i+=3){
      const a=index[i]
      if(!ray.intersectTriangle(points[a],points[index[i+1]],points[index[i+2]],true,hit))continue
      if(color[4*a+3]===stuffs.skin)skin=Math.max(skin,-hit.z)
      if(color[4*a+3]===stuffs.hair)hair=Math.max(hair,-hit.z)
    }
    const depth=(hair-skin)/look.head
    assert.ok(skin>0&&depth>.0005&&depth<.011,`${id} hair stands ${depth} m off the brow`)
  }
})

test('winter hats leave a band of short hair over the nape and earflaps cover both ears',()=>{
  for(const id of [17,56,67]){
    const look=lookOf(id,'winter',{proportions:true})
    const first=firstMaterial(sculpt(model,look)!)
    for(const x of [-.055,-.044,.044,.055])for(const y of [.099,.113,.138]){
      const ray=new Ray(new Vector3(x*look.head,headPivot[1]+y*look.head,.4),new Vector3(0,0,-1))
      assert.equal(first(ray,true),y<.12?stuffs.hair:stuffs.knit,`nape of ${id} at ${x},${y}`)
    }
  }
  const look=lookOf(47,'winter',{proportions:true})
  const first=firstMaterial(sculpt(model,look)!)
  for(const side of [-1,1])for(const h of [.07,.1,.132]){
    const at=new Vector3(side*.3,headPivot[1]+h*look.head,headPivot[2])
    assert.equal(first(new Ray(at,new Vector3(-side,0,0)),true),stuffs.knit)
  }
})

test('winter boots cover both trouser cuffs when the detail changes',()=>{
  for(const id of [5,17,47,105]){
    const look=lookOf(id,'winter',{proportions:true})
    for(const [form,material] of [[sculpt(model,look)!,stuffs.hard],[buildFigure(look,1,{},false,'portrait'),stuffs.shell]] as const){
      const first=firstMaterial(form)
      for(const side of [-1,1]){
        const ray=new Ray(new Vector3(side*.092,.207,-.4),new Vector3(0,0,1))
        assert.equal(first(ray,true),material,`boot of ${id}`)
        ray.origin.y=.27
        assert.equal(first(ray,true),look.bottom==='jeans'?stuffs.denim:stuffs.cloth)
      }
    }
  }
})

test('winter layers keep the loose end of a scarf just above each coat front',()=>{
  for(const id of [5,17,105,110]){
    const look=lookOf(id,'winter',{proportions:true})
    const {index,position,skin,color,vertices}=sculpt(model,{...look,bag:'none'})!
    const points=Array.from({length:vertices},(_,i)=>new Vector3().fromArray(position,4*i).divideScalar(UNIT))
    const hit=new Vector3()
    for(const y of [1.115,1.17,1.206,1.248,1.285]){
      const ray=new Ray(new Vector3(.052,y,-.4),new Vector3(0,0,1))
      let scarf=Infinity,coat=Infinity
      for(let j=0;j<index.length;j+=3){
        const a=index[j],b=index[j+1],c=index[j+2]
        if(!ray.intersectTriangle(points[a],points[b],points[c],false,hit))continue
        if(color[4*a+3]===stuffs.knit&&skin[4*a]===bones.torso&&skin[4*a+1]===bones.neck)scarf=Math.min(scarf,hit.z)
        else coat=Math.min(coat,hit.z)
      }
      assert.ok(coat-scarf>.005&&coat-scarf<.032,`${look.top} at ${y} has ${Math.round((coat-scarf)*1000)} mm to scarf front`)
    }
  }
})

test('a short haircut covers the crown on children as the parting moves',()=>{
  for(const id of [108,144,184]){
    const look=lookOf(id,'summer',{stage:'child',proportions:true})
    const first=firstMaterial(sculpt(model,look)!)
    for(const y of [.196,.21])for(let i=-5;i<=5;i++){
      const ray=new Ray(new Vector3(i*.009*look.head,1.483+y*look.head,-.4),new Vector3(0,0,1))
      assert.equal(first(ray),stuffs.hair)
    }
  }
})

test('the school cuts, grey fringe and straight bobs have separate, tapering tips across the brow',()=>{
  for(const id of [108,144,14,1486,263,88,300]){
    const look=lookOf(id,'summer',{stage:id===108||id===144?'child':undefined,proportions:true})
    look.bag='none'
    const plain=sculpt(model,look,false,false)!,form=sculpt(model,look)!
    const tips:number[]=[]
    for(let i=plain.vertices;i<form.vertices;i++){
      const v=i*4
      assert.equal(form.color[v+3],stuffs.hair)
      assert.equal(form.skin[v],bones.head)
      assert.ok(Math.hypot(form.normal[v],form.normal[v+1],form.normal[v+2])>124)
      const x=form.position[v]/UNIT/look.head,y=(form.position[v+1]/UNIT-1.483)/look.head,z=(form.position[v+2]/UNIT+.036)/look.head
      if(Math.abs(x)<.05&&z<-.054&&y<.17&&form.grain[2*i+1]>.6)tips.push(y)
    }
    assert.ok(tips.length>=8&&Math.max(...tips)-Math.min(...tips)>.012)
    const repeat=sculpt(model,look)!
    assert.deepEqual(repeat.position,form.position)
    assert.deepEqual(repeat.grain,form.grain)
  }
})

test('a bob falls beside both cheeks and closes the gap above the collar',()=>{
  for(const id of [88,1486,263,619,300]){
    const look=lookOf(id,'summer',{proportions:true})
    assert.equal(look.hair,'bob')
    const first=firstMaterial(sculpt(model,look,false,false)!)
    for(const side of [-1,1])for(const y of [.005,.035]){
      // Follow a row of rays out from the neck. The main surface
      // should reach the jaw even without the individual strands.
      for(let x=45;x<=65;x+=4){
        const origin=new Vector3(side*x*.001*look.head,headPivot[1]+y*look.head,-.4)
        const hit=first(new Ray(origin,new Vector3(0,0,1)),true)
        assert.ok(hit===stuffs.skin||hit===stuffs.hair,`${id} gap at ${side*x},${y}`)
        if(x===65)assert.equal(hit,stuffs.hair)
      }
    }
  }
})

test('turning the head keeps the ends of loose hair outside the shirt collar',()=>{
  const pose=new Float32Array(poseSize),down=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3()
  for(const id of [88,1486,263,619,300,693,159]){
    const look=lookOf(id,'summer',{proportions:true})
    look.bag='none'
    const form=sculpt(model,look)!,{index,color}=form
    for(const turn of [-.5,.5]){
      strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',look:[turn,0]},look,18.16,0,pose,0,undefined,undefined,form.fit)
      const points=Array.from({length:form.vertices},(_,i)=>posedPoint(form,pose,i).divideScalar(look.height))
      const shirt:Triangle[]=[]
      for(let j=0;j<index.length;j+=3){
        const i=index[j],material=color[4*i+3]
        if(points[i].y>1.28&&(material===stuffs.cloth||material===stuffs.knit))
          shirt.push(new Triangle(points[i],points[index[j+1]],points[index[j+2]]))
      }
      let gap=Infinity
      for(const [i,p] of points.entries()){
        if(color[4*i+3]!==stuffs.hair||p.y>1.5)continue
        down.origin.set(p.x,1.65,p.z)
        for(const {a,b,c} of shirt)if(down.intersectTriangle(a,b,c,false,hit))gap=Math.min(gap,p.y-hit.y)
      }
      assert.ok(gap>=0&&gap<.025,`${id} turned ${turn} rad, clearance ${gap} m`)
    }
  }
})

test('the sweep behind the loose ends stays opaque beside the neck',()=>{
  for(const [id,hair] of [[23,'long'],[60,'waves'],[82,'bob']] as const){
    const look={...lookOf(id,'summer',{proportions:true}),hair}
    const form=sculpt(model,look)!
    const start=(model.get('head')!.rest.length+model.get('brows')!.rest.length)/3
    let ends=0
    for(let i=start;i<start+model.get('hair')!.groups[1].start;i++){
      if(form.color[4*i+3]!==stuffs.hair||form.position[4*i+1]/UNIT>headPivot[1]+.015)continue
      assert.ok(form.grain[2*i+1]<.04)
      ends++
    }
    assert.ok(ends>8)
  }
})

test('hair leaves room for a school bag on both a heavy coat and a light outfit with sandals',()=>{
  for(const id of [1,821]){
    const look=lookOf(id,id===1?'winter':'summer',{proportions:true})
    for(const hat of ['none','pompom','sunhat','helmet'] as const){
      const outfit={...look,hat,hair:'long',bag:'school',glasses:'square'} as const
      const plain=sculpt(model,outfit,false,false)!,form=sculpt(model,outfit)!
      const added=(form.index.length-plain.index.length)/3
      assert.ok(added>=0&&added<=1500)
      if(hat==='none')assert.ok(added>=700)
      assert.ok(form.vertices<=rooms[2].vertices&&form.index.length<=rooms[2].faces*3)
      assert.ok(form.index.every(v=>v<form.vertices))
    }
    const bald={...look,hair:'bald'} as const
    assert.deepEqual(sculpt(model,bald),sculpt(model,bald,false,false))
  }
})

test('the rim and inner fold of each ear stand out in the shade of a window',()=>{
  const head=model.get('head')!
  for(const id of [600001,64755,37]){
    const look=lookOf(id,'summer',{proportions:true,stage:id===600001?'child':undefined})
    const {color}=sculpt(model,look)!
    for(const side of [-1,1]){
      const start=head.groups.find(g=>g.name==='ear '+side)!.start
      const red=(ordinal:number)=>color[head.ordinals.indexOf(ordinal,start)*4]
      // Follow a cross-section at mid-height from the helix into the bowl.
      assert.ok(red(51)>red(90)*1.25&&red(111)>red(90)*1.17&&red(111)>red(151)*1.25)
    }
  }
})

test('a cheek cannot show through the hollow of either ear',()=>{
  const head=model.get('head')!,start=head.groups.find(g=>g.name.startsWith('ear'))!.start
  for(const id of [600001,108,37,434]){
    const look=lookOf(id,'summer',{stage:id===600001||id===108?'child':undefined,proportions:true})
    const form=sculpt(model,look)!,{position,index}=form
    const points=Array.from({length:head.rest.length/3},(_,i)=>new Vector3().fromArray(position,4*i).divideScalar(UNIT))
    const hit=new Vector3()
    for(const side of [-1,1])for(const y of [.096,.099,.102])for(const z of [-.002,0,.002]){
      const ray=new Ray(new Vector3(side*.3,headPivot[1]+y*look.head,headPivot[2]+z*look.head),new Vector3(-side,0,0))
      let cheek=0,ear=0
      for(let i=0;i<head.triangles.length;i+=3){
        const a=index[i]
        if(!ray.intersectTriangle(points[a],points[index[i+1]],points[index[i+2]],true,hit))continue
        if(a>=start)ear=Math.max(ear,side*hit.x)
        else cheek=Math.max(cheek,side*hit.x)
      }
      assert.ok(cheek>0&&ear>cheek,`${id} ear at ${side}, ${y}, ${z}`)
    }
  }
})

test('the ear rim clears the cheek on both sides, and short hair meets a child’s nape',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [108,144,37]){
    const child=id!==37,look=lookOf(id,'summer',{stage:child?'child':undefined,proportions:true})
    const form=sculpt(model,look)!,{position,index,color}=form
    const points=Array.from({length:form.vertices},(_,i)=>new Vector3().fromArray(position,4*i).divideScalar(UNIT))
    const ears=model.get('head')!.groups.find(g=>g.name.startsWith('ear'))!.start
    const end=model.get('head')!.rest.length/3
    for(const side of [-1,1]){
      let visible=0
      for(const y of [.084,.096,.108,.12])for(const z of [-.002,.006,.014]){
        const ray=new Ray(new Vector3(side*.3,1.483+y*look.head,-.036+z*look.head),new Vector3(-side,0,0))
        // Back faces are culled in the skin material.
        const hit=new Vector3()
        let x=0,front=-1
        for(let i=0;i<index.length;i+=3){
          const a=index[i]
          if(ray.intersectTriangle(points[a],points[index[i+1]],points[index[i+2]],true,hit)&&side*hit.x>x){
            x=side*hit.x;front=a
          }
        }
        if(front>=ears&&front<end)visible++
      }
      assert.ok(visible>=5,`ear of ${id} on side ${side} visible on ${visible} rays`)
    }
    const back=points.filter((p,i)=>color[4*i+3]===stuffs.hair&&p.z>.015&&Math.abs(p.x)<.06)
    const tip=Math.min(...back.map(p=>p.y))
    assert.ok(child?tip<1.5:tip>1.53)
    const pivot=(close:boolean)=>{
      strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,look:[0,0]},look,20,0,b,0,undefined,undefined,close?form.fit:undefined)
      const off=bones.head*12+4
      return (b[off+1]*1.483-b[off+2]*.036+b[off+3])/look.height
    }
    const drop=pivot(false)-pivot(true)
    assert.ok(child?drop>.025&&drop<.04:drop>.015&&drop<.021)
  }
})

test('a close cut follows the scalp under a cap, from the temple to the nape',()=>{
  for(const id of [310,390,476,144]){
    const look=lookOf(id,'summer',{stage:id===144?'child':undefined,proportions:true})
    const first=firstMaterial(sculpt(model,{...look,hat:'cap'})!)
    for(const side of [-1,1]){
      const across=(y:number,z:number)=>first(new Ray(new Vector3(side*.22,
        headPivot[1]+y*look.head,headPivot[2]+z*look.head),new Vector3(-side,0,0)),true)
      // The ear is lower than the first strip of hair. An old cut
      // shrank into the head and left holes right up to the cap.
      for(const z of [-.032,-.018,.012,.026,.038,.05])assert.equal(across(.134,z),stuffs.hair)
      assert.equal(across(.151,.05),stuffs.cloth)
      assert.equal(across(.085,-.04),stuffs.skin)
    }
  }
})

test('the helmet covers the upper forehead and keeps hair under the recessed vents',()=>{
  for(const id of [144,184,4801]){
    const look=lookOf(id,'summer',{cycling:true,proportions:true}),h=look.head
    const first=firstMaterial(sculpt(model,look)!)
    const front=(y:number)=>first(new Ray(new Vector3(0,1.483+y*h,-.4),new Vector3(0,0,1)))
    assert.equal(front(.155),stuffs.hard)
    assert.notEqual(front(.145),stuffs.hard)
    for(const x of [-.048,-.024,0,.024,.048])for(const z of [-.07,-.04,-.025,.02]){
      const ray=new Ray(new Vector3(x*h,2,-.036+(.015+z)*h),new Vector3(0,-1,0))
      assert.equal(first(ray),stuffs.hard)
    }
  }
})

test('the close rig keeps children, helmets and drivers on the same head and hand bones',()=>{
  for(const id of [184,144,4801]){
    const driver=lookOf(id,'summer',{driving:true,tall:1})
    assert.ok(driver.age>=18&&driver.gloves===undefined&&driver.scarf===undefined)
    assert.equal(driver.hairInk,driver.hairBase)
    const rider=lookOf(id,'summer',{cycling:true})
    const pupil=lookOf(id,'winter',{stage:'child',proportions:true})
    for(const look of [driver,rider,{...pupil,hat:'earflaps'} as const]){
      const body=sculpt(model,look,look===driver)
      assert.ok(body?.fit)
      assert.ok(body.vertices<=rooms[2].vertices&&body.index.length<=3*rooms[2].faces)
      const joints=new Set(body.skin.filter((_,i)=>i%4<2))
      for(const joint of [gazing.lids,gazing.eyes,limb(-1,'thumb'),limb(1,'fingers')])assert.ok(joints.has(joint))
    }
  }
})

test('shoes rest on the floor, palms meet the thighs and fabric stops at the seat',()=>{
  for(const id of [144,184]){
    const look=lookOf(id,'winter',{proportions:true}),body=sculpt(model,look,true)
    assert.ok(body?.fit)
    const b=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',hands:{},look:[.04,0],windowSide:1},look,20,0,b,0,undefined,undefined,body.fit)
    for(const side of [-1,1]){
      const fingers:Vector3[]=[],legs=new Map<number,Vector3>()
      let sole=Infinity,seat=Infinity
      for(let i=0;i<body.skin.length;i+=4){
        const bone=body.skin[i],{x,y,z}=posedPoint(body,b,i/4)
        if(bone===limb(side,'hand')||bone===limb(side,'fingers'))fingers.push(new Vector3(x,y,z))
        if(bone===limb(side,'thigh'))legs.set(i/4,new Vector3(x,y,z))
        if(bone===limb(side,'foot'))sole=Math.min(sole,y)
        if(x*side>.05&&x*side<.11&&Math.abs(z)<.08)seat=Math.min(seat,y)
      }
      assert.ok(Math.abs(sole)<.001)
      assert.ok(Math.abs(seat-.45)<.012)
      // Measure to the cloth itself. A hand may lie in the middle of
      // a broad triangle, away from all three of its corners.
      const hits=new Vector3(),thigh:Triangle[]=[]
      for(let i=0;i<body.index.length;i+=3){
        const a=legs.get(body.index[i]),b=legs.get(body.index[i+1]),c=legs.get(body.index[i+2])
        if(a&&b&&c)thigh.push(new Triangle(a,b,c))
      }
      assert.ok(fingers.some(p=>thigh.some(t=>t.closestPointToPoint(p,hits).distanceTo(p)<.015)))
    }
  }
})

test('a short passenger can sit on an adult cushion without burying either knee',()=>{
  for(const id of [64798,64811]){
    const look=lookOf(id,'summer',{proportions:true})
    const form=sculpt(model,look,true)!,pose=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,seat:.48},look,18,0,pose,0,undefined,undefined,form.fit)
    for(const side of [-1,1]){
      const knee=limb(side,'knee')
      let front=-Infinity,height=-Infinity
      for(let v=0;v<form.vertices;v++)if(form.skin[4*v]===knee){
        const {y,z}=posedPoint(form,pose,v)
        front=Math.max(front,-z)
        height=Math.max(height,y)
      }
      assert.ok(front>.26&&height>.54,`rider ${id} knee ${side}: ${front}, ${height}`)
    }
  }
})

test('neighbours share out bags without losing all three silhouettes',()=>{
  const counts=new Map<string,number>(),width=new Map<string,number>()
  for(let id=64753;id<64817;id++){
    const look=lookOf(id,'summer',{proportions:true})
    look.bag=passengerBag(id,look)
    counts.set(look.bag,1+(counts.get(look.bag)??0))
    if(look.bag==='none'||width.has(look.bag))continue
    const form=sculpt(model,look,true)!
    let edge=0
    for(let i=0;i<form.vertices;i++)if(form.skin[4*i]===bones.pelvis&&form.position[4*i+2]<-.17*UNIT)
      edge=Math.max(edge,Math.abs(form.position[4*i])/UNIT)
    width.set(look.bag,edge)
  }
  assert.equal(counts.get('none'),32)
  assert.ok(width.get('crossbody')!<width.get('backpack')!&&width.get('backpack')!<width.get('tote')!)
})

test('the hands of a passenger without a phone rest on the top or side of the bag',()=>{
  for(const id of [64758,64760,64764,64798,64812]){
    const look=lookOf(id,'summer',{proportions:true})
    assert.notEqual(look.bag,'none')
    const form=sculpt(model,look,true)!,pose=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,hands:{}},look,18,0,pose,0,undefined,undefined,form.fit)
    const bag=new Map<number,Vector3>()
    for(let v=0;v<form.vertices;v++)if(form.skin[v*4]===bones.pelvis&&form.position[v*4+2]<-.17*UNIT)
      bag.set(v,posedPoint(form,pose,v))
    const faces:Triangle[]=[],hit=new Vector3()
    for(let i=0;i<form.index.length;i+=3){
      const a=bag.get(form.index[i]),b=bag.get(form.index[i+1]),c=bag.get(form.index[i+2])
      if(a&&b&&c)faces.push(new Triangle(a,b,c))
    }
    for(const side of [-1,1]){
      let close=0
      for(let v=0;v<form.vertices;v++)if(form.skin[4*v]===limb(side,'fingers')){
        const p=posedPoint(form,pose,v)
        if(faces.some(t=>t.closestPointToPoint(p,hit).distanceTo(p)<.012))close++
      }
      assert.ok(close>=3,`rider ${id} hand ${side} has ${close} points in contact`)
    }
  }
})

test('resting fingers touch the trouser legs without sinking into them',()=>{
  const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3()
  for(const id of [108,111,1486,107,44755,67]){
    const look=lookOf(id,'autumn',{proportions:true})
    look.bag='none'
    const body=sculpt(model,look,true)!
    const b=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',hands:{},windowSide:1},look,20,0,b,0,undefined,undefined,body.fit)
    for(const side of [-1,1]){
      const fingers:Vector3[]=[],leg=new Map<number,Vector3>()
      for(let v=0;v<body.vertices;v++){
        const bone=body.skin[v*4]
        if(bone===limb(side,'fingers'))fingers.push(posedPoint(body,b,v))
        if(bone===limb(side,'thigh')||bone===limb(side,'knee'))leg.set(v,posedPoint(body,b,v))
      }
      // Measure from above the thigh. Closest-point distance alone
      // would pass even with the whole first joint below the cloth.
      let gap=Infinity
      for(let i=0;i<body.index.length;i+=3){
        const a=leg.get(body.index[i]),b=leg.get(body.index[i+1]),c=leg.get(body.index[i+2])
        if(!a||!b||!c)continue
        for(const p of fingers){
          ray.origin.set(p.x,1,p.z)
          if(ray.intersectTriangle(a,b,c,false,hit))gap=Math.min(gap,p.y-hit.y)
        }
      }
      assert.ok(gap>=-.005&&gap<=.01,`hand ${side} on rider ${id} clears the thigh by ${gap} m`)
    }
  }
})

test('the whites have shade near both corners and under the upper lid',()=>{
  for(const id of [693,1486,434,206]){
    const {color}=sculpt(model,lookOf(id,'summer',{proportions:true}))!
    for(const side of [-1,1]){
      const root=model.get('head')!.groups.find(g=>g.name==='globe '+side)!.start
      const light=(v:number)=>color[4*(root+v)+1]
      // From the aisle only the crescent next to the iris is visible.
      // Let that crescent carry light nearly as well as the centre.
      for(const v of [18,26])assert.ok(light(v)>.96*light(22),`white at the side ${light(v)}, centre ${light(22)}`)
      assert.ok(light(22)>light(7)*1.3)
      assert.ok(light(15)<light(22)*.85&&light(29)<light(22)*.85)
    }
  }
})

test('both irises stay in front of the whites during a sideways glance',()=>{
  for(const id of [144,184,-16898,-16899]){
    const look=lookOf(id,'winter',{proportions:true}),body=sculpt(model,look)
    assert.ok(body?.fit)
    const {index,skin,color}=body,b=new Float32Array(poseSize)
    const point=(v:number)=>posedPoint(body,b,v)
    const irises=new Map<number,number>(),whites:number[]=[]
    for(let i=0;i<index.length;i+=3){
      const v=index[i]
      if(color[4*v+3]!==stuffs.wet)continue
      if(skin[4*v]===gazing.eyes)irises.set(v,(irises.get(v)??0)+1)
      if(skin[4*v]===bones.head)whites.push(i)
    }
    // The iris has the widest fan on each eye.
    const centres=[...irises].filter(([,n])=>n===Math.max(...irises.values()))
    assert.equal(centres.length,2)
    for(const turn of [-.25,0,.25]){
      const {head}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',heed:[0,0,1,turn]},look,20,0,b,0,undefined,undefined,body.fit)
      for(const [v] of centres){
        const ray=new Ray(point(v),new Vector3(0,0,1).transformDirection(head)),hit=new Vector3()
        assert.ok(whites.some(i=>ray.intersectTriangle(point(index[i]),point(index[i+1]),point(index[i+2]),false,hit)&&ray.origin.distanceTo(hit)<.002))
      }
    }
  }
})

for(const [age,who,stage] of [['younger child',108,'child'],['school age',144,'child'],['child',184,'child'],['adult',184],['middle age',37],['senior',43]] as const)
test('the lids cover both irises during a blink and rest above the pupils at '+age,()=>{
  const id=184,look=lookOf(who,'winter',{proportions:true,stage}),form=sculpt(model,look)
  assert.ok(form?.fit)
  const {index,skin}=form,b=new Float32Array(poseSize)
  const irises=new Set<number>(),lids:number[][]=[]
  for(let i=0;i<index.length;i+=3){
    const triangle=[index[i],index[i+1],index[i+2]]
    if(triangle.some(v=>skin[v*4+1]===gazing.lids||skin[v*4]===gazing.lids))lids.push(triangle)
    for(const v of triangle)if(skin[v*4]===gazing.eyes)irises.add(v)
  }
  assert.ok(irises.size>0)
  const visible=(time:number)=>{
    const {head}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',look:[0,0]},look,time,0,b,0,undefined,undefined,form.fit)
    const surface=lids.map(triangle=>triangle.map(v=>posedPoint(form,b,v)))
    // Trace outwards from each iris, so the triangle faces away from the ray.
    const forward=new Vector3(0,0,-1).transformDirection(head),hit=new Vector3()
    return new Set([...irises].filter(v=>{
      const ray=new Ray(posedPoint(form,b,v),forward)
      return !surface.some(([a,b,c])=>ray.intersectTriangle(c,b,a,true,hit))
    }))
  }
  // Use 184's timing on each head. The blink starts at 17.9 s.
  assert.equal(visible(17.98).size,0)
  const open=visible(18.16)
  if(who===184)assert.ok(open.size>.9*irises.size)
  for(const side of [-1,1]){
    const eye=[...irises].filter(v=>side*form.position[4*v]>0)
    const top=eye.reduce((a,b)=>form.position[4*a+1]>form.position[4*b+1]?a:b)
    assert.ok(!open.has(top))
    // The upper lid partly covers the iris, leaving the pupils in sight.
    const pupil=eye.filter(v=>form.color[4*v]<20)
    assert.ok(pupil.length>0&&pupil.every(v=>open.has(v)))
  }
})

test('the waistband stays inside the winter coat through a stride',()=>{
  for(const id of [144,184,301]){
    const look=lookOf(id,'winter',{proportions:true})
    look.bottom='jeans'
    const form=sculpt(model,look)
    assert.ok(form)
    const under=new Uint8Array(form.vertices),body=new Uint8Array(form.vertices)
    for(let i=0;i<under.length;i++){
      const y=form.position[i*4+1]/UNIT,stuff=form.color[i*4+3]
      body[i]=Number(y>.59&&y<1.28)
      under[i]=Number(stuff===stuffs.denim&&y>(look.top==='coat'?.831:.929))
    }
    for(const t of [0,.25,.5,.75]){
      const {through,holes}=faults({form,under,body},look,{id,pose:'walk',speed:1.4},t)
      assert.equal(through,0)
      // Allow one isolated 6 mm sample per view at a silhouette edge.
      assert.ok(holes<=8)
    }
  }
})

test('seated jackets and coats cover the waistband at the sides and back',()=>{
  for(const id of [12,113,44755])for(const driving of [true,false]){
    const look=lookOf(id,'winter',{driving,proportions:true,tall:1})
    look.top=driving?'jacket':'coat'
    look.bottom='jeans'
    const form=sculpt(model,look,true)!
    const under=new Uint8Array(form.vertices),body=new Uint8Array(form.vertices)
    for(let i=0;i<under.length;i++){
      const y=form.position[i*4+1]/UNIT
      body[i]=Number(y>.59&&y<1.28)
      under[i]=Number(form.color[i*4+3]===stuffs.denim&&y>.89)
    }
    const {through,holes}=faults({form,under,body},look,{id,pose:'sit',driving},0)
    assert.equal(through,0,`exposed waistband on ${id} in a ${look.top}`)
    assert.ok(holes<=8,`${holes} missing samples on ${id} in a ${look.top}`)
  }
})

test('the jacket hides the fingers in the pocket and releases them for a hand pose',()=>{
  const id=184,look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)
  assert.ok(form)
  const under=new Uint8Array(form.vertices),body=new Uint8Array(form.vertices).fill(1)
  for(let i=0;i<under.length;i++){
    const bone=form.skin[4*i]
    under[i]=Number(bone===limb(-1,'tips')||bone===limb(-1,'fingers'))
  }
  const layers={form,under,body}
  assert.equal(faults(layers,look,{id,pose:'stand'},0).through,0)
  assert.ok(faults(layers,look,{id,pose:'stand',hands:{}},0).through>0)
})

test('High, Balanced and small crowds skip the winter model download',async()=>{
  const level=levels.indexOf(initialLevel),small=smallCrowd(),fetch0=globalThis.fetch
  let requests=0
  try{
    Object.defineProperty(globalThis,'document',{configurable:true,value:{}})
    globalThis.fetch=async()=>{requests++;return new Response(Uint8Array.from(data))}
    for(const step of [3,4,5]){
      startGraphics(step)
      setSmallCrowd(step===5)
      await prepareSculptor()
    }
    assert.equal(requests,0)
  }finally{
    Reflect.deleteProperty(globalThis,'document')
    globalThis.fetch=fetch0
    startGraphics(level)
    setSmallCrowd(small)
  }
})

// Position and colour offset at a landmark in the rest mesh, in millimetres.
function landmark(x:number,y:number){
  const {rest,groups}=model.get('head')!
  let v=-1,nearest=Infinity
  for(let i=0;i<groups[1].start;i++){
    if(rest[i*3+2]>-60*16)continue
    const d=Math.hypot(rest[i*3]/16-x,rest[i*3+1]/16-y)
    if(d<nearest){nearest=d;v=i}
  }
  assert.ok(nearest<3)
  return 4*v
}

test('daylight catches the tip above the lower edge and both nostrils',()=>{
  for(const id of [64758,64812]){
    const {normal,color}=sculpt(model,lookOf(id,'summer',{proportions:true}),true)!
    const tip=landmark(0,81),under=landmark(0,73)
    assert.ok(normal[tip+1]>normal[under+1],`${id} underside faces up`)
    for(const side of [-1,1])assert.ok(color[landmark(9*side,73)]<.86*color[tip])
  }
})

test('in profile the closed lips meet above a shallow hollow in the chin',()=>{
  for(const id of [64812,64758,64757,64759,64760,64764]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p}=sculpt(model,look,true)!
    const depth=(y:number)=>-p[landmark(0,y)+2]/UNIT/look.head
    const lower=depth(44),upper=depth(49),hollow=-p[landmark(3.5,33)+2]/UNIT/look.head
    // The lip can stand proud of the chin, but not by its whole height.
    assert.ok(lower-hollow<.008,`${id} step ${lower-hollow}`)
    assert.ok(upper-depth(61)<.005,`${id} upper lip ${upper-depth(61)}`)
    assert.ok(Math.abs(lower-upper)<.0025)
  }
})

test('under a ceiling strip the tip of a seated nose catches more light than the underside',()=>{
  for(const id of [64812,64758,64757,144,170,207]){
    const look=lookOf(id,'winter',{proportions:true})
    const {normal}=sculpt(model,look,true)!
    const up=(x:number,y:number)=>{
      const i=landmark(x,y)
      return (normal[i+1]+normal[i+3])/127
    }
    const tip=up(0,81),base=up(0,73)
    assert.ok(tip>base+.18,`${id} tip ${tip}, underside ${base}`)
    for(const side of [-1,1]){
      const nostril=up(9*side,73)
      assert.ok(nostril<base&&nostril>-.8,`${id} nostril ${nostril}`)
    }
    for(const i of [landmark(43,78),landmark(16,151)])assert.equal(normal[i+3],0)
  }
})

test('skin shares one base pigment across a close face, bare arms and fingertips',()=>{
  for(const id of [29,52,170,207]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position,color,skin}=sculpt(model,{...look,top:'tee',bare:true,gloves:undefined})!
    const red=Math.round(ink(look.skin)[0]*512),seen=new Set<number>()
    for(let i=0;i<position.length;i+=4){
      const exposed=color[i+3]===stuffs.skin
      assert.equal(Math.abs(position[i+3])>>4,exposed?red:0)
      if(!exposed)continue
      seen.add(skin[i+2]>32767?skin[i+1]:skin[i])
    }
    for(const bone of [bones.head,limb(1,'fore'),limb(1,'hand'),limb(1,'tips')])assert.ok(seen.has(bone))
  }
})

test('a bare arm darkens at the elbow and knuckles and lightens inside the palm',()=>{
  for(const id of [693,488,434,206]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,skin}=sculpt(model,look,true)!
    const elbow:number[]=[],arm:number[]=[],palm:number[]=[],knuckles:number[]=[]
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.skin||skin[i]<limb(1,'upper')||p[i]/UNIT<.115)continue
      const x=p[i]/UNIT-shoulderOf(look),y=1.362-p[i+1]/UNIT
      const t=x*Math.sin(SPREAD)+y*Math.cos(SPREAD),out=x*Math.cos(SPREAD)-y*Math.sin(SPREAD)
      const h=(t-.577)/handSize(look)
      if(t>.293&&t<.33)elbow.push(color[i])
      if(t>.37&&t<.48)arm.push(color[i])
      if(h>.03&&h<.079&&out<-.008)palm.push(color[i])
      if(h>.06&&h<.089&&out>.008)knuckles.push(color[i])
    }
    const mean=(values:number[])=>values.reduce((sum,c)=>sum+c,0)/values.length
    assert.ok(mean(arm)>1.05*mean(elbow)&&mean(palm)>1.05*mean(knuckles))
  }
})

test('a silver beard keeps its own light response, while stubble still takes the complexion',()=>{
  const look=lookOf(766137175,'summer',{proportions:true})
  const beard=sculpt(model,look)!,shaved=sculpt(model,{...look,beard:'stubble'})!
  const chin=landmark(0,20),brow=landmark(16,151)
  assert.equal(beard.position[chin+3],-beard.position[brow+3])
  assert.ok(beard.position[brow+3]>0)
  assert.equal(shaved.position[chin+3],beard.position[brow+3])
})

test('the folds beside the nose and the stubble stay close to the colour of the hand',()=>{
  for(const id of [52,65,170]){
    const look=lookOf(id,'winter',{proportions:true})
    const {color,grain,skin}=sculpt(model,{...look,gloves:undefined,beard:'stubble'})!
    const hand=skin.findIndex((bone,i)=>i%4===0&&bone===limb(1,'hand')&&color[i+3]===stuffs.skin)
    assert.ok(hand>=0)
    // Colour stores the square root of the linear channel. A cheek
    // may blush, but the crease should not look like different skin.
    const fold=landmark(23,61)
    assert.ok(grain[landmark(32,32)/2]>.035)
    for(const v of [landmark(43,78),fold,landmark(32,32)]){
      const red=color[v]/color[hand],blue=color[v+2]/color[hand+2]
      const minimum=v===fold&&look.age>55?.87:.91
      assert.ok(red>minimum&&red<1.105&&blue<1.06,`${id} red ${red}, blue ${blue}`)
      assert.ok(red/blue>.97)
      // The material multiplies the pigment mark by up to four.
      assert.ok(grain[v/2]*4<.44)
    }
  }
})

test('the shadow under an older passenger’s eyes keeps the colour of the face',()=>{
  const forehead=landmark(16,151),{groups}=model.get('head')!
  for(const id of [390,43,170,308]){
    const {color}=sculpt(model,lookOf(id,'summer',{proportions:true}))!
    const warmth=(i:number)=>color[i]/color[i+2]
    for(const side of [-1,1]){
      const eye=groups.find(g=>g.name==='eye '+side)!.start
      const trough=4*(eye+24)
      assert.ok(warmth(trough)>.94*warmth(forehead))
    }
  }
})

test('a sunlit complexion keeps the folds of an older face and a pinker cheek than forehead',()=>{
  const look=lookOf(170,'summer',{proportions:true})
  const cheek=landmark(43,78),fold=landmark(23,61),brow=landmark(16,144),forehead=landmark(16,151)
  const young=sculpt(model,{...look,age:20})!.color
  const aged=sculpt(model,{...look,age:65})!.color
  assert.ok(aged[brow]<.94*aged[forehead]&&young[brow]>.97*young[forehead])
  assert.ok(aged[fold]<.94*young[fold]&&aged[fold]>.84*aged[cheek])
  // Keep the blush, without a second strong warm patch on top
  // of the transmitted light. Compare packed colour before lighting.
  for(const id of [5,17,50,67,109,170,207]){
    const {color}=sculpt(model,lookOf(id,'winter',{proportions:true}))!
    const blush=(v:number)=>color[v]/color[v+1]
    for(const v of [cheek,landmark(0,81)]){
      const ratio=blush(v)/blush(forehead)
      assert.ok(ratio>1.015&&ratio<1.09,`passenger ${id} blush ratio ${ratio}`)
    }
  }
})

test('a child’s cheek shades gradually into the temple on both sides',()=>{
  const look=lookOf(144,'summer',{stage:'child',proportions:true})
  const {color,index,position}=sculpt(model,look)!
  const cheek=new Set<number>()
  for(let i=0;i<model.get('head')!.groups[1].start;i++){
    const mm=(j:number)=>(position[i*4+j]/UNIT-headPivot[j])*1000/look.head
    if(Math.abs(mm(0))>46&&mm(1)>=66&&mm(1)<=92&&mm(2)<-14)cheek.add(i)
  }
  let edges=0
  for(let j=0;j<index.length;j+=3)for(let k=0;k<3;k++){
    const a=index[j+k],b=index[j+(k+1)%3]
    if(a<b&&cheek.has(a)&&cheek.has(b)){
      edges++
      // A hard change at the temple used to jump 20 levels across one triangle.
      assert.ok(Math.abs(color[4*a]-color[4*b])<=10)
    }
  }
  assert.ok(edges>100)
})

test('the extra facial joint stays out of the phone and High pose textures',()=>{
  const level=levels.indexOf(initialLevel),small=smallCrowd()
  try{
    for(const [i,compact] of [[0,true],[2,false],[4,false],[5,true],[5,false]] as const){
      setSmallCrowd(compact)
      startGraphics(i)
      const skins=new Skins(new Group())
      assert.equal(skins.bones(1)-skins.bones(0),4*(i===5&&!compact?122:119))
      skins.dispose()
    }
  }finally{startGraphics(level);setSmallCrowd(small)}
})

test('grey comes in gradually and persists across seasons',()=>{
  let older=0,silver=0
  for(let id=0;id<512;id++){
    const role={proportions:true},look=lookOf(id,'summer',role)
    assert.equal(look.hairLeft,lookOf(id,'winter',role).hairLeft)
    if(look.age<50)assert.ok(look.hairLeft>.8)
    if(look.age>=70){
      older++
      if(look.hairLeft<.5)silver++
    }
  }
  assert.ok(silver>older/2&&silver<older)
})

test('the close face stays neutral at rest and leaves room for light on silver hair',()=>{
  const look=lookOf(43,'summer',{proportions:true})
  assert.ok(look.hairLeft<.2)
  const form=sculpt(model,look)!
  const other=sculpt(model,{...look,face:{...look.face,smile:-.9}})!
  // The street face has its own smile. A speaking pose supplies the
  // expression on the sculpt, so changing that smile must have no effect.
  for(const x of [-22,0,22]){
    const i=landmark(x,48)
    assert.equal(form.position[i+1],other.position[i+1])
  }
  let points=0,light=0,blue=0
  for(let i=0;i<form.vertices*4;i+=4){
    if(form.color[i+3]!==stuffs.hair||form.position[i+1]/UNIT<headPivot[1]+.17)continue
    light+=form.color[i]
    blue+=form.color[i+2]
    points++
  }
  assert.ok(points>100&&light/points<160&&light>blue)
})

test('the upper lids follow the pupils down and a reply moves the lip corners without moving the chin',()=>{
  const id=184,look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
  const b=new Float32Array(poseSize),corner=landmark(22,48)/4,chin=landmark(0,20)/4
  const iris=form.skin.findIndex((v,i)=>i%4===0&&v===gazing.eyes)/4
  const lid=form.skin.findIndex((v,i)=>i%4===1&&v===gazing.lids&&form.skin[i+1]>63000)
  const pose=(nod:number,talks:number,time:number)=>{
    const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id,pose:'stand',look:[0,nod],mate:{x:1,y:0,z:0},talks}
    const {head}=strike(actor,look,time,0,b,0,undefined,undefined,form.fit)
    const local=head.clone().invert()
    return [iris,(lid-1)/4,corner,chin].map(i=>posedPoint(form,b,i).applyMatrix4(local).y)
  }
  const level=pose(0,0,18.16),down=pose(-.4,0,18.16)
  for(const i of [0,1])assert.ok(level[i]-down[i]>.001&&level[i]-down[i]<.003)
  let peak=0
  for(let i=0;i<40;i++){
    const reply=pose(0,1,i/15)
    peak=Math.max(peak,reply[2]-level[2])
    assert.ok(Math.abs(reply[3]-level[3])<.0001)
  }
  assert.ok(peak>.001&&peak<.003)
})

test('the first frame with a new mesh already uses its own blink and hand pose',async()=>{
  const previous=levels.indexOf(initialLevel),fetch0=globalThis.fetch
  startGraphics(5)
  const life=createLife()
  const actor={id:184,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit' as const,windowSide:1 as const,look:[0,0] as const}
  const frame=(distance:number)=>{
    life.update({time:17.98,season:'winter',people:[actor],eye:{x:0,y:1.25,z:-distance}})
    const page=life.group.children.find((o):o is Mesh=>o instanceof Mesh&&o.visible&&!!o.userData.pose)
    assert.ok(page)
    const texture=(page.userData.pose as {value:DataTexture}).value
    const pose=texture.image.data
    assert.ok(pose instanceof Float32Array)
    return {corners:page.geometry.drawRange.count,bones:pose.slice(8,8+poseSize)}
  }
  try{
    const original=frame(2)
    Object.defineProperty(globalThis,'document',{configurable:true,value:{}})
    globalThis.fetch=async()=>new Response(Uint8Array.from(data))
    await prepareSculptor()
    Reflect.deleteProperty(globalThis,'document')
    const close=frame(2)
    assert.equal(close.corners,original.corners)
    assert.notDeepEqual(close.bones,original.bones)
    assert.deepEqual(close,frame(2))
    const away=frame(8)
    assert.ok(away.corners<original.corners)
    assert.deepEqual(away,frame(8))
    assert.deepEqual(close,frame(2))
  }finally{
    Reflect.deleteProperty(globalThis,'document')
    globalThis.fetch=fetch0
    life.dispose()
    startGraphics(previous)
  }
})

test('the winter stop fits the ordinary pages, with its coats, bags and hats',()=>{
  const cast=[108,308,291,184,144,4801,390,164].map(id=>lookOf(id,'winter',{proportions:true}))
  const ages=cast.map(l=>Math.floor(l.age))
  assert.equal(Math.min(...ages),20)
  assert.equal(Math.max(...ages),75)
  assert.equal(new Set(cast.map(l=>l.bag)).size,4)
  assert.equal(new Set(cast.map(l=>l.hat)).size,3)
  assert.equal(new Set(cast.map(l=>l.top==='coat'?'coat'+(l.second%2):l.top)).size,6)
  // Also cover the costliest combination of accessories.
  const extras={...cast[4],bag:'backpack',hat:'pompom',glasses:'square'} as const
  for(const look of [...cast,extras])for(const seated of [false,true]){
    const body=sculpt(model,look,seated)
    assert.ok(body?.fit)
    assert.ok(body.vertices<=rooms[2].vertices)
    assert.ok(body.index.length<=rooms[2].faces*3)
    assert.ok(body.index.every(v=>v<body.vertices))
  }
})

test('the two ends of each strap stay inside the moving bag',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [10,108,144,476,95,51,29,510104]){
    const school=id===108||id===144
    const look=lookOf(id,'summer',{stage:school?'child':undefined,proportions:true})
    if(school)look.bag='school'
    const form=sculpt(model,look)!,bare=sculpt(model,{...look,bag:'none'})!
    // Each sewn piece has its own connected triangles. Last come
    // the straps, four points across, outer face in the middle.
    const count=look.bag==='crossbody'?1:2,starts:number[]=[]
    let next=bare.vertices
    for(let i=bare.index.length;i<form.index.length;i+=3){
      const [a,b,c]=form.index.subarray(i,i+3)
      if(Math.min(a,b,c)>=next)starts.push(next)
      next=Math.max(next,a+1,b+1,c+1)
    }
    const first=starts[starts.length-count],length=(form.vertices-first)/count
    assert.ok(length>40&&length%4===0)
    if(look.bag==='backpack'){
      const point=(v:number)=>new Vector3().fromArray(form.position,4*v).divideScalar(UNIT)
      for(let v=first;v<form.vertices;v+=length){
        // The narrow webbing runs diagonally down the ribs, from the
        // padded part over the chest to the lower corner of the pack.
        const width=(row:number)=>point(v+4*row+1).distanceTo(point(v+4*row+2))
        const centre=(row:number)=>point(v+4*row+1).lerp(point(v+4*row+2),.5)
        assert.ok(width(4)<.025&&width(10)>.035)
        assert.ok(centre(8).y-centre(4).y>.05)
        assert.ok(centre(4).y-centre(0).y>.04)
        assert.ok(centre(8).z<-.06&&centre(0).z>.1)
      }
    }
    if(look.bag==='backpack'&&look.top==='tee')for(const shoulders of [-.56,.56]){
      // Look inward at the turn over the shoulder, in the frame of the
      // chest. The webbing should just clear the T-shirt on both sides.
      const {torso}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0},shoulders},look,22.36,0,b,0,undefined,undefined,form.fit)
      const inverse=torso.clone().invert()
      const points=Array.from({length:form.vertices},(_,i)=>posedPoint(form,b,i).applyMatrix4(inverse))
      const hit=new Vector3()
      for(let v=first;v<form.vertices;v+=length)for(const row of [15,16,17,18]){
        const i=v+4*row,p=points[i+1].clone().lerp(points[i+2],.5)
        const n=new Vector3(.35*p.x,p.y-.34,p.z).normalize()
        const ray=new Ray(p.clone().addScaledVector(n,.07),n.clone().negate())
        let gap=Infinity
        for(let j=0;j<bare.index.length;j+=3){
          const a=form.index[j],b=form.index[j+1],c=form.index[j+2]
          const kind=form.color[4*a+3]
          if(kind!==stuffs.knit&&kind!==stuffs.cloth)continue
          if(ray.intersectTriangle(points[a],points[b],points[c],false,hit))gap=Math.min(gap,p.clone().sub(hit).dot(n))
        }
        assert.ok(gap>0&&gap<.021,`strap of ${id} clears the shoulder by ${gap} m`)
      }
    }
    if(id===144){
      const points=Array.from({length:form.vertices},(_,i)=>new Vector3().fromArray(form.position,4*i).divideScalar(UNIT))
      // A ray from underneath the shoulder should hit the webbing
      // even with the outside faces culled.
      for(let v=first;v<form.vertices;v+=length){
        const top=v+4*18
        const a=points[top].clone().lerp(points[top+3],.5)
        const b=points[top+4].clone().lerp(points[top+7],.5)
        const middle=a.lerp(b,.5)
        const ray=new Ray(middle.clone().add(new Vector3(0,-.02,0)),new Vector3(0,1,0))
        const hit=new Vector3()
        let closed=false
        for(let j=bare.index.length;j<form.index.length;j+=3){
          const [i,k,l]=form.index.subarray(j,j+3)
          if(i>=v&&i<v+length&&ray.intersectTriangle(points[i],points[k],points[l],true,hit)&&hit.distanceTo(middle)<.005)closed=true
        }
        assert.ok(closed)
        // The collar must not cut across the inner edge at the crest.
        for(const row of [17,18,19]){
          const a=points[v+4*row+1],b=points[v+4*row+2]
          const inside=Math.abs(a.x)<Math.abs(b.x)?a:b
          const up=new Ray(inside,new Vector3(0,1,0))
          for(let j=0;j<bare.index.length;j+=3){
            const [i,k,l]=bare.index.subarray(j,j+3)
            assert.ok(!up.intersectTriangle(points[i],points[k],points[l],false,hit)||hit.y>inside.y+.08)
          }
        }
      }
      // At chest height the outer face of each strap should be a
      // webbing thickness outside the jumper.
      for(let v=first;v<form.vertices;v+=length)for(const row of [12,13,14]){
        const p=points[v+4*row+1].clone().lerp(points[v+4*row+2],.5)
        const ray=new Ray(new Vector3(0,p.y,0),new Vector3(p.x,0,p.z).normalize())
        const hit=new Vector3()
        let radius=0
        for(let j=0;j<bare.index.length;j+=3){
          if(ray.intersectTriangle(points[bare.index[j]],points[bare.index[j+1]],points[bare.index[j+2]],false,hit))
            radius=Math.max(radius,hit.dot(ray.direction))
        }
        const gap=p.dot(ray.direction)-radius
        assert.ok(gap>0&&gap<.019,String(gap))
      }
    }
    for(const phase of [0,Math.PI/2,Math.PI]){
      strike({id,x:0,y:0,z:0,yaw:0,speed:1,pose:'walk',footing:{phase,effort:.5}},look,20,0,b,0,undefined,undefined,form.fit)
      const point=(v:number)=>posedPoint(form,b,v)
      const middle=(v:number)=>point(v+1).lerp(point(v+2),.5)
      const panels=[]
      for(let j=bare.index.length;j<form.index.length;j+=3){
        const [u,v,w]=form.index.subarray(j,j+3)
        if(u<first)panels.push(new Triangle(point(u),point(v),point(w)))
      }
      for(let i=first;i<form.vertices;i+=length){
        for(const v of [i,i+length-4])for(const side of [-1,1]){
          const ray=new Ray(middle(v),new Vector3(0,side,0))
          assert.ok(panels.some(t=>ray.intersectTriangle(t.a,t.b,t.c,false,new Vector3())),`bag ${id}, end ${v}, phase ${phase}`)
        }
        // Under the elbow the strap slopes down towards the bag.
        if(school)assert.ok(middle(i+16).y>middle(i).y+.015)
      }
    }
  }
})

test('schoolchildren swing both hands clear of their coat through the stride',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [108,144]){
    const look=lookOf(id,'summer',{stage:'child',proportions:true})
    look.bag='school'
    const form=sculpt(model,look)!
    assert.equal(look.manner.hands,'pockets')
    for(let i=0;i<12;i++){
      const footing={phase:i*Math.PI/6,effort:.5}
      strike({id,x:0,y:0,z:0,yaw:0,speed:1,pose:'walk',routine:'school',look:[0,0],footing},look,20,0,b,0,undefined,undefined,form.fit)
      for(const side of [-1,1]){
        const bone=limb(side,'fingers')
        let inside=Infinity
        for(let v=0;v<form.vertices;v++)if(form.skin[4*v]===bone)
          inside=Math.min(inside,side*posedPoint(form,b,v).x/look.height)
        assert.ok(inside>.15&&inside<.36,`${id} hand ${side} is ${inside} m from the centre at step ${i}`)
      }
    }
  }
})

test('children have a short nose and larger, lower eyes than the same face when grown',()=>{
  for(const id of [108,144,184,291]){
    const look=lookOf(id,'summer',{stage:'child',proportions:true})
    const measure=(age:number)=>{
      const {position,skin,color}=sculpt(model,{...look,age})!
      let low=Infinity,high=-Infinity,tip=0
      for(let v=0;v<position.length;v+=4){
        const x=position[v]/UNIT/look.head,y=(position[v+1]/UNIT-1.483)/look.head,z=(-position[v+2]/UNIT-.036)/look.head
        if(skin[v]===gazing.eyes){
          low=Math.min(low,y)
          high=Math.max(high,y)
        }
        if(color[v+3]===stuffs.skin&&Math.abs(x)<.005&&y>.073&&y<.098)tip=Math.max(tip,z)
      }
      return {eye:(low+high)/2,size:high-low,tip}
    }
    const young=measure(look.age),adult=measure(30)
    assert.ok(young.eye<adult.eye-.004&&young.size>adult.size*1.08)
    assert.ok(young.tip>.09&&young.tip<.101,`${id} nose reaches ${young.tip} m`)
  }
})

test('folded and resting forearms stay in front of the waistband',()=>{
  for(const pose of ['stand','sit'] as const)for(const id of [96,1486,251]){
    const look=lookOf(id,'summer',{proportions:true})
    look.bag='none'
    const body=sculpt(model,look,pose==='sit')!
    const {index,skin,color}=body,b=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose,look:[.08,0]},look,18.16,0,b,0,undefined,undefined,body.fit)
    // Transform the two straight segments from the spread bind pose.
    // The upper arm hangs near the ribs, the forearm reaches forward.
    for(const side of [-1,1]){
      const down=(part:'upper'|'fore')=>{
        const i=12*limb(side,part)
        const row=(k:number)=>side*Math.sin(SPREAD)*b[i+k]-Math.cos(SPREAD)*b[i+k+1]
        return new Vector3(row(0),row(4),row(8)).normalize()
      }
      const upper=down('upper'),fore=down('fore')
      assert.ok(Math.abs(upper.x)<.4&&upper.y<-.83&&fore.z<-.64,`${id} bows the arms out`)
      assert.ok(upper.angleTo(fore)>1,`${id} has a straight elbow`)
    }
    const points=Array.from({length:body.vertices},(_,i)=>posedPoint(body,b,i))
    const chest:Triangle[]=[],arm=[-1,1].flatMap(s=>[limb(s,'fore'),limb(s,'hand')])
    for(let i=0;i<index.length;i+=3){
      const v=index[i]
      if(color[v*4+3]===stuffs.skin||points[v].z>0)continue
      if([bones.pelvis,bones.waist,bones.torso].some(j=>j===skin[v*4]))
        chest.push(new Triangle(points[v],points[index[i+1]],points[index[i+2]]))
    }
    const ray=new Ray(new Vector3(),new Vector3(0,0,-1)),hit=new Vector3()
    const fingers=[limb(-1,'fingers'),limb(1,'fingers')]
    let overlap=0,gap=Infinity
    for(const [v,p] of points.entries()){
      const folded=pose==='stand'&&fingers.includes(skin[v*4])
      if((!folded&&!arm.includes(skin[v*4]))||Math.abs(p.x)>.165*look.height)continue
      ray.origin.set(p.x,p.y,.3)
      for(const {a,b,c} of chest)if(ray.intersectTriangle(a,b,c,false,hit)){
        if(folded){gap=Math.min(gap,hit.z-p.z);continue}
        assert.ok(hit.z>=p.z-.002,`passenger ${id} arm is inside the shirt`)
        overlap++
      }
    }
    if(pose==='stand')assert.ok(gap>=-.003&&gap<.016,`passenger ${id} finger gap ${gap}`)
    assert.ok(overlap>100,`passenger ${id} overlap ${overlap}`)
  }
})

test('a slim and a broad adult keep a gentle slope at the neck and taper from the elbow to the wrist',()=>{
  for(const id of [488,434]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,skin}=sculpt(model,look)!
    const joint=shoulderOf(look),fore=limb(1,'fore'),upper=limb(1,'upper')
    let base=0,throat=0,width=0,high=0
    const sections=[.22,.265,.355,.518].map(at=>({at,front:1,back:-1}))
    for(let i=0;i<p.length;i+=4){
      const x=p[i]/UNIT,y=p[i+1]/UNIT-hip[1],z=p[i+2]/UNIT
      if(color[i+3]===stuffs.cloth&&x>.1&&y>.37&&y<.5){
        width=Math.max(width,x)
        high=Math.max(high,y)
      }
      if(color[i+3]!==stuffs.skin)continue
      if(Math.abs(x)<.1&&Math.abs(z)<.08){
        if(y>.505&&y<.525)base=Math.max(base,x)
        if(y>.533&&y<.545)throat=Math.max(throat,x)
      }
      if(![skin[i],skin[i+1]].some(b=>b===fore||b===upper))continue
      const down=(x-joint)*Math.sin(SPREAD)+(SHOULDER-y)*Math.cos(SPREAD)
      for(const row of sections)if(Math.abs(down-row.at)<.004){
        row.front=Math.min(row.front,z)
        row.back=Math.max(row.back,z)
      }
    }
    const [arm,bend,muscle,wrist]=sections.map(s=>s.back-s.front)
    // The shoulder extends past the armhole and rises towards the neck.
    assert.ok(width>.21&&width<.235&&high>.46&&high<.475)
    assert.ok(throat>.049&&throat<.066&&base>throat+.009&&base<throat+.02)
    assert.ok(wrist>.05&&bend>.065&&arm>bend+.014&&muscle>bend+.008&&muscle>wrist+.025)
  }
})

test('a change of stripe at the armhole keeps the same surface normal',()=>{
  for(const id of [488,434]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,normal}=sculpt(model,{...look,bag:'none',pattern:'stripes'})!
    const points=new Map<string,number>()
    let shared=0
    for(let i=0;i<p.length;i+=4){
      const x=p[i]/UNIT,y=p[i+1]/UNIT-hip[1]
      if(color[i+3]!==stuffs.cloth||x<.118||y<.245||y>.47)continue
      const key=p.subarray(i,i+3).join(),other=points.get(key)
      if(other===undefined)points.set(key,i)
      else{
        assert.deepEqual(normal.subarray(i,i+3),normal.subarray(other,other+3))
        shared++
      }
    }
    assert.ok(shared>100)
  }
})

test('a short sleeve hangs close around the upper arm and covers its outside',()=>{
  for(const id of [476,57,99,159,237]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,skin}=sculpt(model,{...look,bag:'none'})!
    const joint=shoulderOf(look),upper=limb(1,'upper')
    let front=Infinity,back=-Infinity,hem=0
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.cloth||skin[i]!==upper&&skin[i+1]!==upper)continue
      const x=p[i]/UNIT-joint,y=hip[1]+SHOULDER-p[i+1]/UNIT,z=p[i+2]/UNIT
      const down=x*Math.sin(SPREAD)+y*Math.cos(SPREAD)
      if(down<.127||down>.212)continue
      if(x*Math.cos(SPREAD)-y*Math.sin(SPREAD)>.035)hem=Math.max(hem,down)
      front=Math.min(front,z)
      back=Math.max(back,z)
    }
    assert.ok(hem>.174&&hem<.19)
    assert.ok(back-front>.105&&back-front<.15)
  }
})

test('the arm stays joined to the hem when the hands go behind the back',()=>{
  for(const id of [129,476,57,99,159,237]){
    const {position:p,color,skin}=sculpt(model,lookOf(id,'summer',{proportions:true}))!
    for(const side of [-1,1]){
      const arm=limb(side,'upper'),cloth=new Set<string>(),bare=new Set<string>()
      for(let i=0;i<p.length;i+=4){
        if(skin[i]!==arm&&skin[i+1]!==arm)continue
        const seam=[p[i],p[i+1],p[i+2],skin[i],skin[i+1],skin[i+2]].join()
        if(color[i+3]===stuffs.cloth)cloth.add(seam)
        if(color[i+3]===stuffs.skin)bare.add(seam)
      }
      assert.equal([...bare].filter(v=>cloth.has(v)).length,18,`open sleeve on ${id}, side ${side}`)
    }
  }
})

test('a long lock follows the chest below the collar',()=>{
  const look=lookOf(159,'summer',{proportions:true})
  const {color,position:p}=sculpt(model,look)!
  let front=Infinity
  for(let i=0;i<p.length;i+=4){
    if(color[i+3]===stuffs.hair&&p[i+1]/UNIT<1.46)front=Math.min(front,p[i+2]/UNIT)
  }
  assert.ok(front>-.16&&front<-.09)
})

test('age and stature agree at the crown after shortening the legs',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [67,106,30,5,78,17,63,7,9,83]){
    const look=lookOf(id,'winter',{proportions:true})
    const body=sculpt(model,{...look,hat:'none',hair:'bald',bag:'none'})!
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',look:[0,0]},look,18.16,0,b,0,undefined,undefined,body.fit)
    let top=-Infinity,chin=Infinity
    for(let i=0;i<body.vertices;i++)if(body.skin[4*i]===bones.head&&body.color[4*i+3]===stuffs.skin){
      const y=posedPoint(body,b,i).y
      top=Math.max(top,y);chin=Math.min(chin,y)
    }
    const nominal=lookOf(id,'winter').height*1.76
    assert.ok(Math.abs(top-nominal)<.05,`${id} measured ${top} m, expected ${nominal} m`)
    assert.ok(top/(top-chin)>5.65&&top/(top-chin)<7.3)
  }
})

for(const hz of [15,60])test(`schoolchildren and older walkers take shorter steps without racing at ${hz} Hz`,()=>{
  const cadence=(id:number)=>{
    const look=lookOf(id,'winter',{proportions:true}),speed=1.35
    const actor={id,x:0,y:0,z:0,yaw:0,speed,pose:'walk' as const},gait=gaitOf(id,look,actor)
    const b=new Float32Array(poseSize)
    let start=0,flat=0
    for(let i=0;i<=hz*4;i++){
      const time=i/hz,walked=time*speed
      actor.z=-walked
      gait.follow(actor,{walked,time,speed,run:0,chance:.6})
      if(!i)start=gait.cycle
      const {foot}=strike(actor,look,time,walked,b,0,stepping(gait,0))
      for(const [j,shoe] of gait.feet.entries())if(!shoe.swinging&&Math.abs(shoe.pitch)<.01){
        const sole=new Vector3(0,-.09,0).applyMatrix4(foot[j])
        assert.ok(Math.abs(sole.y)<.005&&Math.abs(sole.z-shoe.z)<.005,`${id} sole at ${sole.y} m`)
        flat++
      }
    }
    assert.ok(flat>hz)
    return (gait.cycle-start)*30
  }
  const adult=cadence(144)
  for(const id of [67,106,5,47,105,390]){
    const steps=cadence(id)
    assert.ok(steps>adult+10&&steps<180,`${id} took ${steps} steps per minute`)
  }
})

test('the children at the stop have shorter legs and narrower shoulders than their companion',()=>{
  const winter=(id:number)=>lookOf(id,'winter',{proportions:true})
  const broad=winter(189),short=winter(356),adult=winter(8449)
  for(let id=1;id<=1000;id++){
    const look=winter(id)
    if(look.age<18)continue
    const stature=look.height*(1.76+.88*(look.legs!-1))
    assert.ok(stature>=1.50&&stature<=1.95)
  }
  assert.ok(broad.girth>1.25&&short.height<.91)
  assert.ok(shoulderOf(broad)-shoulderOf(short)>.025)
  assert.ok(winter(390).manner.stoop>.22)
  for(const id of [-16898,-16899]){
    const child=winter(id),form=sculpt(model,child)
    assert.ok(form?.fit&&child.age<12&&child.head>1.25)
    assert.ok(child.legs!<adult.legs!-.12&&shoulderOf(child)<shoulderOf(adult))
    const b=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand'},child,20,0,b,0,undefined,undefined,form.fit)
    for(const side of [-1,1]){
      const thigh=limb(side,'thigh')*12
      const length=Math.hypot(b[thigh+1],b[thigh+5],b[thigh+9])
      assert.ok(Math.abs(length-child.legs!*child.height)<.00001)
      let sole=Infinity
      for(let v=0;v<form.vertices;v++)if(form.skin[4*v]===limb(side,'foot')){
        sole=Math.min(sole,posedPoint(form,b,v).y)
      }
      assert.ok(Math.abs(sole)<.001)
    }
  }
})

test('the underside of a turning scarf fringe has no open tips',()=>{
  const scarf=model.get('scarf')!
  const start=scarf.groups.find(g=>g.name==='fringe')!.start
  const edges=new Map<number,number>()
  for(let i=0;i<scarf.triangles.length;i+=3){
    const tri=scarf.triangles.subarray(i,i+3)
    if(tri[0]<start)continue
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3]
      const key=Math.min(a,b)*scarf.ordinals.length+Math.max(a,b)
      edges.set(key,(edges.get(key)??0)+1)
    }
  }
  assert.ok(edges.size>0)
  for(const [key,count] of edges){
    const a=Math.floor(key/scarf.ordinals.length),b=key%scarf.ordinals.length
    // Only the roots woven into the hem may be open.
    if(Math.min(scarf.rest[3*a+1],scarf.rest[3*b+1])<1113*16)assert.equal(count,2)
  }
})

test('the jaw, cheek and chin distinguish four outlines on the same adult',()=>{
  const look=lookOf(52,'summer',{proportions:true})
  const skin=model.get('head')!.groups[1].start
  function outline(width:number,jaw:number){
    const {position}=sculpt(model,{...look,beard:'none',face:{...look.face,width,jaw}})!
    let lower=0,cheek=0,chin=Infinity
    for(let i=0;i<skin*4;i+=4){
      const y=(position[i+1]/UNIT-headPivot[1])*1000/look.head
      const span=2000*Math.abs(position[i])/UNIT/look.head
      chin=Math.min(chin,y)
      if(Math.abs(y-43)<5.5)lower=Math.max(lower,span)
      if(Math.abs(y-76)<5.5)cheek=Math.max(cheek,span)
    }
    return {lower,cheek,chin}
  }
  const square=outline(1.025,1.03),round=outline(1.025,.97),long=outline(.975,1.03),tapered=outline(.975,.97)
  assert.ok(square.lower>round.lower+8)
  assert.ok(round.chin>long.chin+7&&round.cheek>long.cheek+10)
  assert.ok(tapered.cheek-tapered.lower>long.cheek-long.lower+7)
})

test('a broad nose tip rolls into the wings on both sides of the bridge',()=>{
  for(const id of [96,1486,251,108,184,43,308,37,113]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p}=sculpt(model,look)!
    const depth=(x:number,y:number)=>-p[landmark(x,y)+2]/UNIT/look.head
    const tip=depth(0,80)
    for(const side of [-1,1]){
      const rim=depth(7*side,80),wing=depth(14*side,76)
      assert.ok(tip-rim<.0055&&tip>wing,`${id} tip and rim`)
      assert.ok(wing>depth(7*side,76)+.003,`${id} nostril`)
      assert.ok(tip-depth(3.5*side,95)<.009,`${id} bridge`)
    }
  }
})

test('in profile an older face has a heavier lid, lower cheek and lobe, longer nose and finer lips',()=>{
  const look=lookOf(170,'winter',{proportions:true})
  const {groups,ordinals}=model.get('head')!
  const eye=groups.find(g=>g.name==='eye -1')!.start
  const lid=4*ordinals.findIndex((v,i)=>i>=eye&&v===40)
  const ear=groups.find(g=>g.name==='ear -1')!.start
  const end=groups.find(g=>g.name==='ear 1')!.start
  function profile(age:number){
    const {position:p}=sculpt(model,{...look,age,head:1,beard:'none'})!
    const mm=1000/UNIT
    let lobe=Infinity
    for(let i=ear;i<end;i++)lobe=Math.min(lobe,p[i*4+1]*mm)
    return {lobe,lid:p[lid+1]*mm,nose:-p[landmark(0,80)+2]*mm,cheek:p[landmark(43,34)+1]*mm,
      lips:(p[landmark(0,52)+1]-p[landmark(0,44)+1])*mm}
  }
  const young=profile(20),old=profile(85)
  assert.ok(old.lobe<young.lobe-4&&old.lid<young.lid-1.6)
  assert.ok(old.nose>young.nose+3&&old.cheek<young.cheek-5)
  assert.ok(old.lips<young.lips*.7)
})

test('the resting mouth follows the two bends of the upper lip without stretching across the cheeks',()=>{
  const look=lookOf(37,'summer',{proportions:true})
  const {position:p}=sculpt(model,look)!
  const span=(p[landmark(24,47.5)]-p[landmark(-24,47.5)])/UNIT/look.head
  assert.ok(span>.05&&span<.058)
  const crease=p[landmark(0,47)+2]
  for(const height of [44,49]){
    const relief=(crease-p[landmark(0,height)+2])/UNIT/look.head
    assert.ok(relief>.002&&relief<.004)
  }
  const middle=p[landmark(0,47.5)+1]
  for(const side of [-1,1]){
    const rise=(p[landmark(7*side,47.5)+1]-middle)/UNIT
    assert.ok(rise>.0001&&rise<.0012)
  }
})

test('the lips can widen and fill out independently, with both corners at rest',()=>{
  const look=lookOf(184,'winter',{proportions:true})
  const left=landmark(-22,48),right=landmark(22,48),centre=landmark(0,47.5)
  const top=landmark(0,53),bottom=landmark(0,43)
  // The lips and cheek stay close to the surrounding complexion.
  for(const id of [10,14,207]){
    const tone=lookOf(id,'summer').skin
    const {color}=sculpt(model,{...look,skin:tone,beard:'none'})!
    const red=(tone>>16)/255,base=((red+.055)/1.055)**1.2*255
    for(const v of [top,bottom,landmark(43,78)])assert.ok(color[v]<base*1.1,`red ${color[v]} on ${base}`)
  }
  const measure=(mouth:number,lips:number)=>{
    const face={...look.face,mouth,lips,smile:-.9}
    const {position:p}=sculpt(model,{...look,face})!
    assert.ok(Math.abs(p[left+1]-p[right+1])/UNIT<.001)
    assert.ok(p[right+1]>=p[centre+1]&&(p[right+1]-p[centre+1])/UNIT<.002)
    return {width:(p[right]-p[left])/UNIT,height:(p[top+1]-p[bottom+1])/UNIT}
  }
  const narrow=measure(.86,.7),wide=measure(1.16,.7),full=measure(.86,1.35)
  assert.ok(wide.width-narrow.width>.009)
  assert.ok(full.height-narrow.height>.004)
  assert.equal(full.width,narrow.width)
})

test('a full beard follows the jaw up towards each ear and keeps a darker root than blond hair',()=>{
  const skin=model.get('head')!.groups[1].start
  for(const id of [319,53,38]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color}=sculpt(model,look)!
    let chin=Infinity,left=Infinity,right=Infinity
    for(let i=0;i<skin*4;i+=4){
      if(p[i+2]/UNIT>headPivot[2]-.032*look.head)continue
      const x=p[i]/UNIT/look.head,y=p[i+1]/UNIT/look.head
      if(Math.abs(x)<.015)chin=Math.min(chin,y)
      if(x<-.052)left=Math.min(left,y)
      if(x>.052)right=Math.min(right,y)
    }
    assert.ok(Math.min(left,right)>chin+.012)
    if(id===53){
      const root=landmark(0,20)
      assert.ok(color[root]<255*Math.sqrt(ink(look.hairBase)[0]))
      assert.ok(color[root+2]>.7*color[root])
    }
  }
})

test('the crease beside an older mouth is shallow and the receding hairline thins at the temples',()=>{
  for(const id of [43,310,319]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,grain}=sculpt(model,look)!
    const depth=(x:number)=>p[landmark(x,61)+2]/UNIT/look.head
    assert.ok(Math.abs(depth(19)-depth(29))<.004)
    if(look.hat!=='none')continue
    let fine=0
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.hair||p[i+2]/UNIT>headPivot[2]-.025)continue
      if(p[i+1]/UNIT>headPivot[1]+.173&&grain[i/2+1]>.6)fine++
    }
    assert.ok(fine>10)
  }
})

test('the stand of a buttoned shirt clears the throat on a broad and a narrow neck',()=>{
  for(const id of [291,57,43]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,index,color,skin}=sculpt(model,{...look,top:'shirt',bag:'none'})!
    const point=(i:number)=>new Vector3(p[4*i]/UNIT,p[4*i+1]/UNIT,p[4*i+2]/UNIT)
    for(const y of [1.445,1.46,1.47]){
      const ray=new Ray(new Vector3(0,y,-1),new Vector3(0,0,1)),hit=new Vector3()
      let shirt=Infinity,throat=Infinity
      for(let i=0;i<index.length;i+=3){
        const a=index[i],b=index[i+1],c=index[i+2]
        if(!ray.intersectTriangle(point(a),point(b),point(c),false,hit))continue
        if(color[a*4+3]===stuffs.cloth)shirt=Math.min(shirt,hit.z)
        if(color[a*4+3]===stuffs.skin&&skin[a*4]!==bones.head)throat=Math.min(throat,hit.z)
      }
      assert.ok(throat-shirt>.002&&throat-shirt<.035)
    }
  }
})

test('grey hair thins along the forehead and falls in separate strands below the chin',()=>{
  const look=lookOf(319,'summer',{proportions:true})
  const {position:p,color,grain}=sculpt(model,look)!
  let peak=0,chin=0
  for(let i=0;i<p.length;i+=4){
    if(color[i+3]!==stuffs.hair||p[i+2]/UNIT>headPivot[2]-.043*look.head)continue
    const x=Math.abs(p[i])/UNIT/look.head,y=(p[i+1]/UNIT-headPivot[1])/look.head
    if(x<.039&&y>.183&&grain[i/2+1]>.75)peak++
    if(y<0&&grain[i/2+1]>.5)chin++
  }
  assert.ok(peak>50&&chin>25)
})

test('a beard thins to stubble and grows down from the moving jaw',()=>{
  const look=lookOf(285055094,'summer',{proportions:true})
  const hair=(beard:'none'|'stubble'|'full')=>{
    const {index,position,color,grain}=sculpt(model,{...look,hair:'buzz',hat:'none',beard})!
    let tufts=0,length=0,edge=0
    for(let i=0;i<index.length;i+=3){
      const a=index[i]*4,b=index[i+1]*4,c=index[i+2]*4
      if(position[a+1]/UNIT>headPivot[1]+.085||position[a+2]/UNIT>headPivot[2]-.02)continue
      if(color[a+3]===stuffs.skin&&grain[a/2]>.01&&grain[a/2]<.06)edge++
      if(color[a+3]!==stuffs.hair)continue
      const drop=((position[a+1]+position[b+1])/2-position[c+1])/UNIT
      assert.ok(drop>0&&drop<.012)
      length+=drop
      tufts++
    }
    return {tufts,edge,mean:length/tufts}
  }
  const bare=hair('none'),stubble=hair('stubble'),full=hair('full')
  assert.equal(bare.tufts,0)
  assert.ok(full.edge>10&&stubble.tufts>30&&full.tufts>90)
  assert.ok(full.mean>2*stubble.mean)
  assert.ok(stubble.tufts<90&&full.tufts<220)
})

test('short sides fade above the ear and stay close to the back of the head',()=>{
  for(const id of [108,43,96,37]){
    const look=lookOf(id,'summer',{proportions:true})
    const {position:p,color,grain}=sculpt(model,look)!
    let depth=0,fading=0
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.hair)continue
      const y=(p[i+1]/UNIT-headPivot[1])/look.head,z=(p[i+2]/UNIT-headPivot[2])/look.head
      if(y>.115&&y<.19)depth=Math.max(depth,z)
      if(y>.115&&y<.155&&z>-.025&&grain[i/2+1]>.34)fading++
    }
    assert.ok(depth<.09&&depth>.082,`back of ${id} reaches ${depth}`)
    assert.ok(fading>8,`only ${fading} fine roots on ${id}`)
  }
})

test('three short cuts follow the skull down to the nape and differ over the forehead',()=>{
  const look=lookOf(108,'summer',{proportions:true})
  const tops:number[]=[]
  for(const hair of ['buzz','side','undercut'] as const){
    const {position,index,color,vertices}=sculpt(model,{...look,hair,hat:'none'})!
    const points=Array.from({length:vertices},(_,i)=>new Vector3().fromArray(position,4*i)
      .divideScalar(UNIT).sub(new Vector3(...headPivot)).multiplyScalar(1000/look.head))
    // Measure both surfaces on the same ray. A maximum over a band
    // of heights can compare the hair to a lower part of the skull.
    const hit=new Vector3()
    const section=(y:number,x:number,z:number)=>{
      const ray=new Ray(new Vector3(0,y,0),new Vector3(x,0,z))
      let skull=0,cut=0
      for(let i=0;i<index.length;i+=3){
        const a=index[i],material=color[4*a+3]
        if(material!==stuffs.hair&&material!==stuffs.skin)continue
        if(!ray.intersectTriangle(points[a],points[index[i+1]],points[index[i+2]],false,hit))continue
        const reach=hit.dot(ray.direction)
        if(material===stuffs.hair)cut=Math.max(cut,reach)
        else skull=Math.max(skull,reach)
      }
      return {cut,gap:cut-skull}
    }
    const back=[75,95,115,135,155,175,195,205].map(y=>section(y,0,1))
    assert.ok(back[0].cut>43&&back[0].cut<58)
    for(let i=1;i<=4;i++)assert.ok(back[i].cut>back[i-1].cut)
    for(let i=5;i<back.length;i++)assert.ok(back[i].cut<back[i-1].cut)
    const sides=[-1,1].flatMap(x=>[155,175,195].map(y=>section(y,x,0)))
    for(const {gap} of [...back.slice(2),...sides])assert.ok(gap>2&&gap<15,`${hair} gap ${gap} mm`)
    tops.push(Math.max(...points.map((p,i)=>p.z<-10&&color[i*4+3]===stuffs.hair?p.y:0)))
  }
  assert.ok(tops[0]+8<tops[1]&&tops[1]+4<tops[2],String(tops))
})

test('a smile widens the mouth and carries both cheeks up with it',()=>{
  const id=476,look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
  const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id,pose:'stand',look:[0,0]}
  const b=new Float32Array(poseSize)
  const sample=(smile:number)=>{
    const face={...look.face,smile,lids:.7}
    const local=strike(actor,{...look,face},18.16,0,b,0,undefined,undefined,form.fit).head.clone().invert()
    const point=(x:number,y:number)=>posedPoint(form,b,landmark(x,y)/4).applyMatrix4(local)
    return {width:point(22,48).x-point(-22,48).x,left:point(-43,78).y,right:point(43,78).y,tip:point(0,80).y}
  }
  const rest=sample(0),happy=sample(.92)
  assert.ok(happy.width>rest.width+.001)
  assert.ok(happy.left>rest.left+.0008&&happy.right>rest.right+.0008)
  assert.ok(Math.abs(happy.tip-rest.tip)<.0005)
})

test('a smile softens the eyelids and fades when the passenger concentrates',()=>{
  const id=184,look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
  const b=new Float32Array(poseSize)
  const lid=form.skin.findIndex((v,i)=>i%4===1&&v===gazing.lids&&form.skin[i+1]>63000)
  const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id,pose:'stand',look:[0,0]}
  const sample=(smile:number,lids:number,cold=0)=>{
    const face={...look.face,smile,lids}
    const {head}=strike(actor,{...look,age:33,face},18.16,0,b,0,undefined,{cold,wet:0,umbrella:0},form.fit)
    const local=head.clone().invert()
    return [(lid-1)/4,landmark(22,48)/4,landmark(0,20)/4].map(i=>posedPoint(form,b,i).applyMatrix4(local).y)
  }
  const still=sample(0,.7),smile=sample(.92,.7),tired=sample(0,.05),cold=sample(.92,.7,1)
  assert.ok(smile[1]>still[1]+.001&&smile[0]<still[0])
  assert.ok(tired[0]<still[0]&&tired[1]<still[1])
  assert.ok(cold[1]<smile[1]&&cold[0]<smile[0])
  for(const other of [smile,tired,cold])assert.ok(Math.abs(other[2]-still[2])<.0001)
})

test('fewer than one passenger in five has a straight fringe',()=>{
  const cuts=Array.from({length:800},(_,i)=>lookOf(i*3529+1,'summer',{proportions:true}).hair)
  assert.ok(cuts.filter(c=>c==='fringe').length<=cuts.length/5)
  for(const cut of ['long','waves','bun','ponytail'] as const)assert.ok(cuts.includes(cut))
})

test('a full beard fits on the close page with glasses, hat, coat and backpack',()=>{
  const look=lookOf(144,'winter',{proportions:true})
  const body=sculpt(model,{...look,top:'coat',second:1,beard:'full',bag:'backpack',hat:'pompom',glasses:'square'})
  assert.ok(body?.fit)
  assert.ok(body.vertices<=rooms[2].vertices&&body.index.length<=rooms[2].faces*3)
  assert.ok(body.index.every(v=>v<body.vertices))
})

for(const hz of [15,60])test(`at ${hz} Hz a planted foot stays above the threshold in both directions`,()=>{
  const deck=(z:number)=>.16*(1-ramp(z))
  for(const direction of [1,-1])for(const id of [108,144,184,291,308,390,4801]){
    const look=lookOf(id,'winter',{proportions:true}),speed=1.3
    const p={id,x:0,y:0,z:0,yaw:direction>0?0:Math.PI,speed}
    const gait=gaitOf(id,look,p)
    let samples=0
    for(let i=0;i<3.6*hz;i++){
      const time=i/hz,walked=time*speed
      p.z=1.285+direction*(2.34-walked)
      p.y=deck(p.z)
      const sill=p.z>.74&&p.z<1.86?{out:p.z,drop:-.16,dx:0,dz:direction}:undefined
      gait.follow(p,{walked,time,speed,run:0,chance:(id>>>3)%16/16,floor:doorFloor({...p,sill})})
      for(const f of gait.feet){
        if(f.swinging||Math.abs(f.pitch)>.05||Math.abs(f.z-1.285)>.75)continue
        samples++
        assert.ok(f.y>=deck(f.z)-.002)
        if(f.z<1.16||f.z>1.55)assert.ok(f.y<deck(f.z)+.01)
      }
    }
    assert.ok(samples>2)
  }
})

test('one foot stays planted as a passenger steps back, pauses and comes forward again',()=>{
  const id=144,look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)!
  const bones=new Float32Array(poseSize)
  const feet=(stepBack:number)=>strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',stepBack,watch:{x:40,y:2,z:0}},
    look,3,0,bones,0,undefined,undefined,form.fit).foot.map(f=>new Vector3().setFromMatrixPosition(f))
  const start=feet(0),end=feet(1)
  for(const i of [0,1])assert.ok(Math.abs((end[i].z-start[i].z)/look.height-.16)<.001)
  for(let i=1;i<=120;i++){
    const pose=feet(1-Math.abs(1-i/60))
    assert.ok(pose.some((p,j)=>Math.min(p.distanceTo(start[j]),p.distanceTo(end[j]))<.001))
  }
})

test('a phone call keeps the handset by the ear as another tram passes the stop',()=>{
  const id=510101,look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
  const out=new Float32Array(poseSize)
  for(const turn of [-1.2,1.2]){
    const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0},heed:[turn,0,1]}
    const {head,phone}=strike(actor,look,22.36,0,out,0,undefined,undefined,form.fit)
    assert.ok(phone)
    assert.ok(Math.abs(new Vector3(0,0,-1).transformDirection(head).x)<.35)
    assert.ok(Math.abs(phone.elements[12])>.07)
  }
})

test('a caller keeps the screen against the ear and the elbow in front of the chest',()=>{
  const out=new Float32Array(poseSize)
  for(const [id,side] of [[96,-1],[510101,-1],[60,1]]){
    const look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
    const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0}}
    for(const fit of [form.fit,undefined])for(const time of [0,4,8,13,18.16,22,25,30,37,48,60]){
      const {head,phone,fore}=strike(actor,look,time,0,out,0,undefined,undefined,fit)
      assert.ok(phone)
      const elbow=new Vector3().setFromMatrixPosition(fore[side<0?0:1])
      assert.ok(side*elbow.x<.32&&elbow.z<head.elements[14]-.10&&elbow.y<head.elements[13]-.12)
      const local=phone.clone().premultiply(head.clone().invert())
      const screen=new Vector3(0,.033,.005).applyMatrix4(local)
      assert.ok(-side*new Vector3(0,0,1).transformDirection(local).x>.95)
      assert.ok(side*screen.x>.075&&side*screen.x<.105&&Math.abs(screen.z)<.04&&Math.abs(screen.y-.10)<.035)
    }
  }
})

test('waiting neighbours share a conversation only within earshot at the same stop',()=>{
  const level=levels.indexOf(initialLevel),compact=smallCrowd()
  startGraphics(5)
  setSmallCrowd(false)
  const life=createLife()
  try{
    const watch={x:-25,y:2,z:0},eye={x:0,y:1.55,z:-7}
    const turns=(distance:number,same:boolean,reverse=false)=>{
      const face=[0,0]
      const people:StreetPerson[]=[390,164].map((id,i)=>({
        id,x:i*distance,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:same||!i?watch:{x:25,y:2,z:0},
        worn:head=>{face[i]=new Vector3(0,0,-1).transformDirection(head).x}
      }))
      life.update({time:18.16,people:reverse?people.reverse():people,eye})
      return face[0]-face[1]
    }
    assert.ok(turns(1.2,true)>1.5)
    assert.ok(turns(1.2,true,true)>1.5)
    assert.ok(turns(1.2,false)<1)
    assert.ok(turns(3,true)<1)
  }finally{
    life.dispose()
    startGraphics(level)
    setSmallCrowd(compact)
  }
})

test('waiting neighbours turn towards one another without shuffling their feet',()=>{
  const b=new Float32Array(poseSize)
  for(const [id,side] of [[390,1],[164,-1]]){
    const look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
    for(const fit of [form.fit,undefined]){
      const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:-25,y:2,z:0},mate:{x:side*1.1,y:0,z:0}}
      const facing=(time:number)=>{
        const {head,torso,pelvis,foot}=strike(actor,look,time,0,b,0,undefined,undefined,fit)
        const [face,chest,hips]=[head,torso,pelvis].map(m=>side*new Vector3(0,0,-1).transformDirection(m).x)
        return {face,chest,hips,feet:foot.map(m=>m.elements.slice())}
      }
      const a=facing(18.16)
      assert.ok(a.face>.75&&a.chest>.3&&a.hips>.08)
      assert.deepEqual(facing(26).feet,a.feet)
    }
  }
})

test('a waiting passenger turns only the lifted shoe towards the tram, unless busy talking',()=>{
  const id=144,look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)!
  const out=new Float32Array(poseSize)
  for(const side of [-1,1]){
    const facing=(stepBack:number,talks=0)=>{
      const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand' as const,stepBack,watch:{x:40*side,y:2,z:0},talks,
        heed:[-side,0,1] as const,shoulders:-side*.46}
      const {head,torso,foot}=strike(actor,look,3,0,out,0,undefined,undefined,form.fit)
      const [leading,other]=side<0?foot:[foot[1],foot[0]]
      const [face,chest,toe,heel]=[head,torso,leading,other].map(m=>new Vector3(0,0,-1).transformDirection(m).x)
      return {face,chest,toe,heel,y:leading.elements[13]}
    }
    const start=facing(0),end=facing(1)
    assert.ok(side*end.face>.7&&side*end.chest>.32)
    assert.ok(side*(end.toe-start.toe)>.24)
    assert.equal(end.heel,start.heel)
    assert.deepEqual(facing(1,1),facing(0,1))
    assert.ok(Math.abs(facing(1,1).chest)<.1)
    let pivoted=false
    for(let i=0;i<60;i++){
      const now=facing(i/60)
      assert.equal(now.heel,start.heel)
      if(Math.abs(now.toe-start.toe)>.04&&Math.abs(now.toe-end.toe)>.04){
        assert.ok(now.y>start.y+.01)
        pivoted=true
      }
    }
    assert.ok(pivoted)
  }
})

test('neighbours on a double seat turn towards each other and then face ahead',()=>{
  const out=new Float32Array(poseSize)
  for(const [id,other,side] of [[108,144,1],[144,108,-1]]){
    const look=lookOf(id,'winter',{proportions:true}),body=sculpt(model,look,true)!
    const facing=(time:number)=>{
      const pose=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,beside:{id:other,side}},
        look,time,0,out,0,undefined,undefined,body.fit)
      return new Vector3(0,0,-1).transformDirection(pose.head).x
    }
    assert.ok(side*facing(21)>.64)
    assert.ok(Math.abs(facing(29))<.4)
  }
})

test('a seated passenger nods off with closed eyes, then wakes up',()=>{
  const id=62,look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look,true)!
  const out=new Float32Array(poseSize)
  const head=(time:number)=>{
    const pose=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,drowsy:true},look,time,0,out,0,undefined,undefined,form.fit)
    const drop=new Vector3(0,0,-1).transformDirection(pose.head).y
    // Compare the same pivot in the skull and in the moving lids.
    const pivot=new Vector3(0,1.483,-.036)
    const at=(joint:number)=>new Vector3(...[0,4,8].map(i=>{
      const k=12*joint+i
      return pivot.x*out[k]+pivot.y*out[k+1]+pivot.z*out[k+2]+out[k+3]
    }))
    return {drop,lids:at(gazing.lids).distanceTo(at(bones.head))}
  }
  const asleep=head(24),awake=head(32)
  assert.ok(asleep.drop<awake.drop-.3)
  assert.ok(asleep.lids>.01&&awake.lids<.002)
})

test('the bare forearm shares the whole wrist with the hand on a backpack strap',()=>{
  const look=lookOf(29,'summer',{proportions:true})
  const body=sculpt(model,look)!,hands=model.get('hands')!
  assert.ok(body.fit?.strap)
  const thumb=body.skin.findIndex((v,i)=>i%4===1&&v===limb(-1,'thumb'))>>2
  const start=thumb-hands.groups.find(g=>g.name==='thumb -1')!.start
  for(const side of [-1,1]){
    const first=start+hands.groups.find(g=>g.name==='palm '+side)!.start
    const seam=new Set<number>()
    for(let i=0;i<body.index.length;i+=3){
      const tri=body.index.subarray(i,i+3)
      if(!tri.some(j=>j>=start+hands.rest.length/3))continue
      const ring=tri.filter(j=>j>=first&&j<first+8)
      if(ring.length===2)seam.add((ring[1]-ring[0]+8)%8===1?ring[0]:ring[1])
    }
    assert.equal(seam.size,8)
  }
})

test('the cup stays level as the rider sways and turns',()=>{
  const id=113,look=lookOf(id,'summer',{proportions:true}),b=new Float32Array(poseSize)
  const body=sculpt(model,{...look,cup:true},true)!
  const cup:number[]=[]
  for(let i=0;i<body.vertices;i++){
    if(body.skin[4*i]===limb(1,'hand')&&body.color[4*i+3]===stuffs.shell)cup.push(i)
  }
  assert.ok(cup.length>0)
  for(const bank of [-.08,0,.08]){
    strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,bank},
      {...look,cup:true},18+bank,0,b,0,undefined,undefined,body.fit)
    const heights=cup.map(i=>posedPoint(body,b,i).y)
    const top=Math.max(...heights)
    assert.ok(top-Math.min(...heights)>.09)
    const rim=cup.filter((_,i)=>top-heights[i]<.00025)
    assert.ok(rim.length>=16)
    assert.ok(rim.every(i=>body.color[4*i]<120),'dark lid under the saloon lights')
  }
})

test('a seated passenger leans to the window only when the glass is beside them',()=>{
  const id=390,look=lookOf(id,'summer',{proportions:true}),b=new Float32Array(poseSize)
  const {fit}=sculpt(model,look,true)!
  function lean(windowGap:number,reads:boolean){
    const {head,torso}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:1,windowGap,reads},
      look,5.1,0,b,0,undefined,undefined,fit)
    return head.elements[12]-torso.elements[12]
  }
  assert.ok(lean(.24,false)-lean(.65,false)>.015)
  assert.ok(Math.abs(lean(.24,true)-lean(.65,true))<.001)
})

test('the fingers support the case and only the thumb reaches the display through a scroll',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [476,184,108,390]){
    const look=lookOf(id,'summer',{proportions:true,stage:id===108?'child':undefined})
    const body=sculpt(model,look)!
    const digits:number[]=[],thumb:number[]=[],eyes:number[]=[]
    for(let i=0;i<body.vertices;i++){
      const a=body.skin[i*4],c=body.skin[i*4+1]
      if(a===gazing.eyes)eyes.push(i)
      if(c===limb(1,'thumb'))thumb.push(i)
      else if(c===limb(1,'fingers')||a===limb(1,'fingers')||a===limb(1,'tips'))digits.push(i)
    }
    for(const pose of ['stand','sit'] as const){
      const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose,reads:true}
      let low=Infinity,high=-Infinity
      for(let i=0;i<=60;i++){
        const {phone,torso}=strike(actor,look,i/20,0,b,0,undefined,undefined,body.fit)
        assert.ok(phone)
        const eye=eyes.reduce((p,v)=>p.add(posedPoint(body,b,v)),new Vector3()).divideScalar(eyes.length)
        const screen=new Vector3(0,.033,.005).applyMatrix4(phone)
        const distance=eye.distanceTo(screen)
        assert.ok(distance>=.30&&distance<=.35)
        assert.ok(Math.abs(torso.elements[9])<.03)
        const inverse=phone.clone().invert()
        const onCase=(v:number[])=>v.map(j=>posedPoint(body,b,j).applyMatrix4(inverse))
          .filter(p=>Math.abs(p.x)<.0365&&Math.abs(p.y-.033)<.0695)
        // The case is 9 mm thick. Allow the pads to compress a little.
        const back=Math.max(...onCase(digits).map(p=>p.z))
        const front=Math.min(...onCase(thumb).map(p=>p.z))
        assert.ok(back<-.0025&&back>-.007)
        assert.ok(front>.0035&&front<.008)
        const tip=posedPoint(body,b,thumb.at(-1)!).applyMatrix4(inverse)
        low=Math.min(low,tip.x);high=Math.max(high,tip.x)
      }
      assert.ok(high-low>.004)
    }
  }
})

test('waiting readers use either hand and keep it across the close-up boundary',()=>{
  const b=new Float32Array(poseSize),sides=new Set<number>(),drops:number[]=[]
  for(const id of [108,308,291,184,144,4801,390,164,43,33,96,113]){
    const look=lookOf(id,'summer',{proportions:true}),body=sculpt(model,look)!
    const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand' as const,watch:{x:-25,y:2,z:0},reads:true}
    const hands=[body.fit,undefined].map(fit=>{
      const {phone,head,fore}=strike(actor,look,18.16,0,b,0,undefined,undefined,fit)
      assert.ok(phone)
      const screen=new Vector3(0,.033,.005).applyMatrix4(phone)
      const eye=new Vector3(0,.1,-.076).applyMatrix4(head)
      const [left,right]=fore.map(m=>new Vector3(0,-FORE,0).applyMatrix4(m).distanceTo(screen))
      assert.ok(Math.min(left,right)<.16&&Math.max(left,right)>.25)
      assert.ok(screen.distanceTo(eye)>.27&&screen.distanceTo(eye)<.43)
      assert.ok(new Vector3(0,0,1).transformDirection(phone).dot(eye.clone().sub(screen).normalize())>.88)
      if(fit)drops.push(eye.y-screen.y)
      return Math.sign(left-right)
    })
    assert.equal(hands[0],hands[1])
    sides.add(hands[0])
  }
  assert.equal(sides.size,2)
  assert.ok(Math.max(...drops)-Math.min(...drops)>.10)
})

test('an approaching tram draws the gaze and the reader lowers the phone without dropping it',()=>{
  const id=184,look=lookOf(id,'winter',{proportions:true}),fit=sculpt(model,look)!.fit
  const b=new Float32Array(poseSize)
  const height=(share:number)=>{
    const at=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',reads:true,heed:[.82,0,share]},look,3,0,b,0,undefined,undefined,fit)
    assert.ok(at.phone)
    return at.phone.elements[13]
  }
  assert.ok(height(0)>height(1)+.08)
})

test('season changes the clothes but keeps the close face, build and page',()=>{
  const head=model.get('head')!.ordinals.length*4
  const summer=new Set<string>()
  for(const id of [108,308,291,184,144,4801,390,164,6,71,216]){
    const winter=lookOf(id,'winter',{proportions:true})
    const face=sculpt(model,winter)!.position.subarray(0,head)
    for(const season of ['spring','summer','autumn']){
      const look=lookOf(id,season,{proportions:true})
      if(season==='summer')for(const item of [look.top,look.bottom,look.hat])summer.add(item)
      assert.deepEqual([look.height,look.legs,look.shoulders],[winter.height,winter.legs,winter.shoulders])
      for(const seated of [false,true]){
        const body=sculpt(model,look,seated)
        assert.ok(body?.fit)
        assert.deepEqual(body.position.subarray(0,head),face)
        assert.ok(body.vertices<=rooms[2].vertices&&body.index.length<=rooms[2].faces*3)
        assert.ok(body.index.every(v=>v<body.vertices))
        // Skin on the arm should reach from the hem to the wrist.
        if(look.bare)for(const side of [-1,1]){
          let arm=0
          for(let i=0;i<body.skin.length;i+=4){
            if(body.color[i+3]===stuffs.skin&&body.skin[i]===limb(side,'fore'))arm++
          }
          assert.ok(arm>12)
        }
      }
    }
  }
  for(const item of ['cap','sunhat','tee','shorts','shirt','dress','midi','hoodie'])assert.ok(summer.has(item))
})

test('the nape has a shallow groove between the muscles and shade under the skull',()=>{
  for(const id of [96,64798,184]){ // tee, shirt, jacket
    const {position:p,color,skin}=sculpt(model,lookOf(id,'summer',{proportions:true}))!
    const section:number[]=[],top:number[]=[]
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]!==stuffs.skin||skin[i]!==bones.neck&&skin[i+1]!==bones.neck)continue
      const y=p[i+1]/UNIT
      if(p[i+2]/UNIT<.012||p[i]<0||p[i]/UNIT>.036)continue
      if(Math.abs(y-1.482)<.005)section.push(i)
      if(y>1.5&&y<1.53)top.push(color[i+1])
    }
    const byWidth=section.sort((a,b)=>Math.abs(p[a])-Math.abs(p[b]))
    const centre=byWidth[0],ridge=byWidth.at(-1)!
    assert.ok(section.length>=2&&top.length>0,`nape on ${id}: ${section.length} and ${top.length}`)
    // Measure the relief against a round neck of about 46 mm radius.
    const depth=(i:number)=>Math.sqrt((.046*UNIT)**2-p[i]**2)
    const round=depth(centre)-depth(ridge)
    assert.ok(p[centre+2]-p[ridge+2]<round-.001*UNIT,`round nape on ${id}`)
    assert.ok(color[centre+1]<color[ridge+1]&&Math.max(...top)<color[ridge+1])
  }
})

test('the throat and the skin above a round collar face the sun together',()=>{
  const look=lookOf(57,'summer',{proportions:true})
  const {color,normal,position}=sculpt(model,look)!
  const neck:number[]=[]
  for(let i=0;i<position.length;i+=4){
    const x=position[i]/UNIT,y=position[i+1]/UNIT,z=position[i+2]/UNIT
    if(Math.abs(x)>.005||z>-.03)continue
    if(color[i+3]===stuffs.skin&&y>1.41&&y<1.48)neck.push(normal[i+1])
  }
  // Facing the same way at the chest and throat matters more than
  // painting the join dark. The previous flare changed the slope by .34.
  assert.ok(neck.length>=4&&Math.max(...neck)-Math.min(...neck)<.1*127)
})

test('the nape rises from the back of a T-shirt when the head settles and turns',()=>{
  const pose=new Float32Array(poseSize)
  for(const id of [96,1486,488,434]){
    const look=lookOf(id,'summer',{proportions:true})
    const form=sculpt(model,look)!,{position:p,color}=form
    const nape:number[]=[]
    for(let i=0;i<p.length;i+=4){
      if(color[i+3]===stuffs.skin&&Math.abs(p[i])/UNIT<.003&&p[i+2]/UNIT>.035&&p[i+1]/UNIT>1.45)nape.push(i/4)
    }
    nape.sort((a,b)=>p[4*a+1]-p[4*b+1])
    assert.ok(nape.length>=3)
    for(const turn of [-.5,0,.5]){
      const {torso}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',look:[turn,0]},look,18.16,0,pose,0,undefined,undefined,form.fit)
      const inverse=torso.clone().invert()
      const [edge,low,high]=nape.slice(0,3).map(i=>posedPoint(form,pose,i).applyMatrix4(inverse).y)
      assert.ok(edge<low&&low<high,`nape of ${id} folds into the collar at ${turn}`)
    }
  }
})

test('the base of the neck stays inside the collar when the head turns',()=>{
  for(const id of [38,108,4801]){
    const look=lookOf(id,'winter',{proportions:true})
    const form=sculpt(model,look)!
    const under=new Uint8Array(form.vertices),body=new Uint8Array(form.vertices)
    for(let i=0;i<under.length;i++){
      const y=form.position[i*4+1]/UNIT
      body[i]=Number(y>1.24&&y<1.6)
      under[i]=Number(form.color[i*4+3]===stuffs.skin&&y<1.433&&form.skin[i*4]===bones.torso)
    }
    assert.ok(under.some(Boolean))
    for(const turn of [-1,0,1]){
      const {through}=faults({form,under,body},look,{id,pose:'stand',look:[turn,0]},.5)
      assert.equal(through,0)
    }
  }
})

test('in dry weather boots stay home until winter and sandals come out in summer',()=>{
  const shoes=new Set<string>()
  for(const season of ['spring','summer','autumn'])for(let id=1;id<=160;id++){
    const look=lookOf(id,season,{proportions:true})
    assert.notEqual(look.shoes,'boots')
    if(look.shoes==='sandals')assert.equal(season,'summer')
    shoes.add(look.shoes)
  }
  assert.deepEqual(shoes,new Set(['sneakers','shoes','sandals']))
  for(const id of [10,14,108,144,184]){
    const look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
    let skin=0,sole=Infinity
    for(let i=0;i<form.position.length;i+=4){
      const y=form.position[i+1]/UNIT
      sole=Math.min(sole,y)
      if(y<.075&&form.color[i+3]===stuffs.skin)skin++
    }
    assert.equal(sole,0)
    assert.equal(skin>0,look.shoes==='sandals')
  }
})

test('sandals have separate toe tips and the leather covers the ball of the foot',()=>{
  for(const id of [10,14]){
    const look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
    assert.equal(look.shoes,'sandals')
    const scale=(look.age<12?.92:1)*(1-.07*look.form)
    const points=Array.from({length:form.vertices},(_,i)=>new Vector3().fromArray(form.position,4*i).divideScalar(UNIT))
    const faces=[]
    for(let i=0;i<form.index.length;i+=3){
      const a=form.index[i],b=form.index[i+1],c=form.index[i+2]
      if(points[a].y<.12)faces.push({a:points[a],b:points[b],c:points[c],stuff:form.color[a*4+3]})
    }
    for(const side of [-1,1]){
      const x=side*(.092*.94+.008),hit=new Vector3()
      for(const depth of [.103,.112,.121])for(const offset of [-.03,-.015,0,.015,.03]){
        const ray=new Ray(new Vector3(x+offset*scale,.12,-depth*scale),new Vector3(0,-1,0))
        let top=0,material
        for(const {a,b,c,stuff} of faces){
          if(ray.intersectTriangle(a,b,c,false,hit)&&hit.y>top){top=hit.y;material=stuff}
        }
        assert.equal(material,stuffs.hard)
      }
      // The ankle strap must reach the sole on both sides of the arch.
      for(const edge of [-1,1])for(const y of [.034,.05,.067]){
        const ray=new Ray(new Vector3(x+.09*edge,y,-.064*scale),new Vector3(-edge,0,0))
        let nearest=Infinity,material
        for(const {a,b,c,stuff} of faces){
          if(ray.intersectTriangle(a,b,c,false,hit)&&ray.origin.distanceTo(hit)<nearest){
            nearest=ray.origin.distanceTo(hit);material=stuff
          }
        }
        assert.equal(material,stuffs.hard)
      }
      // Count distinct patches of skin beyond the edge of the strap.
      const tips=new Set(faces.filter(f=>f.stuff===stuffs.skin&&f.a.x*side>0)
        .flatMap(f=>[f.a,f.b,f.c]).filter(p=>p.z<-.14*scale))
      let groups=0
      while(tips.size){
        const patch=new Set([tips.values().next().value!])
        for(const p of patch){
          tips.delete(p)
          for(const {a,b,c} of faces)if(a===p||b===p||c===p)for(const v of [a,b,c])if(tips.has(v))patch.add(v)
        }
        groups++
      }
      assert.equal(groups,5)
    }
  }
})

test('bare elbows bend without a sharp fold when the hands reach the handlebars',()=>{
  const elbows=new Set([limb(-1,'elbow'),limb(1,'elbow')])
  for(const id of [144,184]){
    const look=lookOf(id,'summer',{cycling:true,proportions:true}),form=sculpt(model,look)
    assert.ok(form&&look.top==='tee')
    const b=new Float32Array(poseSize)
    strike({id,x:0,y:0,z:0,yaw:0,speed:2,pose:'cycle'},look,20,0,b,0,undefined,undefined,form.fit)
    const {index,skin,vertices}=form,edges=new Map<number,Vector3>()
    let shared=0
    for(let i=0;i<index.length;i+=3){
      const tri=[index[i],index[i+1],index[i+2]]
      if(!tri.some(v=>elbows.has(skin[4*v])||elbows.has(skin[4*v+1])))continue
      const [p,q,r]=tri.map(v=>posedPoint(form,b,v)),normal=Triangle.getNormal(p,q,r,new Vector3())
      for(let j=0;j<3;j++){
        const from=tri[j],to=tri[(j+1)%3],other=edges.get(to*vertices+from)
        if(other){
          assert.ok(normal.dot(other)>0,`rider ${id} folds more than 90 degrees at ${from}–${to}`)
          shared++
        }
        edges.set(from*vertices+to,normal)
      }
    }
    assert.ok(shared>0)
  }
})

test('a waiting passenger touches the scarf with the fingertips through the lift',()=>{
  const b=new Float32Array(poseSize),near=new Vector3()
  // Start of a scarf adjustment on both sides, in a coat and a lighter jacket.
  for(const [id,start,side] of [[1,71,1],[10,109,-1],[144,88,1],[5,105,1]]){
    const look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)
    assert.ok(form?.fit&&look.scarf!==undefined)
    const {index,skin,color}=form,tip=limb(side,'tips')
    const fingers:number[]=[],knit:number[][]=[]
    for(let i=0;i<skin.length;i+=4){
      if(skin[i]===tip||skin[i+1]===tip&&skin[i+2]>32767)fingers.push(i/4)
    }
    for(let i=0;i<index.length;i+=3){
      const v=index[i]*4
      if(color[v+3]===stuffs.knit&&skin[v]===bones.torso&&skin[v+1]===bones.neck)knit.push([index[i],index[i+1],index[i+2]])
    }
    for(const t of [.7,1,1.3]){
      strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0}},look,start+t,0,b,0,undefined,undefined,form.fit)
      const tips=fingers.map(v=>posedPoint(form,b,v))
      let gap=Infinity
      for(const tri of knit){
        const [p,q,r]=tri.map(v=>posedPoint(form,b,v)),fold=new Triangle(p,q,r)
        for(const v of tips)gap=Math.min(gap,fold.closestPointToPoint(v,near).distanceTo(v))
      }
      assert.ok(gap<.003,`passenger ${id} at ${t} s leaves ${Math.round(1000*gap)} mm of air`)
    }
  }
})

test('a seated child follows the window with both eyes when the head turns',()=>{
  const id=64758,look=lookOf(id,'winter',{proportions:true})
  const body=sculpt(model,look,true)!,pose=new Float32Array(poseSize)
  const eyes=[-1,1].map(side=>body.skin.findIndex((bone,i)=>i%4===0&&bone===gazing.eyes&&body.position[i]*side>0)/4)
  for(const windowSide of [-1,1]){
    let seen=0
    for(let time=0;time<24;time+=.5){
      const {head}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide},look,time,0,pose,0,undefined,undefined,body.fit)
      if(-head.elements[8]*windowSide<.55)continue
      const local=head.clone().invert()
      for(const eye of eyes){
        const dx=posedPoint(body,pose,eye).applyMatrix4(local).x-body.position[4*eye]/UNIT
        assert.ok(dx*windowSide>.001&&dx*windowSide<.003)
      }
      seen++
    }
    assert.ok(seen>5)
  }
})

test('the rider in wide trousers rests one hand over the other and has two separate knees',()=>{
  const id=64812,look=lookOf(id,'summer',{proportions:true})
  look.bag=passengerBag(id,look)
  assert.equal(look.bag,'none')
  const body=sculpt(model,look,true)!,pose=new Float32Array(poseSize)
  const {pelvis}=strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',windowSide:-1,windowGap:.147,seat:.48},look,18,0,pose,0,undefined,undefined,body.fit)
  const centre=pelvis.elements[12]
  const hands=[-1,1].map(side=>{
    const hand=new Vector3()
    let count=0,inside=Infinity
    for(let v=0;v<body.vertices;v++){
      const bone=body.skin[4*v]
      if(bone===limb(side,'knee'))inside=Math.min(inside,side*(posedPoint(body,pose,v).x-centre))
      if(bone===limb(side,'fingers')){
        hand.add(posedPoint(body,pose,v))
        count++
      }
    }
    assert.ok(inside>.01&&inside<.08)
    return hand.divideScalar(count)
  })
  const delta=hands[0].sub(hands[1])
  assert.ok(Math.abs(delta.y)>.025&&Math.abs(delta.y)<.055)
  assert.ok(Math.abs(delta.x)<.09&&Math.abs(delta.z)<.06)
})

test('a window arm rests on either ledge and drops back to the lap in the aisle',()=>{
  const id=64770,look=lookOf(id,'summer',{proportions:true})
  look.bag='none'
  const body=sculpt(model,look,true)!,pose=new Float32Array(poseSize)
  for(const side of [-1,1])for(const gap of [.147,.578]){
    const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit' as const,windowSide:side,windowGap:gap,windowLedge:.756,seat:.48}
    const {fore}=strike(actor,look,18,0,pose,0,undefined,undefined,body.fit)
    const elbow=new Vector3().setFromMatrixPosition(fore[side<0?0:1])
    if(gap>.5)assert.ok(elbow.y<actor.windowLedge)
    else{
      assert.ok(Math.abs(side*elbow.x-gap)<.04)
      assert.ok(elbow.y>actor.windowLedge&&elbow.y<actor.windowLedge+.055)
    }
  }
})

test('seated riders look level unless the hand carries a phone or the eyes close',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [108,144,184,291,308,390,62,4801]){
    const look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look,true)!
    for(const fit of [form.fit,undefined])for(const reads of [true,false]){
      const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit' as const,windowSide:1,reads}
      for(let i=0;i<60;i++){
        const {head,phone}=strike(actor,look,i*.5,0,b,0,undefined,undefined,fit)
        const pitch=new Vector3(0,0,-1).transformDirection(head).y
        assert.equal(!!phone,reads)
        if(!reads)assert.ok(Math.abs(pitch)<Math.sin(Math.PI/18),`passenger ${id} at ${i*.5} s`)
        else assert.ok(pitch<-.2)
      }
    }
  }
})

test('a neighbour watching one spot still moves between blinks',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [108,144,184,291]){
    const look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)!
    const actor={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'wait' as const,look:[.41,0] as const}
    for(let start=0;start<20;start++){
      const way=(t:number)=>new Vector3(0,0,-1).transformDirection(strike(actor,look,t,0,b,0,undefined,undefined,form.fit).head)
      const first=way(start)
      let turn=0
      for(let i=1;i<=8;i++)turn=Math.max(turn,first.angleTo(way(start+i/4)))
      assert.ok(turn>Math.PI/180,`passenger ${id} from ${start} s`)
    }
  }
})

test('the inside rider on a double seat leaves the window rider room to move in from the wall',()=>{
  const b=new Float32Array(poseSize)
  const x=(seat:number,id:number)=>{
    const look=lookOf(id,'winter',{proportions:true})
    const actor={id,x:seat,y:0,z:0,yaw:0,speed:0,pose:'sit' as const,windowSide:Math.sign(seat),windowGap:lining.x34-Math.abs(seat)}
    return strike(actor,look,20,0,b,0,undefined,undefined,sculpt(model,look,true)!.fit).pelvis.elements[12]
  }
  for(const side of [-1,1]){
    const aisle=x(.495*side,37)
    assert.ok(side*aisle>.32)
    assert.ok(side*(x(.926*side,2818)-aisle)>.35)
  }
})

test('limbs stay inside the saloon when turning, reading, taking a rail or reaching for the button',()=>{
  const b=new Float32Array(poseSize)
  const cast=[2441,2818,144,108].map(id=>{
    const look=lookOf(id,'winter',{stage:id<200?'child':undefined,proportions:true})
    if(id>200)assert.ok(look.height*(1.76+.88*(look.legs!-1))>=1.929)
    return {id,look,stand:sculpt(model,look)!,sit:sculpt(model,look,true)!}
  })
  // Identical cross sections share one measurement. Positions along
  // the carriage differ only in z, perpendicular to this test.
  const widths=new Map<string,number>()
  function reach(sit:boolean,yaw:number,side:number,room:number,aid?:'pram'|'chair',hold?:StreetPerson['hold']){
    const key=[sit,yaw,side,room,aid,hold?.yaw].join('/')
    const seen=widths.get(key)
    if(seen!==undefined)return seen
    let widest=-Infinity
    const c=Math.cos(yaw)*side,s=Math.sin(yaw)*side
    const windowSide=Math.abs(c)>.5?Math.sign(c):0
    const poses:Partial<StreetPerson>[]=[{},{reads:true},{drowsy:true}]
    for(const hand of [-1,1]){
      poses.push({lean:hand*.045,bow:.2,look:[hand*.92,-.1]},{hand,grip:1},
        {hands:{[hand<0?'left':'right']:[hand*.19,sit?.93:1.13,-.41]}})
    }
    for(const {look,id,stand,sit:seat} of cast){
      const form=sit?seat:stand
      for(const pose of poses){
        const actor:StreetPerson={x:0,y:0,z:0,id,yaw,speed:0,pose:sit?'sit':'stand',aboard:true,
          windowSide:sit&&!aid?windowSide:undefined,windowGap:room,aid,hold,...pose}
        strike(actor,look,20,0,b,0,undefined,undefined,form.fit)
        for(let v=0;v<form.vertices;v++){
          const bone=form.skin[4*v]
          if(bone<limb(-1,'thigh')||bone>limb(1,'thumb'))continue
          const p=posedPoint(form,b,v)
          widest=Math.max(widest,c*p.x+s*p.z)
        }
      }
    }
    widths.set(key,widest)
    return widest
  }
  const failures:string[]=[]
  for(const stock of Object.keys(lining) as (Stock|MetroStock)[]){
    let places=0,failed=0,worst=-Infinity,where=''
    function check(x:number,yaw:number,sit:boolean,aid?:'pram'|'chair',hold?:StreetPerson['hold']){
      const side=Math.sign(x)||1,gap=lining[stock]-Math.abs(x)
      let excess=reach(sit,yaw,side,gap,aid,hold)-gap
      if(!sit&&!aid)for(const turn of [0,-Math.PI/4,Math.PI/4])excess=Math.max(excess,reach(false,turn,side,gap)-gap)
      if(excess>worst){worst=excess;where=[places,x,yaw,aid].join('/')}
      if(excess>0)failed++
      places++
    }
    if(stock==='M100'||stock==='M200'||stock==='M300'){
      const {centres,doors}=stockGeometry(stock)
      for(const car of centres.keys()){
        const rows=stock==='M300'?Array.from({length:12},(_,i)=>({dir:i%6<3?1:-1})):classicRows(stock)
        for(const row of rows)for(const x of [-1.12,-.773,.773,1.12])check(x,row.dir>0?0:Math.PI,true)
        if(stock==='M300'&&car)for(const side of [-1,1])check(side*.78,side*.38,false)
      }
      for(const _ of doors)for(const side of [-1,1])check(side*.57,-side*Math.PI/2,false)
    }else{
      const cabin=interior(stock)
      for(const seat of cabin.seats)check(seat.x,'yaw' in seat&&typeof seat.yaw==='number'?seat.yaw:seat.facing===1?0:Math.PI,true)
      const layout=stock==='x54'?x54:stock==='valmet'?valmet:stock==='x34'?x34:undefined
      if(layout)for(const door of layout.doors){
        check(berth(layout,door).x,-door.side*Math.PI/2,false)
        if(layout.bay?.section===door.section)for(const aid of ['chair','pram'] as const){
          const spot=parked(aid,layout.bay,door.side,door.z)
          const hold=holdOf(spot)
          check(spot.person.x,spot.person.yaw,aid==='chair',aid,hold&&{...hold,y:0})
        }
      }
    }
    const note=stock+' '+failed+'/'+places+' '+Math.round(worst*1000)+' mm '+where
    if(failed)failures.push(note)
  }
  assert.deepEqual(failures,[])
})

test('looking up lifts the chest and chin, and a raised hand starts and ends at rest',()=>{
  const b=new Float32Array(poseSize)
  for(const id of [236,-604539262]){
    const look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)!
    const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',mate:{x:1,y:0,z:0},pointing:id===236,heed:[-.68,.51,1]}
    const hand=form.skin.findIndex((v,i)=>i%4===0&&v===limb(1,'fingers'))/4
    let peak=0,last:Vector3|undefined
    for(let i=0;i<=240;i++){
      const time=i/60
      actor.sky=i&&i<240?{target:{x:25,y:18,z:-30},from:0,until:4,again:7,side:1}:undefined
      const {head,torso}=strike(actor,look,time,0,b,0,undefined,undefined,form.fit)
      const now=posedPoint(form,b,hand).divideScalar(look.height)
      peak=Math.max(peak,now.y)
      if(last)assert.ok(last.distanceTo(now)<.08,`${id} jumps at ${i}`)
      last=now
      if(i===120){
        const up=new Vector3(0,0,-1).transformDirection(head).y
        assert.ok(up>Math.sin(.36)&&up<Math.sin(.66),String(Math.asin(up)))
        assert.ok(new Vector3(0,1,0).transformDirection(torso).z>.05)
      }
    }
    assert.ok(last&&last.y<1.1)
    if(id===236)assert.ok(peak>1.55)
    else assert.ok(peak<1.4)
  }
})

for(const hz of [15,60])test(`at ${hz} Hz a sky watcher finishes the step and stands over both feet`,()=>{
  const b=new Float32Array(poseSize)
  const axis=(bone:number)=>{
    const at=bone*12
    return new Vector3(b[at+1],b[at+5],b[at+9]).normalize()
  }
  for(const id of [-604539262,302269631,236]){
    const look=lookOf(id,'winter',{proportions:true}),form=sculpt(model,look)!
    const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:1.55,pose:'walk',heed:[.35,.61,1]}
    const gait=gaitOf(id,look,actor)
    let landed=false,watched=0
    for(let i=-hz;i<3*hz;i++){
      const time=i/hz,walked=1.55*Math.min(1,time+1)
      actor.z=-walked
      if(i===0){
        actor.sky={target:{x:-25,y:62,z:-54},from:0,until:4,again:7,side:1}
        actor.speed=0
        actor.pose='stand'
      }
      gait.follow(actor,{walked,time,speed:actor.speed,run:0,chance:(id>>>3)%16/16})
      const {pelvis,torso,foot}=strike(actor,look,time,walked,b,0,stepping(gait,0),undefined,form.fit)
      const tilt=new Vector3(0,1,0).transformDirection(torso).z
      if(i<0)continue
      if(gait.feet.some(f=>f.swinging)){
        landed=true
        assert.ok(tilt<.05,`${id} leans during the last step at ${time}`)
      }
      if(time<1.3)continue
      watched++
      const hips=new Vector3().setFromMatrixPosition(pelvis)
      const mid=new Vector3().setFromMatrixPosition(foot[0]).lerp(new Vector3().setFromMatrixPosition(foot[1]),.5)
      assert.ok(Math.hypot(hips.x-mid.x,hips.z-mid.z)<.025,`${id} is off balance`)
      assert.ok(tilt>.04&&tilt<.09)
      for(const side of [-1,1]){
        const bend=axis(limb(side,'thigh')).angleTo(axis(limb(side,'shin')))
        assert.ok(bend<.19,`${id} bends the knee by ${bend} radians`)
      }
    }
    assert.ok(landed&&watched>hz)
  }
})

test('the whole brow and both corners rise together for some of the people looking up',()=>{
  const b=new Float32Array(poseSize)
  const sky={from:15,until:25,again:30,side:1,target:{x:0,y:50,z:-65}}
  const change=(id:number,child=false)=>{
    const look=lookOf(id,'summer',{proportions:true,stage:child?'child':undefined})
    const form=sculpt(model,look)!
    const brow=form.skin.findIndex((joint,i)=>i%4===1&&joint===smile&&form.position[i]/UNIT>headPivot[1]+.12*look.head)
    assert.ok(brow>=0)
    const start=(brow-1)/4
    const verts=[landmark(-22,48)/4,landmark(22,48)/4,start,start+15,landmark(0,20)/4]
    const height=(watch:boolean)=>{
      const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id,pose:'stand',heed:[0,.54,1],sky:watch?sky:undefined}
      const local=strike(actor,look,18,0,b,0,undefined,undefined,form.fit).head.clone().invert()
      return verts.map(i=>posedPoint(form,b,i).applyMatrix4(local).y)
    }
    const before=height(false)
    return height(true).map((y,i)=>y-before[i])
  }
  for(const id of [184,144]){
    const [left,right,inner,outer,chin]=change(id,id===144)
    assert.ok(left>.001&&right>.001&&left<.01&&right<.01)
    assert.ok(inner>.001&&outer>.001)
    assert.ok(Math.abs(chin)<.0001)
  }
  assert.ok(change(37).every(d=>Math.abs(d)<.0001))
})

test('thick winter coats have knitted gloves right to the fingertips',()=>{
  for(const id of [3,20,52,75,92,98,105]){
    const look=lookOf(id,'winter',{proportions:true})
    assert.ok(['coat','parka','puffer'].includes(look.top))
    assert.notEqual(look.gloves,undefined,`bare hands on ${id}`)
    const {color,skin}=sculpt(model,look)!
    for(const side of [-1,1]){
      const fingers=new Set([limb(side,'fingers'),limb(side,'tips'),limb(side,'thumb')])
      let count=0
      for(let i=0;i<skin.length;i+=4)if(fingers.has(skin[i+2]>32767?skin[i+1]:skin[i])){
        assert.equal(color[i+3],stuffs.knit)
        count++
      }
      assert.ok(count>50)
    }
    assert.equal(lookOf(id,'summer',{proportions:true}).gloves,undefined)
    assert.equal(lookOf(id,'winter',{proportions:true,driving:true}).gloves,undefined)
  }
})

test('both shoes stay planted while a boarding rider lowers onto a seat and rises',()=>{
  const id=510001,look=lookOf(id,'summer',{proportions:true}),form=sculpt(model,look)!
  const bones=new Float32Array(poseSize)
  for(const windowSide of [-1,1]){
    const feet=(settle:number)=>{
      const offset=new Vector3(.14*windowSide,.02,.44).multiplyScalar(settle)
      return strike({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',aboard:true,windowSide,seat:.48,settle},
        look,3,0,bones,0,undefined,undefined,form.fit).foot.map(f=>new Vector3().setFromMatrixPosition(f).add(offset))
    }
    const start=feet(0)
    for(let i=1;i<=120;i++)for(const [j,p] of feet(1-Math.abs(1-i/60)).entries())assert.ok(p.distanceTo(start[j])<.001)
  }
})

test('a child and an adult hold hands on either heading and let go to walk single file',async()=>{
  const {handInHand}=await import('../web/life/walkers/routines.js')
  const bones=new Float32Array(poseSize)
  for(const id of [101,130,149])for(const yaw of [0,1.3,-2.5]){
    const actor=(id:number,side:number):StreetPerson=>({id,x:side*Math.cos(yaw),y:0,z:-side*Math.sin(yaw),yaw,speed:1.1,pose:'walk'})
    const parent=actor(id,0),child=actor(-2*id,.61)
    handInHand(parent,child)
    assert.equal(child.stage,'child')
    assert.ok(parent.hands?.right&&child.hands?.left)
    const hand=(a:StreetPerson,i:number)=>{
      const look=lookOf(a.id,'summer',{stage:a.stage,proportions:true}),form=sculpt(model,look)!
      const held=strike(a,look,3,1,bones,0,undefined,undefined,form.fit).palms[i]
      return new Vector3(...held).applyAxisAngle(new Vector3(0,1,0),yaw).add(new Vector3(a.x,a.y,a.z))
    }
    assert.ok(hand(parent,1).distanceTo(hand(child,0))<.045)
    const next=actor(id,0),behind={...actor(-2*id,0),x:.9*Math.sin(yaw),z:.9*Math.cos(yaw)}
    handInHand(next,behind)
    assert.ok(!next.hands&&!behind.hands)
  }
})

test('the paperback spans the palms and leaves the phone put away',()=>{
  const bones=new Float32Array(poseSize)
  for(const id of [64769,64985,65189]){
    const look=lookOf(id,'summer',{proportions:true})
    look.bag='none'
    const form=sculpt(model,look,true)!
    const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'sit',routine:'book',seat:.48,windowSide:1}
    const {palms,phone}=strike(actor,look,3,0,bones,0,undefined,undefined,form.fit)
    assert.ok(!phone)
    const [left,right]=palms
    assert.ok(left[0]<-.05&&right[0]>.05&&Math.abs(left[1]-right[1])<.055)
    assert.ok(left[1]>.69&&left[2]<-.19)
  }
})

test('a winter tap lifts one boot twice and keeps the supporting boot on the ground across the kerb',()=>{
  const id=144,look=lookOf(id,'winter',{proportions:true}),out=new Float32Array(poseSize)
  const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0}}
  for(const fit of [undefined,sculpt(model,look)!.fit]){
    const feet=(t:number,cold:number)=>strike(actor,look,t,0,out,0,undefined,{cold,wet:0,umbrella:0},fit).foot.map(m=>m.elements[13])
    for(const t of [1.75,2.3]){
      const dry=feet(t,0),tap=feet(t,1)
      assert.ok(Math.max(...tap)-Math.max(...dry)>.04)
      assert.ok(Math.abs(Math.min(...tap)-Math.min(...dry))<.002)
    }
    for(const t of [1,2,3])assert.deepEqual(feet(t,0),feet(t,1))
  }
})

test('the edges of knitted bands change dye without a crease in the chest',()=>{
  for(const id of [144,390]){
    const look=lookOf(id,'summer',{proportions:true})
    assert.equal(look.trim,'bands')
    for(const {position,normal,color,vertices} of [buildFigure(look,1),sculpt(model,look)!]){
      const seen=new Map<string,number>(),edges=new Set<number>()
      for(let i=0;i<vertices*4;i+=4){
        if(Math.abs(position[i])>.08*UNIT||position[i+2]>-.06*UNIT||position[i+1]<1.08*UNIT||position[i+1]>1.35*UNIT)continue
        const key=position.slice(i,i+3).join()
        const j=seen.get(key)
        if(j!==undefined&&Math.abs(color[i]-color[j])>25){
          assert.deepEqual(normal.slice(i,i+3),normal.slice(j,j+3))
          edges.add(Math.round(position[i+1]/UNIT*20))
        }
        seen.set(key,i)
      }
      assert.ok(edges.size>=2,`both edges of the stripe on ${id}`)
    }
  }
})

test('dyed panels and worn knees reuse the same vertices at both distances',()=>{
  const sample=lookOf(164,'winter',{proportions:true})
  const plain={...sample,top:'puffer',bottom:'jeans',pattern:'plain',trim:undefined,wash:undefined} as const
  const dyed={...plain,trim:'yoke',wash:.16} as const
  for(const [a,b] of [[buildFigure(plain,1),buildFigure(dyed,1)],[sculpt(model,plain)!,sculpt(model,dyed)!]]){
    assert.deepEqual(a.position,b.position)
    assert.deepEqual(a.index,b.index)
    assert.notDeepEqual(a.color,b.color)
  }
  for(const season of ['summer','winter','autumn'] as const)for(let id=0;id<100;id++){
    const phone=lookOf(id,season)
    assert.equal(phone.trim,undefined)
    assert.equal(phone.wash,undefined)
  }
})

test('the shoulder reaches either end of the shelter, then leaves it when the tram comes',()=>{
  const id=144,look=lookOf(id,'winter',{proportions:true}),out=new Float32Array(poseSize)
  const actor:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',watch:{x:40,y:2,z:0}}
  for(const side of [-1,1])for(const fit of [undefined,sculpt(model,look)!.fit]){
    const reach=(notice:number)=>{
      const {torso}=strike({...actor,shelter:.44*side,heed:[-.8,0,notice]},look,3,0,out,0,undefined,undefined,fit)
      return side*new Vector3(side*(shoulderOf(look)+.048),SHOULDER,0).applyMatrix4(torso).x
    }
    assert.ok(Math.abs(reach(0)-.44)<.025)
    assert.ok(reach(1)<.34)
  }
})
