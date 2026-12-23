# Every part of MONO-01. Executed by build.py, which supplies the solid helpers. Left side (+X) is drawn, right is mirrored.
P = {}
def part(id, solids, pivot=(0, 0, 0), morph=None): P[id] = dict(s=solids, pivot=pivot, morph=morph)
def pair(name, solids, pivot=(0, 0, 0), morph=None):
    part(name + '_l', solids, pivot, morph); part(name + '_r', mirror(solids), (-pivot[0], *pivot[1:]), morph)
def poly(*p): return Polygon(p)
def flipy(g): return scale(g, xfact=-1, yfact=1, origin=(0, 0))

# ================================================================ WHEEL
R, W = D['tireOD'] / 2, D['tireWidth'] / 2; BEAD = D['beadDia'] / 2
def crown(u):
    """Tread surface at arc position u (mm from centre): returns x, r. A round motorcycle-type crown."""
    rc = 46; a = u / rc; return rc * sin(a), R - 2.6 - rc * (1 - cos(a))
def tire():
    side = [crown(u) for u in np.linspace(0, 44, 9)]; xs, rs = side[-1]
    out = side + [(39.6, 196), (39.4, 186), (36.5, 174), (31.5, 164), (28.5, 158.5), (27.5, 155.5), (26, BEAD + .4), (20, BEAD + .2), (18, 156), (24, 166), (31, 180), (33, 194), (29, 207), (16, 219), (0, 224)]
    half = [(r, x) for x, r in out]; prof = half[::-1] + [(r, -x) for r, x in half[1:]] ; prof = [(r, -x) for r, x in prof]
    # outer skin only plus inside: one closed band around the section
    ring = [(r, x) for x, r in out] ; full = ring + [(r, -x) for r, x in ring[::-1][1:-1]]
    s = lathe([*full, full[0]], 'rubber', 'x', 180, 0); S = s
    for sg in (-1, 1): # sidewall ribs
        for rr, xx in ((187, 39.5), (199, 39.3)): S += lathe([(rr - 1.6, xx * sg - sg * .3, 0), (rr - .7, (xx + .9) * sg, 0), (rr + .7, (xx + .9) * sg, 0), (rr + 1.6, xx * sg - sg * .3, 0)][::sg], 'rubber', 'x', 144, 0)
    # tread blocks: outlines in (u, angle*R), bent onto the crown
    n = 40; pitch = 2 * pi / n
    centre = [(-6.5, .10), (-1.2, .02), (6.5, .30), (6.5, .74), (1.2, .92), (-6.5, .62)]
    mid = [(10, .06), (22, .32), (23, .80), (15, .72), (10, .50)]
    edge = [(27, .02), (40, .12), (42.5, .50), (34, .56), (27, .34)]
    V, F = [], []
    def block(shape, off, sgn, k, h):
        pl = Polygon([(u, a * pitch * R) for u, a in shape]); b0 = np.array(resample(pl, 20, shape[0])); c = np.array(pl.centroid.coords[0]); base = len(V)
        for inset, lift in ((0, -1.4), (0, h * .75), (.6, h)):
            dirs = (b0 - c) / np.linalg.norm(b0 - c, axis=1)[:, None]; q = b0 - dirs * inset
            for u, t in q:
                x, r = crown(sgn * u); nx = sin(u / 46) * sgn; nr = cos(u / 46); an = t / R + (k + off) * pitch; r2 = r + nr * lift; V.append((x + nx * lift, r2 * cos(an), r2 * sin(an)))
        x, r = crown(sgn * c[0]); an = c[1] / R + (k + off) * pitch; V.append((x + sin(c[0] / 46) * sgn * h, (r + cos(c[0] / 46) * h) * cos(an), (r + cos(c[0] / 46) * h) * sin(an)))
        ccw = sgn > 0; N = 20
        for q in range(2):
            for i in range(N): f = (base + q * N + i, base + q * N + (i + 1) % N, base + (q + 1) * N + (i + 1) % N, base + (q + 1) * N + i); F.append(f if ccw else f[::-1])
        for i in range(N): f = (base + 2 * N + i, base + 2 * N + (i + 1) % N, base + 3 * N); F.append(f if ccw else f[::-1])
    for k in range(n):
        block(centre, 0, 1, k, 2.6)
        for sg, o in ((1, .12), (-1, .62)): block(mid, o, sg, k, 2.6); block(edge, o + .2, sg, k, 2.4)
    S.append(Solid(V, F, 'rubber')); return S
part('tire', tire())

STA = D['statorOD'] / 2; MAG0 = STA + D['airGap']; MAG1 = MAG0 + D['magnetThickness']; IRON = MAG1 + 7.2
def rim():
    s = lathe([(IRON - .1, -30), (IRON + 6, -30), (IRON + 9, -24), (IRON + 9.5, -14), (143, -17), (149, -19), (BEAD - .3, -21), (BEAD - .3, -26.5), (161, -28.2, 1.2), (161, -31, 1.2), (150, -31, 2), (145, -31), (141, -31), (141, -31.2), (IRON - .1, -31.2), (IRON - .1, -30)], 'alu', 'x', 144, .8, 2)
    a = [(IRON - .1, -31), (145, -31), (152, -31, 2), (161.5, -31, 1.4), (161.5, -28, 1.4), (BEAD - .3, -26), (BEAD - .3, -20.5), (148, -18, 3), (145, -12, 3), (145, 12, 3), (148, 18, 3), (BEAD - .3, 20.5), (BEAD - .3, 26), (161.5, 28, 1.4), (161.5, 31, 1.4), (152, 31, 2), (145, 31), (IRON - .1, 31), (IRON - .1, -31)]
    s = lathe(a, 'alu', 'x', 180, .8, 2)
    s += lathe([(MAG1, -23), (IRON, -23), (IRON, 23), (MAG1, 23), (MAG1, -23)], 'steel', 'x', 160, .4, 1)
    v = rod(3, 22, 42, 'steel', 'x', (0, 147.6), 14) + rod(4, 38, 45, 'plastic', 'x', (0, 147.6), 14, 1); return s + v
