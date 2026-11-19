import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trainingsdatum } from '../src/lib/datum.js';

test('trainingsdatum: vandaag en tot 14 dagen terug', () => {
	assert.equal(trainingsdatum('2026-11-19', '2026-11-19'), '2026-11-19');
	assert.equal(trainingsdatum('2026-11-18', '2026-11-19'), '2026-11-18');
	assert.equal(trainingsdatum('2026-11-05', '2026-11-19'), '2026-11-05');
});

test('trainingsdatum: toekomst, te oud of onzin wordt null', () => {
	assert.equal(trainingsdatum('2026-11-20', '2026-11-19'), null);
	assert.equal(trainingsdatum('2026-11-04', '2026-11-19'), null);
	assert.equal(trainingsdatum('2026-02-30', '2026-11-19'), null);
	assert.equal(trainingsdatum('gisteren', '2026-11-19'), null);
	assert.equal(trainingsdatum(null, '2026-11-19'), null);
});
