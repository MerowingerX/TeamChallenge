# TrainingsChallenge

Team-Fitness-Challenges als Web-App (PWA): Der Trainer setzt ein Ziel (z. B. 100 km Laufen)
mit erlaubten Alternativen (z. B. Radfahren, 3 km = 1 Punkt). Das Team sieht den gemeinsamen
Fortschritt, der Trainer zusätzlich die Einzelwertung. Login per QR-Code.

Konzept und Entscheidungen: [plan.md](plan.md)

## Aufbau

| Teil | Technik |
|---|---|
| `backend/` | PocketBase 0.40 (SQLite, Auth, REST). Schema in `pb_migrations/`, Logik in `pb_hooks/` |
| `frontend/` | Svelte 5 + Vite, PWA (Manifest + Service Worker). Build landet in `backend/pb_public/` |
| `deploy/` | Docker Compose: PocketBase + Caddy (automatisches HTTPS) |

Eigene API-Endpunkte (`backend/pb_hooks/main.pb.js`):

- `POST /api/tc/join` — Login-Code aus dem QR-Code gegen Session tauschen
- `GET  /api/tc/challenges/{id}/progress` — Teamsumme; Trainer zusätzlich Einzelwerte
- `GET|POST /api/tc/players`, `PATCH|DELETE /api/tc/players/{id}`, `POST /api/tc/players/{id}/token` — Teamverwaltung (Trainer)
- `GET /api/tc/members` — Namen aller Teammitglieder (für die Gegnerauswahl, auch für Spielerinnen)
- `GET|POST /api/tc/duels`, `GET /api/tc/duels/{id}` — 1-gegen-1-Duelle (gezielt oder offen für alle im Team);
  beim Lesen werden abgelaufene bzw. entschiedene Duelle automatisch beendet
- `POST /api/tc/duels/{id}/respond` mit `{action: accept|decline|cancel}` — annehmen, ablehnen, zurückziehen
  (laufende Duelle abbrechen nur Trainer)
- `POST /api/tc/duels/{id}/entries`, `DELETE /api/tc/duels/{id}/entries/{entry}` — km im Duell eintragen,
  optional mit `challenge`+`activity` zugleich als Eintrag in einer Teamchallenge (km/m-Aktivität)

WhatsApp: kein API-Zugang nötig. Trainer hinterlegt den Gruppen-/Kanal-Einladungslink (Team-Seite);
„Stand teilen“ und Login-Links öffnen WhatsApp mit vorbefülltem Text (`api.whatsapp.com/send`,
nicht `wa.me`: dessen Weiterleitung zerstört Emojis).

## GPS-Strecken und Android-App

- Aufzeichnung: `frontend/src/lib/tracker.svelte.js`. In der Android-App mit Hintergrund-Ortung
  (`@capacitor-community/background-geolocation`), im Browser mit eingeschaltetem Bildschirm (Wake Lock).
- Privatzone: erste/letzte 300 m werden auf dem Handy abgeschnitten (`frontend/src/lib/geo.js`).
- Speichern: `POST /api/tc/tracks` legt Eintrag + Strecke in einer Transaktion an. Strecken sieht das ganze
  Team, ohne Namen (Collection `tracks` verweist nur auf den Eintrag, den Spieler nicht lesen dürfen).
- Android-App (`frontend/android/`, Capacitor 9) ist eine Hülle, die die Web-App live von
  `https://challenge.onlinesimon.duckdns.org` lädt: Oberflächen-Änderungen brauchen keine neue APK.
  Neue APK nur bei Änderungen an der Hülle (Plugins, Berechtigungen, Icons).

App-ID `de.merowingerx.trainingschallenge`, signiert mit dem **simonStore-Schlüssel**
(`~/keys/key.properties`). Veröffentlicht wird **nur über den simonStore**; derselbe Lauf
aktualisiert auch den Download auf der Challenge-Seite, von dem die Spielerinnen die App beziehen:

```sh
# 1. versionCode/versionName in frontend/android/app/build.gradle erhöhen
# 2. nur nach Änderungen an Plugins/capacitor.config.json:  (cd frontend && npx cap sync android)
~/simonStore/bin/publish.sh ~/repositories/TrainingsChallenge/frontend/android
```

`publish.sh` ruft danach `frontend/android/simonstore-post-publish.sh` auf: lädt APK +
`version.json` nach `hetzner-8gb:/home/landlord/trainingschallenge/downloads/android/`
(im Container als `/android/` eingebunden, kein Neubau nötig) und prüft den Download per HTTPS.

`scripts/build-android.sh` baut nur lokal (Test per adb). Java 21 liegt unter
`~/.local/share/jdk-21`; `frontend/android/gradle/gradle-daemon-jvm.properties` zwingt Gradle darauf.

## Lokal entwickeln

```sh
scripts/dev.sh                                   # PocketBase :8090 + Vite :5173
cd backend && ./pocketbase setup "Team" "Name"   # Team + Trainer anlegen, gibt Login-Link aus
```

Login-Link für `localhost:5173` anpassen (Ausgabe nutzt die App-URL, lokal `http://localhost:8090`;
`npm run build` im Frontend und dann direkt :8090 öffnen geht auch).

## Deployment (Hetzner)

Läuft auf dem Hetzner-Server (Virtualmin/Apache) unter `/home/landlord/trainingschallenge`:

- Container `trainingschallenge-app-1` nur auf `127.0.0.1:8090` (`deploy/docker-compose.yml`), Daten im Volume `trainingschallenge_pb_data`
- Apache-vhost `/etc/apache2/sites-available/challenge.onlinesimon.duckdns.org.conf` (Vorlage `deploy/apache-challenge.conf`), Proxy auf 8090
- Zertifikat: acme.sh (Let's Encrypt, Webroot `/var/www/acme-challenge`), installiert nach `/etc/apache2/ssl/challenge.onlinesimon.duckdns.org/`, Verlängerung über den bestehenden acme.sh-Cron
- PocketBase-Admin (`/_/`): Zugangsdaten in `/root/trainingschallenge-admin.txt`

```sh
ssh hetzner-8gb
cd /home/landlord/trainingschallenge/deploy
docker compose exec app /pb/pocketbase setup "Teamname" "Trainername"   # Team + Trainer, gibt Login-Link aus
docker compose exec app /pb/pocketbase login-link "Name"                # Login-Link einer Person
```

Update: `scripts/deploy.sh` (lädt hoch, baut, prüft Challenge und Platzbuchung). Vorher committen,
sonst zeigt die Info-Seite die Version mit `*` (nicht committete Änderungen).
Server ohne Webserver auf 80/443: zusätzlich `-f docker-compose.caddy.yml` (Caddy mit automatischem HTTPS).

Backups: PocketBase sichert täglich um 03:00 nach `pb_data/backups` (14 Stück).

