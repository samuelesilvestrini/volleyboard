# VolleyBoard — Specifiche Architetturali e Piano di Sviluppo

## 1. Obiettivo del Progetto
Creare una web app moderna, veloce, mobile-first e PWA-ready (ispirata a `beachboard.it`) che aggreghi calendari, risultati, classifiche e palestre della pallavolo indoor italiana in un'unica interfaccia unificata e filtrabile, superando la frammentazione dei portali attuali (CSI, FIPAV Territoriale/Regionale/Nazionale, Lega Pallavolo Serie A).

## 2. Stack Tecnologico e Decisioni Architetturali
- **Infrastruttura & Deploy:**
  - **Database:** PostgreSQL gestito (Supabase o Neon) fin da subito (supporto nativo a `JSONB` e `TIMESTAMPTZ`).
  - **Frontend & API:** Next.js (App Router) su Vercel, con route API JSON (`/api/...`) disaccoppiate dalla UI e pronte per un futuro wrapper nativo **Capacitor** (iOS App Store / Google Play).
  - **Scheduling Scraper:** Python eseguito via **GitHub Actions** cron differenziato (ogni 15–30 minuti nel weekend, 1 volta al giorno in settimana).
- **Scraper / Ingestion Pipeline:** Python 3.11+ (`httpx`, `beautifulsoup4`, `selectolax`, `pydantic` v2 per validazione dati, `playwright` solo come fallback per pagine renderizzate via JS).
- **Schema Ownership & Accesso DB:**
  - **Python (`SQLAlchemy 2.0` + `Alembic`):** unico owner delle migrazioni e delle scritture di ingestion.
  - **Next.js (`pg` + `drizzle-orm`):** client SQL tipizzato leggero in sola lettura per API/Server Components (nessun tool di migrazione lato JS per evitare schema drift; scritture frontend solo su tabelle dedicate come `push_subscriptions`).
- **Frontend & UI:** Next.js (App Router) + TypeScript + Tailwind CSS + Lucide Icons, progettato **mobile-first** (uso a una mano in palestra, bottom navigation bar su mobile, tabelle classifica compatte senza scroll orizzontale scomodo) e **PWA-ready** (`manifest.ts`, icone 192/512, meta tag Apple `apple-mobile-web-app-capable`, service worker `sw.js` con caching offline base).
- **Caching & Performance:** Hashing SHA-256 del payload scaricato per evitare parsing e scritture su DB inutili se la sorgente non è cambiata.

## 3. Schema Dati Normalizzato (Core Entities)
Tutti i dati provenienti da federazioni diverse convergono in questo schema relazionale unico:

