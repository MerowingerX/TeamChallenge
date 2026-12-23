# Plan: 1-gegen-1-Duelle (gezielt oder offen)

## Entscheidungen
- Duelle haben eigene Einträge (`duel_entries`, Einheit km) und sind unabhängig von Team-Challenges.
- Beim Eintragen gibt es optional das Häkchen „auch in Teamchallenge übernehmen“. Dann wird in derselben Transaktion ein normaler `entries`-Datensatz angelegt.
- Die Challenge geht gezielt an eine Person oder ist offen („wer nimmt an?“). Bei einer offenen Challenge wird die erste Person, die annimmt, zum Gegner.
- Modus `most`: Wer am Enddatum mehr km hat, gewinnt.
- Modus `first`: Wer zuerst `target` km erreicht, gewinnt. Erreicht es niemand bis zum Ende, gewinnt, wer mehr km hat.
- Bei Gleichstand gibt es keinen Sieger („unentschieden“).
- Status: `pending`, `active`, `finished`, `declined`, `cancelled`.
- Alle Teammitglieder sehen alle Duelle, aber nur die zwei Beteiligten tragen ein.
- Alle Schreibzugriffe laufen über eigene Endpunkte. Die Collection-Regeln erlauben nur Lesen im eigenen Team.
- Das Duell wird beim Lesen und Eintragen automatisch beendet (`settleDuel`). Ein Cron-Job ist nicht nötig.

## 1. Migration `backend/pb_migrations/1766220006_duels.js`
Collection `duels`:
- `team` (relation, cascade)
- `challenger` (relation users, Pflicht, cascade)
- `opponent` (relation users, **optional**; leer = offene Challenge, cascade)
- `mode` (select: most, first)
- `target` (number, km, nur bei first)
- `start` (Datum, wird beim Annehmen gesetzt)
- `end` (Datum, Pflicht)
- `status` (select: pending, active, finished, declined, cancelled)
- `winner` (relation users, optional, kein cascade)
- Regeln: `list`/`view` = `team = @request.auth.team`, `create`/`update`/`delete` = null
- Index auf `team`

Collection `duel_entries`:
- `duel` (relation, cascade)
- `user` (relation, cascade)
- `amount` (number, 0.01–100000)
- `date` (Datum)
- `note` (max 200)
- `created` (autodate)
- Regeln: lesen mit `duel.team = @request.auth.team`, Schreiben null
- Index auf `duel`

Die Down-Migration löscht erst `duel_entries`, dann `duels`.

## 2. Hilfsfunktionen in `backend/pb_hooks/lib.js`
- `sumDuel(id)` liefert Summen je Person und die Eintragsliste.
- `settleDuel(d)`:
  - `pending` und `isoDate(0) > end`: Status `cancelled` (niemand hat angenommen).
  - `active`, Modus `first`: Einträge nach `created` durchlaufen. Wer zuerst `target` erreicht, ist Sieger, Status `finished`.
  - `active` und `isoDate(0) > end`: Mehr km gewinnt, bei Gleichstand bleibt `winner` leer, Status `finished`.
- `duelJSON(d, withEntries)` liefert `{id, challenger, opponent, open, mode, target, start, end, status, winner, score, entries?}`.
  - `open` ist `true`, solange `opponent` leer ist.
  - `score` enthält nur vorhandene Personen, also keinen leeren Schlüssel.
- `findDuel(auth, id)` wirft einen 404, wenn das Duell zu einem anderen Team gehört.
- Alle vier in `module.exports` aufnehmen.

## 3. Endpunkte in `backend/pb_hooks/main.pb.js`
Vor dem Block „GPS tracks“ einfügen. Jeder Handler holt `lib` per `require` im Handler, wie die bestehenden.
- `GET /api/tc/duels` listet die Teamduelle, jedes mit `settleDuel`.
- `GET /api/tc/duels/{id}` liefert ein Duell mit Einträgen.
- `POST /api/tc/duels` mit `{opponent?, mode, target?, end}`:
  - Ist `opponent` gesetzt: Person muss im Team sein (`findTeamUser`) und darf nicht man selbst sein. Ist es leer: offene Challenge.
  - `end >= heute`, bei `first` muss `target > 0` sein.
  - Status `pending`.
- `POST /api/tc/duels/{id}/respond` mit `{action: accept|decline|cancel}`:
  - `accept` bei gezielter Challenge: nur der Gegner. Bei offener Challenge: jedes Teammitglied außer dem Herausforderer.
  - Beim Annehmen läuft alles in `$app.runInTransaction`: Duell neu laden, `status = pending` und bei offener Challenge `opponent` leer prüfen, dann `opponent` setzen (wenn offen), `status = active` und `start = heute`. Wer zu spät kommt, bekommt „Schon vergeben“. Außerdem Fehler, wenn `end` schon vorbei ist.
  - `decline`: nur bei gezielter Challenge, nur durch den Gegner. Status `declined`. Bei offenen Challenges gibt es kein Ablehnen.
  - `cancel`: durch den Herausforderer bei `pending`, oder durch einen Trainer auch bei `active`.
