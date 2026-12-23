/** Ask for a full garbage collection. A page cannot do that directly, and
 * WebKit may let megabytes by the thousand wait for one: a reloaded page starts
 * beside everything the page before it held. WebKit does collect when
 * WebAssembly memories run short, so ask for a few and drop them. They stay
 * untouched and cost no real memory. Elsewhere this does nothing useful.
 *
 * On iOS only three of them fit, 4 GB of address space each, so the fourth waits
 * for a full collection on the main thread. Call this only behind the loading
 * cover, never beside the first pictures of the menu. */
export function askToCollect(){
  try{for(let i=0;i<8;i++)new WebAssembly.Memory({initial:1})}
  catch{/* None left also asks for a collection. */}
}
