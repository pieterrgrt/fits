/*
  Een gemiste training combineren met die van vandaag. Geen database hier, zodat alles te testen is
  (tests/combineren.test.js).

  Uitgangspunten:
  - Je begint met alles en streept steeds de set weg die per minuut het minst oplevert.
    Een set levert minder op naarmate die spiergroep in deze training al meer sets kreeg
    (afnemende meeropbrengst). Daardoor gaat inhalen vooral naar spiergroepen die vandaag niet
    aan bod komen, en levert vandaag vooral sets in van spiergroepen die al boven de 10 zitten.
  - Zware basisoefeningen tellen wat zwaarder; vandaag staat op je schema en telt ook iets zwaarder.
  - Ingehaalde oefeningen: hooguit één set minder dan normaal. Elke oefening minstens 2 sets
    (één losse set loont het omstellen niet). Het wisselslot van de gemiste dag haal je niet in.
  - Per spiergroep hooguit 10 harde sets per training; daarboven levert een set nauwelijks nog
    iets op en kost hij wel herstel. Heeft je schema van vandaag er zelf al meer, dan blijft dat.
  - Hooguit 90 minuten en 30 werksets: daarna gaat de kwaliteit van je sets hard omlaag.
  - Spiergroepen die je morgen traint of die nog niet hersteld zijn, tellen voor inhalen maar half.

  Het voorstel kun je daarna zelf aanpassen (oefening weg of erbij); pasAan controleert die keuze.
*/
import { PER_SLUG } from './oefeningen.js';
import { bijdrage } from './volume.js';
import { OMSTELLEN, optellen, rondMinuten } from './trainingsduur.js';

export { rondMinuten };

export const MAX_MINUTEN = 90;
export const MAX_SETS = 30;
export const MAX_PER_GROEP = 10;
const MIN_SETS = 2;
const AFNAME = 0.1; // elke set van een spiergroep levert iets minder op dan de vorige
const SOORT = { compound: 1.2, isolatie: 1, core: 0.8 };
const VANDAAG = 1.1;
const WISSEL = 0.5; // wisselslot: probeer-plek, het eerste wat inlevert
const VERMIJD = 0.5;

/** Wat de volgende set van een spiergroep oplevert als die er in deze training al n heeft. Boven de 10: nog maar de helft. */
const opbrengst = (n) => (1 / (1 + AFNAME * n)) * (n >= MAX_PER_GROEP ? 0.5 : 1);

/** Minuten voor één set: werk (±40 s, of de tijd bij een plank) plus rust. */
export function setMinuten(slug, repsMax = 12) {
	const o = PER_SLUG[slug];
	const [a, b] = o?.rust ?? [60, 60];
	return ((o?.meet === 'sec' ? repsMax : 40) + (a + b) / 2) / 60;
}

/** Geschatte duur in minuten van een lijst [{ slug, sets, reps_max }], warming-up inbegrepen. */
export const duur = (items) => optellen(items.map((it) => ({ sets: it.sets, setMin: setMinuten(it.slug, it.reps_max) })));

/** Ingehaalde oefening: hooguit één set minder dan normaal, maar minstens 2. */
const inhaalSets = (sets) => Math.max(Math.min(sets, MIN_SETS), sets - 1);

/** Uitvoervolgorde: zware basisoefeningen eerst, dan isolatie, core als laatste; vandaag voor inhalen. */
const RANG = { compound: 0, isolatie: 1, core: 2 };
const volgorde = (a, b) =>
	(RANG[PER_SLUG[a.slug].soort] ?? 1) - (RANG[PER_SLUG[b.slug].soort] ?? 1) ||
	(a.bron === b.bron ? 0 : a.bron === 'vandaag' ? -1 : 1) ||
	(a.positie ?? 0) - (b.positie ?? 0);