- `POST /api/tc/duels/{id}/entries` mit `{amount, date, note, challenge?, activity?}`:
  - Duell muss `active` sein, nur Beteiligte dürfen eintragen.
  - `amount` zwischen 0,01 und 1000, `date` zwischen `start` und `end`, nicht in der Zukunft.
  - Mit `challenge`+`activity`: `lib.checkEntryData(auth, …)` prüfen. Die Aktivität muss in km oder m zählen (`metresToUnit`). Bei m wird mal 1000 gerechnet.
  - In `$app.runInTransaction` den `duel_entries`-Datensatz und optional den `entries`-Datensatz anlegen (Notiz „Duell“, wenn leer).
  - Danach `settleDuel` und das Duell zurückgeben.
- `DELETE /api/tc/duels/{id}/entries/{entry}`: nur eigene Einträge, nur bei `active`. Der Teameintrag bleibt bestehen.
- Falls Spieler die Teamliste für das Dropdown nicht lesen dürfen (die `users`-Regel erlaubt nur sich selbst oder Trainer): `GET /api/tc/members` mit nur `{id, name}` der Teammitglieder ergänzen.

## 4. Frontend
- `App.svelte`: Routen `/duels` (Liste), `/duels/new` und `/d/{id}` (Detail) ergänzen. Im Regex von `watchForNewVersion` `/duels/new` aufnehmen, damit beim Formular kein Reload kommt.
- `pages/Home.svelte`: Oberhalb der Challenges eine Karte „Duelle“. Sie zeigt:
  - Anfragen an mich,
  - laufende Duelle,
  - offene Challenges anderer unter „Wer traut sich?“ mit Name des Herausforderers, Modus und Enddatum,
  - einen Button „Duell starten“.
- `pages/Duels.svelte` (neu): Liste mit den Gruppen „Anfragen / Offen“, „Laufend“, „Beendet“. Pro Duell: Namen, Stand und Badge (noch X Tage, Sieger).
- `pages/DuelNew.svelte` (neu):
  - Gegner per Dropdown, Standard „Offen für alle im Team“, darunter die Mitglieder.
  - Auswahl der Variante („Wer bis zum Enddatum mehr läuft“ oder „Wer zuerst X km schafft“).
  - Feld „X km“ nur bei `first`, Enddatum, Button „Herausfordern“.
- `pages/Duel.svelte` (neu):
  - Kopf mit beiden Namen (bei offener Challenge „? wartet auf Gegner“), km-Stand und zwei `ProgressBar`s (bei `first` mit Ziel).
  - Gezielt, Betrachter ist der Gegner: „Annehmen“ und „Ablehnen“.
  - Offen, Betrachter ist nicht der Herausforderer: „Challenge annehmen“.
  - `pending`, Betrachter ist der Herausforderer: Hinweis „wartet auf Antwort“ plus „Zurückziehen“.
  - `active` und beteiligt: Eintragsformular mit km, Datum, Notiz und dem Häkchen „Auch in Teamchallenge übernehmen“. Das Häkchen blendet die Auswahl von Challenge und km-Aktivität ein. Die Challenges kommen über `pb.collection("challenges")`, die Aktivitäten über `pb.collection("activities")`. Es werden nur Aktivitäten mit der Einheit km oder m angeboten, und nur Challenges, die zum Datum passen. Die letzte Wahl merkt sich `localStorage` (`tc-last-duel-challenge`).
  - Eintragsliste mit Löschen für eigene Einträge.
  - Bei `finished` ein Siegerbanner (oder „Unentschieden“).
  - Button „Per WhatsApp teilen“ über `openWhatsApp`, analog zu `shareProgress` in `Challenge.svelte`. Bei offenen Challenges lautet der Text: „X fordert das Team heraus: …, wer nimmt an? 👉 Link auf `/#/d/{id}`“.
- Optional: bei Sieg `celebrate(...)` aus `reward.svelte.js` auslösen.
- Der Style folgt den bestehenden Klassen (`card`, `row`, `badge`, `secondary`, `grid2`).

## 5. Tests (lokal mit `scripts/dev.sh`)
1. Zwei Spieler und ein Trainer per `./pocketbase setup` und Spielerverwaltung anlegen.
2. Gezieltes Duell `most` anlegen, annehmen und von beiden eintragen. Prüfen: Stand stimmt, Dritte können nicht eintragen (403), Datum außerhalb des Zeitraums wird abgelehnt.
3. Offene Challenge: Der Herausforderer kann sie nicht selbst annehmen. Zwei andere nehmen fast gleichzeitig an, nur eine gewinnt, die zweite bekommt „Schon vergeben“.
4. Offene Challenge ohne Annahme läuft am `end` ab und wird `cancelled`.
5. Duell `first` mit z. B. 5 km. Der Sieger muss sofort feststehen, und weitere Einträge müssen mit „läuft nicht mehr“ abgelehnt werden.
6. Eintrag mit Häkchen: Er erscheint in der Teamchallenge und in `progress`. Löschen im Duell lässt den Teameintrag stehen.
7. Enddatum in der Vergangenheit simulieren (`end` per Admin-UI `/_/` ändern). Beim nächsten Lesen muss das Duell `finished` sein und der Sieger stimmen. Ein Gleichstand ergibt einen leeren `winner`.
8. Ablehnen und Zurückziehen, dazu der Versuch eines Fremden, bei einer gezielten Challenge zu antworten (403).
9. `cd frontend && npm run build`.

## 6. Abschluss
- README: Endpunkte unter „Eigene API-Endpunkte“ ergänzen.
- Committen, dann `scripts/deploy.sh`. Die Web-App wirkt sofort auch in der Android-App, denn sie lädt die Seite live. Eine neue APK ist nicht nötig.
