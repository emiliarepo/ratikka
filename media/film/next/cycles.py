"""Positions in metres, bearing in radians. A tracking camera rides alongside the player."""
import shots as kit


def ride(name, beats, start, camera=None, season='summer', weather='clear', hour=14, speed=4):
    """Start at x, y, z, bearing. Camera offsets are forward, right, height and aim height in metres."""
    return dict(name=name, kind='cycle', frames=beats*kit.BEAT, fps=kit.FPS, seed=7,
                start=start, camera=camera, season=season, weather=weather, hour=hour, speed=speed)


square = [364.9, 5.5, 65.8, -1.52]
bridge = [237.8, 5.3, -805, -.074]
park = [343.88, 22.27, -1569.84, 2.23]
street = [176.51, 14.23, -110.32, -.053]
back = [-3.6, .75, 1.4, 1.05]
side = [.4, 3.2, .75, .9]


def sequence():
    places = [
        ride('t-shore', 2, [235.35, 1.31, 1629.87, -2.065], [1, 3.2, 1.1, 1], hour=19),
        ride('t-bay', 2, [-588, 2.83, -603.6, 1.521], side, 'autumn', hour=16),
        ride('t-baana', 2, [-1258.86, 5.49, 452.08, .199], [-1.6, -2.6, .75, .9]),
        ride('t-sports', 2, [-8953.4, 4, -902, 0], [3.4, .45, 1.25, 1], 'spring', speed=2.2),
        ride('t-tikkurila', 2, [5460, 17, -13932, 0], [2.4, 1.8, 1.6, 1], hour=11),
        ride('t-span', 3, [243.1, 5, -709, -.055], [.8, -3, 2.3, 1.1], hour=19),
        ride('t-below', 3, [-1277, 4.6, 543, 3.32], back, hour=11),
        ride('t-docks', 2, [1733, 3.5, -1962, 0], [1, 3, 1.3, 1], hour=10, speed=2),
        ride('t-night', 1, [-1256.5, 5.49, 440.3, .199], [1.8, 2.3, .9, .95], 'autumn', 'rain', 20.4),
        ride('t-library', 3, [-500.17, 3.28, -320.81, -1.674], [3, .25, 1.1, .95], 'spring'),
        ride('t-opera', 1, [-1078.99, 7.3, -1415.93, -.871], [2.4, 2, 1.25, 1], 'summer', hour=11, speed=1.6),
        ride('t-frost', 3, [-595.91, 29.11, -3193, -.251], back, 'winter', 'snow'),
        ride('t-setts', 3, [200.99, 13.6, -97.97, -1.636], [2.5, 1.25, 1.3, .92], 'summer', hour=22.3),
    ]

    swaps = [
        (1, 6, ride('t-keila', 2, [-6492, 4, -610, 0], back, 'spring', hour=11)),
        (2, 0, ride('t-east', 1, [1396.1, 5, -2219.8, 0], [1, 2.4, 1.1, .95], hour=15, speed=1)),
        (2, 3, ride('t-square', 1, [-7315.9, 6, -5470, 0], [2, -2, 1, 1], 'winter', 'snow')),
        (1, 4, ride('t-central', 2, [-182, 3, -106, 0], [2.6, -1, 1, .9], hour=18)),
    ]

    def grid(name, beats, tiles, columns, changes=()):
        return dict(name=name, kind='tiles', frames=beats*kit.BEAT, columns=columns,
                    tiles=[(0, i, shot) for i, shot in enumerate(tiles)]+list(changes))

    return [
        ride('borrow', 4, square, [-2.1, -5.6, 1.75, 2.05], hour=15.5, speed=0),
        ride('alongside', 4, [238.968, 5.3, -790, -.074], [.25, 3, 1.15, .85]),
        ride('leaves', 3, park, back, 'autumn', hour=10, speed=2.7),
        ride('track', 3, [325.56, 22.84, -1594.66, 1.515], [-2.4, .55, .4, .55], 'winter', 'snow', speed=2.2),
        ride('rain', 3, street, [-3.1, -.5, .82, .88], 'autumn', 'rain', 19.9),
        grid('four', 2, places[:4], 2), grid('nine', 3, places[4:], 3, swaps),
        ride('part', 2, [242.69, 2.84, -985.06, -.035], [-5, 2.4, 2.55, 1.15]),
    ]


START = """async shot=>{
 const {Bicycle}=await import('/core/cycling.js')
 const a=ratikka,s=a.stage,g=a.game,[x,y,z,bearing]=shot.start,pitch=-.29
 a.loading=true;a.playing=false
 Object.assign(a.settings,{live:false,season:shot.season,weather:shot.weather})
 await s.prepare({mode:'walk',key:'9-0',point:{x,y,z,bearing,pitch},time:shot.hour*3600})
 s.hold.end();await s.waitForScans()
 const p=g.walker
 Object.assign(p,{x,y:s.city.ground.surface(x,z,y).y,z,bearing,pitch})
 if(shot.name==='borrow'){
   const offer=g.bikeOffer()
   if(offer?.label!=='Take a bike')throw Error('Missing rack')
   const {changeStock}=await import('/travel/city-bikes.js')
   while(offer.station.bikes<offer.station.docks)changeStock(offer.station,1,offer.near)
   g.hire.use(offer,p,g.elapsed)
 }else{
   const {stations}=await import('/travel/city-bikes.js')
   g.hire.reset({station:stations.find(t=>t.bikes).id,index:0,ride:new Bicycle(bearing).save()})
 }
 g.bicycle.speed=shot.speed
 g.view=shot.camera?'follow':'walk'
 g.showAvatar=!!shot.camera
 const camera=()=>{
   if(!shot.camera)return
   // A free lens bypasses the update that normally places the avatar.
   Object.assign(s.lens.gait,{x:p.x,z:p.z,floor:p.y})
   const [ahead,right,h,target]=shot.camera,c=Math.cos(bearing),b=Math.sin(bearing)
   const dx=b*ahead+c*right,dz=-c*ahead+b*right
   s.lens.free={x:p.x+dx,y:p.y+h,z:p.z+dz,yaw:Math.atan2(dx,dz),pitch:Math.atan2(target-h,Math.hypot(dx,dz)),fov:48}
 }
 const pass=shot.name==='alongside'||shot.name==='part'
 const stageTram=i=>{
   if(!pass)return
   const tram=g.traffic.find(t=>t.key==='9-0'&&!t.run.work)
   if(!tram)throw Error('Missing line 9')
   tram.s=(shot.name==='part'?4795:4578)+10*i/shot.fps
   tram.speed=10
 }
 camera()
 stageTram(0)
 for(let i=0;i<24;i++){s.frame(0,{});if(i%3===0)await new Promise(requestAnimationFrame)}
 let frame=0
 window.rideFrame=async()=>{
   const dt=1/shot.fps
   if(shot.camera){
     g.snowy=shot.season==='winter'
     g.wetSetts=shot.weather==='rain'
     g.advance(dt,{forward:1})
     camera()
     stageTram(++frame)
   }
   s.frame(dt,shot.camera?{}:{forward:1})
   if(g.bicycle.fallen||s.city.failed.size)throw Error('Ride interrupted')
   return s.display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
 }
 return [p.x,p.y,p.z,s.display.api,a.settings.graphics]
}"""
