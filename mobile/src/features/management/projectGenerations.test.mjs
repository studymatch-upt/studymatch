import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  createOfficialProject, generateGroups, generationError, listGenerations, openOrGenerateGroups, parseWeightDraft, readGeneration, readOfficialProject, readProjectGroups,
  saveProjectWeights, toWeightDraft,
} from './projectApi.ts';
import { loadPreparedProject, restoreProjectGroups, studentGroups, studentProjectEvents, studentProjectGrade, submitJoinRequest, viewerProjectStatus } from './demoIntegration.ts';
import { fatimaEmail, fatimaId, officialAccountId } from './rolePreview.ts';
import { deriveSpecialty } from '../student/specialty.ts';
import { matchingCluster, matchingOrbit } from './matchingVisual.ts';
import { completeProject, gradesFromDraft, reviewRequest, syncPresentationDay } from './sprintModel.ts';

const teacher = { id: 8, name: 'Professor de teste', email: 'professor@example.test', role: 'TEACHER' };
const student = { id: 14, name: 'Aluno de teste', email: 'aluno@example.test', role: 'STUDENT' };
const date = '2026-03-05T12:11:10.123456Z';
const project = { id: 26, name: 'Projeto de teste', teacher, students: [student], groups: [], competencyWeights: { DATABASES: 0.6 } };
const explanation = {
  competencyAverages: { PROGRAMMING: 85, DATABASES: 0 }, groupScore: 49, overallScore: 51, difference: -2,
  strengths: { 14: 'DATABASES' }, missingCompetencies: ['DESIGN_AND_UX'], studentsWithoutData: [],
};
const generation = {
  id: 101, projectId: 26, generatedAt: date,
  groups: [{ id: 1, number: 1, name: 'Group 1', members: [{ id: 14, name: student.name, scores: { PROGRAMMING: 85, DATABASES: 0 } }], explanation }],
};

async function usingApi(respond, exercise) {
  const oldFetch = globalThis.fetch;
  const oldUrl = process.env.EXPO_PUBLIC_STUDYMATCH_API_URL;
  const calls = [];
  process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = 'http://example.test';
  globalThis.fetch = async (url, options) => {
    calls.push([new URL(url).pathname, options.method, options.body && JSON.parse(options.body)]);
    const response = respond(calls.at(-1));
    return { ok: !response.status, status: response.status ?? 200, json: async () => response };
  };
  try { await exercise(calls); }
  finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_STUDYMATCH_API_URL;
    else process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = oldUrl;
  }
}

test('loads the official roster, saves weights, generates twice and fetches the original snapshot', async () => {
  let saved = project;
  let generated = 0;
  await usingApi(([path, method, body]) => {
    if (path.endsWith('/weights')) { saved = { ...project, competencyWeights: body.competencyWeights }; return saved; }
    if (path.endsWith('/101')) return generation;
    if (path.endsWith('/generations') && method === 'POST') {
      generated++;
      return generated === 1 ? generation : { ...generation, id: 102, groups: [{ ...generation.groups[0], explanation: { ...explanation, groupScore: 70 } }] };
    }
    if (path.endsWith('/generations')) return [{ id: 102, generatedAt: date, groupCount: 1 }, { id: 101, generatedAt: date, groupCount: 1 }];
    return saved;
  }, async (calls) => {
    assert.deepEqual((await readOfficialProject('26')).students.map((member) => member.id), ['14']);
    await saveProjectWeights('26', { DATABASES: 0.4 });
    const first = await generateGroups('26');
    await saveProjectWeights('26', { PROGRAMMING: 0.9 });
    const second = await generateGroups('26');
    assert.notEqual(first.groups[0].explanation.groupScore, second.groups[0].explanation.groupScore);
    const history = await listGenerations('26');
    assert.deepEqual(history.map(({ id }) => id), ['102', '101']);
    const restored = await readGeneration('26', '101');
    assert.deepEqual(restored, first);
    assert.equal(deriveSpecialty(restored.groups[0].members[0].scores).primary.key, 'PROGRAMMING');
    assert.equal(restored.groups[0].explanation.strengths['14'], 'DATABASES');
    assert.equal(restored.groups[0].explanation.competencyAverages.DATABASES, 0);
    assert.deepEqual(calls, [
      ['/api/projects/26', 'GET', undefined],
      ['/api/projects/26/weights', 'PUT', { competencyWeights: { DATABASES: 0.4 } }],
      ['/api/projects/26/generations', 'POST', undefined],
      ['/api/projects/26/weights', 'PUT', { competencyWeights: { PROGRAMMING: 0.9 } }],
      ['/api/projects/26/generations', 'POST', undefined],
      ['/api/projects/26/generations', 'GET', undefined],
      ['/api/projects/26/generations/101', 'GET', undefined],
    ]);
  });
});

