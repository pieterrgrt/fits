<script>
	// Zevensegmentcijfers zoals op een lcd: "62,5", "1:30", "–20". Hoort in een .lcd.
	// plaatsen: minstens zoveel posities; lege posities links tonen alleen de gedoofde segmenten.
	// label: wat een schermlezer voorleest; zonder label is het beeld versiering en moet de waarde er als tekst bij staan.
	let { tekst = '', hoogte = 56, plaatsen = 0, label = '' } = $props();

	const AAN = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
	const VORM = {
		a: 'M8 4H36L31 10H13z',
		b: 'M40 7V38L37 41L33 37V13z',
		c: 'M40 77V46L37 43L33 47V71z',
		d: 'M8 80H36L31 74H13z',
		e: 'M4 77V46L7 43L11 47V71z',
		f: 'M4 7V38L7 41L11 37V13z',
		g: 'M9 42L13 38H31L35 42L31 46H13z'
	};
	const beeld = $derived.by(() => {
		let t = String(tekst).replace(/[–−]/g, '-').replace('.', ',');
		t = t.padStart(plaatsen + (t.match(/[,:]/g)?.length ?? 0), ' ');
		let x = 0;
		const delen = [];
		for (const c of t) {
			if (c === ',' || c === ':') {
				delen.push({ punt: c, x: x - 3 });
				x += c === ':' ? 11 : 8;
			} else if (c in AAN) {
				delen.push({ aan: AAN[c], x });
				x += 47;
			}
		}
		return { delen, breed: Math.max(1, x - 1) };
	});
</script>

<svg viewBox="0 0 {beeld.breed} 84" style="height: {hoogte}px" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
	{#each beeld.delen as d}
		<g transform="translate({d.x})">
			{#if d.punt === ','}<path d="M0 73h8v8l-5 6h-4l1-6z" />
			{:else if d.punt}<path d="M2 24h7v8h-7zM2 54h7v8h-7z" />
			{:else}
				{#each Object.entries(VORM) as [s, p]}<path d={p} class:uit={!d.aan.includes(s)} />{/each}
			{/if}
		</g>
	{/each}
</svg>

<style>
	svg { width: auto; max-width: 100%; overflow: visible; flex: none; }
	path { fill: currentColor; }
	.uit { opacity: 0.08; }
</style>
