import { een, alle, doe, transactie } from './db.js';
import { oefening } from '#lib/oefeningen.js';
import { advies, doelVandaag, zwaarderGedaan } from '#lib/progressie.js';
import { vandaag as nu, maandag, plusDagen, weekdag } from '#lib/datum.js';
import { combineer, pasAan, inkorten, duur, rondMinuten, KORTER } from '#lib/combineren.js';
import { gemisteDagen as gemist } from '#lib/gemist.js';
import { groepenVan, weekTekort } from '#lib/volume.js';
import { nogNietHersteld, lichteSets } from '#lib/groei.js';
import { ingehaald } from '#lib/weekplan.js';

const leesItem = (x) => ({ ...x, opties: x.opties ? JSON.parse(x.opties) : [], wissel: !!x.wissel, per_stuk: !!x.per_stuk });
const leesDag = (d) => ({ ...d, warmup: d.warmup ? JSON.parse(d.warmup) : null });

export function dagen(gebruikerId) {
	const lijst = alle('SELECT * FROM dagen WHERE gebruiker_id = ? ORDER BY weekdag', gebruikerId).map(leesDag);
	const items = alle(
		'SELECT i.* FROM items i JOIN dagen d ON d.id = i.dag_id WHERE d.gebruiker_id = ? ORDER BY i.positie',
		gebruikerId
	).map(leesItem);
	return lijst.map((d) => ({ ...d, items: items.filter((i) => i.dag_id === d.id) }));
}

export function dag(gebruikerId, weekdagOfId, { opId = false } = {}) {
	const d = een(`SELECT * FROM dagen WHERE gebruiker_id = ? AND ${opId ? 'id' : 'weekdag'} = ?`, gebruikerId, weekdagOfId);
	if (!d) return null;
	return { ...leesDag(d), items: alle('SELECT * FROM items WHERE dag_id = ? ORDER BY positie', d.id).map(leesItem) };
}

/* ---------- Weekplan: welke dag van je schema op welke datum ---------- */

/** De dag die je op deze datum doet: aangepast (planwissels) of volgens je schema. */
export function dagOp(gebruikerId, datum = nu()) {
	const w = een('SELECT dag_id FROM planwissels WHERE gebruiker_id = ? AND datum = ?', gebruikerId, datum);
	return (w && dag(gebruikerId, w.dag_id, { opId: true })) ?? dag(gebruikerId, weekdag(datum));
}

/** Ma–zo van de week van datum: [{ datum, dag: { id, weekdag, code, titel, soort } | null, gewisseld }] */
export function weekplan(gebruikerId, datum = nu()) {
	const ma = maandag(datum);
	const lijst = alle('SELECT id, weekdag, code, titel, soort, focus FROM dagen WHERE gebruiker_id = ?', gebruikerId);
	const wissels = alle('SELECT datum, dag_id FROM planwissels WHERE gebruiker_id = ? AND datum BETWEEN ? AND ?', gebruikerId, ma, plusDagen(ma, 6));
	return Array.from({ length: 7 }, (_, i) => {
		const d = plusDagen(ma, i);
		const basis = lijst.find((x) => x.weekdag === i + 1) ?? null;
		const w = wissels.find((x) => x.datum === d);
		const ander = w && lijst.find((x) => x.id === w.dag_id);
		return { datum: d, dag: ander ?? basis, gewisseld: !!ander && ander.id !== basis?.id };
	});
}

/** Nieuw plan (7 dag-ids, ma–zo) vastleggen vanaf datum; dagen ervoor blijven zoals ze waren. */
export function zetWeekplan(gebruikerId, datum, plan) {
	const ma = maandag(datum);
	const basis = new Map(alle('SELECT id, weekdag FROM dagen WHERE gebruiker_id = ?', gebruikerId).map((x) => [x.weekdag, x.id]));
	transactie(() => {
		for (let i = weekdag(datum) - 1; i < 7; i++) {
			const d = plusDagen(ma, i);
			if (plan[i] == null || plan[i] === basis.get(i + 1)) doe('DELETE FROM planwissels WHERE gebruiker_id = ? AND datum = ?', gebruikerId, d);
			else
				doe(
					'INSERT INTO planwissels (gebruiker_id, datum, dag_id) VALUES (?, ?, ?) ON CONFLICT (gebruiker_id, datum) DO UPDATE SET dag_id = excluded.dag_id',
					gebruikerId, d, plan[i]
				);
		}
	});
}