part('rim', rim())
def magnets():
    out = []; n = D['poles']; w = 2 * pi * MAG0 / n * .86
    for k in range(n):
        b = plate(poly((MAG0 + .05, -w / 2), (MAG1 - .5, -w / 2 - .1), (MAG1 - .5, w / 2 + .1), (MAG0 + .05, w / 2)), -21, 21, 'magnet', 'x', .5, 1); [q.rot('X', 360 * k / n) for q in b]; out += b
    return out
part('magnets', magnets())

def stator():
    n = D['slots']; core = Point(0, 0).buffer(97, quad_segs=48).difference(Point(0, 0).buffer(82, quad_segs=48)); teeth = []
    shoe = Point(0, 0).buffer(STA, quad_segs=54).difference(Point(0, 0).buffer(STA - 2.6, quad_segs=54)); half = pi / n - 1.6 / STA
    wedge = Polygon([(0, 0)] + [(140 * cos(t), 140 * sin(t)) for t in np.linspace(-half, half, 8)])
    for k in range(n): teeth += [rotate(box(94, -4.6, STA - .6, 4.6), 360 * k / n, origin=(0, 0)), rotate(shoe.intersection(wedge), 360 * k / n, origin=(0, 0))]
    g = unary_union([core, *teeth]); g = g.buffer(.5, quad_segs=2).buffer(-.5, quad_segs=2); L = D['statorLength'] / 2; s = []
    for a, b in ((-L, -L + 6.4), (-L + 6.7, L - 6.7), (L - 6.4, L)): s += plate(g.simplify(.04), a, b, 'lamination', 'x', .2, 1)
    return s
part('stator', stator())
def windings():
    """One coil per tooth. The skin is ribbed so each turn of wire reads."""
    n = D['slots']; L = D['statorLength'] / 2; S = []; turns = 8; r0, r1 = 98.6, 114.6; V, F = [], []
    path = []; hx, hy, rr = L + 2.4, 5.7, 3.2
    for cx, cy, a0 in ((hx - rr, hy - rr, 0), (-hx + rr, hy - rr, 90), (-hx + rr, -hy + rr, 180), (hx - rr, -hy + rr, 270)):
        for q in range(4): a = math.radians(a0 + 30 * q); path.append((cx, cy, cos(a), sin(a)))
    sec = [(r0, 0)]
    for t in range(turns):
        for q in (0, .25, .5, .75): sec.append((r0 + (t + q) / turns * (r1 - r0), 2.2 + 1.0 * abs(sin(pi * q)) ** .7 * 1.0))
    sec += [(r1, 2.2), (r1, 0)]; K = len(sec); M = len(path)
    for k in range(n):
        b = len(V); a = 2 * pi * k / n; ca, sa = cos(a), sin(a); taper = lambda r: min(1.75, .55 + (r - r0) / (r1 - r0) * 1.2)
        for cx, cy, dx, dy in path:
            for r, h in sec: o = rr + h * (1 if abs(dx) > .7 else taper(r)); x, y = cx + dx * o, cy + dy * o; V.append((x, r * ca - y * sa, r * sa + y * ca))
        for i in range(M):
            for j in range(K - 1): F.append((b + i * K + j, b + i * K + j + 1, b + (i + 1) % M * K + j + 1, b + (i + 1) % M * K + j))
    S.append(Solid(V, F, 'copper'))
    S += lathe([(99, -28.3), (107, -28.3), (107, -26.4), (99, -26.4), (99, -28.3)], 'copper', 'x', 90, .8, 2) # star-point ring
    return S
part('windings', windings())
def axle():
    s = lathe([(7, -112, 0), (9.6, -112, .8), (9.6, -48, 0), (12.5, -47, .5), (12.5, -28.5, 0), (17, -28, .8), (17, -17), (20, -16), (20, 16), (17, 17), (17, 28, .8), (12.5, 28.5, 0), (12.5, 47, .5), (9.6, 48, 0), (9.6, 112, .8), (7, 112, 0), (7, -112, 0)], 'steel', 'x', 48, .8, 2)
    sp = Point(0, 0).buffer(81.9, quad_segs=40).difference(Point(0, 0).buffer(20, quad_segs=20)); w = []
    for k in range(6): t = pi / 6; q = Polygon([(34, -7), (74 * cos(.40), -74 * sin(.40)), *[(74 * cos(a), 74 * sin(a)) for a in np.linspace(-.40, .40, 9)], (34, 7)]); w.append(rotate(rp(q, 4), 60 * k, origin=(0, 0)))
    s += plate(sp.difference(unary_union(w)), -9, 9, 'graphite', 'x', 1.6, 3)
    for sg in (-1, 1): s += plate(Point(0, 0).buffer(15, quad_segs=1).buffer(1, quad_segs=3).difference(Point(0, 0).buffer(8.6)).simplify(.01) if False else rp(Polygon(ring_of(6, 16.5)), 1).difference(Point(0, 0).buffer(9, quad_segs=6)), *sorted((sg * 103.2, sg * 112)), 'steel', 'x', 1)
    return s
part('axle', axle())
def hall():
    arc = lambda r: [(r * cos(a), r * sin(a)) for a in np.linspace(1.15, 1.99, 24)]; g = rp(Polygon(arc(97) + arc(84)[::-1]), 1.5)
    s = plate(g, 29.6, 31.2, 'pcb', 'x', .2, 1)
    for a in (1.3, 1.57, 1.84): c = chip(31.2, 32.6, 92, 95, -2, 2, 'ic'); [q.rot('X', math.degrees(a)) for q in c]; s += c
    for a in (1.42, 1.48, 1.66, 1.72): c = chip(31.2, 32, 87.5, 89, -.8, .8, 'gold'); [q.rot('X', math.degrees(a)) for q in c]; s += c
    c = rbox(31.2, 32.8, -6, 6, 85.5, 91, 'white', .6, .3, 'x'); return s + c
