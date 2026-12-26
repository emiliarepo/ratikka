from draw import *
import random
r=random.Random(12);F='Cinzel';d=Doc('#3b3d42')
for _ in range(2600):
    x,y=r.random()*1200,r.random()*1800;d.circ(x,y,1+r.random()*3.4,r.choice(('#55575d','#2b2d31','#6a6c72','#4a4346')),fill_opacity='.7')
for y in(470,1080):d.rect(0,y,1200,9,'#1d1e21');d.rect(0,y+9,1200,3,'#686b72')
d.rect(0,0,1200,1800,d.grad((0,0),(1200,1500),[(0,('#ffffff',.14)),(.5,('#ffffff',0)),(1,('#000000',.42))]))
# brass plate
d.rect(96,200,1024,760,'#0d0d0f',8,fill_opacity='.7',filter=d.blur(18))
d.rect(88,176,1024,760,d.grad((88,176),(1112,936),[(0,'#e7c67a'),(.28,'#b98b3a'),(.46,'#f3dc9c'),(.62,'#c59a49'),(1,'#7d5a22')]),8);d.rect(112,200,976,712,None,4,stroke='#6d4c1a',stroke_width=4)
for x,y in((146,234),(1054,234),(146,878),(1054,878)):d.circ(x,y,15,'#8a6426');d.circ(x-2,y-2,11,'#f1d791');d.path(f'M{x-9} {y-5}L{x+5} {y+3}',None,stroke='#7d5a22',stroke_width=4)
def cut(t,y,s,**k):d.text(t,601.5,y+2.5,F,s,'#fbe9b7','c',**k);d.text(t,600,y,F,s,'#35230b','c',**k)
cut('Räntä',470,196,track=.01,wght=700);cut('& Loska',670,176,track=.01,wght=700)
d.rect(400,726,400,4,'#4a3210');cut('Asianajotoimisto',802,58,track=.06,wght=600)
# what the firm is made of
def slush(x,y,w,h):
    p=[(x-w/2,y)];m=11
    for i in range(m+1):p.append((x-w/2+w*i/m,y-h*(math.sin(math.pi*i/m)**.6)*(.72+.4*r.random())))
    p.append((x+w/2,y));q='M'+n(p[0][0])+' '+n(p[0][1])
    for a,b in zip(p[1:],p[2:]):q+=f'Q{n(a[0])} {n(a[1])} {n((a[0]+b[0])/2)} {n((a[1]+b[1])/2)}'
    d.path(q+f'L{n(x+w/2)} {n(y)}Q{n(x)} {n(y+h*.18)} {n(x-w/2)} {n(y)}Z',d.grad((x,y-h),(x,y),[(0,'#eef1f3'),(.6,'#b9c0c6'),(1,'#7b8086')]))
slush(330,182,430,74);slush(860,181,300,46);slush(204,918,190,42)
for _ in range(230):
    x,y=r.random()*1200,r.random()*1800;l=10+r.random()*26;d.line([(x,y),(x-l*.45,y+l)],'#e9edf0',n(2+r.random()*4),stroke_opacity=f'{.35+.5*r.random():.2f}')
d.lines(['Viivytämme','kevääseen.'],600,1230,F,142,164,'#f4efe3',anchor='c',track=-.01,wght=700)
d.text('Vastapuoli sulaa yleensä huhtikuussa.',600,1540,F,41,'#cfc7b5','c',wght=500)
for x,w,h in((-20,520,170),(330,620,120),(760,560,150),(1130,460,210)):slush(x,1812,w,h)
d.save('ranta')
