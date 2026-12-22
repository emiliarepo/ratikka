import {InstancedMesh,Matrix4,Raycaster,Vector3} from 'three'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {geometry,geometryDir,walkingRoom,approach,platformModels,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {bindNativeStreetDoors} from '../web/stations/metro/admission/native-activation.js'
import {lauttasaariStreetFactory} from '../web/stations/metro/admission/native-lauttasaari.js'
import {gyldenUpper as U,gyldenLower as L,otavantieHallBank as B,lauttisLink as M} from '../web/stations/metro/lauttasaari/street.js'
import {gyldenAxes,gyldenGround,gyldenInclines,gyldenVertical} from '../web/stations/metro/lauttasaari/lifts.js'
import {otavantieFirst} from '../web/stations/metro/lauttasaari/incline-b.js'
import {add,normal,point,unit,type Plan} from '../web/stations/parts/access/passage.js'

const flat=(f:typeof L,s:number,d=0):Plan=>{
  const [x,,z]=f.xyz(s,d)
  return [x,z]
}
const flight=(f:typeof L,lane:number,offset:number)=>{
  const d=f.lanesC[lane]+offset
  return [flat(f,f.run+1.15,d),flat(f,f.run,d),flat(f,0,d),flat(f,-1,d)]
}
test('Gyldénintie keeps a flush vertical pair and two 45° cars below the hall',()=>{
  const [a,b]=gyldenAxes,across=unit(a,b),out=normal(across)
  const [s,d]=U.local([...a])
  assert.ok(s<U.run-5&&s>U.run-9)
  assert.ok(d<U.walls[0]-1&&d>U.walls[0]-2)
  for(const [i,car] of gyldenVertical().entries()){
    try{
      car.group.updateMatrixWorld(true)
      const [x,z]=gyldenAxes[i]
      const f=car.group.getWorldDirection(new Vector3())
      assert.ok(Math.abs(f.x*across[0]+f.z*across[1])<.001,'Lift door not parallel to paired frontage')
      for(const lateral of [-.18,.18]){
        const p=add([x,z],across,lateral)
        const outside=point(add(p,out,1.02),gyldenGround),inside=point(add(p,out,.83),gyldenGround)
        assert.equal(car.contact.obstructed(outside,inside),i===1)
        assert.equal(!!car.contact.interaction!(outside,false)?.label,i===1)
      }
    }finally{car.dispose()}
  }
  for(const {head,toe} of gyldenInclines(L)){
    const run=Math.hypot(head[0]-toe[0],head[2]-toe[2])
    assert.ok(Math.abs(run-(head[1]-toe[1]))<.01,'Incline run '+run)
  }
})

test('Lauttasaari ticket hall openings admit walkers between the panes and readers',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const doors=lauttasaariStreetFactory.build('high',data.stations,{vuorikatuCover:false})
  try{
    const [a,b]=doors
    a.update(0)
    b.update(0)
    const side=(d:number)=>point(flat(M,M.run-1.5,d),M.high[1])
    const mall=side(M.walls[0]-.6)
    assert.equal(b.contact.obstructed(mall,side(0)),true)
    const ray=new Raycaster(new Vector3(...mall).add(new Vector3(0,1.66,0)),new Vector3(M.n[0],0,M.n[1]),.03,1.9)
    const panels=ray.intersectObject(b.group,true)
    assert.ok(panels.length&&panels.every(h=>(h.object as InstancedMesh<never,import('three').Material>).material.transparent))
    for(const lateral of [.81,1.58,2.35]){
      assert.equal(a.contact.obstructed(L.xyz(L.run+6.6,lateral),L.xyz(L.run+4,lateral)),lateral===1.58)
    }
    for(const lateral of [-5.98,-4.33,-2.62]){
      assert.equal(a.contact.obstructed(L.xyz(L.run+1,lateral),L.xyz(L.run,lateral)),lateral!==-4.33)
    }
    for(const s of [54.68,55.84,56.98]){
      const at=(d:number)=>point(flat(B,s,d),B.high[1])
      assert.equal(b.contact.obstructed(at(-11.3),at(-10.3)),s!==55.84)
    }
  }finally{doors[0].dispose();doors[1].dispose()}
})

