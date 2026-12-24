"""Draws posters as self-contained SVG: text is set with HarfBuzz and written as outlines, so no font file is needed to show them."""
import math
from pathlib import Path
import uharfbuzz as hb
import resvg_py

OUT=Path(__file__).resolve().parents[2]/'.local/adverts'
W,H=1200,1800
_faces={}
def _font(name,var):
    k=(name,tuple(sorted(var.items())))
    if k not in _faces:
        f=hb.Font(hb.Face(hb.Blob.from_file_path(str(OUT/'fonts'/(name+'.ttf')))))
        if var:f.set_variations(var)
        _faces[k]=f
    return _faces[k]
def n(v):
    s=f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s
def shape(s,font,size,track=0,feat=None,**var):
    f=_font(font,var);b=hb.Buffer();b.add_str(s);b.guess_segment_properties();b.language='fi'
    hb.shape(f,b,feat or {})
    return f,b,size/f.face.upem
def width(s,font,size,track=0,feat=None,**var):
    f,b,k=shape(s,font,size,track,feat,**var)
    return sum(p.x_advance for p in b.glyph_positions or [])*k+track*size*(len(b.glyph_infos)-1)
def outline(s,x,y,font,size,track=0,feat=None,**var):
    f,b,k=shape(s,font,size,track,feat,**var);o=[]
    def P(a,b_):return n(x+dx+a*k)+' '+n(y-b_*k)
    for g,p in zip(b.glyph_infos or [],b.glyph_positions or []):
        dx=p.x_offset*k
        for op,a in _ops(f,g.codepoint):
            o.append(op+' '.join(P(a[i],a[i+1]+p.y_offset) for i in range(0,len(a),2)))
        x+=p.x_advance*k+track*size
    return ''.join(o)
_ol={}
def _ops(f,g):
    k=(id(f),g)
    if k not in _ol:
        o=[];d=hb.DrawFuncs()
        d.set_move_to_func(lambda x,y,c:o.append(('M',(x,y))))
        d.set_line_to_func(lambda x,y,c:o.append(('L',(x,y))))
        d.set_quadratic_to_func(lambda a,b,x,y,c:o.append(('Q',(a,b,x,y))))
        d.set_cubic_to_func(lambda a,b,e,h,x,y,c:o.append(('C',(a,b,e,h,x,y))))
        d.set_close_path_func(lambda c:o.append(('Z',())))
        f.draw_glyph(g,d);_ol[k]=o
    return _ol[k]