part('hall', hall())
def cover():
    s = lathe([(26.1, 26.5), (26.1, 43.5, .5), (33, 43.5, 1.5), (35, 38, 3), (60, 37, 4), (112, 34.8, 6), (124, 32.2, 3), (143.5, 32.2, 1), (143.5, 31.02), (118, 31.02), (112, 33.2), (60, 34.6), (34, 34.8), (32, 26.5), (26.1, 26.5)], 'graphite', 'x', 144, .8, 3)
    rib = Polygon([(37, 35), (37, 40.6), (60, 40.2), (108, 37.6), (117, 34.4), (117, 33), (60, 35)])
    for k in range(24): b = plate(rp(rib, .4, 2), -1.15, 1.15, 'graphite', 'z', .5, 1); [q.__setattr__('v', q.v[:, [1, 0, 2]]) or q.__setattr__('f', [f[::-1] for f in q.f]) for q in b]; [q.rot('X', 15 * k) for q in b]; s += b
    for y, z in ring_of(12, 137.5, .5): s += bolt(5, (32.2, y, z))
    s += lathe([(127.5, 32.1, 0), (127.5, 33.1, .3), (129.3, 33.1, .3), (129.3, 32.1, 0)], 'alu', 'x', 144, .3, 1) # machined witness line
    return s
pair('cover', cover())
def bearing():
    s = lathe([(12.6, 28.7), (15.6, 28.7), (15.6, 43.4), (12.6, 43.4), (12.6, 28.7)], 'chrome', 'x', 48, .5, 2) + lathe([(22.6, 28.7), (25.9, 28.7), (25.9, 43.4), (22.6, 43.4), (22.6, 28.7)], 'chrome', 'x', 64, .5, 2)
    s += lathe([(15.6, 29.4), (22.6, 29.4), (22.6, 42.7), (15.6, 42.7), (15.6, 29.4)], 'rubber', 'x', 48, .3, 1); return s
pair('bearing', bearing())

# ================================================================ SUSPENSION (one side, X = 84 centre plane)
CX, RY, RR = 84, D['railSpacing'] / 2, D['railDia'] / 2; EYE0, EYE1 = 46, 264; SAG, BUMP = D['sag'], D['bump']
def carriage():
    web = unary_union([box(-RY + 9, -30, RY - 9, 30), Point(0, 0).buffer(27, quad_segs=12), box(-13, 0, 13, 40)]); web = rp(web, 3).difference(Point(0, 0).buffer(10, quad_segs=8))
    for sy in (-1, 1): web = web.difference(rp(poly((sy * 14, 22), (sy * 24, 22), (sy * 24, 6), (sy * 21, 14)), 1.2)).difference(rp(poly((sy * 14, -22), (sy * 24, -22), (sy * 24, -6), (sy * 21, -14)), 1.2))
    s = plate(web, 70, 98, 'alu', 'x', 1.4, 3)
    s += plate(Point(0, 0).buffer(23, quad_segs=14).difference(Point(0, 0).buffer(10, quad_segs=8)), 61, 103, 'alu', 'x', 1.2, 3)
    for sy in (-1, 1):
        s += lathe([(RR + .3, -34), (13.6, -34, 1.2), (13.6, 34, 1.2), (RR + .3, 34), (RR + .3, -34)], 'alu', 'z', 32, .6, 2, (CX, sy * RY, 0))
        for z0, z1 in ((-35.2, -33.8), (33.8, 35.2)): s += lathe([(RR + .2, z0), (11.5, z0), (11.5, z1), (RR + .2, z1), (RR + .2, z0)], 'rubber', 'z', 32, .3, 1, (CX, sy * RY, 0))
        s += bolt(5, (98, sy * 27.5, 0), 'x')
    # clevis for the damper shaft
    for sx in (-1, 1): s += plate(rp(poly((-11, 30), (11, 30), (9, 54), (-9, 54)), 4), *sorted((CX + sx * 8, CX + sx * 13)), 'alu', 'x', .8)
    s += rod(4, CX - 14.5, CX + 14.5, 'steel', 'x', (0, EYE0), 16); return s
pair('carriage', carriage())
def rails():
    s = []
    for sy in (-1, 1): s += rod(RR, -103, 281, 'chrome', 'z', (CX, sy * RY), 32, 1.2)
    return s
pair('rails', rails())
def shaft():
    s = rod(5, EYE0 + 6, EYE0 + 134, 'chrome', 'z', (CX, 0), 20) + lathe([(5, 52), (8, 52), (10, 58, 2), (10, 68, 2), (5, 70)], 'steel', 'z', 28, .8, 2, (CX, 0, 0))
    s += lathe([(9, 68.5), (24.5, 68.5), (24.5, 72, .6), (18, 72, .6), (17, 76), (5, 76)], 'alu', 'z', 48, .6, 2, (CX, 0, 0)) + lathe([(5, 76), (9, 76, 1.5), (7.5, 79.5, 1.5), (9, 83, 1.5), (5, 84.5)], 'rubber', 'z', 24, 1, 2, (CX, 0, 0))
    s += plate(Point(0, EYE0).buffer(8.5, quad_segs=8).difference(Point(0, EYE0).buffer(4.1, quad_segs=6)), CX - 7.4, CX + 7.4, 'steel', 'x', .8); return s
pair('shaft', shaft(), (CX, 0, 0))
SPR0, SPR1 = 72.2, 227 # spring seats at static sag
def damper():
    s = lathe([(5.2, 148), (11, 148, 1), (13.4, 151), (13.4, 154, .4), (14.6, 154, .4), (14.6, 222), (14.6, 226)], 'graphite', 'z', 40, .6, 2, (CX, 0, 0))
    # threaded collar, preload nut
    prof = [(14.6, 214)]
    for k in range(14): z = 214 + k * 2; prof += [(14.7, z, 0), (15.7, z + 1, 0)]
    s += lathe(prof + [(14.7, 242, 0)], 'graphite', 'z', 40, 0, 1, (CX, 0, 0))
    s += lathe([(15, SPR1), (24.5, SPR1), (24.5, SPR1 + 4, .8), (19, SPR1 + 4, .5), (19, SPR1 + 9, .8), (15, SPR1 + 9)], 'alu', 'z', 48, .6, 2, (CX, 0, 0))
    for k in range(8): c = chip(18.5, 20.2, -2, 2, SPR1 + 5, SPR1 + 8, 'graphite'); [q.rot('Z', 45 * k).move(CX, 0, 0) for q in c]; s += c
    s += lathe([(0, 244), (14, 244), (14, 252, 2), (9, 256, 2), (0, 256)], 'alu', 'z', 32, 1, 2, (CX, 0, 0))
    s += plate(Point(0, EYE1).buffer(9.5, quad_segs=8).difference(Point(0, EYE1).buffer(4.1, quad_segs=6)), CX - 7.4, CX + 7.4, 'alu', 'x', .8) + rod(4, CX - 14.5, CX + 14.5, 'steel', 'x', (0, EYE1), 16)
    s += rod(6, 0, 7, 'copper', 'x', (0, 0), 18); s[-1].move(CX + 13, 0, 249 - 2) ; return s