test('legacy generations preserve missing scores and never read live student profiles', async () => {
  const legacy = { ...generation, groups: [{ ...generation.groups[0], explanation: null, members: [{ id: 14, name: student.name, scores: {} }] }] };
  await usingApi(() => legacy, async (calls) => {
    const stored = await readGeneration('26', '101');
    assert.equal(stored.groups[0].explanation, null);
    assert.equal(deriveSpecialty(stored.groups[0].members[0].scores).primary, null);
    await assert.rejects(() => readGeneration('27', '101'), /outra geração/);
    assert.ok(calls.every(([path]) => path.includes('/generations/')));
  });
});

test('one app generation per project is shared across parallel requests and reused when reopening', async () => {
  let saved = false;
  await usingApi(([path, method]) => {
    if (method === 'POST') { saved = true; return generation; }
    if (path.endsWith('/101')) return generation;
    return saved ? [{ id: 101, generatedAt: date, groupCount: 1 }] : [];
  }, async (calls) => {
    const first = openOrGenerateGroups('26');
    const again = openOrGenerateGroups('26');
    assert.equal(first, again);
    assert.equal((await first).created, true);
    const reopened = await openOrGenerateGroups('26');
    assert.equal(reopened.created, false);
    assert.deepEqual(reopened.current, (await first).current);
    assert.equal(calls.filter(([, method]) => method === 'POST').length, 1);
  });
});

test('published groups are visible to all 23 participants until the demo restarts', async () => {
  const rows = readFileSync(new URL('../../../../backend/src/main/resources/demo/sprint3-students.csv', import.meta.url), 'utf8').trim().split('\n').slice(1);
  const roster = rows.map((row, index) => {
    const [, name, email] = row.split(';');
    return { id: 201 + index * 2, name, email, role: 'STUDENT' };
  });
  assert.equal(roster.length, 23);
  const seeded = { ...project, name: 'Trabalho de Qualidade de Software', teacher: { ...teacher, email: fatimaEmail }, students: roster };
  let offset = 0;
  const current = {
    ...generation, id: 107, projectId: 31, groups: [5, 5, 5, 4, 4].map((size, index) => ({
      id: index + 10, number: index + 1, name: 'Grupo ' + (index + 1), explanation: null,
      members: roster.slice(offset, offset += size).map(({ id, name }) => ({ id, name, scores: {} })),
    })),
  };
  await usingApi(([path, method, body]) => {
    if (path === '/api/projects') {
      if (method === 'POST') return { ...seeded, id: 31, competencyWeights: body.competencyWeights };
      return [{ id: 31, name: seeded.name, studentCount: 23, groupSize: 5, groupCount: 5 },
        { id: 30, name: 'Aaa', studentCount: 4, groupSize: 5, groupCount: 1 },
        { id: 26, name: seeded.name, studentCount: 23, groupSize: 5, groupCount: 5 }];
    }
    if (path.endsWith('/107')) return current;
    if (path.endsWith('/generations')) return [{ id: 107, generatedAt: date, groupCount: 5 }, { id: 101, generatedAt: date, groupCount: 1 }];
    return seeded;
  }, async (calls) => {
    const now = new Date('2027-01-15T12:00:00Z');
    const metadata = await loadPreparedProject('8', now);
    assert.equal(metadata.teacherId, fatimaId);
    assert.equal(metadata.registration, 'open');
    assert.equal(metadata.officialId, undefined);
    assert.ok(Date.parse(metadata.registrationDeadline) > +now);
    assert.ok(Date.parse(metadata.deliveryAt) > Date.parse(metadata.registrationDeadline));
    const copy = await createOfficialProject({ name: metadata.name, teacherId: '8', description: metadata.description,
      studentIds: roster.map(({ id }) => String(id)), competencyWeights: { DATABASES: 0.6 } });
    const sessionProject = { ...metadata, officialId: copy.id, registration: 'closed' };
    const { current: saved } = await readProjectGroups(copy.id);
    const restored = restoreProjectGroups(sessionProject, saved);
    assert.equal(restored.registration, 'closed');
    assert.equal(restored.publication.id, '107');
    assert.deepEqual(restoreProjectGroups({ ...restored, stage: 'completed' }, saved).stage, 'completed');
    assert.throws(() => restoreProjectGroups({ ...sessionProject, approvedIds: metadata.approvedIds.slice(1) }, saved), /não pode ser publicada/);
    for (const { id } of roster) {
      assert.equal(viewerProjectStatus(restored, [], officialAccountId(id), Date.parse(date)), 'accepted');
      const groups = studentGroups([restored], officialAccountId(id));
      assert.equal(groups.length, 1);
      assert.ok(groups[0].group.members.some((member) => member.id === String(id)));
    }
    assert.deepEqual(studentGroups([restored], officialAccountId(999)), []);
    const beforeReload = calls.length;
    const reopened = await loadPreparedProject('8', now);
    assert.deepEqual(reopened, metadata);
    const aliceId = officialAccountId(roster.find(({ name }) => name === 'Alice Martins').id);
    assert.equal(viewerProjectStatus(reopened, [], aliceId, +now), 'accepted');
    assert.deepEqual(studentGroups([reopened], aliceId), []);
    assert.deepEqual(studentProjectEvents([reopened], aliceId).map(({ kind, completed }) => [kind, completed]), [['delivery', false], ['presentation', false]]);
    assert.deepEqual(studentProjectEvents([reopened], officialAccountId(999)), []);
    assert.throws(() => completeProject(reopened), /Publica os grupos/);
    assert.equal(studentProjectGrade(restored, aliceId), undefined);

    assert.ok(Date.parse(restored.deliveryAt) > +now);
    const completed = completeProject(restored);
    assert.ok(studentProjectEvents([completed], aliceId).every(({ completed }) => completed));
    assert.equal(studentGroups([completed], aliceId)[0].project.stage, 'completed');
    const grades = gradesFromDraft(completed, 'group', { 0: '16,5', 1: '10', 2: '12', 3: '14', 4: '15' });
    const evaluated = { ...completed, evaluation: { mode: 'group', grades } };
    assert.equal(studentProjectGrade(evaluated, aliceId), 16.5);
    const individualGrades = gradesFromDraft(completed, 'individual', Object.fromEntries(completed.proposal.flat().map((id) => [id, id === aliceId ? '0' : '17'])));
    assert.equal(studentProjectGrade({ ...completed, evaluation: { mode: 'individual', grades: individualGrades } }, aliceId), 0);
    assert.equal(studentProjectGrade(evaluated, officialAccountId(999)), undefined);
    assert.equal(studentProjectGrade(reopened, aliceId), undefined);
    assert.deepEqual(calls.slice(beforeReload).map(([path, method]) => [path, method]),
      [['/api/projects', 'GET'], ['/api/projects/26', 'GET']]);

    const newProject = { ...reopened, id: 'new-project', templateId: undefined, approvedIds: [] };
    const requests = submitJoinRequest(newProject, [], { id: aliceId, name: 'Alice Martins' }, +now);
    assert.equal(viewerProjectStatus(newProject, requests, aliceId, +now), 'pending');
    assert.deepEqual(studentProjectEvents([newProject], aliceId), []);
    const approved = reviewRequest(newProject, requests[0], 'accepted', +now);
    assert.equal(viewerProjectStatus(approved, requests, aliceId, +now), 'accepted');
    assert.equal(studentProjectEvents([approved], aliceId).length, 2);
  });
});

