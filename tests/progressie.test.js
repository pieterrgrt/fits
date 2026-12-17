import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advies, doelVandaag, volgendGewicht, zwaarderGedaan } from '../src/lib/progressie.js';
import { perGewicht } from '../src/lib/gewicht.js';

const item = (x = {}) => ({ gewicht: 50, eenheid: 'kg', per_stuk: 0, sets: 4, reps_min: 8, reps_max: 12, sinds: '2026-10-01', ...x });
const compound = { soort: 'compound', stap: 'stang' };
const raise = { soort: 'isolatie', stap: 'raise' };
const s = (datum, reps, gewicht = 50, rir = null) => ({ datum, sets: reps.map((r) => ({ gewicht, reps: r, rir })) });

test('bovenkant in alle sets → zwaarder', () => {
	const a = advies(item(), compound, [s('2026-10-20', [12, 12, 12, 12])], '2026-10-25');
	assert.equal(a.soort, 'zwaarder');
	assert.equal(a.nieuw, 52.5);
});

test('niet in alle sets → doorgaan met +1 per set', () => {
	const a = advies(item(), compound, [s('2026-10-20', [12, 11, 10, 9])], '2026-10-25');
	assert.equal(a.soort, 'doorgaan');
	assert.deepEqual(a.doel, [12, 12, 11, 10]);
});

test('alleen tot falen gehaald → nog niet', () => {
	const a = advies(item(), compound, [s('2026-10-20', [12, 12, 12, 12], 50, 0)], '2026-10-25');
	assert.equal(a.soort, 'falen');
});

test('isolatie: laatste set tot falen mag', () => {
	const sessie = { datum: '2026-10-20', sets: [{ gewicht: 35, reps: 15, rir: 1 }, { gewicht: 35, reps: 15, rir: 1 }, { gewicht: 35, reps: 15, rir: 0 }] };
	const a = advies(item({ gewicht: 35, sets: 3, reps_min: 12, reps_max: 15 }), { soort: 'isolatie', stap: 'machine' }, [sessie], '2026-10-25');
	assert.equal(a.soort, 'zwaarder');
	assert.equal(a.nieuw, 37.5);
});

test('raises: hooguit één stap per maand', () => {
	const it = item({ gewicht: 6, per_stuk: 1, sets: 3, reps_min: 12, reps_max: 15, sinds: '2026-10-10' });
	const a = advies(it, raise, [s('2026-10-20', [15, 15, 15], 6)], '2026-10-25');
	assert.equal(a.soort, 'wacht');
	const b = advies({ ...it, sinds: '2026-09-01' }, raise, [s('2026-10-20', [15, 15, 15], 6)], '2026-10-25');
	assert.equal(b.soort, 'zwaarder');
	assert.equal(b.nieuw, 7.5); // dumbbells: 6 bestaat niet echt, volgende is 7,5
});

test('laatste set drie keer gemist → één set minder', () => {
	const sessies = [s('2026-10-20', [10, 9, 8, 6]), s('2026-10-13', [10, 9, 8, 7]), s('2026-10-06', [10, 9, 8, 7])];
	const a = advies(item(), compound, sessies, '2026-10-25');
	assert.equal(a.soort, 'set-minder');
	assert.equal(a.sets, 3);
});

test('sessie met bewust minder sets (ingehaald) telt niet als gemiste laatste set', () => {
	const sessies = [s('2026-10-20', [10, 9, 8]), s('2026-10-13', [10, 9, 8, 7]), s('2026-10-06', [10, 9, 8, 7])];
	assert.notEqual(advies(item(), compound, sessies, '2026-10-25').soort, 'set-minder');
});

test('vier weken stilstand → vervangen', () => {
	const sessies = [s('2026-10-20', [10, 9, 9, 8]), s('2026-09-25', [10, 10, 9, 8])];
	const a = advies(item({ sinds: '2026-09-20' }), compound, sessies, '2026-10-25');
	assert.equal(a.soort, 'vervang');
});

test('zoek gewicht: neemt het zwaarste gewicht met de onderkant', () => {
	const sessie = { datum: '2026-10-20', sets: [{ gewicht: 20, reps: 12 }, { gewicht: 30, reps: 9 }, { gewicht: 35, reps: 6 }] };
	const a = advies(item({ gewicht: null }), compound, [sessie], '2026-10-25');
	assert.equal(a.soort, 'zoek');
	assert.equal(a.nieuw, 30);
});

