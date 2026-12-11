import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ApplicationDossier from '../screens/ApplicationDossier'
import ApplicationBoard from '../screens/ApplicationBoard'
import api, { accountChanged } from '../api'

vi.mock('../api', () => ({default: {get: vi.fn(), patch: vi.fn()}, accountChanged: vi.fn()}))

const cv = '00000000-0000-4000-8000-000000000001'
const letter = '00000000-0000-4000-8000-000000000002'
const row = {id: 'abc', title: 'API developer', company: 'Example Co'}
const docs = {resume_id: cv, cover_letter_id: letter}
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  localStorage.clear()
})

function dossier(kind, documents) {
  const type = {backlog: 'pendiente', jobs: 'guardada', applications: ''}[kind]
  const state = {[kind]: {abc: {...row, documents, fit_stars: 5}, another: {title: 'Other'}}, extra: true}
  api.get.mockImplementation(async path => {
    const data = {
      '/persona/board': {state, revision: 6},
      '/jobs/abc': row,
      '/applications': {applications: [row]},
      '/resumes': [{id: cv, name: 'CV ES'}, {id: 'invalid', name: 'Invalid'}],
      '/cover-letters': [{id: letter, name: 'Letter ES'}],
    }[path]
    if (!data) throw Error(path)
    return {data}
  })
  api.patch.mockImplementation(async (_, body) => ({data: {state: body.state, revision: body.expected_revision + 1}}))
  render(<MemoryRouter initialEntries={['/applications?ficha=abc&tipo=' + type]}><ApplicationDossier/></MemoryRouter>)
  return state
}

async function linkDraft() {
  fireEvent.click(await screen.findByRole('button', {name: 'Vincular documentos'}))
  fireEvent.change(await screen.findByLabelText('CV específico'), {target: {value: cv}})
  fireEvent.change(screen.getByLabelText('Carta de presentación'), {target: {value: letter}})
}
const save = () => fireEvent.click(screen.getByRole('button', {name: 'Guardar vínculos'}))

it.each(['backlog', 'jobs', 'applications'])('links both documents to one %s row without replacing its other fields', async kind => {
  const state = dossier(kind, {custom: 'kept'})
  await screen.findByText(row.title)
  expect(api.get.mock.calls.some(([path]) => path === '/resumes')).toBe(false)
  await linkDraft()
  expect(screen.queryByText('Invalid')).toBeNull()
  save()
  await screen.findByText('Vínculos guardados.')
  expect(api.patch).toHaveBeenCalledWith('/persona/board', {
    expected_revision: 6,
    state: {...state, [kind]: {...state[kind], abc: {...state[kind].abc, documents: {custom: 'kept', ...docs}}}},
  })
  expect(screen.getByRole('button', {name: 'Descargar CV específico'})).toBeTruthy()
  expect(screen.getByRole('button', {name: 'Abrir Carta de presentación'})).toBeTruthy()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('removes just one link and reuses the confirmed revision for a second edit', async () => {
  dossier('backlog')
  await linkDraft()
  save()
  fireEvent.click(await screen.findByRole('button', {name: 'Editar vínculos'}))
  fireEvent.change(await screen.findByLabelText('Carta de presentación'), {target: {value: ''}})
  save()
  await screen.findByText('Vínculos guardados.')
  const [path, body] = api.patch.mock.calls[1]
  expect(path).toBe('/persona/board')
  expect(body.expected_revision).toBe(7)
  expect(body.state.backlog.abc.documents).toEqual({resume_id: cv})
  expect(screen.queryByRole('button', {name: 'Abrir Carta de presentación'})).toBeNull()
})

it('does not save after the browser account changed', async () => {
  dossier('backlog')
  await linkDraft()
  accountChanged.mockReturnValue({id: 'different'})
  save()
  expect(api.patch).not.toHaveBeenCalled()
})

it('requests a reload on a concurrent edit and never retries a write automatically', async () => {
  dossier('jobs')
  await linkDraft()
  api.patch.mockRejectedValueOnce({response: {status: 409}})
  save()
  expect((await screen.findByRole('alert')).textContent).toContain('El tablero ha cambiado')
  fireEvent.click(screen.getByRole('button', {name: 'Recargar ficha'}))
  await screen.findByRole('button', {name: 'Vincular documentos'})
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('requires a server-confirmed link before offering the PDF', async () => {
  dossier('applications')
  await linkDraft()
  api.patch.mockResolvedValueOnce({data: {state: {applications: {abc: {documents: {}}}}, revision: 7}})
  save()
  expect((await screen.findByRole('alert')).textContent).toContain('No se pudo confirmar')
  expect(screen.queryByRole('button', {name: 'Abrir CV específico'})).toBeNull()
})

it('combines the stars and document filters without fetching any PDFs', async () => {
  api.get.mockImplementation(async path => ({data: path === '/jobs' ? {jobs: []} : {state: {backlog: {
    a: {title: 'Full set', fit_stars: 4, documents: docs},
    b: {title: 'Only CV', fit_stars: 4, documents: {resume_id: cv}},
    c: {title: 'Only letter', fit_stars: 4, documents: {resume_id: 'invalid', cover_letter_id: letter}},
    d: {title: 'Different rating', fit_stars: 3, documents: docs},
  }}}}))
  render(<MemoryRouter><ApplicationBoard rows={[]} loaded={true} companyOf={() => ''}/></MemoryRouter>)
  await screen.findByText('Full set')
  fireEvent.click(screen.getByRole('button', {name: 'Filtros y opciones'}))
  fireEvent.change(screen.getByLabelText('Filtrar por estrellas'), {target: {value: '4'}})
  for (const [value, title] of [['noCV','Only letter'], ['noLetter','Only CV'], ['both','Full set']]) {
    fireEvent.change(screen.getByLabelText('Filtrar por documentos'), {target: {value}})
    expect(screen.getAllByRole('listitem').map(item => item.querySelector('strong').textContent)).toEqual([title])
  }
  fireEvent.click(screen.getByRole('button', {name: 'Quitar filtros del tablero'}))
  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  expect(api.get.mock.calls.map(([path]) => path).sort()).toEqual(['/jobs', '/persona/board'])
})
