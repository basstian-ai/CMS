#!/usr/bin/env python3
"""Decode locally. No audio leaves the machine and no PCM files are written."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--decoder',default=shutil.which('ffmpeg'),help='Sti til ffmpeg')
parser.add_argument('--backup',type=Path,default=Path.home()/'Downloads/Bykirken-webhotell-2026-11-30')
parser.add_argument('--fresh',action='store_true',help='Kjør også tidligere godkjente sjekksummer på nytt')
parser.add_argument('--samples',action='store_true',help='Kontroller fem sekunder i starten og slutten')
args=parser.parse_args()
if not args.decoder:parser.error('Oppgi en lokal ffmpeg med --decoder.')
directory=root/'.private'/'migration'
inventory=json.loads((directory/'inventory.json').read_text())
rows={r['sha256']:r for r in inventory['audio'] if r['decision'] in ('feed','archived-feed','published-sermon','episode')}


def verify(r):
    source=(args.backup/r['file']).resolve()
    if args.backup.resolve() not in source.parents or source.stat().st_size!=r['bytes']:
        return {'sha256':r['sha256'],'ok':False,'error':'kildefil avviker'}
    clips=[([],[])] if not args.samples else [([],['-t','5']),(['-sseof','-5'],['-t','5'])]
    for before,after in clips:
        result=subprocess.run([args.decoder,'-nostdin','-v','error','-xerror','-threads','1',*before,
                               '-protocol_whitelist','file','-f','mp3','-i',str(source),*after,'-map','0:a:0','-f','null','-'],
                              stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,timeout=600)
        if result.returncode:
            return {'sha256':r['sha256'],'ok':False,'error':result.stderr.decode(errors='replace')[-500:]}
    return {'sha256':r['sha256'],'ok':True}


mode='samples' if args.samples else 'complete'
target=directory/('decode-'+mode+'.json')
previous=json.loads(target.read_text()) if target.exists() and not args.fresh else {}
verified={r['sha256'] for r in previous.get('files',[]) if r['ok']} if previous.get('mode')==mode else set()
outcomes=[{'sha256':h,'ok':True} for h in rows if h in verified]
with ThreadPoolExecutor(max_workers=4) as executor:
    outcomes.extend(executor.map(verify,[r for k,r in rows.items() if k not in verified]))
success=sum(r['ok'] for r in outcomes)
report={'mode':'samples' if args.samples else 'complete','success':success,'failed':len(outcomes)-success,'files':outcomes}
target=directory/('decode-'+report['mode']+'.json')
target.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');target.chmod(0o600)
print(f"{success} av {len(outcomes)} opptak bestod. Detaljer i {target.name}.")
raise SystemExit(0 if len(outcomes)==success and outcomes else 1)
