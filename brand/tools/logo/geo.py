import math, pathops
from pathops import Path, PathOp, LineCap, LineJoin
K = 0.5522847498

def ellipse(cx, cy, rx, ry):
    p = Path(); k = K
    p.moveTo(cx+rx, cy)
    p.cubicTo(cx+rx, cy+ry*k, cx+rx*k, cy+ry, cx, cy+ry)
    p.cubicTo(cx-rx*k, cy+ry, cx-rx, cy+ry*k, cx-rx, cy)
    p.cubicTo(cx-rx, cy-ry*k, cx-rx*k, cy-ry, cx, cy-ry)
    p.cubicTo(cx+rx*k, cy-ry, cx+rx, cy-ry*k, cx+rx, cy)
    p.close(); return p
def circle(cx, cy, r): return ellipse(cx, cy, r, r)
def poly(*pts):
    p = Path(); p.moveTo(*pts[0])
    for q in pts[1:]: p.lineTo(*q)
    p.close(); return p
def rect(x, y, w, h): return poly((x,y),(x+w,y),(x+w,y+h),(x,y+h))
def rrect(x, y, w, h, r):
    p = Path(); k = K*r
    p.moveTo(x+r, y); p.lineTo(x+w-r, y); p.cubicTo(x+w-r+k, y, x+w, y+r-k, x+w, y+r)
    p.lineTo(x+w, y+h-r); p.cubicTo(x+w, y+h-r+k, x+w-r+k, y+h, x+w-r, y+h)
    p.lineTo(x+r, y+h); p.cubicTo(x+r-k, y+h, x, y+h-r+k, x, y+h-r)
    p.lineTo(x, y+r); p.cubicTo(x, y+r-k, x+r-k, y, x+r, y); p.close(); return p
def bar(p0, p1, w):
    """Thick line with butt ends perpendicular to its direction."""
    (x0,y0),(x1,y1) = p0, p1; dx, dy = x1-x0, y1-y0; L = math.hypot(dx, dy)
    nx, ny = -dy/L*w/2, dx/L*w/2
    return poly((x0+nx,y0+ny),(x1+nx,y1+ny),(x1-nx,y1-ny),(x0-nx,y0-ny))
def stroke(path, w, cap=LineCap.BUTT_CAP, join=LineJoin.MITER_JOIN):
    q = Path(); q.addPath(path); q.stroke(w, cap, join, 4); q.convertConicsToQuads(); q.simplify(); return q
def U(*ps):
    out = ps[0]
    for p in ps[1:]: out = pathops.op(out, p, PathOp.UNION)
    return out
def D(a, *bs):
    for b in bs: a = pathops.op(a, b, PathOp.DIFFERENCE)
    return a
def I(a, b): return pathops.op(a, b, PathOp.INTERSECTION)
def xform(p, a=1, b=0, c=0, d=1, e=0, f=0):
    return p.transform(a, b, c, d, e, f)
def fmt(v, prec):
    s = f"{round(v, prec):.{prec}f}"
    if '.' in s: s = s.rstrip('0').rstrip('.')
    if s in ('-0', ''): s = '0'
    return s.replace('0.', '.', 1) if s.startswith('0.') else (s.replace('-0.', '-.', 1) if s.startswith('-0.') else s)
def d(path, prec=2):
    out = []
    for verb, pts in path.segments:
        P = lambda pt: f"{fmt(pt[0],prec)} {fmt(pt[1],prec)}"
        if verb == 'moveTo': out.append('M' + P(pts[0]))
        elif verb == 'lineTo': out.append('L' + P(pts[0]))
        elif verb == 'curveTo': out.append('C' + ' '.join(P(q) for q in pts))
        elif verb == 'qCurveTo':
            for c, e in pathops.decompose_quadratic_segment(pts): out.append('Q' + P(c) + ' ' + P(e))
        elif verb == 'closePath': out.append('Z')
    return ''.join(out).replace(' -', '-')
