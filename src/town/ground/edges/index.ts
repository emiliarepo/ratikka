// Pure data, no renderer lifetime or texture cache. Ground remains authoritative.
type Grid = string | Uint8Array
interface EdgeTile {factor:number; ground:Grid; edges?:Grid}

export function decodeBase64(value:string) {
  const codec: {fromBase64?:(s:string)=>Uint8Array<ArrayBuffer>} & Uint8ArrayConstructor = Uint8Array
  if(codec.fromBase64)return codec.fromBase64(value)
  const binary=atob(value),result=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)result[i]=binary.charCodeAt(i)
  return result
}

function bytes(value:Grid) {
  return typeof value === "string" ? decodeBase64(value) : value
}

export function decodeEdges(tile:EdgeTile) {
  if (!tile.edges) return null
  const size = tile.factor * 192 + 2
  const src = bytes(tile.edges), ground = bytes(tile.ground)
  const n = size * size
  if ((tile.factor !== 1 && tile.factor !== 3) || ground?.length !== n) throw Error('Bad RC edge grid')
  const data = new Uint8Array(n*4)
  let pos = 0
  for (let i = 0; i < n; ++i) {
    if ((i+1)%size && ground[i] !== ground[i+1]) data[i*4] = src[pos++]
  }
  for (let i = 0; i < n-size; ++i) {
    if (ground[i] !== ground[i+size]) data[i*4+1] = src[pos++]
  }
  for (const channel of [2,3]) {
    let i = 0
    while (i < n) {
      const value = src[pos++], end = i + src[pos++] + 1
      if (!(end <= n)) throw Error('Bad RC edge run')
      if (value) for (; i < end; ++i) data[i*4+channel] = value
      else i = end
    }
  }
  if (pos !== src.length) throw Error('Bad RC edge length')
  return {data, width:size, height:size}
}

