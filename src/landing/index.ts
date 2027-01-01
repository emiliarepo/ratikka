import {requireNode} from '../ui/art.js'
import {colour,painter,type Placed,type Square} from './draw.js'
import {clamp,last,phase,pictures,sign,stations,steps,type Chart} from './trip.js'

const film='/film/trailer-12'
const calm=matchMedia('(prefers-reduced-motion:reduce)'),theme=matchMedia('(prefers-color-scheme:dark)')
const all=<T extends Element>(query:string,kind:new()=>T)=>[...document.querySelectorAll(query)].filter((node):node is T=>node instanceof kind)

/** English and Finnish are both in the page. The page's own language says which one shows. */
const words={
  stop:{en:'Stop',fi:'Pysäkki'},next:{en:'Next stop',fi:'Seuraava pysäkki'},change:{en:'Change',fi:'Vaihto'},
  end:{en:'Last stop',fi:'Pääteasema'},stops:{en:'Stops',fi:'Pysäkit'}
}
const say=(what:keyof typeof words)=>words[what][document.documentElement.lang==='fi'?'fi':'en']

function languages(changed:()=>void){
  const buttons=all('.lang button',HTMLButtonElement)
  const mark=()=>{for(const button of buttons)button.setAttribute('aria-pressed',String(button.value===document.documentElement.lang))}
  for(const button of buttons)button.addEventListener('click',()=>{
    document.documentElement.lang=button.value
    try{localStorage.setItem('ratikka.language',button.value)}catch{/* The page still changes. */}
    mark()
    changed()
  })
  mark()
}

function trailer(){
  const dialog=requireNode('film',HTMLDialogElement),video=requireNode('film-video',HTMLVideoElement)
  for(const button of all('[data-film]',HTMLButtonElement))button.addEventListener('click',()=>{
    // Nothing of the film is fetched before somebody asks for it.
    if(!video.src)video.src=film+(Math.min(innerWidth,innerHeight)<600?'-phone':'')+'.mp4'
    dialog.showModal()
    void video.play().catch(()=>{/* The controls are there. */})
  })
  dialog.addEventListener('close',()=>video.pause())
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()})
  return dialog
}

/** Text that changes like a destination blind. Quick changes skip the roll. */
function blind(box:HTMLElement){
  let shown='',at=-1e9
  return (text:string)=>{
    if(text===shown)return
    const now=performance.now(),old=box.lastElementChild,row=document.createElement('span')
    row.textContent=text
    const still=!shown||calm.matches||now-at<320
    shown=text
    at=now
    if(still||!old){
      box.replaceChildren(row)
      return
    }
    box.replaceChildren(old,row)
    const timing={duration:300,easing:'cubic-bezier(.3,.1,.2,1)',fill:'forwards'} as const
    old.animate({transform:['none','translateY(-110%)'],opacity:[1,0]},timing).onfinish=()=>old.remove()
    row.animate({transform:['translateY(110%)','none'],opacity:[0,1]},timing)
  }
}

