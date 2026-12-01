import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gemisteDagen } from '../src/lib/gemist.js';
import { plusDagen } from '../src/lib/datum.js';

// Schema: ma Push A (1), di Pull A (2), wo Legs A (3), do rust (4), vr Upper (5), za Legs B (6), zo rust (7)
const SOORT = { 1: 'gym', 2: 'gym', 3: 'gym', 4: 'rust', 5: 'gym', 6: 'gym', 7: 'rust' };
const SCHEMA = [1, 2, 3, 4, 5, 6, 7];
const VORIGE_MA = '2026-11-23';
const MA = '2026-11-30';

/** Twee weken plan (vorige + deze), met wissels als { datum: dagId }. */
const plan = (wissels = {}) =>
	[...SCHEMA, ...SCHEMA].map((id, i) => {
		const datum = plusDagen(VORIGE_MA, i);
		const d = wissels[datum] ?? id;
		return { datum, dag: { id: d, soort: SOORT[d] } };
	});
/** Trainingen volgens schema op deze datums. */
const gedaanOp = (...datums) => datums.map((datum) => ({ datum, dag_id: plan().find((x) => x.datum === datum).dag.id }));
const ids = (r) => r.map((x) => `${x.datum}:${x.dag.id}`);

const alleVorigeWeek = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28');

test('zaterdag Legs B gemist: maandag aangeboden', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27');
	assert.deepEqual(ids(gemisteDagen({ plan: plan(), vandaag: MA, trainingen, morgen: 2 })), ['2026-11-28:6']);
});

test('vrijdag en zaterdag gemist: maandag allebei, meest recente eerst', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25');
	assert.deepEqual(ids(gemisteDagen({ plan: plan(), vandaag: MA, trainingen, morgen: 2 })), ['2026-11-28:6', '2026-11-27:5']);
});

test('over het weekend: hooguit 3 dagen terug', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-27'); // di Pull A en wo Legs A gemist
	assert.deepEqual(ids(gemisteDagen({ plan: plan(), vandaag: MA, trainingen, morgen: 2 })), ['2026-11-28:6']);
	// woensdag: alleen nog zondag van vorige week (rust), plus maandag en dinsdag van deze week
	const wo = gemisteDagen({ plan: plan(), vandaag: '2026-12-02', trainingen: gedaanOp('2026-11-23'), morgen: 4 });
	assert.deepEqual(ids(wo), ['2026-12-01:2', '2026-11-30:1']);
});

test('dinsdag: zaterdag van vorige week nog wel', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-30');
	assert.deepEqual(ids(gemisteDagen({ plan: plan(), vandaag: '2026-12-01', trainingen, morgen: 3 })), ['2026-11-28:6']);
});

test('later toch gedaan of al ingehaald: niet meer', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27');
	// zondag alsnog Legs B gedaan
	assert.deepEqual(gemisteDagen({ plan: plan(), vandaag: MA, trainingen: [...trainingen, { datum: '2026-11-29', dag_id: 6 }], morgen: 2 }), []);
	// maandag Push A + Legs B gecombineerd, dinsdag niet nog eens
	const di = gemisteDagen({
		plan: plan(),
		vandaag: '2026-12-01',
		trainingen: [...trainingen, { datum: MA, dag_id: 1 }],
		ingehaald: [{ datum: MA, dag_id: 6 }],
		morgen: 3
	});
	assert.deepEqual(di, []);
});

test('morgen of vandaag dezelfde training: niet inhalen', () => {
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27');
	// deze week staat Legs B op dinsdag (wissel): dan doe je hem morgen
	assert.deepEqual(gemisteDagen({ plan: plan({ '2026-12-01': 6 }), vandaag: MA, trainingen, morgen: 6 }), []);
	// of vandaag
	assert.deepEqual(gemisteDagen({ plan: plan({ [MA]: 6 }), vandaag: MA, trainingen, morgen: 2 }), []);
});

test('binnen de week: wat later deze week nog komt, niet (zoals eerst)', () => {
	// maandag Push A gemist en naar vrijdag geschoven
	const p = plan({ '2026-12-04': 1 });
	assert.deepEqual(gemisteDagen({ plan: p, vandaag: '2026-12-01', trainingen: alleVorigeWeek, morgen: 3 }), []);
	// niet geschoven: dinsdag aangeboden
	assert.deepEqual(ids(gemisteDagen({ plan: plan(), vandaag: '2026-12-01', trainingen: alleVorigeWeek, morgen: 3 })), ['2026-11-30:1']);
});

test('op die dag iets anders getraind: niet gemist; rustdagen nooit', () => {
	const trainingen = [...gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27'), { datum: '2026-11-28', dag_id: 5 }];
	assert.deepEqual(gemisteDagen({ plan: plan(), vandaag: MA, trainingen, morgen: 2 }), []);
});

test('dezelfde training twee keer gemist (verschoven): alleen de laatste', () => {
	// Legs B van zaterdag naar zondag geschoven en weer gemist
	const trainingen = gedaanOp('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27');
	const r = gemisteDagen({ plan: plan({ '2026-11-29': 6 }), vandaag: MA, trainingen, morgen: 2 });
	assert.deepEqual(ids(r), ['2026-11-29:6']);
});
