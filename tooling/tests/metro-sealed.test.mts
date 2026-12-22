import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {Ground} from '../web/core/spatial.js'
import {flightCuts} from '../web/metro/escalator/passage-cut.js'
import {escalatorHeight} from '../web/metro/escalator/index.js'
import {westHall} from '../web/metro/niittykumpu/room.js'
import {westHall as urheilupuistoHall} from '../web/metro/west/urheilupuisto.js'
import {createStations} from '../web/metro/stations/index.js'
import {centralBankCuts,createMappedCentralBank} from '../web/metro/central/mapped-bank.js'
import {createRuoholahtiStreet} from '../web/metro/west/ruoholahti-street.js'
import {createKamppiEastStreet} from '../web/metro/kamppi/east-street.js'
import {createKamppiWestStreet} from '../web/metro/kamppi/west-street.js'
import {createBores} from '../web/metro/bore/index.js'
import {stationRoom,type Point} from '../web/metro/stations/frame.js'
import type {Station} from '../web/metro/stations/frame.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {openings} from './metro-sealed.mjs'
import {createLauttasaariPublic} from '../web/metro/west/lauttasaari-street.js'
import {createKoivusaariStreet} from '../web/metro/west/koivusaari-street.js'
import {createHakaniemiNorthGeometry} from '../web/metro/east/hakaniemi-north-geometry.js'
import {matinkylaRoom} from '../web/metro/matinkyla/room.js'
import {espoonlahtiAccess} from '../web/metro/espoonlahti/access.js'
import {kaitaaAccess} from '../web/metro/kaitaa/access.js'
import {keilaEnd} from '../web/metro/keilaniemi/native.js'
import {keilaniemiDoors} from '../web/metro/access/native-keilaniemi.js'

const landing:[number,number,number]=[-1692.751,-22,741.534]
const ruoholahti:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',
  entrances:[{id:'n2399857026',label:'A',x:-1769,z:746,y:3.73,landing}],
  platform:[[-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086]]}
const rautatientori:Station={id:'1000103',fi:'Rautatientori',sv:'Järnvägstorget',
  entrances:[{id:'n189437356',label:'A',x:-317,z:-93,y:4.14,landing:[-342.898,-22,-58.118]}],
  platform:[[-391.8002,-22,-41.3521],[-267.9284,-22,-46.9889],[-268.7324,-22,-73.3304],[-392.6203,-22,-68.0605]]}
const keilaniemi:Station={id:'2000101',fi:'Keilaniemi',sv:'Kägeludden',
  entrances:keilaniemiDoors.map(({entrance:id,label,threshold:{point:[x,y,z]}})=>({id,label,x,y,z,
    landing:'AF'.includes(label)?[-6488.611,-20,-591.374]:[-6455.574,-20,-666.42]})),
  platform:[[-6464.6632,-20,-674.7353],[-6499.8509,-20,-591.8992],[-6486.575,-20,-586.1263],[-6449.8517,-20,-668.2932]]}
const kamppi:Station={id:'1000102',fi:'Kamppi',sv:'Kampen',
  entrances:[{id:'n14258325022',label:'A',landing:[-826.006,-15,113.847],x:-890,y:16.38,z:140},
    {id:'n256267084',label:'D',landing:[-746.323,-15,57.921],x:-658,y:10.16,z:32}],
  platform:[[-817.7186,-15,141.4596],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]]}

test('Ruoholahti closes above the lift lobby, beside the round glass and around the escalator mouth',()=>{
  withStationCanvas(()=>{
    const {doors:[door]}=createRuoholahtiStreet('high',ruoholahti,true)
    const cuts=[...door.stationRoomCut?[door.stationRoomCut()]:[],...door.additionalStationRoomCuts?.()??[]]
    const hall=createStations([ruoholahti],'high',false,[ruoholahti],new Map([[ruoholahti.id,cuts]]))
    try{
      const open=openings([hall.group,door.group],[
        {eye:[-1745.68,-20.35,759.63],low:20},
        {eye:[-1736.68,-20.35,758.63],low:20},
        {eye:[-1690.68,-20.35,744.63]},
        {eye:[-1687.68,-20.35,740.63]},
        {eye:[-1666.68,-20.35,751.63]},
        {eye:[-1669.68,-20.35,746.63]},
      ],cuts)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();door.dispose()}
  })
})

