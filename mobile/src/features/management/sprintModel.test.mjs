import assert from 'node:assert/strict';
import test from 'node:test';
import { agendaGroups, createSprintPreview, demoProposal, evaluationDraft, gradesFromDraft, projectEvents, reviewRequest, validateEvaluation, validateProposal, validateSprintProject } from './sprintModel.ts';

test('request approval occupies one place without forming groups or mutating input', () => {
  const { projects: [project], requests: [request] } = createSprintPreview();
  const next = reviewRequest(project, request, 'accepted');
  assert.equal(next.approvedIds.length, 9);
  assert.equal(project.approvedIds.length, 8);
  assert.deepEqual(next.proposal, []);
  assert.equal(next.stage, 'active');
  assert.equal(reviewRequest(project, request, 'rejected'), project);
  assert.throws(() => reviewRequest(project, { ...request, status: 'accepted' }, 'accepted'));
  assert.throws(() => reviewRequest({ ...project, registration: 'closed' }, request, 'accepted'));
  assert.throws(() => reviewRequest(project, { ...request, projectId: 'other' }, 'accepted'));
  assert.throws(() => reviewRequest(project, { ...request, studentId: 'student-1' }, 'accepted'));
});
test('capacity includes only approved participants and closes at maximum', () => {
  const { projects: [project], requests: [request] } = createSprintPreview();
  const next = reviewRequest({ ...project, capacity: 9 }, request, 'accepted');
  assert.equal(next.registration, 'closed');
  assert.throws(() => reviewRequest({ ...project, capacity: 8 }, request, 'accepted'));
});
test('project requires associated course, independent dates, valid capacity and weights', () => {
  const { projects: [project] } = createSprintPreview();
  validateSprintProject(project, ['demo-bd']);
  for (const change of [{ unitId: 'unassigned' }, { registrationDeadline: '' }, { presentationAt: project.registrationDeadline }, { presentationAt: project.deliveryAt }, { deliveryAt: 'bad' }, { capacity: 2, groupSize: 4 }, { groupSize: 1.5 }, { description: '' }, { weights: { ...project.weights, DATABASES: 51 } }]) {
    assert.throws(() => validateSprintProject({ ...project, ...change }, ['demo-bd']));
  }
});
test('simulation requires closure but never maximum capacity; rejects stale proposals', () => {
  const { projects: [project] } = createSprintPreview();
  assert.throws(() => validateProposal(project, demoProposal));
  const closed = { ...project, registration: 'closed' };
  validateProposal(closed, demoProposal);
  assert.ok(closed.approvedIds.length < closed.capacity);
  assert.throws(() => validateProposal({ ...closed, groupSize: 3 }, demoProposal));
  assert.throws(() => validateProposal(closed, [['student-1', 'student-1']]));
  assert.throws(() => validateProposal({ ...closed, approvedIds: [...closed.approvedIds, 'student-9'] }, demoProposal));
});
test('agenda groups same project and local date, retaining individual times', () => {
  const { projects: [project] } = createSprintPreview();
  const events = projectEvents([project, { ...project, id: 'other' }]);
  const groups = agendaGroups(events, ['demo-bd']);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].events.length, 2);
  assert.notEqual(groups[0].events[0].at, groups[0].events[1].at);
  assert.equal(agendaGroups(events, ['qs']).length, 0);
  assert.equal(agendaGroups([{ ...events[0], at: 'invalid' }], ['demo-bd']).length, 0);
  const split = agendaGroups([{ ...events[0], at: '2027-01-01T14:00:00' }, { ...events[1], at: '2027-01-02T16:00:00' }], ['demo-bd']);
  assert.equal(split.length, 2);
});
test('evaluation requires completion and a valid mark for every member', () => {
  const { projects: [project] } = createSprintPreview();
  const completed = { ...project, stage: 'completed', proposal: demoProposal };
  const grades = Object.fromEntries(demoProposal.flat().map((id) => [id, 16]));
  validateEvaluation(completed, grades);
  assert.throws(() => validateEvaluation(project, grades));
  for (const grade of [NaN, -1, 21, undefined]) assert.throws(() => validateEvaluation(completed, { ...grades, 'student-1': grade }));
  assert.throws(() => validateEvaluation(completed, {}));
});

test('same-day events from different projects are ordered by time', () => {
  const { projects: [project] } = createSprintPreview();
  const events = projectEvents([
    { ...project, id: 'later', name: 'A', deliveryAt: '2027-01-01T14:00:00', presentationAt: '2027-01-01T16:00:00' },
    { ...project, id: 'earlier', name: 'Z', deliveryAt: '2027-01-01T10:00:00', presentationAt: '2027-01-01T12:00:00' },
  ]);
  assert.deepEqual(agendaGroups(events, [project.unitId]).map(({ projectId }) => projectId), ['earlier', 'later']);
});
test('evaluation drafts keep group and individual grades separate', () => {
  const { projects: [project] } = createSprintPreview();
  const completed = { ...project, stage: 'completed', proposal: demoProposal };
  const grades = gradesFromDraft(completed, 'group', { 0: '14,75', 1: '17' });
  assert.equal(grades['student-1'], 14.75);
  assert.equal(grades['student-2'], 17);
  assert.deepEqual(evaluationDraft({ ...completed, evaluation: { mode: 'group', grades } }, 'group'), { 0: '14.75', 1: '17' });
  assert.deepEqual(evaluationDraft({ ...completed, evaluation: { mode: 'group', grades } }, 'individual'), {});
  assert.throws(() => gradesFromDraft(completed, 'group', { 'student-1': '14' }));
  assert.throws(() => gradesFromDraft(completed, 'individual', { 0: '14', 1: '17' }));
});
