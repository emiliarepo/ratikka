import test from 'node:test'
import assert from 'node:assert/strict'
import {Priority,type Snapshot} from '../web/travel/signals.js'

// Every order in which trams can reach, wait at and leave the Hopealaakso junction, on the
// compiled Priority. One step is a second going by or one tram moving on, and any tram may
// dawdle for as long as it likes. Up to two trams follow each other on an arm with a signal.
type Movement=ConstructorParameters<typeof Priority>[0][number]
const line=(x0:number,z0:number,x1:number,z1:number)=>Array.from({length:21},(_,i):[number,number]=>[x0+(x1-x0)*i/20,z0+(z1-z0)*i/20])
const arms:Movement[]=[
  {key:'12-0',head:'west',entry:300,exit:340,axis:line(0,0,40,0)},
  {key:'12-1',head:'east',entry:300,exit:340,axis:line(40,-3.4,0,-3.4)},
  {key:'11-1',head:'west',entry:300,exit:340,axis:line(0,0,25,25)},
  {key:'11-0',head:null,entry:300,exit:340,axis:line(29,25,0,-3.4)}]
const meets=[[2,3],[3],[0],[0,1]]
// Metres to the head, speed and doors: on its way, braking for the signal, past the point where
// it could still stop, held, at the platform before the points, and in the junction, where a tram stays for a second at least.
const places:Record<string,[number,number,number]>={
  B:[45,8,0],R:[20,6.1,0],C:[30,8,0],H:[1,0,0],P:[7,0,1],J:[-10,8,0],K:[-30,8,0]}

interface Phase {open:boolean;since?:number;closing?:number;due?:number;call?:unknown}
// What a phase remembers: ages count only up to the point where they decide something, and the
// time a tram was due only by its order and by whether it has gone by.
type Memory=[open:boolean,since:number,closing:number,due:number,late:boolean]
interface State {trams:string[];car:boolean;phases:Memory[]}
type Edge=[to:number,arm:number,from:string,to:string]
const now=1000,signals=new Priority(arms)
const inner=signals as unknown as {last?:number;phases:Phase[]}
const road=[{kind:'car',x:0,z:3,yaw:0,speed:6},{kind:'car',x:20,z:-1,yaw:0,speed:0}]

