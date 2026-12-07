import React from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FeatureWorkspace from '../screens/FeatureWorkspace'

afterEach(cleanup)

function show(path, area) {
  render(<MemoryRouter initialEntries={[path]}><FeatureWorkspace area={area}><form aria-label="Existing editor"><input defaultValue="unchanged" /></form></FeatureWorkspace></MemoryRouter>)
}

describe('feature workspace navigation', () => {
  it('keeps the existing editor and gives the scraper its original live destinations', () => {
    show('/searches', 'scraper')
    const nav = within(screen.getByRole('navigation', { name: 'Scraper de ofertas' }))
    expect(nav.getByRole('link', { name: 'Ofertas' }).getAttribute('href')).toBe('/feed')
    expect(nav.getByRole('link', { name: 'Búsquedas' }).getAttribute('aria-current')).toBe('page')
    expect(nav.getByRole('link', { name: 'Fuentes y empresas' }).getAttribute('href')).toBe('/companies')
    expect(nav.getByRole('link', { name: 'Historial' }).getAttribute('href')).toBe('/stats#runs')
    expect(nav.getByRole('link', { name: 'Ajustes de búsqueda' }).getAttribute('href')).toBe('/settings#scheduler')
    expect(screen.getByRole('textbox').value).toBe('unchanged')
  })
  it('opens the existing profile field without opening a LinkedIn session', () => {
    show('/persona', 'profile')
    const nav = within(screen.getByRole('navigation', { name: 'Perfil profesional' }))
    expect(nav.getByRole('link', { name: 'Editar enlace de LinkedIn' }).getAttribute('href')).toBe('/persona#linkedin-profile')
    expect(nav.getByRole('link', { name: 'Currículums' }).getAttribute('href')).toBe('/resumes')
    expect(nav.getByRole('link', { name: 'Cartas' }).getAttribute('href')).toBe('/cover-letters')
  })
  it('highlights the CV section even when editing an existing résumé', () => {
    show('/resumes/demo-id', 'profile')
    const nav = within(screen.getByRole('navigation', { name: 'Perfil profesional' }))
    expect(nav.getByRole('link', { name: 'Currículums' }).getAttribute('aria-current')).toBe('page')
    expect(nav.queryByRole('link', { name: 'Editar enlace de LinkedIn' })).toBe(null)
  })
})
