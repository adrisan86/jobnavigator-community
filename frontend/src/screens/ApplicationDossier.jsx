import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { accountChanged } from '../api'
import { DossierDocuments } from './ApplicationDocuments'
import { posting } from './applicationBoardState'
import './application-dossier.css'

const BLOCK = /\[FICHA DE CANDIDATURA\]\s*([\s\S]*?)\[\/FICHA DE CANDIDATURA\]/i
export const dossierBlock = value => String(value ?? '').match(BLOCK)?.[1]?.trim() || ''
export const ordinaryNotes = value => typeof value === 'string' ? value.replace(BLOCK, '').trim() : value
export const dossierUrl = row => '/applications?' + new URLSearchParams({
  ficha: String(row.id), ...(row.kind === 'backlog' ? { tipo: 'pendiente' } :
    row.kind === 'jobs' ? { tipo: 'guardada' } : {}),
})
const text = {
 es:{back:'Volver al tablero',label:'Ficha de candidatura',loading:'Cargando ficha…',missing:'No se encontró esta candidatura.',error:'No se pudo cargar la ficha.',retry:'Reintentar',pending:'Todavía no hay un análisis para esta candidatura.',offer:'Ver oferta original',location:'Ubicación'},
 en:{back:'Back to board',label:'Application dossier',loading:'Loading dossier…',missing:'This application was not found.',error:'Could not load this dossier.',retry:'Try again',pending:'This application does not have a briefing yet.',offer:'View original posting',location:'Location'},
}
const itemId = /^[a-z0-9_-]{1,90}$/i
function own(container,id) { return container && Object.hasOwn(container,id) ? container[id] : null }
function rows(value) { return Array.isArray(value) ? value : value?.applications || value?.items || value?.data || [] }
export function dossierSections(value) {
 const out=[]
 for(const raw of value.split(/\r?\n/)){
   const line=raw.trim()
   if(!line)continue
   const heading=line.match(/^#{1,4}\s+(.+)$/)
     ||line.match(/^\*\*([^*]{2,65}):\*\*\s*(.*)$/)
     ||line.match(/^([\p{L}\p{M}\d][\p{L}\p{M}\d ,¿?()\/–—-]{1,65}):\s*(.*)$/u)
   if(heading){out.push({title:heading[1],lines:heading[2]?[heading[2]]:[]});continue}
   if(!out.length)out.push({title:'',lines:[]})
   out.at(-1).lines.push(line.replace(/^[-•]\s+/,''))
 }
 return out
}
export default function ApplicationDossier() {
 const [params]=useSearchParams(), id=params.get('ficha') || '', type=params.get('tipo') || ''
 const key=type+':'+id
 const [result,setResult]=useState(null), [attempt,setAttempt]=useState(0)
 let lang='es'
 try { if(localStorage.getItem('jobnavigator_board_language')==='en')lang='en' } catch {}
 const l=text[lang]
 useEffect(()=>{
   if(!itemId.test(id))return
   const ctrl=new AbortController(), options={signal:ctrl.signal}
   const run=async()=>{
     const kind=type==='pendiente'?'backlog':type==='guardada'?'jobs':'applications'
     const [{data:board}, source]=await Promise.all([
       api.get('/persona/board',options),
       kind==='jobs'?api.get('/jobs/'+encodeURIComponent(id),options):
         kind==='applications'?api.get('/applications',{...options,params:{limit:2000}}):null,
     ])
     if(ctrl.signal.aborted || accountChanged())return
     if(!board?.state || !Number.isInteger(board.revision))throw Error('Missing board revision')
     const meta=own(board.state[kind],id)
     let row=meta
     if(kind==='jobs'){
       const job=source.data
       row={...job,...meta,url:job?.link||job?.url}
     }else if(kind==='applications'){
       const app=rows(source.data).find(x=>String(x.id)===id)
       row=app
     }
     setResult({key,row,kind,board})
   }
   run().catch(error=>{
     if(!ctrl.signal.aborted)setResult({key,error:error?.response?.status===404?'missing':'error'})
   })
   return ()=>ctrl.abort()
 },[id,type,key,attempt])
 const valid=itemId.test(id), entry=valid&&result?.key===key?result:null, row=entry?.row
 const sections=row?dossierSections(dossierBlock(row.notes)):[]
 return <div className="jn-dossier" lang={lang}>
   <Link className="jn-dossier__back" to="/applications"><span aria-hidden="true">←</span> {l.back}</Link>
   {!valid || entry?.error==='missing' || (entry && !entry.error && !row)?<p role="status">{l.missing}</p>:
    entry?.error?<p role="alert">{l.error} <button type="button" onClick={()=>{setResult(null);setAttempt(v=>v+1)}}>{l.retry}</button></p>:
    !row?<p role="status">{l.loading}</p>:
    <article aria-labelledby="jn-dossier-title">
     <header className="jn-dossier__header">
      <p className="jn-dossier__eyebrow">{l.label}{(row.company || row.company_name) && <> · {row.company || row.company_name}</>}</p>
      <h1 id="jn-dossier-title">{row.title}</h1>
      {row.location&&<p className="jn-dossier__location">{l.location}: {row.location}</p>}
      {posting(row.url)&&<a className="jn-dossier__offer" href={posting(row.url)} target="_blank" rel="noopener noreferrer">{l.offer} <span aria-hidden="true">↗</span></a>}
     </header>
     <DossierDocuments key={key} row={row} kind={entry.kind} id={id} board={entry.board} lang={lang}
       onReload={()=>{setResult(null);setAttempt(v=>v+1)}} />
     {sections.length?<div className="jn-dossier__sections">{sections.map((s,i)=><section key={i}>
      {s.title&&<h2>{s.title}</h2>}
      {s.lines.map((line,j)=><p key={j}>{line}</p>)}
     </section>)}</div>:<p className="jn-dossier__empty">{l.pending}</p>}
    </article>}
 </div>
}