test('converts percentages, accepts weights outside a 100% total and rejects invalid weights', () => {
  const blank = toWeightDraft({});
  assert.throws(() => parseWeightDraft(blank), /pelo menos um/);
  assert.throws(() => parseWeightDraft({ ...blank, DATABASES: '101' }), /entre 0 e 100/);
  assert.throws(() => parseWeightDraft({ ...blank, DATABASES: '1e1' }), /entre 0 e 100/);
  const weights = parseWeightDraft({ ...blank, DATABASES: '60,5', PROGRAMMING: '80' });
  assert.equal(weights.DATABASES, 0.605);
  assert.equal(weights.PROGRAMMING, 0.8);
  assert.equal(weights.DESIGN_AND_UX, 0);
  assert.equal(toWeightDraft({ DATABASES: 0.14 }).DATABASES, '14');
});

test('reset sends null and the app can distinguish a rejected generation', async () => {
  await usingApi(([, method]) => method === 'POST' ? { status: 422 } : project, async (calls) => {
    await saveProjectWeights('26', null);
    assert.deepEqual(calls[0], ['/api/projects/26/weights', 'PUT', { competencyWeights: null }]);
    await assert.rejects(() => generateGroups('26'), (error) => /servidor recusou/.test(generationError(error)));
  });
});

test('creates a project with the selected roster and weights, without a generation or manual group size request', async () => {
  await usingApi(() => project, async (calls) => {
    const created = await createOfficialProject({
      name: project.name, description: '', teacherId: '8', studentIds: ['14'], competencyWeights: null,
    });
    assert.equal(created.id, '26');
    assert.deepEqual(created.groups, []);
    assert.deepEqual(calls, [
      ['/api/projects', 'POST', { name: project.name, description: '', teacherId: 8, studentIds: [14], competencyWeights: null }],
    ]);
  });
});

test('orbital and group diagrams use one dot per participant without a fixture cap', () => {
  assert.equal(matchingOrbit(23).length, 23);
  assert.equal(matchingOrbit(200).length, 200);
  assert.deepEqual(matchingOrbit(0), []);
  assert.equal(matchingCluster(4).length, 4);
  assert.equal(matchingCluster(5).length, 5);
  assert.deepEqual(matchingCluster(1).map(({ x, y }) => Math.hypot(x, y)), [0]);
});

test('the preview can share the delivery day while preserving the presentation time', () => {
  const delivery = new Date(2026, 11, 12, 14, 30);
  const presentation = new Date(2026, 11, 14, 16, 45);
  assert.equal(syncPresentationDay(delivery.toISOString(), presentation.toISOString()), new Date(2026, 11, 12, 16, 45).toISOString());
  assert.equal(syncPresentationDay(delivery.toISOString(), ''), '');
});
