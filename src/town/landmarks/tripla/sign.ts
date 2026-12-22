import type {atelier} from '../asema/atelier.js'

// Freestanding tube letters. Keeping them in the mesh also avoids a
// browser font dependency and texture lookup on distant rooftops.
const glyphs: Partial<Record<string,string>>={
  P:'00 08 58 66 64 53 03',A:'00 38 60/13 53',S:'68 18 07 05 14 54 63 61 50 00',
  I:'38 30',L:'08 00 60',B:'00 08 58 67 65 54 04/54 63 61 50 00',
  Ö:'18 07 01 10 50 61 67 58 18/19 1a/59 5a',E:'68 08 00 60/04 54',
  T:'08 68/38 30',R:'00 08 58 66 64 53 03/33 60',U:'08 01 10 50 61 68',
  M:'00 08 34 68 60'
}
export function sign({bar}: Pick<ReturnType<typeof atelier>,'bar'>,label: string,c: number,y: number,z: number,h: number,red=false){
  const k=h/8
  for(let i=0;i<label.length;i++){
    if(label[i]===' ')continue
    const glyph=glyphs[label[i]]
    if(glyph===undefined)throw new TypeError('Unsupported Tripla sign glyph: '+label[i])
    for(const stroke of glyph.split('/')){
      const points=stroke.split(' ').map(([a,b]): [number,number]=>[c+((i-label.length/2)*9+1.5+Number(a))*k,y+parseInt(b,16)*k])
      for(let j=1;j<points.length;j++){
        bar(...points[j-1],...points[j],1.86*k,z-.035,0x243241)
        bar(...points[j-1],...points[j],1.22*k,z,red?0xe12c42:0xfffbea,red?'red':'lamp')
      }
    }
  }
}
