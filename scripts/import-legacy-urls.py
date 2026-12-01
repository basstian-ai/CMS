"""Build the public URL map from the reviewed exports and released artwork only."""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
WP = '{http://wordpress.org/export/1.2/}'
BRAND = {
    'kirke': {
        '/wp-content/uploads/2020/09/BYKIRKEN-utvendig.jpg': '/brand/bykirken.webp',
        '/wp-content/uploads/2023/03/cropped-logoSWBK-1-bykirken.png': '/brand/bykirken-logo.webp',
        '/wp-content/uploads/2011/12/cropped-logo_bk_web_v2-32x32.png': '/brand/bykirken-32x32.png',
        '/wp-content/uploads/2011/12/cropped-logo_bk_web_v2-180x180.png': '/brand/bykirken-180x180.png',
    },
    'skole': {
        '/wp-content/uploads/2017/01/cropped-8-1.jpg': '/brand/kulturskolen.webp',
        '/wp-content/uploads/2017/02/cropped-Logo-uten-bakgrunn-BK-.png.jpeg': '/brand/kulturskolen-logo.webp',
    },
}


def build(site, wxr):
    records = json.loads((ROOT / 'data' / (site + '.json')).read_text())
    ids = {}
    for row in records:
        key = re.fullmatch(site + r'-(?:wp|sermon)-(\d+)', row['id'])
        if key:
            if key[1] in ids:
                raise ValueError('Overlappende WordPress-ID')
            ids[key[1]] = (
                '/om-oss' if site == 'kirke' and row['path'] == '/contact'
                else row['path']
            )
    media = dict(BRAND[site])
    for entry in json.loads((ROOT / 'scripts/import-images.json').read_text()):
        prefix = 'www/kulturskole/' if site == 'skole' else 'www/'
        if not entry['source'].startswith(prefix + 'wp-content/uploads/'):
            continue
        if not entry['target'].startswith('public/'):
            continue
        media['/'+entry['source'].removeprefix(prefix)] = '/' + entry['target'].removeprefix('public/')
    for target in media.values():
        if not (ROOT / 'public' / target.lstrip('/')).is_file():
            raise ValueError('Manglende publisert bildefil: ' + target)
    aliases = dict(media)
    attachments = {}
    if b'<!DOCTYPE' in wxr.read_bytes().upper():
        raise ValueError('Ugyldig WXR')
    for item in ET.parse(wxr).findall('channel/item'):
        if item.findtext(WP+'post_type') != 'attachment' or item.findtext(WP+'post_password'):
            continue
        path = unquote(urlsplit(item.findtext(WP+'attachment_url','')).path)
        if path not in media:
            continue
        target = media[path]
        # Old thumbnails of the same released image can use the same new WebP.
        for meta in item.findall(WP+'postmeta'):
            if meta.findtext(WP+'meta_key') != '_wp_attachment_metadata':
                continue
            for variant in re.findall(r's:4:"file";s:\d+:"([^"/\\]+)"',meta.findtext(WP+'meta_value','')):
                if re.fullmatch(r'[\w.() -]+', variant):
                    aliases[str(Path(path).parent / variant)] = target
        parent = item.findtext(WP+'post_parent')
        if parent == '0' or parent in ids:
            attachments[item.findtext(WP+'post_id')] = target
    return {'posts':ids,'attachments':attachments,'files':aliases}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--church', type=Path,default=Path.home()/'Downloads/bykirken.WordPress.2026-11-30.xml')
    parser.add_argument('--school', type=Path,default=Path.home()/'Downloads/bykirkenkulturskole.WordPress.2026-11-30-2.xml')
    args = parser.parse_args()
    maps = {'kirke':build('kirke',args.church),'skole':build('skole',args.school)}
    (ROOT/'data/legacy-urls.json').write_text(json.dumps(maps,ensure_ascii=False,sort_keys=True,indent=2)+'\n')
    print('Publiserte ID-er og kjente mediestier:', [(site,len(m['posts']),len(m['files'])) for site,m in maps.items()])
