/** Where the time of a frame went on the page, in milliseconds. */
export interface Spent {trams:number;city:number;picture:number}
/** Running totals of what the graphics chip and the street have been given. */
export interface Given {shaders:number;pictures:number;shapes:number;tiles:number}
interface Frame {built:readonly string[];place:string;work:number;spent:Spent;fresh:Given}

const KEEP=5
const names:Readonly<Record<keyof Given,readonly [string,string]>>={
  shaders:['shader','shaders'],pictures:['picture','pictures'],shapes:['shape','shapes'],tiles:['tile','tiles'],
}

function describe(wait:number,{built,place,work,spent,fresh}:Frame){
  const parts=[['trams',spent.trams],['city',spent.city],['picture',spent.picture],
    ['other',work-spent.trams-spent.city-spent.picture],['waiting',wait-work]] as const
  const made=(Object.keys(names) as (keyof Given)[]).filter(k=>fresh[k]>0).map(k=>`${fresh[k]} ${names[k][fresh[k]===1?0:1]}`)
  return `${Math.round(wait)} ms${place}: `+parts.filter(([,ms])=>ms>=1).map(([name,ms])=>`${name} ${Math.round(ms)}`).join(', ')+
    (made.length?'; new: '+made.join(', '):'')+(built.length?'; waited for shaders of '+[...new Set(built)].slice(0,8).join(', '):'')
}

/** Remembers the slowest frames of a session with their place and cause. */
export function createSlow(){
  let last:Frame|undefined,total:Given|undefined,over50=0,over100=0
  const worst:{wait:number;frame:Frame}[]=[]
  return {
    /** `built` names the shapes whose shader this frame built itself. `gap` is the time since the frame before began, so it belongs to that one. */
    frame(gap:number,work:number,spent:Spent,given:Given,place:string,built:readonly string[]=[]){
      // A longer gap is a page that was put away.
      if(last&&gap>50&&gap<5000){
        over50++
        if(gap>100)over100++
        if(worst.length<KEEP||gap>worst[worst.length-1].wait){
          worst.push({wait:gap,frame:last})
          worst.sort((a,b)=>b.wait-a.wait)
          worst.length=Math.min(worst.length,KEEP)
        }
      }
      const was=total??given
      last={place,built:built.length?[...built]:built,work,spent:{...spent},fresh:{shaders:given.shaders-was.shaders,pictures:given.pictures-was.pictures,
        shapes:given.shapes-was.shapes,tiles:given.tiles-was.tiles}}
      total=given
    },
    /** The next gap does not belong to a frame of the ride. */
    pause(){last=total=undefined},
    facts():Record<string,string>{
      return over50?{'slow frames':`${over50} over 50 ms, ${over100} over 100 ms`,
        'slowest frames':worst.map(({wait,frame})=>describe(wait,frame)).join(' | ')}:{}
    },
  }
}