/** Wat er van vandaag en de gemiste dag in een combinatie mag: geen dubbele oefening, alleen met gekozen oefening. */
function toegestaan(vandaag, gemist) {
	const slugsVandaag = new Set(vandaag.map((it) => it.slug).filter(Boolean));
	const ok = (it) => it.slug && PER_SLUG[it.slug] && it.sets >= 1;
	return [
		...vandaag.filter(ok).map((it) => ({ ...it, bron: 'vandaag' })),
		...gemist.filter((it) => ok(it) && !slugsVandaag.has(it.slug)).map((it) => ({ ...it, bron: 'inhaal' }))
	];
}

/**
 * vandaag, gemist: items van die dagen [{ id, slug, sets, reps_max, wissel, positie }]
 *   (sets = wat je nu zou doen, dus al met sets_tijdelijk verwerkt)
 * morgen, moe: spiergroep-ids die je morgen traint of nog niet hersteld zijn
 *
 * Geeft { items, minuten, sets, ingehaald, ingeleverd, overgeslagen, opties }:
 *   items:        [{ id, slug, sets, schema, bron: 'vandaag' | 'inhaal' }] in uitvoervolgorde
 *   ingeleverd:   oefeningen van vandaag met minder sets: [{ id, slug, van, naar }] (naar 0 = valt weg)
 *   overgeslagen: oefeningen van de gemiste dag die er niet in zitten: [{ id, slug, reden, groep? }]
 *                 reden: 'vandaag' (zit er al in) | 'wissel' | 'genoeg' (spiergroep vol) | 'tijd'
 *   opties:       alles wat je er zelf bij kunt zetten of uit kunt halen, in uitvoervolgorde:
 *                 [{ id, slug, sets (0 = niet in het voorstel), schema, max (sets als je hem toevoegt), setMin, bron, reden?, groep? }]
 */