/** Vanaf datum tot zondag weer je gewone schema. */
export function herstelWeekplan(gebruikerId, datum = nu()) {
	doe('DELETE FROM planwissels WHERE gebruiker_id = ? AND datum BETWEEN ? AND ?', gebruikerId, datum, plusDagen(maandag(datum), 6));
}

/* ---------- Gemiste training inhalen: combineren met vandaag ---------- */

/** Gemiste gymdagen die je vandaag nog kunt inhalen, ook over het weekend heen (zie #lib/gemist.js). Meest recente eerst: [{ datum, dag }] */
export function gemisteDagen(gebruikerId, datum = nu()) {
	const vorige = plusDagen(maandag(datum), -7);
	const plan = [...weekplan(gebruikerId, vorige), ...weekplan(gebruikerId, datum)];
	const trainingen = alle('SELECT datum, dag_id FROM trainingen WHERE gebruiker_id = ? AND datum BETWEEN ? AND ?', gebruikerId, vorige, datum);
	const ingehaald = alle(
		`SELECT t.datum, i.dag_id FROM trainingsitems ti JOIN trainingen t ON t.id = ti.training_id JOIN items i ON i.id = ti.item_id
		 WHERE t.gebruiker_id = ? AND t.datum BETWEEN ? AND ?`,
		gebruikerId, vorige, datum
	);
	const morgen = dagOp(gebruikerId, plusDagen(datum, 1))?.id ?? null;
	return gemist({ plan, vandaag: datum, trainingen, ingehaald, morgen });
}

/** Gemiste gymdagen deze week die je later toch deed of inhaalde: { gemiste datum: datum waarop ingehaald } */
export function ingehaaldeDagen(gebruikerId, datum = nu()) {
	const plan = weekplan(gebruikerId, datum);
	const [ma, zo] = [plan[0].datum, plan[6].datum];
	const gedaan = alle(
		`SELECT datum, dag_id FROM trainingen WHERE gebruiker_id = ? AND eind IS NOT NULL AND datum BETWEEN ? AND ?
		 UNION SELECT t.datum, i.dag_id FROM trainingsitems ti JOIN trainingen t ON t.id = ti.training_id JOIN items i ON i.id = ti.item_id
		 WHERE t.gebruiker_id = ? AND t.eind IS NOT NULL AND t.datum BETWEEN ? AND ?`,
		gebruikerId, ma, zo, gebruikerId, ma, zo
	);
	return ingehaald(plan, gedaan);
}

/** Items van een dag met de sets die je nu zou doen (sets_tijdelijk verwerkt). */
const effectief = (d) => d.items.map((it) => ({ ...it, sets: it.sets_tijdelijk ?? it.sets }));
const groepenVanDag = (d) => [...new Set((d?.soort === 'gym' ? d.items : []).flatMap((it) => (it.slug ? groepenVan(it.slug) : [])))];

/** Voorstel: de training van vandaag gecombineerd met (een deel van) een gemiste dag. Null als dat niet kan. */
export function combinatie(gebruikerId, gemistId, datum = nu()) {
	const vandaag = dagOp(gebruikerId, datum);
	const gemist = dag(gebruikerId, gemistId, { opId: true });
	if (vandaag?.soort !== 'gym' || gemist?.soort !== 'gym' || gemist.id === vandaag.id) return null;
	const moe = nogNietHersteld(recenteSets(gebruikerId), groepenVanDag(gemist), groepenVan).map((h) => h.groep);
	const morgen = groepenVanDag(dagOp(gebruikerId, plusDagen(datum, 1)));
	return { vandaag, gemist, ...combineer({ vandaag: effectief(vandaag), gemist: effectief(gemist), morgen, moe }) };
}