pair('damper', damper())
def spring(L):
    n = D['springActive'] + 2; w = D['springWire'] / 2; r = D['springMean'] / 2; N = 26 * n; pts = []
    for i in range(N + 1):
        t = i / N * n; dead = 2 * w; c = min(1, max(0, t - .85)) if t < 2 else 1; # closed end coils touch, active coils share the rest
        g = lambda t: (0 if t < .75 else (t - .75) if t < n - .75 else n - 1.5) ; z = w + min(t, .75) * dead * 0 + g(t) / (n - 1.5) * (L - 2 * w); pts.append((r * cos(2 * pi * t), r * sin(2 * pi * t), z))
    P_ = np.array(pts); V, F = [], []; K = 9
    for i, p in enumerate(P_):
        a = 2 * pi * i / N * n; er = np.array((cos(a), sin(a), 0)); ez = np.array((0, 0, 1))
        for k in range(K): q = 2 * pi * k / K; V.append(p + (er * cos(q) + ez * sin(q)) * w + (CX, 0, SPR0))
    for i in range(N):
        for k in range(K): l = (k + 1) % K; F.append((i * K + k, (i + 1) * K + k, (i + 1) * K + l, i * K + l))
    F += [tuple(range(K)), tuple(N * K + k for k in range(K))[::-1]]; return [Solid(V, F, 'spring')]
SL = SPR1 - SPR0
def spring_morph(sx):
    m = [q.move(0, 0, 60) for q in spring(SL - 60)]; return mirror(m) if sx < 0 else m
part('spring_l', spring(SL), (CX, 0, SPR1), spring_morph(1)); part('spring_r', mirror(spring(SL)), (-CX, 0, SPR1), spring_morph(-1))

# ================================================================ FRAME
side = Polygon([(-150, -32), (-216, 16), (-216, 236), (-180, 304), (-150, 307.8), (150, 307.8), (180, 304), (216, 236), (216, 16), (150, -32), (112, -36), (94, -60), (94, -112), (-94, -112), (-94, -60), (-112, -36)])
def side_plate():
    g = rp(side, 6); g = g.difference(rp(box(-25, -60, 25, 96), 20))
    for sy in (-1, 1):
        f = lambda *q: rp(poly(*[(sy * a, b) for a, b in q]), 5)
        for q in (((70, 8), (134, 8), (70, 104)), ((82, 114), (144, 20), (144, 114)), ((70, 126), (134, 126), (70, 232)), ((82, 238), (144, 138), (144, 238)), ((156, 10), (166, 0), (204, 26), (204, 74), (156, 74)), ((156, 86), (202, 86), (202, 208), (156, 160)), ((156, 174), (198, 220), (180, 288), (156, 288)), ((70, 250), (144, 250), (144, 290), (70, 290)), ((34, 112), (56, 112), (56, 246), (34, 246))): g = g.difference(f(*q))
        g = holes(g, [(sy * 62, -26), (sy * 144, -20), (sy * 62, 114), (sy * 150, 126), (sy * 62, 240)], 2.6)
    s = plate(g, 50, 58, 'alu', 'x', 1.0, 2)
    for sy in (-1, 1):
        for y, z in ((58, -100), (58, -76), (84, -88), (56, 270)): s += bolt(6, (50, sy * y, z), 'x', -1)
    return s
pair('plate', side_plate())
def mount():
    g = rp(box(58, -92, 112, 92), 6); s = plate(g, -104, -73, 'alu', 'z', 1.4, 3)
    s = cut(s, plate(rp(box(66, -20, 104, 20), 6), -200, 0, 'alu', 'z', .5))
    for sy in (-1, 1):
        s += plate(rp(poly((106, -100), (106, -76), (118, -61.5), (128, -61.5), (133, -70), (128, -79), (118, -90)), 3), *sorted((sy * 62, sy * 90)), 'alu', 'y', 1, 2)
        s += lathe([(RR + .1, -73.2), (14, -73.2), (14, -66, 1.2), (RR + .1, -66), (RR + .1, -73.2)], 'alu', 'z', 32, .6, 2, (CX, sy * RY, 0)); s += bolt(6, (CX, sy * RY, -104), 'z', -1) + bolt(5, (112, sy * 34, -88)) + bolt(5, (112, sy * 12, -88))
    s += rod(4, -92, 92, 'steel', 'y', (124, -70), 16); return s
pair('mount', mount())
def clamp():
    g = rp(poly((-53, 244), (-22, 244), (-15, 278), (15, 278), (22, 244), (53, 244), (53, 282), (-53, 282)), 3); g = unary_union([g, box(-53, 270, 53, 282)]); s = plate(rp(g, 1.5), 58, 106, 'alu', 'x', 1.4, 3)
    s = cut(s, [t for sy in (-1, 1) for t in rod(RR + .1, 200, 281.2, 'alu', 'z', (CX, sy * RY), 32)] + rbox(50, 71, 47, 60, 230, 300, 'alu', 3, .2))
    for sx in (-1, 1): s += plate(rp(poly((-12, 280), (12, 280), (9, 255), (-9, 255)), 4), *sorted((CX + sx * 8, CX + sx * 13)), 'alu', 'x', .8)
    for sy in (-1, 1): s += bolt(6, (106, sy * 46, 263)) + bolt(5, (106, sy * 30, 262))
    return s
