"""Run with python3 -B -m unittest discover -s tests -p 'import*_test.py'."""
from pathlib import Path
import json
import runpy
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
mod=runpy.run_path(str(ROOT/'scripts/import-content.py'))


class MigrationTests(unittest.TestCase):
    def test_markup_and_private_paths(self):
        self.assertEqual(mod['plain']('<p>Åpent</p><script>lukket</script><form><input>skjult</form><p>Velkommen!</p>'),'Åpent\n\nVelkommen!')
        for url in ('https://www.bykirken.no/%2e%2e/a','https://u:p@www.bykirken.no/taler/','https://example.com/x','https://www.bykirken.no/sti?token=abc'):
            self.assertFalse(mod['safe_path'](url,'kirke'))
        with tempfile.TemporaryDirectory() as tmp:
            bad=Path(tmp)/'bad.xml';bad.write_text('<!DOCTYPE rss><rss/>')
            with self.assertRaises(ValueError):mod['read_xml'](bad)

    def test_protected_parent_and_plugin(self):
        w=mod['WP']
        def page(i,parent,status):
            el=ET.Element('item')
            for k,v in [('post_id',i),('post_parent',parent),('status',status)]:ET.SubElement(el,w+k).text=v
            return el
        parent=page('1','0','publish');child=page('2','1','publish')
        by_id={'1':parent,'2':child}
        self.assertFalse(mod['protected'](child,by_id,set()))
        self.assertTrue(mod['protected'](child,by_id,{'1'}))
        parent.find(w+'status').text='private'
        self.assertTrue(mod['protected'](child,by_id,set()))
        self.assertTrue(mod['protected'](child,{},set()))

    def test_release_data_and_identity(self):
        public=json.loads((ROOT/'data/kirke.json').read_text())
        feed=json.loads((ROOT/'data/podcast.json').read_text())
        aliases=json.loads((ROOT/'data/audio-aliases.json').read_text())
        episodes={i['id']:i for i in public if i['kind']=='sermon'}
        self.assertEqual(len(episodes),sum(i['kind']=='sermon' for i in public))
        self.assertEqual(len(feed['items']),len({i['guid'] for i in feed['items']}))
        for i in feed['items']:
            a=aliases[episodes[i['id']]['audio']]
            self.assertEqual(a['length'],i['length'])
            self.assertGreater(a['length'],0)
            self.assertFalse(i['isPermaLink'])
        for i in episodes.values():
            if i.get('audio'):self.assertIn(i['audio'],aliases)
            else:self.assertIn('Lydopptaket er ikke tilgjengelig',i['body'])
        self.assertTrue(any(i['id'].startswith('kirke-sermon-') for i in episodes.values()))
        for site in ('kirke','skole'):
            rows=json.loads((ROOT/'data'/(site+'.json')).read_text())
            self.assertEqual(len(rows),len({r['path'] for r in rows}))
            for r in rows:
                self.assertEqual(r['site'],site)
                self.assertNotRegex(r['path'],r'(?i)/login/|/moterapport|/wp-admin')
                self.assertNotIn('<script',r['body'].lower())

    def test_archived_rss_corrections_and_missing_audio(self):
        catalog=json.loads((ROOT/'data/podcast-history.json').read_text())
        chosen={'7C7B187B-430F-4387-B171-9F1602841395','DB01BA40-8F3D-4D5E-B24E-F60A04E7D3AA','4D96A516-38BC-4E5F-B914-CAE45DE552C4'}
        entries=[ep for ep in catalog['records'] if ep['guid'] in chosen]
        self.assertEqual({ep['guid'] for ep in entries},chosen)
        published=json.loads((ROOT/'data/kirke.json').read_text())
        roman=[r for r in published if r['title'] in ('Romerbrevet VII - Sola Fide (Troen alene)','Romerbrevet VIII - Sola Fide (Troen alene)')]
        self.assertEqual(len(roman),2)
        self.assertEqual(len({r['audio'] for r in roman}),2)
        missing=[r for r in published if r['title']=='Vi har evangeliet']
        self.assertTrue(any(not r.get('audio') for r in missing))
        self.assertTrue(all('owner' not in ep and 'email' not in ep for ep in catalog['records']))

    def test_archive_group_is_bound_to_content(self):
        from import_review import dated_album, snapshot
        row={'file':'www/images/stories/media/200223-A.mp3','decision':'review','sha256':'aa',
             'sameBytes':[],'tags':{'artist':'Taler','title':'Tale','album':'Bykirken 2020','year':'2020'}}
        self.assertEqual(dated_album(row),'2020-02-23')
        row['sameBytes']=['copy.mp3']
        self.assertEqual(dated_album(row),'')
        first=snapshot([row]);row['sha256']='bb'
        self.assertNotEqual(first,snapshot([row]))

    def test_archive_decisions_require_sha_and_rights(self):
        row={'file':'www/images/stories/media/arkiv.mp3','bytes':3,'sha256':'x','decision':'review'}
        rule={'sha256':'y','decision':'episode','path':'/images/stories/media/arkiv.mp3','title':'Ny'}
        with self.assertRaises(ValueError):mod['apply_audio_decisions']([row],{row['file']:rule},[],{})
        rule['sha256']='x'
        with self.assertRaises(ValueError):mod['apply_audio_decisions']([row],{row['file']:rule},[],{})
        rule['rights']='Godkjent';episodes=[];aliases={}
        mod['apply_audio_decisions']([row],{row['file']:rule},episodes,aliases)
        self.assertEqual(episodes[0]['audio'],rule['path'])
        self.assertEqual(aliases[rule['path']]['sha256'],'x')


if __name__=='__main__': unittest.main()
