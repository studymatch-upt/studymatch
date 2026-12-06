// Mirrors the backend DTOs in com.qs.groupmatcher.dto.

export type Role = 'TEACHER' | 'STUDENT'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

/** service.profile.Competency */
export type Competency =
  | 'PROGRAMMING'
  | 'MATHEMATICS_AND_LOGIC'
  | 'DATABASES'
  | 'DESIGN_AND_UX'
  | 'COMMUNICATION'
  | 'ORGANISATION_AND_LEADERSHIP'

/** Competency -> value. Competencies without data are absent from the map. */
export type CompetencyMap = Partial<Record<Competency, number>>

/** GroupResponse: a group of the project's latest generation, as returned by GET /api/projects/{id}. */
export interface Group {
  id: number
  number: number
  name: string
  members: User[]
}

/** ProjectDetailResponse (groupSize is still sent by the backend but no longer used). */
export interface ProjectDetail {
  id: number
  name: string
  description: string | null
  teacher: User
  createdAt: string
  groups: Group[]
  /** Effective weights: all six at 1.0 when the teacher hasn't set any. */
  competencyWeights: CompetencyMap
  /** Students eligible for this project's generations. */
  students: User[]
}

/** ProjectSummaryResponse */
export interface ProjectSummary {
  id: number
  name: string
  /** Groups in the latest generation (0 before the first one). */
  groupCount: number
  /** Eligible students. */
  studentCount: number
  createdAt: string
}

/** CreateProjectRequest. Group sizes are decided at generation time (4 or 5 per group). */
export interface CreateProjectRequest {
  name: string
  description: string
  teacherId: number
  studentIds: number[]
}

/** GenerationSummaryResponse: one row of a project's generation history. */
export interface GenerationSummary {
  id: number
  generatedAt: string
  groupCount: number
}

/** service.grouping.GroupExplanation: why these students were put together. */
export interface GroupExplanation {
  /** Average of each competency among the members that have data for it. */
  competencyAverages: CompetencyMap
  /** Average weighted score S of the members. */
  groupScore: number
  /** Average of the group scores of the whole generation. */
  overallScore: number
  /** groupScore - overallScore, in points. */
  difference: number
  /** Student id -> their strongest competency among those with a positive weight. */
  strengths: Record<string, Competency>
  /** Important competencies (>= 25% of the weights) with no member scoring 60 or more. */
  missingCompetencies: Competency[]
  /** Members placed with an estimated score because they have no data at all. */
  studentsWithoutData: number[]
}

/** GenerationResponse.Member: profile scores as they were at generation time. */
export interface GenerationMember {
  id: number
  name: string
  scores: CompetencyMap
}

/** GenerationResponse.Group. explanation is null for groups migrated from Sprint 1. */
export interface GenerationGroup {
  id: number
  number: number
  name: string
  members: GenerationMember[]
  explanation: GroupExplanation | null
}

/** GenerationResponse */
export interface Generation {
  id: number
  projectId: number
  generatedAt: string
  groups: GenerationGroup[]
}
