import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combineer, pasAan, duur, MAX_MINUTEN, MAX_SETS, MAX_PER_GROEP } from '../src/lib/combineren.js';
import { START_DAGEN } from '../src/lib/server/startschema.js';
import { bijdrage, groepenVan } from '../src/lib/volume.js';

// Dagen uit het startschema als items; het wisselslot met de eerste optie gekozen.
const DAG = Object.fromEntries(START_DAGEN.map((d) => [d.code, d]));
const items = (code, basis) =>
	DAG[code].items.map((it, i) => ({
		id: basis + i,
		slug: it.slug ?? (it.wissel ? it.opties[0].slug : null),
		sets: it.sets,
		reps_max: it.max,
		wissel: !!it.wissel,
		positie: i + 1
	}));
const groepen = (code) => [...new Set(DAG[code].items.flatMap((it) => (it.slug ? groepenVan(it.slug) : [])))];
const per = (r, bron) => Object.fromEntries(r.items.filter((x) => x.bron === bron).map((x) => [x.slug, x.sets]));

test('maandag Push A gemist, dinsdag Pull A: Pull A blijft, borst/triceps/schouders erbij', () => {
	const r = combineer({ vandaag: items('pull-a', 100), gemist: items('push-a', 200), morgen: groepen('legs-a') });
	assert.ok(r.minuten <= MAX_MINUTEN, `${r.minuten} min`);
	assert.ok(r.sets <= MAX_SETS);
	assert.ok(r.minuten > duur(items('pull-a', 100)), 'langer dan een gewone training');
	const inhaal = per(r, 'inhaal');
	assert.equal(inhaal['bench-press'], 3, 'bench met een set minder');
	assert.ok(inhaal['incline-chest-press'] >= 2);
	// De zware oefeningen van vandaag blijven heel.
	const vandaag = per(r, 'vandaag');
	for (const slug of ['chest-supported-row', 'lat-pulldown', 'pull-up']) assert.equal(vandaag[slug], DAG['pull-a'].items.find((x) => x.slug === slug).sets, slug);
	// Als er iets van vandaag inlevert, dan het wisselslot.
	assert.deepEqual(r.ingeleverd.map((x) => x.slug), ['single-arm-db-row']);
	// Wisselslot van de gemiste dag haal je niet in.
	assert.ok(r.overgeslagen.some((x) => x.slug === 'assisted-dip' && x.reden === 'wissel'));
	// Basisoefeningen eerst.
	assert.equal(r.items[0].slug, 'chest-supported-row');
});

test('ingehaalde oefeningen: hooguit één set minder, minstens 2', () => {
	const r = combineer({ vandaag: items('legs-a', 100), gemist: items('pull-a', 200) });
	for (const it of r.items.filter((x) => x.bron === 'inhaal')) {
		assert.ok(it.sets <= Math.max(2, it.schema - 1), it.slug);
		assert.ok(it.sets >= 2, it.slug);
	}
	for (const it of r.items) assert.ok(it.sets >= 2, it.slug);
});

test('dezelfde oefening niet twee keer', () => {
	const r = combineer({ vandaag: items('push-b', 100), gemist: items('push-a', 200) });
	assert.equal(r.items.filter((x) => x.slug === 'lateral-raise').length, 1);
	assert.ok(r.overgeslagen.some((x) => x.slug === 'lateral-raise' && x.reden === 'vandaag'));
});

test('per spiergroep hooguit 10 sets door inhalen', () => {
	const r = combineer({ vandaag: items('pull-b', 100), gemist: items('pull-a', 200) });
	const telling = {};
	for (const it of r.items) for (const [g, f] of Object.entries(bijdrage(it.slug))) if (f === 1) telling[g] = (telling[g] ?? 0) + it.sets;
	const vandaagRug = items('pull-b', 100).reduce((a, it) => a + (bijdrage(it.slug).rug === 1 ? it.sets : 0), 0);
	assert.ok(telling.rug <= Math.max(MAX_PER_GROEP, vandaagRug));
	assert.ok(r.overgeslagen.some((x) => x.slug === 'lat-pulldown' && x.reden === 'genoeg' && x.groep === 'rug'));
	// Wat wel nog ruimte heeft (achterkant schouder), haal je wel in.
	assert.ok(per(r, 'inhaal')['face-pull'] >= 2);
});

