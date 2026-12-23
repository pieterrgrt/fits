import { fail, redirect } from '@sveltejs/kit';
import { doe } from '#lib/server/db.js';
import * as data from '#lib/server/data.js';
import { magWaarden, GEEN_TOESTEMMING } from '#lib/server/toestemming.js';
import * as eten from '#lib/server/eten.js';
import { doelenVan } from '#lib/server/etendoelen.js';
import { vandaag, weekdag, plusDagen } from '#lib/datum.js';
import { MANIEREN } from '#lib/weekplan.js';
import { rondMinuten, duur, MAX_MINUTEN, MAX_SETS } from '#lib/combineren.js';
import { oefening } from '#lib/oefeningen.js';
import { nogNietHersteld, lichteSets } from '#lib/groei.js';
import { groepenVan, SPIERGROEPEN } from '#lib/volume.js';

const naamVan = (slug) => (slug ? (oefening(slug)?.naam ?? slug) : 'Wisselslot');
const REDEN = {
	vandaag: () => 'zit al in vandaag',
	wissel: () => 'wisselslot',
	genoeg: (x) => `${SPIERGROEPEN.find((g) => g.id === x.groep)?.naam ?? x.groep} heeft al genoeg sets`,
	tijd: () => 'past niet meer'
};

/** Voorstellen om een gemiste dag (ook van vorig weekend) in te halen bij de training van vandaag. */
function combinaties(g, d) {
	return data
		.gemisteDagen(g.id, d)
		.map(({ datum, dag }) => {
			const c = data.combinatie(g.id, dag.id, d);
			if (!c?.ingehaald) return null;
			return {
				dagId: dag.id,
				titel: dag.titel,
				datum,
				minuten: rondMinuten(c.minuten),
				sets: c.sets,
				max: { minuten: MAX_MINUTEN, sets: MAX_SETS },
				items: c.items.map((it) => ({ ...it, naam: naamVan(it.slug), uit: it.bron === 'inhaal' ? dag.titel : null })),
				ingeleverd: c.ingeleverd.map((x) => ({ naam: naamVan(x.slug), van: x.van, naar: x.naar, slug: x.slug })),
				overgeslagen: c.overgeslagen.map((x) => ({ naam: naamVan(x.slug), reden: REDEN[x.reden](x), kan: x.reden !== 'vandaag' })),
				// Om zelf aan te passen: wat erin zit en wat je erbij kunt zetten.
				opties: c.opties.map((x) => ({ ...x, naam: naamVan(x.slug), uit: x.bron === 'inhaal' ? dag.titel : null, reden: x.reden ? REDEN[x.reden](x) : null }))
			};
		})
		.filter(Boolean);
}

export const load = ({ locals }) => {
	const g = locals.gebruiker;
	const d = vandaag();
	const dagVanVandaag = data.dagOp(g.id, d);
	const week = data.week(g.id, d);
	const alleDagen = data.dagen(g.id);
	const open = data.openTraining(g.id);
	const items = (dagVanVandaag?.items ?? []).map((it) => {
		const o = it.slug ? oefening(it.slug) : null;
		return { ...it, naam: o?.naam ?? 'Wisselslot', kort: o?.kort, advies: data.adviesVoor(g.id, it, d) };
	});
	// Herstel: spiergroepen die je vandaag traint en de laatste 48 uur al zwaar hebt gedaan.
	const herstel = dagVanVandaag?.soort === 'gym' && !open && !week.trainingen.some((t) => t.datum === d)
		? nogNietHersteld(data.recenteSets(g.id), [...new Set(items.flatMap((it) => (it.slug ? groepenVan(it.slug) : [])))], groepenVan).map((h) => ({
				...h,
				naam: SPIERGROEPEN.find((x) => x.id === h.groep).naam
			}))
		: [];
	const licht = data.isLichteWeek(g.id, d);
	if (licht) for (const it of items) it.sets_tijdelijk = lichteSets(it.sets_tijdelijk ?? it.sets);
	const gewicht = data.laatsteGewicht(g.id)?.gewicht ?? g.gewicht;
	const gedaanVandaag = week.trainingen.find((t) => t.datum === d)?.id ?? null;
	return {
		titel: 'Vandaag',
		datum: d,
		dag: dagVanVandaag && { ...dagVanVandaag, items },
		gisteren: data.dagOp(g.id, plusDagen(d, -1)),
		morgen: data.dagOp(g.id, plusDagen(d, 1)),
		weekplan: data.weekplan(g.id, d),
		ingehaald: data.ingehaaldeDagen(g.id, d),
		week,
		weekschema: alleDagen.map(({ id, weekdag, titel, soort, code }) => ({ id, weekdag, titel, soort, code })),
		open,
		dagregel: data.dagregel(g.id, d),
		eten: eten.dag(g.id, d).totaal,
		etenDoelen: doelenVan(g.id),
		gewicht,
		onderhoud: g.onderhoud,
		herstel,
		licht,
		gedaanVandaag,
		korter: !open && !gedaanVandaag && dagVanVandaag?.soort === 'gym'
			? data.korterOpties(g.id, dagVanVandaag.id, d).map((k) => ({
					minuten: k.minuten,
					sets: k.sets,
					perItem: Object.fromEntries(k.items.map((it) => [it.id, it.sets]))
				}))
			: [],
		minuten: dagVanVandaag?.soort === 'gym' ? rondMinuten(duur(items.filter((it) => it.slug).map((it) => ({ ...it, sets: it.sets_tijdelijk ?? it.sets })))) : null,
		combinaties: !open && !gedaanVandaag && dagVanVandaag?.soort === 'gym' ? combinaties(g, d) : []
	};
};