test('The Otavantie stairs open in front of both lifts with room to walk beside the glazed drum',{skip:!geometryDir},()=>{
  const [s,d]=B.local(otavantieFirst.plan(otavantieFirst.sill(0),0))
  assert.ok(B.run-s>7&&B.run-s<9&&d< -5)
  const fixture=geometry(['-21_6','-20_5','-19_5'])
  const doors=lauttasaariStreetFactory.build('high',fixture.data.stations,{vuorikatuCover:false})
  try{
    const b=doors[1]
    b.group.updateMatrixWorld(true)
    const eye=new Vector3(...B.xyz(B.run+2.7,.74,1.63))
    for(const lateral of [-6.32,-4.18,.74]){
      const head=flat(B,lateral<0?s+.5:B.run-9,lateral)
      const direction=new Vector3(head[0],eye.y,head[1]).sub(eye)
      const ray=new Raycaster(eye,direction.clone().normalize(),.03,direction.length())
      assert.equal(ray.intersectObject(b.group,true).filter(h=>!(h.object as InstancedMesh<never,import('three').Material>).material.transparent).length,0)
    }
    const w=walkingRoom(fixture,doors)(b,-.21)
    const space=flat(B,B.run-3,5.45)
    w.walk([[-3644.21,1112.12],[-3644.04,1116.15],[-3642.51,1120.17],flat(B,B.run+3,-5.24),
      flat(B,B.run+4,5.45),space])
    assert.ok(b.contains(w.at()))
    assert.deepEqual(w.crossings,['in B'])
  }finally{doors[0].dispose();doors[1].dispose()}
})
for(const [id,path] of ['Gyldénintie','Otavantie','Lauttis west','Lauttis east','A first','A second','B first','B second'].entries()){
  test(path+' through the public hall to the original island and back',{skip:!geometryDir},()=>{
    const fixture=geometry(['-21_6','-20_5','-19_5'])
    const doors=lauttasaariStreetFactory.build(id%2?'high':'light',fixture.data.stations,{vuorikatuCover:false})
    const west=id===0||id===4||id===5,door=doors[id<4?id:west?0:1],second=id%2===1
    try{
      bindNativeStreetDoors(lauttasaariStreetFactory.doors,doors)
      const offset=second?-.24:.24
      const w=walkingRoom(fixture,doors)(door,offset,second?1:0)
      function route(out:boolean):(Plan|number)[]{
        const lane=out?0:2,o=out?-.11:.11
        const a:Plan[]=[[-3849.35,1225.45],[-3852.65,1224.2]]
        const b:Plan[]=[[-3644.21,1112.12],[-3644.04,1116.15],[-3642.51,1120.17]]
        const entry:(Plan|number)[]=[approach(door.threshold,-.68,offset)]
        if(id===2||id===3)entry.push(...(id===2?[[-3628.873,1093.258] as Plan]:[[-3590.262,1092.837] as Plan,[-3608.617,1096.916] as Plan]),
          [-3611.622,1097.256],[-3612.219,1099.137],...flight(M,out?0:1,o),[-3625.89,1101.397],[-3633.811,1102.731],flat(B,B.run+3.85,-13.57))
        if(id===0)entry.push(...a,...flight(U,lane,o),[-3850.62,1190.07],[-3845.52,1190.44],[-3840.93,1191.35],...flight(L,lane,o),[-3808.8,1180.9])
        else if(id<4)entry.push(...(id===1?b:[]),flat(B,B.run+2.35+o,-5.24),flat(B,B.run+4.9,B.lanesC[lane]),...flight(B,lane,o),[-3695.884,1146.106])
        else if(west){
          const [x,z]=gyldenAxes[second?1:0],d=second?-5.43:-3.23
          entry.push(a[0],flat(U,24,-4.16),flat(U,20.1,second?-5.08:-3.24))
          if(second&&!out)entry.push(11)
          entry.push([x+.09,z],11,[x+.09,z],flat(U,16.22,second?-5.08:-3.24),flat(U,2.1,-4.16),flat(L,L.run+9.68,-3.81),
            flat(L,L.run+1.18,-3.81),flat(L,L.run+.19,-4.33),flat(L,L.run-1.1,d))
          if(second&&!out)entry.push(32)
          entry.push(flat(L,L.run-3,d+.08),32,flat(L,L.run-22.53,d+.08),flat(L,-.28,d+.26),flat(L,-4.3,d),flat(L,-4.3,.04))
        }else{
          entry.push(...b)
          if(second){
            entry.push([-3641.65,1122.23])
            if(!out)entry.push(46)
            entry.push([-3643.55,1122.85],46,[-3677.33,1133.81],[-3694.56,1140.24])
          }
          else entry.push([-3644.216,1120.794],46,[-3677.999,1131.75],[-3695.225,1138.182])
          entry.push([-3694.0265,1141.471],flat(B,-.61,-2.68),flat(B,-.72,-1.28),flat(B,-1,0))
        }
        entry.push(west?flat(L,-10.95):flat(B,-10.3),west?[-3795.018,1179.364]:[-3706.796,1146.686])
        return entry
      }
      const pathIn=route(false)
      const passage=id<4?-8:west?-4:-5
      w.walk(pathIn.slice(0,passage))
      const before=w.at()
      w.resume()
      assert.deepEqual(w.at(),before)
      w.walk(pathIn.slice(passage))
      assert.equal(w.crossings[0],'in '+door.label)
      assert.ok(Math.abs(w.person.y+25)<.01)
      w.go(west?[-3789.4,1177.28]:[-3712.42,1148.78])
      assert.equal(w.j.mappedWalk?.contains(w.at()),false)
      w.walk(route(true).reverse())
      w.go(approach(door.threshold,1.58,offset))
      assert.deepEqual(w.crossings,['in '+door.label,'out '+door.label])
    }finally{doors[0].dispose();doors[1].dispose()}
  })
}

