const isText = value => typeof value === 'string';
const isNumberAtLeast = (value, min) => Number.isFinite(value) && value >= min;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isListOf = (value, check) => Array.isArray(value) && value.every(check);

function isRecipe(recipe) {
  return isRecord(recipe) &&
    [recipe.id, recipe.title, recipe.emoji].every(isText) &&
    typeof recipe.own === 'boolean' &&
    (recipe.n === null || isNumberAtLeast(recipe.n, 1)) &&
    (recipe.price === null || isNumberAtLeast(recipe.price, 0)) &&
    (recipe.time === null || isNumberAtLeast(recipe.time, 1)) &&
    isListOf(recipe.steps, isText) &&
    isListOf(recipe.ingredients, ingredient => Array.isArray(ingredient) &&
      ingredient.length === 3 && (ingredient[0] === null || (Number.isFinite(ingredient[0]) && ingredient[0] > 0)) &&
      isText(ingredient[1]) && isText(ingredient[2]));
}

function isOffer(offer) {
  const date = /^\d{4}-\d{2}-\d{2}$/;
  return isRecord(offer) &&
    isText(offer.name) && ['g', 'ml', 'st'].includes(offer.unit) &&
    Number.isFinite(offer.qty) && offer.qty > 0 &&
    Number.isFinite(offer.price) && offer.price > 0 &&
    isText(offer.start) && date.test(offer.start) &&
    isText(offer.end) && date.test(offer.end) && offer.start <= offer.end;
}

function readBackup(text) {
  const file = JSON.parse(text);
  if (!isRecord(file) || (file.format !== undefined &&
      (file.format !== 'recepten' || file.version !== 1))) {
    throw new Error('Onbekend back-upformaat');
  }

  const data = file.format === 'recepten' ? file.data : file;
  if (!isRecord(data) ||
      !isListOf(data.recipes, isRecipe) ||
      new Set(data.recipes.map(recipe => recipe.id)).size !== data.recipes.length ||
      !isListOf(data.favs, isText) || !isListOf(data.hidden, isText) ||
      !isListOf(data.list, item => isRecord(item) && isText(item.text) && typeof item.done === 'boolean') ||
      !isRecord(data.settings) ||
      !isNumberAtLeast(data.settings.budget, 1) ||
      !isNumberAtLeast(data.settings.people, 1) ||
      !isNumberAtLeast(data.settings.time, 10) ||
      (data.week !== undefined && !Number.isInteger(data.week)) ||
      (data.offers !== undefined && !isListOf(data.offers, isOffer))) {
    throw new Error('Ongeldige back-upgegevens');
  }

  return { ...data, offers: data.offers ?? [], week: data.week ?? -1 };
}

async function restore() {
  const input = $('restorefile');
  const file = input.files[0];
  if (!file) return;
  input.disabled = true;

  try {
    let next;
    try {
      next = readBackup(await file.text());
    } catch {
      $('backup-status').textContent = 'Dit bestand is geen geldige Recepten- of Studentenkeuken-back-up.';
      return;
    }

    if (!window.confirm('Deze back-up vervangt je huidige recepten, voorkeuren en lijsten op dit apparaat. Doorgaan?')) {
      $('backup-status').textContent = 'Import geannuleerd.';
      return;
    }

    try {
      storeData(next);
    } catch {
      $('backup-status').textContent = 'Opslaan is mislukt. Je huidige gegevens zijn behouden.';
      return;
    }

    db = next;
    render();
    $('backup-status').textContent = 'Back-up geïmporteerd.';
  } finally {
    input.value = '';
    input.disabled = false;
  }
}

function backup() {
  const data = JSON.stringify({ format: 'recepten', version: 1, data: { ...db, offers: db.offers ?? [] } }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'recepten-backup.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
