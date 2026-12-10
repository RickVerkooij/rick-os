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
  return { ...state, tasks, settings: { ...state.settings, maintenanceDefaults: 1 } };
}

export function groupTasks(tasks) {
  const grouped = groups.map(([name, ids]) => [name, tasks.filter(task => ids.includes(task.id))]);
  const other = tasks.filter(task => !groups.some(([, ids]) => ids.includes(task.id)));
  return [...grouped, ['Eigen werkzaamheden', other]].filter(([, items]) => items.length);
}
