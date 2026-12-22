import {bronze,cream,type atelier} from './atelier.js'

// Narrow geometric capitals on the roof of each marquee. These strokes
// share the two existing materials, including the bulbs along the letter face.
const paths: Partial<Record<string,readonly string[]>>={
  P:['00 08 58 66 64 53 03'],A:['00 38 60','13 53'],
  Ä:['00 38 60','13 53','19 1a','59 5a'],
  R:['00 08 58 66 64 53 03','33 60'],U:['08 02 10 50 62 68'],
  T:['08 68','38 30'],I:['38 30'],E:['68 08 00 60','04 54'],
  S:['68 18 06 05 14 54 63 62 50 00'],M:['00 08 34 68 60'],
  J:['68 62 50 10 02'],N:['00 08 60 68'],
  O:['18 06 02 10 50 62 66 58 18'],V:['08 30 68'],G:['68 18 06 02 10 50 62 64 34']
}
export function letters({bar,panel}: Pick<ReturnType<typeof atelier>,'bar'|'panel'>,width: number,h: number,z: number){
  const label='RAUTATIEASEMA   JÄRNVÄGSSTATION',step=width/label.length
  for(let i=0;i<label.length;i++){
    const pathsForChar=paths[label[i]]
    if(!pathsForChar)continue
    const x=(i-(label.length-1)/2)*step
    panel(x,.044,h,h+.192,z-.07,bronze)
    for(const path of pathsForChar){
      const xy=path.split(' ').map(([a,b]): [number,number]=>[x+(Number(a)-3)*step*.109,h+.158+parseInt(b,16)*.064])
      for(let j=1;j<xy.length;j++){
        bar(...xy[j-1],...xy[j],.096,z,bronze)
        bar(...xy[j-1],...xy[j],.051,z+.024,cream,'opal')
      }
    }
  }
}
