import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import {
  fetchGeneration,
  fetchGenerations,
  fetchProject,
  generateGroups,
  updateWeights,
} from '../api/projects'
import { useApi } from '../api/useApi'
import { GenerationView } from '../components/GenerationView'
import { WeightsEditor } from '../components/WeightsEditor'
import { competencyLabel, weightedCompetencies } from '../competencies'
import type { CompetencyMap } from '../types'

export function ProjectDetailPage() {
  const { id } = useParams()
  const projectId = Number(id)
  const validId = Number.isInteger(projectId) && projectId > 0

  // Bumping a version reloads that piece of data (useApi reloads when its key changes).
  const [projectVersion, setProjectVersion] = useState(0)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string>()
  const [notice, setNotice] = useState<string>()

  const project = useApi(() => fetchProject(projectId), validId ? `${projectId}:${projectVersion}` : null)
  const history = useApi(
    () => fetchGenerations(projectId),
    validId ? `${projectId}:${historyVersion}` : null,
  )
  // Show the generation the user picked, otherwise the newest one.
  const shownId = selectedId ?? history.data?.[0]?.id ?? null
  const generation = useApi(
    () => fetchGeneration(projectId, shownId as number),
    shownId !== null ? `${projectId}:${shownId}` : null,
  )

  if (!validId) return <p className="error">Invalid project id.</p>
  if (project.loading) return <p>Loading…</p>
  if (project.error) {
    return (
      <p role="alert" className="error">
        {project.error.message}
      </p>
    )
  }
  if (!project.data) return null
  const p = project.data

  async function handleGenerate() {
    setGenerating(true)
    setGenerateError(undefined)
    setNotice(undefined)
    try {
      const created = await generateGroups(projectId)
      setSelectedId(created.id)
      setHistoryVersion((v) => v + 1)
    } catch (err) {
      setGenerateError(err instanceof ApiError ? err.message : 'Could not generate the groups. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  async function saveWeights(weights: CompetencyMap | null) {
    await updateWeights(projectId, weights)
    setProjectVersion((v) => v + 1)
    setNotice(
      history.data && history.data.length > 0
        ? 'Weights saved. Generate again to form groups with them; earlier generations keep their own result.'
        : 'Weights saved.',
    )
  }

  const generations = history.data ?? []
  const important = weightedCompetencies(p.competencyWeights)

  return (
    <section>
      <Link to="/projects" className="back">
        ← All projects
      </Link>
      <div className="page-header">
        <h1>{p.name}</h1>
      </div>
      {p.description && <p className="description">{p.description}</p>}
      <p className="muted">
        {p.students.length} eligible students · created {new Date(p.createdAt).toLocaleDateString()}
      </p>

      <details className="panel">
        <summary>Eligible students ({p.students.length})</summary>
        <ul className="student-list">
          {p.students.map((s) => (
            <li key={s.id}>{s.name}</li>
          ))}
        </ul>
      </details>

      <details className="panel">
        <summary>
          Competency weights{' '}
          <span className="muted">
            ({important.length === 6 ? 'all equal' : important.map(competencyLabel).join(', ')})
          </span>
        </summary>
        <WeightsEditor
          key={JSON.stringify(p.competencyWeights)}
          weights={p.competencyWeights}
          onSave={(weights) => saveWeights(weights)}
          onReset={() => saveWeights(null)}
        />
      </details>

      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}

      <div className="page-header groups-header">
        <h2>Groups</h2>
        <button type="button" className="button primary" onClick={handleGenerate} disabled={generating}>
          {generating ? 'Generating…' : generations.length > 0 ? 'Generate again' : 'Generate groups'}
        </button>
      </div>
      <p className="hint">
        Students are ranked by their weighted competency score and dealt into groups of 4 or 5 so
        every group gets stronger and weaker students.
      </p>
      {generateError && (
        <p role="alert" className="error">
          {generateError}
        </p>
      )}

      {history.error && (
        <p role="alert" className="error">
          {history.error.message}
        </p>
      )}
      {history.data && generations.length === 0 && (
        <p className="empty">No groups yet. Generate them to see who works with whom.</p>
      )}

      {generations.length > 1 && (
        <label className="history">
          <span>Generation</span>
          <select value={shownId ?? ''} onChange={(e) => setSelectedId(Number(e.target.value))}>
            {generations.map((g, index) => (
              <option key={g.id} value={g.id}>
                #{generations.length - index} · {new Date(g.generatedAt).toLocaleString()} · {g.groupCount} groups
                {index === 0 ? ' (latest)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {generation.loading && <p>Loading groups…</p>}
      {generation.error && (
        <p role="alert" className="error">
          {generation.error.message}
        </p>
      )}
      {generation.data && <GenerationView generation={generation.data} />}
    </section>
  )
}
