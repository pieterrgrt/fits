import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';
import { VERSIE } from '#lib/toestemming.js';
import { veiligNaar } from '#lib/naar.js';
import { gebouwd, opties, startApp, browser } from './app.js';

// Privacy, impressum en de toestemming voor gezondheidsgegevens, tegen de gebouwde app. De tests lopen op volgorde.
let app, db, ik;
const ACCOUNT = { naam: 'Test', email: 'toestemming@fits.test', wachtwoord: 'een-lang-testwachtwoord-42' };

before(async () => {
	if (!gebouwd) return;
	app = await startApp();
	db = new Database(path.join(app.data, 'fits.db'));
	ik = browser(app.basis);
});
after(() => {
	db?.close();
	app?.stop();
});

const antwoorden = () => db.prepare('SELECT antwoord, versie, moment FROM toestemmingen ORDER BY id').all();
const slaap = () => db.prepare('SELECT slaap FROM dagregels').get()?.slaap;
const inloggen = () => ik.formulier('/inloggen?naar=%2Flogboek', { email: ACCOUNT.email, wachtwoord: ACCOUNT.wachtwoord });

test('veiligNaar: alleen paden binnen Fits', () => {
	assert.equal(veiligNaar('/eten?datum=1'), '/eten?datum=1');
	for (const n of ['//evil.test', '/\t/evil.test', '/\\evil.test', 'https://evil.test', '', null]) assert.equal(veiligNaar(n), '/');
});

test('privacy en impressum zonder inloggen, gelinkt vanaf aanmelden', opties, async () => {
	for (const pad of ['/privacy', '/impressum']) {
		const r = await fetch(app.basis + pad, { redirect: 'manual' });
		assert.equal(r.status, 200, pad);
		assert.match(await r.text(), /Marchlewskistraße 63/);
	}
	const aanmelden = await (await ik.get('/registreren')).text();
	assert.match(aanmelden, /href="\/privacy"/);
	assert.match(aanmelden, /href="\/impressum"/);
	const vakje = aanmelden.match(/<input[^>]*name="gezondheid"[^>]*>/)[0];
	assert.doesNotMatch(vakje, /checked/, 'niet vooraf aangevinkt');
});

