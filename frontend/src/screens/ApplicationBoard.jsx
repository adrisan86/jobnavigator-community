import React, { useEffect, useRef, useState } from 'react'
import api, { accountChanged } from '../api'
import { Link } from 'react-router-dom'
import { dossierUrl, ordinaryNotes } from './ApplicationDossier'
import { isArchived, meta, moved, posting, restoreStage, boardWithSaved, markedWaiting, stages } from './applicationBoardState'
import './application-board.css'
const DOC_ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const DOCUMENTS=[
 {field:'resume_id', route:'resumes', label:{es:'CV específico',en:'Tailored CV'}, filename:'CV.pdf'},
 {field:'cover_letter_id', route:'cover-letters', label:{es:'Carta de presentación',en:'Cover letter'}, filename:'Cover_Letter.pdf'},
]
function CardDocuments({ row, lang }){
 const [active,setActive]=useState(false),[error,setError]=useState('')
 const es=lang==='es', docs=row.documents
 const available=DOCUMENTS.filter(d=>typeof docs?.[d.field]==='string'&&DOC_ID.test(docs[d.field]))
 async function retrieve(d,download){
  if(active||accountChanged())return
  // Open synchronously to avoid popup blockers; never give the PDF window an opener.
  const preview=download?null:window.open('about:blank','_blank')
  if(!download&&!preview){setError(es?'El navegador bloqueó la vista previa. Prueba Descargar.':'The preview was blocked. Try Download.');return}
  if(preview)preview.opener=null
  setActive(true);setError('')
  let href
  try{
   const response=await api.get('/'+d.route+'/'+docs[d.field]+'/pdf',{responseType:'blob',timeout:30000})
   if(accountChanged()||!(response.data instanceof Blob)||response.data.type.toLowerCase()!=='application/pdf')throw new Error('invalid_pdf')
   href=URL.createObjectURL(response.data)
   if(preview){if(!preview.closed)preview.location.replace(href)}
   else{
    const a=document.createElement('a');a.href=href
    const safe=String(row.company||'').trim().replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,60)
    a.download=[safe,d.filename].filter(Boolean).join('_');document.body.appendChild(a);a.click();a.remove()
   }
  }catch{
   if(preview&&!preview.closed)preview.close()
   setError(es?'No se pudo abrir el PDF. Vuelve a intentarlo.':'Could not open the PDF. Try again.')
  }finally{
   if(href){const url=href;window.setTimeout(()=>URL.revokeObjectURL(url),120000)}
   setActive(false)
  }
 }
 if(!available.length)return null
 return <section aria-label={es?'Documentos de la candidatura':'Application documents'}>
  {available.map(d=><div key={d.field} className="jn-board__card-actions">
   <strong>{d.label[lang]}</strong>
   <button type="button" disabled={active} onClick={()=>void retrieve(d,false)} aria-label={(es?'Abrir ':'Open ')+d.label[lang]}>{es?'Abrir PDF':'Open PDF'}</button>
   <button type="button" disabled={active} onClick={()=>void retrieve(d,true)} aria-label={(es?'Descargar ':'Download ')+d.label[lang]}>{es?'Descargar':'Download'}</button>
  </div>)}
  <span role="status">{active?(es?'Preparando PDF…':'Preparing PDF…'):error}</span>
 </section>
}
const LANG='jobnavigator_board_language'
const copy={
 es:{all:'Todas',pending:'Pendientes',waiting:'En espera',setWait:'Marcar en espera',clearWait:'Quitar de espera',jump:'Ir a etapa',savedJob:'Guardada · no enviada',details:'Ver detalles',full:'Abrir ficha completa',log:'Registrar envío',more:'Cargar más guardadas',jobsError:'No se pudieron cargar las ofertas guardadas.',date:'Fecha',source:'Origen',salary:'Salario publicado',next:'Próximo paso',notes:'Notas',cv:'CV utilizado',interviews:'Entrevistas',reply:'Última respuesta',st:['Pendientes','Enviadas','Primera reunión','Primera entrevista','Segunda entrevista','Rechazadas','Canceladas'],board:'Tablero',archive:'Archivo',lang:'Idioma',add:'Añadir a pendientes',title:'Puesto',company:'Empresa',url:'Enlace (opcional)',save:'Guardar',close:'Cancelar',restore:'Recuperar',empty:'Sin candidaturas',loading:'Cargando…',error:'No se pudo verificar el cambio. Recarga antes de reintentar.',readError:'No se pudo cargar el tablero.',retry:'Recargar',saved:'Guardado.',invalid:'Introduce puesto, empresa y un enlace HTTP(S) válido si añades uno.',move:'Mover',open:'Ver oferta',offer:'Oferta registrada',hint:'Arrastra las tarjetas o usa el menú. Moverlas no envía candidaturas.'},
 en:{all:'All',pending:'Backlog',waiting:'Waiting',setWait:'Mark waiting',clearWait:'Clear waiting',jump:'Jump to stage',savedJob:'Saved · not sent',details:'View details',full:'Open full details',log:'Log application',more:'Load more saved jobs',jobsError:'Saved jobs could not be loaded.',date:'Date',source:'Source',salary:'Published salary',next:'Next action',notes:'Notes',cv:'Résumé used',interviews:'Interviews',reply:'Last reply',st:['Backlog','Sent','First meeting','First interview','Second interview','Rejected','Cancelled'],board:'Board',archive:'Archive',lang:'Language',add:'Add to backlog',title:'Role',company:'Company',url:'Link (optional)',save:'Save',close:'Cancel',restore:'Restore',empty:'No applications',loading:'Loading…',error:'Could not verify the change. Reload before retrying.',readError:'Could not load the board.',retry:'Reload',saved:'Saved.',invalid:'Enter a role, company and a valid HTTP(S) link if adding one.',move:'Move',open:'View posting',offer:'Offer recorded',hint:'Drag cards or use the stage menu. Moves never send applications.'},
}
function initialLang() {
 try { const s=localStorage.getItem(LANG); if(Object.hasOwn(copy,s))return s } catch {}
 return 'es'
}
const newId=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('')
function Deadline({value,lang,now}){
 if(typeof value!=='string')return null
 const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(value)
 const instant=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)
 if(!dateOnly&&!instant)return null
 const date=new Date(value)
 if(!Number.isFinite(date.getTime()) || (dateOnly&&date.toISOString().slice(0,10)!==value))return null
 const tz='Europe/Madrid', locale=lang==='es'?'es-ES':'en-GB'
 const day=d=>d.toLocaleDateString('sv-SE',{timeZone:tz})
 const diff=(Date.parse(dateOnly?value:day(date))-Date.parse(day(new Date(now))))/86400000
 const past=instant?date.getTime()<now:diff<0
 const urgent=!past&&diff<=3
 const label=lang==='es'?(past?'Plazo vencido':'Cierra'):(past?'Deadline passed':'Closes')
 const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:dateOnly?'UTC':tz,...(instant?{hour:'2-digit',minute:'2-digit',timeZoneName:'short'}:{})})
 return <div style={{fontSize:12,lineHeight:1.35,marginTop:4,fontWeight:700,color:urgent?'var(--warn)':'var(--text-2)'}}>{label}: <time dateTime={value}>{format.format(date)}</time>{urgent&&diff===0?(lang==='es'?' · Hoy':' · Today'):null}</div>
}

