import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/client'
import { createProject } from '../api/projects'
import { useApi } from '../api/useApi'
import { fetchUsersByRole } from '../api/users'
import { useCurrentTeacher } from '../context/currentTeacher'

type FieldErrors = Partial<Record<'name' | 'studentIds', string>>

export function CreateProjectPage() {
  const navigate = useNavigate()
  const ids = useId()
  const { currentTeacher } = useCurrentTeacher()
  const { data: students = [], loading, error: loadError } = useApi(
    () => fetchUsersByRole('STUDENT'),
    'students',
  )

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  const allSelected = students.length > 0 && selected.size === students.length

  function toggleStudent(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(students.map((s) => s.id)))
  }

  function validate(): FieldErrors {
    const errors: FieldErrors = {}
    if (!name.trim()) errors.name = 'Name is required'
    if (selected.size === 0) errors.studentIds = 'Select at least one student'
    return errors
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitError(undefined)
    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0 || !currentTeacher) return

    setSubmitting(true)
    try {
      const studentIds = students.filter((s) => selected.has(s.id)).map((s) => s.id)
      const project = await createProject({
        name: name.trim(),
        description: description.trim(),
        teacherId: currentTeacher.id,
        studentIds,
      })
      navigate(`/projects/${project.id}`)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors)
        setSubmitError(err.message)
      } else {
        setSubmitError('Something went wrong. Please try again.')
      }
      setSubmitting(false)
    }
  }

  return (
    <section>
      <div className="page-header">
        <h1>New project</h1>
        <Link to="/projects">Cancel</Link>
      </div>

      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={`${ids}-name`}>Project name</label>
          <input
            id={`${ids}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? `${ids}-name-error` : undefined}
          />
          {fieldErrors.name && (
            <small id={`${ids}-name-error`} className="error">
              {fieldErrors.name}
            </small>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${ids}-description`}>Description (optional)</label>
          <textarea
            id={`${ids}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={3}
          />
        </div>

        <fieldset className="field">
          <legend>
            Students <span className="muted">({selected.size} selected)</span>
          </legend>
          <small className="hint">
            Groups of 4 or 5 are formed on the project page after it is created. A roster of 1–3, 6, 7
            or 11 students can't be split that way.
          </small>
          {loading && <p>Loading students…</p>}
          {loadError && (
            <p role="alert" className="error">
              {loadError.message}
            </p>
          )}
          {students.length > 0 && (
            <>
              <label className="checkbox select-all">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                Select all
              </label>
              <div className="student-grid">
                {students.map((s) => (
                  <label key={s.id} className="checkbox">
                    <input
                      type="checkbox"
                      checked={selected.has(s.id)}
                      onChange={() => toggleStudent(s.id)}
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </>
          )}
          {fieldErrors.studentIds && <small className="error">{fieldErrors.studentIds}</small>}
        </fieldset>

        {submitError && (
          <p role="alert" className="error">
            {submitError}
          </p>
        )}

        <button type="submit" className="button primary" disabled={submitting || !currentTeacher}>
          {submitting ? 'Creating…' : 'Create project'}
        </button>
      </form>
    </section>
  )
}
