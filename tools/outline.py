"""Print a compact outline (headings, text, images, links) of a mirrored page."""
import sys, re
from html.parser import HTMLParser
class P(HTMLParser):
    def __init__(s): super().__init__(); s.skip=0; s.out=[]; s.cur=None
    def handle_starttag(s,t,a):
        a=dict(a)
        if t in('script','style','noscript'): s.skip+=1
        if s.skip: return
        if t=='img': s.out.append(f"[IMG {a.get('src','')}  alt={a.get('alt','')!r}]")
        if t=='a' and a.get('href'): s.out.append(f"[A {a['href'][:110]}]")
        if t in('h1','h2','h3','h4','h5','h6'): s.out.append(f"<{t}>")
        st=a.get('style','') or ''
        m=re.search(r"url\(['\"]?([^'\")]+)",st)
        if m: s.out.append(f"[BG {m.group(1)}]")
    def handle_endtag(s,t):
        if t in('script','style','noscript'): s.skip-=1
    def handle_data(s,d):
        if s.skip: return
        d=' '.join(d.split())
        if d: s.out.append(d)
p=P(); p.feed(open(sys.argv[1],encoding='utf-8').read())
start = next((i for i,x in enumerate(p.out) if 'Analytics Reports' in x), 0)
print('\n'.join(p.out))