export default function ApplicationBoard({orderByStars=false,rows,allRows=rows,query='',companies=[],companyOf,loaded,error,onRetry,onOpen,onOpenJob,onLog,busy}) {
 const [lang,setLang]=useState(initialLang), [data,setData]=useState(null), [draft,setDraft]=useState(null)
 const [more,setMore]=useState(false)
 const [starFilter,setStarFilter]=useState('all')
 const [archive,setArchive]=useState(false), [feedback,setFeedback]=useState(''), [pending,setPending]=useState(false)
 const [now,setNow]=useState(Date.now), [drop,setDrop]=useState(null)
 const seq=useRef(0), lock=useRef(false), drag=useRef(null), focus=useRef(null), selects=useRef(new Map())
 const [savedJobs,setSavedJobs]=useState([]),[savedTotal,setSavedTotal]=useState(null),[savedOffset,setSavedOffset]=useState(0),[savingFeed,setSavingFeed]=useState(false),[savedError,setSavedError]=useState(false),[triage,setTriage]=useState('all')
 const feedSeq=useRef(0), boardRef=useRef(null)
 const savedPage=async(reset=false)=>{
  const n=++feedSeq.current,offset=reset?0:savedOffset
  setSavedError(false);setSavingFeed(true)
  try {
   const {data:d}=await api.get('/jobs',{params:{status:'saved',brief:true,limit:200,offset}})
   if(feedSeq.current!==n)return
   const batch=Array.isArray(d?.jobs)?d.jobs:[]
   setSavedJobs(existing=>[...new Map([...(reset?[]:existing),...batch].map(j=>[String(j.id),j])).values()])
   setSavedOffset(offset+batch.length);setSavedTotal(typeof d?.total==='number'&&batch.length?d.total:offset+batch.length)
  }catch{if(feedSeq.current===n)setSavedError(true)}finally{if(feedSeq.current===n)setSavingFeed(false)}
 }
 useEffect(()=>{savedPage(true);return()=>{++feedSeq.current}},[])

 const l=copy[lang], name=id=>l.st[stages.indexOf(id)]
 const showStage=s=>{setArchive(false);requestAnimationFrame(()=>{const el=boardRef.current, col=el?.querySelector('[data-stage="'+s+'"]');if(col)el.scrollTo({left:el.scrollLeft+col.getBoundingClientRect().left-el.getBoundingClientRect().left-1,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
 const load=async()=>{const n=++seq.current; setFeedback(''); try { const r=await api.get('/persona/board'); if(seq.current===n)setData(meta(r.data?.state)) } catch {if(seq.current===n)setFeedback('readError')} }
 useEffect(()=>{load();const t=setInterval(()=>setNow(Date.now()),60000);return()=>{++seq.current;clearInterval(t)}},[])
 useEffect(()=>{if(!pending&&focus.current){const el=selects.current.get(focus.current);if(document.activeElement===document.body)el?.focus();focus.current=null}},[pending])
 const locked=pending||busy||feedback==='error'||feedback==='readError'
 async function persist(edit, verify) {
  if(lock.current||locked)return false
  lock.current=true; ++seq.current; setPending(true); setFeedback('')
  try {
   const {data:current}=await api.get('/persona/board')
   const next=edit(meta(current.state))
   const confirmed=(await api.patch('/persona/board',{expected_revision:current.revision,state:next})).data?.state
   if(!confirmed||!verify(confirmed))throw Error('board write not confirmed')
   setData(meta(confirmed));setFeedback('saved');setNow(Date.now());return true
  } catch {setFeedback('error');return false} finally {lock.current=false;setPending(false)}
 }
 async function move(r,s,keyboard=false){if(r.stage===s||locked||!allowed(r,s))return;if(keyboard)focus.current=r.key;await persist(b=>moved(b,r,s),b=>b[r.kind]?.[r.id]?.stage===s)}
 async function add(e){
  e.preventDefault();const title=draft.title.trim(),company=draft.company.trim(),raw=draft.url.trim(),url=raw?posting(raw):''
  if(!title||!company||(raw&&!url)){setFeedback('invalid');return}
  const id=newId();if(await persist(b=>({...b,backlog:{...b.backlog,[id]:{title,company,url,stage:'backlog'}}}),b=>b.backlog?.[id]?.title===title))setDraft(null)
 }
 const company=r=>r.kind==='applications'?companyOf(r):r.company
 const all=boardWithSaved(allRows,rows,savedJobs,data).filter(r=>r.kind==='applications'||((!companies.length||companies.includes(r.company))&&[r.title,r.company,r.location].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase())))
 const rating=r=>Number.isInteger(r.fit_stars)&&r.fit_stars>=1&&r.fit_stars<=5?r.fit_stars:0
 const filtered=starFilter==='all'?all:all.filter(r=>rating(r)===Number(starFilter))
 if(orderByStars)filtered.sort((a,b)=>rating(b)-rating(a))
 const old=filtered.filter(r=>isArchived(r,now)), live=filtered.filter(r=>!isArchived(r,now))
 const waiting=r=>!!r.waiting_since&&!['rejected','cancelled'].includes(r.stage)
 const active=live.filter(r=>triage==='waiting'?waiting(r):triage==='pending'?r.stage==='backlog':true)
 const allowed=(r,s)=>r.kind==='applications'||s==='backlog'||s==='cancelled'||r.stage===s
 const wait=r=>persist(b=>markedWaiting(b,r,!waiting(r)),b=>!!b[r.kind]?.[r.id]?.waiting_since===!waiting(r))
 const clear=()=>{drag.current=null;setDrop(null)}
 const cards=(list,inArchive)=>list.length?<ul className="jn-board__cards">{list.map(r=>
  <li key={r.key} className="jn-board__card" draggable={!inArchive&&!locked}
   onDragStart={e=>{if(locked||inArchive){e.preventDefault();return}drag.current=r;e.dataTransfer.setData('text/plain',r.key);e.dataTransfer.effectAllowed='move'}} onDragEnd={clear}>
   <div className="jn-fit-head">
   <span className="jn-native-code">{company(r) || (lang==='es'?'Candidatura':'Application')}</span>
   {Number.isInteger(r.fit_stars)&&r.fit_stars>=1&&r.fit_stars<=5&&<span className="jn-fit-stars" title={r.fit_reason||undefined} role="img" aria-label={(lang==='es'?'Encaje estimado: ':'Estimated fit: ')+r.fit_stars+'/5'}>{'★'.repeat(r.fit_stars)+'☆'.repeat(5-r.fit_stars)}</span>}
   </div>
   <strong className="jn-board__card-title">{r.title}</strong>
   {r.stage==='backlog'&&<Deadline value={r.application_deadline} lang={lang} now={now}/>}
   <div className="jn-board__card-meta">{[company(r),r.location,r.applied_at?.slice(0,10),r.status==='offer'?l.offer:'', r.kind!=='applications'?l.savedJob:'', waiting(r)?l.waiting:''].filter(Boolean).join(' · ')}</div>
   <div className="jn-board__card-actions">
    <Link className="jn-board__dossier-link" aria-label={(lang==='es'?'Abrir ficha: ':'Open dossier: ')+r.title} to={dossierUrl(r)}>{lang==='es'?'Abrir ficha':'Open dossier'}</Link>
    {posting(r.url)&&<a href={posting(r.url)} target="_blank" rel="noopener noreferrer">{l.open}</a>}
    {inArchive?<button type="button" disabled={locked} onClick={()=>void move(r,restoreStage(r))}>{l.restore}</button>:
    <label className="jn-board__move"><span>{l.move}</span><select value={r.stage} disabled={locked} aria-label={l.move+': '+r.title+', '+company(r)}
     ref={node=>{if(node)selects.current.set(r.key,node);else selects.current.delete(r.key)}} onChange={e=>void move(r,e.target.value,true)}>
     {stages.filter(s=>allowed(r,s)).map(s=><option key={s} value={s}>{name(s)}</option>)}
    </select></label>}
   </div>
   <details className="jn-board__details"><summary>{l.details}</summary><dl>
    {[[l.company,company(r)],[l.date,(r.applied_at||r.discovered_at||r.created_at)?.slice(0,10)],[l.source,r.source],[l.salary,[r.salary_min,r.salary_max].filter(v=>v!=null).join(' – ')],[l.next,[r.next_action,r.next_action_date?.slice(0,10)].filter(Boolean).join(' · ')],[l.notes,ordinaryNotes(r.notes)],[l.cv,r.cv_version_used],[l.reply,r.last_email_snippet],[lang==='es'?'Por qué encaja':'Fit notes',r.fit_reason],[l.interviews,(r.interviews||[]).map(i=>[i.what,i.when_at?new Date(i.when_at).toLocaleString(lang):null,i.status].filter(Boolean).join(' · ')).join(' / ')]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
   </dl><CardDocuments row={r} lang={lang}/><div className="jn-board__card-actions">
    {!inArchive&&!['rejected','cancelled'].includes(r.stage)&&<button type="button" disabled={locked} aria-pressed={waiting(r)} onClick={()=>void wait(r)}>{waiting(r)?l.clearWait:l.setWait}</button>}
    {r.kind==='jobs'&&onOpenJob&&<button type="button" onClick={()=>onOpenJob(r.id)}>{l.full}</button>}
    {r.kind==='applications'&&<button type="button" onClick={()=>onOpen(r.id)}>{l.full}</button>}
    {r.kind!=='applications'&&!inArchive&&onLog&&<button type="button" onClick={()=>onLog(r)}>{l.log}</button>}
   </div></details>
  </li>)}</ul>:<p className="jn-board__empty">{l.empty}</p>
 return <div className="jn-board" lang={lang} aria-busy={pending}>
  <div className="jn-board-options-bar"><button type="button" aria-expanded={more} aria-controls="jn-board-options" onClick={()=>setMore(x=>!x)}>{lang==='es'?'Opciones del tablero':'Board options'} <span aria-hidden="true">{more?'▴':'▾'}</span></button></div>
  <div className="jn-board__toolbar jn-board-options" id="jn-board-options" data-expanded={more}>
   <select aria-label={l.lang} value={lang} onChange={e=>{setLang(e.target.value);try{localStorage.setItem(LANG,e.target.value)}catch{}}}><option value="es">Español</option><option value="en">English</option></select>
   <select aria-label={lang==='es'?'Filtrar por estrellas':'Filter by stars'} value={starFilter} onChange={e=>setStarFilter(e.target.value)}>
    <option value="all">{lang==='es'?'Estrellas: todas':'Stars: all'}</option>
    {[5,4,3,2,1].map(n=><option key={n} value={n}>{n} {lang==='es'?(n===1?'estrella':'estrellas'):(n===1?'star':'stars')}</option>)}
    <option value="0">{lang==='es'?'Sin valorar':'Not rated'}</option>
   </select>
   <button type="button" aria-pressed={!archive} onClick={()=>{setArchive(false);setTriage('all')}}>{l.board}</button>
   <button type="button" aria-pressed={archive} onClick={()=>setArchive(true)}>{l.archive} ({old.length})</button>
   {!archive&&<><button type="button" aria-pressed={triage==='pending'} onClick={()=>setTriage(triage==='pending'?'all':'pending')}>{l.pending} ({live.filter(r=>r.stage==='backlog').length})</button>
    <button type="button" aria-pressed={triage==='waiting'} onClick={()=>setTriage(triage==='waiting'?'all':'waiting')}>{l.waiting} ({live.filter(waiting).length})</button>
    <select aria-label={l.jump} value="" onChange={e=>{setTriage('all');showStage(e.target.value)}}><option value="" disabled>{l.jump}</option>{stages.map(s=><option key={s} value={s}>{name(s)}</option>)}</select></>}
   {!archive&&loaded&&data&&!error&&!draft&&<button type="button" disabled={locked} onClick={()=>setDraft({title:'',company:'',url:''})}>{l.add}</button>}
  </div>
  {feedback||error?<p className="jn-board__message" role={feedback==='saved'?'status':'alert'}>{l[feedback||'readError']} {(error||feedback==='error'||feedback==='readError')&&<button type="button" onClick={()=>{onRetry();load()}}>{l.retry}</button>}</p>:null}
  {!loaded||!data?<p>{l.loading}</p>:<>
   {!archive&&<div className="jn-native-summary" aria-label={lang==='es'?'Resumen del tablero':'Board summary'}>{stages.map(s=><button key={s} type="button" data-stage={s} onClick={()=>{setTriage('all');showStage(s)}}><strong>{active.filter(r=>r.stage===s).length}</strong><span>{name(s)}</span></button>)}</div>}
   <p className="jn-board__hint">{l.hint}</p>
   {!archive&&draft&&<form className="jn-board__toolbar" onSubmit={add}>
    {['title','company','url'].map(k=><input key={k} type={k==='url'?'url':'text'} aria-label={l[k]} placeholder={l[k]} required={k!=='url'} value={draft[k]} maxLength={k==='url'?1000:160} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>)}
    <button type="submit" disabled={locked}>{l.save}</button><button type="button" disabled={pending} onClick={()=>setDraft(null)}>{l.close}</button>
   </form>}
   {!archive&&savedError&&<p role="alert" className="jn-board__message">{l.jobsError} <button type="button" onClick={()=>savedPage(!savedOffset)}>{l.retry}</button></p>}
   {!archive&&savedTotal!==null&&savedOffset<savedTotal&&<button type="button" disabled={savingFeed} onClick={()=>savedPage()}>{savingFeed?l.loading:l.more+" ("+savedOffset+"/"+savedTotal+")"}</button>}
   {archive?<section className="jn-board__column" aria-label={l.archive}>{cards(old,true)}</section>:
    <div ref={boardRef} className="jn-board__columns" tabIndex={0} aria-label={lang==='es'?'Candidaturas por estado':'Applications by stage'}>
     {stages.filter(s=>triage!=='pending'||s==='backlog').map(s=>{const list=active.filter(r=>r.stage===s);return <section key={s} aria-label={name(s)} data-stage={s} className={'jn-board__column'+(drop===s?' is-drop':'')}
      onDragOver={e=>{if(drag.current&&!locked&&drag.current.stage!==s&&allowed(drag.current,s)){e.preventDefault();e.dataTransfer.dropEffect='move';setDrop(s)}}}
      onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setDrop(null)}}
      onDrop={e=>{if(!drag.current)return;e.preventDefault();const r=drag.current;clear();void move(r,s)}}>
      <h2>{name(s)} <span>{list.length}</span></h2>{cards(list,false)}
     </section>})}
    </div>}
  </>}
 </div>
}
