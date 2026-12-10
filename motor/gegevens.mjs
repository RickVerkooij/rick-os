export const categories = ['Aanschaf', 'Verzekering', 'Motorrijtuigenbelasting', 'Brandstof', 'Onderhoud',
  'Reparaties', 'Banden', 'Accessoires', 'Motorkleding', 'Schoonmaakproducten', 'Gereedschap', 'Stalling', 'Overige kosten'];

export const sources = {
  honda: ['Honda Europa · kies CB500FA en modeljaar', 'https://www.hondamotopub.com/HMEE/'],
  manual: ['Honda-handleiding CB500FK/FAK · cataloguslink', 'https://www.bike-parts-honda.com/catalog/honda-user-manuals/owner-CB500FK-FAK-EN-honda-user-manuals'],
  parts: ['Onderdelencatalogus · 2020 CB 500 F ABS (CB500FAK)', 'https://www.bike-parts-honda.com/honda-motorcycle/500-MOTO/CB/2020/CB500FAK/42071'],
  tax: ['Belastingdienst · motorrijtuigenbelasting berekenen', 'https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen'],
  tyres: ['Michelin · Road 6', 'https://www.michelin.nl/motorbike/tyres/michelin-road-6'],
  jacket: ['REV’IT!', 'https://revitsport.com/'],
  helmet: ['SHARK Helmets', 'https://shark-helmets.com/'],
  boots: ['Falco', 'https://www.giannifalco.com/']
};

export const quoteLines = [
  ['Arbeid kleine beurt', 187.50], ['Oliefilter', 8.29], ['Fuel Inject & Valve Cleaner', 9.49],
  ['Remvloeistof', 13.99], ['Motorolie', 50.32], ['Arbeid bandenset vervangen', 85],
  ['Voorband na korting', 167.68], ['Achterband na korting', 218.88], ['Verwijderingsbijdrage', 8]
];

const workshop = [
  ['inspectie','Algehele technische controle','Een controle legt slijtage en gebreken vroeg bloot.'],
  ['olie','Motorolie vervangen','Olie beschermt en koelt de motor.'],
  ['filter','Oliefilter vervangen','Het filter houdt vuil uit de oliekringloop.'],
  ['druk','Bandenspanning controleren','De juiste koude bandenspanning helpt bij grip en stuurgedrag.'],
  ['spanning','Kettingspanning aanpassen','Een te strakke of te losse ketting belast de aandrijving.'],
  ['smeren','Ketting smeren','Smering helpt slijtage en corrosie te beperken.'],
  ['koel','Koelvloeistof controleren','Een correct niveau helpt oververhitting voorkomen. Controleer bij koude motor.'],
  ['remmen','Remmen schoonmaken en invetten','Laat remonderdelen controleren of reinigen volgens de werkplaatshandleiding.'],
  ['remvloeistof','Remvloeistof vervangen','Remvloeistof veroudert. Laat het remsysteem controleren bij twijfel.'],
  ['scharnieren','Scharnier- en draaipunten smeren','Soepele verbindingen helpen de bediening gangbaar houden.'],
  ['sloten','Slotjes smeren','Onderhoud met een geschikt middel voorkomt vastlopen.'],
  ['accu','Accu controleren en bijladen','Controleer de accu vóór langere stilstand.'],
  ['kabel','Kabelspeling afstellen','De voorgeschreven speling helpt de bediening vrij te bewegen.'],
  ['voor','Voorband vervangen','Bewaar montagedatum, kilometerstand en bandgegevens per band.'],
  ['achter','Achterband vervangen','Bewaar montagedatum, kilometerstand en bandgegevens per band.'],
  ['proefrit','Eindcontrole en proefrit','Controleer dat de verrichte werkzaamheden goed zijn afgerond.']
];

const extra = [
  ['reinigen','Ketting schoonmaken','Maak schoon bij vervuiling. Controleer vaker na regen, pekel of intensief gebruik.'],
  ['controle-ketting','Kettingspanning controleren','Controleer op meerdere punten volgens de handleiding.'],
  ['lucht','Luchtfilter vervangen','Een schoon filter beschermt de motor tegen vuil.'],
  ['bougies','Bougies vervangen','Bougies zorgen voor de ontsteking.'],
  ['kleppen','Klepspeling controleren','De voorgeschreven klepspeling voorkomt schade. Laat meten als je twijfelt.'],
  ['koel-vervangen','Koelvloeistof vervangen','Gebruik de door Honda voorgeschreven koelvloeistof.'],
  ['remblok','Remblokken vervangen','Controleer slijtage volgens de voorgeschreven grenswaarden.'],
  ['remschijf','Remschijven controleren','Laat schade en dikte controleren in geval van twijfel.'],
  ['accu-vervangen','Accu vervangen','Volg de aansluitvolgorde en het accutype uit de handleiding.'],
  ['wassen','Motor wassen','Verwijder zout en vuil, vooral na pekelritten.'],
  ['beurt','Algemene onderhoudsbeurt','Leg werkzaamheden en gebruikte onderdelen vast.'],
  ['winter','Winterstalling voorbereiden','Controleer de motor vóór langdurige stilstand in de schuur.']
];

