// Export only reviewed editorial artwork. Sharp strips private image metadata.
import {readFile, mkdir, rename} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backup = path.resolve(process.argv[2] ?? path.join(homedir(), 'Downloads/Bykirken-webhotell-2026-11-30'))
const manifest = JSON.parse(await readFile(new URL('./import-images.json',import.meta.url), 'utf8'))
for (const file of manifest) {
  const source = path.resolve(backup,file.source)
  const dest = path.resolve(root,file.target)
  if (!source.startsWith(backup+path.sep) || !dest.startsWith(path.join(root,'public')+path.sep)) throw Error('Ugyldig bildesti')
  const bytes = await readFile(source)
  if (createHash('sha256').update(bytes).digest('hex')!==file.sha256) throw Error('Endret kildebilde krever ny vurdering')
  await mkdir(path.dirname(dest), {recursive:true})
  const image = sharp(bytes).rotate().resize({width:1440,height:1440,fit:'inside',withoutEnlargement:true})
  const temp = dest+'.tmp'
  if (dest.endsWith('.jpg')) await image.jpeg({quality:91}).toFile(temp)
  else await image.webp({quality:84}).toFile(temp)
  await rename(temp,dest)
}
console.log(manifest.length+' bekreftede bildevarianter skrevet.')
