// GTFS times can be rounded to a minute and even give two adjacent arrivals the
// same timestamp. Build a physically monotone running chart before interpolation.
import {clamp,mix,mod} from './route.js'
const DAY=86400
const upperBound=(arr,t)=>{
  let lo=0,hi=arr.length
  while(lo<hi){const m=(lo+hi)>>1;if(arr[m]<=t)lo=m+1;else hi=m}
  return lo
}

class RunSection {
  constructor(route,index){
    this.start=route.stops[index].s
    this.length=route.stops[index+1].s-this.start
    const n=Math.ceil(this.length/1.5)
    this.ds=this.length/n
    this.v=new Float64Array(n+1)
    this.t=new Float64Array(n+1)
    for(let j=1;j<n;j++){
      const pose=route.pose(this.start+j*this.ds)
      const limit=Math.min(pose.limit/3.6*.991,Math.sqrt(1.02/Math.max(.0005,Math.abs(pose.curvature))))
      const acceleration=clamp(1.11-pose.grade*7,.7,1.2)
      this.v[j]=Math.min(limit, Math.sqrt(this.v[j-1]**2+2*this.ds*acceleration))
    }
    for(let j=n-1;j>0;j--){
      this.v[j]=Math.min(this.v[j],Math.sqrt(this.v[j+1]**2+2*this.ds*1.04))
    }
    for(let j=1;j<=n;j++)this.t[j]=this.t[j-1]+2*this.ds/(this.v[j-1]+this.v[j])
    this.minimum=this.t[n]
  }

  at(elapsed,duration){
    const scale=this.minimum/duration
    const t=clamp(elapsed*scale,0,this.minimum)
    const i=clamp(upperBound(this.t,t)-1,0,this.t.length-2)
    const dt=t-this.t[i],v=this.v[i]
    const a=(this.v[i+1]-v)/(this.t[i+1]-this.t[i])
    return {s:this.start+i*this.ds+dt*(v+.5*dt*a),speed:(v+dt*a)*scale,acceleration:a*scale*scale}
  }
}

export class RunningChart {
  constructor(route){
    this.route=route
    this.legs=route.stops.slice(1).map((_,i)=>new RunSection(route,i))
    this.minimum=this.legs.reduce((s,l)=>s+l.minimum,0)+Math.max(0,this.legs.length-1)*12
  }

  bind(trip){
    const start=trip.departures[0],arrive=[start-29],depart=[start]
    // Keep the published time at origin. Recover minutes lost to rounding where
    // possible, respecting minimum running time and an actual stop at each island.
    this.legs.forEach((leg,j)=>{
      const end=j+1,terminal=end===this.legs.length
      const dwell=terminal?38:14
      const goal=trip.arrivals[end]-(terminal?0:6)
      const t=Math.max(depart[j]+leg.minimum,Math.min(goal,depart[j]+leg.minimum*1.5))
      arrive.push(t)
      depart.push(Math.max(t+dwell, Math.min(t+36,trip.departures[end]+5)))
    })
    return {id:trip.trip_id,start,arrive,depart,trip}
  }

  sample(run,t){
    const i=clamp(upperBound(run.arrive,t)-1,0,this.legs.length)
    const until=run.depart[i]-t
    if(until>=0 || i===this.legs.length){
      const doors=clamp(Math.min((t-run.arrive[i]-.4)/1.4,(until-1.6)/1.8),0,1)
      return {s:this.route.stops[i].s,speed:0,acceleration:0,doors,doorSide:this.route.stops[i].side,stop:i,until,active:t>=run.arrive[0]&&t<=run.depart.at(-1)}
    }
    return {...this.legs[i].at(-until,run.arrive[i+1]-run.depart[i]),doors:0,doorSide:1,stop:-1,until:0,active:true}
  }
}

export class Timetable {
  constructor(routes,source){
    this.routes=routes
    this.week=source.week
    this.charts={}
    this.runs={}
    this.byId=new Map()
    const week=Date.parse(this.week+'T00:00:00Z')
    for(const [key,route] of Object.entries(routes)){
      const chart=this.charts[key]=new RunningChart(route)
      this.runs[key]=Array.from({length:7},()=>[])
      for(const row of source.routes[key]){
        const day=Math.round((Date.parse(row.date+'T00:00:00Z')-week)/86400000)
        if(day<0||day>6)continue
        const plan={...chart.bind(row),key,day,uid:row.date+'/'+row.trip_id}
        this.runs[key][day].push(plan)
        this.byId.set(plan.uid,plan)
      }
      for(const day of this.runs[key])day.sort((a,b)=>a.start-b.start)
    }
  }

  at(time){
    const current=Math.floor(time/DAY),all=[]
    for(const key of Object.keys(this.routes)){
      for(const d of [current-1,current,current+1]){
        const offset=d*DAY,t=time-offset
        if(t < -60 || t>DAY+21600)continue
        for(const run of this.runs[key][mod(d,7)]){
          if(t<run.arrive[0])break
          if(t>run.depart.at(-1))continue
          all.push({...this.charts[key].sample(run,t),key,run,offset,uid:run.uid})
        }
      }
    }
    return all
  }

  next(key,index,time,count=3){
    const out=[],current=Math.floor(time/DAY)
    for(const d of [current-1,current,current+1,current+2]){
      for(const run of this.runs[key][mod(d,7)]){
        const departure=run.depart[index]+d*DAY
        if(departure>=time-1)out.push({departure,run,offset:d*DAY,minutes:Math.max(0,Math.ceil((departure-time)/60))})
        if(out.length>=count)break
      }
      if(out.length>=count)break
    }
    return out.sort((a,b)=>a.departure-b.departure)
  }

  ride(key,index,time){
    const upcoming=this.next(key,index,time,1)[0]
    if(!upcoming)throw Error('No matching tram run')
    const {run,offset}=upcoming
    const dwell=run.depart[index]-run.arrive[index]
    return {key,uid:run.uid,run,offset,time:upcoming.departure-Math.min(11,dwell*.72)}
  }
}