const getalOfNull = (v, min, max) => {
	if (v == null || v === '') return null;
	const n = Number(String(v).replace(',', '.'));
	return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};

export const actions = {
	start: async ({ request, locals }) => {
		const f = await request.formData();
		const open = data.openTraining(locals.gebruiker.id);
		if (open) redirect(303, `/training/${open.id}`);
		// Weinig tijd? Dan de kortere versie die je koos.
		const minuten = Number(f.get('minuten'));
		if (minuten) {
			const d = vandaag();
			const dagId = Number(f.get('dag'));
			const k = data.korterOpties(locals.gebruiker.id, dagId, d).find((x) => x.minuten === minuten);
			if (!k) return fail(400, { fout: `Een versie van ${minuten} minuten is er niet.` });
			redirect(303, `/training/${data.startKorter(locals.gebruiker.id, dagId, k, d)}`);
		}
		const id = data.startTraining(locals.gebruiker.id, Number(f.get('dag')));
		if (!id) return fail(400, { fout: 'Die dag bestaat niet.' });
		redirect(303, `/training/${id}`);
	},
	anders: async ({ request, locals }) => {
		// Andere training vandaag, en wat er met de rest van de week gebeurt: alleen vandaag, omwisselen of doorschuiven.
		const g = locals.gebruiker;
		const f = await request.formData();
		if (data.openTraining(g.id)) return fail(400, { andersFout: 'Rond eerst je training van nu af.' });
		const d = vandaag();
		const keuze = data.dag(g.id, Number(f.get('dag')), { opId: true });
		if (!keuze) return fail(400, { andersFout: 'Die dag bestaat niet.' });
		if (f.get('manier') === 'combineer') {
			// Gemiste dag inhalen: vandaag blijft, met het belangrijkste van die dag erbij.
			// Met items erbij: zoals je het voorstel zelf aanpaste ("id:sets"). Zonder: het voorstel van Fits.
			const gemist = data.gemisteDagen(g.id, d).some((x) => x.dag.id === keuze.id);
			const eigen = f.getAll('item').map((x) => String(x).split(':').map(Number)).map(([id, sets]) => ({ id, sets }));
			if (gemist && f.has('aangepast') && !eigen.length) return fail(400, { andersFout: 'Kies minstens één oefening.' });
			const c = gemist && (eigen.length ? data.eigenCombinatie(g.id, keuze.id, eigen, d) : data.combinatie(g.id, keuze.id, d));
			if (eigen.length && !c) return fail(400, { andersFout: 'Deze combinatie klopt niet meer. Herlaad de pagina en probeer opnieuw.' });
			// Zelf alles van de gemiste dag weggeklikt? Dan is het gewoon een kortere training van vandaag.
			if (!c || (!eigen.length && !c.ingehaald)) return fail(400, { andersFout: `${keuze.titel} kun je vandaag niet combineren.` });
			redirect(303, `/training/${data.startCombinatie(g.id, c, d)}`);
		}
		const manier = MANIEREN[String(f.get('manier'))] ?? MANIEREN.alleen;
		const plan = data.weekplan(g.id, d).map((x) => x.dag?.id ?? null);
		data.zetWeekplan(g.id, d, manier(plan, weekdag(d) - 1, keuze.id));
		if (f.get('starten') === '1' && keuze.soort === 'gym') redirect(303, `/training/${data.startTraining(g.id, keuze.id)}`);
		return { anders: true };
	},
	herstelWeek: async ({ locals }) => {
		data.herstelWeekplan(locals.gebruiker.id, vandaag());
		return { hersteld: true };
	},
	dagregel: async ({ request, locals }) => {
		const f = await request.formData();
		const datum = String(f.get('datum') ?? vandaag());
		const waarden = { slaap: getalOfNull(f.get('slaap'), 0, 16), gewicht: getalOfNull(f.get('gewicht'), 20, 300) };
		if (Object.values(waarden).includes(undefined)) return fail(400, { dagFout: 'Een van de getallen klopt niet.' });
		const oud = data.dagregel(locals.gebruiker.id, datum);
		if (!magWaarden(locals.gebruiker.id, waarden, oud)) return fail(403, { dagFout: GEEN_TOESTEMMING });
		// Slaap die je zelf aanpast, is daarna van jou (niet meer uit Gezondheid).
		const bron = waarden.slaap === oud.slaap ? (oud.slaap_bron ?? null) : waarden.slaap == null ? null : 'zelf';
		doe(
			`INSERT INTO dagregels (gebruiker_id, datum, slaap, gewicht, slaap_bron) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (gebruiker_id, datum) DO UPDATE SET slaap = excluded.slaap, gewicht = excluded.gewicht, slaap_bron = excluded.slaap_bron`,
			locals.gebruiker.id, datum, waarden.slaap, waarden.gewicht, bron
		);
		return { opgeslagen: true };
	}
};
