const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const preferences = {
  budget: 4.5, people: 1, time: 45, filling: true, protein: true, vegetables: true,
  surprise: true, ingredients: ['kip', 'gehakt', 'pasta', 'rijst', 'aardappel']
};
const labels = ['kip', 'gehakt', 'pasta', 'rijst', 'aardappel', 'vis', 'peulvruchten', 'tofu'];
const tabs = ['Nieuw', 'Mijn recepten', 'Favorieten', 'Boodschappen', 'Instellingen'];
const storageKey = 'rickKitchenV1';
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.recipes)) return saved;
  } catch (error) {
    console.error(error);
  }
  return { recipes: [...base], favs: [], hidden: [], list: [], settings: { budget: 4.5, people: 1, time: 45 }, week: -1 };
}
let db = load();
let tab = 'Mijn recepten';
let feed;
let loading = false;
let currentId;
let portions;
const settings = () => ({ ...preferences, ...db.settings });
const storeData = data => localStorage.setItem(storageKey, JSON.stringify(data));
function update(next) {
  try {
    storeData(next);
    db = next;
    return true;
  } catch {
    window.alert('Opslaan is mislukt. Je eerdere gegevens zijn behouden.');
    return false;
  }
}
function setRecipes(recipes) {
  return update({ ...db, recipes });
}
function safeWikiURL(url, host) {
  try {
    const target = new URL(url);
    return target.protocol === 'https:' && target.hostname === host ? target.href : '';
  } catch {
    return '';
  }
}
const publishers = new Map([
  ['www.lekkerensimpel.com', 'Lekker en Simpel'],
  ['www.leukerecepten.nl', 'Leuke Recepten'],
  ['www.voedingscentrum.nl', 'Voedingscentrum']
]);

function dutchSource(recipe) {
  try {
    const host = new URL(recipe.source.url).hostname;
    const label = publishers.get(host);
    const url = safeWikiURL(recipe.source.url, host);
    return label && url ? { url, label } : null;
  } catch {
    return null;
  }
}

function localPhoto(recipe) {
  return /^weekfoto\/[0-9]+-[a-f0-9]{10}\.jpg$/.test(recipe.photo?.path) ? recipe.photo.path : '';
}
function credits(recipe) {
  if (!recipe.source) return '';
  const published = dutchSource(recipe);
  if (published) {
    return `<div class="credits"><a href="${esc(published.url)}" target="_blank" rel="noopener noreferrer">${published.label} · ${recipe.source.kookversie ? 'inspiratie' : 'origineel recept'}</a></div>`;
  }
  const source = safeWikiURL(recipe.source.url, 'en.wikibooks.org');
  const photo = safeWikiURL(recipe.photo?.url, 'commons.wikimedia.org');
  const license = safeWikiURL(recipe.photo?.licenseURL, 'creativecommons.org');
  const sourceLink = source ? `<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">Wikibooks · origineel (Engels)</a> <span>Tekst: Wikibooks-bijdragers · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></span>` : '';
  const photoLink = photo && !recipe.personalPhoto ? `<a href="${esc(photo)}" target="_blank" rel="noopener noreferrer">${esc(recipe.photo.author || 'Wikimedia Commons')}</a> · ${license ? `<a href="${esc(license)}" target="_blank" rel="noopener noreferrer">${esc(recipe.photo.license)}</a>` : esc(recipe.photo.license)}` : '';
  return `<div class="credits">${sourceLink}${photoLink ? `<span>Foto: ${photoLink}</span>` : ''}</div>`;
}
const products = new Map(ahProducts.flatMap(p => p.names.map(name => [name, p])));

function enteredPrice(recipe) {
  // Older backups include the original hard-coded prices of the six starter recipes.
  const starter = base.find(item => item.id === recipe.id);
  return !recipe.manualPrice && starter?.price === recipe.price ? null : recipe.price;
}

function ingredientCost([amount, unit, name]) {
  if (!(amount > 0)) return null;
  name = name.trim().toLowerCase();
  unit = unit.trim().toLowerCase();
  if (name === 'water' && ['ml', 'l'].includes(unit)) return { value: 0 };
  const product = products.get(name);
  if (!product) return null;
  if (unit === 'kg' || unit === 'l') {
    amount *= 1000;
    unit = unit === 'kg' ? 'g' : 'ml';
  }
  const size = product.units[unit];
  return typeof size === 'number' ? { value: amount * product.price / size, product } : null;
}

