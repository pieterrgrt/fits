/*
  Welke gemiste gymdagen kun je vandaag nog inhalen (combineren met de training van vandaag)?
  Geen database hier, zodat het te testen is (tests/gemist.test.js).

  - Deze week: elke gymdag vóór vandaag.
  - Over het weekend heen: op maandag t/m woensdag ook de laatste dagen van vorige week, tot
    TERUG dagen terug. Wie zaterdag Legs B mist, krijgt die maandag dus nog aangeboden.
  - Niet als je die dag niet gemist hebt (op die datum wel getraind), of als je die training op of
    na die datum toch nog deed of inhaalde.
  - Niet als hij nog komt: later in de week van de gemiste datum (verschoven), of vandaag of
    morgen (dan doe je hem gewoon dan). De vaste beurt in een volgende week telt niet: dat is
    een nieuwe ronde.
  - Dezelfde training twee keer gemist (door verschuiven): alleen de laatste.
*/
import { maandag, plusDagen, weekdag } from './datum.js';

export const TERUG = 3; // dagen: op maandag vrijdag, zaterdag en zondag van vorige week

/**
 * plan: [{ datum, dag: { id, soort } | null }] oplopend, minstens van het begin van het venster
 *   t/m zondag van deze week (dus ook vorige week als vandaag ma–wo is)
 * trainingen: [{ datum, dag_id }] trainingen in het venster t/m vandaag
 * ingehaald: [{ datum, dag_id }] ingehaalde oefeningen: datum van de training, dag waar ze vandaan komen
 * morgen: dag-id van morgen (kan in volgende week vallen)
 * Geeft [{ datum, dag }], meest recente eerst.
 */
export function gemisteDagen({ plan, vandaag, trainingen, ingehaald = [], morgen = null }) {
	const van = plusDagen(vandaag, -Math.max(weekdag(vandaag) - 1, TERUG));
	const vandaagId = plan.find((x) => x.datum === vandaag)?.dag?.id;
	const gedaan = [...trainingen, ...ingehaald];
	const komtNog = (id, d) =>
		id === vandaagId || id === morgen || plan.some((x) => x.dag?.id === id && x.datum >= vandaag && maandag(x.datum) === maandag(d));
	const gezien = new Set();
	return plan
		.filter(
			({ datum: d, dag }) =>
				d >= van &&
				d < vandaag &&
				dag?.soort === 'gym' &&
				!trainingen.some((t) => t.datum === d) &&
				!gedaan.some((t) => t.dag_id === dag.id && t.datum >= d) &&
				!komtNog(dag.id, d)
		)
		.reverse()
		.filter(({ dag }) => !gezien.has(dag.id) && gezien.add(dag.id));
}