1. `organizations`: (`id`, `code` [es. `CSI`, `FIPAV`, `LEGAVOLLEY`], `name`, `territory` [es. `Modena`, `Emilia-Romagna`, `Nazionale`], `created_at`)
2. `seasons`: (`id`, `label` [es. `2026-2027`], `is_active`, `created_at`) — ingestion focalizzata sulla sola stagione attiva corrente.
3. `competitions`: (`id`, `organization_id`, `season_id`, `name`, `category` [es. `SuperLega`, `Serie B`, `Serie C`, `1a Divisione`, `CSI Open Misto`], `gender` [`M`, `F`, `MIXED`], `created_at`)
4. `groups` (Gironi): (`id`, `competition_id`, `name` [es. `Girone C`], `source_url`, `last_scraped_at`, `last_content_hash`, `created_at`)
5. `venues` (Palestre): (`id`, `name`, `normalized_name`, `address`, `city`, `province`, `lat`, `lng`, `geocoded_at`, `geocode_status` [`PENDING`, `OK`, `NOT_FOUND`, `ERROR`], `created_at`)
6. `teams`: (`id`, `organization_id`, `season_id`, `competition_id`, `name`, `normalized_name`, `club_name`, `created_at`) — scoped per organizzazione, stagione e competizione per evitare collisioni su nomi uguali di società in categorie diverse.
7. `matches`: (`id`, `group_id`, `round_number`, `round_label`, `match_number`, `match_date` [nullable per `TBD`], `home_team_id`, `away_team_id` [nullable se `is_bye = true`], `venue_id` [nullable], `is_bye` [boolean, turni di riposo "Riposa"], `status` [`SCHEDULED`, `TBD`, `LIVE`, `FINISHED`, `POSTPONED`, `CANCELLED`], `home_sets`, `away_sets`, `set_scores` [JSONB es. `["25-21", "22-25", "25-19", "25-23"]`], `source_match_id`, `updated_at`)
8. `standings` (Classifiche): (`id`, `group_id`, `team_id`, `rank`, `points`, `played`, `won`, `lost`, `sets_won`, `sets_lost`, `points_won`, `points_lost`, `penalty_points`, `updated_at`) — raschiate direttamente dai portali sorgente per preservare penalità e regole federali.
9. `match_events` (Storico variazioni & notifiche): (`id`, `match_id`, `event_type` [`RESULT_PUBLISHED`, `TIME_CHANGED`, `POSTPONED`, `VENUE_CHANGED`], `payload` [JSONB con valori old/new], `created_at`)
10. `push_subscriptions`: (`id`, `endpoint`, `p256dh`, `auth`, `favorite_team_ids` [JSONB], `favorite_group_ids` [JSONB], `telegram_chat_id` [nullable], `created_at`)

## 4. Strategia Scraper (Architettura a Plugin)
Implementare un pattern `BaseScraper` con interfaccia comune (`fetch_groups()`, `parse_matches()`, `parse_standings()`):
- **Adapter 1 — CSI Live (`live.centrosportivoitaliano.it`):** Priorità 1 (alto ROI). Primo target reale: **Comitato CSI Modena**, stagione attiva corrente, tutti i campionati pallavolo (Open M/F/Misto e Giovanili).
- **Adapter 2 — Lega Volley (`legavolley.it` / `legavolleyfemminile.it`):** Calendari, risultati e classifiche Serie A1/A2/A3. Priorità 2.
- **Adapter 3 — FIPAV Web Manager (Regionale/Territoriale):** Adattatori configurabili per istanza (es. `fipavcrer.it`, `fipav.mo.it`, `federvolley.it`). Priorità 3.

### Regole di Scraping & Geocoding
- Rispettare un `User-Agent` trasparente e un rate-limit di almeno `1.5s` tra richieste allo stesso dominio.
- Salvare fixture HTML/JSON locali in `scraper/tests/fixtures/` per testare i parser offline senza colpire i server reali durante lo sviluppo.
- Normalizzare i nomi delle palestre e geocodificare gli indirizzi tramite **Nominatim (OpenStreetMap)** gratuito (rate-limit `>= 1.0s`, `User-Agent` dedicato) con cache persistente su DB (`venues.lat`, `venues.lng`, `geocode_status`).
- Gestire esplicitamente casi reali: turni di riposo (`is_bye` / "Riposa"), partite rinviate (`POSTPONED`) o senza data (`TBD`), parziali set dettagliati e punti di penalità in classifica.
- Emettere automaticamente `match_events` quando cambiano risultato, data/orario, stato o palestra di una partita esistente.