function load({phases,trams}:State,later=false){
  inner.last=now
  // A second later whoever stands at a signal is overdue, and so is everyone before it.
  const late=later?Math.max(-1,...phases.map((m,i)=>trams[i]==='H'?m[3]:-1)):-1
  phases.forEach(([open,since,closing,due,was],i)=>Object.assign(inner.phases[i],{open,call:undefined,
    since:since<0?undefined:now-since,closing:closing<0?undefined:now-closing,
    due:due<0?undefined:(was||due<=late?now-1:now)+.001*(due+1)}))
}
function step(state:State,words:string[],car:boolean,seconds:number):State{
  load(state,seconds>0)
  const trams=seconds?words.map(w=>w.replace('J','K')):words
  const clock=now+seconds,traffic:Snapshot['traffic']=trams.flatMap((word,i)=>[...word].map((c,n)=>
    ({key:arms[i].key,uid:i+c+n,s:300-17-places[c][0],speed:places[c][1],doors:places[c][2]})))
  signals.update(clock,{mode:'walk',key:'',train:null,traffic},car?road:[])
  const dues=[...new Set(inner.phases.flatMap(p=>p.due===undefined?[]:[p.due]))].sort((a,b)=>a-b)
  return {trams,car,phases:inner.phases.map(p=>[p.open,p.since===undefined?-1:Math.min(1,clock-p.since),
    p.closing===undefined?-1:Math.min(2,clock-p.closing),p.due===undefined?-1:dues.indexOf(p.due),p.due!==undefined&&p.due<clock])}
}
const green=(i:number)=>signals.room({key:arms[i].key,s:300-17-45})===Infinity
function moves(state:State):[number,string][]{
  const out:[number,string][]=[]
  load(state)
  state.trams.forEach((word,i)=>{
    const headed=arms[i].head!==null,go=green(i),front=word.slice(0,-1),last=word.at(-1),alone=word.length===1
    // As everywhere, no tram enters rails that another tram stands on.
    const clear=!meets[i].some(j=>/[JK]/.test(state.trams[j]))
    if(!word)out.push([i,'B'])
    if(word==='K')out.push([i,''])
    if(headed&&(word==='J'||word==='K'))out.push([i,word+'B'])
    if(word.length===2&&word[0]==='K')out.push([i,word[1]])
    if(last==='B'){
      out.push([i,front+(go?'C':'R')])
      if(i===0&&alone)out.push([i,'P'])
    }
    if(!alone)return
    if(last==='R')out.push([i,go?'C':'H'])
    if(last==='P')out.push([i,'H'])
    if((last==='H'&&go||last==='C')&&clear)out.push([i,'J'])
  })
  return out
}
function explore(cars:boolean){
  const start:State={trams:arms.map(()=>''),car:false,phases:arms.map(()=>[false,-1,-1,-1,false])}
  const name=(s:State)=>s.trams.join()+(s.car?'!':'')+s.phases.map(([open,since,closing,due,late])=>
    String.fromCharCode(40+(open?1:0)+2*(since+1)+6*(closing+1)+24*(due+1)+120*(late?1:0))).join('')
  const found=new Map([[name(start),0]]),states=[start],edges:Edge[][]=[],origin:[number,string][]=[[-1,'']]
  const trace=(n:number)=>{const way:string[]=[];for(;n>0;n=origin[n][0])way.push(origin[n][1]);return way.reverse().join(', ')}
  for(let n=0;n<states.length;n++){
    const state=states[n],{trams,phases}=state,row:Edge[]=[]
    arms.forEach((arm,i)=>{
      for(const j of meets[i])if(phases[i][0]&&phases[j][0])assert.fail('conflicting signals are open after '+trace(n))
      if(arm.head!==null&&!phases[i][0]&&/[CJK]/.test(trams[i]))assert.fail(arm.key+' is past a signal at stop after '+trace(n))
    })
    const add=(to:State,arm:number,from:string,word:string)=>{
      const id=name(to)
      let m=found.get(id)
      if(m===undefined){found.set(id,m=states.length);states.push(to);origin.push([n,arm<0?word:arms[arm].key+' '+from+'>'+word])}
      row.push([m,arm,from,word])
    }
    add(step(state,trams,state.car,1),-1,'','1 s')
    for(const [i,word] of moves(state))if(word.length<=1||!cars)add(step(state,trams.map((w,j)=>j===i?word:w),state.car,0),i,trams[i],word)
    if(cars)add(step(state,trams,!state.car,0),-1,'','car')
    edges.push(row)
  }
  return {states,edges,trace}
}
/** Groups of states that can all reach each other without leaving `within`, last ones first. */
function groups(edges:Edge[][],within:(n:number)=>boolean){
  const count=edges.length,order=new Int32Array(count).fill(-1),low=new Int32Array(count),group=new Int32Array(count).fill(-1)
  const kept:number[]=[],all:number[][]=[]
  let next=0
  for(let root=0;root<count;root++)if(within(root)&&order[root]<0){
    const walk:[number,number][]=[[root,0]]
    order[root]=low[root]=next++;kept.push(root)
    while(walk.length){
      const top=walk[walk.length-1],[n]=top
      if(top[1]<edges[n].length){
        const [m]=edges[n][top[1]++]
        if(!within(m))continue
        if(order[m]<0){order[m]=low[m]=next++;kept.push(m);walk.push([m,0])}
        else if(group[m]<0)low[n]=Math.min(low[n],order[m])
        continue
      }
      walk.pop()
      if(walk.length){const up=walk[walk.length-1][0];low[up]=Math.min(low[up],low[n])}
      if(low[n]===order[n]){
        const members:number[]=[]
        for(let m=-1;m!==n;){m=kept.pop()!;group[m]=all.length;members.push(m)}
        all.push(members)
      }
    }
  }
  return {group,all}
}

test('no order of moves opens conflicting signals, also with road users on the track',()=>{
  const {states}=explore(true)
  assert.ok(states.length>2000,states.length+' states')
})
test('every arm gets its turn while other trams keep coming',()=>{
  const {states,edges,trace}=explore(false)
  assert.ok(states.length>10000,states.length+' states')
  // Trams without a signal are never held, so an endless row of them would keep everyone out.
  const own=edges.map(row=>row.filter(([,arm])=>arms[arm]?.head!==null))
  arms.forEach((arm,held)=>{
    if(arm.head===null)return
    const waits=(n:number)=>states[n].trams[held]==='H'&&!(states[n].phases[held][0]&&states[n].phases[held][2]<0)
    const {group,all}=groups(own,waits)
    // Most trams that go first across the way of this one, from each state on. Groups that lead on come later in the list.
    const first=new Map<number,number>()
    all.forEach((members,g)=>{
      let most=0,time=false
      const moved=new Set<number>(),idle=new Set<number>()
      for(const n of members){
        const able=new Set<number>()
        for(const [,i,from,word] of edges[n])if(i>=0&&from!==''&&word.length<2)able.add(i)
        for(const [m,i,,word] of own[n]){
          if(!waits(m))continue
          const enters=word==='J'&&meets[held].includes(i)?1:0
          if(group[m]===g){
            if(i<0)time=true
            else moved.add(i)
            if(enters)assert.fail(arms[i].key+' keeps '+arm.key+' waiting after '+trace(n))
          }else most=Math.max(most,(first.get(group[m])??0)+enters)
        }
        arms.forEach((_,i)=>{if(!able.has(i))idle.add(i)})
      }
      // Nobody who can go may stand still for good, so a loop needs every arm to move or be stopped.
      if(time&&arms.every((_,i)=>moved.has(i)||idle.has(i)))assert.fail(arm.key+' waits for good after '+trace(members[0]))
      first.set(g,most)
    })
    const most=Math.max(...first.values())
    assert.ok(most<=2,most+' trams go across before '+arm.key)
  })
})