test('aanmelden met vinkje: vastgelegd met tijdstip en versie', opties, async () => {
	const r = await ik.formulier('/registreren', { ...ACCOUNT, gezondheid: 'ja' });
	assert.equal(r.headers.get('location'), '/?welkom');
	const [a, ...rest] = antwoorden();
	assert.equal(rest.length, 0);
	assert.deepEqual([a.antwoord, a.versie], ['ja', VERSIE]);
	assert.match(a.moment, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
	await ik.formulier('/?/dagregel', { datum: '2026-12-01', slaap: 8 });
	assert.equal(slaap(), 8);
});

test('intrekken: niets nieuws bewaren, wat er staat blijft', opties, async () => {
	const { sleutel } = await (async () => {
		const html = await (await ik.formulier('/gezondheid?/maak', { naam: 'test' })).text();
		return { sleutel: html.match(/fits_[\w-]{32}/)[0] };
	})();
	const stuur = () =>
		fetch(`${app.basis}/api/gezondheid`, {
			method: 'POST',
			headers: { authorization: `Bearer ${sleutel}`, 'content-type': 'application/json' },
			body: JSON.stringify({ slaap_uren: 6, datum: '2026-12-02' })
		});
	assert.equal((await stuur()).status, 200);

	assert.equal((await ik.formulier('/toestemming?/nee')).headers.get('location'), '/account');
	assert.deepEqual(antwoorden().map((a) => a.antwoord), ['ja', 'nee']);

	for (const [pad, velden] of [
		['/voeding?/kcal', { kcal: 2500 }],
		['/fotos?/nieuw', { datum: '2026-12-01' }],
		['/eten?/water', { datum: '2026-12-01', ml: 250 }],
		['/eten?/vasten', { uren: 16 }],
		['/eten/toevoegen?maaltijd=lunch&/snel', { kcal: 100 }]
	]) {
		const r = await ik.formulier(pad, velden);
		assert.equal(r.status, 303, pad);
		assert.match(r.headers.get('location'), /^\/toestemming\?nodig&naar=/, pad);
	}
	for (const [pad, velden] of [
		['/?/dagregel', { datum: '2026-12-01', slaap: 5 }],
		['/zondag?/weekregel', { slaap: 5 }],
		['/eten/doelen', { gewicht: 80 }]
	]) {
		const r = await ik.formulier(pad, velden);
		assert.equal(r.status, 403, pad);
		assert.match(await r.text(), /geen toestemming/, pad);
	}
	assert.equal((await stuur()).status, 403);
	assert.equal(slaap(), 8, 'bestaande gegevens blijven');
	assert.equal(db.prepare('SELECT count(*) AS n FROM weekregels').get().n + db.prepare('SELECT count(*) AS n FROM eetregels').get().n, 0);

	// Leegmaken kan wel, en de rest van de weekregel ook.
	await ik.formulier('/?/dagregel', { datum: '2026-12-01', slaap: '' });
	assert.equal(slaap(), null);
	assert.equal((await ik.formulier('/zondag?/weekregel', { notitie: 'druk' })).status, 200);
	assert.equal((await ik.formulier('/eten/doelen', { gewicht: '', vet: 30 })).status, 200);
	db.prepare('UPDATE dagregels SET water = 500 WHERE datum = ?').run('2026-12-01');
	assert.equal((await ik.formulier('/eten?/water', { datum: '2026-12-01', ml: -250 })).status, 200);
	assert.equal(db.prepare('SELECT water FROM dagregels WHERE datum = ?').get('2026-12-01').water, 250);

	// Formulieren zoals ze geladen worden (voorgevuld), met alleen iets anders dan gezondheid gewijzigd.
	db.prepare("INSERT INTO dagregels (gebruiker_id, datum, slaap, gewicht) VALUES (1, date('now'), 7.3, 80)").run();
	const geladen = async (pad, namen) => {
		const html = await (await ik.get(pad)).text();
		return Object.fromEntries(namen.map((n) => [n, html.match(new RegExp(`<input name="${n}"[^>]*>`))[0].match(/ value="([^"]*)"/)?.[1] ?? '']));
	};
	const week = await geladen('/zondag', ['slaap', 'energie', 'gewicht', 'gemist']);
	assert.equal((await ik.formulier('/zondag?/weekregel', { ...week, notitie: 'nog drukker' })).status, 200);
	const doelen = await geladen('/eten/doelen', ['gewicht', 'onderhoud', 'doel_kcal', 'vet']);
	assert.equal((await ik.formulier('/eten/doelen', { ...doelen, doel_water: 3000 })).status, 200);

	// Weghalen en gewone dingen blijven werken.
	assert.equal((await ik.formulier('/eten?/weg', { id: 1 })).status, 200);
	assert.equal((await ik.formulier('/doelen?/nieuw', { tekst: 'Test' })).status, 200);
	assert.equal((await ik.get('/voeding')).status, 200);
});

test('opnieuw geven kan alleen met het vinkje', opties, async () => {
	assert.equal((await ik.formulier('/toestemming?/geef&naar=%2Feten')).status, 400);
	const r = await ik.formulier('/toestemming?/geef&naar=%2Feten', { gezondheid: 'ja' });
	assert.equal(r.headers.get('location'), '/eten');
	assert.deepEqual(antwoorden().map((a) => a.antwoord), ['ja', 'nee', 'ja']);
	await ik.formulier('/?/dagregel', { datum: '2026-12-01', slaap: 7 });
	assert.equal(slaap(), 7);
});

test('bestaand account: vraag bij inloggen, tot die tijd werkt alles door', opties, async () => {
	db.prepare('DELETE FROM toestemmingen').run(); // zoals een account van vóór migratie 10
	await ik.formulier('/?/dagregel', { datum: '2026-12-01', slaap: 6.5 });
	assert.equal(slaap(), 6.5);

	await ik.formulier('/uitloggen');
	assert.equal((await inloggen()).headers.get('location'), '/toestemming?naar=%2Flogboek');
	assert.match(await (await ik.get('/toestemming?naar=%2Flogboek')).text(), /uitdrukkelijk toestemming/);
	assert.equal(slaap(), 6.5);

	assert.equal((await ik.formulier('/toestemming?/nee&naar=%2Flogboek')).headers.get('location'), '/logboek');
	await ik.formulier('/uitloggen');
	assert.equal((await inloggen()).headers.get('location'), '/logboek', 'na een antwoord niet opnieuw vragen');
});
