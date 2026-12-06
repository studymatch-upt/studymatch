import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation, GenerationSummary, ProjectDetail, User } from '../types'
import { ProjectDetailPage } from './ProjectDetailPage'

const teacher: User = { id: 1, name: 'Ana Teacher', email: 'ana@test', role: 'TEACHER' }
const student = (id: number, name: string): User => ({ id, name, email: `${id}@test`, role: 'STUDENT' })

const equalWeights = {
  PROGRAMMING: 1,
  MATHEMATICS_AND_LOGIC: 1,
  DATABASES: 1,
  DESIGN_AND_UX: 1,
  COMMUNICATION: 1,
  ORGANISATION_AND_LEADERSHIP: 1,
}

const project: ProjectDetail = {
  id: 1,
  name: 'Quality App',
  description: 'Sprint 3 project',
  teacher,
  createdAt: '2026-12-01T10:00:00Z',
  groups: [],
  competencyWeights: equalWeights,
  students: [10, 11, 12, 13, 14, 15, 16, 17].map((id) => student(id, `Student ${id}`)),
}

const newest: Generation = {
  id: 6,
  projectId: 1,
  generatedAt: '2026-12-06T16:30:00Z',
  groups: [
    {
      id: 21,
      number: 1,
      name: 'Group 1',
      members: [
        { id: 10, name: 'Carla Mendes', scores: { DATABASES: 82, PROGRAMMING: 59.3 } },
        { id: 11, name: 'Diogo Ferreira', scores: { PROGRAMMING: 75 } },
        { id: 12, name: 'Eva Costa', scores: {} },
        { id: 13, name: 'Rui Lopes', scores: { COMMUNICATION: 64 } },
      ],
      explanation: {
        competencyAverages: { DATABASES: 82, PROGRAMMING: 67.15, COMMUNICATION: 64 },
        groupScore: 61.4,
        overallScore: 60.7,
        difference: 0.7,
        strengths: { '10': 'DATABASES', '11': 'PROGRAMMING', '13': 'COMMUNICATION' },
        missingCompetencies: ['DESIGN_AND_UX'],
        studentsWithoutData: [12],
      },
    },
    {
      id: 22,
      number: 2,
      name: 'Group 2',
      members: [14, 15, 16, 17].map((id) => ({ id, name: `Student ${id}`, scores: { PROGRAMMING: 60 } })),
      explanation: {
        competencyAverages: { PROGRAMMING: 60 },
        groupScore: 60,
        overallScore: 60.7,
        difference: -0.7,
        strengths: {},
        missingCompetencies: [],
        studentsWithoutData: [],
      },
    },
  ],
}

