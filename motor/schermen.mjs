import { groupTasks, hondaRules, hondaPage } from './onderhoud.mjs';
import { categories, checklists, quoteLines, sources } from './gegevens.mjs';
import { byDate, daysBetween, expenses, fixedForecast, fuelSummary, hondaStatus, mileage, moneySum, nextCharge, plusDays, sum, taskStatus, today, tyrePosition } from './rekenen.mjs';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const currency = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const number = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 });
const formatter = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const cash = value => Number.isFinite(value) ? currency.format(value) : 'Onbekend';
export const measurement = (value, unit = '') => Number.isFinite(value) ? number.format(value) + (unit ? ' ' + unit : '') : 'Onbekend';
export const date = value => value && Number.isFinite(Date.parse(value)) ? formatter.format(new Date(value)) : 'Onbekend';
const sort = rows => [...rows].sort((a,b) => byDate(b,a));
const iconPaths = {
  garage: 'M3 11 12 4l9 7v9h-5v-6H8v6H3z', maintenance: 'm14 7 3-3 3 3-3 3-2-1-8 9-2-2 9-8z',
  costs: 'M4 20V4m0 16h16M8 16v-4m4 4V8m4 8v-6m4 6V5',
  wishes: 'M12 20 4 12C-1 6 8 2 12 8c4-6 13-2 8 4z', more: 'M4 12h1m6 0h1m6 0h1',
  speed: 'M5 18a8 8 0 1 1 14 0m-7-5 4-4', fuel: 'M4 21V4h10v17M1 21h16M4 11h10m3-4 3 3v7a2 2 0 0 1-4 0v-3h-2',
  chain: 'M11 8l2-2a4 4 0 0 1 6 6l-4 4m-2 0-2 2a4 4 0 0 1-6-6l4-4m0 7 6-6',
  plus: 'M12 4v16M4 12h16', tyre: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18m0 5a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
  bell: 'M5 17h14l-2-3v-4a5 5 0 0 0-10 0v4zm5 3h4'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[name] || iconPaths.plus}"/></svg>`;
export const button = (label, action, id = '', extra = '') =>
  `<button type="button" data-action="${action}" data-id="${esc(id)}" ${extra}>${label}</button>`;
export const heading = (title, action = '') => `<div class="section-head"><h2>${title}</h2>${action}</div>`;
const statusStyle = { 'In orde': 'ok', 'Binnenkort nodig': 'warn', 'Verlopen': 'bad', 'Onbekend': 'neutral' };
const badge = value => `<span class="badge ${statusStyle[value] || 'neutral'}">${esc(value)}</span>`;
const panel = content => `<section class="panel">${content}</section>`;
const empty = text => `<p class="quiet">${text}</p>`;
const primary = 'class="primary"';
const stat = (title, value, sub = '') => `<article class="stat"><span>${title}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</article>`;
const itemButtons = (key, id) => `<div class="actions">${button('Bewerken', 'edit', key + ':' + id)}${button('Verwijderen', 'remove', key + ':' + id, 'class="text-button"')}</div>`;
const item = (title, meta, body = '', actions = '') => `<article class="panel entry"><h3>${esc(title)}</h3><p class="quiet">${meta}</p>${body}${actions}</article>`;
const details = (summary, content) => `<details><summary>${summary}</summary>${content}</details>`;
const safeLink = value => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
};
export const link = (label, href) => {
  const valid = safeLink(href);
  return valid ? `<a href="${esc(valid)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : esc(label);
};
export const sourceLink = code => sources[code] ? link(...sources[code]) : '';

export function navigation(tab) {
  return [['Garage','garage'],['Onderhoud','maintenance'],['Kosten','costs'],['Wishlist','wishes'],['Meer','more']]
    .map(([name,key]) => button(icon(key) + `<span>${name}</span>`, 'tab', key, `aria-current="${tab === key ? 'page' : 'false'}"`)).join('');
}

function dueReminders(state) {
  return state.reminders.map(row => {
    let next = row.date;
    const interval = row.repeat;
    if (row.done && interval) next = plusDays(next, interval);
    return { ...row, next };
  }).filter(row => !row.done || row.repeat).sort((a,b) => a.next.localeCompare(b.next));
}

function galleryPhoto(id, alt, photo) {
  const url = photo(id);
  return url ? `<img class="entry-photo" src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : '';
}

