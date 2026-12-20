export function kaitaaRoots(c:CanvasRenderingContext2D){
  const glow=c.createLinearGradient(0,0,0,512)
  glow.addColorStop(0,'#e1ded1')
  glow.addColorStop(.55,'#fffdee')
  glow.addColorStop(1,'#eee8d6')
  c.fillStyle=glow
  c.fillRect(0,0,2048,512)
  c.lineCap='round'
  function root(x:number,y:number,angle:number,width:number,seed:number){
    for(let i=0;i<9;i++){
      const step=width*1.65+14
      angle+=.36*Math.sin(seed+i*4.4)
      const u=x+step*Math.cos(angle),v=y+step*Math.sin(angle)
      c.strokeStyle=width>16?'#933675':'#512955'
      c.lineWidth=width*(1-i*.09)
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(u,v)
      c.stroke()
      if(width>4&&i%2===0)root(u,v,angle+(i%4?1:-1)*.84,width*.43,seed*3+i)
      x=u
      y=v
    }
  }
  for(const x of [256,1260,1850]){
    for(const side of [-1,1])root(x,-8,Math.PI/2+side*.82,33,x+side)
  }
}
