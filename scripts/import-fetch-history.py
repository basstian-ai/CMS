#!/usr/bin/env python3
"""Fetch archived public RSS snapshots from Internet Archive into private workspace."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode, urlsplit
import subprocess
import tempfile
import time

dest=Path(__file__).resolve().parents[1]/'.private/migration/feed-history'
dest.mkdir(parents=True,exist_ok=True,mode=0o700)
def fetch(url):
    # Use the platform certificate store and leave compression as captured for CDX verification.
    with tempfile.TemporaryDirectory() as tmp:
        out=Path(tmp)/'response'
        for _ in range(4):
            parsed=urlsplit(url)
            if parsed.scheme!='https' or parsed.hostname!='web.archive.org' or parsed.username or parsed.password:
                raise ValueError('Ukjent arkivvert i omdirigering')
            result=subprocess.run(['curl','--silent','--show-error','--max-time','25','--max-filesize','8388608','--proto','=https','-o',str(out),'-w','%{http_code} %{redirect_url}',url],capture_output=True,check=False)
            status,_,location=result.stdout.decode().partition(' ')
            if result.returncode:raise OSError('Nettarkivet er midlertidig utilgjengelig')
            if status in ('301','302','307','308') and location:
                url=location
                continue
            if status!='200':raise OSError('HTTP '+status)
            return out.read_bytes()
    raise ValueError('For mange omdirigeringer')


def checksum(data):return base64.b32encode(hashlib.sha1(data).digest()).decode()

def store(row):
    ts,original,sha=row
    url=urlsplit(original)
    if not (len(ts)==14 and ts.isdigit() and url.hostname in ('bykirken.no','www.bykirken.no') and url.path=='/images/stories/media/bykirken.xml' and url.scheme in ('http','https') and not url.query):
        raise ValueError('Uventet adresse i CDX')
    target=dest/(ts+'.xml')
    for attempt in range(3):
        try:
            data=target.read_bytes() if target.is_file() and attempt==0 else fetch('https://web.archive.org/web/'+ts+'id_/'+original)
            inflated=gzip.decompress(data) if data[:2]==b'\x1f\x8b' else data
            if sha not in (checksum(data),checksum(inflated)):raise ValueError('Feil digest')
            if not target.is_file() or target.read_bytes()!=data:target.write_bytes(data)
            return True
        except (ValueError,OSError) as exc:
            reason=str(exc)
            if attempt<2:time.sleep(attempt+1)
    print('Utilgjengelig versjon',ts,reason,flush=True)
    return False

if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--refresh-index',action='store_true');opts=args.parse_args()
    index=dest/'cdx.json'
    if opts.refresh_index or not index.exists():
        index.write_bytes(fetch('https://web.archive.org/cdx/search/cdx?'+urlencode({'url':'www.bykirken.no/images/stories/media/bykirken.xml','output':'json','filter':'statuscode:200','collapse':'digest','fl':'timestamp,original,digest'})))
    rows=json.loads(index.read_text())[1:]
    with ThreadPoolExecutor(max_workers=3) as pool:count=sum(pool.map(store,rows))
    print(f'{count} av {len(rows)} versjoner kontrollert mot CDX.')
