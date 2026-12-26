from draw import *
F='Outfit';BG='#0b1030';d=Doc(BG)
d.rect(0,0,1200,1800,d.grad((760,560),None,[(0,'#28307a'),(1,BG)],980))
c=Cam((-4.4,3.1,7.6),(0,1.72,0),1500,650,690,(-.75,.8,.55))
N=9;W2=1.55
for i in range(N):
    y,z=i*.36,-i*.52+1.9
    c.box((-W2,0 if i==0 else y-.36,z-.52),(W2,y+.36,z),'#ffd15c' if i==0 else mix('#5b66d8','#2b3391',i/N))
c.draw(d)
def on(x,y,z):return c.p((x,y,z))
for i in range(1,N):          # a padlock on every riser but the first
    y,z=i*.36+.17,-i*.52+1.9
    a,b,e=on(-.09,y-.1,z+.01),on(.09,y-.1,z+.01),on(-.09,y+.05,z+.01);f=on(.09,y+.05,z+.01)
    d.poly([a,b,f,e],'#ffffff');u,v,w,t=on(-.055,y+.05,z+.01),on(-.055,y+.13,z+.01),on(.055,y+.13,z+.01),on(.055,y+.05,z+.01)
    d.path(f'M{n(u[0])} {n(u[1])}C{n(v[0])} {n(v[1])} {n(w[0])} {n(w[1])} {n(t[0])} {n(t[1])}',None,stroke='#ffffff',stroke_width=n(9-.6*i))
w=d.text('Portaat',64,158,F,104,'#ffffff',track=-.035,wght=700);d.path(f'M{n(64+w+62)} 82v72m-36 -36h72',None,stroke='#ffd15c',stroke_width=19,stroke_linecap='round')
d.lines(['Ensimmäinen','askelma','ilmaiseksi.'],62,1330,F,160,148,'#ffffff',track=-.04,wght=700)
d.text('Paluu alas sisältyy vuositilaukseen.',66,1734,F,44,'#aab1ef',wght=400)
d.save('portaat')
