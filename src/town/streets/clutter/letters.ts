import {dice} from './draw.js'

type Line=readonly (readonly [x:number,y:number])[]
/** Capitals as somebody writes them with chalk: single strokes in a square of 1 high. Points are pairs of digits, x from 0 to 6 and y from 0 to 9. */
const strokes:Readonly<Record<string,string>>={
  A:'00 29 40|13 33',B:'00 09 38 36 25 05|25 44 41 20 00',D:'00 09 28 45 42 20 00',E:'40 00 09 49|05 35',F:'00 09 49|05 35',G:'48 29 08 02 10 30 42 44 24',
  H:'00 09|40 49|05 45',I:'00 09',J:'39 32 10 01',K:'00 09|49 04 40',L:'09 00 40',M:'00 09 34 69 60',N:'00 09 40 49',O:'29 07 02 20 42 47 29',
  P:'00 09 38 46 34 04',R:'00 09 38 46 35 05|25 40',S:'48 29 07 25 43 31 10 01',T:'09 49|29 20',U:'09 02 10 30 42 49',V:'09 20 49',Y:'09 25 49|25 20',
  Ä:'00 27 40|13 33|19 18|39 38',Ö:'27 06 02 20 42 46 27|19 18|39 38','&':'40 07 19 28 02 10 20 44','%':'00 49|08 17 18 08|32 41 42 32','€':'48 29 07 02 20 41|06 35|04 34',
  0:'29 07 02 20 42 47 29',1:'07 19 10',2:'08 29 47 00 40',3:'08 29 47 25 43 20 01',4:'39 03 43|36 30',5:'49 09 05 25 43 20 01',6:'39 05 02 20 42 44 25 05',7:'09 49 10',
  8:'25 16 07 19 39 47 36 25 14 02 10 30 42 34 25',9:'44 24 06 08 29 47 44 30',',':'11 0-','-':'05 35','/':'00 49','!':'09 03|01 00',
}
const width=(letter:string)=>letter===' '?.42:letter==='M'?.82:'I1,!'.includes(letter)?.3:.6
/** How long a line of writing is that is 1 high. */
export const lengthOf=(text:string)=>[...text].reduce((sum,letter)=>sum+width(letter),0)-.15
/** Every letter that somebody can write here. */
export const canWrite=(text:string)=>[...text].every(letter=>letter===' '||letter in strokes)

/** A line that starts at `x` and stands on `y`, `high` metres high, by a hand that is never quite steady. `pen` gets each stroke. */
export function write(text:string,x:number,y:number,high:number,seed:number,pen:(from:[number,number],to:[number,number])=>void){
  let at=x,k=seed*31
  for(const letter of text){
    const size=high*(.92+.16*dice(k+1)),foot=y+high*.09*(dice(k+2)-.5),lean=.05+.09*dice(k+3)
    for(const line of strokes[letter]?.split('|')??[]){
      const points:Line=line.split(' ').map(([a,b],i)=>{
        const v=b==='-'?-.2:Number(b)/9
        return [at+size*(Number(a)/9+v*lean+.035*(dice(k+i*3)-.5)),foot+size*(v+.035*(dice(k+i*5)-.5))]
      })
      for(let i=1;i<points.length;i++)pen([...points[i-1]],[...points[i]])
      k+=7
    }
    at+=high*width(letter)
    k+=11
  }
}
