const dayMs = 86400000;
export const frequencies = { maand: 12, kwartaal: 4, jaar: 1 };
export const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
export const iso = date => date.toISOString().slice(0, 10);
export const plusDays = (date, days) => iso(new Date(Date.parse(date) + days * dayMs));
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / dayMs);
export const sum = (items, prop) => items.reduce((total, item) => total + (item[prop] || 0), 0);
export const moneySum = items => items.reduce((total, item) => total + Math.round((item.amount || 0) * 100), 0) / 100;

export function mileage(state, through) {
  const candidates = [...state.odometer, ...state.fuel, ...state.maintenance.filter(item => item.confirmed)];
  return candidates.filter(item => item.date && (!through || item.date <= through) && Number.isFinite(item.km)).sort((a, b) => byDate(b, a) || b.km - a.km)[0] || null;
}

export function tyrePosition(state, tyre) {
  const linked = state.maintenance.find(item => item.id === tyre.service);
  const date = linked?.date || tyre.date;
  const km = linked?.km ?? tyre.km;
  const current = tyre.active ? mileage(state) : { km: tyre.removedKm };
  const through = tyre.active ? today() : tyre.removedDate;
  return { date, km, provisional: linked ? !linked.confirmed : Boolean(tyre.provisional),
    distance: Number.isFinite(current?.km) && Number.isFinite(km) && current.km >= km ? current.km - km : null,
    age: tyre.made && tyre.made <= today() ? daysBetween(tyre.made, today()) : null,
    usage: date && through && date <= through ? daysBetween(date, through) : null };
}

export function taskStatus(state, task, day = today()) {
  const log = state.maintenance.filter(row => row.confirmed && row.date <= day && row.tasks.includes(task.id));
  const last = log.sort((a,b) => byDate(b,a) || (b.km ?? -1) - (a.km ?? -1))[0];
  const lastWithKm = log.find(row => Number.isFinite(row.km));
  const metric = { druk: 'pressure', profiel: 'profile' }[task.id];
  const measurements = metric ? ['Voor', 'Achter'].map(position => state.tyres
    .filter(tyre => tyre.active && tyre.position === position && (!tyre.provisional || state.maintenance.some(row => row.id === tyre.service && row.confirmed)))
    .flatMap(tyre => tyre.measurements)
    .filter(row => row.date <= day && Number.isFinite(row[metric]))
    .sort((a,b) => byDate(b,a))[0]) : [];
  const measured = measurements.length && measurements.every(Boolean) ? measurements.sort(byDate)[0].date : '';
  let dateAnchor = [last?.date, measured].filter(Boolean).sort().at(-1);
  if (task.id === 'accu-winter') {
    const start = state.settings.winterStart;
    if (!start || start > day) return { last, dueDate: null, dueKm: null, remainingDays: null, remainingKm: null, status: 'Winterstalling uit' };
    dateAnchor = dateAnchor && dateAnchor > start ? dateAnchor : start;
  }
  const current = mileage(state, day);
  const dueDate = dateAnchor && task.days ? plusDays(dateAnchor, task.days) : null;
  const dueKm = lastWithKm && task.km ? lastWithKm.km + task.km : null;
  const remainingDays = dueDate ? daysBetween(day, dueDate) : null;
  const remainingKm = (dueKm !== null && current && current.km >= lastWithKm.km) ? dueKm - current.km : null;
  const status = (remainingDays !== null && remainingDays <= 0) || (remainingKm !== null && remainingKm <= 0)
    ? 'Verlopen' : (remainingDays !== null && remainingDays <= Math.min(30, Math.ceil(task.days / 5))) || (remainingKm !== null && remainingKm <= Math.min(500, Math.ceil(task.km / 2)))
      ? 'Binnenkort nodig' : ((!task.days || remainingDays !== null) && (!task.km || remainingKm !== null) &&
        (remainingDays !== null || remainingKm !== null)) ? 'In orde' : 'Onbekend';
  return { last, dueDate, dueKm, remainingDays, remainingKm, status };
}

export function expenses(state) {
  const result = state.costs.map(row => ({ ...row, type: row.type || 'Variabel' }));
  if (state.settings.includePurchase && state.bike.purchasePrice !== null) {
    result.push({ id: 'purchase', amount: state.bike.purchasePrice, date: state.bike.purchaseDate, category: 'Aanschaf',
      title: 'Aankoop motor', paid: true, type: 'Incidenteel' });
  }
  for (const row of state.maintenance) {
    if (row.amount === null) continue;
    result.push({ id: row.id, amount: row.amount, date: row.date, category: row.category || 'Onderhoud',
      title: row.title || 'Onderhoud', paid: row.confirmed, type: 'Incidenteel' });
  }
  for (const row of state.tyres) {
    if (!row.bill || row.service || !Number.isFinite(row.price) && !Number.isFinite(row.fitting)) continue;
    result.push({ id: row.id, amount: moneySum([{ amount: row.price }, { amount: row.fitting }]), date: row.date,
      category: 'Banden', title: row.model + ' · ' + row.position, paid: true, type: 'Incidenteel' });
  }
  for (const row of state.fuel) {
    result.push({ id: row.id, amount: row.amount, date: row.date, category: 'Brandstof',
      title: 'Tankbeurt', paid: true, type: 'Variabel' });
  }
  return result.sort((a, b) => byDate(b, a));
}

