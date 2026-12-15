"""Roadvant wordmark: Geist SemiBold outlines, spurless squared-foot "a", custom tracking and kerning."""
import os
from fontTools.ttLib import TTFont
from geo import *
f = TTFont(os.path.join(os.environ['GEIST_DIR'], 'Geist_600SemiBold.ttf')); gs = f.getGlyphSet(); cm = f.getBestCmap()
def glyph(ch):
    p = Path(); gs[cm[ord(ch)]].draw(p.getPen()); return p  # font units, y-up
def a_glyph():
    # Drop Geist's spur: a straight stem with a squared foot, like the mark's stem.
    g = U(glyph('a'), rect(392, 0, 126, 330))
    return D(g, rect(518, -20, 80, 140), rect(392, -20, 200, 20))
GLYPH = {'a': a_glyph}
ADV = {'a': 518 + 39}  # spur removed: right sidebearing now matches the left
TRACK = -10
KERN = {'ro': -14, 'oa': -4, 'ad': 0, 'dv': -12, 'va': -22, 'an': 0, 'nt': -6}
def build(text='roadvant'):
    x = 0; out = []
    for i, ch in enumerate(text):
        g = GLYPH.get(ch, glyph)(*(() if ch in GLYPH else (ch,)))
        out.append(g.transform(1, 0, 0, -1, x, 0))
        if i < len(text) - 1: x += ADV.get(ch, gs[cm[ord(ch)]].width) + TRACK + KERN.get(text[i:i+2], 0)
    w = U(*out); x0 = w.bounds[0]
    return w.transform(1, 0, 0, 1, -x0, 0)
