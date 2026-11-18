/*
  Weekplan: welke dag van je schema je op welke datum doet. plan = 7 dag-ids (ma … zo).
  vanaf = index van vandaag (0 = maandag). Dagen vóór vandaag blijven altijd zoals ze waren.
*/

/** Alleen vandaag een andere dag; de rest van de week blijft staan. */
export function alleenVandaag(plan, vanaf, dagId) {
	const nieuw = [...plan];
	nieuw[vanaf] = dagId;
	return nieuw;
}

/** Vandaag en de dag waar die training later deze week stond ruilen van plek. */
export function omwisselen(plan, vanaf, dagId) {
	const nieuw = [...plan];
	const k = plan.findIndex((id, i) => i > vanaf && id === dagId);
	if (k >= 0) nieuw[k] = plan[vanaf];
	nieuw[vanaf] = dagId;
	return nieuw;
}

/**
 * Vandaag de gekozen dag; wat vandaag zou gebeuren en alles erna schuift één dag op,
 * tot de plek waar de gekozen dag stond (of tot zondag: wat dan over zondag heen valt, vervalt).
 */
export function doorschuiven(plan, vanaf, dagId) {
	const nieuw = [...plan];
	const k = plan.findIndex((id, i) => i > vanaf && id === dagId);
	const tot = k >= 0 ? k : plan.length - 1;
	for (let i = vanaf + 1; i <= tot; i++) nieuw[i] = plan[i - 1];
	nieuw[vanaf] = dagId;
	return nieuw;
}

export const MANIEREN = { alleen: alleenVandaag, wissel: omwisselen, schuif: doorschuiven };