function estimate(recipe) {
  const manual = enteredPrice(recipe);
  if (manual != null) return { price: manual };
  if (!recipe.n || !recipe.ingredients.length) return { price: null };
  const lines = recipe.ingredients.map(ingredientCost);
  const subtotal = lines.reduce((sum, line) => sum + (line?.value ?? 0), 0);
  const complete = lines.every(Boolean);
  return { lines, price: complete ? subtotal / recipe.n : null, subtotal };
}

function cost(recipe, quote = estimate(recipe)) {
  if (quote.price === null) return quote.subtotal
    ? `Deels bekend · ${money.format(quote.subtotal / recipe.n)} p.p. + overige ingrediënten`
    : 'Kosten onbekend';
  return `ca. ${money.format(quote.price)} p.p.`;
}

function priceInfo(recipe, quote) {
  if (!quote.lines) return '';
  const dates = quote.lines.map(line => line?.product?.date).filter(Boolean).sort();
  if (!dates.length) return '';
  const rows = quote.lines.map((line, i) => {
    const name = esc(recipe.ingredients[i][2]);
    if (!line) return `<li>${name} · prijs onbekend</li>`;
    const p = line.product;
    return `<li>${name} · ${money.format(line.value * portions / recipe.n)}
      ${p ? `<br><a href="https://www.ah.nl/producten/product/wi${p.id}" target="_blank" rel="noopener">${esc(p.title)}</a> · ${money.format(p.price)} / ${esc(p.size)} (${p.date})` : ''}</li>`;
  });
  return `<details><summary>Richtprijzen Albert Heijn · vanaf ${dates[0]}</summary>
    <p>Voor ${portions} personen, alleen de gebruikte hoeveelheden. Vergelijkbare producten, stuksgewichten, lepels en uitlekgewichten zijn benaderingen.</p>
    <ul>${rows.join('')}</ul></details>`;
}

function duration(recipe) {
  return recipe.time === null ? 'Tijd onbekend' : `${recipe.time} min`;
}
function recipeById(id) {
  return db.recipes.find(recipe => recipe.id === id) || feed?.recipes.find(recipe => recipe.id === id);
}
function stored(id) {
  return db.recipes.some(recipe => recipe.id === id && recipe.own);
}
function action(text, name, id = '', extra = '') {
  return `<button type="button" data-action="${name}" data-id="${esc(id)}" ${extra}>${text}</button>`;
}

function upgradeSavedRecipes() {
  const available = new Map((feed?.recipes || []).map(recipe => [recipe.id, recipe]));
  let changed = false;
  const recipes = db.recipes.map(recipe => {
    const translated = available.get(recipe.id);
    if (recipe.source?.linkOnly && translated?.source?.kookversie &&
        recipe.source.url === translated.source.url && (!recipe.ingredients.length || !recipe.steps.length)) {
      changed = true;
      return {
        ...recipe, n: recipe.n ?? translated.n, time: recipe.time ?? translated.time,
        ingredients: recipe.ingredients.length ? recipe.ingredients : translated.ingredients,
        steps: recipe.steps.length ? recipe.steps : translated.steps,
        illustration: translated.illustration,
        source: { ...recipe.source, linkOnly: false, kookversie: true }
      };
    }
    const original = translated?.source?.original;
    if (!original || recipe.source?.language === 'nl' || recipe.source?.url !== translated.source.url) return recipe;
    const updates = {};
    for (const field of ['title', 'ingredients', 'steps']) {
      if (JSON.stringify(recipe[field]) === JSON.stringify(original[field])) updates[field] = translated[field];
    }
    if (!Object.keys(updates).length) return recipe;
    changed = true;
    return { ...recipe, ...updates, source: { ...recipe.source, language: 'nl' } };
  });
  if (changed) update({ ...db, recipes });
}

