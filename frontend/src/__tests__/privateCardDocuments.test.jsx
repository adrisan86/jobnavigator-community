// @vitest-environment jsdom
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ApplicationBoard from '../screens/ApplicationBoard'
import api, { accountChanged } from '../api'

vi.mock('../api', () => ({ default: { get: vi.fn() }, accountChanged: vi.fn() }))
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const letter='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const docs={resume_id:id,cover_letter_id:letter}
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear()})

async function card(documents){
  accountChanged.mockReturnValue(null)
  const pdf=new Blob(['%PDF-1.4 test fixture'],{type:'application/pdf'})
  api.get.mockImplementation(path=>Promise.resolve({data:path==='/jobs'?{jobs:[]}:
    path==='/persona/board'?{state:{backlog:{row:{company:'Example Co',title:'Integration Engineer',documents}}}}:pdf}))
  render(<MemoryRouter><ApplicationBoard rows={[]} loaded={true} companyOf={()=>''} /></MemoryRouter>)
  await screen.findByText('Integration Engineer')
  fireEvent.click(screen.getByText('Ver detalles'))
}

it('opens and downloads private documents using the authenticated API client',async()=>{
  await card(docs)
  const pdfWindow={closed:false,opener:{},location:{replace:vi.fn()},close:vi.fn()}
  vi.spyOn(window,'open').mockReturnValue(pdfWindow)
  const original=globalThis.URL
  vi.stubGlobal('URL',Object.assign(original,{createObjectURL:vi.fn(()=> 'blob:example'),revokeObjectURL:vi.fn()}))
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{})
  fireEvent.click(screen.getByRole('button',{name:'Abrir CV específico'}))
  await waitFor(()=>expect(pdfWindow.location.replace).toHaveBeenCalledWith('blob:example'))
  expect(pdfWindow.opener).toBeNull()
  expect(api.get).toHaveBeenCalledWith('/resumes/'+id+'/pdf',expect.objectContaining({responseType:'blob'}))
  await waitFor(()=>expect(screen.getByRole('button',{name:'Descargar Carta de presentación'}).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button',{name:'Descargar Carta de presentación'}))
  await waitFor(()=>expect(click).toHaveBeenCalledTimes(1))
  expect(click.mock.instances[0].download).toBe('Example_Co_Cover_Letter.pdf')
  expect(api.get).toHaveBeenCalledWith('/cover-letters/'+letter+'/pdf',expect.objectContaining({responseType:'blob'}))
})
it('never creates a document action from an untrusted ID or external URL', async()=>{
  await card({resume_id:'../../external',cover_letter_id:'https://example.test/a'})
  expect(screen.queryByRole('button',{name:/Abrir CV|Descargar Carta/})).toBeNull()
})
