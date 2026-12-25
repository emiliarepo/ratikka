import {PI,cos,sin,shade,plinth,bronze,seam,light,type atelier,type Point3} from './atelier.js'
import {railFrontage} from './hall-frontage.js'

// Wikström's figures turn into fluted columns below the belt. The hand,
// cheek and brow planes are exaggerated a little for the view across Kaivokatu.
export function bearers({loft,block,face,panel,bar}: Pick<ReturnType<typeof atelier>,'loft'|'block'|'face'|'panel'|'bar'>,x: number){
  const granite=0xc79c88,lit=0xd8ae99,hair=0xa87e6d
  const body=(rows: readonly (readonly [number,number,number,number?])[],c: number=granite,n=12)=>loft(rows.map(([y,z,r,d])=>[x,y,z,r,d]),c,n)
  block(x,2.52,railFrontage.lobby.roof,5.51,4.31,2.8,plinth,true)
  block(x,2.57,5.49,5.77,4.45,3,granite,true)
  body([[5.7,3.54,.87,.79],[9.78,3.54,.82,.77],[10.49,3.56,.86,.75],[11.27,3.57,1.08,.88],
    [11.77,3.56,1.14,.77],[12.15,3.55,.55,.49],[12.65,3.58,.44,.47]])
  for(let i=0;i<13;i++){
    const a=PI*(i+.5)/13
    const l=x+.84*cos(a),z=3.56+.795*sin(a)
    block(l,.09,5.85,9.87,z+.05,z-.16,hair)
    for(let j=0;j<7;j++)panel(l,.089,6+j*.55,6.12+j*.55,z+.062,granite)
  }
  for(const y of [5.82,7.88,9.81,10.48])body([[y,3.55,.93,.87],[y+.062,3.55,.93,.87]],hair)
  for(const s of [-1,1]){
    const limb=(rows: readonly (readonly [number,number,number,number,number?])[],c: number=granite)=>loft(rows.map(([dx,y,z,r,d])=>[x+s*dx,y,z,r,d]),c,9)
    limb([[.94,10.03,3.8,.23,.26],[1,10.28,3.83,.38,.42],[1,11.06,3.65,.42,.49],
      [.91,11.59,3.59,.48,.48],[.78,11.89,3.61,.29,.28],[.65,12,3.59,.02,.02]])
    limb([[.47,10.78,4.08,.22,.11],[.49,10.96,4.1,.51,.32],[.49,11.32,4.1,.58,.36],
      [.46,11.7,4.05,.46,.24],[.33,11.98,3.86,.19,.15]],lit)
    limb([[.93,9.91,4.41,.2,.64],[.91,10.04,4.37,.31,.89],[.97,10.47,4.35,.35,.92],
      [1,10.71,4.17,.23,.63],[.99,10.77,4.12,.06,.36]])
    limb([[.69,9.93,5.19,.18,.17],[.72,10.17,5.22,.31,.39],[.8,10.52,5.17,.28,.35],[.85,10.72,5.06,.08,.19]],lit)
    for(let i=0;i<4;i++){
      const y=10.02+i*.136
      bar(x+s*.87,y,x+s*(.41+i*.03),y-.06,.108,5.58,granite)
    }
    bar(x+s*.44,12.23,x+s*.04,11.63,.068,4.072,hair)
  }
  body([[12.21,3.67,.32,.38],[12.38,3.72,.52,.52],[12.76,3.75,.56,.52],
    [13.32,3.69,.55,.56],[13.62,3.66,.47,.45],[13.75,3.64,.18,.25]],lit)
  body([[12.32,3.41,.79,.51],[12.42,3.41,.83,.5],[12.78,3.49,.72,.52],
    [13.49,3.57,.61,.58],[13.74,3.61,.41,.42],[13.84,3.61,.04,.05]],hair)
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const u=x+s*(.48+i*.075)
      bar(u,13.4,u+.15*s,12.49,.045,3.97-i*.078,light)
      bar(u+.15*s,12.49,u+.25*s,12.43,.045,3.97-i*.078,light)
    }
    face(shade,[x+s*.04,13.15,4.29],[x+s*.47,13.23,4.11],[x+s*.26,12.98,4.25])
    face(granite,[x+s*.04,13.15,4.32],[x+s*.47,13.23,4.11],[x+s*.37,13.46,4.13],[x,13.43,4.25])
    face(hair,[x,13.26,4.28],[x+s*.13,12.83,4.29],[x,12.84,4.48])
    bar(x,12.66,x+s*.23,12.61,.04,4.271,bronze)
  }
  const r=[.32,.68,.82,.68,.32],h=[9.73,10.02,10.53,11.02,11.31]
  const p=(j: number,a: number): Point3=>[x+r[j]*cos(a),h[j],5.19+r[j]*sin(a)]
  for(let i=0;i<12;i++){
    const a=i*PI/6,b=a+PI/6
    for(let j=0;j<4;j++){
      face(0xfff6d8,p(j,a),p(j,b),p(j+1,b),p(j+1,a),'opal')
      face(seam,p(j,a-.034),p(j,a+.034),p(j+1,a+.034),p(j+1,a-.034))
    }
  }
  for(let j=0;j<5;j++)loft([[x,h[j]-.031,5.19,r[j]+.025],[x,h[j]+.031,5.19,r[j]+.025]],seam,12,undefined,0)
  body([[11.3,5.19,.34],[11.36,5.19,0]],seam)
  body([[9.68,5.19,0],[9.74,5.19,.34]],seam)
}