pair('clamp', clamp())
def tray():
    g = rp(box(-104, -154, 104, 154), 22)
    for sx in (-1, 1):
        for y0, y1 in ((-128, -84), (-74, -4), (4, 74), (84, 128)): g = g.difference(rp(box(*sorted((sx * 60, sx * 94))[:1], y0, sorted((sx * 60, sx * 94))[1], y1), 5))
    for y0, y1 in ((-96, -6), (6, 96)): g = g.difference(rp(box(-34, y0, 34, y1), 8))
    s = plate(g, 308, 316, 'alu', 'z', 1, 2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for y in (30, 100, 142): s += bolt(5, (sx * 54, sy * y, 316), 'z')
            s += rod(4.2, 316, 325.9, 'gold', 'z', (sx * 44, sy * 106), 6) # board standoffs
    return s
part('tray', tray())
def fender(a0, a1):
    """Arc of 246 mm radius centred 58 mm above the axle: clears the tire from full droop to full bump."""
    n = 40; cs = [(-45.5, -13), (-44, -4), (-38, .6), (-28, 2.4), (-10, 3.6), (0, 3.8), (10, 3.6), (28, 2.4), (38, .6), (44, -4), (45.5, -13)]; V, F = [], []; K = len(cs)
    for i in range(n + 1):
        t = i / n; a = math.radians(a0 + (a1 - a0) * t); e = min(1, min(t, 1 - t) / .08); w = .86 + .14 * math.sqrt(1 - (1 - e) ** 2)
        for x, h in cs: r = 246 + (h if h > 0 else h * e); V.append((x * w, r * cos(a), 58 + r * sin(a)))
    for i in range(n):
        for k in range(K - 1): F.append((i * K + k, i * K + k + 1, (i + 1) * K + k + 1, (i + 1) * K + k))
    s = Solid(V, F, 'insert'); cen = np.array((0, 0, 58.)); q = s.f[len(s.f) // 2]; a, b, c = (s.v[i] for i in q[:3])
    if np.cross(b - a, c - a) @ (a - cen) < 0: s.f = [x[::-1] for x in s.f]
    return [solidify(s, 2.5)]
part('fender_r', fender(4, 71)); part('fender_f', fender(146, 109))

# ================================================================ BATTERY (left pack; U-shaped around the suspension)
bay = Polygon([(62, -26), (145, -26), (214, 19), (214, 262), (192, 301), (62, 301)]); link = box(-70, 284.5, 70, 301)
packo = rp(unary_union([bay, flipy(bay), link]), 5); packi = packo.buffer(-2.5, quad_segs=4)
def case():
    s = plate(packo.buffer(-.02), 60, 62.4, 'blue', 'x', .5) + plate(packo.difference(packi), 61.5, 105.4, 'blue', 'x', .5)
    s = [q for a in s for q in cut([a], rbox(50, 73, 46, 57, 270, 310, 'blue', 3, .1))] # cable passes here
    for sy in (-1, 1):
        for z in (30, 90, 150, 210): s += plate(rp(box(*sorted((sy * 213.8, sy * 215.6))[:1], z - 16, sorted((sy * 213.8, sy * 215.6))[1], z + 16), .8), 66, 96, 'blue', 'x', .6) # cooling ribs
    return s
pair('case', case())
def cells():
    d = 21.7; V = []; tops = []; s = []; can = lathe([(0, 0), (9.2, 0, 0), (10.6, 1.2, 0), (10.6, 68.8, 0), (9.4, 70, 0), (6.5, 70, 0), (6.2, 69.3, 0), (4.2, 69.3, 0), (4, 70.6, 0), (0, 70.6)], 'cell', 'y', 12, .5, 1)[0]
    body = [f for f in can.f if all(1.0 <= can.v[i][1] <= 69.2 for i in f)]; caps = [f for f in can.f if f not in body]; vb, fb, vc, fc = [], [], [], []
    for sy in (-1, 1):
        for row in range(13):
            for lay in range(2):
                for col in range(1 if row < 2 else 2): # the two lowest rows are half length, which lifts the outer corner
                    x = 73.4 + lay * 20.6; z = -12 + row * d; y = 65.5 + col * 72.5; y0 = y if sy > 0 else -y - 70.6
                    for (vv, ff, src) in ((vb, fb, body), (vc, fc, caps)): b = len(vv); vv += (can.v + (x, y0, z)).tolist(); ff += [tuple(i + b for i in f) for f in src]
    s += [clean_loose(Solid(vb, fb, 'cell')), clean_loose(Solid(vc, fc, 'nickel'))]
    for sy in (-1, 1): # printed holders and nickel strip on the ends
        for y in (66.4, 136.4, 208.6):
            s += plate(rp(box(62.8, -21.5 if y < 137 else 22, 104.6, 259), 3), *sorted((sy * y, sy * (y + 1.4))), 'plastic', 'y', .3, 1)
        for r in range(1, 6): s += rbox(104.7, 105.0, *sorted((sy * 100, sy * 176)), -12 + r * 2 * d - 4, -12 + (r * 2 + 1) * d + 4, 'nickel', 1.5, .1, 'x')
    return s
def clean_loose(s):
    used = sorted({i for f in s.f for i in f}); m = {o: n for n, o in enumerate(used)}; return Solid(s.v[used], [tuple(m[i] for i in f) for f in s.f], s.m)
pair('cells', cells())
def bms():
    x = 96; s = rbox(x, x + 1.6, -188, -70, 244, 298, 'pcb', 3, .2, 'x'); s = plate(rp(poly((-204, 261), (-70, 261), (-70, 297), (-186, 297)), 3), x, x + 1.6, 'pcb', 'x', .2, 1); t = x + 1.6
    for y, z, w, h, d in ((-150, 279, 11, 11, 1.4), (-126, 279, 11, 11, 1.4), (-96, 282, 7, 9, 1.2)): s += rbox(t, t + d, y - w / 2, y + w / 2, z - h / 2, z + h / 2, 'ic', .4, .2, 'x')
    for k in range(16):
        for j in range(2): s += chip(t, t + .7, -178 + k * 5.6, -175 + k * 5.6, 263.5 + j * 3.6, 265.3 + j * 3.6, 'white' if j else 'ic')
    for k in range(4): s += rbox(t, t + 3, -90 + k * 5.2, -86 + k * 5.2, 263, 274, 'ic', .3, .3, 'x')
    s += rbox(t, t + 6, -172, -112, 288, 295, 'white', .6, .4, 'x'); s += [q for k in range(18) for q in chip(t + 6, t + 6.3, -170 + k * 3.2, -168.6 + k * 3.2, 290, 293, 'gold')]
    s += rbox(x, x + 3, 80, 186, 264, 271, 'copper', 1, .5, 'x') + rbox(x, x + 3, 80, 186, 276, 283, 'copper', 1, .5, 'x') + rbox(x - 4, x + 7, 96, 130, 261, 286, 'plastic', 3, 1, 'x') + rbox(x + 7, x + 7.4, 101, 125, 265, 282, 'gold', 2, .1, 'x') # bus bars and fuse
    s += rbox(x, x + 3, -70, 80, 288, 296, 'copper', 1, .5, 'x'); return s
pair('bms', bms())
def lid():
    g = packo.buffer(-.4); inner = [rp(b, 6) for b in (poly((78, -10), (138, -10), (198, 29), (198, 108), (78, 108)), box(78, 122, 198, 244))]; inner += [flipy(b) for b in inner]
    s = plate(g.buffer(-.8), 105.6, 107.6, 'blue', 'x', .7) 
    for b in inner: s += plate(b, 107, 108.6, 'blue', 'x', .7, 3)
    for sy in (-1, 1):
        for y, z in ((68, -20), (138, -20), (207.5, 27), (207.5, 80), (207.5, 140), (207.5, 220), (187, 291), (138, 295), (68, 295)): s += bolt(3, (107.6, sy * y, z))
        for r in range(5): s += plate(rp(box(*sorted((sy * 92, sy * 184))[:1], 134 + r * 21, sorted((sy * 92, sy * 184))[1], 139 + r * 21), 2), 108, 109.4, 'blue', 'x', .6)
    return s
pair('lid', lid())

# ================================================================ ELECTRONICS
def controller():
    z = 326; t = z + 1.6; g = holes(rp(box(-50, -112, 50, 112), 4), [(sx * 44, sy * 106) for sx in (-1, 1) for sy in (-1, 1)], 1.7); s = plate(g, z, t, 'pcb', 'z', .2, 1)
    for sx in (-1, 1):
        for k in range(12):
            y = -63.25 + k * 11.5; s += rbox(sx * 26 - 5.8, sx * 26 + 5.8, y - 5, y + 5, t, t + 2.3, 'ic', .4, .3) + chip(*sorted((sx * 31.8, sx * 33.8)), y - 4.4, y + 4.4, t, t + .5, 'nickel') + chip(*sorted((sx * 18.4, sx * 20.2)), y - 4, y + 4, t, t + .5, 'nickel')
        s += rbox(*sorted((sx * 36, sx * 42)), -70, 70, t, t + 1.6, 'copper', 1, .4) # bus bars
    for sy in (-1, 1):
        for i in range(4):
            c = lathe([(0, 0), (7.6, 0), (8, 1.2, .3), (7.4, 2.4, .3), (8, 3.6, .3), (8, 24), (0, 24)], 'plastic', 'z', 24, 1, 2, (-31.5 + 21 * i, sy * 92, t)) + lathe([(0, 24.02), (6.6, 24.02), (6.6, 24.3), (0, 24.3)], 'alu', 'z', 24, .1, 1, (-31.5 + 21 * i, sy * 92, t)); s += c
    s += rbox(-7, 7, -18, -4, t, t + 1.4, 'ic', .6, .25); [s.extend(chip(-6 + k * 1.0, -5.5 + k * 1.0, y0, y0 + 1.2, t, t + .4, 'nickel')) for k in range(13) for y0 in (-19.2, -4)]
    for y in (-52, -34, 22, 40, 58): s += rbox(-5, 5, y - 4, y + 4, t, t + 1.8, 'ic', .4, .3)
    for k in range(22): x = -12 + (k % 2) * 24; y = -62 + k * 5.9; s += chip(x - .8, x + .8, y - .5, y + .5, t, t + .6, 'white' if k % 3 else 'gold')
    for i, x in enumerate((-20, 0, 20)): s += lathe([(2.6, 0), (6, 0), (6, 6), (2.6, 6), (2.6, 0)], 'gold', 'z', 24, .5, 2, (x, 107, t)) ; s += bolt(4, (x, 107, t + 6), 'z')
    s += rbox(-34, -12, -110, -102, t, t + 9, 'white', .8, .5) + rbox(6, 34, -110, -102, t, t + 11, 'plastic', 1.5, .8); return s
part('controller', controller())
def heatsink():
    s = rbox(-50, 50, -71, 71, 334.6, 339.5, 'alu', 2, .8); 
    for sx in (-1, 1): s += rbox(*sorted((sx * 18, sx * 34)), -70, 70, 330.6, 335, 'alu', 1, .5)
    for k in range(15): x = -47.6 + k * 6.8; s += rbox(x - 1.1, x + 1.1, -70.5, 70.5, 339, 386 - 3.5 * ((x / 48) ** 2), 'alu', 1, .7, 'y') if False else plate(rp(box(-70.5, 339, 70.5, 387 - 4 * (x / 48) ** 2), 3), x - 1.1, x + 1.1, 'alu', 'x', .7, 2)
    return s
part('heatsink', heatsink())
def imu():
    s = rbox(-74, -36, -148, -120, 316, 325, 'graphite', 3, 1.2) + rbox(-70, -40, -144, -124, 325, 326.2, 'pcb', 2, .2) + rbox(-57, -53, -130, -132, 326.2, 327.2, 'ic', .3, .2) + rbox(-68, -60, -142, -126, 326.2, 331, 'white', .6, .4)
    for x, y in ((-71.5, -145.5), (-38.5, -145.5), (-71.5, -122.5), (-38.5, -122.5)): s += bolt(3, (x, y, 325), 'z')
    return s
part('imu', imu())
def harness_path(lift):
    a = (113, 0, lift); return spline([(96, 0, lift), (113, 0, lift), (118.5, 9, lift + 2), (118, 30, lift + 12 - lift * .1), (115, 47, 40 + lift * .72), (113, 51, 84 + lift * .42), (106, 51.2, 128 + lift * .15), (90, 51.4, 168), (74, 51.4, 200), (64.6, 51.4, 240), (64.8, 51.4, 284), (67, 52, 318), (60, 54, 334)], 72)
def harness(l):
    s = sweep(harness_path(l), 3.7, 'cable', 10, up=(1, 0, 0)); return s
part('harness', harness(0) + lathe([(3.6, 0), (9, 0, 1.5), (8, 6, 1.5), (3.6, 6)], 'rubber', 'x', 24, 1, 2, (112.2, 0, 0)) + rbox(51.5, 63, 48, 62, 329, 338, 'plastic', 2, 1), (0, 0, 0), harness(60) + lathe([(3.6, 0), (9, 0, 1.5), (8, 6, 1.5), (3.6, 6)], 'rubber', 'x', 24, 1, 2, (112.2, 0, 60)) + rbox(51.5, 63, 48, 62, 329, 338, 'plastic', 2, 1))

# ================================================================ BODY PANELS
def loft(outer, start, spine, x0, H, pw, m, m2=None, split=.30, n=132, s_pts=None):
    """Pressed panel: follows `outer` at its rim and rises to a crowned face over `spine`. An inlay is set in behind a shut line."""
    A = resample(outer, n, start); sp = LineString(spine); B = np.array([sp.interpolate(sp.project(Point(p))).coords[0] for p in A])
    gap = .016; ss = s_pts or [0, .012, .03, .055, .085, .12, .16, .2, .245, split - gap, split - gap * .55, split, split + gap * .55, split + gap, .36, .44, .55, .68, .82]
    V = []; K = len(ss)
    for t in ss:
        h = H * (1 - (1 - min(1, t)) ** pw) ** (1 / pw)
        if m2: h -= 2.4 * math.exp(-((t - split) / (gap * .62)) ** 2) + (.6 if t > split else 0)
        for a, b in zip(A, B): p = a + (b - a) * t; V.append((x0 + h, p[0], p[1]))
    f1, f2 = [], []
    for k in range(K - 1):
        for i in range(n): j = (i + 1) % n; (f2 if m2 and ss[k] >= split else f1).append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f2.append(tuple((K - 1) * n + i for i in range(n))); one = Solid(V, f1 + f2, m); one = clean(one); th = solidify(one, 2.5)
    if not m2: return [th]
    # split materials by position across the panel
    import shapely; inner = Polygon(A + (B - A) * split); C = np.array([th.v[list(f)].mean(0) for f in th.f]); ins = shapely.contains_xy(inner, C[:, 1], C[:, 2]) & (C[:, 0] > x0 + H * .5)
    return [clean_loose(Solid(th.v, [f for f, q in zip(th.f, ins) if not q], m)), clean_loose(Solid(th.v, [f for f, q in zip(th.f, ins) if q], m2))]
fr = rp(Polygon([(-55.6, -43), (-166, -43), (-230, 22), (-228, 250), (-200, 305.4), (-55.6, 305.4)]), 11, 8)
def fairing(rear=False):
    s = loft(fr, (-55.6, 130), [(-136, 52), (-138, 222)], 58.4, 64, 7, 'panel', 'insert')
    tools = []
    for k in range(5): tools += plate(rotate(rp(box(-196, 216 - k * 9.5, -150, 220 - k * 9.5), 1.9), 0), 90, 140, 'insert', 'x', .1) if not rear else plate(rp(box(-196, 78 - k * 9.5, -150, 82 - k * 9.5), 1.9), 90, 140, 'insert', 'x', .1)
    tools += rbox(50, 111, -80, -40, 281, 304, 'insert', 3, .2)
    s = [q for a in s for q in cut([a], tools)]
    for y, z in ((-72, 290), (-72, -23), (-181, 291), (-206, 18), (-207, 160), (-72, 134)): s += bolt(5, (117.4, y, z)) if False else []
    if rear:
        for q in s: q.v = q.v * (1, -1, 1); q.f = [f[::-1] for f in q.f]
    return s
def screws(rear):
    s = []; sg = -1 if not rear else 1
    for y, z in ((74, 288), (74, -26), (176, 287), (206, 14), (216, 124), (213, 222)):
        a = Point(-y, z); d = fr.exterior.distance(a); sp = LineString([(-136, 52), (-138, 222)]); t = d / (d + sp.distance(a)); h = 64 * (1 - (1 - t) ** 7) ** (1 / 7); x = 58.4 + h
        # tilt each screw so it sits square on the curved skin
        f_ = lambda t: 64 * (1 - (1 - t) ** 7) ** (1 / 7); L_ = d + sp.distance(a); slope = math.degrees(math.atan((f_(t + .01) - f_(t - .01)) / (.02 * L_))); q = np.array(sp.interpolate(sp.project(a)).coords[0]); o = np.array((-y, z)) - q; o /= np.linalg.norm(o); o[0] *= -sg if rear is False else -1; phi = math.degrees(math.atan2(o[1], o[0] if not rear else o[0]))
        for b in lathe([(0, -4), (6.6, -4), (6.6, .5, .5), (5, .5, .4), (0, .5)], 'steel', 'x', 22, .4, 1, (.4, 0, 0)) + bolt(4.4, (.7, 0, 0)): s.append(b.rot('Z', slope).rot('X', phi).move(x, sg * y, z))
    return s
F_ = fairing(); Rr = fairing(True); pair('fairing_f', F_ + screws(False)); pair('fairing_r', Rr + screws(True))
for a, b in (('fairing_f_l', 'fairing_fl'), ('fairing_f_r', 'fairing_fr'), ('fairing_r_l', 'fairing_rl'), ('fairing_r_r', 'fairing_rr')): P[b] = P.pop(a)

DX, DY = 121, 173
def deck():
    n = 168; O = resample(rp(box(-DX, -DY, DX, DY), 34, 10), n, (0, -DY)); I = resample(rp(box(-55, -75.5, 55, 75.5), 9, 8), n, (0, -75.5)); V = []
    ss = [0, .02, .05, .09, .14, .2, .28, .38, .5, .62, .74, .85, .93, .97, .99, 1]; H = 76
    for t in ss:
        h = H * (1 - (1 - min(1, t / .9)) ** 3.1) ** (1 / 3.1) if t < .9 else H
        if t > .93: h -= [0, .6, 1.8, 4.5][ss.index(t) - 12] if ss.index(t) >= 12 else 0
        for a, b in zip(O, I): p = a + (b - a) * t; V.append((p[0], p[1], 317 + h * (1 - .035 * (p[0] / DX) ** 2)))
    for b in I: V.append((b[0], b[1], 372))
    K = len(ss) + 1; F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(K - 1) for i in range(n)]
    s = [solidify(clean(Solid(V, F, 'insert')), 2.5)]; tools = plate(rp(box(-62, 334, 62, 366), 13, 8), -230, -120, 'insert', 'y', .1) + plate(rp(box(-52, 343, 52, 359), 7.5, 8), 120, 230, 'insert', 'y', .1)
    for sy in (-1, 1): tools += plate(rp(box(-17, sy * 130 - 11, 17, sy * 130 + 11), 9), 340, 420, 'insert', 'z', .1)
    tools += rod(9, 360, 420, 'insert', 'z', (74, 112), 28)
    s = cut(s, tools)
    s += lathe([(0, 384), (8.4, 384), (8.4, 392.6, .8), (6.6, 392.6, .5), (6, 391.6), (0, 391.6)], 'steel', 'z', 32, .5, 2, (74, 112, 0)) + lathe([(6.1, 392), (6.5, 392.4), (7, 392)], 'lamp', 'z', 32, 0, 1, (74, 112, 0)) # power button
    for sx in (-1, 1):
        for y in (-104, 104): s += [q.move(sx * 98, y, 384.8) for q in lathe([(0, -4), (6.4, -4), (6.4, .5, .5), (5, .5, .4), (0, .5)], 'steel', 'z', 22, .4, 1) + bolt(4.4, (0, 0, .2), 'z')]
    return s
part('deck', deck())
def handle():
    path = spline([(0, -130, 316), (0, -130, 352), (0, -129, 390), (0, -121, 416), (0, -101, 438), (0, -66, 449), (0, 0, 452), (0, 66, 449), (0, 101, 438), (0, 121, 416), (0, 129, 390), (0, 130, 352), (0, 130, 316)], 90)
    sect = list(rp(box(-8, -13, 8, 13), 5.5, 4).simplify(.05).exterior.coords)[:-1]; s = sweep(path, 1, 'alu', up=(0, 0, 0.001) if False else None, sect=None) if False else handle_sweep(path, sect, 'alu')
    g = [p for p in path if abs(p[1]) < 78]; s += handle_sweep(g, list(rp(box(-10.4, -15.4, 10.4, 15.4), 7, 5).simplify(.05).exterior.coords)[:-1], 'grip')
    for sy in (-1, 1): s += rbox(-15, 15, sy * 130 - 9.4, sy * 130 + 9.4, 316, 324, 'alu', 6, 1.2) + bolt(6, (0, sy * 130, 324), 'z', 1) if False else rbox(-15, 15, sy * 130 - 9.4, sy * 130 + 9.4, 316, 326, 'alu', 6, 1.2)
    return s
def handle_sweep(path, sect, m):
    """Sweep in the YZ plane with the section's wide side kept along X."""
    Q = np.array(path); T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; V, F = [], []; K = len(sect)
    for p, t in zip(Q, T): nrm = np.array((0, -t[2], t[1])); V += [p + nrm * a + np.array((1, 0, 0)) * b for a, b in sect]
    for i in range(len(Q) - 1):
        for k in range(K): l = (k + 1) % K; F.append((i * K + k, i * K + l, (i + 1) * K + l, (i + 1) * K + k))
    F += [tuple(range(K))[::-1], tuple((len(Q) - 1) * K + k for k in range(K))]; s = Solid(V, F, m); return [s]
part('handle', handle())
def headlight():
    s = plate(rp(box(-61.4, 334.6, 61.4, 365.4), 12.6, 8).difference(rp(box(-57, 339, 57, 361), 9, 6)), -173.2, -140, 'graphite', 'y', .8) + plate(rp(box(-60, 336, 60, 364), 12, 6), -146, -141, 'plastic', 'y', .5)
    for k in range(7):
        x = -45 + k * 15; s += lathe([(3, -148), (6.6, -164, .4), (7.1, -164, .4), (7.1, -146)], 'chrome', 'y', 24, .3, 1, (x, 0, 350)); s += lathe([(0, -151), (2.2, -150.4, 1), (3.4, -147.5), (0, -147.5)][::1], 'lamp', 'y', 14, .5, 2, (x, 0, 350))
    s += plate(rp(box(-56.6, 339.4, 56.6, 360.6), 8.8, 6), -170.4, -168.4, 'lens', 'y', .6); return s
part('headlight', headlight())
def taillight():
    s = plate(rp(box(-51.4, 343.6, 51.4, 358.4), 7, 6).difference(rp(box(-48.5, 346.5, 48.5, 355.5), 4.3, 5)), 142, 173.2, 'graphite', 'y', .7) + plate(rp(box(-50, 345, 50, 357), 5.8, 5), 142, 150, 'plastic', 'y', .4)
    return s + plate(rp(box(-48.2, 346.8, 48.2, 355.2), 4.1, 5), 164, 170.6, 'tail', 'y', .8)
part('taillight', taillight())
HX, HZ = 124, -70
def pedal():
    g = rp(Polygon([(134, -60), (134, 60), (142, 60), (142, 104), (156, 118), (226, 112), (240, 98), (240, -98), (226, -112), (156, -118), (142, -104), (142, -60)]), 5)
    s = plate(g, HZ - 15, HZ - 3, 'graphite', 'z', 2, 3)
    s += plate(rp(Polygon([(148, -98), (160, -110), (222, -105), (233, -93), (233, 93), (222, 105), (160, 110), (148, 98)]), 4), HZ - 4, HZ - 2.2, 'grip', 'z', .5)
    for i in range(6):
        for j in range(13): x, y = 156 + i * 14.2, -90 + j * 15; s += lathe([(3.1, HZ - 2.4), (2.2, HZ - .9, .3), (0, HZ - .9)], 'steel', 'z', 8, .2, 1, (x, y, 0)) if (i + j) % 2 == 0 and abs(y) < 96 else []
    s += plate(Point(HX, HZ).buffer(8, quad_segs=8).union(box(HX, HZ - 14, 140, HZ - 3.2)).difference(Point(HX, HZ).buffer(4.1, quad_segs=6)), -60, 60, 'graphite', 'y', .8)
    for y in (-70, 0, 70): s += rbox(150, 230, y - 3, y + 3, HZ - 19, HZ - 14, 'graphite', 2, 1)
    for x in (165, 215): s += rbox(x - 3, x + 3, -100, 100, HZ - 19, HZ - 14, 'graphite', 2, 1)
    return s
pair('pedal', pedal(), (HX, 0, HZ))
exec(open(os.path.join(HERE, 'export.py')).read())
