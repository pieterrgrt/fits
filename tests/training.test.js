import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';
import { gebouwd, opties, startApp, browser } from './app.js';

/*
  Een hele training met een ingelogde gebruiker, tegen de gebouwde app:
  account maken, uit- en inloggen, training starten, sets loggen (zoals de set-wachtrij ze stuurt),
  afronden, en dat een andere gebruiker er niet bij kan.
  De tests in dit bestand bouwen op elkaar voort en lopen op volgorde.
*/
let app, db, ik, training, items;
const ACCOUNT = { naam: 'Test', email: 'test@fits.test', wachtwoord: 'een-lang-testwachtwoord-42' };

before(async () => {
	if (!gebouwd) return;
	app = await startApp();
	db = new Database(path.join(app.data, 'fits.db'), { readonly: true });
	ik = browser(app.basis);
});

after(() => {
	db?.close();
	app?.stop();
});

const een = (sql, ...a) => db.prepare(sql).get(...a);
const alle = (sql, ...a) => db.prepare(sql).all(...a);
const sets = () => alle('SELECT item_id, slug, nr, gewicht, reps, rir FROM sets WHERE training_id = ? ORDER BY item_id, nr', training);

test('account maken: de eerste gebruiker wordt beheerder en is meteen ingelogd', opties, async () => {
	const r = await ik.formulier('/registreren', ACCOUNT);
	assert.equal(r.status, 303);
	assert.equal(r.headers.get('location'), '/?welkom');
	assert.ok(ik.ingelogd);
	assert.equal(een('SELECT rol FROM gebruikers WHERE email = ?', ACCOUNT.email).rol, 'beheerder');
	assert.ok(een("SELECT count(*) AS n FROM dagen WHERE soort = 'gym'").n > 0, 'startschema klaargezet');

	const thuis = await ik.get('/');
	assert.equal(thuis.status, 200);
	assert.match(await thuis.text(), /Vandaag/);
});

test('uitloggen en weer inloggen', opties, async () => {
	const uit = await ik.formulier('/uitloggen');
	assert.equal(uit.headers.get('location'), '/inloggen');
	assert.ok(!ik.ingelogd);
	assert.equal((await ik.get('/')).headers.get('location'), '/inloggen');

	const fout = await ik.formulier('/inloggen', { email: ACCOUNT.email, wachtwoord: 'fout-wachtwoord-123' });
	assert.equal(fout.status, 400);
	assert.match(await fout.text(), /horen niet bij elkaar/);
	assert.ok(!ik.ingelogd);

	const goed = await ik.formulier('/inloggen?naar=%2Flogboek', { email: ACCOUNT.email.toUpperCase(), wachtwoord: ACCOUNT.wachtwoord });
	assert.equal(goed.status, 303);
	assert.equal(goed.headers.get('location'), '/logboek');
	assert.ok(ik.ingelogd);
	assert.equal((await ik.get('/logboek')).status, 200);
});

test('training starten', opties, async () => {
	const dag = een("SELECT id, titel FROM dagen WHERE soort = 'gym' ORDER BY weekdag LIMIT 1");
	items = alle('SELECT id, slug FROM items WHERE dag_id = ? AND slug IS NOT NULL ORDER BY positie', dag.id);
	assert.ok(items.length >= 2);

	const r = await ik.formulier('/?/start', { dag: dag.id });
	assert.equal(r.status, 303);
	const m = r.headers.get('location').match(/^\/training\/(\d+)$/);
	assert.ok(m, r.headers.get('location'));
	training = Number(m[1]);

	// Nog eens op Start: dezelfde open training, geen tweede.
	const nogEens = await ik.formulier('/?/start', { dag: dag.id });
	assert.equal(nogEens.headers.get('location'), `/training/${training}`);
	assert.equal(een('SELECT count(*) AS n FROM trainingen').n, 1);

	const pagina = await ik.get(`/training/${training}`);
	assert.equal(pagina.status, 200);
	const html = await pagina.text();
	assert.ok(html.includes(dag.titel), 'titel van de dag op de pagina');
	assert.ok(html.includes('?/afronden'), 'afrondknop op de pagina');
	assert.equal(een('SELECT eind FROM trainingen WHERE id = ?', training).eind, null);
});

test('sets loggen, verbeteren en weghalen', opties, async () => {
	const [a, b] = items;
	const pad = `/training/${training}?/set`;
	for (const set of [
		{ item: a.id, nr: 1, gewicht: '52,5', reps: 10, rir: 2 },
		{ item: a.id, nr: 2, gewicht: '52.5', reps: 8, rir: '' },
		{ item: b.id, nr: 1, gewicht: '', reps: 12, rir: 1 }
	]) {
		const r = await ik.actie(pad, set);
		assert.equal(r.type, 'success', r.tekst);
	}
	// Dezelfde set nog eens (verbeterd of dubbel verstuurd uit de wachtrij): overschrijven, niet erbij.
	assert.equal((await ik.actie(pad, { item: a.id, nr: 2, gewicht: '55', reps: 7, rir: 0 })).type, 'success');

	assert.deepEqual(sets(), [
		{ item_id: a.id, slug: a.slug, nr: 1, gewicht: 52.5, reps: 10, rir: 2 },
		{ item_id: a.id, slug: a.slug, nr: 2, gewicht: 55, reps: 7, rir: 0 },
		{ item_id: b.id, slug: b.slug, nr: 1, gewicht: null, reps: 12, rir: 1 }
	]);

	// Weghalen
	const weg = een('SELECT id FROM sets WHERE training_id = ? AND item_id = ? AND nr = 1', training, b.id).id;
	assert.equal((await ik.actie(`/training/${training}?/weg`, { set: weg })).type, 'success');
	assert.equal(sets().length, 2);
});

