import './pilot.js'
// The first import of the game, so its first act. web/index.html waits for it, and says so when it takes too long.
dispatchEvent(new Event('ratikka-arrived'))
if(typeof document!=='undefined'){
  const promote=()=>document.querySelectorAll<HTMLLinkElement>('link[data-later]').forEach(link=>{link.media='all';link.removeAttribute('data-later')})
  if(document.readyState==='complete')promote()
  else addEventListener('load',promote,{once:true})
}
export {}
