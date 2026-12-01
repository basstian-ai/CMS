"""Read the selected legacy WordPress tables without executing the dump."""
import re
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote

TOKEN = re.compile(r"('(?:[^'\\]|\\.)*'|NULL|-?\d+)([,\)])")


def table_rows(dump, table):
    prefix = 'INSERT INTO `wp_' + table + '` VALUES '
    with dump.open(encoding='utf-8', errors='strict') as stream:
        for line in stream:
            if not line.startswith(prefix): continue
            pos = len(prefix)
            while pos < len(line) and line[pos] == '(':
                fields = []
                pos += 1
                while True:
                    m = TOKEN.match(line, pos)
                    if not m:
                        raise ValueError('Ukjent SQL-format. Stans før konvertering.')
                    pos = m.end()
                    val = m[1]
                    if val.startswith("'"):
                        val = re.sub(r'\\(.)', lambda a: {'n':'\n','r':'\r','t':'\t','0':'\0'}.get(a[1],a[1]), val[1:-1])
                    fields.append(val)
                    if m[2] == ')': break
                yield fields
                if line[pos:pos+1] != ',':break
                pos += 1


def records(dump):
    posts = {}
    for row in table_rows(dump, 'posts'):
        if len(row)!=23:
            raise ValueError('Ukjent WordPress-postformat')
        posts[row[0]]={'title':row[5], 'date':row[3], 'body':row[4], 'status':row[7], 'protected':bool(row[10]),
                       'parent':row[17], 'guid':row[18], 'slug':row[11],'kind':row[20]}
    audio = defaultdict(set)
    for row in table_rows(dump,'postmeta'):
        if len(row)!=4: raise ValueError('Ukjent WordPress-metadataskjema')
        if row[2] != '_avia_elements_avia_options_incarantion': continue
        for m in re.finditer(r'https?://((?:www\.|test\.)?bykirken\.no/(?:images/stories/media|wp-content/uploads/2012/10)/[^"<>\r\n]{1,240}?\.mp3)',row[3],re.I):
            audio[row[1]].add(unquote(m[1]))
    return posts, audio


def import_sermons(dump, denied, inventory, public, aliases, plain):
    posts, sources = records(dump)
    files = {r['file']:r for r in inventory}
    main = defaultdict(list)
    for file in inventory:
        if file['file'].startswith('www/images/stories/media/'):
            main[file['sha256']].append(file)
    results = []
    for id_, post in posts.items():
        if post['kind'] != 'sermon':
            continue
        entry = {'id':id_, 'decision':'review'}
        results.append(entry)
        if id_ in denied or post['status']!='publish' or post['protected'] or post['parent']!='0':
            entry['decision']='restricted'
            continue
        hits = sources.get(id_, set())
        if len(hits)!=1: continue
        route = '/'+next(iter(hits)).split('/',1)[1]
        file=files.get('www'+route)
        if file is None: continue
        same=main[file['sha256']]
        if len(same)!=1 or not post['title']:continue
        target=same[0]
        audio=target['file'][3:]
        if audio in aliases: continue
        if not post['slug'] or '/' in post['slug'] or '?' in post['slug']:continue
        uid='kirke-sermon-'+id_
        description=plain(post['body']) or plain(post['title'])
        record={'id':uid,'site':'kirke','kind':'sermon','path':'/taler/'+post['slug'],'title':plain(post['title']),
                'body':description,'summary':description.replace('\n\n',' ')[:240],'audio':audio,
                'date':post['date'].replace(' ','T')+'Z'}
        if target['tags'].get('artist'):record['speaker']=target['tags']['artist']
        public.append(record)
        alias={'filename':Path(target['file']).name,'length':target['bytes'],'type':'audio/mpeg','sha256':target['sha256']}
        aliases[audio]=alias
        aliases[route]=alias
        file.update({'decision':'published-sermon','episode':uid})
        target.update({'decision':'published-sermon','episode':uid})
        entry['decision']='public'
    return results