async function start(){
  const film=trailer(),road=requireNode('road'),board=requireNode('sign'),dim=requireNode('dim'),line=requireNode('line')
  const texts=all('.say',HTMLElement),shots=all('.shot',HTMLImageElement)
  const badge=requireNode('sign-line'),name=blind(requireNode('sign-name')),number=blind(badge),kind=blind(requireNode('sign-kind'))

  // Scroll position to trip position: a longer ride takes a longer scroll.
  const sums=[0]
  for(const step of steps)sums.push(sums[sums.length-1]+step.weight)
  const total=sums[last]
  road.style.height=total*92+100+'lvh'
  const length=()=>Math.max(1,road.offsetHeight-innerHeight)
  const wanted=()=>{
    const way=clamp(scrollY/length())*total
    const step=Math.min(last-1,sums.findLastIndex(sum=>sum<=way)),u=step+(way-sums[step])/steps[step].weight
    return calm.matches?Math.round(u):u
  }
  const position=(u:number)=>{
    const step=Math.min(last-1,Math.floor(u))
    return (sums[step]+(u-step)*steps[step].weight)/total*length()
  }

  const dots=stations.map((station,i)=>{
    const button=document.createElement('button'),label=document.createElement('span')
    button.style.setProperty('--c',colour(stations[clamp(i,1,last-1)].line))
    button.append(label)
    button.addEventListener('click',()=>ride(i))
    line.append(button)
    return {button,name:()=>{label.textContent=i===0?'RATIKKA':i===last?say('end'):station.name}}
  })
  const marker=document.createElement('i')
  line.append(marker)

  const response=await fetch('/landing/map.json')
  if(!response.ok)throw Error('No map')
  const map=painter(requireNode('map',HTMLCanvasElement),await response.json() as Chart,theme)
  const born=performance.now(),clock=()=>(performance.now()-born)/1000
  let u=wanted(),before=0,moving=false,trip=0,intro=calm.matches||u>.1?1:0

  let follow:{to:number,id:number}|undefined

  /** A picture is fetched one stop ahead of its place in the trip. */
  function fetchShots(){
    shots.forEach((shot,i)=>{
      if(shot.dataset.src&&Math.abs(u-i-1)<1.9){
        shot.src=shot.dataset.src
        delete shot.dataset.src
      }
    })
  }

  function show(placed:Placed){
    const {now,x,y,night,light}=placed,{step,part}=now,open=pictures(now),reach=Math.hypot(innerWidth,innerHeight)
    shots.forEach((shot,i)=>{
      const amount=i===step-1?open.behind:i===step?open.ahead:0
      shot.style.visibility=amount>0?'visible':'hidden'
      if(!amount)return
      shot.style.clipPath=amount>=1?'none':`circle(${amount*reach}px at ${x}px ${y}px)`
      shot.style.transform=`scale(${1.1-.1*amount})`
    })
    dim.style.opacity=String(light)
    const leaving=step?1-phase(part,.02,.1):1-phase(part,.05,.2),arriving=step===last-1?phase(part,.72,.95):phase(part,.86,.97)
    texts.forEach((text,i)=>{
      const amount=i===step?leaving:i===step+1?arriving:0
      text.style.opacity=String(amount)
      text.style.visibility=amount>.01?'visible':'hidden'
      if(amount>.01&&follow?.to===i&&follow.id===trip){
        follow=undefined
        text.querySelector<HTMLElement>('.next,a')?.focus({preventScroll:true})
      }
      text.style.setProperty('--rise',(i===step?amount-1:1-amount)*18+'px')
    })
    document.body.classList.toggle('dark',light>.4||night>.5)

    const along=phase(u,.15,.5)
    line.style.opacity=String(along)
    line.style.visibility=along>0?'visible':'hidden'
    marker.style.transform=`translateY(calc(var(--step)*${u}))`
    dots.forEach(({button},i)=>{
      if(Math.round(u)===i)button.setAttribute('aria-current','step')
      else button.removeAttribute('aria-current')
    })

    const words=sign(map.tracks,now)
    board.classList.toggle('on',!!words)
    if(words){
      number(words.line)
      name(words.name)
      kind(say(words.kind))
      badge.style.backgroundColor=colour(words.line)
    }
  }

  function frame(now:number){
    const target=wanted(),gap=Math.min(60,now-before)
    before=now
    if(intro<1)intro=calm.matches?1:clamp((now-born)/1800)
    // The same calm glide at every refresh rate.
    u=calm.matches||Math.abs(target-u)<.0004?target:u+(target-u)*(1-Math.exp(-gap/95))
    show(map.draw(u,intro,clock()))
    fetchShots()
    moving=u!==target||intro<1||clock()-drawn<.6
    if(moving)requestAnimationFrame(frame)
    else if(u===0&&!calm.matches)requestAnimationFrame(rest)
  }
  let last30=0
  function rest(now:number){
    if(moving||u!==0||calm.matches)return
    if(now-last30>30){
      last30=now
      map.idle(clock())
    }
    requestAnimationFrame(rest)
  }
  let drawn=-1
  function wake(){
    if(moving)return
    moving=true
    before=performance.now()
    requestAnimationFrame(frame)
  }

  function ride(to:number,focus=false){
    to=clamp(to,0,last)
    const from=wanted(),a=position(from),b=position(to),distance=Math.abs(b-a)/length()*total
    const id=++trip,began=performance.now(),time=clamp(distance*3100,700,9000)
    const go=(now:number)=>{
      if(id!==trip)return
      const t=calm.matches?1:clamp((now-began)/time)
      // An even speed in the middle, so a long ride does not race through its sights.
      const e=t<.2?t*t/.32:t>.8?1-(1-t)*(1-t)/.32:(t-.1)/.8
      scrollTo({top:a+(b-a)*e,behavior:'instant'})
      if(t<1)requestAnimationFrame(go)
      else if(focus){follow={to,id};wake()}
    }
    requestAnimationFrame(go)
  }

  addEventListener('scroll',wake,{passive:true})
  theme.addEventListener('change',wake)
  calm.addEventListener('change',wake)
  for(const event of ['wheel','touchstart','pointerdown'])addEventListener(event,()=>{trip++},{passive:true})
  addEventListener('keydown',event=>{
    if(film.open||event.altKey||event.ctrlKey||event.metaKey)return
    const by=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0
    if(by)ride(Math.round(wanted())+by,true)
    else trip++
  })
  texts.forEach((text,i)=>{
    // A click made with the keyboard has no detail, and its focus goes along.
    text.querySelector('.next')?.addEventListener('click',event=>ride(i+1,event instanceof MouseEvent&&event.detail===0))
  })
  let width=innerWidth
  addEventListener('resize',()=>{
    map.size()
    // A phone's address bar changes the height alone. The place on the page stays.
    if(innerWidth!==width){
      width=innerWidth
      scrollTo({top:position(u),behavior:'instant'})
    }
    wake()
  })
  const speak=()=>{
    for(const dot of dots)dot.name()
    line.setAttribute('aria-label',say('stops'))
    wake()
  }
  languages(speak)
  speak()

  void Promise.all(['620 15px Finlandica','700 17px Finlandica'].map(font=>document.fonts.load(font))).then(wake)
  const later=(work:()=>void)=>{if('requestIdleCallback' in window)requestIdleCallback(work,{timeout:1500});else setTimeout(work,300)}
  const prefetched=new Set<string>()
  function prefetch(href:string,as?:string){
    const url=new URL(href,location.href)
    if(url.origin!==location.origin||prefetched.has(url.href))return
    prefetched.add(url.href)
    const link=document.createElement('link')
    link.rel='prefetch'
    link.href=url.href
    if(as)link.as=as
    document.head.append(link)
  }
  let warmedPlay=false
  function warmPlay(){
    if(warmedPlay)return
    const net=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection
    if(net?.saveData)return
    warmedPlay=true
    prefetch('/play/','document')
    void fetch('/play/',{credentials:'same-origin'}).then(r=>r.ok?r.text():'').then(html=>{
      if(!html)return
      const doc=new DOMParser().parseFromString(html,'text/html')
      const base=new URL('/play/',location.href)
      for(const link of doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]:not([data-later])')){
        const href=link.getAttribute('href')
        if(href)prefetch(new URL(href,base).href,'style')
      }
      let preloads=0
      for(const link of doc.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="image"],link[rel="modulepreload"]')){
        if(link.rel==='modulepreload'&&++preloads>10)continue
        const href=link.getAttribute('href')
        if(href)prefetch(new URL(href,base).href,link.rel==='modulepreload'?'script':'image')
      }
      for(const script of doc.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')){
        const src=script.getAttribute('src')
        if(src)prefetch(new URL(src,base).href,'script')
      }
    }).catch(()=>{/* Prefetch is optional. */})
  }
  for(const play of all('a.play',HTMLAnchorElement)){
    play.addEventListener('pointerenter',warmPlay,{once:true,passive:true})
    play.addEventListener('touchstart',warmPlay,{once:true,passive:true})
  }
  later(()=>{
    void fetch('/landing/detail.json').then(async answer=>{
      if(!answer.ok)return
      drawn=clock()
      map.fill(await answer.json() as Square[],drawn=clock())
      wake()
    }).catch(()=>{/* The lines and the shore are enough to find the way. */})
    void import('../ui/releases.js').then(({releases})=>{requireNode('version').textContent=releases[0].version})
    warmPlay()
  })
}

start().catch((error:unknown)=>{
  // Without its map the page is a plain list of the same texts.
  console.error(error)
  const plain=document.createElement('link')
  plain.rel='stylesheet'
  plain.href='/landing/plain.css'
  document.head.append(plain)
})
