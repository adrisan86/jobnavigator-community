import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { accountChanged } from '../api'

const DOC_ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const DOCUMENTS=[
 {field:'resume_id', route:'resumes', label:{es:'CV específico',en:'Tailored CV'}, filename:'CV.pdf'},
 {field:'cover_letter_id', route:'cover-letters', label:{es:'Carta de presentación',en:'Cover letter'}, filename:'Cover_Letter.pdf'},
]
export function CardDocuments({ row, lang }){
 const [active,setActive]=useState(false),[error,setError]=useState('')
 const es=lang==='es', docs=row.documents
 const available=DOCUMENTS.filter(d=>isDocumentId(docs?.[d.field]))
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
    const safe=String(row.company||row.company_name||'').trim().replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,60)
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

const isDocumentId = id => typeof id === 'string' && DOC_ID.test(id)
export function matchesDocuments(docs, filter) {
  const cv = isDocumentId(docs?.resume_id)
  const letter = isDocumentId(docs?.cover_letter_id)
  if (filter === 'noCV') return !cv
  if (filter === 'noLetter') return !letter
  return filter !== 'both' || (cv && letter)
}

const labels = {
  es: {
    title: 'Documentos vinculados', edit: 'Editar vínculos', link: 'Vincular documentos',
    none: 'Sin vincular', save: 'Guardar vínculos', cancel: 'Cancelar', saving: 'Guardando…',
    loading: 'Buscando documentos en tu cuenta…', saved: 'Vínculos guardados.',
    unavailable: 'Documento no disponible', manage: 'Gestionar', retry: 'Recargar ficha',
    loadError: 'No se pudo consultar la lista de documentos.',
    saveError: 'No se pudo confirmar el cambio. Recarga la ficha antes de continuar.',
    conflict: 'El tablero ha cambiado. Recarga la ficha para revisar los últimos vínculos.',
    note: 'Elige documentos de tu cuenta. Desvincularlos conserva los originales. Guardar no envía la candidatura.',
  },
  en: {
    title: 'Linked documents', edit: 'Edit links', link: 'Link documents',
    none: 'Not linked', save: 'Save links', cancel: 'Cancel', saving: 'Saving…',
    loading: 'Looking up documents in your account…', saved: 'Links saved.',
    unavailable: 'Unavailable document', manage: 'Manage', retry: 'Reload dossier',
    loadError: 'Could not load the document list.',
    saveError: 'The change could not be confirmed. Reload the dossier before continuing.',
    conflict: 'The board has changed. Reload the dossier to review the latest links.',
    note: 'Choose documents from your account. Unlinking keeps the originals. Saving does not submit the application.',
  },
}

function documentIds(docs) {
  return Object.fromEntries(DOCUMENTS.map(({field}) => [field, isDocumentId(docs?.[field]) ? docs[field] : '']))
}

// Preserve the revision that was displayed. Fetching a new revision just before
// saving would silently overwrite changes from another tab.
export function DossierDocuments({row, kind, id, board, lang, onReload}) {
  const l = labels[lang]
  const [snapshot, setSnapshot] = useState(board)
  const [draft, setDraft] = useState(null)
  const [lists, setLists] = useState(null)
  const [status, setStatus] = useState('')
  const entry = snapshot?.state?.[kind]?.[id]
  const linked = documentIds(entry?.documents)
  const hasLinks = Object.values(linked).some(Boolean)
  const editing = draft !== null
  const changed = editing && DOCUMENTS.some(({field}) => draft[field] !== linked[field])
  const saving = status === 'saving'
  const failed = ['saveError', 'loadError', 'conflict'].includes(status)

  useEffect(() => {
    if (!editing || accountChanged()) return
    const ctrl = new AbortController()
    Promise.all(DOCUMENTS.map(async ({route, field}) => {
      const {data} = await api.get('/' + route, {signal: ctrl.signal})
      // Keep only identifiers and labels, never full document content.
      const items = data.filter(d => isDocumentId(d?.id)).map(d => ({
        id: d.id, name: [d.name, d.company, d.title].filter(Boolean).join(' · ') || d.id,
      }))
      const counts = new Map()
      for (const {name} of items) counts.set(name, (counts.get(name) || 0) + 1)
      for (const item of items) {
        if (counts.get(item.name) > 1) item.name += ' · ' + item.id.slice(-8)
      }
      return [field, items]
    })).then(entries => {
      if (!ctrl.signal.aborted && !accountChanged()) setLists(Object.fromEntries(entries))
    }).catch(() => {
      if (!ctrl.signal.aborted) setStatus('loadError')
    })
    return () => ctrl.abort()
  }, [editing])

  async function save(e) {
    e.preventDefault()
    if (accountChanged() || !changed || saving || failed || !lists) return
    const documents = {...entry?.documents}
    for (const {field} of DOCUMENTS) {
      if (draft[field] === linked[field]) continue
      if (!draft[field]) delete documents[field]
      else if (lists[field].some(d => d.id === draft[field])) documents[field] = draft[field]
      else return
    }
    const state = {...snapshot.state, [kind]: {...snapshot.state[kind], [id]: {...entry, documents}}}
    setStatus('saving')
    try {
      const {data} = await api.patch('/persona/board', {expected_revision: snapshot.revision, state})
      const confirmed = data?.state?.[kind]?.[id]?.documents
      if (accountChanged() || !Number.isInteger(data?.revision) || data.revision <= snapshot.revision || !confirmed ||
          DOCUMENTS.some(({field}) => (isDocumentId(confirmed[field]) ? confirmed[field] : '') !== draft[field])) {
        setStatus('saveError')
        return
      }
      setSnapshot(data)
      setDraft(null)
      setLists(null)
      setStatus('saved')
    } catch (error) {
      setStatus(error?.response?.status === 409 ? 'conflict' : 'saveError')
    }
  }

  return <section className="jn-documents" aria-labelledby="jn-documents-title">
    <h2 id="jn-documents-title">{l.title}</h2>
    {!editing ? <>
      <CardDocuments row={{...row, documents: linked}} lang={lang}/>
      <button type="button" onClick={() => {setStatus(''); setDraft(linked)}}>{hasLinks ? l.edit : l.link}</button>
    </> : <form onSubmit={save} aria-busy={saving}>
      <p>{l.note}</p>
      {!lists && !failed && <p role="status">{l.loading}</p>}
      {lists && <div className="jn-documents__fields">
        {DOCUMENTS.map(({field, label, route}) => <div key={field}>
          <label>
            {label[lang]}
            <select disabled={saving || failed} value={draft[field]}
              onChange={e => setDraft({...draft, [field]: e.target.value})}>
              <option value="">{l.none}</option>
              {linked[field] && !lists[field].some(d => d.id === linked[field]) &&
                <option disabled value={linked[field]}>{l.unavailable}</option>}
              {lists[field].map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          {!saving && <Link to={'/' + route}>{l.manage} · {label[lang]}</Link>}
        </div>)}
      </div>}
      {!failed && <div className="jn-documents__actions">
        <button type="submit" disabled={!lists || !changed || saving}>{saving ? l.saving : l.save}</button>
        <button type="button" disabled={saving} onClick={() => {setLists(null); setDraft(null); setStatus('')}}>{l.cancel}</button>
      </div>}
    </form>}
    {failed && <p role="alert">{l[status]} <button type="button" onClick={onReload}>{l.retry}</button></p>}
    {status === 'saved' && <p role="status">{l.saved}</p>}
  </section>
}