const legacy: Generation = {
  id: 2,
  projectId: 1,
  generatedAt: '2026-11-01T09:00:00Z',
  groups: [
    {
      id: 3,
      number: 1,
      name: 'Group 1',
      members: [10, 11, 12, 13].map((id) => ({ id, name: `Student ${id}`, scores: {} })),
      explanation: null,
    },
  ],
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

let generations: GenerationSummary[]
let fetchMock: ReturnType<typeof vi.fn>

function calls(method: string, url: string) {
  return fetchMock.mock.calls.filter(([u, init]) => u === url && (init?.method ?? 'GET') === method)
}

beforeEach(() => {
  generations = []
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (url === '/api/projects/1' && method === 'GET') return json(project)
    if (url === '/api/projects/1/generations' && method === 'GET') return json(generations)
    if (url === '/api/projects/1/generations' && method === 'POST') {
      generations = [{ id: 6, generatedAt: newest.generatedAt, groupCount: 2 }, ...generations]
      return json(newest, 201)
    }
    if (url === '/api/projects/1/generations/6') return json(newest)
    if (url === '/api/projects/1/generations/2') return json(legacy)
    if (url === '/api/projects/1/weights' && method === 'PUT') return json(project)
    return json({ detail: `Unexpected ${method} ${url}` }, 500)
  })
  vi.stubGlobal('fetch', fetchMock)
})

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/projects/1']}>
      <Routes>
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProjectDetailPage', () => {
  it('shows the eligible students and an empty state before the first generation', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Quality App' })).toBeInTheDocument()
    expect(screen.getByText(/8 eligible students/)).toBeInTheDocument()
    expect(await screen.findByText(/No groups yet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate groups' })).toBeEnabled()
  })

  it('generates groups and explains them', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(/No groups yet/)

    await user.click(screen.getByRole('button', { name: 'Generate groups' }))

    const group1 = await screen.findByRole('article', { name: 'Group 1' })
    expect(calls('POST', '/api/projects/1/generations')).toHaveLength(1)
    expect(within(group1).getByText('Carla Mendes')).toBeInTheDocument()
    expect(within(group1).getByText('Databases 82')).toBeInTheDocument()
    expect(within(group1).getByText('no data · estimated')).toBeInTheDocument()
    expect(within(group1).getByText(/Group score/)).toHaveTextContent('Group score 61.4 (+0.7 vs average 60.7)')
    expect(within(group1).getByText(/No member scores 60\+ in/)).toHaveTextContent('Design & UX')
    expect(screen.getByRole('article', { name: 'Group 2' })).toHaveTextContent('-0.7 vs average 60.7')
    expect(screen.getByText(/2 groups · 8 students · sizes 4, 4/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate again' })).toBeInTheDocument()
  })

  it('shows why a roster cannot be split instead of creating groups', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/projects/1') return json(project)
      if (url === '/api/projects/1/generations' && init?.method === 'POST') {
        return json({ title: 'Request not allowed', detail: '7 students cannot be split into groups of 4 or 5 students' }, 422)
      }
      if (url === '/api/projects/1/generations') return json([])
      return json({}, 500)
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(/No groups yet/)

    await user.click(screen.getByRole('button', { name: 'Generate groups' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '7 students cannot be split into groups of 4 or 5 students',
    )
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate groups' })).toBeEnabled()
  })

  it('opens the latest generation and can switch to an older one', async () => {
    generations = [
      { id: 6, generatedAt: newest.generatedAt, groupCount: 2 },
      { id: 2, generatedAt: legacy.generatedAt, groupCount: 1 },
    ]
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('article', { name: 'Group 2' })).toBeInTheDocument()
    expect(calls('GET', '/api/projects/1/generations/2')).toHaveLength(0)

    await user.selectOptions(screen.getByLabelText('Generation'), '2')

    expect(await screen.findByText(/no explanation was stored/)).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Group 2' })).not.toBeInTheDocument()
  })

  it('saves the competency weights the teacher entered', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Quality App' })
    await user.click(screen.getByText('Competency weights'))

    for (const label of ['Programming', 'Mathematics & logic', 'Design & UX', 'Organisation & leadership']) {
      const input = screen.getByLabelText(label)
      await user.clear(input)
      await user.type(input, '0')
    }
    const databases = screen.getByLabelText('Databases')
    await user.clear(databases)
    await user.type(databases, '0.5')
    const communication = screen.getByLabelText('Communication')
    await user.clear(communication)
    await user.type(communication, '0.2')
    await user.click(screen.getByRole('button', { name: 'Save weights' }))

    await waitFor(() => expect(calls('PUT', '/api/projects/1/weights')).toHaveLength(1))
    expect(JSON.parse(calls('PUT', '/api/projects/1/weights')[0][1].body as string)).toEqual({
      competencyWeights: {
        PROGRAMMING: 0,
        MATHEMATICS_AND_LOGIC: 0,
        DATABASES: 0.5,
        DESIGN_AND_UX: 0,
        COMMUNICATION: 0.2,
        ORGANISATION_AND_LEADERSHIP: 0,
      },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Weights saved')
  })

  it('rejects weights that are all zero without calling the API', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Quality App' })
    await user.click(screen.getByText('Competency weights'))

    for (const input of screen.getAllByRole('spinbutton')) {
      await user.clear(input)
      await user.type(input, '0')
    }
    await user.click(screen.getByRole('button', { name: 'Save weights' }))

    expect(screen.getByRole('alert')).toHaveTextContent('At least one competency needs a weight above 0')
    expect(calls('PUT', '/api/projects/1/weights')).toHaveLength(0)
  })

  it('resets the weights to equal by sending null', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Quality App' })
    await user.click(screen.getByText('Competency weights'))

    await user.click(screen.getByRole('button', { name: 'Reset to equal weights' }))

    await waitFor(() => expect(calls('PUT', '/api/projects/1/weights')).toHaveLength(1))
    expect(JSON.parse(calls('PUT', '/api/projects/1/weights')[0][1].body as string)).toEqual({
      competencyWeights: null,
    })
  })
})
