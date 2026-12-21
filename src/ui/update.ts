/** The desktop shell serves the game from its own scheme. The web edition is always current. */
export const desktop=typeof location!=='undefined'&&location.protocol==='ratikka:'

/** Show the download link when the shell knows of a newer release. The shell makes the request. */
export async function offerUpdate(link:HTMLElement,wanted:boolean,get:(url:string)=>Promise<Response>=fetch){
  if(!wanted){link.hidden=true;return}
  try{
    const response=await get('./update.json')
    if(response.status!==200)return
    const update:unknown=await response.json()
    if(!update||typeof update!=='object'||!('version' in update)||!('url' in update)||
      typeof update.version!=='string'||typeof update.url!=='string'||!(link instanceof HTMLAnchorElement))return
    link.textContent='Update to '+update.version
    link.title='Download the new version'
    link.href=update.url
    link.hidden=false
  }catch{
    // The game works offline. Look again at the next start.
  }
}
