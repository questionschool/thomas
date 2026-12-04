from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit,unquote
import re,json
root=Path(__file__).resolve().parents[1]
class Links(HTMLParser):
 def __init__(self):super().__init__();self.refs=[];self.ids=set()
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if d.get('id'):self.ids.add(d['id'])
  for key in ('href','src'):
   if d.get(key):self.refs.append(d[key])
errors=[]
for f in root.rglob('*.html'):
 s=f.read_text();p=Links();p.feed(s)
 for ref in p.refs:
  u=urlsplit(ref)
  if u.scheme or u.netloc or not u.path:continue
  q=root/u.path.lstrip('/') if u.path.startswith('/') else f.parent/unquote(u.path)
  if q.is_dir():q=q/'index.html'
  if not q.exists():errors.append(f'{f.relative_to(root)}: missing {ref}')
 if 'webbook' in f.parts and ('chatgpt.site' in s or '/api/register' in s):errors.append(f'{f}: hosted dependency')
webbook=root/'webbook'
for page in [webbook/'index.html', *webbook.glob('*/read/*/index.html')]:
 html=page.read_text()
 parser=Links()
 parser.feed(html)
 required={'download-dialog','download-link','copy-account'}
 if not required <= parser.ids:errors.append(f'{page}: missing controls {required - parser.ids}')
 for script in ['config.js','reader.js','download.js','footer.js','feedback.js']:
  if '/webbook/'+script not in parser.refs:errors.append(f'{page}: missing {script}')
for slug in ['life','teacher']:
 data=json.loads((webbook/'data'/f'{slug}.json').read_text())
 for chapter in data['chapters']:
  page=webbook/slug/'read'/chapter['id']/'index.html'
  if not page.is_file() or 'class="chapter-nav"' not in page.read_text():errors.append(f'Missing chapter navigation: {page}')
 edition=webbook/'assets'/slug/'edition.bin'
 if not edition.is_file() or edition.stat().st_size<10000:errors.append(f'Missing packaged PDF: {slug}')
if not (root/'webbook/assets/lecture.pdf').read_bytes().startswith(b'%PDF'):errors.append('Invalid PDF')
if any(x in (root/'index.html').read_text() for x in ['16기 모집 중','welcome_16.html','2026년 7월 6일']):errors.append('Stale club recruitment')
if errors:raise SystemExit('\n'.join(errors))
print('PASS: local links, assets, both chapter collections, UI controls, standalone runtime, current club information, PDF signature')
try:
 import fitz
 assert len(fitz.open(root/'webbook/assets/lecture.pdf'))==57
 print('PASS: PDF contains 57 pages')
except ImportError:print('PDF page count requires optional PyMuPDF; PDF signature passed')
