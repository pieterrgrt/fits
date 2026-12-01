/*
  Trainingsvolume: harde sets per spiergroep per week. Voor spiergroei is ongeveer 10–20 sets per
  spiergroep per week een goede richting. Een set telt 1 voor de spieren die het werk doen (primair)
  en ½ voor de spieren die meehelpen (secundair). Warming-up telt niet mee.
*/
import { PER_SLUG } from './oefeningen.js';

export const SPIERGROEPEN = [
	{ id: 'borst', naam: 'Borst', spieren: ['borst'] },
	{ id: 'rug', naam: 'Rug', spieren: ['lats', 'midden-rug'] },
	{ id: 'schouder-voor', naam: 'Schouder voor', spieren: ['schouder-voor'] },
	{ id: 'schouder-zij', naam: 'Schouder zij', spieren: ['schouder-zij'] },
	{ id: 'schouder-achter', naam: 'Schouder achter', spieren: ['schouder-achter'] },
	{ id: 'biceps', naam: 'Biceps', spieren: ['biceps'] },
	{ id: 'triceps', naam: 'Triceps', spieren: ['triceps'] },
	{ id: 'quadriceps', naam: 'Quadriceps', spieren: ['quadriceps'] },
	{ id: 'hamstrings', naam: 'Hamstrings', spieren: ['hamstrings'] },
	{ id: 'bil', naam: 'Bil', spieren: ['bil', 'abductoren'] },
	{ id: 'kuiten', naam: 'Kuiten', spieren: ['kuiten'] },
	{ id: 'buik', naam: 'Buik', spieren: ['buik'] }
];
export const BEREIK = [10, 20];

const groepVanSpier = Object.fromEntries(SPIERGROEPEN.flatMap((g) => g.spieren.map((s) => [s, g.id])));

/**
 * Wat één set van een oefening per spiergroep telt: { groep-id: 1 (primair) of ½ (secundair) }.
 * Een spier telt per set maar één keer per groep (rug = lats + midden-rug is samen 1). Warming-up telt niet.
 */
export function bijdrage(slug) {
	const o = PER_SLUG[slug];
	if (!o || o.soort === 'warming-up') return {};
	const prim = new Set(o.spieren.primair.map((m) => groepVanSpier[m]).filter(Boolean));
	const sec = new Set(o.spieren.secundair.map((m) => groepVanSpier[m]).filter((g) => g && !prim.has(g)));
	return Object.fromEntries([...[...prim].map((g) => [g, 1]), ...[...sec].map((g) => [g, 0.5])]);
}

/** sets: [{ slug, reps }] of [{ slug, aantal }] → { groep-id: sets } */
export function volume(sets) {
	const uit = Object.fromEntries(SPIERGROEPEN.map((g) => [g.id, 0]));
	for (const s of sets) {
		if (s.reps === 0) continue;
		const n = s.aantal ?? 1;
		for (const [g, f] of Object.entries(bijdrage(s.slug))) uit[g] += n * f;
	}
	for (const g in uit) uit[g] = Math.round(uit[g] * 2) / 2;
	return uit;
}

export const oordeel = (n) => (n < BEREIK[0] ? 'weinig' : n > BEREIK[1] ? 'veel' : 'goed');

/** De spiergroepen die een oefening echt traint (primair). */
export function groepenVan(slug) {
	const o = PER_SLUG[slug];
	if (!o) return [];
	return [...new Set(o.spieren.primair.map((m) => groepVanSpier[m]).filter(Boolean))];
}

/** Spiergroepen onder de 10 sets die een oefening zou aanvullen (laagste eerst). */
export function vultAan(slug, gepland) {
	return groepenVan(slug)
		.filter((g) => (gepland[g] ?? 0) < BEREIK[0])
		.sort((a, b) => gepland[a] - gepland[b])
		.map((g) => ({ id: g, naam: SPIERGROEPEN.find((x) => x.id === g).naam, sets: gepland[g] }));
}

const half = (n) => Math.round(n * 2) / 2;

