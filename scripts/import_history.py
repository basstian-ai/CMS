"""Reconcile captured public RSS records by exact path and original file size."""
import base64
from collections import defaultdict
from email.utils import parsedate_to_datetime
from datetime import timezone
import gzip
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, unquote
import xml.etree.ElementTree as ET


def project(directory, plain):
    index=json.loads((directory/'cdx.json').read_text())[1:]
    versions={}
    episodes={}
    for stamp,original,expected in sorted(index):
        path=directory/(stamp+'.xml')
        if not path.exists():continue
        data=path.read_bytes()
        inflated=gzip.decompress(data) if data.startswith(b'\x1f\x8b') else data
        if expected not in {base64.b32encode(hashlib.sha1(p).digest()).decode() for p in (data,inflated)}:
            continue
        if len(inflated)>8*1024*1024 or b'\0' in inflated or re.search(rb'<!\s*(?:DOCTYPE|ENTITY)',inflated,re.I):
            raise ValueError('Ugyldig arkivert XML')
        try:
            root=ET.fromstring(inflated)
        except ET.ParseError:
            continue
        channel=root.find('channel')
        if channel is None or 'bykirken' not in channel.findtext('title','').lower():continue
        versions[stamp]={'original':original,'cdxDigest':expected,'items':len(channel.findall('item'))}
        for item in channel.findall('item'):
            enc=item.find('enclosure')
            if enc is None:continue
            url=enc.get('url','')
            u=urlsplit(url)
            route=unquote(u.path)
            if u.hostname not in ('www.bykirken.no','bykirken.no') or not re.fullmatch(r'/images/stories/media/[^/\\?#]+\.mp3',route,re.I):
                raise ValueError('Ukjent lydvert eller sti i arkivert feed')
            node=item.find('guid');guid=node.text if node is not None and node.text else ''
            key=json.dumps([guid,url,enc.get('length')])
            old=episodes.get(key)
            ep={'guid':guid,'permalink':node.get('isPermaLink','true')=='true' if node is not None else None,
                'enclosure':url,'length':int(enc.get('length','0')),'pubDate':item.findtext('pubDate',''),
                'title':plain(item.findtext('title','')),'description':plain(item.findtext('description','')),
                'firstCapture':old['firstCapture'] if old else stamp,'lastCapture':stamp}
            episodes[key]=ep
    if not episodes:raise ValueError('Ingen verifiserte feedversjoner')
    return {'versions':versions,'records':sorted(episodes.values(),key=lambda e:(e['enclosure'],e['guid'],e['length']))}


def reconcile(history, inventory, episodes, aliases):
    files={r['file']:r for r in inventory}
    hashes={r['sha256']:r for r in inventory if r['file'].startswith('www/images/stories/media/')}
    outcomes=[]
    unavailable={}
    for ep in sorted(history['records'], key=lambda record:record['lastCapture'], reverse=True):
        route=unquote(urlsplit(ep['enclosure']).path)
        f=files.get('www'+route)
        match={'path':route,'guid':ep['guid'],'capture':ep['lastCapture']}
        outcomes.append(match)
        reason=''
        reviewed_bytes=False
        if ep['guid']=='7C7B187B-430F-4387-B171-9F1602841395':
            # The feed mistakenly assigned part VIII's URL to both episodes.
            # Original title, recording date, artist and the local part VII tag/filename agree.
            corrected=hashes.get('6e2027a2a22919f308c5ff78437756f42770a54082087d55124dfc6e807a5a7c')
            if f and f['sha256']=='79ce42b9f9fe7b573ed359680399f10989bae3fd2c17202a92289966c13d2911' and corrected:
                f=corrected
                match['historicalPath']=route
                route=corrected['file'][3:]
                match.update({'path':route,'correctedDuplicateEnclosure':True})
                reviewed_bytes=True
            else:
                reason='conflicting-enclosure'

        if not f:
            reason='missing-audio'
        elif not reviewed_bytes and f['bytes']!=ep['length']:
            # One reviewed replacement: same historic route, talk title/series, date and speaker.
            # The bytes differ; do not claim the present file reproduces the former enclosure length.
            if (ep['guid']=='228D6DA6-2E5E-4B81-B3CF-E89FD93A25A4'
                and f['sha256']=='793cd830f36cebe508cef79198e9c79624648d23336d2f7193fe970c7eab6e8f'):
                match['replacement']=True
                match['originalBytes']=ep['length']
                match['currentBytes']=f['bytes']
            else:
                reason='size-mismatch'
        if reason:
            match['decision']=reason
            unavailable.setdefault(ep['guid'] or route,ep)
            continue
        if f.get('episode'):
            match.update({'decision':'linked','episode':f['episode']});continue
        if not ep['title'] or not ep['pubDate']:
            match['decision']='missing-metadata';continue
        id_='archive-'+f['sha256'][:24]
        dt=parsedate_to_datetime(ep['pubDate'])
        if not dt.tzinfo:raise ValueError('Uklart tidspunkt i tidligere feed')
        record={'site':'kirke','kind':'sermon','id':id_,'path':'/taler/'+id_,'title':ep['title'],
                'body':ep['description'] or ep['title'],'summary':(ep['description'] or ep['title']).replace('\n\n',' ')[:240],
                'date':dt.astimezone(timezone.utc).isoformat().replace('+00:00','Z'),'audio':route}
        if f['tags'].get('artist'):record['speaker']=f['tags']['artist']
        episodes.append(record)
        aliases[route]={'filename':Path(f['file']).name,'length':f['bytes'],'type':'audio/mpeg','sha256':f['sha256']}
        f.update({'episode':id_,'decision':'archived-feed'})
        match.update({'decision':'linked','episode':id_})
    # Some historic enclosures contain a typo that was corrected without changing the GUID.
    # Resolve only where identity, title and declared byte count point to one verified file.
    conclusive=defaultdict(set)
    for ep in history['records']:
        path=unquote(urlsplit(ep['enclosure']).path)
        f=files.get('www'+path)
        if f and f.get('episode') and f['bytes']==ep['length'] and path in aliases and ep['guid']:
            conclusive[(ep['guid'],ep['title'],ep['length'])].add(path)
    original_by_guid_path={(e['guid'],unquote(urlsplit(e['enclosure']).path)):e for e in history['records']}
    for m in outcomes:
        if m['decision']!='missing-audio':continue
        old=original_by_guid_path[(m['guid'],m['path'])]
        candidates=conclusive.get((old['guid'],old['title'],old['length']),set())
        if len(candidates)==1 and m['path'] not in aliases:
            actual=next(iter(candidates))
            aliases[m['path']]=aliases[actual]
            m.update({'decision':'linked','historicalAlias':True,'episode':files['www'+actual]['episode']})
    available={m['guid'] for m in outcomes if m['decision']=='linked'}
    for identity,ep in unavailable.items():
        if identity in available:continue
        uid='archive-metadata-'+hashlib.sha256(identity.encode()).hexdigest()[:24]
        body='Lydopptaket er ikke tilgjengelig.'
        episodes.append({'site':'kirke','kind':'sermon','id':uid,'path':'/taler/'+uid,'title':ep['title'],
                         'date':parsedate_to_datetime(ep['pubDate']).astimezone(timezone.utc).isoformat().replace('+00:00','Z'),
                         'summary':body,'body':body+'\n\n'+(ep['description'] or ep['title'])})
    return outcomes