/** Een combinatie zoals je hem zelf aanpaste: keuze [{ id, sets }]. Null als die niet klopt. */
export function eigenCombinatie(gebruikerId, gemistId, keuze, datum = nu()) {
	const vandaag = dagOp(gebruikerId, datum);
	const gemist = dag(gebruikerId, gemistId, { opId: true });
	if (vandaag?.soort !== 'gym' || gemist?.soort !== 'gym' || gemist.id === vandaag.id) return null;
	const c = pasAan({ vandaag: effectief(vandaag), gemist: effectief(gemist), keuze });
	return c && { vandaag, gemist, ...c };
}

export function startCombinatie(gebruikerId, c, datum = nu()) {
	const licht = isLichteWeek(gebruikerId, datum) ? 1 : 0;
	return transactie(() => {
		const id = Number(
			doe('INSERT INTO trainingen (gebruiker_id, dag_id, titel, datum, licht) VALUES (?, ?, ?, ?, ?)', gebruikerId, c.vandaag.id, c.ingehaald ? `${c.vandaag.titel} + ${c.gemist.titel}` : c.vandaag.titel, datum, licht)
				.lastInsertRowid
		);
		c.items.forEach((it, i) => doe('INSERT INTO trainingsitems (training_id, item_id, positie, sets) VALUES (?, ?, ?, ?)', id, it.id, i + 1, it.sets));
		return id;
	});
}

/* ---------- Korter: "ik heb maar 45 minuten" ---------- */

/**
 * Kortere versies van een dag: [{ minuten (de gekozen tijd), items, sets, ingeleverd }] voor elke tijd uit KORTER die
 * korter is dan de hele training. In een lichte week rekent het met de lichte sets.
 */
export function korterOpties(gebruikerId, dagId, datum = nu()) {
	const d = dag(gebruikerId, dagId, { opId: true });
	if (d?.soort !== 'gym') return [];
	const licht = isLichteWeek(gebruikerId, datum);
	const items = d.items.map((it) => {
		const s = it.sets_tijdelijk ?? it.sets;
		return { ...it, normaal: s, sets: licht ? lichteSets(s) : s };
	});
	const vol = rondMinuten(duur(items.filter((it) => it.slug)));
	const normaal = new Map(items.map((it) => [it.id, it.normaal]));
	return KORTER.filter((m) => m < vol)
		.map((m) => ({ ...inkorten({ items, maxMinuten: m }), minuten: m }))
		.filter((k) => k.ingeleverd.length && k.items.length)
		.map((k) => ({ ...k, items: k.items.map((it) => ({ ...it, normaal: normaal.get(it.id) })) }));
}

/** Start de kortere versie: het plan per oefening gaat in trainingsitems, net als bij combineren. */
export function startKorter(gebruikerId, dagId, k, datum = nu()) {
	const d = dag(gebruikerId, dagId, { opId: true });
	const licht = isLichteWeek(gebruikerId, datum) ? 1 : 0;
	return transactie(() => {
		const id = Number(
			doe('INSERT INTO trainingen (gebruiker_id, dag_id, titel, datum, licht) VALUES (?, ?, ?, ?, ?)', gebruikerId, d.id, `${d.titel} · ${k.minuten} min`, datum, licht)
				.lastInsertRowid
		);
		// De trainingspagina halveert in een lichte week zelf; sla dus het aantal op dat daar weer op uitkomt.
		k.items.forEach((it, i) =>
			doe('INSERT INTO trainingsitems (training_id, item_id, positie, sets) VALUES (?, ?, ?, ?)', id, it.id, i + 1, licht ? Math.min(it.normaal, it.sets * 2) : it.sets)
		);
		return id;
	});
}

