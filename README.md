# COAST 555 v0.13

Persoonlijke trainingsstatus-app (PWA) voor de Coast to Coast Challenge: 555 km op 12 juni 2027.

## In deze versie
- **Vandaag:** dagen tot de start, de training van vandaag, de week en de volgende mijlpaal
- **Schema:** alle weken tot 12 juni
- **Meer:** inloggen, Garmin ophalen, opgeslagen ritten, handmatig toevoegen, CSV-import en back-up

## Schema aanpassen
Het hele schema staat in `schema.json`, met één training per regel. Een dag zonder regel is een rustdag. `"draft": true` toont in de app dat het een concept is. Controleer na een wijziging met `node --test tests/schema_test.mjs`. Dit bestand is openbaar: zet er geen gezondheidsgegevens in.

## Publiceren
GitHub repository: https://github.com/ecknest-jpg/coast-555
Ga naar Settings → Pages → Deploy from a branch → main → /(root).

## Belangrijk
Voor de Garmin-koppeling: zie [de installatiestappen](docs/GARMIN-INSTALLEREN.md). Plaats nooit Garmin-wachtwoorden, API-sleutels of access tokens in deze publieke repository. De huidige CSV-import is experimenteel en de coachmeldingen zijn geen gevalideerde trainings- of medische adviezen.
