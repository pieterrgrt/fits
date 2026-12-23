<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { TEKST, ZONDER } from '#lib/toestemming.js';
	let { data, form } = $props();
	const gegeven = $derived(data.stand?.antwoord === 'ja');
	// De actie houdt ?naar= vast, zodat je daarna verdergaat waar je was.
	const actie = (naam) => {
		const naar = page.url.searchParams.get('naar');
		return `?/${naam}${naar ? `&naar=${encodeURIComponent(naar)}` : ''}`;
	};
</script>

<main class="app stapel ruim">
	<header class="paginakop"><h1>Gezondheidsgegevens</h1></header>

	{#if data.nodig && !gegeven}<p class="melding" role="alert">Niet bewaard: hiervoor heeft Fits je toestemming nodig.</p>{/if}

	{#if gegeven}
		<section class="kaart stapel">
			<p style="margin:0">Je gaf toestemming op {data.stand.moment.slice(0, 16)} (UTC), voor de tekst van {data.stand.versie}.</p>
			<p class="klein rustig" style="margin:0">Trek je die in, dan bewaart Fits geen nieuwe gezondheidsgegevens meer, ook niet uit Apple Gezondheid en Strava. Wat er al staat, blijft staan tot het gewist wordt. Eten en foto’s haal je zelf weg, net als de slaap, het gewicht en het water van vandaag; de rest wissen we als je het ons vraagt of als je je account verwijdert.</p>
			<form method="POST" action={actie('nee')} use:enhance><button class="knop gevaar">Toestemming intrekken</button></form>
		</section>
	{:else}
		<form method="POST" action={actie('geef')} class="kaart stapel" use:enhance>
			{#if form?.fout}<p class="melding fout" role="alert">{form.fout}</p>{/if}
			<label class="vinkje"><input type="checkbox" name="gezondheid" value="ja" /> <span>{TEKST}</span></label>
			<p class="klein rustig" style="margin:0">{ZONDER} Wat er al staat, blijft staan.</p>
			<div class="rij">
				<button class="knop primair">Opslaan</button>
				<button class="knop omlijnd" formaction={actie('nee')}>Geen toestemming</button>
			</div>
		</form>
	{/if}
	<p class="klein gedempt" style="margin:0"><a href="/privacy">Privacyverklaring</a></p>
</main>

<style>
	.vinkje { align-items: flex-start; }
	.vinkje input { flex: none; margin: 0.15em 0 0; }
</style>
