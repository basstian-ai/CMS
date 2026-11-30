import { parseCalendar } from './calendar-parser'
import snapshot from '../data/calendar.json'
import {redis,redisConfig,key} from './redis'
import type {ContentItem} from './types'
type Calendar = {checkedAt:string,items:ContentItem[]}
export async function readCalendar():Promise<Calendar>{
  if(!redisConfig() || process.env.BK_READONLY_PREVIEW==='1')return snapshot as Calendar
  const stored=await redis<string|null>('GET',key('calendar'))
  return stored ? JSON.parse(stored) : snapshot as Calendar
}
export async function syncCalendar(){
  const url=new URL(process.env.GOOGLE_CALENDAR_ICS_URL || '')
  if(url.origin!=='https://calendar.google.com' || !url.pathname.startsWith('/calendar/ical/') || url.username || url.password)throw new Error('Ugyldig Google-kalender')
  const started=new Date()
  const reply=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(!reply.ok || !reply.body)throw new Error('Kalender utilgjengelig')
  const reader=reply.body.getReader(), chunks:Uint8Array[]=[]
  let total=0
  while(true){
    const {done,value}=await reader.read()
    if(done)break
    total+=value.length
    if(total>8_000_000){await reader.cancel();throw new Error('For stor kalender')}
    chunks.push(value)
  }
  const items=parseCalendar(Buffer.concat(chunks).toString('utf8'),started)
  const script=`local old=redis.call('GET',KEYS[1])
  local previous=tonumber(ARGV[3])
  if old then local d=cjson.decode(old)
    if d.checkedAt >= ARGV[1] then return 0 end
    previous=#d.items
  end
  if tonumber(ARGV[4])==0 or (previous>8 and tonumber(ARGV[4])<previous*0.5) then return -1 end
  redis.call('SET',KEYS[1],ARGV[2])
  return 1`
  const outcome=await redis<number>('EVAL',script,1,key('calendar'),started.toISOString(),JSON.stringify({checkedAt:started.toISOString(),items}),snapshot.items.length,items.length)
  if(outcome<0) throw new Error('Uventet bortfall av kalenderhendelser')
  return {count:items.length,updated:outcome===1}
}
