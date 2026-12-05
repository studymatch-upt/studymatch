import assert from 'node:assert/strict';
import test from 'node:test';
import { createRolePreview } from './rolePreview.ts';
import { buildAssignments } from '../admin/teacherModel.ts';
import { createSprintPreview, demoProposal, previewProposal, validateProposal, reviewRequest } from './sprintModel.ts';
import { listOfficialProjects, readOfficialProject } from './projectApi.ts';
test('role preview shares teacher/course identifiers with projects and requests', () => {
  const data = createRolePreview(); const { projects: [project], requests } = createSprintPreview();
  assert.ok(data.users.some((user) => user.id === project.teacherId));
  assert.ok(data.units.some((unit) => unit.id === project.unitId));
  assert.ok(data.assignments.some((a) => a.teacherId === project.teacherId && a.unitId === project.unitId));
  assert.ok([...project.approvedIds, ...requests.map((r) => r.studentId)].every((id) => data.users.some((u) => u.id === id)));
  const updated = { ...data, assignments: buildAssignments(project.teacherId, { '2027/2028': ['demo-qs'] }, data.units) };
  assert.equal(updated.assignments.some((a) => a.unitId === project.unitId), false);
});
test('approval never publishes groups and a valid authored proposal is still a review step', () => {
  const { projects: [project], requests: [request] } = createSprintPreview();
  const approved = reviewRequest(project, request, 'accepted');
  assert.deepEqual(approved.proposal, []); assert.equal(approved.stage, 'active');
  validateProposal({ ...project, registration: 'closed' }, demoProposal);
  assert.throws(() => validateProposal({ ...approved, registration: 'closed' }, demoProposal));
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
