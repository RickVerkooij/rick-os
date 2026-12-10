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

## Van opdracht naar publicatie

1. Werk vanaf de actuele `origin/main` in een eigen `codex/<onderwerp>`-branch. Maak per opdracht één pull request voor de geteste wijziging.
2. Schrijf bij een nieuwe app een test voor de belangrijkste gebruikershandeling. Voeg bij opslagwijzigingen regressietests toe die fictieve gegevens uit ondersteunde oude formaten laden en controleren op behoud na herladen, migratie en indien van toepassing import en export. Houd migraties idempotent en zorg dat een teruggedraaide versie bestaande gegevens kan lezen of veilig behoudt.
3. Stage de bestanden en draai `npm ci`, `npx playwright install chromium`, `npm run build` en `npm test`. De build neemt alleen publieke rootbestanden en toegestane bestanden uit appmappen met een `manifest.webmanifest` op. Elke nieuwe PWA krijgt automatisch een test voor de route, installatiebestanden, eigen scope en offline start.
4. Commit na succesvolle tests. Roep `scripts/open-pr.sh 'Korte titel' /pad/naar/beschrijving.md` aan om de branch te pushen, een reviewklare PR aan te maken of te hergebruiken en squash-auto-merge te activeren. Gebruik de bestaande GitHub-aanmelding van Codex. Het script controleert eerst of `main` de verplichte Actions-check afdwingt. Vermeld in de PR wat is getest en welke opslag- of cacheversies wijzigen.
5. Volg de PR-checks tot de merge en daarna de GitHub Pages-workflow tot de publicatiecheck. Los fouten op dezelfde branch op. Als `main` intussen is gewijzigd, werk de PR-branch bij en laat de tests opnieuw lopen. De productieversie staat in `/rick-os/versie.json` als Git-commit. GitHub Actions publiceert uitsluitend vanaf `main`.

### Eenmalige GitHub-instellingen

- Schakel **Allow auto-merge** en squash-merges in. Maak een actieve branch-ruleset voor `main` zonder bypass. Vereis een pull request zonder verplichte menselijke goedkeuring, blokkeer verwijderen en force-pushen, en vereis de statuscheck **Rick OS-controles** van **GitHub Actions**. Vink ook aan dat branches vóór de merge bijgewerkt moeten zijn.
- Kies **Settings → Pages → Source → GitHub Actions**. Beperk de deploymentomgeving `github-pages` tot `main`.

### Gegevens en terugdraaien

- Houd gebruikersgegevens lokaal en gebruik in tests alleen fictieve voorbeelden. De CI scant Git-geschiedenis met Gitleaks en verbergt gematchte waarden in logs. Houd geheimen ook buiten frontendcode, statische bestanden, testuitvoer en PR-teksten. Een PWA kan geen privésleutel veilig bevatten. Gebruik voor diensten met een vereiste geheime sleutel een afzonderlijke servercomponent met afgeschermde geheimen.
- Zoek bij een terugdraaiing de gewenste versie op via GitHub Pages-deployments of `versie.json`. Maak op een nieuwe branch vanaf `main` een `git revert` van de betreffende squash-commit. Behoud compatibele opslag en controleer de serviceworker-cacheversie. Laat dezelfde tests en auto-merge lopen. De revert krijgt een eigen commit en wordt als nieuwe versie gepubliceerd.

## Grenzen voor automatische wijzigingen

- Verwijder, verzwak of omzeil bestaande beveiligingscontroles nooit. Houd onder meer de sleutelcontrole, verplichte tests, bescherming van `main`, beveiligde Pages-publicatie en controles op gegevensbehoud actief. Los een mislukte controle op bij de oorzaak. Wijzig geen drempels, uitzonderingen of testresultaten om alsnog te kunnen mergen.
- Vraag vooraf expliciete toestemming voor veranderingen aan beveiligingsworkflows en verplichte controles, toegangsrechten en GitHub-beveiligingsinstellingen, of de verwerking van gevoelige persoonlijke gegevens. Hieronder vallen ook wijzigingen in opslag, toegang, overdracht en verwijdering van zulke gegevens. Wacht met het aanpassen of publiceren van die wijzigingen tot de gebruiker toestemming geeft.
- Voer gewone appontwikkeling en updates zelfstandig uit via de bestaande test-, PR-, auto-merge- en publicatieworkflow. Vraag daarvoor geen handmatige review of toestemming.
- GitHub vereist de bestaande Actions-check. Zolang dezelfde repository de definitie van die check bevat en er geen onafhankelijke reviewer is, geldt het verbod op het aanpassen of omzeilen van die check ook als instructie aan Codex. Een groene check verifieert de inhoud van de workflow niet onafhankelijk.
- Appmappen op dezelfde GitHub Pages-origin delen browseropslag. Gebruik unieke opslagsleutels en cacheprefixen om botsingen te voorkomen. Gebruik afzonderlijke origins als apps elkaars gegevens niet mogen kunnen lezen. Verstuur persoonlijke gegevens nooit stilzwijgend naar een externe dienst.

## Weekaanbod van Recepten

- GitHub Actions ververst het openbare weekaanbod op maandag om 05.23 UTC en publiceert het samen met de geteste Pages-build. Handmatige runs en gewone publicaties op `main` hergebruiken een geldig aanbod uit dezelfde week. Het aanbod bevat minstens 15 recepten met een herleidbare bron en fotolicentie. Bij onvoldoende aanbod blijft de vorige Pages-publicatie beschikbaar.
- `scripts/weekrecepten.py` zoekt actuele kandidaten in het Engelstalige Wikibooks-kookboek en controleert foto's via Wikimedia Commons. Sla bronrevisie, maker en licentie op. Gebruik geen foto als de koppeling met het gerecht of de herkomst onzeker is.
- Sla overgenomen recepten, beoordelingen en voorkeuren lokaal op. De publicatieworkflow kent deze gegevens niet. Rekenprijzen zijn expliciete modelaannames, geen gemeten supermarktprijzen. Toon onbekende waarden als onbekend. Verzin geen voedingswaarden, porties of brongegevens.
- Vertaal openbare bronrecepten vóór publicatie naar het Nederlands. Het vertaalmodel draait op de Actions-runner en krijgt uitsluitend openbare brontekst. Zet Amerikaanse kookmaten om naar metrische maten met behoud van volume of gewicht. Houd de originele Wikibooks-link zichtbaar en vermeld automatische vertaling en afronding.
- Vertaal eerder bewaarde bronvelden alleen wanneer die nog exact overeenkomen met het oorspronkelijke bronrecept. Laat zelfgeschreven recepten en persoonlijke aanpassingen intact.
