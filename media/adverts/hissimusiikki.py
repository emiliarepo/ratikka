from draw import *
F='Syne';BG,K,R,Y,B='#efe6d2','#191713','#d8432b','#eeb12f','#23566b';d=Doc(BG)
# a record cover: floors, notes and a lift that stopped between two of them
X,Yy,S=66,250,1068;d.rect(X,Yy,S,S,B);q=S/4
k=d.clip(f'<rect x="{X}" y="{Yy}" width="{S}" height="{S}"/>');d.open(clip_path=k)
for i in range(4):
    for j in range(4):
        x,y=X+i*q,Yy+j*q;c=(i*3+j*5)%7
        if c==0:d.path(f'M{n(x)} {n(y)}h{n(q)}a{n(q)} {n(q)} 0 0 1 {n(-q)} {n(q)}Z',R)
        elif c==1:d.circ(x+q/2,y+q/2,q/2,Y)
        elif c==2:
            for t in range(5):d.rect(x+t*q/5,y+q-(t+1)*q/5,q/5+1,(t+1)*q/5,'#8fb8bd')
        elif c==3:d.path(f'M{n(x)} {n(y+q)}v{n(-q)}a{n(q)} {n(q)} 0 0 1 {n(q)} {n(q)}Z',K)
        elif c==4:
            for t in range(4):d.rect(x,y+t*q/4,q,q/8,Y)
        elif c==5:d.path(f'M{n(x)} {n(y+q)}L{n(x+q/2)} {n(y+q*.12)}L{n(x+q)} {n(y+q)}Z',R)
        else:d.circ(x+q/2,y+q/2,q/2,K);d.circ(x+q/2,y+q/2,q/6,R);d.circ(x+q/2,y+q/2,9,B)
d.close()
d.rect(X+q*2+20,Yy+q*1.55,q-40,q*1.18,'#0f2731');d.rect(X+q*2+32,Yy+q*1.55+12,q/2-35,q*1.18-24,BG);d.rect(X+q*2.5+3,Yy+q*1.55+12,q/2-35,q*1.18-24,BG)
d.text('Hissimusiikkia',62,176,F,1068/width('Hissimusiikkia',F,1,-.045,wght=800),K,track=-.045,wght=800)
d.text('Nyt myös portaissa.',62,1462,F,1068/width('Nyt myös portaissa.',F,1,-.045,wght=800),K,track=-.045,wght=800)
d.lines(['Kerrokset 1–4. Levy ja lataus.','Kappale päättyy, kun ovet avautuvat.'],66,1604,F,46,64,K,track=-.01,wght=500)
d.text('STEREO',1134,1668,F,40,R,'r',track=.12,wght=700)
d.save('hissimusiikki')