test('stappen per soort', () => {
	assert.equal(volgendGewicht(item({ gewicht: 37.5 }), { stap: 'machine' }), 40);
	assert.equal(volgendGewicht(item({ gewicht: 60 }), { stap: 'machine' }), 65);
	assert.equal(volgendGewicht(item({ gewicht: 10 }), { stap: 'dumbbell' }), 12.5);
	assert.equal(volgendGewicht(item({ gewicht: 15 }), { stap: 'dumbbell' }), 17.5);
	assert.equal(volgendGewicht(item({ gewicht: 16 }), { stap: 'dumbbell' }), 17.5); // 16 bestaat niet: naar 17,5
	assert.equal(volgendGewicht(item({ gewicht: 7.5 }), { stap: 'raise', apparaat: 'Twee dumbbells' }), 10);
	assert.equal(volgendGewicht(item({ gewicht: 30 }), { stap: 'raise', apparaat: 'Halterstang' }), 31);
	assert.equal(volgendGewicht(item({ gewicht: 20, per_stuk: 1 }), { stap: 'machine' }), 22.5);
	assert.equal(volgendGewicht(item({ gewicht: 360, eenheid: 'lbs' }), { stap: 'machine' }), 370);
	assert.equal(volgendGewicht(item({ gewicht: -20 }), { stap: 'lichaam' }), -15);
});

test('doel vandaag zonder geschiedenis = onderkant', () => {
	assert.deepEqual(doelVandaag(item(), []), [8, 8, 8, 8]);
});

const gedaan = (...paren) => paren.map(([gewicht, reps]) => ({ gewicht, reps, eenheid: 'kg', per_stuk: 0 }));

test('alle sets zwaarder dan het schema → dat gewicht', () => {
	const it = item({ gewicht: 120 });
	assert.equal(zwaarderGedaan(it, gedaan([130, 12], [130, 12], [130, 12], [130, 8])), 130);
	// Opbouwend: het gewicht dat in alle geplande sets lukte; een extra lichte set ervoor maakt niet uit.
	assert.equal(zwaarderGedaan(it, gedaan([125, 12], [130, 10], [135, 9], [135, 8])), 125);
	assert.equal(zwaarderGedaan(it, gedaan([100, 12], [130, 10], [130, 9], [130, 9], [130, 8])), 130);
	// Korter plan van die training
	assert.equal(zwaarderGedaan(it, gedaan([130, 12], [130, 12]), 2), 130);
	// Minder hulp is ook zwaarder
	assert.equal(zwaarderGedaan(item({ gewicht: -20, sets: 2 }), gedaan([-10, 8], [-10, 8])), -10);
});

test('niet alles zwaarder, te weinig reps, lichter of andere eenheid → schema blijft', () => {
	const it = item({ gewicht: 120, sets: 2 });
	assert.equal(zwaarderGedaan(it, gedaan([130, 12])), null);
	assert.equal(zwaarderGedaan(it, gedaan([130, 12], [120, 12])), null);
	assert.equal(zwaarderGedaan(it, gedaan([130, 12], [130, 7])), null);
	assert.equal(zwaarderGedaan(it, gedaan([110, 12], [110, 12])), null);
	assert.equal(zwaarderGedaan(it, gedaan([260, 12], [260, 12]).map((x) => ({ ...x, eenheid: 'lbs' }))), null);
	assert.equal(zwaarderGedaan(item({ gewicht: null }), gedaan([50, 12], [50, 12], [50, 12], [50, 12])), null);
});

test('doel: zwaardere sets tellen mee, lichtere (opwarmen) niet', () => {
	const it = item({ gewicht: 20, reps_min: 6, reps_max: 10 });
	const sessie = { datum: '2026-12-10', sets: [20, 20, 25, 22.5].map((gewicht, n) => ({ gewicht, reps: [12, 10, 6, 10][n], rir: null })) };
	assert.deepEqual(doelVandaag(it, [sessie]), [10, 10, 7, 10]);
	const opwarmen = { datum: '2026-12-10', sets: [{ gewicht: 15, reps: 12 }, { gewicht: 20, reps: 8 }, { gewicht: 20, reps: 7 }] };
	assert.deepEqual(doelVandaag(it, [opwarmen]), [9, 8, 6, 6]);
});

test('vorige keer: sets per gewicht gegroepeerd', () => {
	const sets = [20, 20, 25, 22.5].map((gewicht, n) => ({ gewicht, reps: [12, 10, 6, 10][n] }));
	assert.deepEqual(perGewicht(sets), [{ gewicht: 20, reps: '12/10' }, { gewicht: 25, reps: '6' }, { gewicht: 22.5, reps: '10' }]);
	assert.deepEqual(perGewicht([{ gewicht: null, reps: 8 }, { gewicht: null, reps: 7 }]), [{ gewicht: null, reps: '8/7' }]);
});
