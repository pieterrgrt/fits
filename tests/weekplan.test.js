import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alleenVandaag, omwisselen, doorschuiven } from '../src/lib/weekplan.js';

// ma push, di pull, wo legs, do rust, vr upper, za legsB, zo rust
const plan = [1, 2, 3, 4, 5, 6, 7];

test('alleen vandaag: rest van de week blijft', () => {
	assert.deepEqual(alleenVandaag(plan, 2, 2), [1, 2, 2, 4, 5, 6, 7]);
});

test('omwisselen: pull op legdag, legs naar de plek van pull later in de week', () => {
	// woensdag (legs) doe je vrijdag (5); vrijdag krijgt legs
	assert.deepEqual(omwisselen(plan, 2, 5), [1, 2, 5, 4, 3, 6, 7]);
});

test('omwisselen met een dag die al geweest is: alleen vandaag', () => {
	assert.deepEqual(omwisselen(plan, 2, 1), [1, 2, 1, 4, 5, 6, 7]);
});

test('doorschuiven: alles tot de oude plek één dag op', () => {
	assert.deepEqual(doorschuiven(plan, 2, 5), [1, 2, 5, 3, 4, 6, 7]);
});

test('doorschuiven met een dag die niet meer komt: schuift tot zondag', () => {
	assert.deepEqual(doorschuiven(plan, 2, 1), [1, 2, 1, 3, 4, 5, 6]);
});
