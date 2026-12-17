"""Native floor and sightline checks for the July detour geometry.

No routing API, no player locomotion and no present-day service changes.
"""
CHECK_L_TRANSFER = """
  window.checkTapiolaLTransfer=()=>{
    const rooms=Object.fromEntries(v.plan.rooms.map(room=>[room.id,room]))
    const east=[...rooms.eastHall.waypoints].reverse().slice(0,3)
    const connector=[...rooms.overlook.waypoints].reverse()
    const bank=id=>v.plan.banks.find(b=>b.id===id)
    const westLower=bank('westLower'), eastLower=bank('eastLower')
    function point(b,end,forward,side){
      const len=Math.hypot(b.high[0]-b.low[0],b.high[2]-b.low[2])
      const x=(b.high[0]-b.low[0])/len,z=(b.high[2]-b.low[2])/len
      const a=b[end];return [a[0]+x*forward-z*side,a[1],a[2]+z*forward+x*side]
    }
    // Avoid the west upper casing, and go around the east lower bank
    // comb before lining up with the down lane. These are witnesses in
    // the fitted model, not claims about the path a passenger must take.
    const pathWest=[...east,...connector.slice(1),point(bank('westUpper2'),'low',-1.42,0),
      point(westLower,'high',2.2,-1.75),point(westLower,'high',.30,-1.75)]
    const pathEast=[...east,point(eastLower,'high',1.25,1.71),
      point(eastLower,'high',1.25,-1.75),point(eastLower,'high',.30,-1.75)]
    scene.updateMatrixWorld(true)
    const cast=new T.Raycaster(),down=new T.Vector3(0,-1,0), report={floor:0,clearance:0,combs:0,errors:[]}
    function floor(a,name){
      cast.set(a.clone().add(new T.Vector3(0,.35,0)),down);cast.far=.37
      const hit=cast.intersectObject(v.group,true)[0]
      if(!hit||Math.abs(hit.point.y-a.y)>.15)report.errors.push([name,'floor',a.toArray(),hit?.point.y])
    }
    for(const [name,pts] of [
      ['east to west bank',pathWest],['west to east hall',[...pathWest].reverse()],
      ['east hall to east bank',pathEast],['east bank to east hall',[...pathEast].reverse()],
    ]){
      for(let i=1;i<pts.length;i++){
        const a=new T.Vector3(...pts[i-1]),b=new T.Vector3(...pts[i]),d=b.clone().sub(a),L=d.length()
        if(L<.01)continue
        const axis=d.normalize(),side=new T.Vector3(-axis.z,0,axis.x),n=Math.ceil(L/.65)
        for(let j=0;j<=n;j++)for(const r of [0,.28,-.28]){
          if((i===1&&j===0||i===pts.length-1&&j===n)&&r)continue
          const p=a.clone().addScaledVector(axis,L*j/n).addScaledVector(side,r)
          if(!v.walkable(p.toArray()))report.errors.push([name,'room shape',p.toArray()])
          floor(p,name);report.floor++
        }
        for(const y of [.82,1.66])for(const r of [0,.28,-.28]){
          cast.set(a.clone().add(new T.Vector3(0,y,0)).addScaledVector(side,r),axis)
          cast.far=L-.001
          const hit=cast.intersectObject(v.group,true)[0]
          if(hit)report.errors.push([name,'clearance',hit.point.toArray()])
          report.clearance++
        }
      }
    }
    for(const b of [eastLower,westLower])for(const centre of [-1.75,0,1.75])
      for(const side of [centre,centre-.28,centre+.28])for(const f of [-.18,.18]){
        floor(new T.Vector3(...point(b,'high',f,side)),b.id+' comb')
        report.combs++
      }
    return report
  }
"""