export function fixedForecast(state, day = today()) {
  const groups = new Map();
  for (const plan of state.recurring) {
    if ((plan.start && plan.start > day) || (plan.end && plan.end < day)) continue;
    const previous = groups.get(plan.group);
    if (!previous || (plan.start || '') >= (previous.start || '')) groups.set(plan.group, plan);
  }
  return [...groups.values()].map(item => ({ ...item, annual: item.amount * frequencies[item.frequency] }));
}

export function nextCharge(plan, day = today()) {
  if (!plan.start) return null;
  const start = new Date(plan.start + 'T12:00:00Z');
  const end = new Date(day + 'T12:00:00Z');
  const interval = 12 / frequencies[plan.frequency];
  if (!Number.isFinite(interval)) return null;
  const offset = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const nextAt = period => {
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + period * interval, 1));
    const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    month.setUTCDate(Math.min(last,start.getUTCDate()));
    return iso(month);
  };
  const period = Math.max(0, Math.floor(offset / interval));
  const first = nextAt(period);
  const next = first < day ? nextAt(period + 1) : first;
  return plan.end && plan.end < next ? null : next;
}

export function fuelSummary(state) {
  const ordered = [...state.fuel].sort((a, b) => a.km - b.km || byDate(a, b));
  let start = null;
  let litres = 0;
  let amount = 0;
  const cycles = [];
  for (const item of ordered) {
    if (start) {
      litres += item.litres;
      amount += item.amount;
    }
    if (!item.full) continue;
    if (start && item.km > start.km && litres > 0) {
      const km = item.km - start.km;
      cycles.push({ date: item.date, km, litres, amount, per100: litres / km * 100 });
    }
    start = item;
    litres = 0;
    amount = 0;
  }
  const km = sum(cycles, 'km');
  const volume = sum(cycles, 'litres');
  return {
    ordered, cycles, per100: km ? volume / km * 100 : null, kmPerL: volume ? km / volume : null,
    price: ordered.length ? moneySum(ordered) / sum(ordered, 'litres') : null, total: moneySum(ordered),
    cost100: km ? moneySum(cycles) / km * 100 : null, range: cycles.length ? km / cycles.length : null
  };
}

export function dotDate(code) {
  if (!/^\d{4}$/.test(code || '')) return null;
  const week = Number(code.slice(0, 2));
  if (week < 1 || week > 53) return null;
  const year = 2000 + Number(code.slice(2));
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = plusDays(iso(jan4), -(jan4.getUTCDay() + 6) % 7);
  const date = plusDays(monday, (week - 1) * 7);
  if (Number(plusDays(date, 3).slice(0, 4)) !== year || date > today()) return null;
  return date;
}

export function fixedMileage(currentKm, lastKm, { everyKm, firstService = false }) {
  // A later inspection covers the milestone already reached, without shifting the next one.
  const completed = lastKm ?? 0;
  const previous = everyKm && Number.isFinite(currentKm) ? Math.floor(currentKm / everyKm) * everyKm : 0;
  if (previous > completed) return previous;
  if (firstService && completed < 1000) return 1000;
  return everyKm ? (Math.floor(completed / everyKm) + 1) * everyKm : null;
}

function plusMonths(day, months) {
  const [year, month, date] = day.split('-').map(Number);
  const end = new Date(Date.UTC(year, month - 1 + months + 1, 0));
  end.setUTCDate(Math.min(date, end.getUTCDate()));
  return iso(end);
}

export function hondaStatus(state, rule, day = today()) {
  const confirmed = state.maintenance.filter(row => row.confirmed && row.date <= day && row.tasks.includes(rule.id))
    .sort((a,b) => byDate(b,a) || (b.km ?? -1) - (a.km ?? -1));
  const last = confirmed[0];
  const lastKm = confirmed.find(row => Number.isFinite(row.km))?.km;
  const currentKm = mileage(state, day)?.km;
  const dueKm = rule.relativeKm ? (lastKm == null ? null : lastKm + rule.relativeKm) :
    fixedMileage(currentKm, lastKm, rule);
  const dueDate = rule.months && last?.date ? plusMonths(last.date, rule.months) : null;
  const remainingKm = dueKm !== null && Number.isFinite(currentKm) ? dueKm - currentKm : null;
  const remainingDays = dueDate ? daysBetween(day, dueDate) : null;
  const due = [remainingKm, remainingDays].filter(value => value !== null);
  const status = due.some(value => value <= 0) ? 'Verlopen' :
    (remainingKm !== null && remainingKm <= 500) || (remainingDays !== null && remainingDays <= 30) ? 'Binnenkort nodig' :
    due.length && (!rule.months || dueDate) ? 'In orde' : 'Onbekend';
  return { last, dueKm, dueDate, remainingKm, remainingDays, status };
}
