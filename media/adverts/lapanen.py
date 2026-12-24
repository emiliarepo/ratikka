from draw import *
import random
F='Gabarito';BG,R,W,K='#d3e6f2','#d3202c','#fff8ec','#10202e';r=random.Random(3);d=Doc(BG)
d.rect(0,0,1200,1100,d.grad((0,0),(0,1100),[(0,'#b9d5e8'),(1,'#eaf3f8')]))
d.path('M0 880Q300 780 640 850T1200 800V1200H0Z','#f7fbfd')
for x,h,q in((90,330,60),(220,240,46),(1060,350,62),(960,230,44)):
    for t in range(4):y=870-h*t*.22;d.poly([(x,y-h*.42),(x-q*(1-t*.2),y),(x+q*(1-t*.2),y)],mix('#7fa0b0','#b7cfdc',t/4))
# iron fence
def bar(x):
    d.rect(x-15,560 if x!=600 else 500,30,760,K);d.rect(x-15,560,8,760,'#3c5266');y=560 if x!=600 else 500;d.poly([(x,y-88),(x-30,y),(x+30,y)],K)
for x in(-0,150,300,450,750,900,1050,1200):bar(x)
for y in(740,1130):d.rect(0,y,1200,36,K);d.rect(0,y,1200,8,'#3c5266');d.path(f'M0 {y}Q80 {y-26} 160 {y-9}T360 {y-12}T560 {y-6}T800 {y-14}T1010 {y-7}T1200 {y-12}V{y+3}H0Z','#ffffff')
# somebody found one and put it up
hand='M452 900L446 500C440 330 500 210 610 206C726 204 782 316 776 470L772 520C800 470 838 420 890 424C944 430 950 490 922 540C880 616 806 690 768 742L764 900Z'
k=d.clip(f'<path d="{hand}"/>');d.path(hand,'#0d2436',transform='translate(16 20)',fill_opacity='.28',filter=d.blur(12));d.path(hand,R);d.open(clip_path=k)
def stitch(i,j,c):x=440+i*22;y=230+j*22;d.path(f'M{x} {y}l11 9l11 -9v11l-11 9l-11 -9Z',c)
for j in range(31):
    for i in range(24):
        u=abs((i%8)-4)+abs((j%8)-4)
        star_=j<22 and (u==0 or u==4 or (u==2 and (i%8==4 or j%8==4)))
        band=j in(23,25) or (j==24 and i%2==0)
        stitch(i,j,W if star_ or band else mix(R,'#8d0f1a',.12+.16*((i*7+j*3)%3)/2))
d.rect(430,204,520,720,d.grad((440,0),(930,0),[(0,('#ffffff',.16)),(.35,('#ffffff',0)),(1,('#3a0008',.42))]));d.close()
d.rect(436,792,346,120,W,16)
for i in range(14):d.rect(448+i*24,796,10,112,'#dccfb8',5)
d.rect(585,908,30,420,K);d.rect(585,908,8,420,'#3c5266');d.rect(0,1130,1200,36,K);d.path('M560 1133Q580 1108 604 1112T646 1133Z','#ffffff')
for _ in range(60):d.circ(r.random()*1200,r.random()*1150,2+r.random()*5,'#ffffff',fill_opacity='.9')
d.rect(0,1250,1200,550,R)
d.lines(['Myymme vain sen,','joka katosi.'],62,1426,F,132,134,W,track=-.03,wght=800)
d.text('Toinen lapanen',66,1726,F,60,W,track=-.01,wght=700)
d.lines(['Vasemmat Kampissa,','oikeat Vuosaaressa.'],1134,1688,F,38,46,'#ffd9d0',anchor='r',wght=500)
d.save('lapanen')
