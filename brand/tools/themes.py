"""Builds light and dark SVGs from templates.

Each template in templates/ uses {token} placeholders. Tokens mirror
apps/mobile/src/app/global.css, except the accent family, which is the logo's blue
(brand/tools/logo/build-logo.mjs); `white` is a constant for marks drawn on the accent.
Run: python3 brand/tools/themes.py
"""
import pathlib, re, sys

TOKENS = {
    #              light      dark
    'bg':         ('#f2f3f5', '#0c0d10'),
    'surface':    ('#ffffff', '#16181c'),
    'raised':     ('#f7f8fa', '#1d1f24'),
    'border':     ('#e4e6ea', '#2a2d33'),
    'fg':         ('#0b0c0e', '#f2f3f5'),
    'muted':      ('#5e6470', '#9aa0ab'),
    'chip':       ('#eef0f3', '#23262c'),
    'track':      ('#e7e9ed', '#08090b'),
    'accent':     ('#3d4eea', '#8094ff'),
    'accentSoft': ('#ebedff', '#1b2048'),
    'accentInk':  ('#2c3acb', '#b8c3ff'),
    'live':       ('#12a150', '#2fcb72'),
    'success':    ('#0b7a43', '#3dd68c'),
    'successSoft':('#e7f6ee', '#10291c'),
    'warning':    ('#a3410b', '#f5a25d'),
    'warningSoft':('#fff1e6', '#36220f'),
    'danger':     ('#b42318', '#ff7b6e'),
    'dangerSoft': ('#fef3f2', '#3a1714'),
    # Role aliases: the same role resolves to a different token per theme.
    'shadow':     ('#0b0c0e', '#08090b'),   # fg / dark track
    'puck':       ('#0b0c0e', '#f2f3f5'),   # marker body: ink on light maps, paper on dark maps
    'puckLit':    ('#2a2d33', '#ffffff'),   # lit (top-left) stop of the marker body
    'onPuck':     ('#ffffff', '#0b0c0e'),
    'accentShade':('#3443dc', '#5a6cf5'),   # shade stop of accent surfaces
    'rim':        ('#ffffff', '#16181c'),
    # Cartography roles (map tile).
    'mapLand':    ('#f2f3f5', '#16181c'),   # background / surface
    'mapBlock':   ('#e7e9ed', '#1d1f24'),   # track / raised
    'mapLocal':   ('#ffffff', '#1d1f24'),   # surface / raised: local streets, uncased
    'mapRoad':    ('#ffffff', '#2a2d33'),   # surface / border: arterials and highway
    'mapCasing':  ('#e4e6ea', '#0c0d10'),   # border / background
    'mapHwyCase': ('#5e6470', '#08090b'),   # muted / track, used with mapHwyAlpha
    'mapHwyAlpha':('.16', '.6'),
    'white':      ('#ffffff', '#ffffff'),
    'onStatus':   ('#ffffff', '#0c0d10'),   # glyph on a success or warning badge

}
ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT.parent
PLACEHOLDER = re.compile(r'\{(\w+)\}')

def render(template, theme):
    def sub(m):
        if m.group(1) not in TOKENS: sys.exit(f'unknown token {{{m.group(1)}}}')
        return TOKENS[m.group(1)][theme]
    return PLACEHOLDER.sub(sub, template)

def main():
    for src in sorted((ROOT / 'templates').rglob('*.svg')):
        rel = src.relative_to(ROOT / 'templates')
        text = src.read_text()
        for theme, suffix in ((0, ''), (1, '-dark')):
            dest = OUT / rel.parent / f'{rel.stem}{suffix}.svg'
            body = render(text, theme).replace('id="rv-', f'id="rv{suffix}-').replace('url(#rv-', f'url(#rv{suffix}-')
            dest.write_text(body)
            print(dest.relative_to(OUT))

if __name__ == '__main__':
    main()
