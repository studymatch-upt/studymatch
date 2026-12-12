import { createAdminPreview } from '../admin/adminModel.ts';

export const fatimaId = 'demo-fatima';
export const fatimaEmail = 'fatima.leal@demo.studymatch.test';
export const softwareQualityId = 'demo-qs';
export const officialAccountId = (id: string | number) => `official-${id}`;

export function createRolePreview() {
  const data = createAdminPreview();
  data.users = [...data.users.filter(({ role }) => role === 'ADMIN'),
    { id: fatimaId, name: 'Fátima Leal', email: fatimaEmail, role: 'TEACHER', degree: 'Engenharia Informática' }];
  data.assignments = [{ teacherId: fatimaId, unitId: softwareQualityId, academicYear: '2026/2027' }];
  return data;
}