/** De oefeningen van een gecombineerde of kortere training, met de dag waar ze vandaan komen. Leeg bij een gewone training. */
export const trainingsplan = (trainingId) =>
	alle(
		`SELECT ti.item_id, ti.sets, d.id AS dag_id, d.titel AS dag_titel FROM trainingsitems ti
		 JOIN items i ON i.id = ti.item_id JOIN dagen d ON d.id = i.dag_id
		 WHERE ti.training_id = ? ORDER BY ti.positie`,
		trainingId
	);

export function item(gebruikerId, itemId) {
	const x = een('SELECT i.* FROM items i JOIN dagen d ON d.id = i.dag_id WHERE i.id = ? AND d.gebruiker_id = ?', itemId, gebruikerId);
	return x ? leesItem(x) : null;
}

/**
 * Eerdere sessies van een oefening, nieuwste eerst: [{ training_id, datum, sets }].
 * Trainingen in een lichte week tellen niet mee: daar ga je bewust minder ver.
 */
export function geschiedenis(gebruikerId, slug, { limiet = 12, behalve = null } = {}) {
	const rijen = alle(
		`SELECT s.*, t.datum FROM sets s JOIN trainingen t ON t.id = s.training_id
		 WHERE t.gebruiker_id = ? AND s.slug = ? AND t.id IN (
			SELECT t2.id FROM trainingen t2 JOIN sets s2 ON s2.training_id = t2.id
			WHERE t2.gebruiker_id = ? AND s2.slug = ? AND t2.id IS NOT ? AND t2.licht = 0
			GROUP BY t2.id ORDER BY t2.datum DESC, t2.id DESC LIMIT ?)
		 ORDER BY t.datum DESC, t.id DESC, s.nr`,
		gebruikerId, slug, gebruikerId, slug, behalve, limiet
	);
	const perTraining = new Map();
	for (const r of rijen) {
		if (!perTraining.has(r.training_id)) perTraining.set(r.training_id, { training_id: r.training_id, datum: r.datum, sets: [] });
		perTraining.get(r.training_id).sets.push(r);
	}
	return [...perTraining.values()];
}

export function adviesVoor(gebruikerId, it, vandaag = nu()) {
	if (!it.slug) return { soort: 'kies', tekst: 'Kies zondag een apparaat voor het wisselslot.' };
	return advies(it, oefening(it.slug), geschiedenis(gebruikerId, it.slug), vandaag);
}

export const doelVoor = (gebruikerId, it, behalve) => doelVandaag(it, geschiedenis(gebruikerId, it.slug, { behalve }));

/* ---------- Trainingen ---------- */

/**
 * Trainingen die je vergat af te ronden: na 4 uur sluit Fits ze. Met sets: afgerond op het moment van
 * de laatste set. Zonder sets: weg.
 */
export function sluitVergeten(gebruikerId) {
	transactie(() => {
		const oud = alle("SELECT id FROM trainingen WHERE gebruiker_id = ? AND eind IS NULL AND begin < datetime('now', '-4 hours')", gebruikerId);
		for (const { id } of oud) {
			const laatste = een('SELECT max(gemaakt) AS t FROM sets WHERE training_id = ?', id).t;
			if (laatste) {
				doe("UPDATE trainingen SET eind = ?, notitie = coalesce(notitie, 'Automatisch afgerond') WHERE id = ?", laatste, id);
				neemGewichtenOver(gebruikerId, id);
			} else doe('DELETE FROM trainingen WHERE id = ?', id);
		}
	});
}

export function openTraining(gebruikerId) {
	sluitVergeten(gebruikerId);
	return een('SELECT * FROM trainingen WHERE gebruiker_id = ? AND eind IS NULL ORDER BY id DESC LIMIT 1', gebruikerId);
}

export const training = (gebruikerId, id) => een('SELECT * FROM trainingen WHERE id = ? AND gebruiker_id = ?', id, gebruikerId);