export function garage(state, photo) {
  const odo = mileage(state);
  const fuel = fuelSummary(state);
  const day = today();
  const paid = expenses(state).filter(row => row.paid);
  const known = state.maintenance.filter(row => row.confirmed).sort((a,b) => byDate(b,a));
  const pending = state.maintenance.find(row => !row.confirmed);
  const checks = [
    ...state.tasks.map(task => ({ ...task, ...taskStatus(state, task) })),
    ...hondaRules.map(rule => ({ name: rule.name + ' · Honda', ...hondaStatus(state, rule) }))
  ];
  const urgent = checks.filter(row => row.status === 'Verlopen' || row.status === 'Binnenkort nodig').slice(0, 3);
  const reminders = dueReminders(state).slice(0, 3);
  const tyres = state.tyres.filter(row => row.active);
  const monthly = moneySum(paid.filter(row => row.date?.slice(0,7) === day.slice(0,7)));
  const yearly = moneySum(paid.filter(row => row.date?.slice(0,4) === day.slice(0,4)));
  return `<section class="hero">
    <img src="${esc(photo(state.bike.photo) || './motor.webp')}" alt="${esc(state.bike.model)} in wit en donkerblauw">
    <div class="hero-copy"><p>${esc(state.bike.type)} <span>·</span> ${esc(state.bike.year)} <span>·</span> ${esc(state.bike.license)}</p>
    <h2>${esc(state.bike.model)}</h2>
    <div class="hero-meter">${icon('speed')} <div><strong>${measurement(odo?.km,'km')}</strong><small>${odo ? 'Laatst geregistreerd op ' + date(odo.date) : 'Kilometerstand onbekend'}</small></div>
      ${button('Bijwerken', 'edit', 'odometer', primary)}</div></div>
    ${state.bike.photo ? '' : '<small class="hero-credit">Modelillustratie</small>'}
  </section>
  ${heading('Snel registreren')}
  <div class="quick">
    ${[['Onderhoud','edit','maintenance','maintenance'],['Ketting reinigen','quick','reinigen','chain'],['Ketting smeren','quick','smeren','chain'],
      ['Tankbeurt','edit','fuel','fuel'],['Kilometerstand','edit','odometer','speed'],['Kosten','edit','costs','costs']]
      .map(([label,action,id,picture]) => button(icon(picture) + `<span>${label}</span>`, action, id)).join('')}
  </div>
  ${heading('Kosten & verbruik', button('Naar kosten', 'tab', 'costs', 'class="text-button"'))}
  <div class="metrics">${stat('Deze maand', cash(monthly))}${stat('Dit jaar',cash(yearly))}
    ${stat('Sinds aankoop',cash(moneySum(paid)),'Bevestigde bedragen')}${stat('Brandstofverbruik', measurement(fuel.per100,'l/100 km'), fuel.cycles.length ? `${fuel.cycles.length} volle-tankcyclus(sen)` : 'Nog geen twee volle tankbeurten')}</div>
  ${heading('Onderhoud en controles', button('Onderhoud', 'tab', 'maintenance', 'class="text-button"'))}
  ${urgent.length ? panel(urgent.map(row => `<div class="statusline"><span>${esc(row.name)}</span>${badge(row.status)}</div>`).join(''))
    : panel(empty(checks.some(row => row.status !== 'Onbekend') ? 'Geen onderhoud dat binnenkort nodig is.' : 'Bevestig de offerte en stel intervallen in om vervaldata te berekenen.'))}
  ${pending ? panel(`<h3>${esc(pending.title)}</h3><p class="quiet">${date(pending.date)} · ${cash(pending.amount)} · offerte, nog onbevestigd</p>${button('Offerte controleren', 'edit', 'maintenance:' + pending.id, primary)}`) : ''}
  ${known[0] ? panel(`<h3>Laatst uitgevoerd</h3><p>${esc(known[0].title || 'Onderhoud')} · ${date(known[0].date)}</p>`) : ''}
  ${heading('Banden & herinneringen', button('Banden bekijken', 'sub', 'tyres', 'class="text-button"'))}
  ${panel(tyres.length ? tyres.map(tyre => {
    const info = tyrePosition(state, tyre);
    const latest = sort(tyre.measurements)[0];
    return `<div class="statusline"><div><strong>${tyre.position} · ${esc(tyre.model)}</strong><small>${info.provisional ? 'Montage voorlopig' : measurement(info.distance,'km gereden')} · profiel ${measurement(latest?.profile,'mm')}</small></div>${icon('tyre')}</div>`;
  }).join('') : empty('Geen actieve banden geregistreerd.'))}
  ${panel(reminders.length ? reminders.map(row => `<div class="statusline"><span>${esc(row.title)}</span><time>${date(row.next)}</time></div>`).join('') : empty('Geen geplande eigen herinneringen.'))}
  ${!state.settings.hideStart ? panel(`<h3>Nog aan te vullen</h3><p class="quiet">${[
    !state.bike.purchaseDate && 'Aankoopdatum', !state.recurring.some(row => row.group === 'verzekering' && row.start) && 'Ingangsdatum verzekering',
    pending && 'Offerte bevestigen', tyres.some(tyre => !tyre.measurements.some(measure => Number.isFinite(measure.profile))) && 'Profieldiepte'
  ].filter(Boolean).join(' · ') || 'Je bekende startgegevens zijn aangevuld.'}</p>
  ${button('Verbergen', 'hide-start', '', 'class="text-button"')}`) : ''}`;
}

