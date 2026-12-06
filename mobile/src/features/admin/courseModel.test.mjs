import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdminPreview } from './adminModel.ts';
import { assertPreviewDeletion, coursePayload, filterCourses, validateUniqueCourse } from './courseModel.ts';
import { createAdminCourseUnit } from './courseApi.ts';
import { adminError } from './adminApi.ts';

const fields = () => ({ code: ' aed ', name: 'Algoritmos', curricularYear: '2', semester: '1', weights: { PROGRAMMING: '0,7', MATHEMATICS_AND_LOGIC: '0.8', DATABASES: '' } });
test('academic weights are sparse decimals, never project percentages or a forced unit sum', () => {
  const body = coursePayload(fields());
  assert.equal(body.code, 'AED');
  assert.deepEqual(body.competencyWeights, { PROGRAMMING: 0.7, MATHEMATICS_AND_LOGIC: 0.8 });
  assert.equal(Object.values(body.competencyWeights).reduce((a, b) => a + b, 0), 1.5);
  assert.equal(body.curricularYear, 2);
});
test('course form rejects invalid fields and respects exact backend bounds', () => {
  for (const change of [{ code: 'BD-1' }, { code: '' }, { name: '' }, { curricularYear: '6' }, { semester: '3' }, { weights: {} }, ...['0', '-0.1', '1.1', 'NaN', '1e-1', '20%'].map((value) => ({ weights: { DATABASES: value } }))]) {
    assert.throws(() => coursePayload({ ...fields(), ...change }));
  }
  assert.equal(coursePayload({ ...fields(), weights: { PROGRAMMING: '1' } }).competencyWeights.PROGRAMMING, 1);
});
test('course search combines case-insensitive code/name and both dropdown filters', () => {
  const { units } = createAdminPreview();
  assert.equal(filterCourses(units, ' bd ', '2', '1').length, 1);
  assert.equal(filterCourses(units, 'gestão', '3', '2').length, 1);
  assert.equal(filterCourses(units, 'bd', '3', 'all').length, 0);
  assert.equal(filterCourses(units, 'missing', 'all', 'all').length, 0);
});
test('duplicate codes and protected academic data remain blocked in the preview', () => {
  const { units } = createAdminPreview();
  const payload = coursePayload({ ...fields(), code: 'bd' });
  assert.throws(() => validateUniqueCourse(units, payload));
  validateUniqueCourse(units, payload, 'demo-bd');
  assert.throws(() => assertPreviewDeletion(units[0]), /registos académicos/);
  assertPreviewDeletion(units[1]);
});
test('confirmed creation serializes exactly the supported DTO, using mocked POST only', async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.EXPO_PUBLIC_STUDYMATCH_API_URL;
  process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = 'http://example.test';
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, 'http://example.test/api/course-units');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), coursePayload(fields()));
    return { ok: true, json: async () => ({ id: 700, ...JSON.parse(options.body) }) };
  };
  try {
    assert.equal((await createAdminCourseUnit(fields())).id, '700');
    assert.equal(calls, 1);
    await assert.rejects(() => createAdminCourseUnit({ ...fields(), weights: {} }));
    assert.equal(calls, 1);
    globalThis.fetch = async () => ({ ok: false, status: 409 });
    await assert.rejects(() => createAdminCourseUnit(fields()), (error) => /código/.test(adminError(error, 'course')));
  } finally { globalThis.fetch = previousFetch; if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_STUDYMATCH_API_URL; else process.env.EXPO_PUBLIC_STUDYMATCH_API_URL = previousUrl; }
});
