// Part of the existing façade shader. Use its curtain, blind, bay and parallax
// coordinates so the same room is visible from the street and in reflections.
export const windowLight=`
    if(high>.0){
      float shine=max(0.,dot(refl,sunDir));
      reflected+=sunlight*lowSun*pow(shine,240.)*(.44+.62*fullRow);
      float strength=high*night;
      if(strength>.001&&lamp>.0){
        // Temperature and intensity are fixed to the room. A few cooler
        // offices and shop interiors break up the warm residential rows.
        float cool=smoothstep(office?.55:.87,1.,tint);
        vec3 bulb=mix(vec3(1.,.35,.105),vec3(1.,.73,.40),room);
        bulb=mix(bulb,vec3(.69,.86,1.),cool);
        warmth=mix(warmth,bulb,strength);
        vec2 st=(inset-vec2(.5,sill))/vec2(2.*halfW,max(.14,lintel-sill));
        vec2 back=st-clamp(ang*vec2(.081,.073),vec2(-.26),vec2(.26));
        float drop=mix(.59,.83,glassID);
        vec2 source=(back-vec2((tint-.5)*.49,drop))*vec2(1.,.79);
        float pool=1./(1.+23.*dot(source,source));
        // Diffuse falloff onto the back wall, softer behind a blind. Keep
        // the silhouette of the furniture below the illuminated ceiling.
        float ledge=.13+.115*room;
        float foot=1.-smoothstep(ledge-.018,ledge+.026,back.y);
        float sillShade=1.-.44*foot*(1.-smoothstep(.26,.46,abs(back.x)));
        float shade=mix((.42+1.79*pool)*sillShade,.55+.26*pool,blind);
        shade*=1.-.36*curtain;
        float radiance=mix(.57+room*.44,shade,1.-fade);
        lit*=mix(1.,radiance*(.77+.64*glassID),strength);
      }
    }
`
