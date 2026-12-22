# Designsysteem: Recorder

Fits als apparaat uit de jaren tachtig: een kunststof kast, toetsen die je indrukt en een lcd voor alles wat je meet. De stijl is [Cassette Futurism](https://cari.institute/aesthetics/cassette-futurism) van het Consumer Aesthetics Research Institute. Alleen de vormentaal, geen beelden daarvan.

Het hele systeem staat ook als pagina in de app: **`/ontwerp`** (open zonder inloggen), met een schakelaar voor donker en licht.

## Regels

- **Wat je meet, staat op het lcd.** Zevensegmentcijfers (`Cijfers`), niveaumeters (`Meter`), grafieken en de oefenfiguren. Tekst om te lezen staat erbuiten.
- **Eén inkt op het lcd.** `.lcd` zet alle kleurrollen om, dus onderdelen erin kloppen vanzelf.
- **Wat je indrukt, is een toets** met een zichtbare onderkant die zakt. Oranje is de hoofdtoets: hooguit één per scherm die groot is.
- **Eén grote hoek, rechtsonder**, bij de kast, de grote hoofdtoets en het logo. Verder hoeken van 3 tot 7 px. Geen zachte schaduwen, geen verloop.
- **Niet:** robots, schermruis, neongroene computertekst, nepschroeven, labels in hoofdletters.

## Merk

- **Beeldmerk:** een kleine *f* waarvan de dwarsbalk een geladen halterstang is, op een oranje tegel met één grote hoek. Bestanden in `static/merk/`; als component `src/lib/Beeldmerk.svelte`.
- **Woordmerk:** "fits" in Saira, breed en vet. `src/lib/Woordmerk.svelte`.
- Vrije ruimte rondom minstens een kwart van de breedte; niet kleiner dan 16 px; alleen in oranje, inkt of wit.
- **App-iconen:** `icoon-192.png`, `icoon-512.png`, `icoon-maskable-512.png`. Voor de iPhone (`apple-touch-icon.png`, uit `fits-ios.svg`) een donkere tegel met een oranje *f*: iOS maakt de achtergrond van een web-app-icoon in de donkere modus zwart.

## Kleur

Licht en donker volgen het systeem. Waarden: `src/lib/design/tokens.css`.

| Token | Gebruik |
| --- | --- |
| `--oranje` | gym, voortgang, hoofdtoets; als tekst `--accent-tekst` |
| `--groen` | eten |
| `--blauw` | slaap en herstel |
| `--rood` | cardio, Strava |
| `--geel` | waarschuwing |
| `--water` | water in het eetdagboek |
| `--kast`, `--lcd`, `--papier` | donkere kast, display, bon met gedane sets |

Componenten gebruiken rollen: `--achtergrond`, `--vlak`, `--vlak-hoog`, `--lijn`, `--lijn-sterk`, `--tekst`, `--tekst-rustig`, `--tekst-gedempt`, `--accent`, `--op-accent`. Tekst haalt overal minstens 4,5:1.

## Letter

Saira (variabel, SIL Open Font License, zelf gehost via `@fontsource-variable/saira`). Koppen 700, breedte 112%; tekst 17 px; labels 13 px, gewone zinsletters. Cijfers in tekst zijn tabular.

## Onderdelen

Klassen in `src/lib/design/fits.css`:

| Klasse | Wat |
| --- | --- |
| `.kast` | donkere behuizing rond een lcd en toetsen |
| `.lcd` | display |
| `.kaart` (`.hoog`, `.vol`) | vlak paneel; `.vol` = oranje |
| `.knop` (`.primair`, `.stil`, `.gevaar`, `.groot`, `.klein`, `.vierkant`, `.vol-breed`) | toetsen |
| `.chip` (`.oranje`, `.groen`, `.blauw`, `.rood`, `.geel`, `.omlijnd`) | label; als `button` of `label` een kiestoets (ingedrukt = gekozen) |
| `.veld`, `.invoer`, `.vinkje`, `.stepper` | formulieren |
| `.stat`, `.balk`, `.melding`, `.tabbalk`, `.lijst`, `.leeg` | overig |
| `.stapel`, `.rij`, `.raster` | indeling |

Svelte-componenten: `Cijfers`, `Meter`, `Bandje` (sets op een cassette), `Rekenaar` (set invoeren), `Rusttimer`, `Icoon`, `Beeldmerk`, `Woordmerk`, `Spierkaart`, `Verloop`, `Figuur`.

## Rekenaar

Een set invoeren werkt als een rekenmachine. Tik op Gewicht of Keer in het lcd; de cijfers, + en − werken op wat gekozen is, het eerste cijfer vervangt wat er stond. Gedane sets komen op de bon; tik op een regel om hem te verbeteren. De rusttimer staat bovenin, zodat de toetsen vrij blijven.

## Bewegende figuren

Elke oefening wordt voorgedaan door een pictogram-figuur in plaats van een video of foto. Ze staan op een lcd met één inkt.

- Een animatie is twee houdingen (`a` en `b`) plus apparatuur (`props`), in `src/lib/oefeningen.js`.
- Een houding geeft de heup, de hoek van de romp en per arm/been hoeken, of een **doelpunt** voor hand of enkel (een handvat, een plateau). De engine (`src/lib/figuur/figuur.js`) rekent dan zelf elleboog en knie uit (inverse kinematica).
- Aanzicht `zij` (achterste ledematen lichter) of `voor` (gespiegeld).
- `accent` zet de delen die werken vol aan; de rest staat half aan. Het balkje onder de figuur volgt de fase (bv. *zakken* → *drukken*) in het tempo van de oefening.
- Nieuwe oefening? Kopieer een vergelijkbare animatie, pas de doelpunten aan en kijk op `/oefeningen/<slug>`.

## Toon

Kort, direct, je-vorm, zoals een goede trainer. Concreet ("Volgende keer 52,5 kg"), en zeg wat normaal is ("Reps zakken terug naar 8. Dat is de bedoeling."). Geen uitroeptekens, geen badges of confetti, geen schuldgevoel. Oefeningnamen blijven zoals ze in de gym heten.
