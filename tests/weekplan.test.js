import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alleenVandaag, omwisselen, doorschuiven, ingehaald } from '../src/lib/weekplan.js';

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

// Week van 30 nov: ma Push A (1), di Pull A (2), wo Legs A (3), do rust (4), vr Upper (5)
const soorten = { 1: 'gym', 2: 'gym', 3: 'gym', 4: 'rust', 5: 'gym', 6: 'gym', 7: 'rust' };
const week = (ids) => ids.map((id, i) => ({ datum: `2026-1${i < 1 ? '1-30' : `2-0${i}`}`, dag: id ? { id, soort: soorten[id] } : null }));

test('ingehaald: maandag gemist, dinsdag gecombineerd met Pull A', () => {
	const gedaan = [
		{ datum: '2026-12-01', dag_id: 2 }, // de training zelf (Pull A + Push A)
		{ datum: '2026-12-01', dag_id: 1 } // ingehaalde oefeningen uit Push A
	];
	assert.deepEqual(ingehaald(week(plan), gedaan), { '2026-11-30': '2026-12-01' });
});

test('ingehaald: gemist en niet ingehaald, of gewoon gedaan, telt niet', () => {
	assert.deepEqual(ingehaald(week(plan), [{ datum: '2026-12-01', dag_id: 2 }]), {});
	assert.deepEqual(ingehaald(week(plan), [{ datum: '2026-11-30', dag_id: 1 }, { datum: '2026-12-01', dag_id: 1 }]), {});
});

test('ingehaald: alleen later in de week, eerste keer telt; rustdagen nooit', () => {
	const gedaan = [
		{ datum: '2026-12-04', dag_id: 1 },
		{ datum: '2026-12-02', dag_id: 1 },
		{ datum: '2026-12-05', dag_id: 4 }
	];
	assert.deepEqual(ingehaald(week([1, 2, 3, 4, 5, 6, 7]), gedaan), { '2026-11-30': '2026-12-02' });
	// Push A op vrijdag gedaan telt niet als inhalen van een maandag erna (die er niet is).
	assert.deepEqual(ingehaald(week([5, 2, 3, 4, 1, 6, 7]), [{ datum: '2026-11-30', dag_id: 1 }]), {});
});