export const setsVan = (trainingId) => alle('SELECT * FROM sets WHERE training_id = ? ORDER BY id', trainingId);

export function startTraining(gebruikerId, dagId, datum = nu()) {
	const d = dag(gebruikerId, dagId, { opId: true });
	if (!d) return null;
	const licht = isLichteWeek(gebruikerId, datum) ? 1 : 0;
	const { lastInsertRowid } = doe('INSERT INTO trainingen (gebruiker_id, dag_id, titel, datum, licht) VALUES (?, ?, ?, ?, ?)', gebruikerId, d.id, d.titel, datum, licht);
	return Number(lastInsertRowid);
}

export function trainingen(gebruikerId, { limiet = 30, voor = null } = {}) {
	const lijst = alle(
		`SELECT * FROM trainingen WHERE gebruiker_id = ? AND eind IS NOT NULL ${voor ? 'AND datum < ?' : ''}
		 ORDER BY datum DESC, id DESC LIMIT ?`,
		...[gebruikerId, ...(voor ? [voor] : []), limiet]
	);
	if (!lijst.length) return [];
	const sets = alle(`SELECT * FROM sets WHERE training_id IN (${lijst.map(() => '?').join(',')}) ORDER BY id`, ...lijst.map((t) => t.id));
	return lijst.map((t) => ({ ...t, sets: sets.filter((s) => s.training_id === t.id) }));
}

/** Sets van een training per oefening, in de volgorde waarin ze gedaan zijn. */
export function perOefening(sets) {
	const groepen = [];
	for (const s of sets) {
		let g = groepen.find((x) => x.slug === s.slug && x.item_id === s.item_id);
		if (!g) groepen.push((g = { slug: s.slug, item_id: s.item_id, sets: [] }));
		g.sets.push(s);
	}
	for (const g of groepen) g.sets.sort((a, b) => a.nr - b.nr);
	return groepen;
}

/* ---------- Schema aanpassen ---------- */

export function zetGewicht(gebruikerId, itemId, nieuw, { reden = 'zondag-check', datum = nu() } = {}) {
	const it = item(gebruikerId, itemId);
	if (!it) return false;
	transactie(() => {
		doe('UPDATE items SET gewicht = ?, sinds = ?, sets_tijdelijk = NULL WHERE id = ?', nieuw, datum, itemId);
		doe('INSERT INTO wijzigingen (item_id, datum, oud, nieuw, reden) VALUES (?, ?, ?, ?, ?)', itemId, datum, it.gewicht, nieuw, reden);
	});
	return true;
}

const redenTraining = (trainingId) => `training ${trainingId}`;

/**
 * Na het afronden: deed je een oefening helemaal op een hoger gewicht dan het schema, dan wordt dat het
 * schemagewicht. Zo kloppen het doel en de zondag-check de volgende keer. Nooit omlaag, niet in een lichte
 * week, en niet als je het schemagewicht na deze training nog hebt aangepast.
 */
export function neemGewichtenOver(gebruikerId, trainingId) {
	const t = training(gebruikerId, trainingId);
	if (!t || t.licht) return;
	const plan = new Map(trainingsplan(t.id).map((p) => [p.item_id, p.sets]));
	transactie(() => {
		for (const g of perOefening(setsVan(t.id))) {
			const it = g.item_id ? item(gebruikerId, g.item_id) : null;
			// Alleen vandaag vervangen: andere oefening, dus het schema blijft zoals het is.
			if (!it || it.slug !== g.slug || (it.sinds && it.sinds > t.datum)) continue;
			const nieuw = zwaarderGedaan(it, g.sets, plan.get(it.id));
			if (nieuw != null) zetGewicht(gebruikerId, it.id, nieuw, { reden: redenTraining(t.id), datum: t.datum });
		}
	});
}

