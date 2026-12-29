# Garmin koppelen, stap voor stap

Je doet dit één keer, op je computer. Deel sleutels en wachtwoorden nooit in een chat of in GitHub.
Supabase is Engelstalig; de namen van knoppen kunnen iets afwijken.

## 1. Zoek je eigen accountnummer op
1. Open [je gebruikers in Supabase](https://supabase.com/dashboard/project/yusuxeqbsukpkmkbvnhj/auth/users).
2. Klik op je eigen e-mailadres, het adres waarmee je in COAST 555 inlogt.
3. Kopieer de **User UID**. Dat is een lange code met streepjes.

Staan er accounts tussen die je niet kent? Die krijgen geen toegang tot je Garmin-gegevens.

## 2. Vertel de functie dat alleen jij erin mag
1. Open [de geheimen in Supabase](https://supabase.com/dashboard/project/yusuxeqbsukpkmkbvnhj/functions/secrets).
2. Controleer of `GARMIN_PERSONAL_API_KEY` in de lijst staat. De inhoud hoef je niet te zien.
3. Voeg een nieuwe toe. Vul bij de naam (**Key** of **Name**) `COAST_OWNER_USER_ID` in en plak bij **Value** de code uit stap 1.
4. Klik op **Save**.

## 3. Zet de functie in Supabase
1. Open [de code](https://github.com/ecknest-jpg/coast-555/blob/main/supabase/functions/garmin-sync/index.ts) en klik rechtsboven de code op het kopieerknopje (**Copy raw file**).
2. Open [de functies in Supabase](https://supabase.com/dashboard/project/yusuxeqbsukpkmkbvnhj/functions).
3. Kies **Deploy a new function** en daarna **Via Editor**. Staat `garmin-sync` er al? Open die dan en kies het tabblad **Code**.
4. Verwijder alle voorbeeldcode en plak de gekopieerde code.
5. Geef de functie precies de naam `garmin-sync`.
6. Klik op **Deploy function** en wacht op de melding dat het gelukt is.

Laat de instelling **Verify JWT** aan staan als je die ziet.

### Later een nieuwe versie plaatsen
Als de code van de functie is veranderd, open je `garmin-sync` in Supabase, kies je **Code**, vervang je alles door de nieuwe code en klik je weer op **Deploy**. De geheimen hoef je niet opnieuw in te vullen.

## 4. Bekijk eerst, sla daarna pas op
1. Open [de app](https://ecknest-jpg.github.io/coast-555/), ga naar **Data** en log in.
2. Klik op **Bekijk laatste 10**. Er wordt nog niets opgeslagen.
3. Vergelijk een buitenrit op de Aeroad, een rit op de Endurace en een indoortraining met Garmin Connect: datum, afstand, duur, hartslag en vermogen. Bij de Endurace hoort "geen vermogen" te staan.
4. Staat ergens "mogelijk dubbel"? Die rit staat er waarschijnlijk al, bijvoorbeeld door invoer met de hand. Na het opslaan telt alleen de Garmin-rit mee; er wordt niets verwijderd.
5. Klopt alles? Klik dan op **Laatste 100 opslaan**.

## Als het niet lukt

| Melding | Wat je doet |
| --- | --- |
| De Garmin-functie is niet bereikbaar | Controleer of de functie precies `garmin-sync` heet en of stap 3 gelukt is. |
| COAST_OWNER_USER_ID is nog niet ingesteld | Doe stap 2 opnieuw en let op de naam. |
| Dit account mag geen Garmin-gegevens ophalen | De code uit stap 1 hoort bij een ander account dan waarmee je nu bent ingelogd. |
| Garmin accepteert de sleutel niet | Maak in Garmin Connect een nieuwe sleutel en vervang `GARMIN_PERSONAL_API_KEY` in Supabase. |

Bij een andere melding: stuur de tekst van de melding door, zonder sleutels.

## Details per activiteit
Tik bij **Analyse** op de naam van een Garmin-activiteit. Je ziet dan cijfers, route, grafieken, zones en rondes, voor zover ze zijn opgenomen. De Personal API van Garmin geeft weer, gekoppelde fiets en schoenen en segmenten niet door.
