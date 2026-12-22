<script>
	// Niveaumeter in blokjes, zoals op een cassettedeck. waarde 0–1. Versiering: zet de waarde er als tekst naast.
	let { waarde = 0, blokjes = 12 } = $props();
	const deel = $derived(Math.max(0, Math.min(1, waarde || 0)));
	// Iets gedaan is minstens één blokje; vol is pas vol als het doel gehaald is.
	const aan = $derived(deel >= 1 ? blokjes : deel > 0 ? Math.max(1, Math.min(blokjes - 1, Math.round(deel * blokjes))) : 0);
</script>

<span class="meter" aria-hidden="true">
	{#each { length: blokjes } as _, i}<i class:aan={i < aan}></i>{/each}
</span>

<style>
	.meter { display: flex; gap: 2px; height: 0.875rem; min-width: 0; flex: 1; }
	i { flex: 1; background: currentColor; opacity: 0.12; border-radius: 1px; }
	i.aan { opacity: 1; }
</style>
