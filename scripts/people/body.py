"""Rest pose in millimetres, using the same joint locations as the street rig."""
from math import cos, sin, pi

from sculpt import Mesh, bell, lerp, ramp, section


# Ground to hip, shoulder, bent ankle and chin, arm angle in the bind pose.
HIP, SHOULDER, ANKLE, CHIN, SPREAD = 961, 1362, 90, 1483, .3
# Height, half width, depth in front, depth behind, change in half width.
TORSO = [
    (874, 174, 123, 137, 8), (918, 174, 124, 134, 5), (970, 165, 121, 123, 0),
    (1010, 157, 121, 114, -8), (1070, 151, 124, 107, -18), (1135, 151, 123, 110, -19),
    (1190, 159, 128, 119, -19), (1250, 171, 135, 125, -17), (1290, 180, 130, 123, -19),
    (1340, 178, 113, 118, -21), (1380, 164, 95, 106, -22), (1410, 142, 80, 95, -19),
    (1428, 118, 72, 85, -15), (1444, 90, 63, 77, -10), (1453, 70, 56, 67, -8)
]
LEVELS = [874, 878, 884, 900, 906, 918, 937, 963, 991, 1024, 1054, 1093, 1138, 1182, 1227,
          1250, 1272, 1293, 1316, 1340, 1360, 1380, 1398, 1410, 1420, 1428, 1440, 1453]


def jumper(s, z, angle):
    f, mass = s.feminine, s.weight
    width, front, back, cut = section(TORSO, z)
    a = abs((angle+pi) % (2*pi)-pi)
    u, v = sin(angle), cos(angle)
    chest = bell(z, 1260, 64)*bell(a, .55, .4)
    waist = bell(z, 1050, 143)
    shoulder = ramp(z, 1330, 1453)
    # A knit sweater hangs away from the abdomen. The ribbed hem brings
    # the material back in, leaving loose diagonal folds above the hips.
    folds = 7*bell(z, 921+13*cos(3*angle), 14) - 5*bell(z, 942+22*sin(2*angle), 12)
    folds += 4*sin(11*angle+z*.007)*bell(z, 1040, 133)
    folds += 5*bell(z, 1160+90*a, 12)*bell(a, .89, .6)
    folds -= 4*bell(z, 1178+90*a, 12)*bell(a, .89, .6)
    folds += 2.8*sin(10*angle+1.8)*bell(z, 1230, 121)
    folds += 6*bell(z, 1050+43*u, 24)*abs(u)-5*bell(z, 1026+43*u, 20)*abs(u)
    folds += 4*bell(z, 878, 4)-4*bell(z, 905, 5)
    x = u*(width+cut*f+mass*(11+24*waist)+folds)
    d = v*((front if v > 0 else back)-12*f+mass*(12+19*waist)+folds)
    d += 24*f*chest + 20*mass*waist*max(0, v)**3
    d += shoulder*20 - 6*bell(a, pi, .16)*bell(z, 1270, 135)
    return x, d, z - max(0, v)**2*shoulder*44 + 5*sin(2*angle+.7)*bell(z, 889, 76)


def arm(s, side, travel, lateral, depth):
    joint = 153-21*s.feminine
    return (side*(joint+sin(SPREAD)*travel+cos(SPREAD)*lateral),
            depth, SHOULDER-cos(SPREAD)*travel+sin(SPREAD)*lateral)


# Distance below the shoulder, half width, depth in front, depth behind.
SLEEVE = [(108, 61, 69, 67), (167, 58, 65, 60), (215, 54, 60, 56),
          (261, 51, 53, 53), (311, 49, 49, 56), (359, 52, 55, 53),
          (414, 49, 53, 48), (500, 42, 48, 42), (528, 42, 46, 40),
          (540, 36, 39, 38), (566, 34, 39, 36)]


