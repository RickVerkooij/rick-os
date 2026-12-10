import { withMaintenanceDefaults } from './onderhoud.mjs';
import { seed } from './gegevens.mjs';

const slot = 'garage';
const supported = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
export const maximumFile = 12 * 1024 * 1024;
const maximumBackup = 96 * 1024 * 1024;
let connection;

function open() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('rick-os-mijn-motor', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection;
}

export async function load() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite');
    const store = tx.objectStore('state');
    const request = store.get(slot);
    let result;
    request.onsuccess = () => {
      result = request.result;
      const stored = result ?? { ...seed(), revision: -1 };
      const updated = withMaintenanceDefaults(stored);
      if (updated !== result) {
        result = { ...updated, revision: stored.revision + 1 };
        store.put(result, slot);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function save(next, revision) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite');
    const store = tx.objectStore('state');
    const current = store.get(slot);
    const result = { ...next, revision: revision + 1 };
    let conflict = false;
    current.onsuccess = () => {
      if (current.result?.revision !== revision) {
        conflict = true;
        tx.abort();
      } else {
        store.put(result, slot);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(conflict ? new Error('Je garage is in een ander venster gewijzigd. De nieuwste gegevens zijn geladen.') : tx.error);
  });
}

export async function acceptFile(file, imageOnly = false) {
  if (!file?.size || file.size > maximumFile || !supported.has(file.type) || (imageOnly && !file.type.startsWith('image/'))) {
    throw new Error('Kies een JPEG, PNG, WebP of PDF van maximaal 12 MB. Voor een foto kun je geen PDF kiezen.');
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  const typeMatches = {
    'image/jpeg': bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    'image/png': bytes[0] === 137 && head.slice(1, 4) === 'PNG',
    'image/webp': head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP',
    'application/pdf': head.startsWith('%PDF-')
  };
  if (!typeMatches[file.type]) throw new Error('Het bestand komt niet overeen met het opgegeven bestandstype.');
  return file;
}

const entries = ['odometer', 'tasks', 'maintenance', 'tyres', 'recurring', 'equipment', 'costs', 'fuel', 'wishes', 'documents', 'reminders'];
const isText = value => typeof value === 'string';
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isNumber = (value, min = 0) => Number.isFinite(value) && value >= min && value <= 1e9;
const optionalNumber = value => value == null || isNumber(value);
const isDate = value => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const optionalDate = value => value == null || value === '' || isDate(value);
const textFields = (row, fields) => fields.every(key => row[key] == null || isText(row[key]));
const quantities = (row, fields) => fields.every(key => optionalNumber(row[key]));

function validate(data) {
  if (!record(data) || data.version !== 1 || !record(data.bike) || !record(data.settings) ||
      !isText(data.bike.model) || !textFields(data.bike, ['type','license','color','shed','photo','fuel','purchaseFrom']) ||
      !quantities(data.bike, ['purchasePrice', 'purchaseKm', 'year']) || !optionalDate(data.bike.purchaseDate) ||
      !optionalDate(data.settings.winterStart) || !quantities(data.settings, ['budget','residual']) || !record(data.settings.checks)) return false;
  const valid = {
    odometer: row => isDate(row.date) && isNumber(row.km),
    tasks: row => isText(row.name) && textFields(row, ['why']) && quantities(row, ['days','km']),
    maintenance: row => isDate(row.date) && quantities(row, ['km','amount']) &&
      Array.isArray(row.tasks) && row.tasks.every(isText) && typeof row.confirmed === 'boolean' &&
      textFields(row, ['title','category','provider','performed','products','notes']),
    tyres: row => ['Voor','Achter'].includes(row.position) && typeof row.active === 'boolean' &&
      textFields(row, ['model','size','service','dot']) && optionalDate(row.date) && optionalDate(row.made) &&
      quantities(row, ['km','price','fitting']) && Array.isArray(row.measurements) &&
      row.measurements.every(item => record(item) && isText(item.id) && isDate(item.date) && quantities(item,['km','profile','pressure'])),
    recurring: row => isText(row.title) && isText(row.group) && isNumber(row.amount) &&
      ['maand','kwartaal','jaar'].includes(row.frequency) && optionalDate(row.start) && optionalDate(row.end) &&
      textFields(row,['category','coverage']),
    equipment: row => isText(row.title) && textFields(row,['kind','source','condition','notes','photo']) &&
      optionalDate(row.date) && quantities(row,['amount','warranty']),
    costs: row => isText(row.title) && isNumber(row.amount) && isDate(row.date) &&
      typeof row.paid === 'boolean' && textFields(row,['category','type','notes']),
    fuel: row => isDate(row.date) && isNumber(row.km) && isNumber(row.amount) && isNumber(row.litres, .01) &&
      typeof row.full === 'boolean' && textFields(row,['fuel','station']),
    wishes: row => isText(row.title) && textFields(row,['kind','url','priority','notes','fit','photo']) &&
      quantities(row,['amount','limit']) && (row.bought == null || typeof row.bought === 'boolean'),
    documents: row => isText(row.name) && isText(row.blob) && textFields(row,['kind','linked','date','target','title']),
    reminders: row => isText(row.title) && isDate(row.date) && quantities(row,['repeat']) && textFields(row,['notes'])
  };
  return entries.every(key => Array.isArray(data[key]) &&
    data[key].length <= 50_000 &&
    data[key].every(row => record(row) && isText(row.id) && valid[key](row)) &&
    new Set(data[key].map(row => row.id)).size === data[key].length);
}

function asDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function exportBackup(state) {
  const documents = [];
  for (const { blob, ...fields } of state.documents) documents.push({ ...fields, blob: await asDataURL(blob) });
  return new Blob([JSON.stringify({ format: 'mijn-motor', version: 1, data: { ...state, documents } })], {
    type: 'application/json'
  });
}

export async function importBackup(file) {
  if (file.size > maximumBackup) throw new Error('Dit back-upbestand is groter dan 96 MB.');
  const backup = JSON.parse(await file.text());
  if (backup?.format !== 'mijn-motor' || backup.version !== 1 || !validate(backup.data)) {
    throw new Error('Dit bestand is geen geldige Mijn Motor-back-up.');
  }
  const documents = [];
  for (const { blob, ...fields } of backup.data.documents) {
    const match = /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(blob);
    if (!match || match[2].length > maximumFile * 4 / 3 + 4) throw new Error('Een bijlage in de back-up is ongeldig.');
    const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
    const file = new Blob([bytes], { type: match[1] });
    await acceptFile(file);
    documents.push({ ...fields, blob: file });
  }
  return withMaintenanceDefaults({ ...backup.data, documents });
}