/** Welke schemagewichten door deze training omhooggingen. */
export const overgenomen = (gebruikerId, trainingId) =>
	alle(
		`SELECT w.oud, w.nieuw, i.slug, i.eenheid, i.per_stuk FROM wijzigingen w
		 JOIN items i ON i.id = w.item_id JOIN dagen d ON d.id = i.dag_id
		 WHERE d.gebruiker_id = ? AND w.reden = ? ORDER BY w.id`,
		gebruikerId, redenTraining(trainingId)
	);

/* ---------- Week ---------- */

export function week(gebruikerId, datum = nu()) {
	const ma = maandag(datum);
	const zo = plusDagen(ma, 6);
	return {
		maandag: ma,
		zondag: zo,
		trainingen: alle('SELECT id, datum, titel, extra FROM trainingen WHERE gebruiker_id = ? AND eind IS NOT NULL AND datum BETWEEN ? AND ? ORDER BY datum', gebruikerId, ma, zo),
		dagregels: alle('SELECT * FROM dagregels WHERE gebruiker_id = ? AND datum BETWEEN ? AND ? ORDER BY datum', gebruikerId, ma, zo),
		activiteiten: alle('SELECT * FROM activiteiten WHERE gebruiker_id = ? AND datum BETWEEN ? AND ? ORDER BY begin', gebruikerId, ma, zo),
		weekregel: een('SELECT * FROM weekregels WHERE gebruiker_id = ? AND week = ?', gebruikerId, ma)
	};
}

/**
 * Sets die je deze week per spiergroep misliep door gemiste of ingekorte gymdagen (zie weekTekort).
 * Gepland = je schema met tijdelijk minder sets, in een lichte week de helft. Dagen die vandaag of later
 * deze week nog in je weekplan staan tellen pas mee als je eraan begint.
 */
export function tekortDezeWeek(gebruikerId, datum = nu()) {
	const plan = weekplan(gebruikerId, datum);
	const licht = isLichteWeek(gebruikerId, datum);
	const dagenGym = dagen(gebruikerId).filter((d) => d.soort === 'gym');
	const sets = alle(
		`SELECT s.item_id, s.slug, s.reps, t.dag_id, t.eind IS NULL AS open FROM sets s JOIN trainingen t ON t.id = s.training_id
		 WHERE t.gebruiker_id = ? AND t.datum BETWEEN ? AND ?`,
		gebruikerId, plan[0].datum, plan[6].datum
	);
	return weekTekort({
		dagen: dagenGym.map((d) => ({
			id: d.id,
			titel: d.titel,
			datum: plan.find((x) => x.dag?.id === d.id)?.datum ?? plusDagen(plan[0].datum, d.weekdag - 1),
			items: d.items.map((it) => {
				const n = it.sets_tijdelijk ?? it.sets;
				return { id: it.id, slug: it.slug, sets: licht ? lichteSets(n) : n };
			})
		})),
		sets,
		nog: plan.slice(weekdag(datum) - 1).map((x) => x.dag?.id).filter(Boolean)
	});
}

export const dagregel = (gebruikerId, datum = nu()) =>
	een('SELECT * FROM dagregels WHERE gebruiker_id = ? AND datum = ?', gebruikerId, datum) ?? { datum };

export function laatsteGewicht(gebruikerId) {
	return (
		een('SELECT gewicht, datum FROM dagregels WHERE gebruiker_id = ? AND gewicht IS NOT NULL ORDER BY datum DESC LIMIT 1', gebruikerId) ??
		een('SELECT gewicht, week AS datum FROM weekregels WHERE gebruiker_id = ? AND gewicht IS NOT NULL ORDER BY week DESC LIMIT 1', gebruikerId)
	);
}

/* ---------- Oefening vervangen ---------- */

/**
 * Wat er op een plek komt als je een oefening vervangt: gewicht van de vorige keer dat je hem deed
 * (anders zoek gewicht), en een rep-range die bij de soort oefening past.
 */
