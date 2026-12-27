import {complete} from '../../../core/works.js'
import * as T from 'three'
import {masonry} from '../skyline/masonry.js'
import {sites} from './sites.js'

type Site = typeof sites[keyof typeof sites]
type Builder = ReturnType<typeof masonry>
type Box = Builder['box']

const ink=0x26323b, silver=0xc5c9c5, bronze=0x866341, brick=0x994e39
const finish={maunula:0xc49162,korona:0x37536c,sello:0xb55d42,vare:brick}

function entry(box:Box,y:number,trim:number){
  box(0,y+1.49,.205,4.36,3.14,.11,trim)
  for(const s of [-1,1]){
    box(s*.98,y+1.42,.25,1.87,2.88,.08,ink)
    box(s*.98,y+1.52,.3,1.69,2.45,.05,0x557483,0,true)
    box(s*.22,y+1.21,.38,.065,.82,.09,silver)
  }
  box(0,y+2.53,.351,3.8,.075,.05,trim)
  for(const s of [-1,1]){
    box(s*1.03,y+1.04,.34,1.71,.075,.026,silver)
    box(s*1.5,y+3.085,.61,.92,.035,.16,0xffe6be,0,true)
  }
  box(0,y+3.18,.39,5.3,.17,.85,ink)
  box(0,y+3.14,.82,5.24,.08,.04,trim)
}

function maunula({box}:Builder,i:number,w:number,y:number,h:number){
  // The supermarket shares the long southeast wall.
  if(i===2)return
  const n=Math.ceil(w/2.5),d=w/n
  for(let j=0;j<n;j++){
    const x=(j+.5)*d-w/2
    for(const s of [-1,0,1])box(x+s*d/3,y+h/2,.035,.075,h-.12,.1,bronze)
    if(i===1||j%6<4){
      box(x,y+h-2.44,.102,d-.04,3.48,.085,ink)
      box(x,y+h-2.44,.153,d-.21,3.23,.04,j%3===0?0x82989d:0x536874,0,true)
    }
  }
  if(i===1){
    for(let j=1;j<48;j++){
      const x=w*(j/48-.5)
      box(x,y+5.23,.084,.057,2.2,.06,j%3?0xb48051:0x9a663d)
    }
    box(0,y+4.25,.39,w-.32,.29,.88,0xd3a170)
    for(let j=-4;j<=4;j++)box(j*1.2,y+4.08,.56,.67,.055,.17,0xffdb94,0,true)
  }
  if(i<2){
    box(0,y+1.82,.108,w-.24,4.12,.08,0x394d51,0,true)
    for(let j=1;j<n;j++)box(j*d-w/2,y+1.82,.162,.082,4.14,.05,ink)
    box(0,y+2.96,.163,w-.3,.073,.064,ink)
    box(0,y+4,.22,w-.08,.21,.6,bronze)
    if(i===1)entry(box,y-.28,silver)
  }
  box(0,y+h,.025,w,.18,.26,ink)
}

function korona({box}:Builder,i:number,w:number,y:number,h:number){
  if(i===6||i===7)return
  const n=Math.max(1,Math.round(w/2.4))
  for(let j=0;j<n;j++){
    const x=(j+.5)*w/n-w/2
    box(x,y+h/2,.04,w/n-.07,h-.3,.045,[0x395571,0x4a6680,0x485a71,0x5b728a][(j+i)%4],0,true)
    box(x-w/(2*n)+.04,y+h/2,.096,.075,h,.12,ink)
  }
  for(let j=0;j<=9;j++)box(0,y+.12+j*(h-.2)/9,.105,w,.076,.19,j%3?0x899ca8:silver)
  if(i===25||i===17)entry(box,y,silver)
  if(i===23){
    box(0,y+h*.56,.18,w-.12,h*.96,.17,0xbec5c8)
    for(let j=0;j<4;j++)box(0,y+h-1-j*.4,.285,w*.58,.12,.05,ink)
    for(const s of [-1,1])box(s*.45,y+h*.56,.31,.9,.9,.07,ink,Math.PI/4)
  }
}

function sello({box}:Builder,i:number,w:number,y:number,h:number){
  if(w<3||i===0||(i>=22&&i<=36))return
  const n=Math.ceil(w/4),d=w/n
  for(let j=0;j<n;j++){
    const x=(j+.5)*d-w/2
    box(x,y+1.72,.05,d-.13,3.93,.085,0x36575a,0,true)
    box(x,y+1.72,.113,.09,3.94,.065,ink)
    box(x,y+h-3.51,.045,d-.055,6.81,.08,j%9===2?ink:j%5===1?0xadb1ad:0xd3d2c9)
  }
  for(let j=0;j<6;j++)box(0,y+4.05+j*1.28,.092,w-.09,.05,.024,0x858782)
  box(0,y+3.74,.116,w,.16,.19,ink)
  if(i===5){
    for(let j=0;j<n;j++){
      const x=(j+.5)*d-w/2
      box(x,y+1.05,.105,d-.16,.21,.045,0x899f99)
      box(x,y+3.12,.105,d-.16,.095,.045,silver)
      if(j%6===2){
        box(x,y+2.18,.118,d*.74,1.53,.036,j%4?0x9a4933:0x36687b)
        box(x,y+2.43,.144,d*.52,.14,.027,0xffe6c6)
        box(x,y+2.08,.144,d*.32,.085,.027,0xffe6c6)
      }
    }
  }
  if(i===4||i===38){
    box(0,y+7.9,.17,8.4,8.54,.22,brick)
    for(const s of [-1,1]){
      box(s*3.93,y+5.97,.31,.16,4.01,.12,bronze)
      for(let j=0;j<3;j++)box(s*1.73,y+5.04+j*.88,.31,2.42,.19,.09,j===1?0x573a30:0xe9b38e)
    }
    box(0,y+10,.31,8.6,4.02,.12,0x923427)
    // Five raised letters on the plaza pylon.
    const strokes=['afgcd','agdef','fed','fed','abcdef']
    for(const [j,letters] of strokes.entries()){
      const x=(j-2)*1.47
      for(const [k,l] of ['a','g','d'].entries())if(letters.includes(l))box(x,y+11-k,.42,1.15,.18,.1,0xfff1de)
      for(const [k,l] of ['f','b','e','c'].entries())if(letters.includes(l))
        box(x+(k%2?1:-1)*.49,y+(k<2?10.5:9.5),.42,.17,.84,.1,0xfff1de)
    }
    entry(box,i===38?y+.83:y,silver)
  }
}