export function combineer({ vandaag, gemist, morgen = [], moe = [], maxMinuten = MAX_MINUTEN, maxSets = MAX_SETS }) {
	const vermijd = new Set([...morgen, ...moe]);
	const slugsVandaag = new Set(vandaag.map((it) => it.slug).filter(Boolean));
	const overgeslagen = [];

	const kandidaten = [];
	for (const it of vandaag) {
		if (!it.slug || !PER_SLUG[it.slug] || it.sets < 1) continue;
		kandidaten.push({ ...it, bron: 'vandaag', max: it.sets });
	}
	for (const it of gemist) {
		if (!it.slug || !PER_SLUG[it.slug] || it.sets < 1) continue;
		if (slugsVandaag.has(it.slug)) overgeslagen.push({ id: it.id, slug: it.slug, reden: 'vandaag' });
		else if (it.wissel) overgeslagen.push({ id: it.id, slug: it.slug, reden: 'wissel' });
		else kandidaten.push({ ...it, bron: 'inhaal', max: inhaalSets(it.sets) });
	}
	for (const k of kandidaten) {
		const o = PER_SLUG[k.slug];
		k.bijdrage = bijdrage(k.slug);
		k.setMin = setMinuten(k.slug, k.reps_max);
		k.factor = (SOORT[o.soort] ?? 1) * (k.bron === 'vandaag' ? VANDAAG : 1) * (k.wissel ? WISSEL : 1) * (k.belang ?? 1);
	}

	// Per spiergroep: hooguit 10 sets, of zoveel als je schema van vandaag er zelf al heeft.
	const limiet = {};
	for (const k of kandidaten.filter((k) => k.bron === 'vandaag'))
		for (const [g, f] of Object.entries(k.bijdrage)) limiet[g] = (limiet[g] ?? 0) + f * k.max;
	const grens = (g) => Math.max(MAX_PER_GROEP, limiet[g] ?? 0);

	// Begin met alles (vandaag volledig, inhalen één set minder) en streep steeds de set weg die per
	// minuut het minst oplevert, tot de training past. Wegstrepen kijkt naar de bovenste set van elke
	// spiergroep, dus de uitkomst hangt niet af van de volgorde waarin oefeningen erin kwamen.
	const telling = {};
	for (const k of kandidaten) {
		k.n = k.max;
		for (const [g, f] of Object.entries(k.bijdrage)) telling[g] = (telling[g] ?? 0) + f * k.n;
	}
	const totaalMinuten = () => duur(kandidaten.map((k) => ({ slug: k.slug, sets: k.n, reps_max: k.reps_max })));
	const totaalSets = () => kandidaten.reduce((a, k) => a + k.n, 0);
	const teVeel = (g) => (telling[g] ?? 0) > grens(g);

	/** Wat je verliest als je de bovenste `aantal` sets van k weghaalt. */
	const verlies = (k, aantal) => {
		const t = { ...telling };
		let v = 0;
		for (let i = 0; i < aantal; i++)
			for (const [g, f] of Object.entries(k.bijdrage)) {
				t[g] -= f;
				v += opbrengst(Math.max(0, t[g])) * f * (k.bron === 'inhaal' && vermijd.has(g) ? VERMIJD : 1);
			}
		return v * k.factor;
	};
	/** Eén set eraf, of de hele oefening als er nog maar 2 over zijn (één losse set loont niet). */
	const stap = (k) => {
		const aantal = k.n <= MIN_SETS ? k.n : 1;
		return { aantal, tijd: aantal * k.setMin + (aantal === k.n ? OMSTELLEN : 0) };
	};
	const streep = (k, aantal) => {
		k.n -= aantal;
		for (const [g, f] of Object.entries(k.bijdrage)) telling[g] -= f * aantal;
	};
	const goedkoopste = (lijst) => {
		let beste = null;
		for (const k of lijst) {
			const { aantal, tijd } = stap(k);
			const d = verlies(k, aantal) / tijd;
			if (!beste || d < beste.d) beste = { k, aantal, d };
		}
		return beste;
	};

	for (;;) {
		const actief = kandidaten.filter((k) => k.n > 0);
		// Eerst: geen spiergroep boven de grens door inhalen.
		const vol = Object.keys(telling).find((g) => teVeel(g) && actief.some((k) => k.bron === 'inhaal' && k.bijdrage[g] === 1));
		if (vol) {
			const b = goedkoopste(actief.filter((k) => k.bron === 'inhaal' && k.bijdrage[vol] === 1));
			streep(b.k, b.aantal);
			if (b.k.n === 0) b.k.groep = vol;
			continue;
		}
		if (totaalMinuten() <= maxMinuten && totaalSets() <= maxSets) break;
		const b = goedkoopste(actief);
		if (!b) break;
		streep(b.k, b.aantal);
	}
	const minuten = totaalMinuten();
	const sets = totaalSets();

	for (const k of kandidaten.filter((k) => k.bron === 'inhaal' && k.n === 0))
		overgeslagen.push({ id: k.id, slug: k.slug, ...(k.groep ? { reden: 'genoeg', groep: k.groep } : { reden: 'tijd' }) });

	const gekozen = kandidaten.filter((k) => k.n > 0).sort(volgorde);

	// Om zelf aan te passen: alles uit het voorstel en wat eruit viel, ook het wisselslot van de gemiste dag.
	const waarom = new Map(overgeslagen.map((x) => [x.id, x]));
	const opties = [
		...kandidaten,
		...toegestaan([], gemist)
			.filter((it) => it.wissel && waarom.get(it.id)?.reden === 'wissel')
			.map((it) => ({ ...it, n: 0, max: inhaalSets(it.sets), setMin: setMinuten(it.slug, it.reps_max) }))
	]
		.sort(volgorde)
		.map((k) => ({
			id: k.id,
			slug: k.slug,
			sets: k.n,
			schema: k.sets,
			max: k.max,
			setMin: k.setMin,
			bron: k.bron,
			...(waarom.has(k.id) ? { reden: waarom.get(k.id).reden, groep: waarom.get(k.id).groep } : {})
		}));

	return {
		items: gekozen.map((k) => ({ id: k.id, slug: k.slug, sets: k.n, schema: k.sets, bron: k.bron })),
		minuten: Math.round(minuten),
		sets,
		ingehaald: gekozen.filter((k) => k.bron === 'inhaal').length,
		ingeleverd: [
			...kandidaten.filter((k) => k.bron === 'vandaag' && k.n < k.max).map((k) => ({ id: k.id, slug: k.slug, van: k.max, naar: k.n })),
			// Een wisselslot zonder gekozen apparaat: dat probeer je een andere keer.
			...vandaag.filter((it) => it.wissel && !it.slug && it.sets > 0).map((it) => ({ id: it.id, slug: null, van: it.sets, naar: 0 }))
		],
		overgeslagen,
		opties
	};
}

