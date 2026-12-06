import type {
  CompetencyMap,
  CreateProjectRequest,
  Generation,
  GenerationSummary,
  ProjectDetail,
  ProjectSummary,
} from '../types'
import { apiRequest } from './client'

export function createProject(request: CreateProjectRequest): Promise<ProjectDetail> {
  return apiRequest<ProjectDetail>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function fetchProject(id: number): Promise<ProjectDetail> {
  return apiRequest<ProjectDetail>(`/api/projects/${id}`)
}

export function fetchProjectsForTeacher(teacherId: number): Promise<ProjectSummary[]> {
  return apiRequest<ProjectSummary[]>(`/api/projects?teacherId=${teacherId}`)
}

/** Replaces the project's weights. `null` resets them to six equal weights. */
export function updateWeights(projectId: number, weights: CompetencyMap | null): Promise<ProjectDetail> {
  return apiRequest<ProjectDetail>(`/api/projects/${projectId}/weights`, {
    method: 'PUT',
    body: JSON.stringify({ competencyWeights: weights }),
  })
}

/** Forms new groups from the current profiles and weights. 422 when the roster can't be split into 4s and 5s. */
export function generateGroups(projectId: number): Promise<Generation> {
  return apiRequest<Generation>(`/api/projects/${projectId}/generations`, { method: 'POST' })
}

/** Generation history, newest first. */
export function fetchGenerations(projectId: number): Promise<GenerationSummary[]> {
  return apiRequest<GenerationSummary[]>(`/api/projects/${projectId}/generations`)
}

export function fetchGeneration(projectId: number, generationId: number): Promise<Generation> {
  return apiRequest<Generation>(`/api/projects/${projectId}/generations/${generationId}`)
}
