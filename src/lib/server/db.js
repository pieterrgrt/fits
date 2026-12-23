import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { FITS_DATA } from '$app/env/private';

// Eén SQLite-bestand. In Docker staat het op het volume /data (zie docker-compose.yml).
export const map = FITS_DATA ?? path.resolve('data');
fs.mkdirSync(map, { recursive: true });

export const db = new Database(path.join(map, 'fits.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 3000');

/*
  Migraties: elke stap draait één keer, in volgorde. Nooit een bestaande stap wijzigen;
  voeg een nieuwe toe. user_version houdt bij hoe ver de database is.
*/
const MIGRATIES = [
	`
	CREATE TABLE gebruikers (
		id INTEGER PRIMARY KEY,
		email TEXT NOT NULL UNIQUE COLLATE NOCASE,
		naam TEXT NOT NULL,
		wachtwoord TEXT NOT NULL,
		rol TEXT NOT NULL DEFAULT 'lid',            -- 'beheerder' of 'lid'
		gewicht REAL,                                -- lichaamsgewicht in kg, voor eiwit en doelen
		onderhoud INTEGER,                           -- onderhoudscalorieën per dag
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE sessies (
		id TEXT PRIMARY KEY,                         -- sha256 van het token in de cookie
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		verloopt INTEGER NOT NULL,                   -- unix ms
		apparaat TEXT,
		gemaakt TEXT NOT NULL DEFAULT (datetime('now')),
		laatst TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE uitnodigingen (
		code TEXT PRIMARY KEY,
		gemaakt_door INTEGER REFERENCES gebruikers(id) ON DELETE SET NULL,
		gebruikt_door INTEGER REFERENCES gebruikers(id) ON DELETE SET NULL,
		verloopt TEXT NOT NULL,
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE dagen (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		weekdag INTEGER NOT NULL,                    -- 1 = maandag … 7 = zondag
		code TEXT NOT NULL,                          -- 'push-a', 'rust', …
		titel TEXT NOT NULL,
		focus TEXT,
		soort TEXT NOT NULL DEFAULT 'gym',           -- 'gym' of 'rust'
		warmup TEXT,                                 -- JSON: { tekst, items: [{ slug, tekst }] }
		alternatief TEXT,
		UNIQUE (gebruiker_id, weekdag)
	);

	CREATE TABLE items (
		id INTEGER PRIMARY KEY,
		dag_id INTEGER NOT NULL REFERENCES dagen(id) ON DELETE CASCADE,
		positie INTEGER NOT NULL,
		slug TEXT,                                   -- oefening; leeg bij een wisselslot zonder keuze
		sets INTEGER NOT NULL,
		reps_min INTEGER NOT NULL,
		reps_max INTEGER NOT NULL,
		gewicht REAL,                                -- leeg = zoek gewicht
		per_stuk INTEGER NOT NULL DEFAULT 0,         -- 1 = dumbbells: gewicht per stuk
		eenheid TEXT NOT NULL DEFAULT 'kg',          -- 'kg' of 'lbs'
		sinds TEXT,                                  -- datum van de laatste verhoging
		notitie TEXT,
		wissel INTEGER NOT NULL DEFAULT 0,           -- 1 = wisselslot
		opties TEXT,                                 -- JSON: [{ slug, hint }]
		sets_tijdelijk INTEGER                       -- één set minder na 3 keer missen
	);

	CREATE TABLE trainingen (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		dag_id INTEGER REFERENCES dagen(id) ON DELETE SET NULL,
		titel TEXT NOT NULL,
		datum TEXT NOT NULL,                         -- YYYY-MM-DD
		begin TEXT NOT NULL DEFAULT (datetime('now')),
		eind TEXT,
		notitie TEXT,
		extra TEXT,                                  -- twee-uursoptie: 'A', 'B' of 'C'
		strava_id TEXT
	);

	CREATE TABLE sets (
		id INTEGER PRIMARY KEY,
		training_id INTEGER NOT NULL REFERENCES trainingen(id) ON DELETE CASCADE,
		item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
		slug TEXT NOT NULL,
		nr INTEGER NOT NULL,
		gewicht REAL,
		eenheid TEXT NOT NULL DEFAULT 'kg',
		per_stuk INTEGER NOT NULL DEFAULT 0,
		reps INTEGER NOT NULL,
		rir INTEGER,                                 -- reps in reserve (0 = tot falen), mag leeg
		gemaakt TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE (training_id, item_id, slug, nr)
	);
	CREATE INDEX sets_slug ON sets (slug);

	CREATE TABLE wijzigingen (
		id INTEGER PRIMARY KEY,
		item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
		datum TEXT NOT NULL,
		oud REAL,
		nieuw REAL,
		reden TEXT
	);

	CREATE TABLE dagregels (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		datum TEXT NOT NULL,
		slaap REAL,
		eiwit INTEGER,
		kcal INTEGER,
		gewicht REAL,
		PRIMARY KEY (gebruiker_id, datum)
	);

	CREATE TABLE weekregels (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		week TEXT NOT NULL,                          -- maandag van de week, YYYY-MM-DD
		slaap REAL,
		energie INTEGER,
		gewicht REAL,
		gemist TEXT,
		notitie TEXT,
		PRIMARY KEY (gebruiker_id, week)
	);

	CREATE TABLE doelen (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		soort TEXT NOT NULL,                         -- 'lift', 'verhogingen', 'lichaamsgewicht', 'vrij'
		slug TEXT,
		gewicht REAL,
		reps INTEGER,
		aantal INTEGER,
		tekst TEXT NOT NULL,
		start TEXT NOT NULL,
		deadline TEXT,
		behaald TEXT,
		volgorde INTEGER NOT NULL DEFAULT 0
	);

	CREATE TABLE strava (
		gebruiker_id INTEGER PRIMARY KEY REFERENCES gebruikers(id) ON DELETE CASCADE,
		atleet_id TEXT NOT NULL,
		naam TEXT,
		access_token TEXT NOT NULL,
		refresh_token TEXT NOT NULL,
		verloopt INTEGER NOT NULL,                   -- unix sec
		scope TEXT,
		laatst_gesynct TEXT
	);

	CREATE TABLE activiteiten (
		id TEXT PRIMARY KEY,                         -- Strava-id
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		soort TEXT NOT NULL,
		naam TEXT,
		datum TEXT NOT NULL,
		begin TEXT NOT NULL,
		duur INTEGER,                                -- sec, bewegend
		afstand REAL,                                -- meter
		hartslag REAL,
		hoogte REAL
	);
	CREATE INDEX activiteiten_datum ON activiteiten (gebruiker_id, datum);
	`,
	// 2: eten (dagboek zoals Lifesum), water, vasten, slaap uit Apple Gezondheid, API-sleutels
	`
	CREATE TABLE producten (
		id TEXT PRIMARY KEY,                         -- 'basis:…', 'off:<barcode>', 'eigen:<uuid>'
		gebruiker_id INTEGER REFERENCES gebruikers(id) ON DELETE CASCADE,  -- alleen bij eigen producten
		bron TEXT NOT NULL,                          -- 'basis', 'off' (Open Food Facts), 'eigen'
		barcode TEXT,
		naam TEXT NOT NULL,
		merk TEXT,
		eenheid TEXT NOT NULL DEFAULT 'g',           -- voedingswaarden per 100 g of 100 ml
		kcal REAL NOT NULL DEFAULT 0,
		eiwit REAL NOT NULL DEFAULT 0,
		koolh REAL NOT NULL DEFAULT 0,
		vet REAL NOT NULL DEFAULT 0,
		vezels REAL,
		suiker REAL,
		zout REAL,
		porties TEXT,                                -- JSON: [[naam, gram], …]
		bijgewerkt TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX producten_barcode ON producten (barcode);
	CREATE INDEX producten_naam ON producten (naam COLLATE NOCASE);

	CREATE TABLE eetregels (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		datum TEXT NOT NULL,
		maaltijd TEXT NOT NULL,                      -- 'ontbijt', 'lunch', 'avond', 'tussendoor'
		product_id TEXT,                             -- leeg bij snel toevoegen
		naam TEXT NOT NULL,                          -- vastgelegd, zodat het dagboek klopt als een product verandert
		hoeveelheid REAL NOT NULL,                   -- in gram/ml (of 1 bij snel toevoegen)
		portie TEXT,                                 -- bv. '2 × snee'
		kcal REAL NOT NULL,
		eiwit REAL NOT NULL,
		koolh REAL NOT NULL,
		vet REAL NOT NULL,
		vezels REAL,
		suiker REAL,
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX eetregels_dag ON eetregels (gebruiker_id, datum);
	CREATE INDEX eetregels_product ON eetregels (gebruiker_id, product_id);

	CREATE TABLE favorieten (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		product_id TEXT NOT NULL,
		PRIMARY KEY (gebruiker_id, product_id)
	);

	CREATE TABLE maaltijden (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		naam TEXT NOT NULL,
		porties INTEGER NOT NULL DEFAULT 1,          -- recept voor zoveel porties
		items TEXT NOT NULL,                         -- JSON: [{ product_id, naam, hoeveelheid }]
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE vasten (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		begin TEXT NOT NULL,                         -- ISO, UTC
		eind TEXT,
		doel_uren INTEGER NOT NULL DEFAULT 16
	);

	CREATE TABLE sleutels (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		naam TEXT NOT NULL,
		hash TEXT NOT NULL UNIQUE,                   -- sha256 van de sleutel
		begin TEXT NOT NULL,                         -- eerste tekens, om hem te herkennen
		gemaakt TEXT NOT NULL DEFAULT (datetime('now')),
		laatst TEXT
	);

	ALTER TABLE dagregels ADD COLUMN water INTEGER;          -- ml
	ALTER TABLE dagregels ADD COLUMN slaap_bron TEXT;        -- 'zelf' of 'gezondheid'
	ALTER TABLE dagregels ADD COLUMN slaap_fasen TEXT;       -- JSON: { diep, kern, rem, wakker } in minuten

	ALTER TABLE gebruikers ADD COLUMN doel_kcal INTEGER;     -- leeg = onderhoud + 400
	ALTER TABLE gebruikers ADD COLUMN doel_water INTEGER;    -- ml, leeg = 2500
	ALTER TABLE gebruikers ADD COLUMN macro TEXT;            -- JSON: { vet: procent kcal }
	`,
	// 3: een oefening alleen voor één training vervangen (apparaat bezet)
	`
	CREATE TABLE vervangingen (
		training_id INTEGER NOT NULL REFERENCES trainingen(id) ON DELETE CASCADE,
		item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
		slug TEXT NOT NULL,
		PRIMARY KEY (training_id, item_id)
	);
	`,
	// 4: groei: lichte weken, voortgangsfoto's, gewicht van je stang
	`
	CREATE TABLE lichte_weken (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		week TEXT NOT NULL,                          -- maandag van die week
		PRIMARY KEY (gebruiker_id, week)
	);
	ALTER TABLE trainingen ADD COLUMN licht INTEGER NOT NULL DEFAULT 0;  -- gedaan in een lichte week

	CREATE TABLE fotos (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		datum TEXT NOT NULL,
		kant TEXT NOT NULL,                          -- 'voor', 'zij', 'achter'
		bestand TEXT NOT NULL,                       -- naam in <FITS_DATA>/fotos/<gebruiker>/
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX fotos_datum ON fotos (gebruiker_id, datum);

	ALTER TABLE gebruikers ADD COLUMN stang REAL;            -- gewicht van je halterstang, leeg = 20 kg
	`,
	// 5: hardlopen: sporen (GPS) uit GPX/TCX, uploads en de Strava-export. Alleen toevoegend.
	`
	CREATE TABLE sporen (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		activiteit_id TEXT REFERENCES activiteiten(id) ON DELETE SET NULL,  -- de cardio-activiteit bij dit spoor
		hash TEXT NOT NULL,                          -- sha256 van het (uitgepakte) bestand: twee keer importeren doet niets
		bron TEXT NOT NULL,                          -- 'upload' of 'map'
		bestand TEXT,                                -- oorspronkelijke bestandsnaam
		soort TEXT NOT NULL DEFAULT 'Run',           -- zoals activiteiten.soort
		naam TEXT,
		begin TEXT,                                  -- lokale tijd YYYY-MM-DDTHH:MM:SS, leeg als het bestand geen tijden heeft
		datum TEXT,
		afstand REAL,                                -- meter
		duur INTEGER,                                -- sec, van begin tot eind
		bewegend INTEGER,                            -- sec
		punten INTEGER NOT NULL,                     -- aantal GPS-punten in het bestand
		lijn TEXT NOT NULL,                          -- vereenvoudigde lijn (polyline, ~5 m)
		zuid REAL, west REAL, noord REAL, oost REAL,
		gemaakt TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE (gebruiker_id, hash)
	);
	CREATE INDEX sporen_datum ON sporen (gebruiker_id, datum);
	`,
	// 6: hardlopen: wegennet uit OpenStreetMap (cache), welke straatstukken je liep, bewaarde routes. Alleen toevoegend.
	`
	CREATE TABLE osm_cellen (
		cel TEXT PRIMARY KEY,                        -- vak van 0,02° × 0,03° (~2 × 2 km), 'i:j'
		opgehaald TEXT NOT NULL DEFAULT (datetime('now')),
		wegen INTEGER
	);
	CREATE TABLE osm_wegen (
		id INTEGER PRIMARY KEY,                      -- OSM way-id
		naam TEXT,
		soort TEXT NOT NULL,                         -- highway=…
		straat INTEGER NOT NULL,                     -- 1 = telt mee voor je dekking (geen stoep, oversteek, trap)
		knopen TEXT NOT NULL,                        -- JSON: OSM node-id's
		lijn TEXT NOT NULL,                          -- polyline, één punt per knoop
		lengte REAL NOT NULL                         -- meter
	);
	CREATE TABLE osm_weg_cel (
		cel TEXT NOT NULL,
		weg_id INTEGER NOT NULL,
		PRIMARY KEY (cel, weg_id)
	) WITHOUT ROWID;
	CREATE INDEX osm_weg_cel_weg ON osm_weg_cel (weg_id);

	CREATE TABLE gelopen (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		weg_id INTEGER NOT NULL,
		seg INTEGER NOT NULL,                        -- stuk tussen knoop seg en seg + 1
		lengte REAL NOT NULL,
		spoor_id INTEGER REFERENCES sporen(id) ON DELETE CASCADE,  -- het eerste loopje over dit stuk
		datum TEXT,
		PRIMARY KEY (gebruiker_id, weg_id, seg)
	) WITHOUT ROWID;
	CREATE INDEX gelopen_spoor ON gelopen (spoor_id);
	ALTER TABLE sporen ADD COLUMN gematcht INTEGER NOT NULL DEFAULT 0;  -- 1 = op straten gelegd, 2 = te groot

	CREATE TABLE routes (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		naam TEXT NOT NULL,
		lijn TEXT NOT NULL,                          -- polyline
		afstand REAL NOT NULL,                       -- meter
		nieuw REAL,                                  -- meter nieuw toen je hem maakte
		lat REAL, lon REAL,                          -- start
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);
	`,
	// 7: schema voor één datum aanpassen (andere training vandaag, omwisselen, doorschuiven). Alleen toevoegend.
	`
	CREATE TABLE planwissels (
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		datum TEXT NOT NULL,                         -- YYYY-MM-DD
		dag_id INTEGER NOT NULL REFERENCES dagen(id) ON DELETE CASCADE,  -- deze dag van je schema op die datum
		PRIMARY KEY (gebruiker_id, datum)
	);
	`,
	// 8: gecombineerde training (gemiste dag inhalen): welke oefeningen met hoeveel sets. Alleen toevoegend;
	// een training zonder rijen hier volgt gewoon zijn dag uit het schema.
	`
	CREATE TABLE trainingsitems (
		training_id INTEGER NOT NULL REFERENCES trainingen(id) ON DELETE CASCADE,
		item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
		positie INTEGER NOT NULL,
		sets INTEGER NOT NULL,
		PRIMARY KEY (training_id, item_id)
	);
	`,
	// 9: meldingen op je telefoon als de rust erop zit (webpush). Alleen toevoegend.
	`
	CREATE TABLE pushsleutels (
		id INTEGER PRIMARY KEY CHECK (id = 1),       -- één sleutelpaar (VAPID) voor de hele app
		publiek TEXT NOT NULL,
		prive TEXT NOT NULL
	);
	CREATE TABLE pushabonnementen (
		endpoint TEXT PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		p256dh TEXT NOT NULL,
		auth TEXT NOT NULL,
		gemaakt TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE TABLE rustmeldingen (
		gebruiker_id INTEGER PRIMARY KEY REFERENCES gebruikers(id) ON DELETE CASCADE,
		einde INTEGER NOT NULL,                      -- ms sinds 1970, servertijd
		pad TEXT NOT NULL                            -- pagina die opent als je op de melding tikt
	);
	`,
	// 10: toestemming voor gezondheidsgegevens (art. 9 AVG), als logboek: de laatste rij geldt. Alleen toevoegend.
	`
	CREATE TABLE toestemmingen (
		id INTEGER PRIMARY KEY,
		gebruiker_id INTEGER NOT NULL REFERENCES gebruikers(id) ON DELETE CASCADE,
		antwoord TEXT NOT NULL CHECK (antwoord IN ('ja', 'nee')),  -- 'nee' = niet gegeven of ingetrokken
		versie TEXT NOT NULL,                        -- versie van de tekst (src/lib/toestemming.js)
		moment TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX toestemmingen_gebruiker ON toestemmingen (gebruiker_id, id);
	`
];

const versie = db.pragma('user_version', { simple: true });
for (let i = versie; i < MIGRATIES.length; i++) {
	db.transaction(() => {
		db.exec(MIGRATIES[i]);
		db.pragma(`user_version = ${i + 1}`);
	})();
}

export const een = (sql, ...p) => db.prepare(sql).get(...p);
export const alle = (sql, ...p) => db.prepare(sql).all(...p);
export const doe = (sql, ...p) => db.prepare(sql).run(...p);
export const transactie = (fn) => db.transaction(fn)();