async function refreshFeed() {
  if (loading) return;
  loading = true;
  if (tab === 'Nieuw') render();
  try {
    const response = await fetch('./weekaanbod.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return;
    const next = await response.json();
    if (typeof next.week === 'string' && Array.isArray(next.recipes)) {
      feed = { ...next, recipes: next.recipes.filter(recipe => isRecipe(recipe) &&
        (dutchSource(recipe) || (safeWikiURL(recipe.source?.url, 'en.wikibooks.org') && localPhoto(recipe)))) };
      upgradeSavedRecipes();
    }
  } catch (error) {
    console.debug('Weekaanbod tijdelijk onbereikbaar', error);
  } finally {
    loading = false;
    if (tab === 'Nieuw' || tab === 'Mijn recepten') render();
  }
}

function recipeTags(recipe) {
  if (Array.isArray(recipe.tags)) return recipe.tags;
  const text = `${recipe.title} ${recipe.ingredients.map(item => item[2]).join(' ')}`.toLowerCase();
  return labels.filter(label => text.includes(label));
}
function recommendations() {
  const saved = settings();
  const affinity = new Map();
  for (const recipe of db.recipes) {
    const weight = recipe.rating ? recipe.rating - 3 : (recipe.own ? 1 : 0);
    for (const tag of recipeTags(recipe)) affinity.set(tag, (affinity.get(tag) || 0) + weight);
  }
  const scores = (feed?.recipes || []).filter(recipe =>
    !stored(recipe.id) && !db.hidden.includes(recipe.id)).map(recipe => {
    const tags = recipeTags(recipe);
    const matches = saved.ingredients.filter(tag => tags.includes(tag)).length;
    const history = tags.reduce((score, tag) => score + Math.max(-2, Math.min(2, affinity.get(tag) || 0)), 0);
    const { price } = estimate(recipe);
    const score = matches * 2 + history + (price !== null && price <= saved.budget ? 4 : 0) +
      (recipe.time !== null && recipe.time <= saved.time ? 3 : 0) +
      (saved.protein && tags.includes('eiwitbron') ? 3 : 0) +
      (saved.vegetables && tags.includes('groenten') ? 3 : 0) +
      (saved.filling && tags.includes('vullend') ? 2 : 0) +
      (saved.surprise && matches === 0 ? 2 : 0);
    return { recipe, score };
  });
  const result = [];
  const used = new Map();
  while (scores.length) {
    const adjusted = item => item.score - (used.get(item.recipe.category) || 0) * 2;
    scores.sort((a, b) => adjusted(b) - adjusted(a));
    const { recipe } = scores.shift();
    result.push(recipe);
    used.set(recipe.category, (used.get(recipe.category) || 0) + 1);
  }
  return result;
}

function originalImageIndex(recipe) {
  return base.findIndex(original => original.id === recipe.id && original.title === recipe.title);
}

function photoMarkup(recipe) {
  const personal = /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(recipe.personalPhoto || '') ? recipe.personalPhoto : '';
  const publicPhoto = localPhoto(recipe);
  const photo = personal || (publicPhoto ? `./${publicPhoto}` : '');
  const originalIndex = originalImageIndex(recipe);
  const hasWeekImage = Number.isInteger(recipe.illustration) && recipe.illustration >= 0 && recipe.illustration < 26;
  if (!photo && (originalIndex >= 0 || hasWeekImage)) {
    const original = originalIndex >= 0;
    const square = original || recipe.illustration >= 20;
    const columns = square ? 3 : 4;
    const rows = square ? 2 : 5;
    const index = original ? originalIndex : square ? recipe.illustration - 20 : recipe.illustration;
    const file = original ? 'eigen-receptbeelden.webp' : square ? 'basisbeelden.webp' : 'weekbeelden.webp';
    const column = index % columns;
    const row = Math.floor(index / columns);
    const label = original || recipe.illustration < 17 ? 'Receptillustratie' : 'Sfeerbeeld';
    return `<div class="food-photo illustrated${square ? ' illustrated-square' : ''}">
      <img src="./${file}" style="--columns:${columns}; --rows:${rows}; --column:${column}; --row:${row}" alt="${label} van ${esc(recipe.title)}" loading="lazy" decoding="async">
      <span>${label}</span>
    </div>`;
  }
  return `<div class="food-photo${photo ? '' : ' photo-missing'}">${photo
    ? `<img src="${esc(photo)}" alt="${esc(recipe.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : recipe.own ? action('Foto toevoegen', 'edit-photo', recipe.id) : '<span>Geen foto beschikbaar</span>'}</div>`;
}
function card(recipe) {
  const favorite = db.favs.includes(recipe.id);
  const external = recipe.source?.linkOnly ? dutchSource(recipe) : null;
  return `<article class="card recipe">
    ${external && !recipe.personalPhoto ? '' : photoMarkup(recipe)}
    <div class="recipe-copy">
      ${recipe.category ? `<p class="category">${esc(recipe.category)}</p>` : ''}
      <h3>${esc(recipe.title)}</h3>
      <p class="meta">${cost(recipe)} <span aria-hidden="true">·</span> ${duration(recipe)}${recipe.rating ? ` · ★ ${recipe.rating}/5` : ''}</p>
      ${credits(recipe)}
      <div class="actions">
        ${external && tab === 'Nieuw'
          ? `<a class="source-button" href="${esc(external.url)}" target="_blank" rel="noopener noreferrer">Naar het recept</a>`
          : action('Bekijk recept', 'open', recipe.id, tab === 'Nieuw' ? '' : 'class="primary"')}
        ${tab === 'Nieuw' ? action('Bewaar recept', 'save-recipe', recipe.id, 'class="primary"')
          : action(favorite ? '♥' : '♡', 'favorite', recipe.id, `aria-label="Favoriet" aria-pressed="${favorite}"`)}
      </div>
    </div>
  </article>`;
}

function preferencesView() {
  const p = settings();
  return `<h2>Jouw voorkeuren</h2>
  <form id="preferences" class="card panel">
    <div class="fields">
      <label>Budget per persoon (€)<input name="budget" type="number" step=".1" min="1" max="99" required value="${p.budget}"></label>
      <label>Personen<input id="people" name="people" type="number" min="1" max="30" required value="${p.people}"></label>
      <label>Maximale minuten<input name="time" type="number" min="10" max="360" required value="${p.time}"></label>
    </div>
    <fieldset><legend>Wat vind je belangrijk?</legend>
      ${[['filling', 'Grote, vullende porties'], ['protein', 'Eiwitrijke ingrediënten'], ['vegetables', 'Veel groenten'], ['surprise', 'Verrassende gerechten']].map(([key, text]) =>
        `<label class="check"><input name="${key}" type="checkbox" ${p[key] === true ? 'checked' : ''}> ${text}</label>`).join('')}
    </fieldset>
    <fieldset><legend>Favoriete ingrediënten</legend><div class="chips">
      ${labels.map(label => `<label><input name="ingredient" type="checkbox" value="${label}" ${p.ingredients.includes(label) ? 'checked' : ''}> ${label}</label>`).join('')}
    </div></fieldset>
    <button class="primary">Opslaan</button>
    <p class="muted">Je voorkeuren en beoordelingen bepalen de volgorde op dit apparaat. Ze worden nergens heen gestuurd.</p>
  </form>
  <section class="card panel"><h3>Back-up</h3>
    ${action('Back-up exporteren', 'export')}
    <label>Back-up importeren<input id="restorefile" type="file" accept=".json,application/json"></label>
    <p id="backup-status" role="status"></p>
  </section>
  <details class="card panel"><summary>Recepten installeren op iPhone</summary>
    <p>Open Recepten in Safari en kies Deel → Zet op beginscherm → Voeg toe. Open de geïnstalleerde app één keer met internet voor offline gebruik.</p>
  </details>`;
}

function render() {
  $('nav').innerHTML = tabs.map(name => action(name, 'tab', name, `aria-pressed="${name === tab}"`)).join('');
  if (tab === 'Instellingen') {
    $('view').innerHTML = preferencesView();
    return;
  }
  if (tab === 'Boodschappen') {
    $('view').innerHTML = `<h2>Boodschappenlijst</h2><div class="card panel">${db.list.length
      ? db.list.map((item, index) => `<label class="check"><input type="checkbox" data-shop="${index}" ${item.done ? 'checked' : ''}> ${esc(item.text)}</label>`).join('')
      : '<p>Nog geen boodschappen.</p>'}
      ${db.list.length ? action('Lijst wissen', 'clear-list') : ''}</div>`;
    return;
  }
  const recipes = tab === 'Nieuw' ? recommendations()
    : db.recipes.filter(recipe => tab === 'Favorieten' ? db.favs.includes(recipe.id) : recipe.own);
  $('view').innerHTML = `<div class="section-head"><div>
    <h2>${tab}</h2>
    ${tab === 'Nieuw' ? `<p class="muted">${feed ? `Week van ${esc(new Date(feed.week + 'T12:00:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }))}` : 'Het weekaanbod wordt op maandag vernieuwd.'}</p>` : ''}
    </div>${tab === 'Mijn recepten' ? action('+ Eigen recept', 'edit', '', 'class="primary"') : ''}</div>
    ${recipes.length ? `<div class="grid">${recipes.map(card).join('')}</div>` :
    `<p class="card panel" role="status">${tab === 'Nieuw'
      ? (loading ? 'Weekaanbod ophalen…' : feed?.recipes.length ? 'Je hebt alle recepten uit dit aanbod al bewaard of verborgen.' : 'Er is nog geen weekaanbod beschikbaar. Probeer het later met internet.')
      : 'Hier staan straks je recepten.'}</p>`}`;
}

function ingredientText(ingredient, recipe) {
  const [quantity, unit, name] = ingredient;
  if (quantity === null) return name;
  const adjusted = recipe.n ? quantity * portions / recipe.n : quantity;
  return [Number(adjusted.toFixed(2)).toLocaleString('nl-NL'), unit, name].filter(Boolean).join(' ');
}
function details() {
  const recipe = recipeById(currentId);
  if (!recipe) return;
  const quote = estimate(recipe);
  $('modal').innerHTML = `<div class="section-head"><h2>${esc(recipe.title)}</h2>${action('Sluiten', 'close')}</div>
    <p class="meta">${cost(recipe)} · ${duration(recipe)}${recipe.n && quote.price !== null ? ` · ca. ${money.format(quote.price * portions)} totaal` : ''}</p>
    ${priceInfo(recipe, quote)}
    ${credits(recipe)}
    ${localPhoto(recipe) || recipe.personalPhoto || Number.isInteger(recipe.illustration) || originalImageIndex(recipe) >= 0 ? photoMarkup(recipe) : ''}
    ${recipe.source?.kookversie
      ? '<p class="muted">Eigen kookversie met een geschatte bereidingstijd.</p>'
      : recipe.source && !recipe.source.linkOnly ? `<p class="muted">${recipe.source.language === 'nl'
      ? 'Automatisch vertaald naar het Nederlands. Omgerekende maten zijn afgerond.'
      : 'Origineel recept in het Engels.'} Een bedrag is een modelraming.</p>` : ''}
    ${recipe.source?.linkOnly && !recipe.ingredients.length && !recipe.steps.length
      ? '<p class="muted">Bekijk de ingrediënten en bereiding op de bronsite. Voeg je eigen versie toe via Bewerken als je die offline wilt bewaren.</p>'
      : `<div class="actions">${recipe.n ? `${action('−', 'portion-down', '', 'aria-label="Minder porties"')}<strong>${portions} personen</strong>${action('+', 'portion-up', '', 'aria-label="Meer porties"')}` : '<span>Geen porties vermeld</span>'}</div>
    ${recipe.ingredients.length ? `<h3>Ingrediënten</h3>
    ${recipe.ingredients.map(ingredient => `<label class="check"><input type="checkbox"> ${esc(ingredientText(ingredient, recipe))}</label>`).join('')}
    ${action('Naar boodschappenlijst', 'shopping', recipe.id, 'class="primary"')}` : ''}
    ${recipe.steps.length ? `<h3>Bereiding</h3><ol>${recipe.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>` : ''}`}
    ${stored(recipe.id) ? `<label>Beoordeling
      <select id="rating" data-id="${esc(recipe.id)}">
        ${[0, 1, 2, 3, 4, 5].map(i => `<option value="${i}" ${(recipe.rating || 0) === i ? 'selected' : ''}>${i ? `${i} / 5` : 'Geen beoordeling'}</option>`).join('')}
      </select></label>
      <div class="actions">${action('Bewerken', 'edit', recipe.id)} ${action('Verwijderen', 'delete', recipe.id)}</div>`
      : `${action('Bewaar in Mijn recepten', 'save-recipe', recipe.id, 'class="primary"')} ${action('Niet voor mij', 'hide', recipe.id)}`}`;
}
function recipeForm(id) {
  const recipe = id ? recipeById(id) : null;
  const ingredients = recipe?.ingredients.map(row => row[0] === null ? row[2] : row.join('; ')).join('\n') || '';
  $('modal').innerHTML = `<div class="section-head"><h2>${recipe ? 'Recept bewerken' : 'Eigen recept toevoegen'}</h2>${action('Annuleren', 'close')}</div>
    <form id="recipe-form" data-id="${esc(id)}">
      <label>Naam<input name="title" type="text" required maxlength="160" value="${esc(recipe?.title)}"></label>
      <div class="fields">
        <label>Personen<input name="people" type="number" min="1" max="100" value="${recipe ? (recipe.n ?? '') : 1}"></label>
        <label>Prijs p.p. (€) · leeg voor AH<input name="price" type="number" min="0" step=".01" value="${recipe ? enteredPrice(recipe) ?? '' : ''}"></label>
        <label>Minuten<input name="time" type="number" min="1" max="1440" value="${recipe?.time ?? ''}"></label>
      </div>
      <label>Ingrediënten <small>Per regel: hoeveelheid; eenheid; naam. Een vrije tekstregel kan ook.</small>
        <textarea name="ingredients" rows="5" ${recipe?.source?.linkOnly ? '' : 'required'} placeholder="200; g; pasta">${esc(ingredients)}</textarea></label>
      <label>Bereiding <small>Eén stap per regel.</small><textarea name="steps" rows="5" ${recipe?.source?.linkOnly ? '' : 'required'}>${esc(recipe?.steps.join('\n'))}</textarea></label>
      <label>Eigen foto (optioneel)<input name="photo" type="file" accept="image/*"><small>De foto blijft op dit apparaat en gaat mee in je back-up.</small></label>
      ${recipe?.personalPhoto ? '<label class="check"><input name="removePhoto" type="checkbox"> Verwijder eigen foto</label>' : ''}
      <button class="primary">Bewaren</button><p role="status" id="recipe-status"></p>
    </form>`;
  if (!$('modal').open) $('modal').showModal();
}
async function resizePhoto(file) {
  if (file.size > 25_000_000) throw new Error('Afbeelding is te groot');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/jpeg', 0.76);
    if (photo.length > 250_000) throw new Error('Afbeelding is te groot');
    return photo;
  } finally {
    bitmap.close();
  }
}