class Doc:
    def __init__(s,bg='#fff',w=W,h=H):s.w,s.h,s.o,s.defs,s.id=w,h,[],[],0;s.rect(0,0,w,h,bg)
    def add(s,x):s.o.append(x)
    def uid(s):s.id+=1;return f'i{s.id}'
    def _a(s,fill,kw):return (f' fill="{fill}"' if fill else ' fill="none"')+''.join(f' {k.replace("_","-")}="{v}"' for k,v in kw.items())
    def rect(s,x,y,w,h,fill,r=0,**kw):s.add(f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}"'+(f' rx="{n(r)}"' if r else '')+s._a(fill,kw)+'/>')
    def circ(s,x,y,r,fill,**kw):s.add(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}"'+s._a(fill,kw)+'/>')
    def ell(s,x,y,a,b,fill,**kw):s.add(f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(a)}" ry="{n(b)}"'+s._a(fill,kw)+'/>')
    def path(s,d,fill=None,**kw):s.add(f'<path d="{d}"'+s._a(fill,kw)+'/>')
    def poly(s,p,fill,**kw):s.path('M'+'L'.join(n(x)+' '+n(y) for x,y in p)+'Z',fill,**kw)
    def line(s,p,stroke,w,**kw):s.path('M'+'L'.join(n(x)+' '+n(y) for x,y in p),None,stroke=stroke,stroke_width=w,**{'stroke_linecap':'round','stroke_linejoin':'round',**kw})
    def open(s,**kw):s.add('<g'+''.join(f' {k.replace("_","-")}="{v}"' for k,v in kw.items())+'>')
    def close(s):s.add('</g>')
    def grad(s,p1,p2,stops,radial=None):
        i=s.uid();st=''.join(f'<stop offset="{a}" stop-color="{c[0] if isinstance(c,tuple) else c}"'+(f' stop-opacity="{c[1]}"' if isinstance(c,tuple) else '')+'/>' for a,c in stops)
        s.defs.append(f'<radialGradient id="{i}" gradientUnits="userSpaceOnUse" cx="{p1[0]}" cy="{p1[1]}" r="{radial}">{st}</radialGradient>' if radial else f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{p1[0]}" y1="{p1[1]}" x2="{p2[0]}" y2="{p2[1]}">{st}</linearGradient>')
        return f'url(#{i})'
    def clip(s,inner):i=s.uid();s.defs.append(f'<clipPath id="{i}">{inner}</clipPath>');return f'url(#{i})'
    def blur(s,r):i=s.uid();s.defs.append(f'<filter id="{i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{r}"/></filter>');return f'url(#{i})'
    def text(s,t,x,y,font,size,fill,anchor='l',track=0,feat=None,op=None,**var):
        w=width(t,font,size,track,feat,**var)
        s.path(outline(t,x-(w if anchor=='r' else w/2 if anchor=='c' else 0),y,font,size,track,feat,**var),fill,**({'opacity':op} if op else {}))
        return w
    def lines(s,ts,x,y,font,size,lead,fill,**kw):
        for i,t in enumerate(ts):s.text(t,x,y+i*lead,font,size,fill,**kw)
        return y+(len(ts)-1)*lead
    def svg(s):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s.w} {s.h}" width="{s.w}" height="{s.h}"><defs>{"".join(s.defs)}</defs>{"".join(s.o)}</svg>'
    def save(s,name):
        v=s.svg()
        for kind,data in (('svg',v.encode()),('png',bytes(resvg_py.svg_to_bytes(svg_string=v,height=s.h,width=s.w)))):
            (OUT/kind).mkdir(parents=True,exist_ok=True)
            (OUT/kind/f'{name}.{kind}').write_bytes(data)
        print(name,len(v)//1024,'KB')
def mix(a,b,t):
    p=lambda c:[int(c[i:i+2],16) for i in (1,3,5)]
    return '#'+''.join(f'{max(0,min(255,round(u+(v-u)*t))):02x}' for u,v in zip(p(a),p(b)))
# ---- small 3D: flat faces, one light, painter's order
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a):l=math.sqrt(dot(a,a)) or 1;return tuple(x/l for x in a)
class Cam:
    def __init__(s,eye,at,scale,cx,cy,light=(.4,.8,.5),up=(0,1,0)):
        s.e=eye;s.f=unit(sub(at,eye));s.r=unit(cross(s.f,up));s.u=cross(s.r,s.f);s.k,s.cx,s.cy=scale,cx,cy;s.l=unit(light);s.faces=[]
    def p(s,q):
        d=sub(q,s.e);z=dot(d,s.f);return (s.cx+s.k*dot(d,s.r)/z,s.cy-s.k*dot(d,s.u)/z)
    def face(s,pts,col,two=False,bias=0,shade=1,flat=False,**kw):
        nn=unit(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])));c=tuple(sum(q[i] for q in pts)/len(pts) for i in range(3))
        if dot(nn,sub(c,s.e))>0:
            if not two:return
            nn=tuple(-x for x in nn)
        l=dot(nn,s.l)*shade
        c2=col if flat else (mix(col,'#ffffff',max(0,l-.55)*.55) if l>.55 else mix(col,'#05060c',min(.75,(.55-l)*.55)))
        s.faces.append((dot(sub(c,s.e),s.f)-bias,[s.p(q) for q in pts],c2,kw))
    def box(s,a,b,col,m=lambda q:q,**kw):
        v=[m((x,y,z)) for x in (a[0],b[0]) for y in (a[1],b[1]) for z in (a[2],b[2])]
        for f in ((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)):s.face([v[i] for i in f],col,**kw)
    def tube(s,pts,r,col,sides=14,caps=True,**kw):
        """Tube through pts; r is one radius or one for each point."""
        rs=r if isinstance(r,(list,tuple)) else [r]*len(pts);rings=[];ref=None
        for i,q in enumerate(pts):
            t=unit(sub(pts[min(i+1,len(pts)-1)],pts[max(i-1,0)]))
            a=ref or ((0,1,0) if abs(t[1])<.9 else (1,0,0));a=unit(sub(a,tuple(dot(a,t)*x for x in t)));ref=a;b=cross(t,a)
            rings.append([tuple(q[j]+rs[i]*(math.cos(w)*a[j]+math.sin(w)*b[j]) for j in range(3)) for w in (2*math.pi*k/sides for k in range(sides))])
        for A,B in zip(rings,rings[1:]):
            for k in range(sides):s.face([A[k],A[(k+1)%sides],B[(k+1)%sides],B[k]],col,**kw)
        if caps:s.face(rings[0][::-1],col,**kw);s.face(rings[-1],col,**kw)
    def draw(s,d):
        for _,p,c,kw in sorted(s.faces,key=lambda f:-f[0]):d.poly(p,c,stroke=c,stroke_width=kw.get('sw',.8),stroke_linejoin='round')
        s.faces=[]
