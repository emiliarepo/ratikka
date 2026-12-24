from draw import *
F='Jost';d=Doc('#8b8577')
# a heavy felt curtain
x=0;ws=[118,86,142,104,96,150,88,126,110,134,100]
for i,w in enumerate(ws):
    d.path(f'M{x} 0C{x-8} 600 {x+10} 1200 {x-4} 1800H{x+w+6}C{x+w+14} 1200 {x+w-8} 600 {x+w+2} 0Z',d.grad((x,0),(x+w,0),[(0,'#5f5a50'),(.22,'#8f897c'),(.5,'#b9b2a2'),(.72,'#a39c8d'),(1,'#5b564c')]));x+=w
d.rect(0,0,1200,1800,d.grad((0,0),(0,1800),[(0,('#26231d',.5)),(.3,('#26231d',0)),(.68,('#26231d',.12)),(1,('#26231d',.62))]))
d.lines(['Olemme','hiljaa','puolestasi.'],600,790,F,150,164,'#fffaf0',anchor='c',track=-.015,wght=400)
d.text('Äänettä',600,1660,F,62,'#fffaf0','c',track=.16,wght=400)
d.text('Emme soita teille.',600,1724,F,36,'#d9d2c2','c',wght=400)
d.save('aanetta')
