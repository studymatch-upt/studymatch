import { useManagement } from './ManagementProvider';
import { useTeacherPreview } from './TeacherPreviewProvider';
export function useTeacherUnits() { return useManagement().session?.teacherDetails?.units ?? []; }
export function useTeacherProjects() {
  const preview = useTeacherPreview(); const units = useTeacherUnits(); const { session } = useManagement();
  return { ...preview, projects: preview.projects.filter((project) => project.teacherId === session?.id && (!project.unitId || units.some((unit) => unit.id === project.unitId))) };
}
