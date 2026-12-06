import { requestJson } from '../student/studentApi.ts';
import { decodeCourseUnit } from './adminApi.ts';
import { coursePayload, type CourseFields } from './courseModel.ts';

// POST is present in main. PUT/DELETE are deliberately absent until #51 ships.
export async function createAdminCourseUnit(fields: CourseFields) {
  const body = coursePayload(fields);
  return decodeCourseUnit(await requestJson('/api/course-units', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
}
