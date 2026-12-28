# COAST 555 – centrale opslag met Supabase

## Doel
Activiteiten veilig synchroniseren tussen iPhone, pc en het dashboard. GitHub Pages blijft de frontend-hosting; Supabase verzorgt aanmelden en de centrale PostgreSQL-database.

## Kosten en aandachtspunten
Begin met Supabase Free: momenteel $0, 500 MB database en 50.000 maandelijkse actieve gebruikers. Gratis projecten kunnen na een week inactiviteit automatisch pauzeren. Voor één privégebruiker is dit ruim voldoende om te starten, maar het is geen garantie op ononderbroken beschikbaarheid. Controleer de actuele voorwaarden: https://supabase.com/pricing

## Eenmalige projectconfiguratie
1. Open https://supabase.com/dashboard en maak een account aan of log in.
2. Kies **New project** en maak een project aan met de Free-plan.
3. Kies een sterke databasewachtwoordzin en bewaar die in je eigen wachtwoordmanager. Deel deze niet in ChatGPT of GitHub.
4. Kies een EU-regio als die bij het aanmaken beschikbaar is.
5. Open **SQL Editor** in je Supabase-project.
6. Kopieer de volledige inhoud van `supabase/schema.sql`, plak die in de SQL Editor en klik **Run**.
7. Open **Project Settings → API** (of de API Keys-pagina) en haal de **Project URL** en de **publishable key** op. Bij oudere projecten kan deze als anon/public key worden getoond.
8. Deel hier alleen de Project URL en publishable/anon key. Die sleutel is bedoeld voor gebruik in een publieke client en wordt door Row Level Security begrensd. Deel nooit de database password, secret key of service_role key.

## Beveiligingsmodel
- Elke activiteit krijgt een `user_id` uit de ingelogde Supabase Auth-sessie.
- Row Level Security (RLS) beperkt lezen, toevoegen, wijzigen en verwijderen tot de eigen gebruiker.
- De frontend gebruikt uitsluitend de publishable/anon key.
- De database password, secret key en service_role key komen nooit in GitHub Pages, HTML/JavaScript of de browser.
- Lokale activiteiten blijven behouden totdat een gecontroleerde migratie en vergelijking zijn afgerond.

## Migratie- en synchronisatievolgorde
1. Supabase project aanmaken en SQL-schema uitvoeren.
2. In de app e-mail/wachtwoord aanmelden en sessieherstel toevoegen.
3. Lokale activiteiten voorzien van stabiele client-ID's.
4. Eenmalige migratie met aantallen en totalen vergelijken; niets lokaal verwijderen.
5. Centrale opslag als bron gebruiken; lokale cache behouden voor offline gebruik.
6. Dashboard dezelfde beveiligde dataset laten lezen.
7. Testen op pc en iPhone, inclusief aanmelden, toevoegen, wijzigen, verwijderen en opnieuw openen.

## Huidige status
Dit document en schema bereiden de backend voor. De app gebruikt nog steeds lokale browseropslag totdat de Supabase-gegevens zijn ingesteld en de frontend-integratie is getest.
