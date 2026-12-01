import { test } from 'node:test';
import assert from 'node:assert/strict';
import { volume, oordeel } from '../src/lib/volume.js';

test('primair telt 1, secundair ½, warming-up en lege sets niet', () => {
	const v = volume([
		{ slug: 'bench-press', reps: 10 },
		{ slug: 'bench-press', reps: 9 },
		{ slug: 'bench-press', reps: 0 },
		{ slug: 'lateral-raise', reps: 12 },
		{ slug: 'scapular-pulldown', reps: 12 }
	]);
	assert.equal(v.borst, 2);
	assert.equal(v.triceps, 1);
	assert.equal(v['schouder-voor'], 1);
	assert.equal(v['schouder-zij'], 1);
	assert.equal(v.rug, 0);
});

test('lats en midden rug in één oefening tellen samen één keer voor Rug', () => {
	assert.equal(volume([{ slug: 'chest-supported-row', reps: 10 }]).rug, 1);
});

test('aantal sets uit een schema', () => {
	assert.equal(volume([{ slug: 'pec-deck', aantal: 3 }]).borst, 3);
	assert.equal(oordeel(8), 'weinig');
	assert.equal(oordeel(14), 'goed');
	assert.equal(oordeel(24), 'veel');
});

import { weekTekort } from '../src/lib/volume.js';

const PUSH = { id: 1, titel: 'Push', datum: '2026-11-23', items: [{ id: 11, slug: 'bench-press', sets: 4 }, { id: 12, slug: 'pec-deck', sets: 3 }] };
const PULL = { id: 2, titel: 'Pull', datum: '2026-11-24', items: [{ id: 21, slug: 'chest-supported-row', sets: 4 }] };
const LEGS = { id: 3, titel: 'Legs', datum: '2026-11-29', items: [{ id: 31, slug: 'pec-deck', sets: 2 }] };
const set = (item_id, slug, dag_id, extra = {}) => ({ item_id, slug, reps: 10, dag_id, open: 0, ...extra });
const keer = (n, s) => Array.from({ length: n }, () => ({ ...s }));

test('weekTekort: gemiste dag telt helemaal, ingekorte dag het verschil', () => {
	const r = weekTekort({ dagen: [PUSH, PULL], sets: [...keer(4, set(11, 'bench-press', 1)), ...keer(1, set(12, 'pec-deck', 1))] });
	const [push, pull] = r.dagen;
	assert.equal(push.status, 'ingekort');
	assert.equal(push.tekort.borst, 2);
	assert.equal(push.tekort.triceps, undefined, 'bench helemaal gedaan');
	assert.equal(pull.status, 'gemist');
	assert.equal(pull.tekort.rug, 4);
	assert.equal(r.tekort.borst, 2);
	assert.equal(r.tekort.rug, 4);
});

test('weekTekort: lege sets tellen niet, extra sets van dezelfde dag vullen aan, andere dag niet', () => {
	const sets = [...keer(7, set(11, 'bench-press', 1)), set(12, 'pec-deck', 1, { reps: 0 }), ...keer(4, set(21, 'chest-supported-row', 2))];
	const r = weekTekort({ dagen: [PUSH, PULL, LEGS], sets });
	assert.equal(r.dagen[0].tekort.borst, undefined, '7 bench vult 3 pec-deck aan voor borst');
	assert.equal(r.dagen[2].status, 'gemist');
	assert.equal(r.tekort.borst, 2, 'de extra bench-sets van Push dekken Legs niet');
});

test('weekTekort: nog geplande en lopende trainingen tellen niet als tekort', () => {
	const r = weekTekort({ dagen: [PUSH, LEGS], sets: [set(11, 'bench-press', 1, { open: 1 })], nog: [3] });
	assert.deepEqual(r.dagen.map((d) => d.status), ['bezig', 'nog']);
	assert.equal(r.tekort.borst, 0);
});

test('weekTekort: ingehaald in een andere training, met een set minder', () => {
	const sets = [...keer(3, set(21, 'chest-supported-row', 1))];
	const r = weekTekort({ dagen: [PULL], sets });
	assert.equal(r.dagen[0].status, 'ingehaald');
	assert.equal(r.dagen[0].tekort.rug, 1);
	assert.deepEqual(r.dagen[0].tekort, { rug: 1, 'schouder-achter': 0.5, biceps: 0.5 });
	assert.equal(r.dagen[0].totaal, 2);
});

test('weekTekort: een vervangen oefening telt via het item mee', () => {
	const r = weekTekort({ dagen: [PULL], sets: keer(4, set(21, 'lat-pulldown', 2)) });
	assert.equal(r.dagen[0].tekort.rug, undefined);
});

import { tekortPerGroep, volume as vol } from '../src/lib/volume.js';

test('weekTekort: wat nog komt staat apart als rest', () => {
	const r = weekTekort({ dagen: [PUSH, LEGS], sets: keer(2, set(11, 'bench-press', 1, { open: 1 })), nog: [3] });
	assert.equal(r.rest.borst, 2 + 3 + 2, 'Push: 2 bench + 3 pec-deck nog; Legs: 2 pec-deck');
	assert.equal(r.tekort.borst, 0);
});

test('tekortPerGroep: "Borst kwam op 6 sets" met de trainingen die het kostten', () => {
	const sets = [...keer(4, set(11, 'bench-press', 1)), ...keer(2, set(31, 'pec-deck', 3))];
	const t = weekTekort({ dagen: [PUSH, PULL, LEGS], sets });
	const regels = tekortPerGroep({ gedaan: vol(sets), gepland: vol([...PUSH.items, ...PULL.items, ...LEGS.items].map((it) => ({ slug: it.slug, aantal: it.sets }))), ...t });
	const borst = regels.find((r) => r.id === 'borst');
	assert.equal(borst.gedaan, 6);
	assert.equal(borst.tekort, 3);
	assert.deepEqual(borst.oorzaken.map((o) => [o.titel, o.status, o.n]), [['Push', 'ingekort', 3]]);
	const rug = regels.find((r) => r.id === 'rug');
	assert.deepEqual(rug.oorzaken.map((o) => [o.titel, o.status, o.n]), [['Pull', 'gemist', 4]]);
	assert.ok(!regels.some((r) => r.id === 'quadriceps'), 'niet gepland en niets gemist: geen regel');
	assert.equal(regels[0].verwacht, 0, 'laagste eerst');
});
