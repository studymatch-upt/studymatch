import { createAdminPreview } from '../admin/adminModel.ts';
export function createRolePreview() {
  const data = createAdminPreview();
  const names = ['Ana Silva', 'Bruno Costa', 'Carolina Sousa', 'Daniel Rocha', 'Eva Martins', 'Francisco Reis', 'Inês Lopes', 'João Pinto', 'Leonor Santos', 'Miguel Alves', 'Rita Gomes', 'Tiago Ramos'];
  data.users = [...data.users, ...names.map((name, i) => ({ id: `student-${i + 1}`, name, email: `aluno${i + 1}@demo.studymatch.pt`, role: 'STUDENT' as const }))];
  const year = new Date().getFullYear();
  data.assignments = [{ teacherId: 'demo-teacher', unitId: 'demo-bd', academicYear: `${year}/${year + 1}` }];
  return data;
}
