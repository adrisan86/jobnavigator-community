export const stages = ['backlog','sent','first_meeting','first_interview','second_interview','rejected','cancelled']
export const days14 = 14 * 86400000
const native = { applied:'sent', interview:'first_interview', offer:'second_interview', rejected:'rejected' }
const record = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}
export const meta = x => ({ ...record(x), applications:{ ...record(x?.applications) }, backlog:{ ...record(x?.backlog) }, jobs:{ ...record(x?.jobs) } })
export function rowsFor(applications, value) {
 const b = meta(value)
 return [
  ...applications.map(a => ({...a,...record(b.applications[a.id]),id:String(a.id),kind:'applications',key:'a:'+a.id,
   stage:stages.includes(b.applications[a.id]?.stage) ? b.applications[a.id].stage : native[a.status] || 'sent'})),
  ...Object.entries(b.backlog).map(([id,a]) => ({...a,id,kind:'backlog',key:'b:'+id,stage:a?.stage==='cancelled'?'cancelled':'backlog'}))
 ]
}
export const isArchived = (r, now=Date.now()) => r.stage === 'cancelled' && now - Date.parse(r.cancelled_at || '') >= days14
export const restoreStage = r => r.kind !== 'applications' ? 'backlog' : stages.includes(r.previous_stage) && r.previous_stage !== 'cancelled' ? r.previous_stage : native[r.status] || (r.kind === 'backlog' ? 'backlog' : 'sent')
export function moved(value, r, stage, now=Date.now()) {
 const b=meta(value)
 if (!stages.includes(stage) || stage === r.stage || (r.kind === 'backlog' && !Object.hasOwn(b.backlog,r.id))) return b
 b[r.kind][r.id]={...b[r.kind][r.id],stage,previous_stage:stage==='cancelled'?r.stage:null,cancelled_at:stage==='cancelled'?new Date(now).toISOString():null}
 return b
}
export function posting(s) { try { const u=new URL(s); return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:'' } catch { return '' } }
export function postingKey(s) {
 const href=posting(s)
 if (!href) return ''
 const url=new URL(href)
 url.hash=''
 for(const k of [...url.searchParams.keys()]) if(/^utm_/i.test(k)||/^(trackingId|refId|trk|eBP)$/i.test(k)) url.searchParams.delete(k)
 url.searchParams.sort()
 url.pathname=url.pathname.replace(/\/+$/, '')||'/'
 return url.href
}
export function boardWithSaved(apps, filteredApps, saved, value) {
 const b=meta(value)
 const appIds=new Set(apps.filter(a=>a.job_id!=null).map(a=>String(a.job_id)))
 const appLinks=new Set(apps.map(a=>postingKey(a.url)).filter(Boolean))
 const rows=rowsFor(filteredApps,b).filter(r=>r.kind!=='backlog'||!appLinks.has(postingKey(r.url)))
 const manualLinks=new Set(rows.filter(r=>r.kind==='backlog').map(r=>postingKey(r.url)).filter(Boolean))
 return [...rows, ...saved.filter(j=>j.id!=null&&j.status==='saved'&&!appIds.has(String(j.id))&&!appLinks.has(postingKey(j.link))&&!manualLinks.has(postingKey(j.link))).map(j=>{
  const id=String(j.id), x=record(b.jobs[id])
  return {...j,...x,id,key:'j:'+id,kind:'jobs',url:j.link||j.url,
   stage:x.stage==='cancelled'?'cancelled':'backlog'}
 })]
}
export function markedWaiting(value,row,waiting,now=Date.now()) {
 const b=meta(value)
 if(!Object.hasOwn(b,row.kind))return b
 b[row.kind][row.id]={...b[row.kind][row.id],waiting_since:waiting?new Date(now).toISOString():null}
 return b
}
