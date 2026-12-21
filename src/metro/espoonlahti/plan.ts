import type {Point} from '../stations/frame.js'

// Design levels only. u points out of each end, w towards the lift passage.
export const platform=-13.5,hall=13.2,square=22.37,solmutori=20
export const rise=hall-platform,run=rise*Math.sqrt(3)+2*.55+1.05
export const foot=3.5,head=foot+run,centre=-2,roof=4.19
export const cars=[1.9,4.1],depth=1.15
export const transfer={u:68,w:-28.8}
export const opening={left:-5.2,right:4.8,height:roof}
type Corner=[number,number]
export type Letter='A'|'B'|'C'|'D'
export interface StreetFit {
  entrance:string
  point:Point
  outward:number
  halfWidth:number
  clearApron:number
  pavementY?:number
}

export function endPlan(west:boolean,near:Corner,far:Corner,plan:(x:number,z:number)=>Corner,
  world:(u:number,y:number,w:number)=>Point,fits:readonly StreetFit[]){
  function door(label:Letter,entrance:string,streetName:string,x:number,y:number,z:number,du:number,dw:number){
    const [u,w]=plan(x,z),halfWidth=1.5
    const at=(d:number,v=0):Corner=>[u+du*d-dw*v,w+dw*d+du*v]
    const [a,,b]=world(u+du,y,w+dw)
    const outward=Math.atan2(a-x,z-b)
    const fit=fits.find(f=>f.entrance===entrance&&Math.hypot(f.point[0]-x,f.point[2]-z)<.12&&
      Math.abs(f.point[1]-y)<.1&&Math.cos(f.outward-outward)>.995&&
      (f.pavementY===undefined||Math.abs(f.pavementY-y)<1.5)&&Number.isFinite(f.halfWidth)&&f.halfWidth>=halfWidth&&Number.isFinite(f.clearApron)&&f.clearApron>=3)
    const local=(i:number,j:number):Corner=>[(i-u)*du+(j-w)*dw,(j-w)*du-(i-u)*dw]
    const height=(d:number)=>y+((fit?.pavementY??y)-y)*Math.max(0,d)/3
    return {label,entrance,streetName,u,w,y,at,local,open:!!fit,height,halfWidth,outward,point:world(u,y,w)}
  }
  const low=west?door('D','n9610710880','Espoonlahdenkatu',-16195.54,12.27,2123.469,0,1):
    door('B','n9610710878','Espoonlahdenkatu',-16078.275,12.87,2250.828,0,1)
  const du=.465,dw=-Math.sqrt(1-du*du)
  const high=west?door('C','n9620280839','Espoonlahdentori',-16299.807,square,2172.881,du,dw):
    door('A','n9620280842','Solmutori',-16087.213,solmutori,2339.537,0,-1)
  const lift=west?31.9:29.5
  const lower=lift-depth,upper=lift+depth
  const bank=west?{u:80.8,w:-39.4,du,dw,lanes:3,run:18.1}:{u:86.55,w:6,du:1,dw:0,lanes:2,run:14.9}
  const half=bank.lanes*.9
  function lane(d:number,v:number):Corner{
    return [bank.u+bank.du*d-bank.dw*v,bank.w+bank.dw*d+bank.du*v]
  }
  const branch:Corner[]=west?
    [[58,-13],[65,-27.65],[66.85,-27.65],[69.15,-27.65],lane(-bank.run,-half),lane(-bank.run,half),[59,-4.8],[59,5.2]]:
    [[54,-13],[59,-13],[59,3],lane(-bank.run,-half),lane(-bank.run,half),
     [71.65,8.85],[82.85,8.85],[82.85,11.15],[58,11.15]]
  const junction=west?47.5:35.6
  const hallPlan:Corner[]=[[upper,.8],[head,.8],[head,-4.8],
    [54,-4.8],[west?55.5:54,-8],near,far,...branch,
    [junction+2.6,36],[junction-2.6,36],[53,5.2],[upper,5.2]]
  const top:Corner[]=west?
    [[66.85,-29.95],[65.6,-34],[74,-45],high.at(-4,-2.5),high.at(0,-2.5),high.at(0,2.5),
     high.at(-4,2.5),[85,-42],lane(0,half),lane(0,-half),[69.15,-29.95]]:
    [lane(0,-half),[91,4],high.at(-4,-2.5),high.at(0,-2.5),high.at(0,2.5),
     high.at(-4,2.5),[98,11.15],[85.15,11.15],[85.15,8.85],lane(0,half)]
  const slope=(w:number)=>hall+(low.y-hall)*(w-36)/(low.w-36)
  function deck(y:number,plan:Corner[],passages:number[],lifts:number[],height?:(w:number)=>number){
    return {y,plan,open:[...passages,...lifts],lifts,height}
  }
  const floors=[
    deck(platform,[[0,-4.8],[foot,-4.8],[foot,.8],[lower,.8],[lower,5.2],[0,5.2]],[1,5],[3]),
    deck(hall,hallPlan,[1,5,west?11:10,hallPlan.length-4],[west?9:13,hallPlan.length-1]),
    deck(high.y,top,west?[4,8]:[3,9],[west?10:7]),
    deck(low.y,[[junction+2.6,36],low.at(0,-2.5),low.at(0,2.5),[junction-2.6,36]],[1,3],[],slope),
  ]
  return {lift,floors,low,high,bank,lane,slope,junction}
}
export type EndPlan=ReturnType<typeof endPlan>

// Door-normal distance and distance southeast along Lippulaiva, in metres.
// OSM 1233502864 and 1046825677. The open end meets Merenkulkijanpolku.
// Espoo 6793/016 shows +20.2 on the upper walk, +17.8 below the steps.
// Retain the estimated +20 sill and meet the V3 path at +18.4.
export const plaza=[
  {y:solmutori,plan:[[0,-10.4],[3.8,-10.4],[3.8,-29],[17.7,-29],[17.7,-25.5],[15.8,-24],
    [9.4,-9],[8.4,-6],[10,-5],[9.7,0],[11.5,4],[17.5,4],[15.5,9.8],[13,13],
    [12.5,17],[0,17],[0,6.4]] as Corner[],open:[0,1,10,16],height:(_v:number)=>solmutori},
  {y:solmutori,plan:[[11.5,4],[16,0],[20.5,-11],[23,-14],[28,-14],[24,-8],[20,3],[17.5,4]] as Corner[],
    open:[3,7],height:(v:number)=>solmutori-(4-v)*1.6/18},
]

export const piers:Corner[]=[[6,-24],[14,-26],[6,-13],[6,-3],[6,6],[10,14]]
