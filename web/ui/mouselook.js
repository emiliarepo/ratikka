// The caller owns camera eligibility. A short click opts in, so dragging
// still works on the very first gesture, including in embedded browsers.
export class MouseLook{
  constructor(canvas,eligible,look,onRelease){
    this.canvas=canvas
    this.eligible=eligible
    this.until=0
    document.addEventListener('mousemove',e=>{
      if(this.locked&&eligible())look(e.movementX,e.movementY)
    })
    document.addEventListener('pointerlockchange',()=>{
      if(this.locked){
        // A release and a new click can both be reported after the next paint.
        // Each event reflects the current lock, even the delayed release event.
        if(!eligible()||document.hidden){this.clear();return}
        if(this.active)return
        if(!this.pending){this.clear();return}
        this.active=true
        this.pending=null
        this.hint(3200)
      }else if(this.active){
        this.active=false
        // Browsers may consume Escape before a keydown reaches the page.
        // An explicit exit for maps and camera changes is handled by clear().
        if(eligible())onRelease()
        this.hint(4500)
      }
    })
    document.addEventListener('pointerlockerror',()=>this.failed(this.pending))
  }
  get locked(){return document.pointerLockElement===this.canvas}
  get supported(){return !!(this.canvas.requestPointerLock&&document.exitPointerLock)}
  hint(ms){this.until=performance.now()+ms}
  tip(touch){
    if(!this.eligible()||performance.now()>=this.until)return ''
    if(this.locked)return 'P to pause and release the mouse'
    if(touch)return 'Move with the left pad · drag to look'
    return 'W A S D to walk · '+(this.supported&&!this.denied?'click to look around':'drag to look around')
  }
  down(e){
    this.click=null
    if(e.pointerType==='mouse'&&e.button===0&&this.supported&&this.eligible()&&!this.locked&&!this.pending)
      this.click={id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  move(e){
    const c=this.click
    if(c&&Math.hypot(e.clientX-c.x,e.clientY-c.y)>4)this.click=null
  }
  up(e){
    this.move(e)
    const c=this.click
    this.click=null
    if(!c||e.pointerId!==c.id||e.type!=='pointerup'||!this.eligible())return
    this.pending=c
    try{
      this.canvas.requestPointerLock()?.catch(()=>this.failed(c))
    }catch{this.failed(c)}
  }
  failed(c){
    if(!c||this.pending!==c)return
    this.pending=null
    this.denied=true
    this.hint(5000)
  }
  clear(){
    this.click=this.pending=null
    this.active=false
    if(this.locked)document.exitPointerLock()
  }
}
