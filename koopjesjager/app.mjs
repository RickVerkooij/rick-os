import { amount, assessment, estimate, importMarktplaats, interpret, link, marktplaats, money, record, sourceLinks } from './model.mjs';

const KEY = 'rick-os-koopjesjager:v1';
const initial = () => ({
  version: 1, searches: [], listings: [], alerts: [], wishes: [], purchases: [],
  prefs: { height: 174, size: '40', motor: 'Honda CB500F uit 2020', place: '', distance: null, photos: false }
});
const $ = selector => document.querySelector(selector);
const view = $('#view');
const modal = $('#modal');
const content = $('#modal-content');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const date = value => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Nog geen gegevens';
const url = value => esc(link(value)?.href || '');
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const tabs = ['Voor jou', 'Zoeken', 'Wishlist', 'Meldingen', 'Meer'];
const icons = [
  'M3 11 12 3l9 8v9h-6v-6H9v6H3z',
  'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  'M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z',
  'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  'M4 12h1m6 0h1m6 0h1'
];
const icon = index => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icons[index] + '"/></svg>';
$('.top .icon span').innerHTML = icon(3);

function inspect(data) {
  const shape = initial();
  if (data?.version !== 1 || !data.prefs || typeof data.prefs !== 'object') throw new Error('Bestand is geen ondersteunde Koopjesjager-back-up.');
  for (const key of ['searches', 'listings', 'alerts', 'wishes', 'purchases']) {
    if (!Array.isArray(data[key]) || data[key].some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw new Error('De back-up is onvolledig.');
    shape[key] = data[key];
  }
  for (const s of shape.searches) {
    if (![s.id, s.description, s.query, s.category].every(value => typeof value === 'string')) throw new Error('Ongeldige zoekopdracht in back-up.');
    if (['brand', 'model', 'exclude'].some(key => s[key] != null && typeof s[key] !== 'string')) throw new Error('Ongeldig zoekfilter in back-up.');
  }
  for (const row of shape.listings) {
    if (typeof row.id !== 'string' || typeof row.title !== 'string' || !Array.isArray(row.history) ||
        !Array.isArray(row.searches) || row.history.some(point => !point || !Number.isFinite(point.price)) ||
        ['condition', 'model'].some(key => row[key] != null && typeof row[key] !== 'string')) throw new Error('Ongeldige advertentie in back-up.');
  }
  shape.prefs = { ...shape.prefs, ...data.prefs };
  return shape;
}

let state;
let storageError = '';
function restore() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? inspect(JSON.parse(raw)) : initial();
  } catch {
    storageError = 'De lokale opslag kon niet worden gelezen. Importeer een geldige back-up om verder te gaan.';
    return initial();
  }
}
state = restore();
let tab = 'Voor jou';
let order = 'match';
let filter = '';
let queryFilter = '';
let statusTimer;
const compare = new Set();

function status(message) {
  const notice = modal.open ? $('#dialog-status') : $('#status');
  notice.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { notice.textContent = ''; }, 5500);
}

function change(edit, replace = false) {
  if (storageError && !replace) throw new Error(storageError);
  const draft = structuredClone(state);
  edit(draft);
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    throw new Error('Opslaan is mislukt. Controleer beschikbare opslagruimte. Eerdere gegevens zijn behouden.');
  }
  state = draft;
  storageError = '';
}

const searchBy = searchId => state.searches.find(search => search.id === searchId);
const listingBy = listingId => state.listings.find(listing => listing.id === listingId);
const btn = (label, action, value = '', css = '') =>
  '<button type="button" class="' + css + '" data-action="' + action + '" data-id="' + esc(value) + '">' + esc(label) + '</button>';
const external = (label, href, css = '') => url(href) ?
  '<a class="action ' + css + '" target="_blank" rel="noopener noreferrer" href="' + url(href) + '">' + esc(label) + '</a>' : '';
const empty = (title, description, index = 1) => '<section class="empty">' + icon(index) + '<h3>' + esc(title) + '</h3><p class="muted">' + esc(description) + '</p></section>';
const field = (label, name, value = '', type = 'text', attrs = '') =>
  '<label>' + esc(label) + '<input type="' + type + '" name="' + name + '" value="' + esc(value) + '" ' + attrs + '></label>';