function officialMaintenance(state) {
  return `${heading('Honda-onderhoudsschema')}
    <p class="quiet">CB500F 2020 · Europese uitvoering (ED). Vaste kilometerstanden blijven op de kilometerteller staan. Bij een kilometergrens en een kalendertermijn geldt de eerst bereikte grens. ${sourceLink('honda')}</p>
    ${groupTasks(hondaRules).map(([category, rules]) => panel(details(
      `<span>${category}</span><small class="quiet"> · ${rules.length}</small>`,
      rules.map(rule => {
        const row = hondaStatus(state, rule);
        const plan = [
          rule.preRide && 'Voor elke rit',
          rule.firstService && 'Bij 1.000 km',
          rule.everyKm && 'Op elke ' + measurement(rule.everyKm, 'km') + ' van de kilometerteller',
          rule.relativeKm && 'Elke ' + measurement(rule.relativeKm, 'km') + ' sinds uitvoering',
          rule.months === 12 && 'Jaarlijks',
          rule.months > 12 && 'Elke ' + rule.months / 12 + ' jaar'
        ].filter(Boolean);
        const next = [row.dueKm !== null && measurement(row.dueKm, 'km'), row.dueDate && date(row.dueDate)].filter(Boolean);
        return `<details class="maintenance-task"><summary><span>${esc(rule.name)}</span>${next.length ? badge(row.status) : ''}</summary>
          <dl><dt>Honda-interval</dt><dd>${plan.join(' · ')}</dd>
          <dt>Laatst bevestigd</dt><dd>${row.last ? date(row.last.date) + ' · ' + measurement(row.last.km, 'km') : 'Onbekend'}</dd>
          ${rule.everyKm || rule.firstService || rule.relativeKm || rule.months ? `<dt>Volgend moment</dt><dd>${next.join(' of ') || 'Registreer eerst een uitvoering'}${rule.months && !row.dueDate && next.length ? ' · kalendertermijn onbekend' : ''}</dd>` : ''}</dl>
          ${rule.note ? `<p>${esc(rule.note)}</p>` : ''}
          <p>${link('Honda-gebruikershandleiding · CB500F 2020 · p. ' + rule.page, hondaPage(rule.page))}</p>
          ${button(rule.preRide && next.length ? 'Periodiek onderhoud registreren' : 'Uitgevoerd registreren', 'log-task', rule.id)}</details>`;
      }).join('')
    ))).join('')}`;
}

export function maintenance(state, find, historyFilter = '') {
  const query = find.toLowerCase();
  const name = id => state.tasks.find(task => task.id === id)?.name || 'Verwijderde taak';
  const records = sort(state.maintenance).filter(row =>
    (!historyFilter || row.confirmed === (historyFilter === 'bevestigd')) &&
    [row.title, row.provider, row.products, row.notes, ...row.tasks.map(name)].join(' ').toLowerCase().includes(query));
  return `${heading('Onderhoud', button('+ Registreren', 'edit', 'maintenance', primary))}
    <section class="panel"><div class="actions">${button('Ketting reinigen', 'quick', 'reinigen')}${button('Ketting smeren', 'quick', 'smeren')}</div></section>
    ${officialMaintenance(state)}
    ${heading('Persoonlijk preventief onderhoud', button('+ Eigen taak', 'edit', 'tasks'))}
    <p class="quiet">Eigen intervallen tellen vanaf de laatste bevestigde uitvoering. Bij een termijn in dagen én kilometers geldt de eerst bereikte grens.</p>
    <div class="actions">${button(state.settings.winterStart ? 'Winterstalling beëindigen' : 'Winterstalling starten', 'winter-storage')}</div>
    ${groupTasks(state.tasks.filter(task => !task.hondaOnly)).map(([category, tasks]) => panel(details(
      `<span>${category}</span><small class="quiet"> · ${tasks.length}</small>`,
      tasks.map(task => {
        const row = taskStatus(state, task);
        const interval = [task.km && measurement(task.km,'km'), task.days && measurement(task.days,'dagen')].filter(Boolean).join(' of ');
        return `<details class="maintenance-task"><summary><span>${esc(task.name)}</span>${badge(row.status)}</summary>
          <p>${esc(task.why)}</p>
          <dl><dt>Eigen interval</dt><dd>${interval || 'Geen interval ingesteld'}</dd>
          <dt>Laatst geregistreerd</dt><dd>${row.last ? date(row.last.date) + ' · ' + measurement(row.last.km,'km') : 'Onbekend'}</dd>
          <dt>Opnieuw nodig</dt><dd>${[row.dueDate && date(row.dueDate), row.dueKm !== null && measurement(row.dueKm,'km')].filter(Boolean).join(' of ') || 'Nog niet berekenbaar'}</dd>
          <dt>Resterend</dt><dd>${[row.remainingDays !== null && measurement(row.remainingDays,'dagen'), row.remainingKm !== null && measurement(row.remainingKm,'km')].filter(Boolean).join(' · ') || 'Onbekend'}</dd></dl>
          <div class="actions">${button('Interval instellen', 'edit', 'tasks:' + task.id)}${button('Uitgevoerd registreren', 'log-task', task.id)}</div></details>`;
      }).join('')
    ))).join('')}
    ${heading('Historie')}
    <div class="fields"><label class="search">Zoek in historie<input type="search" id="search" value="${esc(find)}" placeholder="Garage, taak of onderdeel"></label>
    <label>Status<select id="history-filter">
    ${[['','Alle registraties'],['bevestigd','Bevestigd'],['offerte','Offerte']].map(([value,label]) =>
      `<option value="${value}" ${value === historyFilter ? 'selected' : ''}>${label}</option>`).join('')}
    </select></label></div>
    ${records.length ? records.map(row => item(row.title || 'Onderhoud', `${date(row.date)} · ${measurement(row.km,'km')} · ${row.confirmed ? 'Bevestigd' : 'Offerte'}`,
      details('Werkzaamheden en onderdelen', `<p>${esc(row.performed)} ${esc(row.provider)}</p><ul>${row.tasks.map(id => `<li>${esc(name(id))}</li>`).join('')}</ul>
        <p class="multiline">${esc(row.products)}</p><p class="multiline">${esc(row.notes)}</p><p>${cash(row.amount)}</p>
        ${row.id === 'offerte-beurt' ? details('Oorspronkelijke prijsopbouw excl. btw', `<dl>${quoteLines.map(([label,amount]) => `<dt>${esc(label)}</dt><dd>${cash(amount)}</dd>`).join('')}
        <dt>Subtotaal</dt><dd>${cash(749.15)}</dd><dt>Btw</dt><dd>${cash(157.32)}</dd><dt>Totaal incl. btw</dt><dd>${cash(906.47)}</dd></dl>`) : ''}`),
      `<div>${itemButtons('maintenance', row.id)}${button('Bijlage koppelen', 'document', 'maintenance:' + row.id)}</div>`)).join('')
      : panel(empty('Geen passende onderhoudsregistraties.'))}`;
}

