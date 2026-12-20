import type {Batch,Point} from './frame.js'
import type {PlatformInterior} from './interior.js'

export function finnooWaves({length,half}:PlatformInterior['frame'],solid:Batch){
  const count=Math.round(length/.11)
  const rib=(i:number,y:number):Point=>{
    const x=i*length/count
    return [x,y,half(x)+4.31+.22*Math.cos(i*.135)]
  }
  for(let i=0;i<count;i++){
    const light=.76+.24*Math.cos(i*.135+1.3)+(i%2?.13:-.13)
    const blue=Math.sin(i*.041)>.55?0x9195e1:0x79c4e3
    solid.quad(rib(i,3.06),rib(i+1,3.06),rib(i+1,6.52),rib(i,6.52),
      [blue,blue,0xc0ccd6,0xc0ccd6],[light*1.6,light,light*.65,light*.95])
  }
}

// Original cut-metal motifs, alternating a water lily and a reed bed.
export function finnooPanels(c:CanvasRenderingContext2D){
  for(let i=0;i<4;i++){
    c.save()
    c.translate(i*512+256,256)
    c.fillStyle=['#805679','#55466a','#aa883d','#705865'][i]
    c.fillRect(-256,-256,512,512)
    c.strokeStyle='#eeeae2'
    c.lineWidth=7
    for(let y=-240;y<=240;y+=24){
      c.beginPath()
      for(let x=-250;x<=250;x+=5)c.lineTo(x,y+9*Math.sin(x*.044+y*.012))
      c.stroke()
    }
    c.fillStyle='#fffbef'
    c.strokeStyle='#493952'
    if(i%2){
      for(let j=-2;j<=2;j++){
        const x=83*j,y=60*Math.cos(j*2.7)
        c.beginPath()
        c.moveTo(x,250)
        c.quadraticCurveTo(x-70,80,x+15,y-80)
        c.stroke()
        c.beginPath()
        c.ellipse(x+20,y-96,21,75,.18,0,2*Math.PI)
        c.fill()
        c.stroke()
      }
    }else{
      for(let j=0;j<12;j++){
        c.rotate(Math.PI/6)
        c.beginPath()
        c.ellipse(0,115,40,107,0,0,2*Math.PI)
        c.fill()
        c.stroke()
      }
      c.beginPath()
      c.arc(0,0,52,0,2*Math.PI)
      c.fill()
      c.stroke()
    }
    c.restore()
    c.strokeStyle='#222328'
    c.lineWidth=10
    c.strokeRect(i*512,0,512,512)
  }
}