## 5. Requisiti Frontend (UI/UX & Funzionalità)
- **Mobile-First & PWA / Capacitor Ready:** Bottom navigation bar ergonomica su smartphone, layout a una mano, tabelle classifica compatte senza scroll orizzontale scomodo, `manifest.ts`, service worker (`sw.js`), icone e meta tag iOS/Android, API `/api/...` disaccoppiate.
- **Ricerca Istantanea & Filtri Combinabili:** Ricerca per squadra, girone, palestra o ente; filtri per Ente (`CSI`, `FIPAV`, `LEGAVOLLEY`), Categoria, Genere (`M`, `F`, `MIXED`), Territorio, Stato partita (`Oggi`, `Prossimo weekend`, `Risultati recenti`, `Rinviate/TBD`).
- **Preferiti Estesi (`localStorage`):** Salvataggio sia di singole squadre sia di interi campionati/gironi, con sezione "Preferiti" dedicata in cima alla home page.
- **Vista Dettaglio Girone & Casi Reali:** Tabella classifica completa (incluse penalità), calendario diviso per giornata con evidenza di parziali set, `Riposa`, `Rinviata` e `Da definire (TBD)`.
- **Navigazione Palestre & Condivisione Rapida:** Link diretti Google Maps, Apple Maps e Waze per ogni palestra (coordinate `lat/lng` se disponibili, fallback su query testuale `nome + indirizzo + città`) e bottone **"Condividi su WhatsApp"** accanto a partite e classifiche con messaggio precompilato.
- **Export Calendar & Feed `.ics`:** Pulsante "Aggiungi al calendario" (link Google Calendar + download `.ics` con indirizzo in `LOCATION`) su ogni partita ed endpoint dinamico sottoscrivibile `/api/calendar/[type]/[id].ics` per squadra o girone (aggiornato automaticamente su rinvii e cambi orario).
- **Sistema di Notifiche:** Notifiche in-app / Web Push (più predisposizione webhook Telegram opzionale) per nuovi risultati e variazioni di data/orario/palestra di squadre e gironi preferiti.

## 6. Piano di Implementazione (Checklist)
- [x] **Fase 1 — Setup & DB:**
  - [x] Inizializzare monorepo (`/scraper` in Python, `/web` in Next.js, `.gitignore`, `.env.example`, `.github/workflows/scrape.yml`).
  - [x] Creare schema SQLAlchemy 2.0 e migrazione iniziale Alembic (`0001_initial_schema.py`) per tutte le 10 tabelle.
  - [x] Creare script di seed realistico (CSI Modena + SuperLega) con casi reali (`Riposa`, `POSTPONED`, `TBD`, parziali set, penalità, `match_events`).
  - [x] Configurare shell Next.js mobile-first, schema Drizzle read-only, PWA (`manifest.ts`, icone, `sw.js`, meta tag Apple) e `/api/health`.
- [x] **Fase 2 — Core Scraper & Adapter CSI Live:**
  - [x] Implementare `BaseScraper`, client HTTP con rate-limit `>= 1.5s` per dominio, hashing SHA-256, normalizer e geocoder Nominatim con cache su DB.
  - [x] Implementare repository idempotente con change detection (`match_events`) e short-circuit hash.
  - [x] Implementare Adapter 1 funzionante per **CSI Live** (target CSI Modena, tutti i campionati pallavolo) con fixture locali in `scraper/tests/fixtures/` e test unitari/integrazione offline.
- [x] **Fase 3 — Adapter Lega Volley & FIPAV:**
  - [x] Aggiungere parser per Serie A/SuperLega (`legavolley.it` / `legavolleyfemminile.it`).
  - [x] Aggiungere struttura modulare per i portali FIPAV Web Manager regionali/provinciali.
- [x] **Fase 4 — API & Frontend MVP:**
  - [x] Creare endpoint JSON `/api/...` (ricerca, filtri, dettaglio girone, dettaglio squadra, notifiche/eventi) + feed dinamico `/api/calendar/[type]/[id].ics`.
  - [x] Costruire UI mobile-first completa: home con Preferiti in cima, filtri combinabili, vista dettaglio girone/squadra, link Maps/Apple Maps/Waze, condivisione WhatsApp, export Google Calendar/`.ics`.
- [ ] **Fase 5 — Automazione, Notifiche Push & Mappa:**
  - [ ] Attivare workflow GitHub Actions schedulato (weekend frequente / feriali giornaliero) e notifiche Web Push / webhook Telegram opzionale.
  - [x] Aggiungere vista mappa palestre/partite con Leaflet/MapLibre.