function bars(values, format = cash) {
  if (!values.length) return empty('Nog geen gegevens voor een grafiek.');
  const max = Math.max(1, ...values.map(item => item.amount));
  return `<div class="bars">${values.map(row => `<div class="bar-row"><span>${esc(row.title)}</span><meter min="0" max="${max}" value="${row.amount}" aria-label="${esc(row.title)}"></meter><strong>${format(row.amount)}</strong></div>`).join('')}</div>`;
}

function line(values, label, unit) {
  if (values.length < 2) return empty('De grafiek verschijnt na twee metingen.');
  const ys = values.map(value => value.amount);
  const high = Math.max(...ys);
  const low = Math.min(...ys);
  const coords = values.map((value, i) => [12 + i / (values.length - 1) * 276, 86 - (value.amount - low) / (high - low || 1) * 70]);
  return `<figure class="line"><figcaption>${esc(label)} · ${measurement(low,unit)} tot ${measurement(high,unit)}</figcaption>
    <svg viewBox="0 0 300 102" role="img" aria-label="${esc(label)}"><polyline points="${coords.map(point => point.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="3"/>
    ${coords.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`).join('')}</svg>
    <div class="chart-labels"><span>${esc(values[0].title)}</span><span>${esc(values.at(-1).title)}</span></div></figure>`;
}

function groupExpenses(rows, period) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.date) continue;
    const year = row.date.slice(0,4);
    const month = row.date.slice(0,7);
    const key = period === 'jaar' ? year : period === 'kwartaal' ? year + ' · K' + Math.ceil(Number(month.slice(5)) / 3) : month;
    groups.set(key, (groups.get(key) || 0) + Math.round(row.amount * 100));
  }
  return [...groups].sort(([a],[b]) => a.localeCompare(b)).map(([title, amount]) => ({ title, amount: amount / 100 }));
}

export function costs(state, filter) {
  const rows = expenses(state);
  const paid = rows.filter(row => row.paid);
  const day = today();
  const years = [...new Set([day.slice(0,4), ...rows.flatMap(row => row.date ? [row.date.slice(0,4)] : [])])].sort().reverse();
  const yearRows = paid.filter(row => row.date?.startsWith(filter.year));
  const activeRows = filter.period === 'jaar' ? paid : yearRows;
  const forecast = sum(fixedForecast(state), 'annual');
  const current = mileage(state);
  const km = current && Number.isFinite(state.bike.purchaseKm) && current.km > state.bike.purchaseKm ? current.km - state.bike.purchaseKm : null;
  const months = state.bike.purchaseDate ? Math.max(1, (daysBetween(state.bike.purchaseDate, day) + 1) / 30.4375) : null;
  const installed = moneySum(paid);
  const estimatedOwnership = state.settings.residual !== null && state.bike.purchasePrice !== null
    ? installed + (state.settings.includePurchase ? 0 : state.bike.purchasePrice) - state.settings.residual : null;
  const budgetSpan = state.settings.budgetPeriod === 'jaar' ? 4 : 7;
  const budgetSpent = moneySum(paid.filter(row => row.date?.slice(0,budgetSpan) === day.slice(0,budgetSpan)));
  const stats = `${stat('Sinds aankoop',cash(installed),'Ook bevestigde bedragen zonder datum')}
    ${stat('Gemiddeld per maand',cash(months && months > 0 ? installed / months : null))}
    ${stat('Kostprijs per km',cash(km ? installed / km : null))}
    ${stat('Vaste jaarprognose', cash(forecast),'Gebaseerd op huidige tarieven')}
    ${state.settings.budget !== null ? stat('Budgetruimte',cash(state.settings.budget - budgetSpent),state.settings.budgetPeriod) : ''}
    ${state.settings.residual !== null && state.bike.purchasePrice !== null ? stat('Geschatte afschrijving',cash(state.bike.purchasePrice - state.settings.residual),'Op basis van jouw restwaarde') : ''}
    ${estimatedOwnership !== null ? stat('Geschatte eigendomskosten',cash(estimatedOwnership),'Inclusief aanschaf, na restwaarde') : ''}`;
  const periods = groupExpenses(activeRows, filter.period);
  let cumulative = 0;
  const cumulativeValues = groupExpenses(paid,'maand').map(row => ({ ...row, amount: cumulative += row.amount }));
  return `${heading('Kosten', button('+ Kostenpost', 'edit', 'costs', primary))}
    <div class="metrics">${stats}</div>
    ${panel(`<div class="section-head"><h3>Kostenverloop</h3>${button('Budget en restwaarde', 'edit', 'budget')}</div>
    <div class="fields"><label>Periode<select id="cost-period">${['maand','kwartaal','jaar'].map(value => `<option value="${value}" ${value === filter.period ? 'selected' : ''}>${value}</option>`).join('')}</select></label>
    ${filter.period !== 'jaar' ? `<label>Jaar<select id="cost-year">${years.map(y => `<option ${y === filter.year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>` : ''}
    <label class="check"><input id="include-purchase" type="checkbox" ${state.settings.includePurchase ? 'checked' : ''}> Aanschaf meerekenen</label></div>
    ${bars(periods)}${line(cumulativeValues,'Cumulatief · gedateerde betalingen','EUR')}`)}
    <div class="split">${panel('<h3>Per categorie</h3>' + bars(categories.map(title => ({
      title, amount: moneySum(activeRows.filter(row => row.category === title))
    })).filter(row => row.amount > 0)))}
    ${panel('<h3>Vast, variabel en incidenteel</h3>' + bars(['Vast','Variabel','Incidenteel'].map(title => ({
      title, amount: moneySum(activeRows.filter(row => row.type === title))
    })).filter(row => row.amount > 0)))}</div>
    ${heading('Terugkerende kosten',button('+ Tarief', 'edit', 'recurring'))}
    ${panel(`<p>Verwacht ${cash(forecast/12)} per maand · ${cash(forecast/4)} per kwartaal · ${cash(forecast)} per jaar.</p>
      <p class="quiet">Tarieven zijn prognoses. Registreer een betaling zodra die daadwerkelijk is gedaan. Zonder ingangsdatum wordt geen betalingshistorie aangemaakt.</p><p>${sourceLink('tax')}</p>`)}
    ${state.recurring.map(row => item(row.title, `${cash(row.amount)} per ${esc(row.frequency)} · vanaf ${date(row.start)}${row.end ? ' tot ' + date(row.end) : ''}`, `${row.coverage ? `<p>Dekking ${esc(row.coverage)}</p>` : ''}${nextCharge(row,day) ? `<p>Volgende verwachte betaling ${date(nextCharge(row,day))}</p>` : ''}`,
      `<div class="actions">${button('Betaling boeken','pay',row.id)}${button('Nieuw tarief','new-rate',row.id)}${button('Bewerken','edit','recurring:' + row.id)}</div>`)).join('')}
    ${heading('Alle kostenposten')}
    ${rows.length ? rows.map(row => item(row.title, `${date(row.date)} · ${esc(row.category)} · ${cash(row.amount)} · ${row.paid ? 'Betaald' : 'Voorlopig'}`, '',
      state.costs.some(cost => cost.id === row.id) ? `<div>${itemButtons('costs',row.id)}${button('Bijlage koppelen','document','costs:' + row.id)}</div>` :
      row.id === 'purchase' ? button('Aankoopgegevens','edit','bike') :
      state.fuel.some(fuel => fuel.id === row.id) ? button('Tankbeurt openen','edit','fuel:' + row.id) :
      state.tyres.some(tyre => tyre.id === row.id) ? button('Band openen','edit','tyres:' + row.id) : button('Onderhoud openen','edit','maintenance:' + row.id))).join('') : panel(empty('Nog geen kosten.'))}`;
}

export function fuel(state) {
  const result = fuelSummary(state);
  return `${heading('Tankbeurten', button('+ Tankbeurt','edit','fuel',primary))}
  <div class="metrics">${stat('Gemiddeld verbruik',measurement(result.per100,'l/100 km'))}${stat('Kilometers per liter',measurement(result.kmPerL,'km/l'))}
  ${stat('Brandstof totaal',cash(result.total))}${stat('Gemiddelde literprijs',cash(result.price))}${stat('Kosten per 100 km',cash(result.cost100))}
  ${stat('Afstand volle tank',measurement(result.range,'km'))}</div>
  ${panel(`<p class="quiet">Verbruik wordt berekend van vol naar vol. Deelbeurten ertussen worden meegeteld. Losse of onvolledige cycli tellen alleen mee in de kosten.</p>
  ${line(result.cycles.map(row => ({ title: date(row.date), amount: row.per100 })), 'Ontwikkeling verbruik', 'l/100 km')}
  ${bars(groupExpenses(state.fuel,'maand'))}`)}
  ${result.ordered.length ? [...result.ordered].reverse().map((row, i, reversed) => item(row.station || 'Tankbeurt',
    `${date(row.date)} · ${measurement(row.km,'km')} · ${measurement(row.litres,'l')} · ${cash(row.amount)} · ${row.full ? 'Vol' : 'Deelbeurt'}`,
    reversed[i+1] ? `<p>Afstand sinds vorige tankbeurt ${measurement(row.km - reversed[i+1].km,'km')}</p>` : '', itemButtons('fuel',row.id))).join('') : panel(empty('Nog geen tankbeurten geregistreerd.'))}`;
}

export function tyres(state) {
  return `${heading('Banden', button('+ Band monteren','edit','tyres',primary))}
  <p class="quiet">Beoordeel profiel, spanning en beschadigingen fysiek. De app voorspelt geen veilige resterende levensduur. ${sourceLink('honda')} · ${sourceLink('tyres')}</p>
  ${[...state.tyres].sort((a,b) => Number(b.active)-Number(a.active)).map(row => {
    const info = tyrePosition(state,row);
    const measures = sort(row.measurements);
    const latest = measures[0];
    const chart = (prop, label, unit) => line([...measures].reverse().filter(m => Number.isFinite(m[prop]))
      .map(m => ({ title: date(m.date), amount: m[prop] })),label,unit);
    return item(`${row.position} · ${row.model}`, `${esc(row.size)} · ${row.active ? 'Actief' : 'Historie'}`,
      `<dl>
       <dt>Montage</dt><dd>${date(info.date)} · ${measurement(info.km,'km')}${info.provisional ? ' · voorlopig' : ''}</dd>
       <dt>Gereden / gemonteerd</dt><dd>${measurement(info.distance,'km')} · ${measurement(info.usage,'dagen')}</dd>
       <dt>Productie / leeftijd</dt><dd>${date(row.made)} · ${measurement(info.age,'dagen')}${row.dot ? ' · DOT ' + esc(row.dot) : ''}</dd>
       <dt>Laatste meting</dt><dd>${measurement(latest?.profile,'mm')} · ${measurement(latest?.pressure,'bar')}${latest ? ' · ' + date(latest.date) : ''}</dd>
       <dt>Aanschaf / montage</dt><dd>${cash(row.price)} · ${cash(row.fitting)}${info.provisional ? ' · offerte' : ''}</dd>
      </dl>${details('Metingen en grafieken', chart('profile','Profieldiepte','mm') + chart('pressure','Bandenspanning','bar') +
        measures.map(m => `<div class="statusline"><span>${date(m.date)} · ${measurement(m.profile,'mm')} · ${measurement(m.pressure,'bar')}</span>
        ${button('Bewerken','measure-edit',row.id + ':' + m.id)}${button('Wissen','measure-remove',row.id + ':' + m.id,'class="text-button"')}</div>`).join(''))}`,
      `<div>${row.active ? button('Meting invoeren','edit','measure:' + row.id,primary) : ''}${itemButtons('tyres',row.id)}</div>`);
  }).join('')}`;
}

export function wishes(state, photo) {
  const available = state.wishes.filter(row => !row.bought);
  return `${heading('Wishlist',button('+ Product','edit','wishes',primary))}
  <div class="metrics">${stat('Open wensen',measurement(available.length))}${stat('Totaal bekende prijzen',cash(moneySum(available)), `${available.filter(row => row.amount === null).length} zonder prijs`)}</div>
  ${state.wishes.length ? state.wishes.map(row => item(row.title,
    `${esc(row.kind || 'Overig')} · ${cash(row.amount)} · ${row.bought ? 'Gekocht' : esc(row.priority || 'Geen prioriteit')}`,
    `${galleryPhoto(row.photo,row.title,photo)}<dl><dt>Maximumprijs</dt><dd>${cash(row.limit)}</dd><dt>Compatibiliteit</dt><dd>${esc(row.fit) || 'Onbekend'}</dd></dl>
    <p class="multiline">${esc(row.notes)}</p><p>${row.url ? link(row.shop || 'Webshop openen',row.url) : ''}</p>`,
    `<div>${!row.bought ? button('Als gekocht markeren','buy',row.id,primary) : ''}${itemButtons('wishes',row.id)}</div>`)).join('')
    : panel(empty('Nog geen producten op je wishlist.'))}
  <p class="quiet">Prijs en compatibiliteit vul je zelf in. De app haalt geen winkelprijzen op en stuurt geen prijsalerts.</p>`;
}

export function equipment(state, photo) {
  const sections = [
    ['Accessoires en motorkleding', row => !['Onderhoudsproduct','Gereedschap'].includes(row.kind)],
    ['Onderhoudsproducten en gereedschap', row => ['Onderhoudsproduct','Gereedschap'].includes(row.kind)]
  ];
  return `${heading('Inventaris',button('+ Product','edit','equipment',primary))}
    ${sections.map(([title,filter]) => `<h3 class="group-title">${title}</h3>${state.equipment.filter(filter).map(row =>
      item(row.title,`${esc(row.kind)} · ${cash(row.amount)} · ${date(row.date)}`,
        `${galleryPhoto(row.photo,row.title,photo)}<dl><dt>Staat</dt><dd>${esc(row.condition) || 'Onbekend'}</dd>
        <dt>Garantietermijn</dt><dd>${measurement(row.warranty,'maanden')}</dd></dl>
        <p class="multiline">${esc(row.notes)}</p><p>${sourceLink(row.source)}</p>`,itemButtons('equipment',row.id))).join('') || panel(empty('Nog geen producten.'))}`).join('')}`;
}

export function documents(state, photo) {
  return `${heading('Foto’s en documenten',button('+ Bestand','edit','documents',primary))}
  <p class="quiet">Bestanden blijven op dit apparaat. Ondersteund zijn JPEG, PNG, WebP en PDF tot 12 MB. Vul de factuurgegevens handmatig in.</p>
  ${state.documents.length ? state.documents.map(row => {
    const linked = row.linked && (state[row.target]?.find(item => item.id === row.linked)?.title || 'Gekoppelde registratie verwijderd');
    return item(row.title || row.name, `${esc(row.kind || 'Document')}${linked ? ' · ' + esc(linked) : ''}`,
      galleryPhoto(row.id,row.title || row.name,photo),
      `<div class="actions">${button('Download','download',row.id)}${button('Koppeling bewerken','edit','documents:' + row.id)}${button('Verwijderen','remove','documents:' + row.id,'class="text-button"')}</div>`);
  }).join('') : panel(empty('Nog geen bestanden toegevoegd.'))}`;
}

export function reminders(state) {
  const entries = dueReminders(state);
  return `${heading('Herinneringen',button('+ Herinnering','edit','reminders',primary))}
  <p class="quiet">Aankomende taken verschijnen in de garage. Exporteer een taak naar je agenda voor een melding wanneer de app gesloten is.</p>
  ${entries.map(row => item(row.title, `${date(row.next)}${row.repeat ? ' · om de ' + measurement(row.repeat,'dagen') : ''}`,
    `<p class="multiline">${esc(row.notes)}</p>`, `<div>${button('Afvinken','done-reminder',row.id)}${button('Agenda-export','calendar',row.id)}${itemButtons('reminders',row.id)}</div>`)).join('') || panel(empty('Nog geen herinneringen.'))}
  ${state.reminders.some(row => row.done && !row.repeat) ? panel(details('Afgevinkte herinneringen',state.reminders.filter(row=>row.done && !row.repeat)
    .map(row => `<div class="statusline"><span>${esc(row.title)}</span>${button('Opnieuw plannen','edit','reminders:' + row.id)}</div>`).join(''))) : ''}
  ${heading('Checklists')}
  ${Object.entries(checklists).map(([name, list]) => panel(details(name, list.map((label, index) => {
    const key = name + ':' + index;
    return `<label class="check"><input type="checkbox" data-check="${esc(key)}" ${state.settings.checks[key] ? 'checked' : ''}> ${esc(label)}</label>`;
  }).join('') + button('Opnieuw beginnen','reset-checks',name, 'class="text-button"')))).join('')}`;
}

export const technicalRows = [
  ['Model en uitvoering', 'Honda CB500F (CB500FA), bouwjaar 2020, A2.', 'Volgens je opgegeven gegevens'],
  ['Gemonteerde bandenmaten', 'Voor 120/70 ZR17 · achter 160/60 ZR17.', 'Maten uit de offerte; controleer de voertuigspecificatie bij vervanging.'],
  ['Motorolie en oliefilter', 'Putoline N-Tech BBR+ 10W-30 (2,9 l) en Hiflo HF204.', 'Producten en factuurhoeveelheid uit de offerte; geen fabrieksvulvoorschrift.'],
  ['Remvloeistof', 'Putoline DOT 4 staat op je offerte.', 'Gebruikt product uit de offerte. Raadpleeg Honda voor het voorschrift.'],
  ['Bandenspanning, kettingspeling en aanhaalmomenten','Raadpleeg voor exacte waarden de handleiding voor jouw uitvoering.', 'Geen onvolledig geverifieerde waarden ingevoerd.'],
  ['Motorinhoud, vermogen, koppel, gewicht en tankinhoud','Zie de Honda-handleiding voor jouw model.', 'Nog geen betrouwbare modelspecifieke bronwaarden opgenomen.'],
  ['Accu, koelvloeistof, brandstof en onderdelen','Benzine volgens jouw gegevens. Gebruik de handleiding of catalogus voor het precieze type en onderdeelnummer.', 'Onderdeelnummers en compatibiliteit kunnen per uitvoering verschillen.'],
  ['Lakcodes en kleurstelling','De onderdelencatalogus voor 2020 CB500FAK vermeldt NHA96 en NH436. Jouw referenties zijn NH-A96P (Pearl Metalloid White), NH-436M (Mat Gunpowder Black Metallic) en PB-308P (Pearl Spencer Blue).', 'Catalogus gecontroleerd op 10 december 2026. Volledige suffixen en de blauwe lakcode van jouw onderdelen zijn niet bevestigd. De appkleuren zijn digitale benaderingen.'],
  ['Motorrijtuigenbelasting', '€39 per kwartaal is als voorlopige prognose ingesteld voor Zuid-Holland.', 'Officieel rekenscherm gecontroleerd op 10 december 2026. Het berekende kwartaalbedrag is nog niet onafhankelijk bevestigd.']
];

export function technical(find) {
  const selected = technicalRows.filter(row => row.join(' ').toLowerCase().includes(find.toLowerCase()));
  return `${heading('Technisch naslagwerk')}
    <label class="search">Zoek technische informatie<input type="search" id="search" value="${esc(find)}" placeholder="Olie, bandenspanning, lakcode"></label>
    ${selected.map(([title,value,origin]) => panel(`<h3>${esc(title)}</h3><p>${esc(value)}</p><small class="quiet">${esc(origin)}</small>`)).join('') || panel(empty('Geen resultaten.'))}
    ${panel(`<h3>Handleidingen en bronnen</h3><ul>${['honda','manual','parts','tax','tyres'].map(code => `<li>${sourceLink(code)}</li>`).join('')}</ul>
    <p class="quiet">Controleer bedrijfskritische waarden voor jouw uitvoering in de handleiding. De koppelingen hebben internet nodig.</p>`)}`;
}

export function more(state) {
  const pages = [['Banden','tyres','Bandensets, metingen en slijtage'],['Tankbeurten','fuel','Tanken en verbruik'],
    ['Foto’s en documenten','documents','Lokale bestanden en onderhoudsbijlagen'],['Inventaris','equipment','Accessoires, kleding en gereedschap'],
    ['Technisch naslagwerk','technical','Specificaties, lakcodes en bronnen'],['Herinneringen','reminders','Agenda-export en seizoenschecklists'],
    ['Kilometerhistorie','odometer','Eerdere standen bekijken en aanpassen']];
  return `${heading('Meer')}
  <div class="more-list">${pages.map(([label,key,hint]) => button(`<span><strong>${label}</strong><small>${hint}</small></span><span aria-hidden="true">›</span>`,'sub',key)).join('')}</div>
  ${panel(`<h3>Motorgegevens en instellingen</h3><div class="actions">${button('Motorgegevens bewerken','edit','bike')}${button('Weergave wisselen','theme')}
    ${state.settings.hideStart ? button('Aanvullijst tonen','hide-start') : ''}</div>`)}
  ${panel(`<h3>Back-up en verkoopoverzicht</h3><div class="actions">${button('Back-up exporteren','export')}
    ${button('Verkoopoverzicht maken','edit','print')}</div><label>Back-up importeren<input id="import" type="file" accept=".json,application/json"></label>
    <p class="quiet">Een volledige back-up bevat je bestanden en gegevens. Andere webapps op ditzelfde domein delen de browser-origin; aparte opslag biedt geen volledige isolatie.</p>`)}
  ${panel(`<h3>Installeren op iPhone</h3><p>Open in Safari en kies Deel → Zet op beginscherm → Voeg toe. Open de geïnstalleerde app eenmaal met internet voor offline gebruik.</p>`)}`;
}

export function odometer(state) {
  return `${heading('Kilometerhistorie',button('+ Kilometerstand','edit','odometer',primary))}
    ${sort(state.odometer).map(row => item(measurement(row.km,'km'),date(row.date),'',itemButtons('odometer',row.id))).join('') || panel(empty('Nog geen standen geregistreerd.'))}`;
}

export function printView(state, financial) {
  return `<h1>Onderhoudsoverzicht ${esc(state.bike.model)}</h1>
    <p>${esc(state.bike.type)} · ${esc(state.bike.year)} · ${esc(state.bike.fuel)} · ${esc(state.bike.color)}</p>
    <h2>Kilometerhistorie</h2><ul>${sort(state.odometer).map(row => `<li>${date(row.date)} · ${measurement(row.km,'km')}</li>`).join('')}</ul>
    <h2>Uitgevoerd onderhoud</h2><ul>${sort(state.maintenance).filter(row => row.confirmed).map(row =>
      `<li>${date(row.date)} · ${measurement(row.km,'km')} · ${esc(row.title || 'Onderhoud')}
      <ul>${row.tasks.map(id => `<li>${esc(state.tasks.find(task => task.id === id)?.name || 'Onderhoudstaak')}</li>`).join('')}</ul>
      <p class="multiline">${esc(row.products)}${financial && row.amount !== null ? ' · ' + cash(row.amount) : ''}</p></li>`).join('')}</ul>
    <h2>Bandensets</h2><ul>${state.tyres.filter(row => !tyrePosition(state,row).provisional).map(row => {
      const t = tyrePosition(state,row);
      return `<li>${esc(row.position)} · ${esc(row.model)} · ${esc(row.size)} · ${date(t.date)} · ${measurement(t.km,'km')}${financial && row.price !== null ? ' · ' + cash(row.price) : ''}</li>`;
    }).join('')}</ul>
    <h2>Accessoires</h2><ul>${state.equipment.filter(row => row.kind === 'Accessoire').map(row => `<li>${esc(row.title)}</li>`).join('')}</ul>`;
}