const num = (label, name, value, max = '') => field(label, name, value, 'number', 'min="0" step="0.01" ' + (max ? 'max="' + max + '"' : ''));
const area = (label, name, value = '', attrs = '') => '<label>' + esc(label) + '<textarea name="' + name + '" ' + attrs + '>' + esc(value) + '</textarea></label>';
const select = (name, label, entries, value) => '<select aria-label="' + esc(label) + '" name="' + name + '">' +
  entries.map(([key, text]) => '<option value="' + esc(key) + '"' + (key === value ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select>';
const form = (action, value, fields, label) => '<form class="stack" data-form="' + action + '" data-id="' + esc(value) + '">' +
  fields + '<button class="primary" type="submit">' + esc(label) + '</button></form>';
const row = pairs => '<dl>' + pairs.map(([key, value]) => '<dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd>').join('') + '</dl>';
const tally = items => items.length ? money(items.reduce((total, item) => total + item, 0)) : 'Onbekend';

function dialog(title, html) {
  content.innerHTML = '<div class="row spread"><h2 id="dialog-title">' + esc(title) + '</h2>' +
    btn('Sluiten', 'close') + '</div><p id="dialog-status" role="status"></p>' + html;
  modal.setAttribute('aria-labelledby', 'dialog-title');
  if (!modal.open) modal.showModal();
}

function go(next) {
  tab = next;
  render();
  window.scrollTo(0, 0);
}

function photo(listing) {
  const safe = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(listing.image || '') ?
    listing.image : state.prefs.photos ? url(listing.image) : '';
  return safe ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + safe + '" alt="">' : '';
}

function evaluate(listing, search) {
  const associated = listing.searches.map(searchBy).filter(item => item && !item.paused);
  const found = search || associated.sort((a, b) =>
    assessment(listing, b, state.prefs).score - assessment(listing, a, state.prefs).score)[0] || interpret(listing.title);
  const match = assessment(listing, found, state.prefs);
  const market = estimate(listing, state.listings);
  const savings = market && listing.shipping === 0 && listing.price != null ? market.median - listing.price : null;
  let verdict = 'Onvoldoende prijsgegevens';
  if (market && listing.price != null) {
    verdict = listing.price < market.low && match.score >= 70 && !match.failures.length ? 'Interessante optie'
      : listing.price > market.high ? 'Waarschijnlijk te duur' : 'Vraagprijs rond de referenties';
  }
  if (match.failures.length) verdict = 'Voldoet niet aan een eis';
  return { match, market, savings, verdict, search: found };
}

function card(listing, search) {
  const { match, market, verdict } = evaluate(listing, search);
  return '<article class="card stack">' + photo(listing) + '<div class="row spread"><span class="label">' + esc(listing.source || 'Eigen invoer') +
    '</span><span class="label">' + match.score + '% match</span></div><div><h3>' + esc(listing.title) + '</h3><small>' +
    esc([listing.condition, listing.location].filter(Boolean).join(' · ') || 'Conditie en locatie onbekend') + '</small></div>' +
    '<div><div class="price">' + money(listing.price) + '</div><small>Totaal ' + money(match.total) +
    ' · gecontroleerd ' + esc(date(listing.priceChecked)) + '</small></div><div><span class="label' +
    (verdict === 'Interessante optie' ? ' good' : '') + '">' + esc(verdict) + '</span>' +
    (market ? '<p>Vergelijkbare vraagprijzen ' + money(market.low) + ' – ' + money(market.high) + '</p>' : '') + '</div>' +
    '<div class="row">' + btn('Beoordeling', 'listing', listing.id, 'primary') +
    btn(listing.saved ? 'Bewaard' : 'Bewaar', 'save', listing.id) + btn(compare.has(listing.id) ? 'Geselecteerd' : 'Vergelijk', 'compare', listing.id) + '</div></article>';
}

function home() {
  const candidates = state.listings.filter(listing => !listing.rejected && !listing.purchased && (queryFilter ?
    listing.searches.includes(queryFilter) : listing.searches.some(key => !searchBy(key)?.paused && searchBy(key))));
  const ranked = candidates.map(listing => ({ listing, ...evaluate(listing, searchBy(queryFilter)) }))
    .filter(x => filter === 'budget' ? x.search.budget != null && x.match.total != null && x.match.total <= x.search.budget
      : filter === 'reference' ? x.market : filter === 'new' ? x.listing.condition?.toLowerCase() === 'nieuw'
      : filter === 'used' ? x.listing.condition && x.listing.condition.toLowerCase() !== 'nieuw' : true);
  ranked.sort((a, b) => ({
    match: b.match.score - a.match.score,
    price: (a.match.total ?? Infinity) - (b.match.total ?? Infinity),
    newest: b.listing.found.localeCompare(a.listing.found),
    savings: (b.savings ?? -Infinity) - (a.savings ?? -Infinity)
  })[order] || 0);
  return '<section class="hero"><h1>Waar ben je naar op zoek?</h1><p>Beschrijf wat je wilt kopen. Koopjesjager herkent je zoektermen en budget.</p>' +
    '<form class="row" data-form="quick"><input name="description" aria-label="Omschrijf wat je zoekt" placeholder="Stadsfiets voor maximaal €200" maxlength="700" required>' +
    '<button class="primary" type="submit">Zoekopdracht maken</button></form></section>' +
    '<div class="row spread"><h2>Voor jou</h2>' + (compare.size ? btn('Vergelijk (' + compare.size + ')', 'show-compare') : '') + '</div>' +
    (candidates.length ? '<div class="filter">' +
      select('queryFilter', 'Zoekopdracht', [['', 'Alle zoekopdrachten'], ...state.searches.map(s => [s.id, s.query])], queryFilter) +
      select('order', 'Sorteren', [['match','Beste match'], ['price','Laagste totaalprijs'], ['newest','Recent gevonden'], ['savings','Grootste besparing']], order) +
      select('filter', 'Filteren', [['','Alle resultaten'], ['budget','Binnen budget'], ['reference','Met prijsreferenties'], ['new','Nieuw'], ['used','Tweedehands']], filter) + '</div>' : '') +
    (ranked.length ? '<div class="grid">' + ranked.map(({ listing }) => card(listing, searchBy(queryFilter))).join('') + '</div>' :
      empty(candidates.length ? 'Geen resultaten met dit filter' : 'Hier verschijnen je koopkansen',
        candidates.length ? 'Pas het filter aan om meer advertenties te zien.' : 'Importeer een Marktplaats-zoekpagina of zoekmail bij een zoekopdracht.')) +
    (!candidates.length && state.searches.length ? '<p>' + btn('Naar mijn zoekopdrachten', 'searches', '', 'primary') + '</p>' : '');
}

function searches() {
  return '<div class="row spread"><h1>Zoeken</h1>' + btn('Nieuwe zoekopdracht', 'edit-search', '', 'primary') + '</div>' +
    '<p class="muted">Open een zoekopdracht op Marktplaats en importeer de resultaten of een ontvangen zoekmail.</p>' +
    '<div class="stack">' + (state.searches.map(s => '<section class="card"><div class="row spread"><h3>' + esc(s.query) +
      '</h3><span class="label">' + (s.paused ? 'Gepauzeerd' : 'Actief') + '</span></div><p>' + esc(s.description) + '</p><p class="muted">Laatste import ' +
      esc(date(s.checked)) + '</p><div class="row">' + external('Zoeken op Marktplaats', sourceLinks(s).Marktplaats, 'primary') +
      btn('Resultaten importeren', 'import', s.id) + btn('Bewerken', 'edit-search', s.id) + btn(s.paused ? 'Hervatten' : 'Pauzeren', 'pause', s.id) +
      btn('Verwijderen', 'delete-search', s.id) + '</div><details><summary>Nieuwprijzen opzoeken</summary><div class="row">' +
      Object.entries(sourceLinks(s)).slice(1).map(([name, href]) => external(name, href)).join('') +
      '</div></details></section>').join('') || empty('Nog geen zoekopdrachten', 'Beschrijf een product en voeg desgewenst een budget toe.')) + '</div>';
}

function wishlist() {
  const saved = state.listings.filter(listing => listing.saved);
  return '<div class="row spread"><h1>Wishlist</h1><div class="row">' + btn('Product bewaren', 'wish', '', 'primary') +
    btn('Advertentie toevoegen', 'manual') + '</div></div><p class="muted">Waarde van bekende prijzen ' + tally(state.wishes
      .map(item => item.price).concat(saved.map(item => item.price)).filter(Number.isFinite)) + '</p>' +
    (state.wishes.length || saved.length ? '<div class="grid">' + state.wishes.map(w => '<article class="card">' + photo(w) +
      '<h3>' + esc(w.title) + '</h3><p>' + esc(w.category || 'Overige') + ' · ' + esc(w.priority || 'Normaal') + '</p>' +
      row([['Prijs', money(w.price)], ['Doelprijs', money(w.target)], ['Budget', money(w.budget)], ['Bewaard', date(w.created)]]) +
      '<p>' + esc(w.notes) + '</p><div class="row">' + external('Product openen', w.url) + btn('Zoekopdracht maken', 'wish-search', w.id) +
      btn('Bewerken', 'wish', w.id) + btn('Verwijderen', 'delete-wish', w.id) + '</div></article>').join('') +
      saved.map(listing => card(listing)).join('') + '</div>' : empty('Je wishlist is leeg', 'Bewaar een product voor later of voeg een advertentie toe.', 2));
}

function alerts() {
  return '<div class="row spread"><h1>Meldingen</h1>' + (state.alerts.some(a => !a.read) ? btn('Alles gelezen', 'read') : '') +
    '</div><p class="muted">Nieuwe matches en prijsdalingen verschijnen na een import.</p><div class="stack">' +
    (state.alerts.map(a => {
      const listing = listingBy(a.listing);
      if (!listing) return '';
      return '<article class="card"><div class="row spread"><span class="label' + (a.reason === 'Prijs gedaald' ? ' good' : '') + '">' +
        esc(a.reason) + '</span><small>' + (a.read ? 'Gelezen' : 'Ongelezen') + ' · ' + esc(date(a.date)) + '</small></div><h3>' +
        esc(listing.title) + '</h3><p>' + money(a.price) + ' · ' + esc(a.score) + '% match</p><div class="row">' +
        btn('Beoordeling', 'open-alert', a.listing) + external('Advertentie openen', listing.url) + '</div></article>';
    }).join('') || empty('Je bent bij', 'Nieuwe resultaten en prijsdalingen boven je ingestelde matchdrempel komen hier binnen.', 3)) + '</div>';
}

function more() {
  const stamp = new Date();
  const valid = state.purchases.filter(p => Number.isFinite(p.price));
  const totals = period => tally(valid.filter(p => String(p.date).startsWith(period)).map(p => p.price + (p.shipping || 0)));
  const year = String(stamp.getFullYear());
  const month = year + '-' + String(stamp.getMonth() + 1).padStart(2, '0');
  return '<h1>Meer</h1><div class="stack"><details class="panel"><summary>Voorkeuren</summary>' + form('prefs', '',
    '<div class="fields">' + num('Lengte in cm', 'height', state.prefs.height, 250) + field('Schoenmaat', 'size', state.prefs.size) +
    field('Motor', 'motor', state.prefs.motor) + field('Voorkeursplaats', 'place', state.prefs.place) +
    num('Maximale ophaalafstand in km', 'distance', state.prefs.distance) + '</div><label class="check"><input type="checkbox" name="photos"' +
    (state.prefs.photos ? ' checked' : '') + '> Externe advertentiefoto’s laden vanaf Marktplaats</label>', 'Voorkeuren opslaan') +
    '</details><details class="panel"><summary>Aankoophistorie</summary>' +
    row([['Maand', totals(month)], ['Jaar', totals(year)], ['Aantal aankopen', valid.length],
      ['Budget actieve zoekopdrachten', tally(state.searches.filter(s => !s.paused && s.budget != null).map(s => s.budget))]]) +
    valid.map(p => '<p><strong>' + esc(p.title) + '</strong> · ' + money(p.price + (p.shipping || 0)) + ' · ' + esc(p.date) +
      '<br><small>' + esc([p.source, p.condition, p.warranty, p.notes].filter(Boolean).join(' · ')) + '</small></p>' +
      (p.receipt ? '<details><summary>Aankoopbewijs</summary>' + photo({ image: p.receipt }) + '</details>' : '')).join('') +
    btn('Aankoop registreren', 'purchase') + '</details><details class="panel"><summary>Databronnen en meldingen</summary>' +
    '<p>Koopjesjager verwerkt Marktplaats-zoekpagina’s en zoekmails die je zelf importeert. Bewaar een zoekopdracht in Marktplaats om meldingen via Marktplaats te ontvangen. De app controleert geen bronnen op de achtergrond.</p>' +
    '<p>Winkelzoeklinks openen bij de bron. Bevestig zelf de exacte modelvariant, prijs en kosten voordat je een referentie toevoegt. Beoordelingen worden lokaal met regels berekend.</p>' +
    external('Marktplaats Help', 'https://help.marktplaats.nl/s/') + '</details><details class="panel"><summary>Back-up en Mijn Motor</summary>' +
    '<p>Bewaar je persoonlijke gegevens in een lokaal back-upbestand. Importeer desgewenst de wishlist uit een Mijn Motor-back-up.</p><div class="row">' +
    btn('Back-up downloaden', 'export') + btn('Back-up herstellen', 'backup') + btn('Mijn Motor-wishlist importeren', 'motor') +
    '</div></details></div>';
}

function render() {
  $('#nav').innerHTML = tabs.map((name, index) => '<button type="button" data-tab="' + name + '"' +
    (name === tab ? ' aria-current="page"' : '') + '>' + icon(index) + esc(name) + '</button>').join('');
  const unread = state.alerts.filter(alert => !alert.read).length;
  $('#unread').textContent = unread ? String(unread) : '';
  view.innerHTML = (storageError ? '<p role="alert">' + esc(storageError) + '</p>' : '') +
    [home, searches, wishlist, alerts, more][tabs.indexOf(tab)]();
}

const conditions = [['','Alle condities'], ['Tweedehands','Tweedehands'], ['Nieuw','Nieuw']];
function editSearch(search = {}) {
  dialog(search.id ? 'Zoekopdracht bewerken' : 'Nieuwe zoekopdracht', form('search', search.id,
    area('Wat zoek je?', 'description', search.description, 'required maxlength="700"') +
    (search.query ? '<div class="fields">' + field('Zoektermen', 'query', search.query, 'text', 'required maxlength="200"') +
      field('Categorie', 'category', search.category) + num('Maximaal budget', 'budget', search.budget) +
      num('Doelprijs', 'target', search.target) + field('Merk', 'brand', search.brand) + field('Exact model', 'model', search.model) +
      field('Uitsluitingen, gescheiden door komma’s', 'exclude', search.exclude) + num('Maximale ophaalafstand in km', 'distance', search.distance) +
      num('Minimale match voor meldingen', 'threshold', search.threshold ?? 65, 100) +
      '<label>Productstaat' + select('condition', 'Productstaat', conditions, search.condition) + '</label></div>' : ''),
    search.query ? 'Zoekopdracht opslaan' : 'Zoekopdracht voorbereiden'));
}

function importDialog(search) {
  dialog('Marktplaats-resultaten importeren', form('import', search.id,
    '<p>Sla de geopende zoekpagina op als HTML en kies het bestand. Je kunt ook tekst uit een zoekmail plakken, met de directe links bij de titels en prijzen. Controleer de overgenomen gegevens bij Marktplaats.</p>' +
    '<label>Opgeslagen zoekpagina of zoekmail<input type="file" name="file" accept=".htm,.html,.txt,text/html,text/plain"></label>' +
    area('Of plak zoekmail met directe advertentielinks', 'text') + external('Open zoekopdracht op Marktplaats', sourceLinks(search).Marktplaats),
    'Importeren en beoordelen'));
}

function details(listing) {
  const { match, market, savings, verdict, search } = evaluate(listing, searchBy(queryFilter));
  const history = listing.history;
  const prices = history.map(point => point.price);
  const ceiling = Math.max(1, ...prices);
  const floor = Math.min(...prices);
  const span = Math.max(1, ceiling - floor);
  const start = Date.parse(history[0]?.date);
  const duration = Math.max(1, (Date.parse(history.at(-1)?.date) - start) || 0);
  const points = history.map(point => {
    const elapsed = Math.max(0, Date.parse(point.date) - start) || 0;
    return [12 + 296 * elapsed / duration, 98 - 80 * (point.price - floor) / span];
  });
  const chart = history.length ? row([
    ['Laagste geregistreerd', money(Math.min(...prices))], ['Hoogste geregistreerd', money(Math.max(...prices))],
    ['Gemiddeld geregistreerd', money(prices.reduce((a, b) => a + b, 0) / prices.length)],
    ['Verschil met doelprijs', search.target != null && listing.price != null ? money(listing.price - search.target) : 'Onbekend']
  ]) + '<svg class="trend" viewBox="0 0 320 112" aria-hidden="true"><path d="M12 18H308 M12 58H308 M12 98H308" />' +
    '<polyline points="' + points.map(point => point.join(',')).join(' ') + '"/>' +
    points.map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="4"/>').join('') + '</svg>' +
    '<div class="chart" aria-label="Prijswaarnemingen">' + history.map((point, index) =>
      btn(money(point.price), 'point', index)).join('') + '</div><p class="muted" id="point">' + esc(date(history.at(-1).date)) + '</p>' :
    '<p class="muted">Geen gedateerde prijswaarnemingen.</p>';
  const links = market ? '<ul>' + market.references.map(reference =>
    '<li>' + esc(reference.title) + ' · ' + money(reference.price) + ' · ' + esc(date(reference.priceChecked || reference.checked)) +
    ' ' + external('Bron', reference.url) + '</li>').join('') + '</ul>' : '';
  const riskList = [
    ...match.notes, ...match.failures, ...match.missing.map(item => 'Nog te verifiëren: ' + item)
  ].map(item => '<li>' + esc(item) + '</li>').join('');
  dialog(listing.title, '<section class="card">' + photo(listing) +
    '<p><span class="label">' + match.score + '% match</span> <span class="label">' + esc(verdict) + '</span></p>' +
    row([['Vraagprijs', money(listing.price)], ['Verzendkosten', money(listing.shipping)], ['Totaal', money(match.total)],
      ['Conditie', listing.condition || 'Onbekend'], ['Model', listing.model || 'Onbevestigd'], ['Locatie', listing.location || 'Onbekend'],
      ['Garantie', listing.warranty || 'Onbekend'], ['Gevonden', date(listing.found)], ['Gecontroleerd', date(listing.priceChecked)]]) +
    '<p>' + esc(listing.description) + '</p><p class="muted">' + esc(listing.specs) + '</p><h3>Beoordeling voor ' + esc(search.query) + '</h3>' +
    (riskList ? '<ul>' + riskList + '</ul>' : '') + '<p>Vraag of controleer bij bezichtiging: ' + esc(match.checks) + '.</p>' +
    '<h3>Prijsvergelijking</h3>' + (market ? '<p>Mediaan ' + money(market.median) + ' · bandbreedte ' + money(market.low) +
      ' – ' + money(market.high) + '. Beperkte zekerheid op basis van recente vraagprijzen van hetzelfde opgegeven model en dezelfde conditie.</p>' +
      (savings > 0 ? '<p>Verschil met de mediane vraagprijs ' + money(savings) + '.</p>' : '') + links :
      '<p>Onvoldoende recente, vergelijkbare prijsbronnen. Bevestig het exacte model en voeg ten minste drie onafhankelijke referenties met dezelfde conditie toe.</p>') +
    '<p>Nieuwprijs ' + money(listing.retail) + ' ' + external('Nieuwprijsbron', listing.retailUrl) + '</p>' +
    '<h3>Prijshistorie</h3>' + chart + '<div class="row">' + external('Open advertentie', listing.url, 'primary') +
    btn('Gegevens aanvullen', 'manual', listing.id) + btn('Prijsreferentie toevoegen', 'reference', listing.id) +
    btn('Als gekocht markeren', 'purchase', listing.id) + btn(listing.rejected ? 'Opnieuw tonen' : 'Afwijzen', 'reject', listing.id) + '</div></section>');
  content.dataset.listing = listing.id;
}

const fileInput = (label, accept) => '<label>' + label + '<input type="file" name="file" accept="' + accept + '"></label>';
function editListing(listing = {}, reference = '') {
  dialog(reference ? 'Prijsreferentie toevoegen' : listing.id ? 'Advertentie aanvullen' : 'Advertentie toevoegen',
    form('manual', listing.id,
      field('Productnaam', 'title', listing.title, 'text', 'required maxlength="240"') +
      field('Bronlink', 'url', listing.url, 'url', reference ? 'required' : '') +
      '<div class="fields">' + num('Vraagprijs', 'price', listing.price) + num('Verzendkosten (0 bij ophalen)', 'shipping', listing.shipping) +
      field('Exact model en variant', 'model', listing.model) + field('Conditie', 'condition', listing.condition) +
      field('Locatie', 'location', listing.location) + field('Garantie', 'warranty', listing.warranty) +
      num('Gecontroleerde nieuwprijs', 'retail', listing.retail) + field('Bronlink nieuwprijs', 'retailUrl', listing.retailUrl, 'url') +
      '</div>' + area('Omschrijving en specificaties', 'description', listing.description) +
      '<label>Zoekopdracht' + select('search', 'Zoekopdracht', [['','Los product'], ...state.searches.map(s => [s.id,s.query])], listing.searches?.[0]) +
      '</label>' + fileInput('Lokale productfoto of screenshot (max. 750 kB)', 'image/png,image/jpeg,image/webp') +
      (reference ? '<input type="hidden" name="reference" value="' + esc(reference) + '">' : ''), 'Opslaan en beoordelen'));
}

function editWish(w = {}) {
  dialog(w.id ? 'Wishlistproduct bewerken' : 'Product bewaren', form('wish', w.id,
    field('Productnaam', 'title', w.title, 'text', 'required') + field('Productlink', 'url', w.url, 'url') +
    '<div class="fields">' + field('Categorie', 'category', w.category, 'text', 'list="categories"') +
    '<datalist id="categories">' + [...new Set(['Motor','Elektronica','Sport','Kleding','Gereedschap','Huis en tuin','Reizen','Overige',...state.wishes.map(wish => wish.category)])]
      .filter(Boolean).map(name => '<option value="' + esc(name) + '"></option>').join('') + '</datalist>' +
    field('Prioriteit', 'priority', w.priority) + num('Bekende prijs', 'price', w.price) + num('Doelprijs', 'target', w.target) +
    num('Maximaal budget', 'budget', w.budget) + '</div>' + area('Opmerkingen', 'notes', w.notes) +
    fileInput('Lokale productfoto (max. 750 kB)', 'image/png,image/jpeg,image/webp'), 'Bewaren'));
}

function purchase(listing) {
  dialog('Aankoop registreren', form('purchase', listing?.id, field('Productnaam', 'title', listing?.title, 'text', 'required') +
    '<div class="fields">' + field('Aankoopdatum', 'date', new Date().toLocaleDateString('sv-SE'), 'date', 'required') +
    field('Betaalde prijs', 'price', listing?.price, 'number', 'min="0" step="0.01" required') + num('Verzendkosten', 'shipping', listing?.shipping) +
    field('Bron', 'source', listing?.source) + field('Conditie', 'condition', listing?.condition) +
    field('Garantie', 'warranty', listing?.warranty) + '</div>' + area('Opmerkingen', 'notes') +
    fileInput('Foto aankoopbewijs (max. 750 kB)', 'image/png,image/jpeg,image/webp') +
    (listing?.searches.length ? '<label class="check"><input type="checkbox" name="pause">Bijbehorende zoekopdrachten pauzeren</label>' : ''), 'Aankoop opslaan'));
}

async function image(file) {
  if (!file?.size) return '';
  if (file.size > 750000 || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('Gebruik een JPEG, PNG of WebP van maximaal 750 kB.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Deze afbeelding kon niet worden geopend.'); });
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.83);
}

