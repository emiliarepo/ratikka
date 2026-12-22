import {xyz,type Point,type LinePose} from '../../render/mesh.js'

type XY=[number,number]
export type Run=LinePose & {length:number,rise:number}
export function run([x,y,z]:Point,[u,h,v]:Point):Run{
  const length=Math.hypot(u-x,v-z)
  return {x,y,z,tx:(u-x)/length,tz:(v-z)/length,length,rise:h-y}
}
export const end=(p:Run,r=0,s=0)=>xyz(p,r,p.rise,p.length+s)
const at=([x,z]:XY,y:number):Point=>[x,y,z]

type Entrance={
  name:string,sv:string,station:'Aviapolis'|'Lentoasema',platform:Run,
  hall:Point[],flights:Run[],street:Point[],shells:string[]
}

function aviapolis(north:boolean):Entrance{
  const platform=north?run([660.5,7.26,-15063.4],[669.2,15.5,-15073.8]):
    run([553.5,7.26,-14944.4],[544.1,15.5,-14935.7])
  const upper=north?run([705.9,15.5,-15079.9],[737.2,47.08,-15146.2]):
    run([543.9,15.5,-14860.8],[512.4,43.79,-14794.3])
  const bends:XY[]=north?[[672.5,-15077.3],[677.5,-15074.3],[695.9,-15068.7],[700.9,-15070.6]]:
    [[538.1,-14930],[539.5,-14924],[549.1,-14879.4]]
  return {station:'Aviapolis',name:north?'Aviabulevardi':'Tikkurilantie',sv:north?'Aviabulevarden':'Dickursbyvägen',
    platform,hall:[end(platform),...bends.map(p=>at(p,15.5)),xyz(upper)],flights:[upper],
    street:[end(upper),end(upper,0,19)],shells:north?['275038601','394075078']:['275038602','454920379']}
}

function airport(terminal:boolean):Entrance{
  const platform=terminal?run([1296.1,8.01,-16324],[1302.1,16.3,-16336.7]):
    run([1240.6,8.01,-16209.5],[1234.3,16.3,-16196.8])
  if(terminal){
    const first=run([1264.5,16.3,-16374.5],[1234.1,33,-16346.4])
    const last=run([1230.2,33,-16350.4],[1261,49.5,-16378])
    return {station:'Lentoasema',name:'Lentoasema',sv:'Flygplatsen · Airport',platform,
      hall:[end(platform),[1304,16.3,-16341],[1292.7,16.3,-16344.7],xyz(first,0,0,-3.6)],
      flights:[first,last],street:[end(last),[1264,49.5,-16381],[1229.5,49.09,-16418.6],[1217.1,49.09,-16407.3],[1212.2,49.09,-16402.8]],
      shells:['1005656122','1006102638']}
  }
  const first=run([1238.3,16.3,-15997.8],[1224,24.15,-16013.5])
  const second=run(end(first,4.4),xyz(first,4.4,15.7))
  const third=run(xyz(first,0,15.7),xyz(first,0,23.55,first.length))
  const last=run(xyz(first,4.4,23.55,first.length),xyz(first,4.4,31.4))
  return {station:'Lentoasema',name:'Tietotie',sv:'Datavägen',platform,
    hall:[end(platform),[1231,16.3,-16191],[1216,16.3,-16172],[1209,16.3,-16034],[1222,16.3,-16008],[1233,16.3,-15993.5],xyz(first,0,0,-3.6)],
    flights:[first,second,third,last],street:[end(last),[1241,47.7,-15994.8],[1235.4,47.7,-15995],[1231.8,47.7,-15991.7]],
    shells:['355761291']}
}

export const entrances=[aviapolis(false),aviapolis(true),airport(false),airport(true)]
