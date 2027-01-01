import {Mesh,PlaneGeometry,type Group} from 'three'
import {group,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {clearance} from './coast-clearance.js'
import {boardMaterial} from './platform-boards.js'

/** A way in from the street: its threshold, the direction out of the station, and where its sign stands. */
interface Entrance {at:Point,out:readonly [x:number,z:number],sign?:Point}
interface Named {name:string,sv:string,ways:readonly Entrance[]}
const way=(x:number,y:number,z:number,u:number,v:number,sign?:Point):Entrance=>({at:[x,y,z],out:[u,v],...sign&&{sign}})

/** The entrances of the Ring Rail stations that have no name on the building. The signs stand on open ground beside the way. */
export const entrances:readonly Named[]=[
  {name:'Puistola',sv:'Parkstad',ways:[
    way(4983,17.78,-11711.3,.215,-.977,[4986.1,18.02,-11710.6]),
    way(4959.9,17.7,-11711.4,.215,-.977,[4965.3,17.69,-11722.2]),
    way(5013.5,13.45,-11678.6,.977,.215,[5015.1,13.57,-11681.1]),
    way(5083.6,13.95,-11955.9,.975,.224,[5084.2,14.15,-11958.6]),
    way(5035.9,14.1,-11976.3,-.975,-.224,[5036.5,14.1,-11979])]},
  {name:'Tikkurila',sv:'Dickursby',ways:[
    way(5478.1,19.75,-13889,-.224,.975,[5481.4,19.99,-13888.2]),
    way(5381.8,18.8,-13620.6,.224,-.975,[5384.8,18.87,-13620.2]),
    way(5545.6,19.55,-13694.7,.975,.224,[5546.2,19.55,-13697.4]),
    way(5475.7,15.15,-13582.5,.975,.224,[5476.3,15.19,-13585.2]),
    way(5547.9,14.95,-13896.8,.975,.224,[5547.3,15.04,-13894.1]),
    way(5525.4,19.72,-13742.9,0.224,-0.975,[5527.8,19.7,-13742.3]),
    way(5419.2,19.6,-13692.8,-0.693,0.721,[5417.0,19.6,-13695.7]),
    way(5417.8,18.95,-13582.1,-0.224,0.975,[5415.4,18.95,-13582.6])]},
  {name:'Hiekkaharju',sv:'Sandkulla',ways:[
    way(5687.3,24.94,-14770.8,-.224,.975,[5684.6,24.83,-14771.4]),
    way(5732.9,21.32,-15042.8,-.975,-.224,[5733.5,21.37,-15045.5]),
    way(5733.5,20.3,-14778.7,.975,.224,[5734.1,20.9,-14781.4])]},
  {name:'Käpylä',sv:'Kottby',ways:[way(-66.2,31.55,-5489,.63,.777,[-67.9,31.54,-5486.3])]},
  {name:'Tapanila',sv:'Mosabacka',ways:[
    way(4508.7,27.45,-10276.9,-.86,-.51,[4507.2,27.51,-10274.5]),way(4677.4,17.5,-10436.1,-.51,.86,[4675,17.79,-10437.5])]},
  {name:'Oulunkylä',sv:'Åggelby',ways:[
    way(1027.9,18.2,-6338.6,.715,.699,[1025.9,18.57,-6336.6]),
    way(984.7,17.66,-6380.8,-.715,-.699,[982.3,17.65,-6378.4]),
    way(1161.6,17.3,-6563.1,-.715,-.699,[1159.7,17.3,-6561.1]),
    way(1205.7,17.6,-6520.9,.715,.699,[1203.8,17.39,-6518.9])]},
  {name:'Pukinmäki',sv:'Bocksbacka',ways:[
    way(2497.67,9.54,-7894.63,-.688,.725),
    way(2566.2,8.35,-8005.4,-.725,-.688,[2563.5,8.45,-8004.1]),
    way(2655.1,8.4,-8058,-.688,.725,[2651.7,8.26,-8058.5]),
    way(2740.1,10.15,-8117.4,.725,.688,[2738.2,10.05,-8115.4])]},
  {name:'Malmi',sv:'Malm',ways:[
    way(3610.1,17.4,-9096.5,-.675,.738,[3612.2,17.24,-9094.7]),
    way(3531.8,24.45,-8959.6,-.675,.738,[3532,24.44,-8965]),
    way(3494.2,17.7,-8927,-.675,.738,[3496.3,17.67,-8925.1]),
    way(3659.9,17.15,-9085.9,.675,-.738,[3659.1,16.62,-9081.2])]},
  {name:'Pohjois-Haaga',sv:'Norra Haga',ways:[
    way(-3434.6,22.94,-6739.4,.92,.393,[-3430.7,22.94,-6740.8]),
    way(-3470.5,22.94,-6754.7,-.92,-.393,[-3469.4,22.74,-6757.3])]},
  {name:'Kannelmäki',sv:'Gamlas',ways:[
    way(-3793.2,25.12,-7784.1,.541,-.841,[-3795.6,25.36,-7785.6]),
    way(-3792.3,24.76,-7740.4,-.541,.841,[-3796.8,24.83,-7738.6]),
    way(-3906.4,19,-7845.8,.541,-.841,[-3908.2,18.91,-7848.2])]},
  {name:'Malminkartano',sv:'Malmgård',ways:[
    way(-4610.6,23.31,-8730.2,.432,.902,[-4608.1,23.38,-8731.4]),
    way(-4625,23.31,-8723.3,.432,.902,[-4627.5,23.27,-8722.1]),
    way(-4784.6,22.85,-9111.5,-.432,-.902,[-4788.2,22.93,-9109.8]),
    way(-4809.2,22.85,-9099.7,-.432,-.902,[-4806.7,22.67,-9100.9])]},
  {name:'Huopalahti',sv:'Hoplax',ways:[
    // The railway sign stands on the tram platform beside the opening.
    way(-2961.02,16.96,-5418.53,-.812,-.584,[-2963.65,17.22,-5417.09]),
    way(-2970.9,17.23,-5425.6,-.584,.812),
    way(-2849.8,17.39,-5341.9,-.584,.812,[-2848.4,17.55,-5337.7]),
    way(-2828.5,17.93,-5371.5,.584,-.812,[-2820.7,18.18,-5376.3]),
    way(-3051,19.04,-5548.1,.584,-.812,[-3048.1,19.68,-5546]),
    way(-3093.7,22.1,-5515.6,-.812,-.584,[-3097,22.49,-5514.5])]},
  {name:'Louhela',sv:'Klippsta',ways:[way(-5162.2,31.4,-11444,-.245,-.97,[-5164.9,31.54,-11443.3])]},
  {name:'Martinlaakso',sv:'Mårtensdal',ways:[way(-5137,34.9,-12216.4,.062,-.998,[-5134.1,34.87,-12217.2])]},
  {name:'Myyrmäki',sv:'Myrbacka',ways:[
    way(-5034.5,31.19,-10338,0,-1,[-5031.7,30.65,-10338]),
    way(-5053.5,31.45,-10338,0,-1,[-5056.3,31.52,-10338])]}
]

/** Metres that stay free of plants, inwards and outwards from the threshold and across the way. */
const INSIDE=4,AHEAD=12,ACROSS=7
/** Metres inwards where the map may draw the wall of the bank across a passage, and the width of the passage. */
const PASSAGE=14,WIDTH=4.6
/** Tells which plants would hide a way in or stand in it, and opens the walls of the bank that cross one. */
export function openWays(){
  const strips=(inside:number,ahead:number,width:number)=>clearance(entrances.flatMap(({ways})=>ways.map(({at:[x,y,z],out:[u,v]})=>{
    const spot=(s:number,r:number)=>[x+u*s-v*r,z+v*s+u*r] as const,r=width/2
    return {outline:[spot(-inside,-r),spot(ahead,-r),spot(ahead,r),spot(-inside,r)],low:y,high:y,floor:()=>y}
  })))
  return {plant:strips(INSIDE,AHEAD,ACROSS).plant,retaining:strips(PASSAGE,1,WIDTH).retaining}
}

/** An entrance belongs to the station with a platform this near. */
const NEAR=140
const blue=0x1c3f8f,steel=0x8b9195
/** The blue station sign of the railway: a train above both names, on a post beside the way. */
export function entranceSigns(islands:readonly {points:readonly Point[]}[],m:Batch,root:Group){
  const near=({at:[x,,z]}:Entrance)=>islands.some(i=>i.points.some(p=>Math.hypot(p[0]-x,p[2]-z)<NEAR))
  for(const {name,sv,ways} of entrances){
    const signs=ways.filter(w=>w.sign&&near(w))
    if(!signs.length)continue
    const face=new PlaneGeometry(1.02,1.44),board=group(name+' · sisäänkäynnit')
    const print=boardMaterial(256,362,c=>{
      c.fillStyle='#1c3f8f';c.fillRect(0,0,256,362)
      c.fillStyle='white'
      // A train that comes out of the corner, on its rails.
      c.beginPath()
      c.moveTo(40,74);c.lineTo(150,42);c.quadraticCurveTo(206,50,216,112);c.lineTo(214,150)
      c.quadraticCurveTo(200,176,164,180);c.lineTo(112,150);c.lineTo(40,112);c.closePath();c.fill()
      c.lineWidth=9;c.strokeStyle='white'
      for(const [a,b] of [[96,60],[168,120]] as const){c.beginPath();c.moveTo(a+18,176);c.lineTo(b,222);c.stroke()}
      c.beginPath();c.moveTo(82,206);c.lineTo(156,210);c.stroke()
      c.fillStyle='#1c3f8f'
      c.beginPath();c.moveTo(126,70);c.lineTo(178,64);c.lineTo(198,108);c.lineTo(136,116);c.closePath();c.fill()
      for(const x of [52,76,100])c.fillRect(x,84-(x-52)*.2,16,22)
      c.fillStyle='white';c.textAlign='center'
      c.font='bold 42px Arial';c.fillText(name,128,284,236)
      c.font='38px Arial';c.fillText(sv,128,334,236)
    })
    for(const {sign,out:[tx,tz]} of signs)if(sign){
      const p:LinePose={x:sign[0],y:sign[1],z:sign[2],tx,tz}
      m.post(xyz(p,0,-.3,0),.055,4.75,steel)
      m.axis(p,0,3.7,.09,1.08,1.5,.07,blue)
      for(const side of [-1,1]){
        const mesh=new Mesh(face,print)
        mesh.position.set(...xyz(p,0,3.7,.09+side*.038))
        mesh.rotation.y=Math.atan2(side*tx,side*tz)
        board.add(mesh)
      }
    }
    const clean:unknown=board.userData.dispose
    board.userData.dispose=()=>{if(typeof clean==='function')clean();face.dispose();print.map?.dispose();print.dispose();board.clear()}
    root.add(board)
  }
}