async function saveForm(form) {
  const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean);
  const fields = new FormData(form);
  const ingredients = lines(fields.get('ingredients')).map(line => {
    const parts = line.split(';').map(part => part.trim());
    if (parts.length === 1) return [null, '', line];
    return [Number(parts[0].replace(',', '.')), parts[1] || '', parts[2] || ''];
  });
  const previous = recipeById(form.dataset.id);
  const numeric = key => fields.get(key) === '' ? null : Number(fields.get(key));
  const next = {
    ...previous, id: previous?.id || `own${crypto.randomUUID()}`, own: true, emoji: previous?.emoji || '🍽️',
    title: fields.get('title').trim(), n: numeric('people'), price: numeric('price'), manualPrice: numeric('price') !== null, time: numeric('time'),
    ingredients, steps: lines(fields.get('steps'))
  };
  if (!isRecipe(next) || !next.title || (!next.source?.linkOnly && (!ingredients.length || !next.steps.length))) {
    $('recipe-status').textContent = 'Controleer de naam, ingrediënten en bereiding. Gebruik positieve hoeveelheden.';
    return;
  }
  const file = fields.get('photo');
  if (fields.has('removePhoto')) delete next.personalPhoto;
  if (file?.size) {
    const submit = form.querySelector('button[type="submit"], button:not([type])');
    submit.disabled = true;
    try {
      next.personalPhoto = await resizePhoto(file);
    } catch {
      $('recipe-status').textContent = 'Deze afbeelding kon niet worden verwerkt. Kies een kleinere JPEG- of PNG-foto.';
      return;
    } finally {
      submit.disabled = false;
    }
  }
  if (setRecipes(previous ? db.recipes.map(recipe => recipe.id === next.id ? next : recipe) : [...db.recipes, next])) {
    $('modal').close();
    render();
  }
}

