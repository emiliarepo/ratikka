// Bedrock for the ground shader. All coordinates are world metres, sampled on
// three axes so a cliff keeps the same grain as a flat outcrop.
const common=`
  uniform sampler2D rcRock;
  uniform vec3 rcRockAt;
  // A lattice of joints, tilted off the compass and off level.
  const mat3 rcJoints=mat3(.799,.114,-.590, -.087,.993,.075, .595,-.009,.804);
  vec4 rockHash(vec3 c){
    return texelFetch(grains,ivec2(mod(floor(c.xy)+vec2(floor(c.z)*37.,floor(c.z)*113.),256.)),0);
  }
  // Rows of blocks with staggered ends. edge holds metres to the joints and
  // block a random value for each stone.
  vec4 rockBlocks(vec3 q,vec3 size,out vec3 edge,out vec3 cell){
    vec3 g=q/size;
    cell.y=floor(g.y);
    vec4 row=rockHash(vec3(cell.y,7.,3.));
    // Slanted ends keep the blocks from reading as laid masonry.
    g.x+=row.x*3.+(fract(g.y)-.5)*(row.z-.5)*1.1;g.z+=row.y*3.+(fract(g.y)-.5)*(row.w-.5)*1.1;
    cell.x=floor(g.x);
    g.z+=rockHash(vec3(cell.xy,5.)).z;
    cell.z=floor(g.z);
    vec3 f=fract(g);
    edge=min(f,1.-f)*size;
    return rockHash(cell);
  }
`
export const rockVertex=`
  ${common}
  float rockNoise(vec2 p){return textureLod(grains,p/256.,0.).r;}
  // How far each block stands proud of the surveyed ground, in metres.
  float rockRelief(vec3 p,float cut){
    vec3 warp=vec3(rockNoise(p.xz*.7+p.y*.31),rockNoise(p.zx*.6-p.y*.27+31.),rockNoise(p.xz*.8+p.y*.4+77.))-.5;
    warp.y+=2.4*(rockNoise(p.xz*.21+p.y*.13)-.5);
    vec3 edge,cell;
    vec4 stone=rockBlocks(rcJoints*(p+warp*.7),vec3(2.3,1.25,1.9),edge,cell);
    vec4 chip=rockBlocks(rcJoints*(p+warp*.3+9.),vec3(.62,.41,.53),edge,cell);
    float worn=rockNoise(p.xz*.9+p.y*.6)*.6+rockNoise(p.zx*2.1-p.y*1.7)*.4;
    return mix(.05+.2*worn*(.6+.4*stone.x),.02+.30*stone.x*stone.x+.12*chip.y,cut);
  }
`
export const rockFragment=`
  ${common}
  uniform float rcRockTier;
  varying vec3 rcFace, rcPattern;
  varying float rcLoose;
  bool rcBent=false;
  float rcStone=.7;
  vec3 rcNormal=vec3(0.,1.,0.);
  vec3 rcDx,rcDy,rcSides;
  vec4 rockTri(float scale){
    float s=scale/256.;
    vec3 p=rcPattern*s,a=rcDx*s,b=rcDy*s;
    vec4 c=vec4(0.);
    if(rcSides.x>0.)c+=rcSides.x*textureGrad(grains,p.zy,a.zy,b.zy);
    if(rcSides.y>0.)c+=rcSides.y*textureGrad(grains,p.xz+.37,a.xz,b.xz);
    if(rcSides.z>0.)c+=rcSides.z*textureGrad(grains,p.xy+.71,a.xy,b.xy);
    return c;
  }
  void rockSides(){
    rcSides=pow(abs(rcFace),vec3(5.));
    rcSides=max(rcSides/(rcSides.x+rcSides.y+rcSides.z)-.08,0.);
    rcSides/=rcSides.x+rcSides.y+rcSides.z;
  }
  // Tilt the normal by the screen slope of a height in metres.
  vec3 rockBump(vec3 n,float height,float strength){
    vec3 u=cross(rcDy,n),v=cross(n,rcDx);
    float det=dot(rcDx,u);
    vec3 slope=(u*dFdx(height)+v*dFdy(height))*sign(det)/max(abs(det),1.e-8);
    return normalize(n-slope*strength*min(1.,1.1/max(length(slope),1.e-4)));
  }
  // Joints seen edge-on are thin. A face lying along one shows no line.
  float rockSeam(vec3 edge,vec3 n,vec3 kept,float width,float pixel){
    vec3 across=sqrt(max(1.-n*n,.0001));
    vec3 d=edge/across+step(across,vec3(.45))+(1.-kept)*9.;
    float e=min(d.x,min(d.y,d.z));
    return (1.-smoothstep(width*.4,width+pixel,e))*min(1.,width*1.6/pixel);
  }
  vec3 rockStone(float cut,float weight,float near,out float mossy,out float rough){
    vec3 n=normalize(rcFace),p=rcPattern;
    vec4 broad=rockTri(.23),mid=rockTri(1.3),fine=rockTri(8.5);
    float pixel=max(length(rcDx),length(rcDy));
    // Grey gneiss, with red granite in patches a few hundred metres wide.
    float red=smoothstep(.50,.74,texture2D(grains,p.xz*(.006/256.)+.13).b*.72+broad.r*.28);
    vec3 tone=mix(vec3(.262,.259,.252),vec3(.335,.262,.226),red*.8);
    vec3 warp=vec3(mid.r-.5,mid.g-.5,broad.b-.5);
    float layer=dot(p,vec3(.31,.83,-.46))+warp.x*.35+broad.g*1.1;
    vec4 bands=textureGrad(grains,vec2(layer*4.1,broad.r*3.)/256.,vec2(dot(rcDx,vec3(.31,.83,-.46))*4.1/256.,0.),vec2(dot(rcDy,vec3(.31,.83,-.46))*4.1/256.,0.));
    tone*=.80+.40*bands.r*(1.-.4*red)+.22*(broad.a-.5);
    // Light has no relief to line up with, so it bends the joints with the
    // noise it already read. Elsewhere this matches rockRelief.
    vec3 bend=vec3(warp.x,warp.y+warp.z*2.,mid.a-.5);
    if(rcRockTier>0.){
      vec2 a=(p.xz*.7+p.y*.31)/256.,b=(p.zx*.6-p.y*.27+31.)/256.,c=(p.xz*.8+p.y*.4+77.)/256.,u=rcDx.xz/256.,v=rcDy.xz/256.;
      bend=vec3(textureGrad(grains,a,u,v).r,textureGrad(grains,b,u.yx,v.yx).r,textureGrad(grains,c,u,v).r)-.5;
      bend.y+=2.4*(textureGrad(grains,(p.xz*.21+p.y*.13)/256.,u*.3,v*.3).r-.5);
    }
    vec3 q=rcJoints*(p+bend*.7+warp*.09);
    vec3 axis=rcJoints*n,edge,cell;
    vec4 stone=rockBlocks(q,vec3(2.3,1.25,1.9),edge,cell);
    // Weathered rock keeps only some joints open.
    vec3 kept=step(mix(vec3(.62,.5,.66),vec3(.2,.12,.2),cut),stone.xyz);
    float seam=rockSeam(edge,axis,kept,mix(.026,.013,cut),pixel)*smoothstep(mix(.30,.36,cut),.66,mid.a*.6+fine.a*.15+.12);
    tone*=1.+(stone.y-.5)*mix(.10,.42,cut);
    float height=.05*mid.b+.012*fine.r;
    vec3 tilt=(stone.xyz-.5)*mix(.12,.95,cut);
    if(rcRockTier>0.&&near*cut>.02){
      vec3 e2,c2;
      vec4 chip=rockBlocks(q+9.+(fine.rgb-.5)*.05,vec3(.62,.41,.53),e2,c2);
      float broken=cut*step(.34,stone.w)*near;
      seam=max(seam,broken*.5*smoothstep(.4,.6,mid.r)*rockSeam(e2,axis,step(vec3(.3),chip.xyz),.009,pixel));
      tilt+=(chip.xyz-.5)*.62*broken;
      tone*=1.+(chip.w-.5)*.26*broken;
    }
    if(rcRockTier>1.&&near>.02){
      // Feldspar, quartz and black mica, then half-round holes left by drills.
      vec4 mica=rockTri(131.);
      float sharp=near*(1.-smoothstep(.006,.03,pixel));
      if(pixel<.003)mica=mix(mica,rockTri(389.),.5*(1.-smoothstep(.0012,.003,pixel)));
      tone*=1.+sharp*(1.0*(mica.r-.5)-.45*smoothstep(.70,.9,mica.g));
      tone+=sharp*vec3(.13,.10,.085)*smoothstep(.72,.9,mica.b);
      height+=.0022*mica.r*sharp;
      float along=abs(axis.x)<abs(axis.z)?q.x:q.z;
      float hole=abs(fract(along/.85+stone.x)-.5)*.85;
      float drilled=cut*step(.62,stone.z)*smoothstep(.55,.3,n.y)*smoothstep(.02,.1,edge.y);
      height-=.03*drilled*sqrt(max(0.,1.-hole*hole/.0012));
      tone*=1.+drilled*near*.35*(1.-smoothstep(.02,.04,abs(hole-.036)));
    }
    height-=.02*seam;
    // Rain draws dark streaks and rust down a face.
    float steep=smoothstep(.75,.35,n.y);
    float streak=fine.a*.25+mid.a*.45+.12;
    if(rcRockTier>0.&&steep>.02)streak=mix(textureGrad(grains,p.zy*vec2(1.9,.13)/256.,rcDx.zy/128.,rcDy.zy/128.),
      textureGrad(grains,p.xy*vec2(1.9,.13)/256.,rcDx.xy/128.,rcDy.xy/128.),rcSides.z/(rcSides.x+rcSides.z+.001)).r;
    tone*=1.-steep*.42*smoothstep(.52,.78,streak);
    tone=mix(tone,tone*vec3(1.25,.86,.58),steep*cut*smoothstep(.60,.82,streak*.5+mid.a*.5)*.7);
    // Pale lichen in round spots, dark lichen in broad stains.
    float lichen=cut>.9?0.:smoothstep(.60,.70,mid.a*.55+(rcRockTier>0.?rockTri(3.7).b:fine.b)*.45)*(1.-.75*cut);
    tone=mix(tone,vec3(.40,.41,.345)*(.8+.4*fine.g),lichen*.55);
    tone*=1.-.34*smoothstep(.55,.75,broad.b*.6+mid.g*.4)*(1.-.6*cut);
    tone*=1.-mix(.8,.62,cut)*seam;
    // Undercut ledges hold shade.
    tone*=1.-.30*cut*near*(1.-smoothstep(0.,.32,edge.y))*step(.35,stone.w);
    mossy=smoothstep(.59,.70,broad.r*.34+mid.r*.22+fine.b*.30+(1.-weight)*.62+n.y*.13+seam*.10*(1.-cut)-cut*.10);
    tone=mix(tone,mix(vec3(.105,.125,.032),vec3(.17,.17,.055),mid.g)*(.62+.8*fine.r),mossy*.92);
    height+=mossy*.03*fine.r;
    n=normalize(n+transpose(rcJoints)*tilt*(1.-mossy)*(1.-.5*step(.5,rcLoose)));
    rcNormal=rockBump(n,height,mix(.35,1.,near));
    rough=mix(.62,.95,mossy);
    return tone;
  }
  // Turf hangs on a bank until it is too steep to root, then earth shows.
  vec3 rockBank(vec3 turf,float near){
    vec3 n=normalize(rcFace);
    vec4 broad=rockTri(.8),tuft=rockTri(4.6),blade=rcRockTier>0.?rockTri(23.):tuft.brga;
    float bare=smoothstep(.40,.62,(1.-n.y)*.62+(broad.r-.5)*.55+(tuft.g-.5)*.34);
    vec3 earth=vec3(.17,.118,.072)*(.62+.5*tuft.b+.34*blade.r);
    earth=mix(earth,vec3(.30,.275,.24)*(.7+.6*blade.b),smoothstep(.74,.8,tuft.a)*.8);
    vec3 grass=turf*mix(vec3(.74,.86,.70),vec3(1.10,1.06,.84),broad.g)*(.52+.42*tuft.r+.46*blade.g);
    rcNormal=rockBump(n,.10*tuft.r+.02*blade.g,.8*mix(.3,1.,near));
    return mix(grass,earth,bare*.86);
  }
  // Paving on a wall-steep metre is a retaining wall the survey smoothed over.
  vec3 rockWall(float near){
    vec4 broad=rockTri(.5),fine=rockTri(19.);
    float lift=abs(fract(rcPattern.y/1.2)-.5)*1.2,pixel=abs(rcDx.y)+abs(rcDy.y)+.001;
    float joint=(1.-smoothstep(.008,.014+pixel,lift))*min(1.,.02/pixel);
    rcNormal=normalize(rcFace);
    return vec3(.36,.352,.335)*(.80+.30*broad.r+.12*fine.r)*(1.-.35*joint);
  }
`
// Runs after the ground picks its material. Returns with id set to whatever
// grows around the rock, so the ground shader paints the uncovered part.
export const rockResolve=`
  rcDx=dFdx(rcPattern);rcDy=dFdy(rcPattern);
  float rockNy=normalize(rcFace).y,rockWeight=0.,rockCut=0.,rockCover=0.;
  bool rockSoft=id<5.5||id==9.||id==14.||id==15.;
  bool steepPaving=!rockSoft&&id<30.&&id!=12.&&id!=13.&&id!=20.&&rockNy<.64;
  if(rcLoose>.5){rockWeight=1.;rockCut=.25;id=4.;}
  else if(rockSoft||steepPaving){
    vec2 r=texture2D(rcRock,(rcPattern.xz-rcRockAt.xy+.5)/193.).rg*rcRockAt.z;
    rockWeight=r.x;rockCut=r.y;
  }
  if(id==4.){id=rockSoft&&edgeSecond<3.5?edgeSecond:0.;edgeSecond=id;edgeBlend=0.;}
  else if(edgeSecond==4.){edgeSecond=id;edgeBlend=0.;}
`
export const rockPaint=`
  bool rockBankHere=rockSoft&&rockNy<.86&&worldPos.y>.3,rockWallHere=steepPaving&&rockWeight<.3;
  if(rockWeight>.12||rockBankHere||rockWallHere){
    rockSides();
    float rockNear=(1.-smoothstep(30.,110.,reach));
    rcNormal=normalize(rcFace);
    vec3 rockGround=albedo;
    if(rockWallHere){rockGround=rockWall(rockNear);rcBent=true;}
    else if(rockBankHere&&rockWeight<.95){
      float lean=smoothstep(.86,.74,rockNy);
      vec3 bank=rockBank(id==9.||id==15.?vec3(.17,.17,.07):base,rockNear);
      bank=mix(bank,bank*vec3(1.42,.9,.7),autumn);
      rockGround=mix(albedo,mix(bank,vec3(.77,.8,.84),snow*.8*smoothstep(.35,.7,rockNy)),lean);
      rcBent=true;
    }
    if(rockWeight>.12){
      vec3 plain=rcNormal;
      // Solid rock needs no ragged edge.
      if(rockWeight>.985)rockCover=1.;
      else rockCover=smoothstep(.40,.52,rockWeight+(rockTri(1.9).g-.5)*.62+(rcRockTier>0.?rockTri(9.).r-.5:0.)*.34);
      if(rockCover>.01){
        float mossy,rough;
        vec3 stone=rockStone(rockCut,rockWeight,rockNear,mossy,rough);
        stone=mix(stone,vec3(.77,.81,.86)*(.88+.2*patina),snow*smoothstep(.52,.80,rcNormal.y+(mineral.g-.5)*.3)*.94);
        rcNormal=normalize(mix(plain,rcNormal,rockCover));
        rcBent=true;
        rockGround=mix(rockGround,stone,rockCover);
        rcStone=rough;
      }
    }
    albedo=rockGround;
  }
`
