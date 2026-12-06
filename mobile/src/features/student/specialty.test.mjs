import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveSpecialty, specialtyLabels } from './specialty.ts';

test('Carla specialty follows current scores, and changes with refreshed profile', () => {
  const scores = { DATABASES: 60.5, PROGRAMMING: 59.33, MATHEMATICS_AND_LOGIC: 56.69, DESIGN_AND_UX: 50, COMMUNICATION: 50, ORGANISATION_AND_LEADERSHIP: 50 };
  assert.equal(specialtyLabels[deriveSpecialty(scores).primary.key], 'Arquiteto de Dados');
  assert.equal(specialtyLabels[deriveSpecialty(scores).secondary.key], 'Coder');
  assert.equal(deriveSpecialty({ ...scores, COMMUNICATION: 90 }).primary.key, 'COMMUNICATION');
});
test('Diogo complementary tie uses catalog order with explicit tie flag', () => {
  const result = deriveSpecialty({ DESIGN_AND_UX: 100, PROGRAMMING: 75, COMMUNICATION: 75 });
  assert.equal(specialtyLabels[result.primary.key], 'Designer');
  assert.equal(result.secondary.key, 'PROGRAMMING');
  assert.equal(result.tied, true);
  assert.equal(deriveSpecialty({ COMMUNICATION: 75, PROGRAMMING: 75 }).primary.key, 'PROGRAMMING');
});
test('unknown and invalid competencies are excluded while known zero is valid', () => {
  assert.equal(deriveSpecialty(null).primary, null);
  assert.equal(deriveSpecialty({ DATABASES: 100 }, ['DATABASES']).primary, null);
  assert.equal(deriveSpecialty({ DATABASES: NaN, PROGRAMMING: 101, COMMUNICATION: -1 }).primary, null);
  const result = deriveSpecialty({ DATABASES: 0 });
  assert.equal(result.primary.key, 'DATABASES');
  assert.equal(result.secondary, null);
});

test('all competencies have their approved display names', () => {
  assert.deepEqual(Object.values(specialtyLabels), [
    'Coder', 'Estratega', 'Arquiteto de Dados', 'Designer', 'Comunicador', 'Coordenador',
  ]);
});
