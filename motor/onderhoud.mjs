const groups = [
  ['Ketting en aandrijving', ['spanning', 'smeren', 'reinigen', 'controle-ketting']],
  ['Banden', ['druk', 'profiel', 'voor', 'achter']],
  ['Motor, filters en vloeistoffen', ['olie', 'filter', 'koel', 'lucht', 'bougies', 'kleppen', 'koel-vervangen']],
  ['Remmen', ['remmen', 'remvloeistof', 'remblok', 'remschijf']],
  ['Elektra en bediening', ['scharnieren', 'sloten', 'accu', 'accu-winter', 'accu-vervangen', 'kabel']],
  ['Algemeen en verzorging', ['inspectie', 'proefrit', 'wassen', 'beurt', 'winter']]
];

const defaults = {
  smeren: { km: 500 },
  reinigen: { km: 1000 },
  'controle-ketting': { km: 1000 },
  druk: { days: 14 },
  profiel: { days: 30, name: 'Bandenprofiel controleren', why: 'Meet het profiel van beide banden.' },
  wassen: { days: 30, why: 'Was de motor ook bij vervuiling of na pekelritten.' },
  'accu-winter': { days: 30, name: 'Accu controleren tijdens winterstalling', why: 'Herinnering vanaf de start van je winterstalling.' }
};

export function withMaintenanceDefaults(state) {
  if (state.settings.maintenanceDefaults === 1) return state;
  const tasks = state.tasks.map(task => {
    const interval = defaults[task.id];
    if (!interval || task.intervalSource === 'eigen' || task.km || task.days) return task;
    return { ...task, km: interval.km ?? null, days: interval.days ?? null };
  });
  for (const [id, interval] of Object.entries(defaults)) {
    if (interval.name && !tasks.some(task => task.id === id)) tasks.push({ id, km: null, days: null, ...interval });
  }
  for (const { id, name, category } of hondaRules) {
    if (!tasks.some(task => task.id === id)) tasks.push({ id, name, category, hondaOnly: true, km: null, days: null });
  }
  return { ...state, tasks, settings: { ...state.settings, maintenanceDefaults: 1 } };
}

export function groupTasks(tasks) {
  const grouped = new Map(groups.map(([name]) => [name, []]));
  grouped.set('Eigen werkzaamheden', []);
  for (const task of tasks) {
    const category = groups.find(([, ids]) => ids.includes(task.id))?.[0] ?? task.category;
    (grouped.get(category) ?? grouped.get('Eigen werkzaamheden')).push(task);
  }
  return [...grouped].filter(([, items]) => items.length);
}

export const hondaPage = page => 'https://www.manualslib.mx/manual/574903/Honda-Cb500F-2020.html?page=' + (page + 4);

const [drive, tyres, engine, brakes, controls, general] = groups.map(([name]) => name);
const annual = { everyKm: 12000, months: 12 };
const at24 = { everyKm: 24000 };
const beforeRide = { preRide: true };
const europe = 'Voor de Europese uitvoering met landcode ED.';
const garage = 'Honda schrijft uitvoering door een dealer voor.';
const moreDust = 'Vaker bij gebruik in natte of stoffige gebieden.';
const moreRain = 'Vaker bij rijden in de regen of met vol gas.';

function rules(page, entries) {
  return entries.map(([id, name, category, interval, note]) => ({ id, name, category, page, ...interval, note }));
}

export const hondaRules = [
  ...rules(62, [
    ['brandstofleiding', 'Brandstofleiding inspecteren', engine, annual],
    ['brandstofpeil', 'Brandstofniveau controleren', engine, beforeRide],
    ['gashendel', 'Werking gashendel controleren', controls, { ...annual, ...beforeRide }],
    ['lucht', 'Luchtfilter vervangen', engine, at24, moreDust],
    ['carterventilatie', 'Carterontluchting reinigen', engine, { everyKm: 12000 }, moreRain],
    ['bougies', 'Bougies vervangen', engine, at24, garage],
    ['kleppen', 'Klepspeling controleren', engine, at24, garage],
    ['oliepeil', 'Motoroliepeil controleren', engine, beforeRide],
    ['olie', 'Motorolie vervangen', engine, { ...annual, firstService: true }],
    ['filter', 'Oliefilter vervangen', engine, { ...at24, firstService: true }],
    ['stationair', 'Stationair toerental controleren', engine, annual],
    ['koel', 'Koelvloeistof controleren', engine, { ...annual, ...beforeRide }],
    ['koel-vervangen', 'Koelvloeistof vervangen', engine, { months: 36 }, 'Honda vermeldt dat vervanging technische kennis vereist.'],
    ['koelsysteem', 'Koelsysteem inspecteren', engine, annual],
    ['secundaire-lucht', 'Secundaire luchttoevoer inspecteren', engine, at24],
    ['brandstofdamp', 'Brandstofdampregeling inspecteren', engine, at24, europe]
  ]),
  ...rules(63, [
    ['controle-ketting', 'Aandrijfketting inspecteren', drive, { relativeKm: 1000, ...beforeRide }],
    ['smeren', 'Aandrijfketting smeren', drive, { relativeKm: 1000 }],
    ['kettinggeleider', 'Kettinggeleider inspecteren', drive, { everyKm: 12000 }],
    ['remvloeistof-controle', 'Remvloeistof controleren', brakes, { ...annual, ...beforeRide }],
    ['remvloeistof', 'Remvloeistof vervangen', brakes, { months: 24 }, 'Honda vermeldt dat vervanging technische kennis vereist.'],
    ['remslijtage', 'Slijtage remblokken inspecteren', brakes, { ...annual, ...beforeRide }],
    ['remsysteem', 'Remsysteem inspecteren', brakes, annual],
    ['remlichtschakelaar', 'Remlichtschakelaar inspecteren', brakes, annual],
    ['koplamp', 'Koplampafstelling controleren', controls, annual],
    ['licht-claxon', 'Verlichting en claxon controleren', controls, beforeRide],
    ['motorstopschakelaar', 'Motorstopschakelaar controleren', controls, beforeRide],
    ['koppeling', 'Koppelingssysteem inspecteren', controls, { ...annual, ...beforeRide }],
    ['zijstandaard', 'Zijstandaard inspecteren', controls, { ...annual, ...beforeRide }],
    ['ophanging', 'Ophanging inspecteren', general, annual],
    ['bevestigingen', 'Moeren, bouten en bevestigingen inspecteren', general, annual],
    ['wielen-banden', 'Wielen en banden inspecteren', tyres, { ...annual, ...beforeRide }, garage],
    ['balhoofdlager', 'Balhoofdlagers inspecteren', controls, annual, garage]
  ])
];
