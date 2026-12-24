import type {CoastStation,Shaft,Spot,Walk} from './coast-plan.js'
import type {Finish,Pillar,Tiles} from './passages.js'

// The passages follow the map lines of Leppävaarankäytävä and HSL's station map. The walls, tiles,
// pillars and lamps follow photographs. Heights at the streets come from the height survey.
const underpass=['Leppävaarankäytävä','Albergapassagen'] as const
/** The passage floor, and the street over the Sello side. */
const FLOOR=4.5,STREET=9.2
/** The walls over stairs end inside the platform. */
const DECK=9.1
/** The bridge of Kehä I over the platforms. */
const KEHA=15.35

const brown='#8a6f5a',green='#37513f'
const floor:Tiles={size:[.3,.3],joint:'#6b5a4c',rows:[brown,brown,brown,brown,brown,brown,brown,green],grain:16}
const sand='#d3c19c',stripe='#54483f'
const inside:Finish={floor,ceiling:0xc9c7c0,
  wall:{size:[.3,.2],joint:'#b9aa8a',columns:[sand,sand,sand,sand,sand,sand,sand,stripe],grain:9}}
const ramp:Finish={floor:{size:[.6,.3],joint:'#77736d',rows:['#9b9790'],grain:14},ceiling:0xc9c7c0,
  wall:{size:[.9,.45],joint:'#77716a',rows:['#a59d92'],grain:20}}

const PILLARS=-7337.9
const pillars=Array.from({length:11},(_,i):Pillar=>{
  const at=[PILLARS,-5551+i*6.2] as const,towards=[PILLARS,-5400] as const
  return i%2?{at,size:[.75],colour:0x3a5744}:
    {at,size:[1.1,.5],towards,colour:0x3a5744,disc:{colour:i%4?0xc3c95a:0xd98f3d,towards:[-7345,at[1]],r:.42}}
})

/** Middle lines of the three platforms, east to west. */
const north=[[-7234.5,-5535.5],[-7401.6,-5557.6]] as const
const middle=[[-7237,-5514.6],[-7439,-5540.3]] as const
const south=[[-7239.4,-5495.7],[-7490.7,-5527.2]] as const
const on=([[x,z],[u,v]]:typeof north|typeof middle|typeof south,at:number):Spot=>[at,z+(v-z)*(at-x)/(u-x)]
const frames=[-7255,-7283,-7311,-7338,-7385].flatMap(x=>
  [[on(north,x),on(middle,x)] as const,[on(middle,x),on(south,x)] as const])
const hang=FLOOR+2.38
const sello={text:'Sello',sv:'Pikaratikka 15',arrow:'up'} as const

type Flat=readonly [x:number,z:number]
/** Covered stairs and a lift from a platform to the same landing, and the walk from there back west to the bridge. */
function gallery(lift:string,at:Flat,door:Flat,track:string,stairs:{id:string,foot:Flat,top:Flat,steps:number},walk:string,bridge:Flat):{walks:Walk[],shaft:Shaft}{
  const l=Math.hypot(door[0]-at[0],door[1]-at[1]),u=(door[0]-at[0])/l,v=(door[1]-at[1])/l
  // Metres out from the lift, and to the north.
  const spot=(out:number,north:number):Spot=>[at[0]+out*u-north*v,at[1]+out*v+north*u,KEHA]
  // The landing is as deep as people with a pram need to turn, and the stairs end at it.
  const {foot,top}=stairs,out=(p:Flat)=>(p[0]-at[0])*u+(p[1]-at[1])*v,t=(out(foot)-3.85)/(out(foot)-out(top))
  return {shaft:{id:lift,at,upper:KEHA,door,sameSide:true,to:['Kehä I',track]},walks:[
    {id:stairs.id,line:[foot,[foot[0]+t*(top[0]-foot[0]),foot[1]+t*(top[1]-foot[1]),KEHA]],width:2.6,steps:stairs.steps,glass:true},
    {id:walk,line:[spot(2.62,3.4),spot(2.62,-2.1)],width:2.5,rail:'round'},
    {id:walk,line:[spot(3.8,-.85),[...bridge,KEHA]],width:2.4,rail:true}]}
}
const galleries=[
  gallery('n6909017826',[-7126.9,-5520],[-7128.2,-5520.2],'Raide 1',{id:'w30926846',foot:[-7152.2,-5525.5],top:[-7127.9,-5522.1],steps:47},'w30926845',[-7144.5,-5521]),
  gallery('n3820791599',[-7127.2,-5498.4],[-7129,-5498.6],'Raiteet 2–3',{id:'w30926847',foot:[-7153.7,-5504.7],top:[-7128.5,-5500.7],steps:46},'w30926848',[-7145,-5499]),
  gallery('n3820791600',[-7127.4,-5481.5],[-7129.2,-5481.8],'Raide 4',{id:'w30926849',foot:[-7155.1,-5487.1],top:[-7129,-5483.9],steps:48},'w30926850',[-7145.6,-5482])]