export function vervanging(gebruikerId, it, slug) {
	const o = oefening(slug);
	const oud = it.slug ? oefening(it.slug) : null;
	const vorige = geschiedenis(gebruikerId, slug, { limiet: 1 })[0]?.sets ?? [];
	const zwaarste = vorige.reduce((a, s) => (s.gewicht != null && (a == null || s.gewicht > a.gewicht) ? s : a), null);
	let [min, max] = [it.reps_min, it.reps_max];
	if (!oud || oud.soort !== o.soort || oud.meet !== o.meet) {
		[min, max] = o.meet === 'sec' ? [45, 45] : o.soort === 'compound' ? [8, 12] : [12, 15];
	}
	return {
		slug,
		gewicht: zwaarste?.gewicht ?? (o.stap === 'lichaam' || o.stap === 'tijd' ? 0 : null),
		eenheid: zwaarste?.eenheid ?? (oud?.stap === o.stap ? it.eenheid : 'kg'),
		per_stuk: zwaarste ? zwaarste.per_stuk : o.stap === 'dumbbell' ? 1 : 0,
		reps_min: min,
		reps_max: max,
		notitie: it.wissel ? (it.opties.find((x) => x.slug === slug)?.hint ?? null) : null
	};
}

export function vervang(gebruikerId, it, slug) {
	const v = vervanging(gebruikerId, it, slug);
	doe(
		'UPDATE items SET slug = ?, gewicht = ?, eenheid = ?, per_stuk = ?, reps_min = ?, reps_max = ?, notitie = ?, sinds = NULL, sets_tijdelijk = NULL WHERE id = ?',
		v.slug, v.gewicht, v.eenheid, v.per_stuk ? 1 : 0, v.reps_min, v.reps_max, v.notitie, it.id
	);
	return v;
}

/* ---------- Groei ---------- */

export const isLichteWeek = (gebruikerId, datum = nu()) =>
	!!een('SELECT 1 FROM lichte_weken WHERE gebruiker_id = ? AND week = ?', gebruikerId, maandag(datum));

export const laatsteLichteWeek = (gebruikerId) =>
	een('SELECT max(week) AS w FROM lichte_weken WHERE gebruiker_id = ?', gebruikerId).w;

/** Hoogste geschatte maximum (Epley) dat je ooit haalde op een oefening, eventueel zonder één training. */
export const besteE1rm = (gebruikerId, slug, behalve = null) =>
	een(
		`SELECT max(s.gewicht * (1 + s.reps / 30.0)) AS m FROM sets s JOIN trainingen t ON t.id = s.training_id
		 WHERE t.gebruiker_id = ? AND s.slug = ? AND s.gewicht > 0 AND s.reps BETWEEN 1 AND 20 AND t.id IS NOT ?`,
		gebruikerId, slug, behalve
	).m ?? 0;

/** Sets van de laatste uren, voor herstel per spiergroep. */
export const recenteSets = (gebruikerId, uren = 48) =>
	alle(
		`SELECT s.slug, s.gemaakt FROM sets s JOIN trainingen t ON t.id = s.training_id
		 WHERE t.gebruiker_id = ? AND s.reps > 0 AND s.gemaakt > datetime('now', ?)`,
		gebruikerId, `-${uren} hours`
	);

/** Wegingen (oudste eerst) uit dagregels, aangevuld met weekregels. */
export const wegingen = (gebruikerId, vanaf) =>
	alle(
		`SELECT datum, gewicht FROM dagregels WHERE gebruiker_id = ? AND gewicht IS NOT NULL AND datum >= ?
		 UNION ALL
		 SELECT week AS datum, gewicht FROM weekregels w WHERE gebruiker_id = ? AND gewicht IS NOT NULL AND week >= ?
		   AND NOT EXISTS (SELECT 1 FROM dagregels d WHERE d.gebruiker_id = w.gebruiker_id AND d.datum = w.week AND d.gewicht IS NOT NULL)
		 ORDER BY datum`,
		gebruikerId, vanaf, gebruikerId, vanaf
	);
