import assert from 'node:assert/strict';
import test from 'node:test';
import { createRolePreview, fatimaId, softwareQualityId } from './rolePreview.ts';
import { buildAssignments, teacherFields } from '../admin/teacherModel.ts';
import { coursePayload, validateUniqueCourse } from '../admin/courseModel.ts';
import { createSprintPreview, demoProposal, previewProposal, validateProposal, reviewRequest, validateSprintProject } from './sprintModel.ts';
import { listOfficialProjects, readOfficialProject } from './projectApi.ts';
test('the initial role preview only contains Fátima and her course assignment', () => {
  const data = createRolePreview();
  assert.deepEqual(data.users.filter(({ role }) => role === 'TEACHER').map(({ id }) => id), [fatimaId]);
  assert.equal(data.users.some(({ role }) => role === 'STUDENT'), false);
  assert.ok(data.units.some(({ id }) => id === softwareQualityId));
  assert.deepEqual(data.assignments.map(({ teacherId, unitId }) => [teacherId, unitId]), [[fatimaId, softwareQualityId]]);
  const assignments = buildAssignments(fatimaId, { '2027/2028': ['demo-gp'] }, data.units);
  assert.deepEqual(assignments.map(({ teacherId, unitId }) => [teacherId, unitId]), [[fatimaId, 'demo-gp']]);
});
test('approval never publishes groups and a valid authored proposal is still a review step', () => {
  const { projects: [project], requests: [request] } = createSprintPreview();
  const approved = reviewRequest(project, request, 'accepted');
  assert.deepEqual(approved.proposal, []); assert.equal(approved.stage, 'active');
  validateProposal({ ...project, registration: 'closed' }, demoProposal);
  assert.throws(() => validateProposal({ ...approved, registration: 'closed' }, demoProposal));
});

test('a teacher and course created in the demo can be used together for a project draft', () => {
  const data = createRolePreview();
  const fields = { code: 'WEB', name: 'Desenvolvimento Web', curricularYear: '3', semester: '1', weights: { PROGRAMMING: '0,8' } };
  const payload = coursePayload(fields);
  validateUniqueCourse(data.units, payload);
  const course = { ...payload, id: 'demo-web' };
  const teacher = { ...teacherFields({ name: 'Rui Silva', email: 'rui@school.test' }, data.users), id: 'demo-rui', role: 'TEACHER' };
  const units = [...data.units, course];
  const assignments = [...data.assignments, ...buildAssignments(teacher.id, { '2026/2027': [course.id] }, units)];
  const assignedUnits = assignments.filter(({ teacherId }) => teacherId === teacher.id).map(({ unitId }) => unitId);
  const { projects: [example] } = createSprintPreview();
  const draft = { ...example, teacherId: teacher.id, unitId: course.id, stage: 'draft', approvedIds: [] };
  validateSprintProject(draft, assignedUnits);
  assert.throws(() => validateSprintProject({ ...draft, unitId: softwareQualityId }, assignedUnits));
  assert.equal(createRolePreview().users.some(({ id }) => id === teacher.id), false);
  assert.equal(createRolePreview().units.some(({ id }) => id === course.id), false);
});
test('legacy project consultations use only GET and do not invent publication or dates', async () => {
  const oldFetch = globalThis.fetch; const oldUrl = process.env.EXPO_PUBLIC_STUDYMATCH_API_URL; process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = 'http://example.test';
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push(url); assert.equal(options.method, 'GET'); return { ok: true, json: async () => url.includes('?') ? [{ id: 8, name: 'Projeto real', groupSize: 4, groupCount: 1, studentCount: 4 }] : { id: 8, name: 'Projeto real', teacher: { id: 37, name: 'Professor', email: 'p@escola.pt', role: 'TEACHER' }, groups: [{ id: 5, name: 'Grupo', members: [{ id: 71, name: 'Aluno', email: 'a@escola.pt', role: 'STUDENT' }] }] } }; };
  try { const list = await listOfficialProjects('37'); const detail = await readOfficialProject('8'); assert.equal(list[0].id, detail.id); assert.equal(detail.teacher.id, '37'); assert.equal('stage' in detail, false); assert.equal('deliveryAt' in detail, false); await assert.rejects(() => listOfficialProjects('demo-teacher')); assert.equal(calls.length, 2); } finally { globalThis.fetch = oldFetch; if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_STUDYMATCH_API_URL; else process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = oldUrl; }
});

test('the authored approval scenario remains available alongside the initial example', () => {
  const { projects: [project], requests: [leonor, miguel] } = createSprintPreview();
  assert.equal(previewProposal(project), demoProposal);
  const approved = { ...reviewRequest(project, leonor, 'accepted'), registration: 'closed' };
  const proposal = previewProposal(approved);
  assert.deepEqual(proposal.map((group) => group.length), [5, 4]);
  validateProposal(approved, proposal);
  assert.equal(previewProposal(reviewRequest(project, miguel, 'accepted')), null);
  assert.equal(previewProposal({ ...approved, id: 'other' }), null);
});
