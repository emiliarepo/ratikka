import {bucketPart} from './props.js'
import {sides,transform,V} from '../people/kit.js'
import {beat,blend,glance,Mover,towards,type Scene} from './staging.js'

const SIZES=[12,20,30],STOCK=4,PAST=-3.7
const SERVED=[4,9,14] as const
// The queue folds twice. The head is by the table.
const FOLDS=[[-4.3,-2],[4.3,-2],[4.3,.2],[-4.3,.2],[-4.3,2.4],[4.3,2.4]] as const
/** The nth place in the queue, a metre apart. */
export function queuePlace(n:number){
  for(let i=1;i<FOLDS.length;i++){
    const [ax,az]=FOLDS[i-1],[bx,bz]=FOLDS[i],d=Math.hypot(bx-ax,bz-az)
    if(n<=d||i===FOLDS.length-1)return {x:ax+(bx-ax)*n/d,z:az+(bz-az)*n/d,yaw:towards(bx,bz,ax,az)}
    n-=d
  }
  throw Error('An empty queue')
}

/**
 * People queue for free buckets. The last one goes to somebody who only came
 * to ask what the queue was for. The queue stays, on principle.
 */
export const ampari:Scene={
  id:'ampari',station:'Kivistö',x:-5420,y:55.48,z:-16190,yaw:.5,room:7.4,length:44,
  gate:{fromHour:8,toHour:18},
  build(part){
    const bucket=bucketPart(part,STOCK)
    const table=part(1,({box,rod})=>{
      box(0xe9e4d6,0,.78,0,.7,.05,1.5)
      for(const s of sides)for(const k of sides)rod(0x8b9298,new V(s*.28,0,k*.66),new V(s*.28,.77,k*.66),.02)
      box(0x2f9e5b,.36,.55,0,.02,.36,1.3)
    })
    let queue:Mover[]|undefined
    const happy:Mover[]=[],asker=new Mover(6.2,PAST,Math.PI/2)
    return ({t,dt,clock,base,player,floor,crowd,cast,say})=>{
      queue??=Array.from({length:SIZES[crowd]},(_,n)=>{const p=queuePlace(n);return new Mover(p.x,p.z,p.yaw)})
      if(happy.length<SERVED.length&&t>SERVED[happy.length]+1.4)happy.push(queue.shift()!)
      const gone=happy.length
      for(const [i,m] of happy.entries()){
        if(m.to(1.8-i*1.4,-5.8,1.3,dt))m.face(Math.PI+.3*(i-1),dt)
      }
      for(const [n,m] of queue.entries()){
        const p=queuePlace(n)
        // The gap travels down the queue a little at a time.
        if(t>(SERVED[gone-1]??0)+1.8+n*.09&&!m.to(p.x,p.z,1,dt))continue
        m.stop(dt);m.face(p.yaw,dt)
      }
      const leaving=t>31.5
      if(t>15&&!leaving)asker.to(-4.5,PAST,1.35,dt)
      if(leaving)asker.to(6.2,PAST,1.15,dt)
      if(t>23.6&&!leaving){asker.stop(dt);asker.face(towards(asker.x,asker.z,-6.4,-2),dt)}
      if(t>24)say('Anteeksi, mitä täällä jonotetaan? · Excuse me, what is this queue for?')
      if(t>27)say('Tätä. Se oli viimeinen. · This. That was the last one.')
      if(t>31.5)say('Kiitos. En minä… no, kiitos. · Thank you. I didn’t… well, thank you.')
      if(t>37)say('Tuleeko niitä lisää? · Will there be more?')
      if(t>39.5)say('Ei. · No.')

      const served=SERVED.findIndex(at=>t>at&&t<at+1.8),last=t>27&&t<30
      const giving=served>=0?beat(t,SERVED[served],SERVED[served]+1.8,.6):last?beat(t,27,30,.7):0
      const give=blend([.18,.95,-.25],[last?.5:0,1.05,-.55],giving)
      cast(98,{x:-6.45,z:-2,yaw:-Math.PI/2,pose:'stand',hands:giving?{right:give,left:[-.18,.98,-.25]}:undefined,
        look:[t>24&&t<31?-.5:0,t>39.5&&t<41?.12*Math.sin(clock*7):-.05]})
      const tail=queue[queue.length-1],head=queue[0]
      const behind=player&&Math.hypot(player.x-tail.x,player.z-tail.z)<2.4
      const pushy=player&&!behind&&Math.hypot(player.x+5,player.z+2.6)<1.9
      if(behind)say('Jonon pää on tässä. · The queue ends here.')
      if(pushy)say('Täällä on jono. · There is a queue.')
      const watching=beat(t,27,60,.8)
      for(const [n,m] of queue.entries()){
        const look=player&&(behind&&m===tail||pushy&&n<4)?glance(m,player.x,player.z):
          watching?glance(m,asker.x,asker.z).map(a=>a*watching) as [number,number]:
          m===head&&t>37?[0,0] as const:undefined
        cast(n+gone+1,{...m.figure,look})
      }
      const holds=(m:Mover,n:number,lift=0)=>{
        const f=m.figure,at=[.27,.74+lift,-.08-lift*.5] as const
        cast(n,{...f,hands:{right:at},look:lift?[-.2,-.35]:undefined})
        bucket(transform(base,m.x,floor(m.x,m.z),m.z,0,m.yaw),undefined,...at)
      }
      // They admire what they came for.
      for(const [i,m] of happy.entries())holds(m,i+1,m.speed<.1?.24*beat(Math.sin(clock*.5+i*2),.1,2,.4):0)
      if(t>28.6)holds(asker,99,!leaving?.24:0)
      else cast(99,asker.figure)
      const left=STOCK-gone-(served>=0&&served===gone?beat(t,SERVED[served]+.5,99,.01):0)-(t>27.6?1:0)
      const x=-5.55,y=floor(x,-2)
      table(base,undefined,x,y,-2)
      for(let i=0;i<Math.max(0,Math.round(left));i++)bucket(base,undefined,x,y+1.14+i*.09,-2.3)
    }
  }
}
