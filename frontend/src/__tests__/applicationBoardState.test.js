import { describe,expect,it } from 'vitest'
import { days14,isArchived,moved,posting,restoreStage,rowsFor } from '../screens/applicationBoardState'
const apps=[{id:'p',status:'applied'},{id:'a',status:'interview'},{id:'d',status:'rejected'}]
describe('application board',()=>{
 it('starts from the native applications',()=>expect(rowsFor(apps,{}).map(r=>r.stage)).toEqual(['sent','first_interview','rejected']))
 it('archives without deleting and restores the former stage',()=>{
  const now=Date.parse('2026-12-04T16:30Z'), [first]=rowsFor(apps,{})
  const m=moved({},first,'first_meeting',now), [meeting]=rowsFor(apps,m)
  const c=moved(m,meeting,'cancelled',now), [r]=rowsFor(apps,c)
  expect(isArchived(r,now+days14-1)).toBe(false)
  expect(isArchived(r,now+days14)).toBe(true)
  expect(restoreStage(r)).toBe('first_meeting')
  expect(moved(c,r,restoreStage(r),now).applications.p.cancelled_at).toBeNull()
  expect(apps[0].status).toBe('applied')
 })
 it('does not make backlog items native applications',()=>expect(rowsFor([],{backlog:{b:{title:'Job',company:'Co'}}})[0].kind).toBe('backlog'))
 it('only links to HTTP(S) postings',()=>{expect(posting('javascript:alert(1)')).toBe('');expect(posting('https://user:pw@example.com')).toBe('');expect(posting('https://example.com')).toBe('https://example.com/')})
})

describe('saved Jobs and waiting',()=>{
 it('does not duplicate a saved job that has a native application or matching URL',async()=>{
  const {boardWithSaved}=await import('../screens/applicationBoardState')
  const rows=boardWithSaved([{id:'a',job_id:'j1',status:'applied',url:'https://example.com/role?utm_source=a'}],[],[
   {id:'j1',status:'saved',link:'https://example.com/other'},
   {id:'j2',status:'saved',link:'https://example.com/role?utm_campaign=x'},
   {id:'j3',status:'saved',link:'https://example.com/saved'},
   {id:'j4',status:'new',link:'https://example.com/new'},
  ],{})
  expect(rows.map(r=>[r.id,r.kind,r.stage])).toEqual([['j3','jobs','backlog']])
 })
 it('marks waiting without overwriting an application stage',async()=>{
  const {markedWaiting}=await import('../screens/applicationBoardState')
  const row={id:'a',kind:'applications',stage:'first_interview'}
  const waiting=markedWaiting({applications:{a:{stage:'first_interview'}}},row,true,0)
  expect(waiting.applications.a).toEqual({stage:'first_interview',waiting_since:'1970-01-01T00:00:00.000Z'})
  expect(markedWaiting(waiting,row,false).applications.a.waiting_since).toBeNull()
 })
})