def sleeve(mesh, s, side, rim):
    mesh.mark(f'sleeve {side}')
    n = len(rim)
    f = s.feminine
    # The armhole is nearly vertical. Its upper edge goes over the deltoid
    # and turns down into the sleeve. The underside runs into the armpit.
    edge = [mesh.vertices[v] for v in rim]
    for travel in [14, 28, 44, 60, 79, 96, 108, 137, 165, 190, 218, 243, 264, 278,
                   291, 301, 312, 324, 336, 351, 372, 398, 432, 469, 493, 508, 522,
                   532, 539, 544, 559, 565, 566]:
        row = []
        for i in range(n):
            angle = 2*pi*i/n
            u, v = sin(angle), cos(angle)
            width, front, back = section(SLEEVE, max(108, travel))
            fullness = (1-.11*f+.14*s.weight)
            # Cloth bunches in the elbow crease and sags just above the cuff.
            fold = 4.5*sin((travel+14*u)/5.7)*bell(travel, 307, 36)*max(0, v)
            fold += 3.7*sin((travel-13*v)/6)*bell(travel, 510, 25)
            fold += 2.8*cos(6*angle+travel*.018)*bell(travel, 420, 116)
            fold += (3*bell(travel, 534, 6)-2*bell(travel, 541, 3))
            if travel == 566:
                fold -= 9
            p = arm(s, side, travel, u*(width*fullness+fold),
                    v*((front if v > 0 else back)*fullness+fold))
            if travel < 108:
                t = travel/108
                x, y, z = edge[i]
                dome = sin(pi*t)*ramp(u, -.8, 1)
                p = (lerp(x, p[0], t)+side*25*dome, lerp(-y, p[1], t)+10*v*sin(pi*t),
                     lerp(z, p[2], t)+(9-3*f)*dome)
            row.append(mesh.point(*p))
        mesh.join(row, rim, True, side < 0)
        rim = row


def sweater(s):
    mesh = Mesh()
    mesh.mark('sweater')
    rows = []
    n = 40
    low, high = LEVELS.index(1250), LEVELS.index(1410)
    for j, z in enumerate(LEVELS):
        row = {}
        for i in range(n):
            offset = abs((i % 20)-10)
            if low < j < high and offset < 4:
                continue
            row[i] = mesh.point(*jumper(s, z, i*2*pi/n))
        if j:
            for i in range(n):
                if low < j <= high and 6 <= i % 20 < 14:
                    continue
                a, b = i, (i+1) % n
                mesh.join([rows[-1][a], rows[-1][b]], [row[a], row[b]])
        rows.append(row)
    for side in (-1, 1):
        # Around the armhole, starting in front at the height of the shoulder.
        mid = (low+high)//2
        path = [(6, j) for j in range(mid, high)] + [(i, high) for i in range(6, 14)]
        path += [(14, j) for j in range(high, low, -1)] + [(i, low) for i in range(14, 6, -1)]
        path += [(6, j) for j in range(low, mid)]
        sleeve(mesh, s, side, [rows[j][side*i % n] for i, j in path])
    # Roll the cut edge back inside the garment. This part faces inwards
    # and follows the same legs as the outside when the hem swings.
    mesh.mark('lining')
    rim = list(rows[0].values())
    for z, inset in [(874, .975), (881, .94), (900, .94), (918, .91), (953, .84), (984, .72)]:
        row = []
        for i in range(n):
            x, d, h = jumper(s, z, i*2*pi/n)
            row.append(mesh.point(x*inset, d*inset, h))
        mesh.join(row, rim, True)
        rim = row
    mesh.mark('collar')
    rim = list(rows[-1].values())
    for lift, inset in [(2, 1), (12, .95), (15, .92), (13, .78), (1, .7)]:
        row = []
        for i in range(n):
            x, d, z = jumper(s, 1453, i*2*pi/n)
            row.append(mesh.point(x*inset, 20+(d-20)*inset, z+lift))
        mesh.join(rim, row, True)
        rim = row
    # Relax both sides of the stitched armhole together, keeping the
    # shoulder line lower than the base of the collar.
    neighbours = {}
    for face in mesh.faces:
        for i, j in zip(face, face[1:]+face[:1]):
            neighbours.setdefault(i, set()).add(j)
            neighbours.setdefault(j, set()).add(i)
    for _ in range(5):
        old = mesh.vertices.copy()
        for i, (x, y, z) in enumerate(old):
            tension = .62*ramp(abs(x), 65, 110)*ramp(z, 1160, 1250)*(1-ramp(z, 1410, 1440))
            if tension:
                ring = neighbours[i]
                mesh.vertices[i] = tuple(lerp(value, sum(old[j][k] for j in ring)/len(ring), tension)
                                         for k, value in enumerate(old[i]))
    return mesh