async function saveRecipe(id, button) {
  const recipe = recipeById(id);
  if (!recipe || stored(id)) return;
  button.disabled = true;
  try {
    if (localPhoto(recipe) && 'caches' in window) {
      const cache = await caches.open('recepten-bewaarde-fotos-v1');
      const path = new URL(`./${localPhoto(recipe)}`, location.href).href;
      if (!await cache.match(path)) {
        const response = await fetch(path, { credentials: 'omit' });
        if (response.ok) await cache.put(path, response);
      }
    }
  } catch (error) {
    console.debug('Foto niet offline bewaard', error);
  }
  const next = { ...recipe, own: true };
  const existing = db.recipes.some(item => item.id === id);
  if (!stored(id)) setRecipes(existing ? db.recipes.map(item => item.id === id ? next : item) : [...db.recipes, next]);
  if ($('modal').open && currentId === id) details();
  render();
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action: task, id } = button.dataset;
  switch (task) {
    case 'tab':
      tab = id;
      if (id === 'Nieuw') refreshFeed();
      break;
    case 'open':
      currentId = id;
      portions = settings().people;
      details();
      $('modal').showModal();
      return;
    case 'close': $('modal').close(); return;
    case 'edit': recipeForm(id); return;
    case 'edit-photo':
      recipeForm(id);
      $('modal').querySelector('input[name="photo"]').focus();
      return;
    case 'save-recipe': void saveRecipe(id, button); return;
    case 'favorite':
      update({ ...db, favs: db.favs.includes(id) ? db.favs.filter(item => item !== id) : [...db.favs, id] });
      break;
    case 'portion-down': portions = Math.max(1, portions - 1); details(); return;
    case 'portion-up': portions = Math.min(100, portions + 1); details(); return;
    case 'shopping':
      if (update({ ...db, list: [...db.list, ...recipeById(id).ingredients.map(ingredient =>
        ({ text: ingredientText(ingredient, recipeById(id)), done: false }))] })) {
        $('modal').close();
        tab = 'Boodschappen';
      }
      break;
    case 'delete':
      if (window.confirm('Dit recept verwijderen uit Mijn recepten?') &&
          update({ ...db, recipes: db.recipes.filter(recipe => recipe.id !== id), favs: db.favs.filter(item => item !== id) })) {
        $('modal').close();
      }
      break;
    case 'hide':
      if (update({ ...db, hidden: [...new Set([...db.hidden, id])] })) $('modal').close();
      break;
    case 'clear-list': update({ ...db, list: [] }); break;
    case 'export': backup(); return;
    default: return;
  }
  render();
});