/**
 * Je eigen aanpassing van een combinatie controleren. keuze: [{ id, sets }] uit vandaag en de gemiste dag;
 * elke oefening hooguit één keer, met 1 tot zoveel sets als je schema er normaal heeft. Geen dubbele
 * oefening (wat vandaag al heeft, haal je niet in). Grenzen voor tijd en spiergroepen gelden hier niet:
 * die laat de pagina zien, maar het is jouw keuze.
 * Geeft { items, minuten, sets, ingehaald } zoals combineer, of null als de keuze niet klopt.
 */
export function pasAan({ vandaag, gemist, keuze }) {
	const mag = new Map(toegestaan(vandaag, gemist).map((it) => [it.id, it]));
	const gekozen = new Map();
	for (const { id, sets } of keuze) {
		const it = mag.get(id);
		if (!it || gekozen.has(id) || !Number.isInteger(sets) || sets < 1 || sets > it.sets) return null;
		gekozen.set(id, { ...it, n: sets });
	}
	if (!gekozen.size) return null;
	const items = [...gekozen.values()].sort(volgorde);
	return {
		items: items.map((k) => ({ id: k.id, slug: k.slug, sets: k.n, schema: k.sets, bron: k.bron })),
		minuten: Math.round(duur(items.map((k) => ({ slug: k.slug, sets: k.n, reps_max: k.reps_max })))),
		sets: items.reduce((a, k) => a + k.n, 0),
		ingehaald: items.filter((k) => k.bron === 'inhaal').length
	};
}

/* ---------- Korter: "ik heb maar 45 minuten" ---------- */

/** Tijden die je bij de start kunt kiezen (alleen die korter zijn dan de hele training). */
export const KORTER = [60, 45, 30];
const EERST = 1; // de eerste oefening van je schema telt bij inkorten dubbel zo zwaar als de laatste

/**
 * Een kortere versie van één training: dezelfde afweging als bij combineren, zonder iets in te
 * halen. Fits streept de sets weg die per minuut het minst opleveren tot de training in
 * `maxMinuten` past. Je schema zet de belangrijkste oefeningen vooraan, dus die tellen zwaarder:
 * zonder dat viel bij Legs B in 30 minuten de Roemeense deadlift weg en bleef de plank staan.
 * Het wisselslot levert eerst in. De volgorde van je schema blijft. Geeft hetzelfde als combineer (items, minuten, sets, ingeleverd).
 */
export function inkorten({ items, maxMinuten }) {
	const positie = new Map(items.map((it, i) => [it.id, it.positie ?? i]));
	const volgorde = [...items].sort((a, b) => positie.get(a.id) - positie.get(b.id));
	const belang = new Map(volgorde.map((it, i) => [it.id, 1 + EERST * (1 - i / Math.max(1, volgorde.length - 1))]));
	const r = combineer({ vandaag: items.map((it) => ({ ...it, belang: belang.get(it.id) })), gemist: [], maxMinuten });
	return { ...r, items: [...r.items].sort((a, b) => positie.get(a.id) - positie.get(b.id)) };
}
