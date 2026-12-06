import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createOfficialProject, generateGroups, generationError, listGenerations, parseWeightDraft, readGeneration, readOfficialProject,
  saveProjectWeights, toWeightDraft,
} from './projectApi.ts';
import { deriveSpecialty } from '../student/specialty.ts';
import { matchingCluster, matchingOrbit } from './matchingVisual.ts';
import { syncPresentationDay } from './sprintModel.ts';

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

test('pending dots are bounded and real group diagrams use exactly one dot per returned member', () => {
  assert.equal(matchingOrbit(23).length, 23);
  assert.equal(matchingOrbit(200).length, 36);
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