function download() {
  const handle = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const anchor = Object.assign(document.createElement('a'), { href: handle, download: 'koopjesjager-backup.json' });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(handle), 1000);
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.tab) { go(button.dataset.tab); return; }
  const { action, id: key } = button.dataset;
  if (!action) return;
  const listing = listingBy(key);
  const search = searchBy(key);
  const wish = state.wishes.find(item => item.id === key);
  try {
    switch (action) {
      case 'close': return modal.close();
      case 'searches': return go('Zoeken');
      case 'edit-search': return editSearch(search);
      case 'import': return importDialog(search);
      case 'listing': return details(listing);
      case 'manual': return editListing(listing);
      case 'reference': return editListing({ model: listing.model, condition: listing.condition }, key);
      case 'wish': return editWish(wish);
      case 'wish-search': return editSearch({ ...interpret(wish.title), target: wish.target, budget: wish.budget, category: wish.category || 'Overige' });
      case 'purchase': return purchase(listing);
      case 'export': return download();
      case 'backup':
      case 'motor': return dialog(action === 'backup' ? 'Back-up herstellen' : 'Mijn Motor-wishlist importeren',
        form(action, '', fileInput('Kies een JSON-bestand', '.json,application/json'), action === 'backup' ? 'Herstellen' : 'Wishlist importeren'));
      case 'point': {
        const point = listingBy(content.dataset.listing)?.history[Number(key)];
        if (point) {
          content.querySelectorAll('[data-action="point"]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
          $('#point').textContent = date(point.date) + ' · ' + money(point.price);
        }
        return;
      }
      case 'compare':
        if (compare.has(key)) compare.delete(key);
        else if (compare.size >= 4) return status('Vergelijk maximaal vier advertenties tegelijk.');
        else compare.add(key);
        break;
      case 'show-compare': return dialog('Advertenties vergelijken', '<div class="grid">' + [...compare].map(listingBy).filter(Boolean).map(item => {
        const { match, market } = evaluate(item);
        return '<article class="card"><h3>' + esc(item.title) + '</h3>' + row([
          ['Vraagprijs', money(item.price)], ['Totaal', money(match.total)], ['Verzendkosten', money(item.shipping)],
          ['Marktreferenties', market ? money(market.low) + ' – ' + money(market.high) : 'Onbekend'],
          ['Conditie', item.condition || 'Onbekend'], ['Specificaties', item.specs || item.model || 'Onbekend'],
          ['Locatie', item.location || 'Onbekend'], ['Garantie', item.warranty || 'Onbekend'], ['Match', match.score + '%'],
          ['Aandachtspunten', [...match.failures, ...match.missing].join(', ') || 'Geen geregistreerd']
        ]) + btn('Beoordeling', 'listing', item.id) + '</article>';
      }).join('') + '</div>');
      case 'delete-search':
        if (!confirm('Zoekopdracht verwijderen? Bewaarde advertenties blijven beschikbaar.')) return;
        change(draft => { draft.searches = draft.searches.filter(s => s.id !== key); });
        if (queryFilter === key) queryFilter = '';
        break;
      case 'delete-wish':
        if (!confirm('Dit wishlistproduct verwijderen?')) return;
        change(draft => { draft.wishes = draft.wishes.filter(item => item.id !== key); });
        break;
      case 'pause': change(draft => { draft.searches.find(s => s.id === key).paused = !search.paused; }); break;
      case 'save': change(draft => { draft.listings.find(l => l.id === key).saved = !listing.saved; }); break;
      case 'reject':
        change(draft => { draft.listings.find(l => l.id === key).rejected = !listing.rejected; });
        compare.delete(key);
        modal.close();
        break;
      case 'read': change(draft => { draft.alerts.forEach(alert => { alert.read = true; }); }); break;
      case 'open-alert':
        change(draft => { draft.alerts.filter(alert => alert.listing === key).forEach(alert => { alert.read = true; }); });
        render();
        return details(listing);
    }
    render();
  } catch (error) { status(error.message); }
});