test('Niittykumpu keeps its platform ceiling above and beside both lower escalators',()=>{
  withStationCanvas(()=>{
    const station:Station={id:'2000105',fi:'Niittykumpu',sv:'Ängskulla',entrances:[],
      platform:[[-10188.4115,-25,-39.9004],[-10118.8457,-25,-97.0021],[-10127.94,-25,-108.3821],[-10197.4968,-25,-51.2694]]}
    const room=westHall([station],'high',new Ground({cells:[],sea:0,materials:[]},{bridges:[],platforms:[]}))
    const hall=createStations([station],'high',false,[station],new Map([[station.id,room.openings]]))
    try{
      // The low view past the platform's end shows the running tunnel, which is drawn separately.
      const open=openings([hall.group,room.group],[
        {eye:[-10176.51,-23.35,-52.52]},
        {eye:[-10182.84,-23.35,-61.75]},
        {eye:[-10185.51,-23.35,-59.52],low:16},
        {eye:[-10182.51,-23.35,-60.52]},
        {eye:[-10190.31,-18.1,-51.32]},
        {eye:[-10198.31,-18.1,-66.12]},
      ],room.openings)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();room.dispose()}
  })
})

test('Rautatientori keeps its ceiling over the foot of the escalators and closes the granite joints',()=>{
  withStationCanvas(()=>{
    const bank=createMappedCentralBank('high',true,new Set(['A','B'] as const),true)
    const cuts=centralBankCuts(true)
    const hall=createStations([rautatientori],'high',false,[rautatientori],new Map([[rautatientori.id,cuts]]))
    try{
      const open=openings([hall.group,bank.group],[
        {eye:[-343.74,-20.35,-60.06]},
        {eye:[-346.74,-20.35,-55.06]},
        {eye:[-346.74,-20.35,-62.06]},
      ],cuts)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();bank.dispose()}
  })
})

test('Keilaniemi closes the escalator mouths, trackside walls and lift shafts',()=>{
  withStationCanvas(()=>{
    const hall=createStations([keilaniemi],'high',false,[keilaniemi])
    const [a,b,f,g]=keilaniemiDoors.map(d=>d.threshold)
    const ends=[keilaEnd(keilaniemi,false,a,f,'high'),keilaEnd(keilaniemi,true,b,g,'high')]
    try{
      const open=openings([hall.group,...ends.map(e=>e.group)],[
        {eye:[-6455.71,-18.35,-671.99]},
        {eye:[-6493.71,-18.35,-586.99]},
      ])
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
      for(const end of ends)for(let s=7.2;s<31;s+=.6){
        // Keep the walker's eye clear of both walls of the lift passage.
        const {contact,m}=end,at=(d:number)=>m.world([s,-20,d])
        assert.ok(!contact.obstructed(at(6.9),at(6.9)))
        for(const d of [4.62,9.14])assert.ok(contact.obstructed(at(6.9),at(d)),`${s} ${d}`)
      }
    }finally{hall.dispose();for(const e of ends)e.dispose()}
  })
})

test('Kamppi closes the vault at every corner, the west lift front and the east escalator mouth',()=>{
  withStationCanvas(()=>{
    const doors=[createKamppiWestStreet('high',kamppi)[0],createKamppiEastStreet('high',kamppi)[0]]
    const cuts=doors.flatMap(d=>[...d.stationRoomCut?[d.stationRoomCut()]:[],...d.additionalStationRoomCuts?.()??[]])
    const hall=createStations([kamppi],'high',false,[kamppi],new Map([[kamppi.id,cuts]]))
    try{
      // Lower views reach the running tunnels, which are drawn separately.
      const open=openings([hall.group,...doors.map(d=>d.group)],[
        {eye:[-757.92,-13.35,91.6],low:20},
        {eye:[-805.92,-13.35,102.6],low:20},
        {eye:[-767.92,-13.35,76.6],low:20},
        {eye:[-794.92,-13.35,116.6],low:20},
        {eye:[-751.92,-13.35,76.6],low:20},
        {eye:[-865.92,-13.35,160.6],low:20},
        {eye:[-859.92,-13.35,158.6],low:20},
        {eye:[-817.92,-13.35,118.6],low:20},
      ],cuts)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
      const {ownsFloor}=doors[0].contact
      assert.ok(!ownsFloor?.([-860.92,-15,168.6]),'behind the west end wall')
      assert.ok(ownsFloor?.([-859.92,-15,158.6]),'in front of the west lifts')
    }finally{hall.dispose();for(const d of doors)d.dispose()}
  })
})

