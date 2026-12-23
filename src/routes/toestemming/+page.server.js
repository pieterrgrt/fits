import { fail, redirect } from '@sveltejs/kit';
import { legVast, toestemmingVan } from '#lib/server/toestemming.js';
import { veiligNaar } from '#lib/naar.js';

export const load = ({ locals, url }) => ({
	titel: 'Gezondheidsgegevens',
	stand: toestemmingVan(locals.gebruiker.id) ?? null,
	nodig: url.searchParams.has('nodig')
});

const verder = (url) => redirect(303, veiligNaar(url.searchParams.get('naar') ?? '/account'));

export const actions = {
	geef: async ({ request, locals, url }) => {
		const f = await request.formData();
		if (f.get('gezondheid') !== 'ja') return fail(400, { fout: 'Vink het vakje aan, of kies Geen toestemming.' });
		legVast(locals.gebruiker.id, 'ja');
		verder(url);
	},
	// Weigeren en intrekken: hetzelfde antwoord.
	nee: ({ locals, url }) => {
		legVast(locals.gebruiker.id, 'nee');
		verder(url);
	}
};
