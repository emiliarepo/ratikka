import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Mesh,MeshBasicMaterial,Scene} from 'three'
import {clock} from '../web/core/route.js'
import {readMetro} from '../web/travel/metro/data.js'
import {metroService,week} from '../web/travel/metro/service.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {kamppiWestPublic,makeKamppiPublicD} from '../web/stations/metro/admission/native-kamppi-d.js'
import {createDisplays,departures} from '../web/stations/parts/displays/index.js'

const path=process.env.METRO_FILE??'web/city/metro.rc'
const released=geometryDir&&!process.env.METRO_FILE
const packed={skip:!released&&!existsSync(path)}
const service=()=>released?geometry([]).service:metroService(readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString())))

test('each platform keeps the delayed departure through its exact instant, including overnight',packed,()=>{
  for(const route of service().routes){
    for(const [i] of route.stations.entries()){
      const lag=18.25
      for(const [j,run] of route.runs.entries()){
        const next=route.runs[j+1]??route.runs[0]
        const changes=new Map([
          [run,{offset:0,shifts:run.calls.map(()=>lag).concat(lag)}],
          [next,{offset:j===route.runs.length-1?week:0,shifts:next.calls.map(()=>lag).concat(lag)}],
        ])
        const time=run.calls[i].depart+lag
        const after=next.calls[i].depart+lag+(j===route.runs.length-1?week:0)
        const rows=departures(route,i,time,changes)
        assert.deepEqual(rows[0],{line:run.trip.line,fi:run.trip.fi,sv:run.trip.sv,minutes:0,depart:time,
          last:run.trip.date!==next.trip.date,dropOff:route.stations[i].id==='2000103'&&run.trip.tapiolaCall==='drop-off only'})
        assert.equal(rows[1].depart,after)
        const active=route.sample(run,time-7,0,changes)
        assert.equal(active.stop,i)
        assert.equal(active.doors,1)
        assert.equal(departures(route,i,time-7,changes)[0].minutes,0)
        assert.equal(departures(route,i,time+.01,changes)[0].depart,after)
        assert.equal(departures(route,i,time-60,changes)[0].minutes,1)
        assert.equal(departures(route,i,time-60.01,changes)[0].minutes,2)
      }
    }
  }
})

test('suspended boards per track, shared faces, cached repaints and complete release',packed,t=>{
  const data=service(),scene=new Scene()
  let contexts=0
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>{
    const captions:string[]=[]
    const context={scale(){},fillRect(){},fillText(s:string){captions.push(s)},arc(){},beginPath(){},fill(){},stroke(){},moveTo(){},lineTo(){}}
    return {getContext:()=>{contexts++;return context},captions}
  }}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const displays=createDisplays(data,'light')
  scene.add(displays.group)
  assert.equal(contexts,0)
  const boards=displays.group.children
  assert.equal(boards.length,data.stations.length*2)
  assert.equal(new Set(boards.map(b=>b.name)).size,data.stations.length*2)
  let disposed=0
  for(const route of data.routes)for(const [i,station] of route.stations.entries()){
    const deck=station.platforms?.[route.id],stop=route.stops[i]
    const frame=stationFrame(deck?{...station,platform:deck}:station),pose=route.pose(stop.s)
    const toward=(frame.centre[0]-pose.x)*pose.tz-(frame.centre[2]-pose.z)*pose.tx
    assert.equal(toward>0?'left':'right',stop.side)
    const board=boards.find(b=>b.name===station.fi+'/'+route.id)!
    const [cx,cy,cz]=frame.centre,eye={x:cx,y:cy+1.6,z:cz}
    const [ex,,ez]=frame.world([frame.length/2,0,1])
    const trackSide=Math.sign((pose.x-cx)*(ex-cx)+(pose.z-cz)*(ez-cz))
    const time=route.runs[0].calls[i].depart
    displays.update(eye,time)
    if(route.id===0&&i===0)assert.equal(contexts,2)
    assert.equal(boards.filter(b=>b.visible).length,2)
    assert.equal(board.children.length,2)
    const compact=station.id==='1000110'||station.id==='1000108'
    for(const mesh of board.children){
      assert.ok(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)
      const pos=mesh.geometry.getAttribute('position')
      for(let j=0;j<pos.count;j++){
        const [x,y,z]=frame.local([pos.getX(j),pos.getY(j),pos.getZ(j)])
        assert.ok(y>=2.399&&y<=3.4)
        assert.ok(Math.abs(z)<frame.half(x)-(compact?.25:deck?.74:1.7))
        if(!deck)assert.ok(Math.sign(z)===trackSide)
      }
      mesh.geometry.addEventListener('dispose',()=>disposed++)
      mesh.material.addEventListener('dispose',()=>disposed++)
      const map=mesh.material.map
      if(map){
        const panels=compact?4:['1000102','2000103'].includes(station.id)?3:1
        assert.equal(pos.count,panels*8,station.fi)
        const {captions}=map.image as {captions:string[]}
        const next=departures(route,i,time,undefined,3)
        assert.deepEqual(captions.filter(s=>s.includes(' / ')).slice(-3),next.map(r=>r.fi+' / '+r.sv))
        const uv=mesh.geometry.getAttribute('uv')
        for(let j=0;j<pos.count;j+=4){
          assert.equal(uv.getX(j+1)-uv.getX(j),1,station.fi+' shows a full face')
          if(j%8===0)assert.notEqual(uv.getX(j),uv.getX(j+4),station.fi+' clock swaps sides')
          const width=Math.hypot(pos.getX(j)-pos.getX(j+1),pos.getZ(j)-pos.getZ(j+1))
          const height=pos.getY(j+2)-pos.getY(j)
          assert.ok(width>1.75&&Math.abs(width/height-4)<.005,station.fi)
        }
        map.addEventListener('dispose',()=>disposed++)
        const before=map.version
        displays.update(eye,time)
        assert.equal(map.version,before)
        displays.update(eye,time+.1)
        assert.equal(map.version,before+1)
        displays.update(eye,time+.2)
        assert.equal(map.version,before+1)
        displays.update({...eye,y:cy+30},time)
        assert.ok(boards.every(b=>!b.visible))
        assert.equal(map.version,before+1)
      }
    }
  }
  displays.dispose()
  assert.equal(disposed,data.stations.length*10)
  assert.equal(scene.children.length,0)
  assert.equal(boards.length,0)
})

