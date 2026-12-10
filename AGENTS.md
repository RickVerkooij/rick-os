# Rick OS

Rick OS is het ontwikkelplatform voor zelfstandige iPhone-webapps. Elke app is rechtstreeks te openen en te gebruiken vanaf het beginscherm van de iPhone.

## Permanente projectinstructies

- Maak iedere app onafhankelijk installeerbaar als PWA op iPhone. Gebruik een eigen map op GitHub Pages met een eigen webadres, naam, app-icoon, Apple-touch-icoon, manifest en serviceworker met een scope die tot die map beperkt blijft.
- Ontwerp moderne, overzichtelijke en toegankelijke interfaces in het Nederlands. Begin bij kleine schermen en houd rekening met aanraking en de veilige schermranden op iPhone.
- Kies zo veel mogelijk gratis technologie. Geef voorrang aan webstandaarden en statische bestanden die zonder betaalde dienst op GitHub Pages werken.
- Bewaar bestaande gebruikersgegevens bij updates. Houd opslagsleutels stabiel, migreer oudere gegevens indien nodig en test met bestaande gegevens en back-ups.
- Sla persoonlijke gegevens lokaal op. Publiceer nooit wachtwoorden, API-sleutels of privégegevens, ook niet in testbestanden, Git-geschiedenis of openbare back-ups.
- Test iedere wijziging via de normale app-route. Controleer bij PWA-wijzigingen ook de werking na installatie, offline gedrag, serviceworker-scope en behoud van gegevens.
- Houd GitHub Pages werkend. Gebruik relatieve verwijzingen voor appbestanden onder het projectpad `/rick-os/`. Werk bij wijzigingen aan offline bestanden de cacheversie van de betreffende app bij.

## Appstructuur

Gebruik `recepten/` als voorbeeld. Bewaar per app de HTML, scripts, stijlen, iconen, het manifest en de serviceworker in de eigen map. Kies een unieke opslagnaam per app, omdat GitHub Pages-apps op hetzelfde domein browseropslag delen. Als een serviceworker boven de appmappen actief is, beperk zijn fetch-afhandeling tot de bestanden van het platform zelf.

De bestaande app staat op `/rick-os/recepten/`. Gebruik voor toekomstige apps de mappen `motor/`, `hardlopen/`, `sportschool/`, `aandelen/`, `notities/` en `voetbal/`. Voeg een map toe zodra de app wordt gebouwd.