test('spiergroepen die je morgen traint: minder inhalen', () => {
	const zonder = combineer({ vandaag: items('push-a', 100), gemist: items('legs-a', 200) });
	const met = combineer({ vandaag: items('push-a', 100), gemist: items('legs-a', 200), morgen: groepen('legs-b') });
	const benen = (r) => r.items.filter((x) => x.bron === 'inhaal').reduce((a, x) => a + x.sets, 0);
	assert.ok(benen(met) <= benen(zonder));
});

test('past alles ruim, dan levert vandaag niets in', () => {
	const kort = (code, basis) => items(code, basis).slice(0, 3);
	const r = combineer({ vandaag: kort('pull-a', 100), gemist: kort('push-a', 200) });
	assert.deepEqual(r.ingeleverd, []);
	assert.equal(r.ingehaald, 3);
});

test('wisselslot zonder keuze vandaag valt weg en staat bij ingeleverd', () => {
	const vandaag = [...items('pull-a', 100).slice(0, 5), { id: 199, slug: null, sets: 3, reps_max: 15, wissel: true, positie: 6 }];
	const r = combineer({ vandaag, gemist: items('push-a', 200) });
	assert.ok(!r.items.some((x) => x.id === 199));
	assert.ok(r.ingeleverd.some((x) => x.id === 199 && x.naar === 0));
});

test('opties: alles uit het voorstel en wat eruit viel, zonder dubbele oefening', () => {
	const r = combineer({ vandaag: items('pull-a', 100), gemist: items('push-a', 200) });
	for (const it of r.items) assert.equal(r.opties.find((o) => o.id === it.id)?.sets, it.sets, it.slug);
	// Wat wegviel staat er met 0 sets in, zodat je het er weer bij kunt zetten.
	for (const x of r.overgeslagen.filter((x) => x.reden !== 'vandaag')) assert.equal(r.opties.find((o) => o.id === x.id)?.sets, 0, x.slug);
	assert.ok(r.opties.some((o) => o.slug === 'assisted-dip' && o.reden === 'wissel'), 'wisselslot gemiste dag kun je erbij zetten');
	const slugs = r.opties.map((o) => o.slug);
	assert.equal(new Set(slugs).size, slugs.length);
	for (const o of r.opties) assert.ok(o.max >= 1 && o.max <= o.schema && o.setMin > 0, o.slug);
});

test('pasAan: oefening weg en erbij', () => {
	const vandaag = items('pull-a', 100);
	const gemist = items('push-a', 200);
	const r = combineer({ vandaag, gemist });
	const weg = r.items.find((x) => x.bron === 'inhaal');
	const erbij = r.opties.find((o) => o.sets === 0 && o.bron === 'inhaal');
	const keuze = [...r.items.filter((x) => x.id !== weg.id).map(({ id, sets }) => ({ id, sets })), { id: erbij.id, sets: erbij.max }];
	const a = pasAan({ vandaag, gemist, keuze });
	assert.ok(!a.items.some((x) => x.id === weg.id));
	assert.equal(a.items.find((x) => x.id === erbij.id)?.sets, erbij.max);
	assert.equal(a.sets, keuze.reduce((s, x) => s + x.sets, 0));
	// Zelfde volgorde-regels als het voorstel: basisoefeningen eerst.
	assert.equal(a.items[0].slug, 'chest-supported-row');
});

test('pasAan: weigert wat niet klopt', () => {
	const vandaag = items('push-b', 100);
	const gemist = items('push-a', 200);
	const dubbel = gemist.find((x) => x.slug === 'lateral-raise');
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: dubbel.id, sets: 2 }] }), null, 'zit al in vandaag');
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: 999, sets: 2 }] }), null, 'onbekend item');
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: 100, sets: 0 }] }), null, '0 sets');
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: 100, sets: vandaag[0].sets + 1 }] }), null, 'meer dan schema');
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: 100, sets: 2 }, { id: 100, sets: 2 }] }), null, 'twee keer');
	assert.equal(pasAan({ vandaag, gemist, keuze: [] }), null, 'leeg');
	// Alleen vandaag, niets ingehaald: mag, het is dan een kortere training.
	assert.equal(pasAan({ vandaag, gemist, keuze: [{ id: 100, sets: 2 }] }).ingehaald, 0);
});