function vare({box}:Builder,i:number,w:number,y:number,h:number){
  if(w<5||i===41||i===42)return
  const lobby=i===38||i===37
  const glazed=lobby||i===39||i===31
  const n=Math.ceil(w/(glazed?2.2:3.1)),d=(w-.55)/n
  for(let j=0;j<n;j++){
    const x=(j+.5-n/2)*d
    box(x,y+2,.04,d-.15,4.37,.07,0x49606a,0,true)
    if(glazed){
      box(x,y+10.55,.045,d-.08,12.11,.08,lobby?0x496573:0xa3afb2,0,true)
      if(lobby){
        box(x,y+14.72,.1,d-.14,3.53,.05,j%3?0x6a8394:0x8397a2,0,true)
        box(x,y+12.61,.1,d-.14,.42,.05,0x344c56)
        box(x,y+8.1,.1,d-.14,.18,.05,0xa2adb0)
      }
      box(x,y+10.55,.13,.11,12.14,.21,lobby?ink:silver)
      for(let k=0;k<3;k++)box(x,y+7.86+3*k,.16,d-.16,.099,.085,lobby?ink:silver)
    }else{
      box(x,y+6.6,.059,d*.67,3.96,.1,ink)
      box(x,y+6.6,.124,d*.55,3.77,.05,0x667686,0,true)
      if(i%3!==0){
        box(x,y+12.46,.047,d,5.5,.07,0x60352c)
        for(const s of [-1,0,1])box(x+s*d/3,y+12.46,.125,.23,5.54,.21,0xad5944)
      }
    }
  }
  box(0,y+4.27,.12,w,.21,.32,glazed?silver:bronze)
  box(0,y+h,.014,w,.18,.19,0x696663)
  // The station-side pavement rises to 7.53 m at the east doors.
  if(i===38||i===26)entry(box,i===38?7.53:y,bronze)
  if(i===38){
    box(0,11.42,.27,w-.48,.74,.24,ink)
    for(const s of [-1,1]){
      box(s*1.76,11.42,.41,2.95,.13,.06,0xf6cb47)
      box(s*3.72,9.12,.21,1.52,2.87,.22,ink)
      box(s*3.72,9.18,.34,1.33,2.49,.07,s===1?0xc58540:0x5395a4)
      for(let j=0;j<3;j++)box(s*3.72,9.71-j*.31,.39,1-j*.16,.09,.04,0xffecd4)
    }
  }
}

const walls={maunula,korona,sello,vare}
function* build(group:T.Group,key:keyof typeof sites){
  const site:Site=sites[key]
  const {ring,base,top}=site,m=masonry(group,site.id)
  m.foundation(ring,base-1.6,top,finish[key])
  for(const [i,[x,z]] of ring.entries()){
    yield
    const [u,v]=ring[(i+1)%ring.length]
    // Compiled outer rings run counterclockwise in east/south. Face local +Z out.
    m.place((x+u)/2,(z+v)/2,Math.atan2(v-z,x-u),()=>{
      walls[key](m,i,Math.hypot(u-x,v-z),base,top-base)
    })
  }
  return m.finish()
}

const keys=['maunula','korona','sello','vare'] as const
export const replacedIds=keys.map(key=>sites[key].id)

export function createJokeriSites(enabled:boolean,only?:typeof keys[number]){return complete(jokeriSteps(enabled,only))}
export function* jokeriSteps(enabled:boolean,only?:typeof keys[number]){
  const group=new T.Group()
  group.name='Raide-Jokeri'
  const panes:T.MeshLambertMaterial[]=[]
  if(enabled)for(const key of only?[only]:keys)panes.push(yield* build(group,key))
  return {
    group,
    update({night=0}:{night?:number}={}){
      for(const glass of panes)glass.emissive.setHex(0xffc580).multiplyScalar(night*.27)
    },
    dispose(){
      group.removeFromParent()
      for(const child of group.children){
        if(child instanceof T.Mesh){
          child.geometry.dispose()
          child.material.dispose()
        }
      }
      group.clear()
    },
  }
}

export const jokeriCentres=keys.map(key=>({key,point:sites[key].ring[0]}))