test('Tunnel mouths join the trackside wall and the wall above them at Kamppi and Helsingin yliopisto',()=>{
  withStationCanvas(()=>{
    const university:Station={id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',entrances:[],
      platform:[[139.5761,-22,-237.0139],[206.4835,-22,-369.0268],[171.6629,-22,-385.9954],[97.4807,-22,-257.929]]}
    for(const station of [kamppi,university]){
      const {shell}=stationRoom(station),[a,b]=shell.platform
      const run=Math.hypot(b[0]-a[0],b[2]-a[2]),x=(b[0]-a[0])/run,z=(b[2]-a[2])/run
      const along=(s:number,h=0):Point=>[a[0]+x*s-z*1.68,a[1]-1.1+h,a[2]+z*s+x*1.68]
      const from=along(-120),to=along(run+120)
      const bore=createBores([{id:0,points:[[0,...from],[run+240,...to]],stops:[{station:station.id,s:120}]}],[station],'high')
      // Mapped entrances select the hall that people see in the city.
      const hall=createStations([station],'high',false,[station],new Map([[station.id,[]]]))
      try{
        // Tunnels are drawn once someone is near.
        for(const [x,y,z] of [a,b])bore.update({x,y,z})
        hall.group.updateMatrixWorld(true);bore.group.updateMatrixWorld(true)
        const ray=new Raycaster(),open:string[]=[]
        for(const [i,corner] of [a,b].entries()){
          const inward=i?-1:1,other=shell.platform[3-i]
          const wide=Math.hypot(corner[0]-other[0],corner[2]-other[2])
          const out=[(corner[0]-other[0])/wide,(corner[2]-other[2])/wide]
          const eye=new Vector3(corner[0]+inward*x*5-out[0],corner[1]+1.65,corner[2]+inward*z*5-out[1])
          const joints=[...[-.8,.2,1.4,2.6].map(h=>[4.715,h]),...[1,2.35,3.6].map(r=>[r,4.2])]
          for(const [r,h] of joints){
            const to=new Vector3(corner[0]+out[0]*r,corner[1]+h,corner[2]+out[1]*r),reach=to.distanceTo(eye)
            ray.set(eye,to.sub(eye).normalize());ray.far=reach+.6
            if(!ray.intersectObjects([hall.group,bore.group]).length)open.push(`${station.fi} ${i} ${r} ${h}`)
          }
        }
        assert.deepEqual(open,[])
      }finally{hall.dispose();bore.dispose()}
    }
  })
})

test('Urheilupuisto closes the slot beside the western escalators and the corner by the platform',()=>{
  const ground={} as Parameters<typeof urheilupuistoHall>[0]
  const hall=withStationCanvas(()=>urheilupuistoHall(ground,'high'))
  try{
    hall.group.updateMatrixWorld(true)
    const ray=new Raycaster(),open:string[]=[]
    const look=(name:string,from:Point,to:Point)=>{
      const eye=new Vector3(...from),way=new Vector3(...to).sub(eye)
      ray.set(eye,way.clone().normalize());ray.far=way.length()+.2
      if(!ray.intersectObject(hall.group,true).length)open.push(name+' '+to)
    }
    for(const y of [-19.8,-18.3,-16.4])for(const z of [-538.86,-538.94,-539.1,-539.22])
      look('slot',[-9184.53,-18.35,-538.77],[-9187.58,y,z])
    for(const y of [-19.8,-18.3,-16.2])for(const z of [-547.4,-547.6,-547.9])
      look('corner',[-9169.53,-18.35,-547.77],[-9173.156-(z+540.507)*.05434,y,z])
    assert.deepEqual(open,[])
  }finally{hall.dispose()}
})

