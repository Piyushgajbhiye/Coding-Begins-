import re
import json
from pathlib import Path
p = Path('index.html')
html = p.read_text(encoding='utf-8')

report = {'url':'local/index.html','issues':[]}

# helpers
def add(issue):
    report['issues'].append(issue)

# 1. Title
if not re.search(r'<title>\s*[^<]+\s*</title>', html, re.I):
    add({'id':'missing-title','impact':'critical','message':'Document is missing a <title>.'})

# 2. Meta description
if not re.search(r'<meta\s+name=["\']description["\']', html, re.I):
    add({'id':'missing-meta-description','impact':'serious','message':'Missing meta description for SEO.'})

# 3. lang attribute on html
if not re.search(r'<html[^>]*\blang=', html, re.I):
    add({'id':'missing-lang','impact':'critical','message':'Missing lang attribute on <html> element.'})

# 4. Skip link
if not re.search(r'class=["\']skip-link["\']', html):
    add({'id':'missing-skip-link','impact':'moderate','message':'No skip-link found for keyboard users.'})

# 5. Images missing alt or empty alt without aria-hidden
imgs = re.findall(r'<img\s+([^>]+)>', html, re.I)
for i,attrs in enumerate(imgs,1):
    if re.search(r'aria-hidden=["\']true["\']', attrs, re.I):
        continue
    m = re.search(r'alt=["\']([^"']*)["\']', attrs, re.I)
    if not m:
        add({'id':'img-missing-alt','impact':'serious','message':f'Image #{i} missing alt attribute.', 'html':attrs[:120]})
    else:
        alt = m.group(1).strip()
        if alt == '':
            add({'id':'img-empty-alt','impact':'moderate','message':f'Image #{i} has empty alt attribute but is not aria-hidden.', 'html':attrs[:120]})

# 6. Video captions/subtitles
if re.search(r'<video', html, re.I):
    if not re.search(r'<track\s+[^>]*kind=["\']captions["\']', html, re.I):
        add({'id':'video-missing-captions','impact':'serious','message':'Video element missing <track kind="captions"> for accessibility.'})

# 7. Audio transcripts
if re.search(r'<audio', html, re.I):
    # check for any visible transcripts text nearby (simple heuristic)
    if 'transcript' not in html.lower() and 'caption' not in html.lower():
        add({'id':'audio-missing-transcript','impact':'moderate','message':'Audio elements present but no transcript or captions found.'})

# 8. Heading structure & multiple H1s
h1s = re.findall(r'<h1[^>]*>(.*?)</h1>', html, re.I|re.S)
if len(h1s) > 1:
    add({'id':'multiple-h1','impact':'moderate','message':f'Multiple <h1> elements found ({len(h1s)}). Consider ensuring clear document structure or using sectioning landmarks.'})

# 9. Form controls without labels (buttons generally okay)
# 10. ARIA dialog checks
if re.search(r'id=["\']memoryModal["\']', html):
    if not re.search(r'role=["\']dialog["\']', html, re.I):
        add({'id':'modal-missing-role','impact':'serious','message':'Memory modal missing role="dialog".'})

# 11. Audio controls accessible name
if not re.search(r'id=["\']audioControls["\'].*aria-label', html, re.I|re.S):
    add({'id':'audio-controls-name','impact':'moderate','message':'Custom audio controls should have an accessible name (aria-label).'} )

# 12. Links with target blank should have rel noopener
for a in re.findall(r'<a\s+([^>]+)>', html, re.I):
    if re.search(r'target=["\']_blank["\']', a) and not re.search(r'rel=["\'][^"']*noopener', a):
        add({'id':'target-blank-noopener','impact':'moderate','message':'Link opens in new tab but missing rel="noopener".'})

# 13. Buttons with onclick but no accessible name
for b in re.findall(r'<button\s+([^>]+)>(.*?)</button>', html, re.I|re.S):
    attrs, inner = b
    innerText = re.sub(r'<[^>]+>', '', inner).strip()
    if innerText == '':
        # check aria-label
        if not re.search(r'aria-label=', attrs, re.I):
            add({'id':'button-no-name','impact':'serious','message':'A button found with no accessible name.'})

# prioritize issues
priority = {'critical':1,'serious':2,'moderate':3,'minor':4}
report['issues'].sort(key=lambda x: priority.get(x.get('impact','moderate'),3))

Path('tools/a11y-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print('WROTE tools/a11y-report.json')
