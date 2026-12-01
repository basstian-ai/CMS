#!/usr/bin/env python3
"""Offline, repeatable WXR and podcast migration. See docs/import.md."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
from html import unescape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET
from import_legacy import import_sermons
from import_history import project, reconcile
from import_review import make_review, review_entries, snapshot

ROOT = Path(__file__).resolve().parents[1]
WP = '{http://wordpress.org/export/1.2/}'
CONTENT = '{http://purl.org/rss/1.0/modules/content/}encoded'
ITUNES = '{http://www.itunes.com/dtds/podcast-1.0.dtd}'
SITES = {'kirke': 'bykirken.no', 'skole': 'bykirkenkulturskole.no'}
FEED_PATH = 'images/stories/media/bykirken.xml'
FIELDS = ('post_id', 'post_type', 'status', 'post_parent', 'post_date', 'post_modified')


def jsonbytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + '\n').encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data, private=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = jsonbytes(data)
    if path.is_file() and path.read_bytes() == raw:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        out.write(raw)
    os.chmod(out.name, 0o600 if private else 0o644)
    os.replace(out.name, path)


def read_xml(path, limit=64 * 1024 * 1024):
    if path.stat().st_size > limit:
        raise ValueError('XML overskrider størrelsesgrensen')
    data = path.read_bytes()
    # UTF-16/32 could conceal a declaration from a byte-level check.
    if b'\0' in data or re.search(rb'<!\s*(?:DOCTYPE|ENTITY)', data, re.I):
        raise ValueError('Bare UTF-8 XML uten entitetsdeklarasjoner er tillatt')
    return ET.fromstring(data)


def safe_path(url, site):
    try:
        u = urlsplit(url)
        if u.scheme not in ('http', 'https') or u.hostname not in (SITES[site], 'www.' + SITES[site]) or u.username or u.password or u.port or u.query or u.fragment:
            return ''
    except ValueError:
        return ''
    path = u.path.rstrip('/') or '/'
    decoded = unquote(path)
    if not path.startswith('/') or '//' in decoded or any(c in decoded for c in ('\\', '\0', '\n', '\r', '?', '#')) or any(p in ('.', '..') for p in decoded.split('/')):
        return ''
    return path


class PlainText(HTMLParser):
    """Extract visible text only. Links are output separately after explicit review."""
    blocks = {'p','div','br','h1','h2','h3','h4','h5','blockquote','ul','ol','li','tr','figure','section','hr'}
    invisible = {'script','style','iframe','noscript','template','form','svg','object','textarea','select'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = []

    def handle_starttag(self, tag, attrs):
        if self.skip:
            if tag in self.invisible:
                self.skip.append(tag)
        elif tag in self.invisible:
            self.skip.append(tag)
        elif tag in self.blocks:
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip[-1] == tag:
                self.skip.pop()
        elif tag in self.blocks:
            self.parts.append('\n')

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

    def value(self):
        raw = re.sub(r'\[/?[a-zA-Z_][^\]\n]*\]', '', ''.join(self.parts))
        return '\n\n'.join(s for l in raw.splitlines() if (s := ' '.join(l.split())))


def plain(html, strip_urls=True):
    parser = PlainText()
    parser.feed(html)
    parser.close()
    val = parser.value()
    if strip_urls:
        val = re.sub(r'https?://\S+', '', val, flags=re.I)
    return '\n\n'.join(p.strip() for p in val.split('\n\n') if p.strip())


def wx_signature(item):
    # Approval belongs to this content snapshot and cannot carry over to later edits.
    return digest(jsonbytes([item.findtext(x, '') for x in ['title','link',CONTENT,*(WP+k for k in FIELDS)]]))


def restricted_ids(dump):
    # Read just the relevant serialized WordPress option as text. Never execute SQL/PHP.
    pattern = re.compile(r"'pr_options'\s*,\s*'((?:\\.|[^'\\])*)'")
    matches = []
    with dump.open(encoding='utf-8', errors='replace') as f:
        for line in f:
            if "'pr_options'" in line:
                matches.extend(pattern.findall(line))
    if len(matches) != 1:
        raise ValueError('Forventet én lesbar Page Restrict-konfigurasjon')
    opt = matches[0].replace(r'\"', '"')
    if not re.search(r's:6:"method";s:8:"selected";', opt):
        raise ValueError('Ukjent tilgangsmodus. Kontroller lokalt før ny import.')
    denied = set()
    for key in ('pages', 'posts'):
        arr = re.search(r'"'+key+r'";a:(\d+):\{([^}]*)\}', opt)
        if not arr:
            raise ValueError('Ukjent format i Page Restrict')
        ids = re.findall(r'i:\d+;s:\d+:"(\d+)";', arr[2])
        if len(ids) != int(arr[1]):
            raise ValueError('Uleselig tilgangsliste')
        denied.update(ids)
    return denied


def protected(item, by_id, denied):
    visited = set()
    while item is not None:
        id_ = item.findtext(WP+'post_id')
        if id_ in denied or id_ in visited or item.findtext(WP+'status') != 'publish' or item.findtext(WP+'post_password'):
            return True
        visited.add(id_)
        parent = item.findtext(WP+'post_parent','0')
        if parent in ('0',''):
            return False
        item = by_id.get(parent)
    return True


def parse_wxr(path, site, approvals, cutoff, denied):
    items = read_xml(path).findall('channel/item')
    by_id = {i.findtext(WP+'post_id'):i for i in items}
    if len(items) != len(by_id):
        raise ValueError('Duplikat i WordPress-ID')
    public, inventory = [], []
    for item in items:
        fields = {k:item.findtext(WP+k, '') for k in FIELDS}
        source = fields['post_id']
        signature = wx_signature(item)
        entry = {'id':source, 'kind':fields['post_type'], 'status':fields['status'], 'checksum':signature,
                 'date':fields['post_date'][:10], 'path':safe_path(item.findtext('link',''),site)}
        decision = approvals.get(source)
        kind = fields['post_type']
        if kind not in ('page','post'):
            entry['decision'] = 'auxiliary'
        elif protected(item, by_id, denied):
            entry['decision'] = 'restricted'
        elif not decision:
            entry['decision'] = 'review' if kind == 'page' or max(fields['post_date'], fields['post_modified']) >= cutoff else 'historical'
        elif signature != decision['sha256'] or not entry['path'] or entry['path'] != decision['path']:
            raise ValueError(f'Utdatert godkjenning for {site} {source}. Ingen nye data skrevet.')
        else:
            body = decision.get('body', plain(item.findtext(CONTENT,'')))
            title = plain(decision.get('title') or item.findtext('title',''))
            if not title or not body:
                raise ValueError(f'Mangler tittel eller innhold for {site}:{source}')
            date = item.findtext(WP+'post_date_gmt','')
            record = {'id':f'{site}-wp-{source}','site':site,'kind':kind,'path':entry['path'],'title':title,
                      'summary':body.split('\n')[0][:240],'body':body}
            if date and date[:4] != '0000':
                record['date'] = date.replace(' ','T')+'Z'
            for field in ('links','image'):
                if decision.get(field):
                    record[field]=decision[field]
            public.append(record)
            entry['decision']='public'
        inventory.append(entry)
    if set(approvals) - set(by_id):
        raise ValueError(f'Manglende WordPress-ID i {site}')
    return public, inventory


def synchsafe(b):
    if len(b)!=4 or any(x > 127 for x in b):
        raise ValueError('Ugyldig ID3-størrelse')
    return sum(v << (7*(3-i)) for i,v in enumerate(b))


def read_tags(path):
    tags = {}
    with path.open('rb') as f:
        header=f.read(10)
        if len(header)!=10 or header[:3]!=b'ID3' or header[3] not in (3,4) or header[5]!=0:
            return tags
        data=f.read(min(synchsafe(header[6:]), 8*1024*1024))
    i=0
    names={b'TIT2':'title', b'TPE1':'artist',b'TALB':'album',b'TYER':'year',b'TDRC':'date'}
    while i+10<=len(data):
        frame=data[i:i+4]
        if not re.fullmatch(b'[A-Z0-9]{4}',frame): break
        size=synchsafe(data[i+4:i+8]) if header[3]==4 else int.from_bytes(data[i+4:i+8],'big')
        flags=data[i+8:i+10]
        i+=10
        if size<1 or i+size>len(data): break
        value=data[i:i+size]
        i+=size
        if frame in names and flags==b'\0\0' and value[0]<4:
            text=value[1:].decode(('latin1','utf-16','utf-16-be','utf-8')[value[0]],errors='replace')
            tags[names[frame]]=' '.join(text.replace('\0',' ').split())[:512]
    return tags


def filehash(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()


def audio_inventory(backup):
    rows=[]
    for f in sorted(backup.rglob('*')):
        if f.suffix.lower() != '.mp3' or f.is_symlink() or not f.is_file():
            continue
        try:
            tags=read_tags(f)
        except (UnicodeError,ValueError):
            tags={}
        rows.append({'file':f.relative_to(backup).as_posix(),'bytes':f.stat().st_size,'sha256':filehash(f),
                     'tags':tags,'decision':'review'})
    return rows


def parse_feed(path, inventory):
    channel = read_xml(path).find('channel')
    if channel is None:
        raise ValueError('RSS mangler kanal')
    meta={k:channel.findtext(k,'') for k in ('title','description','language','link')}
    for name,path_ in [('author',ITUNES+'author'),('explicit',ITUNES+'explicit')]:
        if channel.findtext(path_): meta[name]=channel.findtext(path_)
    category=channel.find(ITUNES+'category')
    if category is not None:
        meta['category']=category.get('text','')
        child=category.find(ITUNES+'category')
        if child is not None: meta['subcategory']=child.get('text','')
    image = channel.find(ITUNES+'image')
    if image is not None: meta['image']=image.get('href','')
    if channel.findtext('lastBuildDate'):meta['lastBuildDate']=channel.findtext('lastBuildDate')
    files={f['file']:f for f in inventory}
    guids, aliases, items, public=set(),{},{},[]
    for item in channel.findall('item'):
        node=item.find('enclosure');g=item.find('guid')
        if node is None or g is None or not g.text or not g.text.strip() or g.text in guids:
            raise ValueError('RSS mangler gyldig, unik GUID eller enclosure')
        url=node.get('url','');route=safe_path(url,'kirke')
        if not route.startswith('/images/stories/media/') or not re.fullmatch(r'[^/]+\.mp3',unquote(route).split('/media/',1)[-1],re.I):
            raise ValueError('Ukjent historisk lydadresse i RSS')
        local=files.get('www'+unquote(route));size=int(node.get('length','0'))
        if not local or not size or local['bytes']!=size or route in aliases:
            raise ValueError('Uavklart kildefil, lengde eller dobbelt enclosure i RSS')
        guid=g.text;guids.add(guid)
        id_='rss-'+digest(guid.encode())[:24]
        desc=plain(item.findtext('description',''))
        title=plain(item.findtext('title',''))
        date=item.findtext('pubDate','')
        parsed=parsedate_to_datetime(date)
        if not parsed.tzinfo:raise ValueError('RSS mangler tidssone')
        stamp=parsed.astimezone(timezone.utc).isoformat().replace('+00:00','Z')
        record={'id':id_,'guid':guid,'isPermaLink':g.get('isPermaLink','true').lower()=='true',
                'title':title,'description':desc,'pubDate':date,'enclosure':url,'length':size,
                'type':node.get('type','audio/mpeg'),'duration':item.findtext(ITUNES+'duration','')}
        if item.findtext('link'):record['link']=item.findtext('link')
        items[id_]=record
        aliases[route]={'filename':Path(local['file']).name,'length':size,'type':record['type'],'sha256':local['sha256']}
        local.update({'decision':'feed','episode':id_})
        ep={'id':id_,'site':'kirke','kind':'sermon','path':'/taler/'+id_,'audio':route,
            'title':title,'summary':desc.replace('\n\n',' ')[:240], 'body':desc or title,'date':stamp}
        # Use the credited speaker in the feed, not generic ID3 artist/album metadata.
        first=desc.split('\n')[0].split(',')[0].strip()
        if 3<len(first)<53 and len(first.split())<=6 and not re.search(r'[0-9:.!?]',first):
            ep['speaker']=first
        public.append(ep)
    return {'channel':meta,'items':list(items.values())},public,aliases


def apply_audio_decisions(inventory, decisions, public, aliases):
    by_file={r['file']:r for r in inventory}
    by_id={r['id']:r for r in public if r['kind']=='sermon'}
    for filename, rule in sorted(decisions.items()):
        f=by_file.get(filename)
        if not f or f['sha256']!=rule['sha256'] or f['decision']!='review':
            raise ValueError('Utdatert eller tvetydig arkivavgjørelse')
        action=rule['decision']
        if action in ('other','withhold'):
            f['decision']=action
            continue
        route=rule.get('path','')
        if not re.fullmatch(r'/images/stories/media/[^/?#\\]+\.mp3',route,re.I) or unquote(route).split('/')[-1] != Path(filename).name:
            raise ValueError('Historisk mediestrekning må verifiseres')
        if route in aliases:
            raise ValueError('Lydadressen er allerede i bruk')
        if action=='alias':
            target=by_id.get(rule.get('episode'))
            other=aliases.get(target.get('audio','')) if target else None
            if not other or other['sha256']!=f['sha256']: raise ValueError('Alias har forskjellig innhold')
            id_=target['id']
        elif action=='episode':
            if not rule.get('rights') or not rule.get('title'):
                raise ValueError('Mangler dokumentert rettighet eller tittel')
            id_='archive-'+f['sha256'][:24]
            if id_ in by_id:
                raise ValueError('Duplikat lydinnhold krever eksplisitt alias')
            body=rule.get('description') or rule['title']
            ep={'id':id_,'site':'kirke','kind':'sermon','path':'/taler/'+id_,
                'audio':route,'title':rule['title'],'body':body,'summary':body[:240]}
            if rule.get('speaker'): ep['speaker']=rule['speaker']
            if rule.get('date'):
                datetime.fromisoformat(rule['date'].replace('Z','+00:00'))
                ep['date']=rule['date']
            public.append(ep)
            by_id[id_]=ep
        else:
            raise ValueError('Ukjent arkivavgjørelse')
        aliases[route]={'filename':Path(filename).name,'length':f['bytes'],'type':'audio/mpeg','sha256':f['sha256']}
        f.update({'decision':action,'episode':id_})


def main():
    d=Path.home()/'Downloads'
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--church',type=Path,default=d/'bykirken.WordPress.2026-11-30.xml')
    p.add_argument('--school',type=Path,default=d/'bykirkenkulturskole.WordPress.2026-11-30-2.xml')
    p.add_argument('--church-db',type=Path,default=d/'bykirken_20261130_161927.sql',help='Lokal lesing av Page Restrict-reglene')
    p.add_argument('--backup',type=Path,default=d/'Bykirken-webhotell-2026-11-30')
    p.add_argument('--rebuild-history',action='store_true',help='Lag ny offentlig historikkindeks fra lokale CDX-verifiserte RSS-filer')
    p.add_argument('--trial',help='Isolert prøvekjøring med egen privat rapportmappe')
    p.add_argument('--review',type=Path,help='Supplerende lokale godkjenninger (WXRs eller lyd).')
    p.add_argument('--date-from',default='2024-01-01')
    p.add_argument('--apply',action='store_true',help='Skriv klarerte offentlige data. Standard er prøvekjøring.')
    args=p.parse_args()
    datetime.fromisoformat(args.date_from)
    approved=json.loads((ROOT/'scripts/import-approvals.json').read_text())
    custom=json.loads(args.review.read_text()) if args.review else {}
    public={}; wx={}
    for site,source in [('kirke',args.church),('skole',args.school)]:
        rules={**approved[site],**custom.get(site,{})}
        public[site],wx[site]=parse_wxr(source,site,rules,args.date_from, restricted_ids(args.church_db) if site=='kirke' else set())
    if args.trial and (args.apply or not re.fullmatch(r'[a-zA-Z0-9_-]{1,48}',args.trial)):
        p.error('--trial er et kort navn og kan bare brukes ved prøvekjøring')
    private=ROOT/'.private'/'migration'
    if args.trial: private=ROOT/'.private'/'migration-trials'/args.trial
    private.mkdir(parents=True,mode=0o700,exist_ok=True)
    audio=audio_inventory(args.backup)
    feed_path=args.backup/'www'/FEED_PATH
    podcast,episodes,aliases=parse_feed(feed_path,audio)
    legacy=import_sermons(args.church_db,restricted_ids(args.church_db),audio,episodes,aliases,plain)
    duplicates=defaultdict(list)
    for f in audio: duplicates[f['sha256']].append(f['file'])
    for f in audio:
        f['sameBytes']=[key for key in duplicates[f['sha256']] if key != f['file']]
    catalog=ROOT/'data'/'podcast-history.json'
    if args.rebuild_history:
        history=project(ROOT/'.private'/'migration'/'feed-history',plain)
        if catalog.exists() and set(json.loads(catalog.read_text())['versions'])-set(history['versions']):
            raise ValueError('Tidligere verifiserte kildeversjoner mangler i ny historikk')
    else:
        history=json.loads(catalog.read_text())
    historical_matches=reconcile(history,audio,episodes,aliases)
    published_hashes = {f['sha256']:f['episode'] for f in audio if f.get('episode')}
    for f in audio:
        if f['decision']=='review' and f['sha256'] in published_hashes:
            f.update({'decision':'identical-copy','episode':published_hashes[f['sha256']]})
    candidates=review_entries(audio)
    if custom.get('audio') and (custom.get('manifestHash') != snapshot(candidates) or not custom.get('actor')):
        raise ValueError('Lydavgjørelsen må ha rette kildeversjon og ansvarlig publisist')
    apply_audio_decisions(audio,custom.get('audio',{}),episodes,aliases)
    public['kirke'].extend(episodes)
    make_review(candidates,args.backup,ROOT/'scripts/import-review.html',private/'lydgjennomgang.html')
    report={'sourceHashes':{name:filehash(source) for name,source in [('church',args.church),('school',args.school),('rss',feed_path)]},
            'wordpress':{k:dict(Counter(i['decision'] for i in v)) for k,v in wx.items()},
            'audio':dict(Counter(i['decision'] for i in audio)),'files':len(audio),'uniqueAudioContents':len(duplicates),
            'publicCounts':{k:dict(Counter(i['kind'] for i in v)) for k,v in public.items()},
            'verifiedHistoricalSnapshots':len(history['versions']), 'historicalRssRecords':len(history['records']),
            'playableSermons':sum(1 for r in episodes if r.get('audio')), 'unavailableSermons':sum(1 for r in episodes if not r.get('audio')),
            'historicalRss':dict(Counter(i['decision'] for i in historical_matches)),'legacySermons':dict(Counter(i['decision'] for i in legacy)),'cutoff':args.date_from}
    files={'podcast':podcast,'audio-aliases':aliases,'podcast-history':history}
    for site,records in public.items():
        paths=[r['path'] for r in records]
        ids=[r['id'] for r in records]
        if len(set(paths))!=len(paths) or len(set(ids))!=len(ids):
            raise ValueError('Kollisjon mellom innhold eller adresser')
        files[site]=sorted(records,key=lambda r:r['id'])
    write(private/'inventory.json',{'wordpress':wx,'audio':audio,'legacySermons':legacy,'historicalRss':historical_matches},True)
    write(private/'report.json',report,True)
    if args.apply:
        for name,data in files.items(): write(ROOT/'data'/(name+'.json'),data)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    print('Offentlige filer oppdatert.' if args.apply else 'Prøvekjøring ferdig. Offentlige filer er uendret.')


if __name__ == '__main__':
    main()