def facing(s):
    """Jacket facing, knitted inner layer and the two slanted pocket welts."""
    mesh = Mesh()

    def cloth(side, angle, z, lift):
        x, d, h = jumper(s, z, side*angle)
        return mesh.point(x+side*lift*sin(angle), d+lift*cos(angle), h)

    for side in (-1, 1):
        mesh.mark(f'front {side}')
        last = None
        for z in LEVELS:
            # Turn the two sides out from the slider to meet the collar.
            opened = ramp(z, 1150, 1440)
            a = .008+opened*.49
            roll = 12+10*opened
            row = [cloth(side, angle, z, lift) for angle, lift in [
                (0, 4), (a*.5, 5), (a, 4), (a, roll-3), (a+.027, roll+1),
                (a+.05, roll), (a+.066, roll-2), (a+.1, roll+1), (a+.15, roll-1),
                (a+.24, -2)
            ]]
            if last:
                mesh.join(last, row, flip=side < 0)
            last = row

        mesh.mark(f'welt {side}')
        last = None
        for z in [969, 974, 982, 998, 1019, 1040, 1061, 1082, 1104, 1116, 1121, 1127]:
            a = .48+.51*(1127-z)/158
            # Return both lips into the body of the coat so that a grazing
            # view of the pocket cannot see under the outer strip.
            row = [cloth(side, a+offset, z, -3 if z in (969, 1127) else lift)
                   for offset, lift in [(-.12, -6), (-.095, 3), (-.046, 7),
                                        (.008, 16), (.076, 5), (.102, -7)]]
            if last:
                mesh.join(last, row, flip=side < 0)
            last = row

    mesh.mark('slider')
    last = None
    for z, width, lift in [(1116, .031, 19), (1119, .034, 20), (1140, .029, 20),
                           (1147, .049, 18), (1154, .041, 16)]:
        row = [cloth(1, a*width, z, lift-3*a*a) for a in [-1, 0, 1]]
        if last:
            mesh.join(last, row)
        last = row
    return mesh


# Each trouser leg meets one half of the waistband. Both inseams end on
# the same eight edges under the pelvis, so the two legs cannot part there.
TROUSERS = [
    (90, 46, 56, 49), (137, 48, 56, 50), (198, 47, 51, 49), (257, 49, 50, 55),
    (320, 55, 53, 65), (386, 59, 57, 74), (454, 59, 62, 68), (490, 60, 67, 63),
    (521, 60, 70, 61), (570, 63, 74, 65), (640, 72, 81, 77), (730, 81, 94, 88),
    (817, 86, 102, 98)
]


def trousers(s):
    mesh = Mesh()
    mesh.mark('seat')
    f, weight = s.feminine, s.weight
    last = None
    for z, width, front, back in [(853, 179, 105, 121), (885, 182, 112, 132), (918, 178, 113, 127),
                                  (947, 172, 112, 121), (980, 161, 111, 112), (1006, 149, 109, 105)]:
        row = []
        for i in range(32):
            a = i*pi/16
            u, v = sin(a), cos(a)
            seat = bell(z, 890, 49)
            x = (width+f*(10*seat-3)+weight*16)*u
            d = (front if v > 0 else back)*v
            d += v*(weight*16+6*seat) + 10*bell(u, 0, .13)*max(0, -v)*seat
            d -= 7*bell(u, 0, .13)*max(0, v)*seat
            row.append(mesh.point(x, d, z+11*u*u*seat))
        if last:
            mesh.join(last, row, True)
        else:
            pelvis = row
        last = row
    saddle = [mesh.point(0, -123*cos(pi*i/8), 853-45*sin(pi*i/8)) for i in range(1, 8)]
    for side in (-1, 1):
        mesh.mark(f'leg {side}')
        rim = [pelvis[(side*i) % 32] for i in range(17)] + saddle
        edge = [mesh.vertices[v] for v in rim]
        for z in [817, 787, 756, 730, 692, 650, 612, 582, 556, 537, 522, 509, 495, 481, 462,
                  439, 414, 384, 356, 319, 284, 252, 220, 196, 179, 162, 151, 139, 128, 116,
                  108, 99, 95, 92, 90]:
            row = []
            for i in range(24):
                a = 2*pi*(i-2)/24
                u, v = sin(a), cos(a)
                width, front, back = section(TROUSERS, z)
                # Inside of the knee, patella and the higher outside of the calf.
                fold = 4*bell(z, 518, 23)*max(0, v)**3
                fold += 4*bell(z, 553, 32)*bell(u, -.72, .4)
                fold += 5*bell(z, 354+22*u, 55)*max(0, -v)
                fold += 4*sin((z+17*u)*.137)*bell(z, 501, 51)*max(0, -v)
                fold += 4.5*sin((z+18*u+11*v)*.16)*bell(z, 141, 37)
                fold += 2.2*cos(7*a+.006*z)*bell(z, 260, 167)
                if z == 90:
                    fold -= 7
                change = 1 + .11*weight - .06*f
                off = 92 - 7*bell(z, 515, 105) + 5*bell(z, 250, 170)
                x = side*max(.8, off+u*(width*change+fold))
                d = v*((front if v > 0 else back)*change+fold)
                d += 11*bell(z, 536, 121)
                y = z+6*bell(z, 104, 35)*v
                if z > 730:
                    p, q, r = edge[i]
                    t = ramp(z, 738, 861)
                    x, d, y = lerp(x, p, t), lerp(d, -q, t), lerp(y, r-16, t)
                row.append(mesh.point(x, d, y))
            mesh.join(row, rim, True, side < 0)
            rim = row
    return mesh