// Append after the rcLand declaration in the detailed terrain shader.
// Order around a centre-to-centre square is NW, NE, SE, SW.
export const edgeGLSL = `
uniform sampler2D rcEdges;
float rcRoadSign(float id) { return (id == 7. || id == 22.) ? -1. : 1.; }
float rcMaterial(ivec2 p) { return floor(texelFetch(rcLand,p,0).r*255.+.5); }

// Follow two crossings clockwise. Their chord partitions the square.
float rcChordDist(vec4 t, vec2 f) {
  vec2 p = t.x>0. ? vec2(t.x,0.) : t.y>0. ? vec2(1.,t.y) : vec2(t.z,1.);
  vec2 q = t.w>0. ? vec2(0.,t.w) : t.z>0. ? vec2(t.z,1.) : vec2(1.,t.y);
  vec2 v = q-p;
  float len = max(length(v), .0001);
  return dot(f-p,vec2(-v.y,v.x))/len;
}
bool rcFirst(vec4 t, vec2 f) {
  return rcChordDist(t, f) >= 0.;
}

// Clip each neighbouring region to its own edge of a narrow mapped strip.
float rcStrip(vec4 ids, vec4 code, vec4 t, vec2 f) {
  float strip = any(greaterThanEqual(code,vec4(134.))) ? 13. :
                any(greaterThanEqual(code,vec4(34.))) || any(equal(ids,vec4(12.))) ? 12. : 13.;
  vec4 dual = step(vec4(34.),code);
  vec4 pair = mod(code-34.,100.);
  vec4 lo = mix(t,(floor(pair/10.)+.5)/10.,dual);
  vec4 hi = mix(t,(mod(pair,10.)+.5)/10.,dual);
  for(int j=0;j<4;j++) {
    float m = ids[j];
    if(m==strip) continue;
    vec4 same = vec4(equal(ids,vec4(m)));
    vec4 boundary = abs(same-same.yzwx);
    vec4 links = boundary*mix(hi,lo,same.xywx);
    if(dot(boundary,vec4(1.))==2. && rcFirst(links,f)==(same.x>0.)) return m;
  }
  return strip;
}

// Whether a strip runs from corner to corner. Where both pairs match, only a kerb or tram bed is a strip.
bool rcCrossing(vec2 pair, vec2 other) {
  return pair.x==pair.y && (other.x!=other.y || pair.x==12. || pair.x==13.);
}

// Such a strip leaves two corners. Cut off each of them alone, or the strip shrinks to a point.
float rcDiagonal(vec4 ids, vec4 t, vec2 f) {
  bool even = rcCrossing(ids.xz,ids.yw);
  vec4 first = even ? vec4(0.,1.,0.,0.) : vec4(1.,0.,0.,0.), second = first.zwxy;
  if(rcFirst(abs(first-first.yzwx)*t,f)==(first.x>0.)) return even ? ids.y : ids.x;
  if(rcFirst(abs(second-second.yzwx)*t,f)==(second.x>0.)) return even ? ids.w : ids.z;
  return even ? ids.x : ids.y;
}

float rcLink(float u, float code, float left, float right) {
  if(code<=33.) return u<(code-.5)/33. ? left:right;
  float pair = mod(code-34.,100.);
  if(u<(floor(pair/10.)+.5)/10.) return left;
  if(u>(mod(pair,10.)+.5)/10.) return right;
  return code>=134. ? 13.:12.;
}

void rcResolve(vec2 groundUV, inout float id, out float occlusion, out float curb, out float secondId, out float blend) {
  // Every cell has its own chord, so the screen-space change of its distance
  // jumps between cells. Step the position across a pixel on one chord instead.
  vec2 dx = dFdx(groundUV), dy = dFdy(groundUV);
  vec2 grid = groundUV+.5;
  ivec2 ij = ivec2(floor(grid));
  vec2 f = fract(grid);
  vec4 a = texelFetch(rcEdges,ij,0);
  vec4 b = texelFetch(rcEdges,ij+ivec2(1,0),0);
  vec4 c = texelFetch(rcEdges,ij+ivec2(1,1),0);
  vec4 d = texelFetch(rcEdges,ij+ivec2(0,1),0);
  vec4 weights = vec4(1.-f.x,f.x,f.x,1.-f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
  occlusion = dot(weights,vec4(a.b,b.b,c.b,d.b))*(255./64.);
  curb = 1.;
  secondId = id;
  blend = 0.;
  vec4 code = floor(vec4(a.r,b.g,d.r,a.g)*255.+.5);
  vec4 t = clamp((code-.5)/33.,0.,1.);
  vec4 mask = step(vec4(.001),t);
  float count = dot(mask,vec4(1.));
  vec4 proximity = vec4(a.a,b.a,c.a,d.a);
  if(count == 0. && dot(proximity,vec4(1.)) == 0.) return;

  vec4 ids = vec4(rcMaterial(ij),rcMaterial(ij+ivec2(1,0)),
                  rcMaterial(ij+ivec2(1,1)),rcMaterial(ij+ivec2(0,1)));
  vec4 signs = vec4(rcRoadSign(ids.x),rcRoadSign(ids.y),rcRoadSign(ids.z),rcRoadSign(ids.w));
  float sd = dot(weights,signs*(1.-proximity*(255./128.)))*.48;
  bool hasCurb = dot(step(vec4(34.),code)-step(vec4(134.),code),vec4(1.))>0.;
  bool hasBed = any(greaterThanEqual(code,vec4(134.)));
  bool stripCorner = any(equal(ids,vec4(12.))) || any(equal(ids,vec4(13.)));
  if(count<4. && !(hasCurb && hasBed) && (hasCurb || hasBed || (count==3. && stripCorner))) {
    id = rcStrip(ids,code,t,f);
  } else if(count==4. && !hasCurb && !hasBed && rcCrossing(ids.xz,ids.yw)!=rcCrossing(ids.yw,ids.xz)) {
    id = rcDiagonal(ids,t,f);
  } else if(count == 2. && !hasCurb && !hasBed) {
    float other = t.x>0. ? ids.y : t.y>0. ? ids.z : ids.w;
    float cd = rcChordDist(t,f);
    bool firstSide = cd >= 0.;
    id = firstSide ? ids.x : other;
    secondId = firstSide ? other : ids.x;
    if(secondId != id) {
      float aa = max(abs(rcChordDist(t,f+dx)-cd)+abs(rcChordDist(t,f+dy)-cd), .004);
      blend = (1. - smoothstep(0., aa, abs(cd))) * .5;
    }
  } else if(count > 0.) {
    // Fan from the centre for saddles and multi-way junctions. Adjacent
    // squares always use the exact same crossing on their shared side.
    vec2 r = f-.5;
    vec2 u = .5+.5*r/max(.00001,max(abs(r.x),abs(r.y)));
    if(abs(r.x)>abs(r.y))
      id = r.x>0. ? rcLink(u.y,code.y,ids.y,ids.z) : rcLink(u.y,code.w,ids.x,ids.w);
    else
      id = r.y>0. ? rcLink(u.x,code.z,ids.w,ids.z) : rcLink(u.x,code.x,ids.x,ids.y);
  }
  if(hasCurb || hasBed || (id!=7. && id!=22. && id!=6. && id!=10. && id!=11. && id!=12.)) return;
  float activeWeight = dot(weights,step(vec4(.001),proximity));
  // Profile in metres, with a dark gutter, bright chamfer and recessed joint.
  float gutter = 1.-smoothstep(.012,.065,abs(sd+.014));
  float lip = smoothstep(.0,.024,sd)*(1.-smoothstep(.084,.106,sd));
  float joint = 1.-smoothstep(.002,.016,abs(sd-.107));
  curb += smoothstep(.42,.93,activeWeight)*(.19*lip-.32*gutter-.22*joint);
}
`
