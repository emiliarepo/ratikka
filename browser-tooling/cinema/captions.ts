// Keep this a standalone expression for Playwright page.evaluate, not a module.
type FilmPoint = [number, number]
type FilmInput = { fonts: Record<string, string>; mark: string; lines: FilmPoint[][] }
async ({fonts,mark,lines}: FilmInput)=>{

  for(const [family,url] of Object.entries(fonts)){
    const font=new FontFace(family,'url('+url+')',{weight:'100 900'})
    await font.load()
    document.fonts.add(font)
  }
  const logo=new Image()
  logo.src=mark
  await logo.decode()
  const canvas=document.createElement('canvas')
  canvas.width=1920
  canvas.height=1080
  const p=canvas.getContext('2d')!
  const cream='#fcf9eb',yellow='#ffcd4c',petrol='#03292f'
  const clamp=(x: number)=>Math.min(1,Math.max(0,x))
  const smooth=(x: number)=>clamp(x)**2*(3-2*clamp(x))
  const ease=(x: number)=>1-Math.pow(1-clamp(x),3)
  function label(text: string,x: number,y: number,size: number,weight: number,tracking=0,ink=cream,family='Manrope',align: CanvasTextAlign='left'){
    p.textAlign=align
    p.fillStyle=ink
    p.font=weight+' '+size+'px '+family
    p.letterSpacing=tracking+'px'
    p.fillText(text,x,y)
  }
  function stop(x: number,y: number,r: number,ink: string){
    p.fillStyle=ink
    p.beginPath()
    p.arc(x,y,r,0,Math.PI*2)
    p.fill()
  }
  function line(a: number,b: number,y: number,w=4,ink=yellow){
    p.fillStyle=ink
    p.fillRect(a,y,b-a,w)
  }
  function gradient(y0: number,y1: number,alpha: number){
    const g=p.createLinearGradient(0,y0,0,y1)
    g.addColorStop(0,'rgba(1,18,24,0)')
    g.addColorStop(1,'rgba(1,18,24,'+alpha+')')
    p.fillStyle=g
    p.fillRect(0,0,1920,1080)
  }
  function cue(title: string,t: number,len: number){
    const on=ease(t/.48)
    p.globalAlpha=smooth(t/.34)*smooth((len-t)/.32)
    const cab=title==='Drive'
    if(cab)gradient(510,0,.76)
    else gradient(585,1080,.72)
    p.translate(136,(cab?195:899)+(1-on)*23)
    label(title,0,0,86,740,-3)
    const w=p.measureText(title).width
    line(5,w*ease((t-.05)/.65)+6,32,5)
    stop(w*ease((t-.05)/.65)+6,34,11,yellow)
    stop(w*ease((t-.05)/.65)+6,34,5,petrol)
  }
  const coords=lines.flat(1)
  const bounds=[0,1].map(i=>[Math.min(...coords.map(c=>c[i])),Math.max(...coords.map(c=>c[i]))])
  const scale=Math.min(1050/(bounds[0][1]-bounds[0][0]),801/(bounds[1][1]-bounds[1][0]))
  const route=lines.map(points=>{
    const xy=points.map<FilmPoint>(([x,z])=>[(x-bounds[0][0])*scale,(z-bounds[1][0])*scale])
    const path=new Path2D()
    path.moveTo(...xy[0])
    let length=0
    xy.slice(1).forEach(([x,y],j)=>{
      length+=Math.hypot(x-xy[j][0],y-xy[j][1])
      path.lineTo(x,y)
    })
    return {path,length,xy}
  })
  function map(t: number){
    const reveal=smooth(t/.34),fall=smooth((4-t)/.36)
    p.globalAlpha=reveal*fall
    p.fillStyle='rgba(0,31,37,.83)'
    p.fillRect(0,0,1920,1080)
    p.save()
    p.translate(792,138)
    p.translate(-14*(1-ease(t/1.1)),0)
    p.lineCap='round'
    p.lineJoin='round'
    for(const {path} of route){
      p.lineWidth=2
      p.strokeStyle='#688789'
      p.stroke(path)
    }
    const dots: FilmPoint[]=[]
    route.forEach(({path,length,xy},j)=>{
      const progress=ease((t-.075-(j%5)*.11)/(2.48+(j%3)*.1))
      if(progress<=0)return
      p.setLineDash([length*progress,length+1])
      p.strokeStyle=j<10?'#f6edd8':yellow
      p.lineWidth=j<10?4.7:5.7
      p.stroke(path)
      p.setLineDash([])
      dots.push(xy[0])
      if(progress>.995)dots.push(xy.at(-1)!)
    })
    for(const [x,y] of dots){
      stop(x,y,9,petrol)
      stop(x,y,6,cream)
    }
    p.restore()
    const arrive=ease((t-.05)/.63)
    p.globalAlpha*=arrive
    p.translate(136,550+30*(1-arrive))
    label('H E L S I N K I',5,-144,32,690,2.4,yellow)
    label('13 tram lines',0,-12,96,740,-4.5)
    line(6,500*ease((t-.12)/.77)+7,34)
    p.globalAlpha*=smooth((t-.44)/.55)
    label('Weekday and weekend',5,119,46,510,-.45,cream,'Finlandica')
    label('timetables',5,177,46,510,-.45,cream,'Finlandica')
  }
  function end(t: number){
    const a=ease(t/.71)
    const scale=1+(1-a)*.06+.011*t/6
    p.globalAlpha=a
    p.fillStyle='rgba(1,29,33,.52)'
    p.fillRect(0,0,1920,1080)
    gradient(638,1080,.72)
    p.save()
    p.translate(960,429)
    p.scale(scale,scale)
    p.drawImage(logo,-532,-176,1064,1064*112/471)
    p.restore()
    p.globalAlpha=smooth((t-.27)/.61)
    label('HELSINKI TRAM SIMULATOR',960,606,38,690,9.3,cream,'Manrope','center')
    p.globalAlpha=smooth((t-.78)/.54)
    label('ratikka.emialis.chatgpt.site',960,854,51,640,0,yellow,'Finlandica','center')
    p.globalAlpha*=.85
    label('Map data © OpenStreetMap contributors  ·  HSL  ·  City of Helsinki  ·  National Land Survey of Finland',
      960,991,23,460,.1,cream,'Finlandica','center')
    label('openstreetmap.org/copyright   ·   ratikka.emialis.chatgpt.site/data',
      960,1026,23,460,.1,cream,'Finlandica','center')
  }
  Object.assign(window,{frame:(name: string,t: number,len: number)=>{
    p.reset()
    if(name==='network')map(t)
    else if(name==='end')end(t)
    else cue(name,t,len)
    return canvas.toDataURL('image/png').split(',')[1]
  }})
}