def hands(s):
    mesh = Mesh()
    scale = lerp(1.02, .91, s.feminine)
    for side in (-1, 1):
        def tube(name, rings, sides):
            mesh.mark(f'{name} {side}')
            last = None
            for travel, outward, forward, wide, deep in rings:
                row = []
                for i in range(sides):
                    a = 2*pi*i/sides
                    if name == 'thumb':
                        a -= pi/3
                    u, v = sin(a), cos(a)
                    x = outward+wide*u
                    d = forward+deep*v
                    if name == 'palm':
                        x -= 5*v*v*bell(travel, 61, 43)
                        x -= 5*max(0, -u)*max(0, v)*bell(travel, 36, 24)
                        x += 2*max(0, u)*bell(travel, 67, 16)
                        x += 2.2*bell(v, .1, .32)*max(0, -u)
                    row.append(mesh.point(*arm(s, side, 577+travel*scale, x*scale, d*scale)))
                if last:
                    mesh.join(row, last, True, side < 0)
                else:
                    cap = mesh.point(*arm(s, side, 577+(travel-3)*scale, outward*scale, forward*scale))
                    mesh.cap(row, cap, side < 0)
                last = row
            cap = mesh.point(*arm(s, side, 577+(travel+2)*scale, outward*scale, forward*scale))
            mesh.cap(row, cap, side > 0)

        # Short circular sections keep their shape when the hand closes.
        # The last two full rings of each digit also carry the nail bed.
        tube('palm', [
            (-29, 0, 0, 20, 27), (-6, 0, 0, 23, 31), (13, 0, 0, 21, 33),
            (31, 0, 2, 21, 41), (51, 1, 0, 18, 45), (67, 1, 0, 16, 44),
            (76, 0, 1, 14, 43), (85, -2, 2, 8, 39)
        ], 8)
        tube('thumb', [
            (14, -3, 17, 12, 12), (33, -13, 36, 16, 15), (54, -22, 53, 12, 13),
            (74, -22, 55, 11, 11), (88, -23, 53, 10, 10), (94, -24, 54, 6, 6)
        ], 6)
        for k, (depth, root, length, radius) in enumerate([(30, 72, 81, 10), (10, 74, 88, 10),
                                                           (-10, 72, 82, 9.5), (-29, 68, 69, 8.6)]):
            rings = []
            for t, r in [(0, .90), (.24, .98), (.47, 1.02), (.75, .88), (.92, .83), (.976, .61)]:
                curl = (1+1.5*k)*t + (5+2.6*k)*max(0, t-.47)
                x = 1 - 4*(depth/30)**2 - curl
                rings.append((root+t*length, x, depth*(.88+.20*t), radius*r*1.14, radius*r))
            tube(f'finger{k}', rings, 6)
    return mesh


