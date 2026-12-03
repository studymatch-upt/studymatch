import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdminPreview } from './adminModel.ts';
import { addSelectedUnit, assignmentDraft, buildAssignments, removeSelectedUnit, teacherFields, teacherUnitCount } from './teacherModel.ts';
import { ApiHttpError } from '../student/studentApi.ts';
import { adminError, listAdminTeachers } from './adminApi.ts';

test('teacher form requires only name and valid email, normalizes and rejects duplicates', () => {
  const { users } = createAdminPreview();
  assert.deepEqual(teacherFields({ name: ' Nome Completo ', email: ' PROFESSOR@ESCOLA.PT ' }, users), { name: 'Nome Completo', email: 'professor@escola.pt' });
  for (const input of [{ name: '', email: 'p@escola.pt' }, { name: 'Professor', email: 'email inválido' }, { name: 'Professor', email: 'ALUNO@DEMO.STUDYMATCH.PT' }]) assert.throws(() => teacherFields(input, users));
  teacherFields(users[1], users, users[1].id);
  assert.throws(() => teacherFields({ name: 'Professor', email: 'p@escola.pt' }, users, 'missing'));
});
test('dropdown selections add one at a time, prevent duplicates and remove independently', () => {
  const { units } = createAdminPreview();
  const initial = [];
  const first = addSelectedUnit(initial, units[0].id, units);
  const second = addSelectedUnit(first, units[1].id, units);
  const third = addSelectedUnit(second, units[2].id, units);
  assert.equal(third.length, 3);
  assert.equal(initial.length, 0);
  assert.throws(() => addSelectedUnit(third, units[1].id, units));
  assert.throws(() => addSelectedUnit(third, 'missing', units));
  assert.deepEqual(removeSelectedUnit(third, units[1].id), [units[0].id, units[2].id]);
  assert.equal(third.length, 3);
});
test('many-to-many teaching assignments retain academic years and other teachers', () => {
  const { units } = createAdminPreview();
  const first = buildAssignments('teacher-a', { '2026/2027': ['demo-bd', 'demo-qs'], '2027/2028': ['demo-bd'] }, units);
  const second = buildAssignments('teacher-b', { '2026/2027': ['demo-bd'] }, units);
  const all = [...first, ...second];
  assert.equal(all.filter((item) => item.unitId === 'demo-bd' && item.academicYear === '2026/2027').length, 2);
  assert.equal(teacherUnitCount(all, 'teacher-a'), 2);
  assert.deepEqual(assignmentDraft(all, 'teacher-a'), { '2026/2027': ['demo-bd', 'demo-qs'], '2027/2028': ['demo-bd'] });
  assert.equal(teacherUnitCount(all, 'missing'), 0);
});
test('assignment review rejects duplicates, deleted courses and invalid periods', () => {
  const { units } = createAdminPreview();
  for (const draft of [{ '2026/2027': ['demo-bd', 'demo-bd'] }, { '2026/2027': ['missing'] }, { '2026/2028': ['demo-bd'] }, { '': ['demo-bd'] }]) assert.throws(() => buildAssignments('teacher', draft, units));
  assert.deepEqual(buildAssignments('teacher', {}, units), []);
});
test('teacher HTTP error states distinguish invalid, duplicate, missing and communication failures', async () => {
  assert.match(adminError(new ApiHttpError(400), 'teacher'), /Revê/);
  assert.match(adminError(new ApiHttpError(409), 'teacher'), /email/);
  assert.match(adminError(new ApiHttpError(404), 'teacher'), /já não existe/);
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.EXPO_PUBLIC_STUDYMATCH_API_URL;
  process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = 'http://example.test';
  try {
    globalThis.fetch = async (url, options) => { assert.equal(url, 'http://example.test/api/users?role=TEACHER'); assert.equal(options.method, 'GET'); return { ok: false, status: 403 }; };
    await assert.rejects(() => listAdminTeachers(), (error) => /autorização/.test(adminError(error, 'teacher')));
    globalThis.fetch = async () => { throw new TypeError('Network error'); };
    await assert.rejects(() => listAdminTeachers(), /Sem ligação/);
  } finally { globalThis.fetch = previousFetch; if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_STUDYMATCH_API_URL; else process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = previousUrl; }
});
