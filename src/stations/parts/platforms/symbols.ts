/** The red and white of the signs. A strip along a platform and the name panels on it use both at full light, so that
 * they read as one band. */
export const bandRed=0xd91f20,bandWhite=0xf9fbff
const css=(colour:number)=>'#'+colour.toString(16).padStart(6,'0')
export const metroRed=css(bandRed),signPaper=css(bandWhite),signBlue='#007ac9'
export type Arrow='↑'|'←'|'→'|'↓'
export type Connection='tram'|'bus'|'trunk'|'rail'|'taxi'
export type SignSymbol=Arrow|Connection|'camera'|'shelter'|'escalator'|'escape'|'escapeUp'|'M'|'lift'|'access'|'tickets'

export function signSymbol(c:CanvasRenderingContext2D,s:SignSymbol,x:number,y:number,w:number,h=w){
  const bg=s==='escape'||s==='escapeUp'?'#009c59':s==='M'?metroRed:s==='trunk'?'#ff6319':s==='tram'?'#00985f':s==='rail'?'#8c4799':signBlue
  c.save()
  c.translate(x,y)
  c.scale(w/100,h/100)
  c.fillStyle=bg
  c.fillRect(0,0,100,100)
  const white='#fff'
  c.fillStyle=c.strokeStyle=white
  c.lineCap=c.lineJoin='round'
  function line(width:number,...points:number[]){
    c.lineWidth=width
    c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.stroke()
  }
  function disc(u:number,v:number,r:number){
    c.beginPath();c.arc(u,v,r,0,Math.PI*2);c.fill()
  }
  if(s==='M'){
    c.beginPath()
    c.moveTo(9,83)
    for(const [x,y] of [[9,17],[29,17],[50,59],[71,17],[91,17],[91,83],[75,83],[75,44],[56,83],[44,83],[25,44],[25,83]])c.lineTo(x,y)
    c.fill()
  }else if(s==='lift'){
    line(4,17,34,83,34,83,88,17,88,17,34)
    for(const u of [37,63]){
      disc(u,46,5.5)
      line(11,u,58,u,65)
      for(const k of [-1,1]){
        line(3.5,u+k*8,67,u+k*8,56,u+k*4,55)
        line(4,u+k*3,67,u+k*3,79)
      }
      const top=u===37?9:28
      line(4,u,9,u,28)
      line(4,u-8,19,u,top,u+8,19)
    }
  }else if(s==='access'){
    disc(43,19,7)
    line(7,42,30,45,54,67,54,76,77,83,74)
    line(6,44,41,62,41)
    c.lineWidth=6
    c.beginPath();c.arc(42,65,21,.14,4.18);c.stroke()
  }else if(s==='escalator'){
    disc(38,20,7)
    line(12,38,34,38,54)
    line(6,16,65,28,65,70,23,85,23,88,26,88,38,85,41,77,41,35,83,16,83,12,79,12,69,16,65)
  }else if(s==='escape'){
    c.fillRect(13,10,57,79)
    c.fillStyle=c.strokeStyle=bg
    disc(42,27,6)
    line(11,40,41,33,57)
    line(6,20,48,25,38,41,36,53,49,60,48)
    line(7,33,58,27,71,16,76)
    line(7,35,56,52,61,52,81)
    c.fillStyle=white;c.fillRect(6,87,87,3)
  }else if(s==='shelter'){
    c.fillStyle='#ff8927'
    c.fillRect(0,0,100,100)
    c.fillStyle=signBlue
    c.beginPath()
    c.moveTo(50,9)
    c.lineTo(96,88)
    c.lineTo(4,88)
    c.fill()
  }else if(s==='camera'){
    c.beginPath()
    c.moveTo(12,40)
    for(const [x,y] of [[75,13],[87,38],[23,65]])c.lineTo(x,y)
    c.fill()
    line(7,22,58,27,70,43,63)
    line(6,64,52,71,68,85,68,85,54,85,82)
  }else if(s==='taxi'){
    c.textAlign='center';c.textBaseline='alphabetic'
    c.font='bold 26px Arial';c.fillText('TAXI',50,29,76)
    line(6,18,70,30,41,70,41,82,70)
    c.fillRect(15,57,70,22)
    for(const u of [26,74])line(9,u,77,u,84)
    c.fillStyle=bg
    disc(26,67,4);disc(74,67,4)
  }else if(s==='tickets'){
    line(4,9,16,70,16,70,35,9,35,9,16)
    line(4,18,42,35,79,85,79,61,28,25,28)
    for(let k=0;k<3;k++)line(4,30+k*7,38,43+k*7,69)
    c.fillRect(60,55,7,6)
  }else if(s==='bus'||s==='trunk'||s==='tram'||s==='rail'){
    const tram=s==='tram',rail=s==='rail',l=tram?26:15,r=100-l,t=tram?29:13,b=rail?76:80
    if(tram){
      line(4,33,8,67,8,50,16,56,23)
      line(4,37,23,63,23)
    }
    line(8,l+4,t+6,50,t+2,r-4,t+6,r-4,b-4,l+4,b-4,l+4,t+6)
    c.fillRect(l+4,t+6,r-l-8,b-t-10)
    if(tram||rail){
      for(const k of [-1,1])line(4,50+k*15,b,50+k*21,92)
      line(3,30,87,70,87)
    }else for(const v of [l+11,r-11])line(9,v,b-5,v,b+5)
    c.fillStyle=bg
    c.fillRect(l+6,t+9,r-l-12,47-t+9)
    for(const v of [l+10,r-10])disc(v,b-11,4)
  }else{
    const dx=s==='←'?-1:s==='→'?1:0,dy=s==='↑'||s==='escapeUp'?-1:s==='↓'?1:0
    line(8,50-27*dx,50-27*dy,50+27*dx,50+27*dy)
    line(8,50-27*dy,50+27*dx,50+27*dx,50+27*dy,50+27*dy,50-27*dx)
  }
  c.restore()
}