test('All three openings at each end of the island pass a walker, while the intervening glass stops one',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const station=data.stations.find(s=>s.id==='1000118')!
  const doors=withStationCanvas(()=>lauttasaariStreetFactory.build('high',data.stations,{vuorikatuCover:false})).slice(0,2)
  const model=platformModels([station],'high',false,data.stations,new Map([[station.id,doors.map(d=>d.stationRoomCut!())]]))
  const frame=stationFrame(station)
  try{
    for(const [i,door] of doors.entries()){
      const point=(u:number,z:number,y=0)=>frame.world([i?frame.length+u:-u,y,z])
      door.update(0)
      for(const z of [-3.91,-2.25,0,2.25,3.91]){
        const blocked=Math.abs(z)===2.25
        for(const direction of [-1,1]){
          const [x,y,t]=point(-direction,z)
          const walker={x,y,z:t,bearing:0,pitch:0},surface=new StationWalkSurface(door.contact,{x:0,z:0})
          const start=new Vector3(...point(-direction,z,1.64)),end=new Vector3(...point(direction,z,1.64))
          const ray=new Raycaster(start,end.sub(start).normalize(),0,1.98)
          assert.equal(ray.intersectObjects([door.group,model.group]).length>0,blocked)
          for(let j=1;j<=20;j++){
            const [a,,b]=point(direction*(j/10-1),z)
            if(!surface.move(walker,a-walker.x,b-walker.z))break
          }
          const [a,,b]=point(direction,z)
          assert.equal(Math.hypot(walker.x-a,walker.z-b)>.01,blocked)
        }
      }
    }
  }finally{model.dispose();for(const d of doors)d.dispose()}
})

test('Each escalator carries a rider the same way as the moving tread underfoot',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const doors=lauttasaariStreetFactory.build('high',data.stations,{vuorikatuCover:false})
  try{
    for(const [i,f] of [L,U,B,M].entries())for(const d of f.lanesC){
      const door=doors[i<2?0:1],dt=1/15
      door.update(.1)
      const foot=f.xyz(f.run*.47,d+.13)
      const ray=new Raycaster(new Vector3(...foot),new Vector3(0,-1,0),0,.46)
      ray.ray.origin.y+=.23
      const hit=ray.intersectObject(door.group).find(h=>h.object instanceof InstancedMesh)
      assert.ok(hit?.object instanceof InstancedMesh&&hit.instanceId!==undefined)
      const {object,instanceId}=hit
      const tread=()=>{
        const matrix=new Matrix4()
        object.getMatrixAt(instanceId,matrix)
        return new Vector3().setFromMatrixPosition(matrix).applyMatrix4(object.matrixWorld)
      }
      const before=tread(),velocity=door.contact.carry?.(foot)
      assert.ok(velocity)
      door.update(.1+dt)
      const delta=tread().sub(before)
      assert.ok(Math.hypot(delta.x-velocity.x*dt,delta.z-velocity.z*dt)<.001,
        `${door.label} lane ${d} tread moves against the rider`)
    }
  }finally{doors[0].dispose();doors[1].dispose()}
})

test('Stepping sideways on a moving flight keeps the body clear of both steel skirts',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const doors=lauttasaariStreetFactory.build('high',data.stations,{vuorikatuCover:false})
  try{
    for(const [i,f] of [L,U,B,M].entries()){
      const door=doors[i<2?0:1],surface=new StationWalkSurface(door.contact,{x:0,z:0})
      door.update(.1)
      for(const sign of [-1,1]){
        const [x,y,z]=f.xyz(f.run*.47,f.lanesC[0])
        const walker={x,y,z,bearing:0,pitch:0},side=new Vector3(sign*f.n[0],0,sign*f.n[1])
        for(let j=0;j<90;j++)if(!surface.move(walker,side.x*.01,side.z*.01))break
        assert.ok(Math.hypot(walker.x-x,walker.z-z)>.18)
        const ray=new Raycaster(new Vector3(walker.x,walker.y+.71,walker.z),side,.001,1)
        const wall=ray.intersectObject(door.group)[0]
        assert.ok(wall&&wall.distance>=.26,`${door.label} allows a rider within ${wall?.distance} m of the skirt`)
      }
    }
  }finally{doors[0].dispose();doors[1].dispose()}
})

