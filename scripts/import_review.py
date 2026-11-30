"""Local offline review of unresolved recordings."""
import hashlib
import json
from datetime import date
from pathlib import Path
import re


def dated_album(row):
    tags=row['tags']
    album=re.fullmatch(r'Bykirken ((?:19|20)\d\d)',tags.get('album',''))
    if not (album and row['file'].startswith('www/images/stories/media/') and tags.get('artist')
            and tags.get('title') and album[1]==tags.get('year') and not row['sameBytes']):
        return ''
    name=Path(row['file']).name
    parts=re.match(r'(\d{4})[\s_.-]+(\d\d)[\s_.-]+(\d\d)(?!\d)',name) or re.match(r'(\d\d)(\d\d)(\d\d)(?!\d)',name)
    if not parts:return ''
    year,month,day=parts.groups()
    try:
        d=date(int(year) if len(year)==4 else 2000+int(year),int(month),int(day))
        return d.isoformat() if str(d.year)==album[1] else ''
    except ValueError:
        return ''


def review_entries(audio):
    rows=[]
    for f in audio:
        if f['decision']!='review': continue
        tags=f['tags']
        rows.append({'file':f['file'],'sha256':f['sha256'],'title':tags.get('title',''),'speaker':tags.get('artist',''),
                     'album':tags.get('album',''),'date':dated_album(f)})
    return rows


def snapshot(rows):
    return hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()


def make_review(rows, backup, template, dest):
    data={'hash':snapshot(rows),'rows':[dict(r,local=(backup/r['file']).resolve().as_uri()) for r in rows]}
    safe=json.dumps(data,ensure_ascii=False).replace('<',r'\u003c').replace('&',r'\u0026')
    out=template.read_text().replace('<!--MANIFEST-->',safe)
    dest.write_text(out)
    dest.chmod(0o600)