test('ongeldige sets worden geweigerd', opties, async () => {
	const pad = `/training/${training}?/set`;
	const anderItem = een('SELECT i.id FROM items i JOIN dagen d ON d.id = i.dag_id WHERE i.dag_id != (SELECT dag_id FROM trainingen WHERE id = ?) AND i.slug IS NOT NULL LIMIT 1', training).id;
	for (const [set, melding] of [
		[{ item: items[0].id, nr: 3, gewicht: '50', reps: -1 }, 'Ongeldig aantal reps.'],
		[{ item: items[0].id, nr: 0, gewicht: '50', reps: 8 }, 'Ongeldige set.'],
		[{ item: items[0].id, nr: 3, gewicht: 'veel', reps: 8 }, 'Ongeldig gewicht.'],
		[{ item: anderItem, nr: 1, gewicht: '50', reps: 8 }, 'Onbekende oefening.']
	]) {
		const r = await ik.actie(pad, set);
		assert.equal(r.type, 'failure', JSON.stringify(set));
		assert.equal(r.status, 400);
		assert.ok(r.data.includes(melding), `${melding} in ${r.data}`);
	}
	assert.equal(sets().length, 2);
});

test('uitgelogd een set sturen: niet opgeslagen, wel naar inloggen', opties, async () => {
	const vreemde = browser(app.basis);
	const r = await vreemde.actie(`/training/${training}?/set`, { item: items[0].id, nr: 3, gewicht: '50', reps: 8 });
	assert.notEqual(r.type, 'success');
	assert.match(r.location ?? '', /^\/inloggen/);
	assert.equal(sets().length, 2);
});

test('afronden', opties, async () => {
	const r = await ik.actie(`/training/${training}?/afronden`, { notitie: 'Ging goed', extra: '' });
	assert.equal(r.type, 'redirect', r.tekst);
	assert.equal(r.location, `/logboek/${training}?klaar`);

	const t = een('SELECT eind, notitie FROM trainingen WHERE id = ?', training);
	assert.ok(t.eind, 'eindtijd gezet');
	assert.equal(t.notitie, 'Ging goed');
	assert.equal(sets().length, 2, 'sets blijven bij de training');

	// Afgeronde training openen: naar het logboek.
	assert.equal((await ik.get(`/training/${training}`)).headers.get('location'), `/logboek/${training}`);
	const log = await ik.get(`/logboek/${training}`);
	assert.equal(log.status, 200);
	assert.match(await log.text(), /Ging goed/);

	// Daarna kun je weer een nieuwe training starten.
	const dag = een('SELECT dag_id FROM trainingen WHERE id = ?', training).dag_id;
	const nieuw = await ik.formulier('/?/start', { dag });
	assert.notEqual(nieuw.headers.get('location'), `/training/${training}`);
	const id = Number(nieuw.headers.get('location').split('/').pop());
	assert.equal((await ik.formulier(`/training/${id}?/stoppen`)).headers.get('location'), '/');
	assert.equal(een('SELECT count(*) AS n FROM trainingen').n, 1, 'lege training gestopt en verwijderd');
});

test('een andere gebruiker kan niet bij jouw training', opties, async () => {
	// Uitnodiging rechtstreeks in de database: de beheerpagina is hier niet het onderwerp.
	const schrijf = new Database(path.join(app.data, 'fits.db'));
	schrijf.prepare("INSERT INTO uitnodigingen (code, verloopt) VALUES ('TESTCODE', datetime('now', '+1 day'))").run();
	schrijf.close();

	const ander = browser(app.basis);
	const r = await ander.formulier('/registreren', { naam: 'Ander', email: 'ander@fits.test', wachtwoord: 'nog-een-lang-wachtwoord-7', code: 'testcode' });
	assert.equal(r.status, 303, await r.text());
	assert.equal(een('SELECT rol FROM gebruikers WHERE email = ?', 'ander@fits.test').rol, 'lid');

	assert.equal((await ander.get(`/training/${training}`)).status, 404);
	assert.equal((await ander.get(`/logboek/${training}`)).status, 404);
	const set = await ander.actie(`/training/${training}?/set`, { item: items[0].id, nr: 5, gewicht: '50', reps: 8 });
	assert.notEqual(set.type, 'success');
	assert.equal(sets().length, 2);
});