test('The Otavantie pavement meets both sides of the drum without a step at the city seam',{skip:!geometryDir},async()=>{
  const keys=['-20_5','-19_5'],{data,ground}=geometry(keys)
  const doors=lauttasaariStreetFactory.build('light',data.stations,{vuorikatuCover:false})
  try{
    const b=doors[1]
    const [west,east]=await Promise.all(keys.map(async key=>{
      const tile=ground.tiles.get(key)!,raw=tile.h.slice(),original=tile.ground.slice()
      const fitted=await b.fitTile!(tile)
      assert.deepEqual(tile.h,raw)
      assert.deepEqual(tile.ground,original)
      for(const [i,id] of original.entries()){
        const x=tile.x+(i%tile.dim-.5)/tile.factor,z=tile.z+(Math.floor(i/tile.dim)-.5)/tile.factor
        if(id||x< -3650||x> -3645||z<1107||z>1119)assert.equal(fitted.ground[i],id)
      }
      const [cx,cz]=flat(B,53.35,-2.52)
      assert.deepEqual(fitted.plants,tile.plants.filter(([x,,z])=>Math.hypot(x-cx,z-cz)>=7.58))
      for(let i=0;i<raw.length;i++){
        const x=tile.x+i%193,z=tile.z+Math.floor(i/193)
        if(x< -3655||x> -3638||z<1111||z>1135)assert.equal(fitted.h[i],raw[i])
      }
      return fitted
    }))
    for(let z=1108;z<=1117;z++){
      const row=(z-west.z+1)*west.dim
      for(const dx of [0,1]){
        assert.equal(west.ground[row+192+dx],east.ground[row+dx])
        assert.ok(east.ground[row+dx],`Grass at the Otavantie facade, z=${z}`)
      }
    }
    for(let z=1117;z<=1131;z++){
      const row=(z-west.z)*193
      assert.equal(west.h[row+192],east.h[row])
      for(let x=-3654;x<=-3651;x++){
        const h=west.h[row+x-west.x]
        assert.ok(h<=469,'Paving above the sill at '+[x,z,h])
        assert.ok(Math.abs(h-west.h[row+x-west.x-1])<19,'Pavement step at '+[x,z,h])
      }
    }
    assert.equal(b.streetSurface?.(-3649.9,1124,4.69)?.blocked,true)
    assert.equal(b.streetSurface?.(-3652.5,1124,4.69)?.blocked,undefined)
  }finally{doors[0].dispose();doors[1].dispose()}
})
test('Lauttis keeps the station wall outside the hall and the upper passage outside the escalator',{skip:!geometryDir},async()=>{
  const {data,ground}=geometry(['-19_5'])
  const doors=withStationCanvas(()=>lauttasaariStreetFactory.build('high',data.stations,{vuorikatuCover:false}))
  const door=doors[1]
  try{
    const tile=await door.fitTile!(ground.tiles.get('-19_5')!)
    const shell=tile.buildings.find(o=>o.id==='b793163')!.renderTri!
    const point=(i:number)=>new Vector3(tile.x+96+shell[i]*.01,shell[i+1]*.01,tile.z+96+shell[i+2]*.01)
    const solid=(x:number,y:number)=>{
      const ray=new Raycaster(new Vector3(x,y,1122),new Vector3(0,0,-1)).ray
      for(let i=0;i<shell.length;i+=9){
        const hit=ray.intersectTriangle(point(i),point(i+3),point(i+6),false,new Vector3())
        if(hit&&hit.z>1117)return true
      }
      return false
    }
    for(const x of [-3637.6,-3637.2,-3636.8,-3636.2,-3634,-3632,-3630,-3628]){
      assert.ok(door.contains([x,4.69,1121.24]))
      assert.equal(solid(x,6.32),false)
      assert.equal(solid(x,12),true)
    }
    assert.equal(solid(-3625.1,6.32),true)
    const eye=new Vector3(...M.xyz(4.79,.72,2.38))
    const ray=new Raycaster(eye,new Vector3(-M.n[0],0,-M.n[1]),.01,2.65)
    const edge=ray.intersectObject(door.group)[0]
    assert.ok(edge&&Math.abs(edge.distance-2.39)<.05,'Only the shaft lining may meet the edge of the Lauttis escalator')
  }finally{doors[0].dispose();doors[1].dispose()}
})
