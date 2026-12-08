#!/usr/bin/env python3
"""Build the English copy of the site: public/*.html -> public/en/*.html.

Text comes from tools/i18n_en.py. Run after changing any Arabic page:  python3 tools/build-en.py
Fails (exit 1) and lists the text when an English page would still contain Arabic.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from i18n_en import T
import seo

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
OUT = os.path.join(ROOT, 'en')
PAGES = r'(?:on-time(?!/app)|book|covering|e-invitations|how|pricing|addons|faq|contact|terms|login|my|my-booking)'
KEEP = ["'٠١٢٣٤٥٦٧٨٩'", '[٠-٩]', 'عربي']  # code that must stay as is
ARD = '٠١٢٣٤٥٦٧٨٩'

def build(name):
    s = seo.strip(open(os.path.join(ROOT, name), encoding='utf-8').read(), name[:-5])
    for i, k in enumerate(KEEP):
        s = s.replace(k, f'\x00{i}\x00')
    for a, b in sorted(T, key=lambda p: -len(p[0])):
        s = s.replace(a, b)
    s = re.sub('[' + ARD + ']', lambda m: str(ARD.index(m.group(0))), s)  # Arabic-Indic digits -> 0-9
    s = s.replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">')
    # mirror one-sided styles for left-to-right
    for a, b in (('text-align:right', 'text-align:left'), ('border-right', 'border-left'), ('margin-right:auto', 'margin-left:auto')):
        s = s.replace(a, '\x01').replace(b, a).replace('\x01', b)
    # local links -> /en/...
    s = re.sub(r'(href="|href=\'|location\.href=\'|location\.replace\(\'|\|\|\')/(?=' + PAGES + r'(?:[?#"\'/`]|$))', r'\1/en/', s)
    s = re.sub(r'([\'"`])/(' + PAGES + r')(?=[?#\'"`])', r'\1/en/\2', s)
    s = s.replace('href="/"', 'href="/en/"')
    s = s.replace('/en/en/', '/en/')
    for i, k in enumerate(KEEP):
        s = s.replace(f'\x00{i}\x00', k)
    s = seo.apply(s, name[:-5], 'en')  # English title, description, hreflang, JSON-LD (tools/seo.py)
    left = [x for x in re.findall(r'[^<>\'"`\n]*[؀-ۿ][^<>\'"`\n]*', seo.BLOCK.sub('', s)) if not any(k in x for k in KEEP) and x.strip() != ARD]
    return s, left

def main():
    os.makedirs(OUT, exist_ok=True)
    bad = {}
    for name in sorted(os.listdir(ROOT)):
        if not name.endswith('.html'):
            continue
        s, left = build(name)
        if left:
            bad[name] = left
        open(os.path.join(OUT, name), 'w', encoding='utf-8').write(s)
    if bad:
        for n, left in bad.items():
            print(n)
            for x in sorted(set(left)):
                print('   ', x.strip()[:160])
        sys.exit(1)
    seo.run(('ar',))
    print('ok:', ', '.join(sorted(f for f in os.listdir(OUT) if f.endswith('.html'))))

if __name__ == '__main__':
    main()