export const checklists = {
  Winterstalling: ['Was de motor en laat hem volledig drogen', 'Controleer de ketting en smeer zo nodig', 'Controleer de koude bandenspanning', 'Controleer ventilatie en vocht in de stenen schuur', 'Controleer de accu en gebruik indien nodig een geschikte onderhoudslader', 'Gebruik een ademende hoes op een droge, afgekoelde motor'],
  Voorjaar: ['Controleer de acculading', 'Controleer banden en koude spanning', 'Controleer vloeistofniveaus en lekkages', 'Controleer remmen, bediening en verlichting', 'Inspecteer de ketting vóór de eerste rit'],
  'Langere rit': ['Controleer banden op zichtbare schade en koude spanning', 'Controleer verlichting, ketting en vloeistofniveaus', 'Controleer de remmen en bevestiging van bagage'],
  Veiligheidscontrole: ['Controleer banden, profiel en spanning', 'Controleer verlichting en remmen', 'Controleer op lekkage en losse onderdelen'],
  Wassen: ['Laat de motor afkoelen', 'Verwijder zand en vuil zonder hoge druk op lagers of elektra', 'Droog de motor en controleer de ketting'],
  Kettingonderhoud: ['Zet de motor stabiel en zet het contact uit', 'Controleer vuil, schade en spanning volgens de handleiding', 'Reinig en smeer waar nodig, met stilstaande motor']
};

export function seed() {
  const quote = {
    id: 'offerte-beurt', date: '2026-09-28', km: 12325, tasks: workshop.map(item => item[0]),
    title: 'Kleine beurt en vervanging bandenset', provider: 'Blue Bikes Delft', performed: 'Garage',
    amount: 906.47, confirmed: false, products: [
      'Hiflo HF204 oliefilter', 'Putoline Fuel Inject & Valve Cleaner, 150 ml', 'Putoline Brakefluid DOT 4',
      'Putoline N-Tech BBR+ 10W-30 motorolie, 2,9 liter', 'Michelin Road 6 voorband, 120/70 ZR17',
      'Michelin Road 6 achterband, 160/60 ZR17'
    ].join('\n'), notes: 'Volgens offerte. Bevestig de datum, werkzaamheden en betaalde kosten na controle.'
  };
  return {
    version: 1,
    bike: { model: 'Honda CB500F', type: 'CB500FA', year: 2020, license: 'A2', fuel: 'Benzine',
      color: 'Pearl Metalloid White, donkerblauwe delen, zwart frame en zwarte velgen', shed: 'Droge stenen schuur',
      purchaseDate: '', purchasePrice: 5000, purchaseKm: 11000, purchaseFrom: 'Marktplaats', photo: '' },
    odometer: [{ id: 'bekende-stand', date: '2026-09-28', km: 12325 }],
    tasks: [...workshop, ...extra].map(([id, name, why]) => ({ id, name, why, km: null, days: null })),
    maintenance: [quote],
    tyres: [
      { id: 'eerste-voor', position: 'Voor', model: 'Michelin Road 6', size: '120/70 ZR17', price: 202.89 },
      { id: 'eerste-achter', position: 'Achter', model: 'Michelin Road 6', size: '160/60 ZR17', price: 264.84 }
    ].map(tyre => ({ ...tyre, active: true, service: quote.id, date: quote.date, km: quote.km, dot: '', made: '',
      fitting: null, measurements: [] })),
    recurring: [
      { id: 'polis', group: 'verzekering', category: 'Verzekering', title: 'Centraal Beheer', amount: 39.89, frequency: 'maand', start: '', end: '' },
      { id: 'mrb', group: 'mrb', category: 'Motorrijtuigenbelasting', title: 'Belastingdienst · voorlopig', amount: 39, frequency: 'kwartaal', start: '', end: '' }
    ],
    equipment: [
      ['USB-oplader', 'Accessoire', ''], ['Frame sliders', 'Accessoire', ''], ['REV’IT! Shade 2 H2O motorjas', 'Motorkleding', 'jacket'],
      ['Motoholic MPR605 rugprotector', 'Motorkleding', ''], ['SHARK D-Skwal 3 helm, matzwart', 'Motorkleding', 'helmet'],
      ['Falco Patrol 2 motorschoenen', 'Motorkleding', 'boots']
    ].map(([title, kind, source], i) => ({ id: `bezit-${i}`, title, kind, source })),
    costs: [], fuel: [], wishes: [], documents: [],
    reminders: [{ id: 'jaarlijkse-mrb-controle', title: 'Controleer het motorrijtuigenbelastingtarief', date: '2027-01-01',
      repeat: 365, notes: 'Gebruik de officiële Belastingdienst-rekenhulp voor motor, Zuid-Holland en het actuele tarief.' }],
    settings: { includePurchase: true, budget: null, budgetPeriod: 'maand', residual: null, hideStart: false, theme: 'dark', checks: {} }
  };
}
