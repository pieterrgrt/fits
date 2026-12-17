// Gewichten tonen zoals in het logboek: "2× 6 kg", "360 lbs", "–20 kg" (hulp), "zoek gewicht".

export const getal = (n) =>
	n == null ? '' : Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 2 }).replace('-', '–');

export function gewichtTekst(x, { leeg = 'zoek gewicht', eenheid = true } = {}) {
	if (x?.gewicht == null) return leeg;
	if (x.gewicht === 0) return 'lichaamsgewicht';
	const e = eenheid ? ` ${x.eenheid ?? 'kg'}` : '';
	return `${x.per_stuk ? '2× ' : ''}${getal(x.gewicht)}${e}`;
}

/** Reps als "12/11/10/9" */
export const repsTekst = (sets) => sets.map((s) => s.reps).join('/');

/** Opeenvolgende sets op hetzelfde gewicht samen: [{ reps: "12/10", gewicht: 20 }, { reps: "6", gewicht: 25 }] */
export function perGewicht(sets) {
	const groepen = [];
	for (const s of sets) {
		const g = s.gewicht ?? null;
		const laatste = groepen.at(-1);
		if (laatste && laatste.gewicht === g) laatste.sets.push(s);
		else groepen.push({ gewicht: g, sets: [s] });
	}
	return groepen.map(({ gewicht, sets }) => ({ gewicht, reps: repsTekst(sets) }));
}