view.addEventListener('change', event => {
  const target = event.target;
  if (!target.matches('.filter select')) return;
  if (target.name === 'order') order = target.value;
  if (target.name === 'filter') filter = target.value;
  if (target.name === 'queryFilter') queryFilter = target.value;
  render();
  view.querySelector('[name="' + target.name + '"]')?.focus();
});

document.addEventListener('submit', async event => {
  const formElement = event.target;
  const { form: action, id: key } = formElement.dataset;
  if (!action) return;
  event.preventDefault();
  const data = new FormData(formElement);
  const get = name => String(data.get(name) || '').trim();
  const number = name => amount(get(name));
  const file = data.get('file');
  const submit = formElement.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    switch (action) {
      case 'quick':
      case 'search': {
        const description = get('description');
        if (!description) throw new Error('Vul in wat je zoekt.');
        const parsed = interpret(description);
        if (!data.has('query')) return editSearch(parsed);
        const old = searchBy(key);
        const saved = { ...old, ...parsed, id: key || id(), query: get('query'), category: get('category') || 'Overige',
          brand: get('brand'), model: get('model'), exclude: get('exclude'), condition: get('condition'), distance: number('distance'),
          budget: number('budget'), target: number('target'), threshold: number('threshold') ?? 65 };
        change(draft => {
          draft.searches = draft.searches.filter(search => search.id !== saved.id);
          draft.searches.unshift(saved);
        });
        tab = 'Zoeken';
        break;
      }
      case 'import': {
        if (file?.size > 8 * 1024 * 1024) throw new Error('Gebruik een zoekpagina of zoekmail kleiner dan 8 MB.');
        const input = file?.size ? await file.text() : get('text');
        const rows = importMarktplaats(input, /<[a-z][\s\S]*>/i.test(input));
        if (!rows.length) throw new Error('Geen titels met directe Marktplaats-advertentielinks gevonden.');
        change(draft => record(draft, draft.searches.find(search => search.id === key), rows));
        queryFilter = key;
        tab = 'Voor jou';
        modal.close();
        status(rows.length + ' unieke Marktplaats-advertenties verwerkt.');
        break;
      }
      case 'manual': {
        const old = listingBy(key);
        const enteredUrl = link(get('url'));
        const enteredRetailUrl = link(get('retailUrl'));
        if (get('url') && !enteredUrl || get('retailUrl') && !enteredRetailUrl) throw new Error('Gebruik een geldige HTTPS-bronlink.');
        if (get('reference') && (!enteredUrl || number('price') == null || !get('model') || !get('condition'))) {
          throw new Error('Vul bronlink, prijs, exacte modelvariant en conditie in.');
        }
        if (number('retail') != null && !enteredRetailUrl) throw new Error('Vul een bronlink voor de nieuwprijs in.');
        if (enteredUrl) { enteredUrl.hash = ''; }
        const mp = enteredUrl && marktplaats(enteredUrl.href);
        const same = enteredUrl && state.listings.find(row => row.url === enteredUrl.href || mp?.id === row.id);
        if (get('reference') && (same?.id === get('reference') || listingBy(get('reference'))?.url === enteredUrl.href)) {
          throw new Error('Kies een andere advertentie als prijsreferentie.');
        }
        const picture = await image(file);
        const row = { id: key || same?.id || mp?.id || id(), title: get('title'), url: mp?.url || enteredUrl?.href || '',
          source: old?.source || (mp ? 'Marktplaats' : enteredUrl?.hostname || 'Eigen invoer'),
          description: get('description'), condition: get('condition'), model: get('model'), image: picture || old?.image || same?.image || '',
          location: get('location'), warranty: get('warranty'), price: number('price'), shipping: number('shipping'),
          retail: number('retail'), retailUrl: enteredRetailUrl?.href || '', saved: old?.saved ?? !get('reference') };
        change(draft => {
          record(draft, draft.searches.find(search => search.id === get('search')), [row]);
          Object.assign(draft.listings.find(item => item.id === row.id), row);
        });
        render();
        return details(listingBy(get('reference') || row.id));
      }
      case 'wish': {
        const photo = await image(file);
        const old = state.wishes.find(w => w.id === key);
        const wish = { id: key || id(), title: get('title'), url: link(get('url'))?.href || '', category: get('category'),
          price: number('price'), target: number('target'), budget: number('budget'), priority: get('priority'),
          notes: get('notes'), image: photo || old?.image || '', created: old?.created || now() };
        change(draft => {
          const index = draft.wishes.findIndex(item => item.id === wish.id);
          if (index >= 0) draft.wishes[index] = wish;
          else draft.wishes.unshift(wish);
        });
        break;
      }
      case 'purchase': {
        const receipt = await image(file);
        const p = { id: id(), receipt, title: get('title'), date: get('date'), price: number('price'), shipping: number('shipping'),
          notes: get('notes'), source: get('source'), condition: get('condition'), warranty: get('warranty') };
        change(draft => {
          draft.purchases.unshift(p);
          const listing = draft.listings.find(item => item.id === key);
          if (listing) {
            listing.purchased = true;
            if (data.has('pause')) draft.searches.filter(s => listing.searches.includes(s.id)).forEach(s => { s.paused = true; });
          }
        });
        modal.close();
        status('Aankoop opgeslagen.');
        break;
      }
      case 'prefs':
        change(draft => { draft.prefs = { height: number('height'), size: get('size'), motor: get('motor'),
          place: get('place'), distance: number('distance'), photos: data.has('photos') }; });
        status('Voorkeuren opgeslagen.');
        break;
      case 'backup':
      case 'motor': {
        if (!file?.size || file.size > (action === 'motor' ? 96 : 12) * 1024 * 1024) throw new Error('Kies een geldig back-upbestand.');
        const backup = JSON.parse(await file.text());
        if (action === 'backup') {
          const restored = inspect(backup);
          if (!confirm('Alle lokale Koopjesjager-gegevens vervangen door deze back-up?')) return;
          change(draft => Object.assign(draft, restored), true);
          compare.clear();
          queryFilter = '';
          modal.close();
          status('Back-up hersteld.');
        } else {
          if (backup?.format !== 'mijn-motor' || backup.version !== 1 || !Array.isArray(backup.data?.wishes)) throw new Error('Kies een Mijn Motor-back-up.');
          let count = 0;
          change(draft => {
            for (const w of backup.data.wishes) {
              if (typeof w?.title !== 'string' || typeof w.id !== 'string' || w.bought || draft.wishes.some(item => item.id === 'motor:' + w.id)) continue;
              draft.wishes.unshift({ id: 'motor:' + w.id, title: w.title, budget: amount(w.limit), price: amount(w.amount),
                category: 'Motor', notes: [w.fit, w.notes].filter(value => typeof value === 'string').join('\n'),
                url: link(w.url)?.href || '', priority: typeof w.priority === 'string' ? w.priority : '', created: now() });
              count++;
            }
          });
          tab = 'Wishlist';
          modal.close();
          status(count + ' motorwensen toegevoegd.');
        }
        break;
      }
    }
    if (modal.open) modal.close();
    render();
  } catch (error) { status(error.message); }
  finally { submit.disabled = false; }
});

window.addEventListener('storage', event => {
  if (event.key === KEY) { state = restore(); render(); }
});
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() =>
  status('Offline installatie is nog niet beschikbaar.'));
