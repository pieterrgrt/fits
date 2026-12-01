import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkorten, duur, KORTER } from '../src/lib/combineren.js';
import { START_DAGEN } from '../src/lib/server/startschema.js';

const DAG = Object.fromEntries(START_DAGEN.map((d) => [d.code, d]));
const items = (code) =>
	DAG[code].items.map((it, i) => ({
		id: 100 + i,
		slug: it.slug ?? (it.wissel ? it.opties[0].slug : null),
		sets: it.sets,
		reps_max: it.max,
		wissel: !!it.wissel,
		positie: i + 1
	}));

for (const code of Object.keys(DAG).filter((c) => DAG[c].items?.length))
	test(`${code}: elke kortere versie past en houdt de volgorde`, () => {
		const alles = items(code);
		const vol = duur(alles);
		for (const m of KORTER.filter((m) => m < vol)) {
			const r = inkorten({ items: alles, maxMinuten: m });
			assert.ok(r.minuten <= m, `${code} ${m}: ${r.minuten} min`);
			assert.ok(r.items.length > 0, `${code} ${m}: niets over`);
			const pos = r.items.map((it) => alles.find((x) => x.id === it.id).positie);
			assert.deepEqual(pos, [...pos].sort((a, b) => a - b), 'volgorde van het schema');
			for (const it of r.items) {
				assert.ok(it.sets >= 2, `${it.slug}: minstens 2 sets`);
				assert.ok(it.sets <= it.schema, `${it.slug}: niet meer dan je schema`);
			}
			assert.equal(r.overgeslagen.length, 0);
		}
	});

test('Pull A in 45 minuten: basisoefeningen blijven, wisselslot levert eerst in', () => {
	const alles = items('pull-a');
	const r = inkorten({ items: alles, maxMinuten: 45 });
	const sets = Object.fromEntries(r.items.map((x) => [x.slug, x.sets]));
	assert.equal(sets['chest-supported-row'], 4, JSON.stringify(sets));
	assert.ok(sets['lat-pulldown'] >= 2, JSON.stringify(sets));
	assert.ok(r.ingeleverd.some((x) => x.slug === 'single-arm-db-row'), 'wisselslot levert in');
	assert.ok(r.sets < alles.reduce((a, x) => a + x.sets, 0));
});

test('Legs B in 30 minuten: de deadlift blijft, de plank niet', () => {
	const r = inkorten({ items: items('legs-b'), maxMinuten: 30 });
	const slugs = r.items.map((x) => x.slug);
	assert.ok(slugs.includes('romanian-deadlift'), slugs.join(', '));
	assert.ok(!slugs.includes('plank'), slugs.join(', '));
});

test('korter tijd, nooit meer sets', () => {
	const alles = items('push-a');
	const [a, b, c] = KORTER.map((m) => inkorten({ items: alles, maxMinuten: m }));
	assert.ok(a.sets >= b.sets && b.sets >= c.sets);
});
