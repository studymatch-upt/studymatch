import assert from 'node:assert/strict';
import test from 'node:test';
import { adminError, apiId, decodeUser, decodeCourseUnit, listAdminStudents, listAdminTeachers, listAdminCourseUnits, readStudentSpecialty } from './adminApi.ts';
import { ApiHttpError } from '../student/studentApi.ts';
import { capabilities, createAdminPreview, principalSpecialty, searchUsers } from './adminModel.ts';

test('real consultations use known routes and retain every student, without assuming seed IDs', async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.EXPO_PUBLIC_STUDYMATCH_API_URL;
  process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = 'http://example.test';
  const paths = [];
  const unit = { id: 94, code: 'BD', name: 'Dados', curricularYear: 2, semester: 1, competencyWeights: { DATABASES: 0.8, PROGRAMMING: 0.4 } };
  globalThis.fetch = async (url, options) => {
    const path = String(url).replace('http://example.test', ''); paths.push(path);
    assert.equal(options.method, 'GET');
    const values = { '/api/students': [{ id: 71, name: 'Aluno', email: 'new@school.pt' }], '/api/users?role=TEACHER': [{ id: 83, name: 'Professor', email: 'p@school.pt', role: 'TEACHER' }], '/api/course-units': [unit], '/api/students/71/profile': { studentId: 71, scores: { DATABASES: 60.5 }, unknownCompetencies: [] } };
    assert.ok(path in values); return { ok: true, json: async () => values[path] };
  };
  try {
    assert.equal((await listAdminStudents())[0].id, '71');
    assert.equal((await listAdminTeachers())[0].id, '83');
    assert.equal((await listAdminCourseUnits())[0].competencyWeights.DATABASES, 0.8);
    assert.equal((await readStudentSpecialty('71')).scores.DATABASES, 60.5);
    assert.equal(paths.some((path) => path.includes('ADMIN')), false);
    assert.equal(capabilities.adminList, false);
    assert.throws(() => apiId('demo-teacher'));
  } finally { globalThis.fetch = previousFetch; if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_STUDYMATCH_API_URL; else process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = previousUrl; }
});
test('decoders reject malformed IDs, wrong roles, malformed course dates and scores', () => {
  assert.throws(() => decodeUser({ id: -1, name: 'A', email: 'a@b.pt' }, 'TEACHER'));
  assert.throws(() => decodeUser({ id: 1, name: 'A', email: 'a@b.pt', role: 'STUDENT' }, 'TEACHER'));
  assert.throws(() => decodeCourseUnit({ id: 1, code: 'BD', name: 'Dados', curricularYear: 6, semester: 1, competencyWeights: {} }));
  assert.throws(() => decodeCourseUnit({ id: 1, code: 'BD', name: 'Dados', curricularYear: 2, semester: 1, competencyWeights: { DATABASES: 1.1 } }));
  assert.throws(() => decodeCourseUnit({ id: 1, code: 'BD', name: 'Dados', curricularYear: 2, semester: 1, competencyWeights: { DATABASES: 0 } }));
});
test('HTTP errors distinguish academic deletion conflict, duplicate email, missing teacher and validation', () => {
  assert.match(adminError(new ApiHttpError(409), 'delete'), /registos académicos/);
  assert.match(adminError(new ApiHttpError(409), 'teacher'), /email/);
  assert.match(adminError(new ApiHttpError(404), 'teacher'), /professor já não existe/);
  assert.match(adminError(new ApiHttpError(400)), /Revê/);
  assert.match(adminError(new ApiHttpError(403)), /autorização/);
  assert.match(adminError(new TypeError('Sem rede')), /Sem rede/);
});
test('search is role scoped and case insensitive; demo data is explicit and not official', () => {
  const { users, units, assignments } = createAdminPreview();
  assert.equal(searchUsers(users, 'TEACHER', 'PROFESSOR@DEMO').length, 1);
  assert.equal(searchUsers(users, 'STUDENT', 'PROFESSOR').length, 0);
  assert.equal(searchUsers(users, 'TEACHER', 'missing').length, 0);
  assert.ok(users.every((user) => user.id.startsWith('demo-')));
  assert.equal(assignments.length, 0);
  assert.ok(Object.values(units[0].competencyWeights).reduce((a, b) => a + b, 0) > 1);
});
test('student specialty uses official known scores with deterministic and honest ties', () => {
  assert.equal(principalSpecialty({ DATABASES: 60.5, PROGRAMMING: 59.33 }).label, 'Arquiteto de Dados');
  assert.equal(principalSpecialty({ PROGRAMMING: 75, COMMUNICATION: 75 }).tied, true);
  assert.equal(principalSpecialty({ PROGRAMMING: 100 }, ['PROGRAMMING']), null);
  assert.equal(principalSpecialty({ DATABASES: NaN }), null);
  assert.equal(principalSpecialty({ DATABASES: 0 }).label, 'Arquiteto de Dados');
});