document.addEventListener('error', event => {
  const container = event.target.closest?.('.food-photo');
  if (!container) return;
  container.textContent = 'Foto tijdelijk niet beschikbaar';
  container.classList.add('photo-missing');
}, true);

document.addEventListener('change', event => {
  const field = event.target;
  if (field.id === 'restorefile') void restore();
  if (field.id === 'rating') {
    setRecipes(db.recipes.map(recipe => recipe.id === field.dataset.id ? { ...recipe, rating: Number(field.value) } : recipe));
    render();
  }
  if (field.dataset.shop !== undefined) {
    update({ ...db, list: db.list.map((item, index) => index === Number(field.dataset.shop) ? { ...item, done: field.checked } : item) });
  }
});
document.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'recipe-form') void saveForm(event.target);
  if (event.target.id === 'preferences') {
    const data = new FormData(event.target);
    update({ ...db, settings: { ...db.settings, budget: Number(data.get('budget')), people: Number(data.get('people')),
      time: Number(data.get('time')), ingredients: data.getAll('ingredient'),
      filling: data.has('filling'), protein: data.has('protein'), vegetables: data.has('vegetables'), surprise: data.has('surprise') } });
    render();
  }
});

render();
if (db.recipes.some(recipe => recipe.source && (recipe.source.linkOnly || recipe.source.language !== 'nl'))) void refreshFeed();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