export const leppavaara:CoastStation={name:'Leppävaara',sv:'Alberga',
  decks:['r21301390','r21301391','w225975280'],tracks:['1','2–3','4'],ownRoofs:true,
  ways:[{id:'w225975263',top:[-7359.3,-5559.9,9.1],foot:[-7345.4,-5557.9,FLOOR],width:3.2,steps:34,house:'w1043077400',to:underpass},
    {id:'w225975260',top:[-7367.2,-5531.1],foot:[-7353.4,-5529.2,FLOOR],width:3,steps:35,to:underpass},
    {id:'w1121705315',top:[-7370.6,-5510.9],foot:[-7356,-5508.9,FLOOR],width:2.2,steps:35,to:underpass}],
  rooms:[
    {id:'w464784091',height:2.7,finish:inside,
      rim:[[-7345.5,FLOOR,-5555.5],[-7334.4,FLOOR,-5555.5],[-7334.4,FLOOR,-5481.5],[-7334.4,FLOOR,-5471.2],[-7334.4,FLOOR,-5470.3],
        [-7345.5,FLOOR,-5470.3],[-7345.5,FLOOR,-5471.4],[-7345.5,FLOOR,-5476.4],[-7345.5,FLOOR,-5491.2],[-7345.5,FLOOR,-5494.8],
        [-7345.5,FLOOR,-5504],[-7345.5,FLOOR,-5512],[-7345.5,FLOOR,-5523.6],[-7345.5,FLOOR,-5532.9]],
      open:{0:DECK,2:true,6:true,8:true,10:true,12:true},
      lamps:[[[-7341.7,-5554.5],[-7341.7,-5471]],[[-7336.1,-5554.5],[-7336.1,-5483]]],
      pillars,lanes:[{line:[[-7336.1,-5555.5],[-7336.1,-5482.7]],width:3,colour:0x9c4a3c},{line:[[-7343.9,-5555.5],[-7343.9,-5471]],width:.3,colour:0x3f3a36}]},
    {id:'mouth',height:{walls:6.2},finish:ramp,
      rim:[[-7345.5,FLOOR,-5560.2],[-7334.4,FLOOR,-5560.2],[-7334.4,FLOOR,-5555.5],[-7345.5,FLOOR,-5555.5],[-7345.4,FLOOR,-5556.2],[-7345.4,FLOOR,-5559.6]],
      open:{0:true,1:true,2:true,4:true}},
    {id:'w225975267',height:2.7,finish:inside,
      rim:[[-7345.5,FLOOR,-5523.6],[-7345.5,FLOOR,-5532.9],[-7352.9,FLOOR,-5532.9],[-7353.18,FLOOR,-5530.79],[-7353.62,FLOOR,-5527.61],[-7354.2,FLOOR,-5523.6]],
      open:{0:true,3:DECK},lamps:[[[-7351.7,-5532],[-7351.7,-5524.5]]]},
    {id:'w225975271',height:2.7,finish:inside,
      rim:[[-7345.5,FLOOR,-5504],[-7345.5,FLOOR,-5512],[-7355.57,FLOOR,-5512],[-7355.84,FLOOR,-5510.09],[-7356.16,FLOOR,-5507.71],[-7356.6,FLOOR,-5504]],
      open:{0:true,3:DECK},lamps:[[[-7353,-5511],[-7353,-5505]]]},
    {id:'cycles',height:2.7,finish:inside,
      rim:[[-7345.5,FLOOR,-5491.2],[-7345.5,FLOOR,-5494.8],[-7358.4,FLOOR,-5494.8],[-7358.4,FLOOR,-5491.2]],
      open:{0:true},lamps:[[[-7346.5,-5493],[-7357.5,-5493]]]},
    {id:'w1003715919',height:2.7,finish:inside,
      rim:[[-7345.5,FLOOR,-5471.4],[-7345.5,FLOOR,-5476.4],[-7368,FLOOR,-5476],[-7368,FLOOR,-5471.4]],
      open:{0:true,2:true},lamps:[[[-7346.5,-5473.8],[-7367,-5473.7]]]},
    {id:'ratsusola',height:2.7,finish:inside,
      rim:[[-7368,FLOOR,-5471.4],[-7368,FLOOR,-5476],[-7398,6.16,-5474.9],[-7398,6.16,-5470.6]],
      open:{0:true,2:STREET+1},lamps:[[[-7369,-5473.6],[-7397,-5472.8]]]},
    {id:'ratsusola-ramp',height:{walls:STREET+1.05},finish:ramp,
      rim:[[-7398,6.16,-5470.6],[-7398,6.16,-5474.9],[-7453,9.42,-5473],[-7453,9.42,-5468.4]],
      open:{0:true,2:true}},
    {id:'east',height:2.7,finish:inside,
      rim:[[-7334.4,FLOOR,-5471.2],[-7334.4,FLOOR,-5481.5],[-7312,5.2,-5467.5],[-7309.3,5.6,-5460.5],[-7317.1,5.6,-5460.5],[-7323.4,4.9,-5468.6]],
      open:{0:true,3:STREET+1.7},lamps:[[[-7333,-5476],[-7315,-5463]]]},
    {id:'line-15',height:{walls:10.8},finish:ramp,
      rim:[[-7317.1,5.6,-5460.5],[-7309.3,5.6,-5460.5],[-7311,9.8,-5397.3],[-7318.8,9.8,-5397.3]],
      open:{0:true,2:true}}],
  walls:[{line:[[-7334.15,-5555.4],[-7312,-5552.5]],low:FLOOR-.3,high:8.7,width:.45}],
  walks:[
    // The real stairs have 53 steps and end at a bridge with a slight arch, which the map draws straight.
    {id:'w30926835',line:[[-7233.4,-5538.5],[-7211.7,-5535.6,KEHA]],width:3,steps:49,glass:true},
    {id:'w30926834',line:[[-7233.7,-5516],[-7212.4,-5513.3,KEHA]],width:3,steps:49,glass:true},
    {id:'w30926833',line:[[-7234.2,-5497.2],[-7212.9,-5494.5,KEHA]],width:3,steps:49,glass:true},
    {id:'w1136170700',line:[[-7211.7,-5535.6,KEHA],[-7202.8,-5533.8,KEHA]],width:3,rail:true},
    {id:'w1136170699',line:[[-7212.4,-5513.3,KEHA],[-7203.4,-5512.2,KEHA]],width:3,rail:true},
    {id:'w1136170698',line:[[-7212.9,-5494.5,KEHA],[-7204,-5493.3,KEHA]],width:3,rail:true},
    {id:'w737871691',line:[[-7206.3,-5531.5,KEHA],[-7202.9,-5531.05,KEHA]],width:2.6,rail:true},
    {id:'w461412340',line:[[-7207,-5508.8,KEHA],[-7203.5,-5508.35,KEHA]],width:2.6,rail:true},
    {id:'w1545398488',line:[[-7208.3,-5490.6,KEHA],[-7204.1,-5490.2,KEHA]],width:2.6,rail:true},
    ...galleries.flatMap(g=>g.walks),
    // The paving stops short of these two lifts.
    {id:'landing-1',line:[[-7128.2,-5519.8],[-7130,-5520]],width:2.4,rail:true},
    {id:'landing-4',line:[[-7346.7,-5507.7],[-7344.7,-5507.4]],width:2.7}],
  shafts:[{id:'n2348129169',at:[-7347.4,-5528.8],lower:FLOOR,door:[-7345.2,-5528.5],sameSide:true,to:['Raiteet 2–3','Leppävaarankäytävä']},
    {id:'n2348129135',at:[-7348,-5507.9],lower:FLOOR,door:[-7345.9,-5507.6],sameSide:true,to:['Raide 4','Leppävaarankäytävä']},
    {id:'n6909017830',at:[-7207.6,-5531.7],upper:KEHA,door:[-7201,-5530.8],to:['Kehä I','Raide 1']},
    {id:'n3820791601',at:[-7208.3,-5509],upper:KEHA,door:[-7201,-5508],to:['Kehä I','Raiteet 2–3']},
    {id:'n3820791598',at:[-7209.6,-5490.8],upper:KEHA,door:[-7202,-5490],to:['Kehä I','Raide 4']},
    ...galleries.map(g=>g.shaft)],
  roofs:[{id:'w179049897',width:7.6,from:north[0],to:north[1],glass:true},
    {id:'w179049895',width:7.8,from:middle[0],to:middle[1],glass:true},
    {id:'w179049896',width:7.6,from:south[0],to:south[1],glass:true}],
  frames,
  covers:[{from:[-7313.2,-5460.5,5.6],to:[-7314.9,-5397.3,9.8],width:7.4,top:13}],
  fronts:[{line:[[-7345,-5470.45,FLOOR],[-7334.9,-5470.45,FLOOR]],towards:[-7340,-5480],height:2.55}],
  // Where the platform ends above the ground.
  fences:[[[-7126.05,-5496.75],[-7126.05,-5501.88]],[[-7126.05,-5501.88],[-7135.33,-5503.64]]],
  screens:[{room:'w464784091',side:13,at:4},{room:'w464784091',side:11,at:5},{room:'w464784091',side:7,at:5}],
  signs:[
    {at:[-7340,-5555.6,8.1],towards:[-7340,-5570],width:4.4,text:'Leppävaara',sv:'Alberga',flat:true},
    {at:[-7341.7,-5552.6,hang],towards:[-7341.7,-5500],width:2.3,text:'Raide 1',sv:'Spår 1',arrow:'left',back:sello},
    {at:[-7341.7,-5535.4,hang],towards:[-7341.7,-5570],width:2.3,text:'Raiteet 2–3',sv:'Spår 2–3',arrow:'right'},
    {at:[-7341.7,-5514.4,hang],towards:[-7341.7,-5570],width:2.3,text:'Raide 4',sv:'Spår 4',arrow:'right'},
    {at:[-7343.4,-5483.5,hang],towards:[-7343.4,-5570],width:2.3,text:'Ratsusola',sv:'Ryttarpasset',arrow:'right',back:{text:'Turuntie',sv:'Åbovägen',arrow:'up'}},
    {at:[-7340.2,-5483.5,hang],towards:[-7340.2,-5570],width:2.3,text:'Pikaratikka 15',sv:'Snabbspårväg 15',arrow:'left',back:{text:'Raiteet 1–4',sv:'Spår 1–4',arrow:'up'}},
    {at:[-7340,-5470.7,6.85],towards:[-7340,-5480],width:2.2,text:'SELLO',colour:'#b3202c',flat:true},
    {at:[-7314.9,-5397.1,12.5],towards:[-7314.9,-5380],width:3.6,text:'Leppävaara',sv:'Alberga',arrow:'up',flat:true},
    {at:[-7453.3,-5470.7,12],towards:[-7470,-5470.8],width:4.4,text:'Leppävaara',sv:'Alberga',arrow:'up',ground:STREET}],
  houses:['w466906441','w225975276','w1387163722','w1387163723','w1545398483','w1545398484','w1545398485','w1545398486','w426085845',
    'w179049895','w179049896','w179049897']}