test('Hall boards sort both directions together or show one per portrait screen',packed,t=>{
  const data=service(),artwork={vuorikatuCover:false}
  const [door]=kamppiWestPublic.build('light',data.stations,artwork)
  const [east]=makeKamppiPublicD().build('light',data.stations,artwork)
  t.after(()=>{door.dispose();east.dispose()})
  const painted:string[]=[]
  const printed=new Map<string,number>()
  const context={scale(){},fillRect(){},fillText(s:string,x:number){painted.push(s);printed.set(s,x)}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const count=door.group.children.length,displays=createDisplays(data,'light',[door])
  const [x,y,z]=door.departureScreens![0].at,eye={x,y:y-.81,z}
  const hall=door.group.children.at(-1)!
  assert.equal(door.group.children.length,count+1)
  const time=13*3600+1215
  const rows=data.routes.flatMap(r=>departures(r,r.stations.findIndex(s=>s.id===door.station),time))
    .sort((a,b)=>a.depart-b.depart)
  displays.update(eye,time)
  assert.ok(hall.visible)
  assert.deepEqual(painted.filter(s=>rows.some(r=>r.fi===s)),rows.map(r=>r.fi))
  const face=hall.children[1]
  assert.ok(face instanceof Mesh&&face.material instanceof MeshBasicMaterial)
  const p=face.geometry.getAttribute('position')
  const ratio=Math.hypot(p.getX(0)-p.getX(1),p.getZ(0)-p.getZ(1))/(p.getY(2)-p.getY(1))
  assert.ok(Math.abs(ratio-16/9)<.0001)
  const image=face.material.map!.image as HTMLCanvasElement
  assert.equal(image.width/image.height,16/9)
  painted.length=0
  displays.update(eye,time)
  assert.equal(painted.length,0)
  displays.update(eye,time+60)
  assert.ok(painted.length)
  displays.dispose()
  assert.equal(door.group.children.length,count)

  const screens=([0,1] as const).map(direction=>({at:door.departureScreens![0].at,direction,
    bearing:Math.PI/2,width:1.2,wall:true as const}))
  const pair=createDisplays(data,'high',[{...door,departureScreens:screens}])
  assert.equal(door.group.children.length,count+2)
  for(const panel of door.group.children.slice(count)){
    const face=panel.children[1]
    assert.ok(face instanceof Mesh)
    const p=face.geometry.getAttribute('position')
    assert.equal(p.count,4)
    assert.ok(Math.abs((p.getZ(1)-p.getZ(0))/(p.getY(2)-p.getY(1))-3/4)<.001)
    assert.ok(Math.abs(p.getX(0)-x+.155)<.001)
  }
  for(const [clock,field] of [[46800,'fi'],[46808,'sv']] as const){
    pair.update(eye,clock-.1)
    painted.length=0
    pair.update(eye,clock)
    const stops=data.routes.flatMap(r=>departures(r,r.stations.findIndex(s=>s.id===door.station),clock,undefined,5))
    const names=stops.map(row=>row[field])
    assert.equal(names.length,10)
    assert.deepEqual(painted.filter(s=>names.includes(s)),names)
  }
  pair.dispose()
  const track={...screens[1],landscape:true as const}
  const split=createDisplays(data,'high',[{...door,departureScreens:[track]}])
  const surface=door.group.children.at(-1)!.children[1]
  assert.ok(surface instanceof Mesh&&surface.material instanceof MeshBasicMaterial)
  const texture=surface.material.map!.image as HTMLCanvasElement
  assert.equal(texture.width/texture.height,16/9)
  painted.length=0
  split.update(eye,time)
  const line=data.routes[1],index=line.stations.findIndex(s=>s.id===door.station)
  assert.ok(painted.includes(line.stations[index+1].fi))
  assert.deepEqual(painted.filter(s=>s.startsWith('Laituri ')),['Laituri 2   Plattform 2'])
  assert.deepEqual(painted.filter(s=>rows.some(r=>r.fi===s)),departures(line,index,time,undefined,4).map(r=>r.fi))
  split.dispose()
  assert.equal(door.group.children.length,count)

  const wall={wall:true as const,at:door.departureScreens![0].at,width:1.55,bearing:0}
  const screen=east.departureScreens![0]
  const [ex,ey,ez]=screen.at
  const combined=createDisplays(data,'high',[{...east,departureScreens:[
    screen,{...wall,at:screen.at,connections:[['22','Lauttasaari','H1036/H1038'],['20','Munkkivuori','H1'],['37','Honkasuo','H2'],['66','Paloheinä','H3']]}
  ]}])
  for(const [time,field] of [[47040,'fi'],[47160,'sv']] as const){
    painted.length=0
    combined.update({x:ex,y:ey-.8,z:ez},time)
    const calls=data.routes.flatMap(r=>departures(r,r.stations.findIndex(s=>s.id===door.station),time,undefined,5))
      .sort((a,b)=>a.depart-b.depart).slice(0,5)
    const destinations=calls.map(r=>r[field])
    assert.deepEqual(painted.filter(s=>destinations.includes(s)),destinations)
    assert.ok(painted.includes(clock(time)))
    assert.ok(painted.includes('H1036/H1038'))
    assert.ok(printed.get('Honkasuo')!>printed.get('Lauttasaari')!)
    for(const r of calls)assert.ok(painted.includes(r.minutes<10?r.minutes+' min':clock(r.depart)))
  }
  combined.dispose()
  const amberTrack=createDisplays(data,'high',[{...door,departureScreens:[{...wall,amber:true,direction:1}]}])
  for(const [stamp,field] of [[47040,'fi'],[47048,'sv']] as const){
    painted.length=0
    amberTrack.update(eye,stamp)
    const calls=departures(line,index,stamp,undefined,5)
    assert.deepEqual(painted.filter(s=>rows.some(r=>r[field]===s)),calls.map(r=>r[field]))
    assert.ok(painted.includes(clock(stamp)))
  }
  amberTrack.dispose()
  assert.equal(door.group.children.length,count)
})

test('the Compass screen preloads, fades on the game clock and releases both pictures on leaving',packed,async t=>{
  const data=service(),group=new Group()
  const at:[number,number,number]=[9000,0,9000],eye={x:at[0],y:0,z:at[2]}
  const far={x:eye.x+120,y:0,z:eye.z}
  const fetched:string[]=[],painted:number[]=[],closed:number[]=[]
  const ctx={globalAlpha:1,fillRect(){},drawImage(_image:ImageBitmap,...rect:number[]){
    if(rect.length===4){
      assert.ok(Math.abs(rect[3]/rect[2]-.24)<.001)
      painted.push(this.globalAlpha)
    }
  }}
  const {document,fetch,createImageBitmap}=globalThis
  t.after(()=>{Object.assign(globalThis,{document,fetch,createImageBitmap})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document
  globalThis.fetch=async url=>{
    fetched.push(String(url))
    return new Response(new Blob())
  }
  let n=0
  globalThis.createImageBitmap=(async()=>{
    const i=++n
    return {width:1600,height:384,close(){closed.push(i)}}
  }) as unknown as typeof createImageBitmap
  const displays=createDisplays(data,'light',[{station:'1000103',group,wideScreen:{at,bearing:0,width:8.79,height:1.72}}])
  t.after(()=>displays.dispose())
  displays.update(far,0)
  assert.equal(fetched.length,0)
  displays.update(eye,0)
  assert.equal(group.children[0].visible,false)
  await new Promise(resolve=>setImmediate(resolve))
  displays.update(eye,1)
  assert.equal(group.children[0].visible,true)
  assert.deepEqual(fetched.map(url=>url.split('/').pop()),['laajahuomio.webp','laajamakkara.webp'])
  displays.update(eye,9.4)
  assert.deepEqual(painted,[1])
  displays.update(eye,9.8)
  displays.update(eye,9.8)
  assert.deepEqual(painted,[1,1,1-6/15])
  displays.update(eye,10)
  assert.deepEqual(painted,[1,1,1-6/15,1])
  assert.equal(closed.length,1)
  displays.update(far,11)
  assert.equal(group.children.length,0)
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(closed.sort(),[1,2,3])
})
