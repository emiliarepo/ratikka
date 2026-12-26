export const mod=(a:number,n:number)=>((a%n)+n)%n
export const pad=(n:number)=>String(Math.floor(n)).padStart(2,'0')
const helsinkiClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',weekday:'short',
    hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
export function helsinkiTime(date=new Date()){
  const values:Record<string,string>={}
  for(const {type,value} of helsinkiClock.formatToParts(date))values[type]=value
  const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(values.weekday)
  return day*86400+Number(values.hour)*3600+Number(values.minute)*60+Number(values.second)
}
export const clock=(sec:number)=>pad(mod(Math.floor(sec/3600),24))+':'+pad(mod(Math.floor(sec/60),60))
