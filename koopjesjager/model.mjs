export const money = value => Number.isFinite(value)
  ? new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(value)
  : 'Onbekend';

export function amount(value) {
  if (value === '' || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function euros(value) {
  const match = value.match(/€\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,([0-9]{1,2}))?/);
  return match ? amount(match[1].replaceAll('.', '') + '.' + (match[2] || '0')) : null;
}

export function link(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {}
  return null;
}

export function marktplaats(value) {
  const url = link(value, 'https://www.marktplaats.nl');
  if (url?.hostname !== 'www.marktplaats.nl' && url?.hostname !== 'marktplaats.nl') return null;
  const id = url.pathname.match(/^\/(?:v\/[^/]+\/[^/]+\/|a\/[^/]+\/[^/]+\/)([am]\d+)(?:[-./]|$)/)?.[1];
  return id ? { id, url: 'https://www.marktplaats.nl' + url.pathname } : null;
}

const categories = [
  ['Fietsen', /\b(?:stadsfiets|citybike|damesfiets|herenfiets|fiets)\b/i, 'Framemaat, remmen, banden, aandrijving, verlichting en slot'],
  ['Scooters', /scooter|brommer/i, 'Bouwjaar, kilometerstand, onderhoud en documentatie'],
  ['Motor', /intercom|motoraccessoire|honda|cb500f/i, 'Compatibiliteit, bevestiging en meegeleverde onderdelen'],
  ['Sport', /hardloop|sportschoen|fitness|krachttraining/i, 'Maat, gebruik en slijtage'],
  ['Elektronica', /ps5|controller|televisie|laptop|smartphone/i, 'Exacte modelvariant, batterij, accessoires en garantie'],
  ['Gereedschap', /momentsleutel|gereedschap/i, 'Meetbereik, kalibratie en accessoires']
];

export function interpret(description) {
  const budget = description.match(/(?:maximaal|maximum|tot|onder|minder dan|budget(?: van)?)\s*(?:€\s*)?(\d+(?:[,.]\d+)?)/i);
  const height = description.match(/\b(1[2-9]\d|2[01]\d)\s*cm\b/i);
  const size = description.match(/\bmaat\s+(\d{2}(?:[,.]\d)?)/i);
  const category = categories.find(([, pattern]) => pattern.test(description))?.[0] || 'Overige';
  const query = description.split(/[.!?;](?:\s|$)/)[0]
    .replace(/(?:voor\s+)?(?:maximaal|maximum|tot|onder|minder dan|budget(?: van)?|geschikt voor|in goede staat|met weinig kilometers|met een uitstekende prijs-kwaliteitverhouding)\b.*$/i, '')
    .replace(/\bmaat\s+\d+(?:[,.]\d)?/gi, '')
    .replace(/\b(?:ik zoek|een|goede|betrouwbare|specifiek|specifieke|paar|tweedehands|nieuwe|nieuw)\b/gi, '')
    .replace(/[,€]/g, ' ').trim().replace(/\s+/g, ' ');
  return {
    description, query: query || description, category,
    budget: budget ? amount(budget[1].replace(',', '.')) : null,
    height: height ? Number(height[1]) : null,
    size: size?.[1] || '',
    condition: /\btweedehands\b/i.test(description) ? 'Tweedehands' : /\bnieuwe?\b/i.test(description) ? 'Nieuw' : ''
  };
}

export function sourceLinks(search) {
  const words = encodeURIComponent(search.query);
  return {
    Marktplaats: 'https://www.marktplaats.nl/q/' + words + (search.budget == null ? '/' : '/#PriceCentsTo:' + Math.round(search.budget * 100)),
    'Tweakers Pricewatch': 'https://tweakers.net/pricewatch/zoeken/?keyword=' + words,
    Bol: 'https://www.bol.com/nl/nl/s/?searchtext=' + words,
    Decathlon: 'https://www.decathlon.nl/search?Ntt=' + words
  };
}

export function importMarktplaats(input, isHtml) {
  const found = new Map();
  function add(row, href) {
    const identity = marktplaats(href);
    if (identity && row.title && !found.has(identity.id)) {
      found.set(identity.id, { ...row, ...identity, source: 'Marktplaats' });
    }
  }
  if (isHtml) {
    const template = document.createElement('template');
    template.innerHTML = input;
    for (const card of template.content.querySelectorAll('li.hz-Listing')) {
      const field = selector => card.querySelector(selector)?.textContent.trim() || '';
      const image = link(card.querySelector('img')?.getAttribute('src'));
      const attributes = [...new Set([...card.querySelectorAll('span[class*="ListingAttribute--"]')].map(node => node.textContent.trim()))];
      const condition = attributes.find(value => /^(nieuw|zo goed als nieuw|gebruikt|tweedehands)$/i.test(value)) || '';
      add({
        title: field('[class*="ListingTitle_hz-Listing-title"]'),
        description: field('[class*="ListingDescription_hz-Listing-description"]'),
        price: euros(field('[class*="ListingPrice_hz-Listing-price"]')),
        location: field('[data-testid="location-label"]'), condition,
        posted: field('[class*="ListingDate_hz-Listing-date"]'),
        specs: attributes.join(', '),
        image: image && /(?:^|\.)(?:marktplaats\.com|marktplaats\.nl|ebayimg\.com)$/.test(image.hostname) ? image.href : ''
      }, card.querySelector('a[class*="coverLink"]')?.getAttribute('href'));
    }
    for (const anchor of template.content.querySelectorAll('a[href]')) {
      if (!marktplaats(anchor.getAttribute('href'))) continue;
      const title = anchor.textContent.trim();
      if (title.length < 5 || /^(bekijk|open|ga naar|meer|https?:|€)/i.test(title)) continue;
      const parent = anchor.closest('tr, article, li');
      const context = parent?.textContent || title;
      add({ title, price: euros(context), description: '', location: '', condition: '' }, anchor.getAttribute('href'));
    }
  } else {
    const lines = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    lines.forEach((line, index) => {
      const href = line.match(/https:\/\/(?:www\.)?marktplaats\.nl\/[av]\/[^\s<>]+/)?.[0];
      if (!href) return;
      const previous = lines.slice(Math.max(0, index - 3), index);
      const title = line.replace(href, '').replace(/€.*$/, '').trim()
        || previous.reverse().find(text => !/^(?:€|https?:|bekijk|naar marktplaats)/i.test(text));
      add({ title, price: euros(line) ?? euros(previous.find(text => /^€/.test(text)) || '') }, href);
    });
  }
  return [...found.values()];
}

export function assessment(listing, search, prefs) {
  const text = [listing.title, listing.description, listing.specs].join(' ').toLowerCase();
  const pattern = categories.find(([name]) => name === search.category)?.[1];
  const words = search.query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2);
  const matched = words.filter(word => text.includes(word)).length;
  const notes = [];
  const missing = [];
  const failures = [];
  const total = listing.price == null || listing.shipping == null ? null : listing.price + listing.shipping;
  let score = words.length ? 45 * matched / words.length : 0;
  if (!matched && pattern?.test(text)) score += 15;
  if (matched) notes.push(matched + ' van ' + words.length + ' zoektermen herkend');
  if (search.brand) {
    if (text.includes(search.brand.toLowerCase())) { score += 5; notes.push('Gewenst merk vermeld'); }
    else missing.push('Gewenst merk');
  }
  if (search.model) {
    if (text.includes(search.model.toLowerCase())) { score += 5; notes.push('Gewenst model vermeld'); }
    else missing.push('Exact model');
  }
  if (search.exclude && search.exclude.split(',').some(term => term.trim() && text.includes(term.trim().toLowerCase()))) failures.push('Bevat een uitgesloten zoekterm');
  if (search.budget != null) {
    if (listing.price == null) missing.push('Vraagprijs');
    else if ((total ?? listing.price) > search.budget) failures.push('Boven budget');
    else {
      score += total == null ? 16 : 25;
      notes.push(total == null ? 'Vraagprijs binnen budget' : 'Totaalprijs binnen budget');
      if (total == null) missing.push('Totale kosten');
    }
  } else if (listing.price != null) score += 15;
  const state = (listing.condition || '').toLowerCase().trim();
  const used = /^(?:tweedehands|gebruikt|zo goed als nieuw|gedragen)$/.test(state);
  const known = used || state === 'nieuw';
  if (state) score += 10;
  if (search.condition) {
    if (!known) missing.push('Nieuw of tweedehands');
    else if ((search.condition === 'Nieuw') !== (state === 'nieuw')) failures.push('Andere productstaat dan gevraagd');
    else score += 10;
  }
  if (search.category === 'Fietsen' && (search.height || prefs.height)) {
    const height = search.height || prefs.height;
    const size = Number(text.match(/(?:framemaat|frame(?:hoogte)?|\bmaat)\s*[:=]?\s*(\d{2})(?:\s*cm)?\b/)?.[1]);
    if (size >= 35 && size <= 70) {
      const guide = height * 0.30;
      if (Math.abs(size - guide) <= 4) {
        score += 10;
        notes.push('Frame ' + size + ' cm valt bij ' + height + ' cm binnen een grove stadsfietsindicatie. Controleer met een proefrit.');
      } else notes.push('Frame ' + size + ' cm wijkt af van de grove maatindicatie. Controleer de maattabel.');
    } else missing.push('Framemaat voor ' + height + ' cm');
  }
  if (search.category === 'Sport' && (search.size || prefs.size)) {
    const size = text.match(/\bmaat\s*(\d{2}(?:[,.]\d)?)/)?.[1];
    if (!size) missing.push('Maat');
    else if (size.replace(',', '.') !== String(search.size || prefs.size).replace(',', '.')) failures.push('Afwijkende maat');
    else score += 10;
  }
  if (search.distance != null || prefs.distance != null) missing.push('Ophaalafstand');
  const risk = text.match(/\b(defect|kapot|beschadigd|reparatie|ontbreekt|voor onderdelen)\b/);
  if (risk) notes.push('Controleer de vermelding van “' + risk[1] + '” in de advertentie');
  if (failures.length) score = Math.min(24, score);
  if (risk) score -= 15;
  return { score: Math.max(0, Math.min(100, Math.round(score))), notes, missing, failures, total,
    checks: categories.find(([name]) => name === search.category)?.[2] || 'Exact model, staat en wat is inbegrepen' };
}

