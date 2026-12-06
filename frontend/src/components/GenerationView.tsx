import { COMPETENCIES, competencyLabel, formatScore } from '../competencies'
import type { Generation, GenerationGroup } from '../types'

/** The groups of one generation, each with the explanation stored when it was generated. */
export function GenerationView({ generation }: { generation: Generation }) {
  const sizes = generation.groups.map((g) => g.members.length)
  const students = sizes.reduce((sum, n) => sum + n, 0)

  return (
    <div>
      <p className="muted">
        {generation.groups.length} groups · {students} students · sizes {sizes.join(', ')} · generated{' '}
        {new Date(generation.generatedAt).toLocaleString()}
      </p>
      <div className="group-grid">
        {generation.groups.map((group) => (
          <GroupCard key={group.id} group={group} />
        ))}
      </div>
    </div>
  )
}

function GroupCard({ group }: { group: GenerationGroup }) {
  const explanation = group.explanation
  const withoutData = new Set(explanation?.studentsWithoutData ?? [])

  return (
    <article className="group-card" aria-label={group.name}>
      <h3>
        {group.name} <span className="muted">({group.members.length})</span>
      </h3>

      {explanation && (
        <p className="score-line">
          Group score <strong>{formatScore(explanation.groupScore)}</strong>{' '}
          <span className={Math.abs(explanation.difference) <= 5 ? 'muted' : 'warning-text'}>
            ({explanation.difference >= 0 ? '+' : ''}
            {formatScore(explanation.difference)} vs average {formatScore(explanation.overallScore)})
          </span>
        </p>
      )}

      <ul className="members">
        {group.members.map((member) => {
          const strength = explanation?.strengths[String(member.id)]
          const strengthScore = strength ? member.scores[strength] : undefined
          return (
            <li key={member.id}>
              <span>{member.name}</span>
              {strength && (
                <span className="tag">
                  {competencyLabel(strength)}
                  {strengthScore !== undefined && ` ${Math.round(strengthScore)}`}
                </span>
              )}
              {withoutData.has(member.id) && <span className="tag estimated">no data · estimated</span>}
            </li>
          )
        })}
      </ul>

      {explanation ? (
        <>
          <dl className="averages" aria-label={`${group.name} competency averages`}>
            {COMPETENCIES.filter((c) => explanation.competencyAverages[c.key] !== undefined).map((c) => {
              const value = explanation.competencyAverages[c.key] as number
              return (
                <div key={c.key} className="average">
                  <dt>{c.label}</dt>
                  <dd>
                    <span className="bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
                    </span>
                    {formatScore(value)}
                  </dd>
                </div>
              )
            })}
          </dl>
          {explanation.missingCompetencies.length > 0 && (
            <p className="warning-text">
              No member scores 60+ in:{' '}
              {explanation.missingCompetencies.map((c) => competencyLabel(c)).join(', ')}
            </p>
          )}
        </>
      ) : (
        <p className="hint">Formed before Sprint 3: no explanation was stored for this group.</p>
      )}
    </article>
  )
}