/**
 * Wat je deze week per spiergroep tekortkwam door gemiste of ingekorte trainingen.
 * Per gymdag van je schema: gepland volume min wat je van die dag deed (sets van zijn oefeningen,
 * ook als je ze in een andere training inhaalde), per spiergroep niet onder 0. Meer van de ene
 * oefening vult zo een overgeslagen oefening van dezelfde dag aan; een andere dag doet dat niet.
 *
 * dagen: [{ id, titel, datum, items: [{ id, slug, sets }] }] — sets = wat er deze week gepland stond
 * sets:  [{ item_id, slug, reps, dag_id, open }] — dag_id = dag van de training, open = training loopt nog
 * nog:   dag-ids die vandaag of later deze week in je weekplan staan
 *
 * → { dagen: [{ id, titel, datum, status, tekort, rest, totaal }], tekort: { groep: n }, rest: { groep: n } }
 *   status: 'gedaan' | 'ingekort' | 'ingehaald' | 'gemist' | 'nog' | 'bezig'
 *   tekort: wat je misliep; rest: wat er van een nog komende of lopende dag nog kan komen.
 */
export function weekTekort({ dagen, sets, nog = [] }) {
	const komt = new Set(nog);
	const leeg = () => Object.fromEntries(SPIERGROEPEN.map((g) => [g.id, 0]));
	const som = { tekort: leeg(), rest: leeg() };
	const uit = dagen.map((d) => {
		const ids = new Set(d.items.map((it) => it.id));
		const van = sets.filter((s) => ids.has(s.item_id) && s.reps !== 0);
		const gepland = volume(d.items.filter((it) => it.slug).map((it) => ({ slug: it.slug, aantal: it.sets })));
		const gedaan = volume(van);
		const status = van.some((s) => s.open)
			? 'bezig'
			: !van.length
				? komt.has(d.id) ? 'nog' : 'gemist'
				: van.some((s) => s.dag_id !== d.id) ? 'ingehaald' : 'gedaan';
		const soort = status === 'nog' || status === 'bezig' ? 'rest' : 'tekort';
		const verschil = {};
		for (const g in gepland) {
			const n = half(Math.max(0, gepland[g] - gedaan[g]));
			if (n > 0) {
				verschil[g] = n;
				som[soort][g] += n;
			}
		}
		const totaal = half(Object.values(verschil).reduce((a, b) => a + b, 0));
		return {
			id: d.id,
			titel: d.titel,
			datum: d.datum,
			status: status === 'gedaan' && totaal > 0 ? 'ingekort' : status,
			tekort: soort === 'tekort' ? verschil : {},
			rest: soort === 'rest' ? verschil : {},
			totaal: soort === 'tekort' ? totaal : 0
		};
	});
	for (const k in som) for (const g in som[k]) som[k][g] = half(som[k][g]);
	return { dagen: uit, ...som };
}

/**
 * Per spiergroep een regel voor de zondag-check, alleen waar iets te melden is: je liep minstens één set
 * mis, of je komt (met wat er nog gepland staat) onder de 10. Laagste stand eerst.
 * → [{ id, naam, gedaan, verwacht, tekort, gepland, oorzaken: [{ titel, datum, status, n }], nog: [{ titel, datum, status }] }]
 */
export function tekortPerGroep({ gedaan, gepland, dagen, tekort, rest }) {
	return SPIERGROEPEN.map((g) => {
		const verwacht = half(gedaan[g.id] + rest[g.id]);
		return {
			id: g.id,
			naam: g.naam,
			gedaan: gedaan[g.id],
			verwacht,
			tekort: tekort[g.id],
			gepland: gepland[g.id],
			oorzaken: dagen.filter((d) => d.tekort[g.id]).map((d) => ({ titel: d.titel, datum: d.datum, status: d.status, n: d.tekort[g.id] })).sort((a, b) => b.n - a.n),
			nog: dagen.filter((d) => d.rest[g.id]).map((d) => ({ titel: d.titel, datum: d.datum, status: d.status }))
		};
	})
		.filter((r) => r.tekort >= 1 || (r.gepland > 0 && r.verwacht < BEREIK[0]))
		.sort((a, b) => a.verwacht - b.verwacht || b.tekort - a.tekort);
}