export function estimate(listing, rows, now = Date.now()) {
  const key = listing.model?.trim().toLowerCase();
  if (!key || !listing.condition) return null;
  const original = link(listing.url);
  if (original) { original.hash = ''; original.search = ''; }
  const sources = new Set([marktplaats(listing.url)?.id || original?.href]);
  const references = rows.filter(row => {
    const source = link(row.url);
    const age = now - Date.parse(row.priceChecked || row.checked);
    if (!source || row.id === listing.id || row.model?.trim().toLowerCase() !== key ||
        row.condition?.trim().toLowerCase() !== listing.condition.trim().toLowerCase() ||
        !(row.price > 0) || !(age >= 0 && age <= 30 * 86400000)) return false;
    source.hash = '';
    source.search = '';
    const identity = marktplaats(source.href)?.id || source.href;
    if (sources.has(identity)) return false;
    sources.add(identity);
    return true;
  }).sort((a, b) => a.price - b.price);
  if (references.length < 3) return null;
  const prices = references.map(row => row.price);
  const middle = Math.floor(prices.length / 2);
  const median = prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2;
  return { references, median, low: prices[Math.floor((prices.length - 1) / 4)],
    high: prices[Math.ceil((prices.length - 1) * 3 / 4)] };
}

export function record(state, search, rows, now = new Date().toISOString()) {
  for (const row of rows) {
    const existing = state.listings.find(listing => listing.id === row.id);
    const previous = existing?.price;
    const listing = existing ?? { id: row.id, found: now, history: [], searches: [] };
    const associations = new Set(listing.searches);
    const added = search && !associations.has(search.id);
    if (search) associations.add(search.id);
    Object.assign(listing, Object.fromEntries(Object.entries(row).filter(([, value]) => value !== '' && value != null)),
      { checked: now, searches: [...associations] });
    if (Number.isFinite(row.price)) {
      listing.priceChecked = now;
      if (previous !== row.price) listing.history.push({ date: now, price: row.price });
    }
    if (!existing) state.listings.push(listing);
    if (listing.rejected) continue;
    for (const active of state.searches.filter(item => !item.paused && associations.has(item.id))) {
      const match = assessment(listing, active, state.prefs);
      const dropped = Number.isFinite(previous) && Number.isFinite(row.price) && row.price < previous;
      const reached = dropped && active.target != null && previous > active.target && row.price <= active.target;
      const reason = reached ? 'Vraagprijs op of onder doelprijs' : dropped ? 'Prijs gedaald' : added && active.id === search.id ? 'Nieuwe match' : '';
      if (reason && match.score >= active.threshold && !match.failures.length) {
        state.alerts.unshift({ listing: listing.id, search: active.id, reason, date: now, price: listing.price, score: match.score });
      }
    }
  }
  if (search && rows.length) search.checked = now;
}