test('Floors, walls and ceilings meet beside the lifts and escalators of the other deep stations',()=>{
  const stop=(id:string,platform:Point[]):Station=>({id,fi:'',sv:'',entrances:[],platform})
  // Somebody at the first point looks between the next two, which lie on either side of a joint.
  // Something closes it within reach, 12 metres unless the hall has a wall further back.
  type Joint=[string,Point,Point,Point,reach?:number]
  const halls:[()=>{group:Group;dispose():void},Joint[]][]=[
    [()=>{
      const {a,b}=createLauttasaariPublic('high',stop('1000118',[[-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],
      [-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267]]))
      const group=new Group()
      group.add(a.portal.group,b.portal.group)
      return {group,dispose(){a.portal.dispose();b.portal.dispose()}}
    },[
      ['escalator foot B',[-3696.55,-23.35,1144.38],[-3693.424,-24.852,1143.156],[-3693.886,-24.65,1143.456]],
      ['escalator foot B',[-3696.55,-23.35,1144.38],[-3693.219,-24.089,1143.085],[-3693.886,-23.95,1143.456]],
      ['above the lift sign A',[-3810.55,-23.35,1187.38],[-3811.921,-21.688,1187.812],[-3811.933,-21.643,1187.82]],
      ['lift jamb B',[-3679.55,-23.35,1132.38],[-3679.338,-22.669,1131.265],[-3679.285,-22.58,1131.127]],
    ]],
    [()=>createKoivusaariStreet('high').portal,[
      ['skirting',[-5062.32,-28.35,718.27],[-5063.79,-29.878,718.312],[-5063.797,-29.893,718.289]],
      ['skirting',[-5062.32,-28.35,718.27],[-5065.273,-29.861,717.823],[-5065.324,-29.893,717.778]],
    ]],
    [()=>createHakaniemiNorthGeometry('high'),[
      ['cross hall floor',[206.71,-14.95,-1237.58],[205.48,-16.6,-1241.183],[205.458,-16.594,-1241.26]],
      ['rounded ceiling corner',[207.71,-.95,-1269.58],[209.407,.86,-1268.261],[209.439,.854,-1267.926]],
      ['rounded ceiling corner',[202.71,.32,-1271.58],[202.663,.845,-1267.627],[202.681,.866,-1268.41]],
    ]],
    [()=>matinkylaRoom([stop('2000106',[])],'high'),[
      ['western corner',[-11543.64,-18.35,1135.62],[-11544.176,-17.028,1137.267],[-11544.196,-17.034,1137.253]],
      ['lift jamb',[-11566.64,-18.35,1139.62],[-11569.874,-18.643,1141.416],[-11569.854,-18.638,1141.372],4.5],
      ['eastern corner',[-11468.64,-18.35,1093.62],[-11466.333,-17.734,1092.41],[-11466.302,-17.746,1092.416]],
      ['under the western stairs',[-11545.64,-18.35,1136.62],[-11548.148,-19.981,1138.859],[-11548.198,-19.96,1138.804]],
    ]],
    [()=>espoonlahtiAccess(stop('2000110',[[-16215.983,-13.5,2205.8809],[-16154.5337,-13.5,2271.6379],
      [-16143.1609,-13.5,2261.158],[-16203.8311,-13.5,2194.6815]]),'high'),[
      ['escalator wall',[-16212.94,-11.85,2202.67],[-16215.771,-13.123,2201.001],[-16215.805,-13.146,2200.92]],
      ['escalator wall',[-16152.94,-11.85,2267.67],[-16149.95,-13.006,2272.24],[-16150.071,-12.967,2272.153]],
    ]],
    [()=>kaitaaAccess(stop('2000108',[[-14215.1875,-14.7,2270.9795],[-14151.8951,-14.7,2206.9946],
      [-14162.704,-14.7,2196.3905],[-14225.9411,-14.7,2260.43]]),'high'),[
      ['lift jamb',[-14154.41,-13.05,2195.95],[-14151.203,-14.068,2193.861],[-14151.088,-14.08,2193.86],4.6],
      ['lift jamb',[-14154.41,-13.05,2195.95],[-14151.204,-12.572,2193.859],[-14151.091,-12.567,2193.857],4.6],
    ]],
  ]
  const open:string[]=[],ray=new Raycaster()
  for(const [build,joints] of halls){
    const hall=withStationCanvas(build)
    try{
      hall.group.updateMatrixWorld(true)
      for(const [name,from,left,right,reach=12] of joints){
        const eye=new Vector3(...from),near=new Vector3(...left),far=new Vector3(...right).sub(near)
        const seen=[.2,.35,.5,.65,.8].every(t=>{
          ray.set(eye,near.clone().addScaledVector(far,t).sub(eye).normalize());ray.far=reach
          return ray.intersectObject(hall.group,true).length
        })
        if(!seen)open.push(`${name} ${from}`)
      }
    }finally{hall.dispose()}
  }
  assert.deepEqual(open,[])
})

test('An escalator tunnel cuts a ceiling only where it passes through',()=>{
  const run=20,rise=9,foot:[number,number,number]=[100,-30,50],uphill:[number,number]=[.6,.8]
  const cuts=flightCuts({foot,uphill,run,rise,half:2.8,below:.2,above:3.8})
  const cut=(d:number,h:number,side=0)=>{
    const p=new Vector3(foot[0]+.6*d-.8*side,foot[1]+h,foot[2]+.8*d+.6*side)
    return cuts.some(planes=>planes.every(plane=>plane.distanceToPoint(p)<0))
  }
  for(let d=.1;d<run;d+=.37){
    const y=escalatorHeight(d,run,rise)
    for(const h of [0,1.8,3.6])assert.ok(cut(d,y+h),`${d} ${h}`)
    for(const h of [-.4,4])assert.ok(!cut(d,y+h),`${d} ${h}`)
    assert.ok(!cut(d,y+1,2.85)&&!cut(d,y+1,-2.85))
  }
  assert.ok(!cut(-.1,1)&&!cut(run+.1,rise+1))
})
