# COAST 555 v0.11

Mobiele PWA-basis voor de persoonlijke voorbereiding op de Coast to Coast Challenge (555 km).

## In deze versie
- Mobiel dashboard met countdown naar 12 juni 2027
- Starttrainingsschema met vier fietsdagen en circa 8–10 uur als uitgangspunt
- Lokale registratie van activiteiten
- Eenvoudige CSV-import (experimenteel; controleer eenheden en resultaten)
- Basis coachmeldingen op basis van geregistreerde weekuren
- JSON-export van lokale activiteiten
- PWA-bestanden voor installatie op iPhone/iPad

## Publiceren
GitHub repository: https://github.com/ecknest-jpg/coast-555
Ga naar Settings → Pages → Deploy from a branch → main → /(root).

## Belangrijk
De Garmin-koppeling staat klaar maar is nog niet met echte gegevens getest; zie [de installatiestappen](docs/GARMIN-INSTALLEREN.md). Plaats nooit Garmin-wachtwoorden, API-sleutels of access tokens in deze publieke repository. De huidige CSV-import is experimenteel en de coachmeldingen zijn geen gevalideerde trainings- of medische adviezen.

## Volgende stappen
1. GitHub Pages publiceren en mobiel testen.
2. Garmin API-toegang en beveiligde backend onderzoeken.
3. CSV/FIT-import robuust maken.
4. Coachlogica uitbreiden met duur, intensiteit, hartslag, vermogen en herstel.