def shoes(s):
    mesh = Mesh()
    scale = 1-.092*s.feminine
    for side in [-1, 1]:
        mesh.mark(f'shoe {side}')
        last = None
        # Horizontal sections from outsole to ankle. The toe spring lifts
        # the front edge clear of the ground, ahead of the ball of the foot.
        boot = [
            (0, 196, 64, 50), (3, 201, 67, 54), (7, 203, 68, 55), (13, 204, 68, 55),
            (18, 204, 67, 55), (21, 202, 67, 54), (22, 198, 63, 51), (26, 197, 62, 51),
            (35, 198, 61, 52), (43, 195, 59, 51), (50, 188, 58, 49), (56, 175, 57, 48),
            (62, 140, 56, 46), (70, 114, 55, 43), (82, 91, 54, 41), (92, 75, 52, 40),
            (105, 64, 50, 44), (133, 60, 53, 49), (156, 59, 54, 51), (161, 62, 57, 54),
            (170, 61, 58, 55), (173, 53, 50, 48), (169, 42, 39, 36)
        ]
        for h, toe, heel, radius in boot:
            row = []
            for i in range(18):
                a = pi*i/9
                t = (1+cos(a))*.5
                d = lerp(-heel, toe, t)
                spring = 12*ramp(d, 125, 210)
                width = radius*(1-.18*bell(d, 36, 44)-.09*bell(d, -20, 33))
                u = sin(a)
                x = (1 if u >= 0 else -1)*abs(u)**.59*width - 7*ramp(d, 153, 200)
                row.append(mesh.point(side*(92+x*scale), d*scale, h+spring))
            if last:
                mesh.join(last, row, True, side < 0)
            else:
                mesh.cap(row, mesh.point(side*92, 70, 0), side > 0)
            last = row
        mesh.cap(last, mesh.point(side*92, 0, 149), side < 0)
        # Cross the tongue from eyelet to eyelet. Bring the centre of the
        # cord up over the instep and turn both ends into the leather.
        mesh.mark(f'lace {side}')
        for j, (lo, hi) in enumerate([(65, 72), (72, 81), (81, 92), (92, 107), (107, 124), (124, 142)]):
            for direction in (-1, 1):
                last = None
                for u in (-1, -.62, 0, .62, 1):
                    h = lerp(lo, hi, .5+.5*direction*u)
                    d = section(boot, h)[0]+3+direction*.9-14*abs(u)**3
                    x = u*(28-j*.7)
                    row = [mesh.point(side*92+x*scale, (d+v*ramp(h, 108, 65))*scale, h+v)
                           for v in (-1.6, 1.6)]
                    if last:
                        mesh.join(last, row, flip=True)
                    last = row
    return mesh


def scarf(s):
    mesh = Mesh()
    mesh.mark('scarf')
    last = None
    for height, width, depth, roll in [(1394, 80, 94, 0), (1383, 104, 119, 1),
                                       (1404, 114, 132, 1), (1418, 107, 125, .8),
                                       (1421, 97, 112, .4), (1429, 99, 114, .3),
                                       (1450, 108, 121, -.48), (1460, 95, 109, -.52),
                                       (1467, 85, 97, -.3), (1464, 73, 82, -.3),
                                       (1435, 58, 69, -.3)]:
        row = []
        for i in range(32):
            a = i*pi/16
            front = max(0, cos(a))
            sag = 18*sin(a+.7)*roll+5*sin(3*a+.3)+front*front*24
            # Lift both turns together over the shoulder and turn the
            # loose bottom edge back in before it reaches the sleeve.
            side = abs(sin(a))**3
            x = sin(a)*(width-4*s.feminine+5*s.weight+side*(8-17*max(0, roll)))
            sag -= 12*side
            fold = 4*sin(3*a+roll)+3*cos(6*a-2*roll)
            x += fold*sin(a)
            row.append(mesh.point(x, cos(a)*(depth+fold)+8, height-sag))
        if last:
            mesh.join(last, row, True)
        last = row
    mesh.mark('end')
    last = None
    # The loose end falls across the jacket opening. Fold its edges back
    # towards the chest and make the stitched border a separate row.
    for z in [1113, 1117, 1124, 1132, 1142, 1150, 1170, 1206, 1248, 1285,
              1318, 1350, 1370, 1390, 1406, 1422, 1432]:
        row = []
        t = (1432-z)/319
        for i in range(16):
            a = i*pi/8
            u, v = sin(a), cos(a)
            x = 33+30*t+11*sin(t*4.8)+u*(37+8*t)
            d = section([(1113, 159), (1199, 161), (1257, 166), (1314, 151),
                         (1350, 137), (1390, 130), (1406, 116), (1432, 79)], z)[0]
            d += 7*v+5*sin(6*u+.81*t)+4*sin(t*14+u)-10*u
            row.append(mesh.point(x, d, z+u*3*t))
        if last:
            mesh.join(last, row, True)
        else:
            mesh.cap(row, mesh.point(52, 157, z), flip=True)
        last = row
    # Little groups of yarn continue the weave below the straight hem.
    mesh.mark('fringe')
    for j in range(12):
        u = (j-5.5)/6
        x = 52+45*u
        d = 159+5*sin(6*u+.81)+4*sin(14+u)-10*u
        z = 1113+3*u
        # A small triangular bundle has a back when the wearer turns.
        corners = [(-1, 0), (0, 1), (1, 0)]
        root = [mesh.point(x+v*3.1, d+1+3*w, z+4) for v, w in corners]
        tip = [mesh.point(x+v*2+2*sin(j*4), d+3+2*w, z-14-2*cos(3*j)) for v, w in corners]
        mesh.join(tip, root, True)
        mesh.cap(tip, tip[0], flip=True)
    return mesh
