import { groupTasks } from './onderhoud.mjs';
import { categories } from './gegevens.mjs';
import { acceptFile, exportBackup, importBackup, load, save } from './opslag.mjs';
import { dotDate, mileage, plusDays, today } from './rekenen.mjs';
import { button, cash, date, documents, equipment, esc, fuel, garage, costs, maintenance, more,
  navigation, odometer, printView, reminders, technical, tyres, wishes } from './schermen.mjs';

const $ = id => document.getElementById(id);
const newId = () => crypto.randomUUID();
const currentDate = today();
const views = { garage, maintenance, costs, wishes, more };
const subviews = { tyres, fuel, documents, equipment, technical, reminders, odometer };
const cache = new Map();
let state;
let tab = 'garage';
let sub = '';
let search = '';
let historyFilter = '';
let editing;
let busy = false;
let statusTimer;
const costFilter = { period: 'maand', year: currentDate.slice(0,4) };

function photo(id) {
  const blob = state.documents.find(row => row.id === id)?.blob;
  if (!blob?.type.startsWith('image/')) return '';
  const previous = cache.get(id);
  if (previous?.blob === blob) return previous.url;
  if (previous) URL.revokeObjectURL(previous.url);
  const url = URL.createObjectURL(blob);
  cache.set(id, { blob, url });
  return url;
}

function render() {
  document.documentElement.dataset.theme = state.settings.theme === 'light' ? 'light' : 'dark';
  $('subtitle').textContent = state.bike.model;
  $('nav').innerHTML = navigation(tab);
  if (sub) {
    const view = subviews[sub];
    $('view').innerHTML = button('← Meer', 'tab', 'more', 'class="text-button back"') +
      (sub === 'technical' ? view(search) : view(state, photo));
  } else {
    $('view').innerHTML = tab === 'costs' ? costs(state,costFilter) :
      tab === 'maintenance' ? maintenance(state,search,historyFilter) : views[tab](state,photo);
  }
  $('view').setAttribute('aria-busy','false');
}

function signal(message) {
  $('status').textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 4500);
}

async function commit(change, message = 'Opgeslagen.') {
  if (busy) return false;
  busy = true;
  try {
    const next = structuredClone(state);
    await change(next);
    state = await save(next,state.revision);
    for (const [id, value] of cache) {
      if (!state.documents.some(doc => doc.id === id)) {
        URL.revokeObjectURL(value.url);
        cache.delete(id);
      }
    }
    render();
    signal(message);
    return true;
  } catch (error) {
    if (error?.name === 'AbortError' || error?.message?.includes('ander venster')) {
      state = await load();
      render();
    }
    signal(error.message || 'Opslaan niet gelukt. Controleer de beschikbare opslag.');
    return false;
  } finally {
    busy = false;
  }
}

function appendOrEdit(data, key, row) {
  const index = data[key].findIndex(item => item.id === row.id);
  if (index >= 0) data[key][index] = row;
  else data[key].push(row);
}

const field = (name,label,value='',type='text',attrs='') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const text = (name,label,value,required=false) => field(name,label,value,'text',`maxlength="180" ${required ? 'required' : ''}`);
const numeric = (name,label,value,{min=0,max=999999,step='1',required=false}={}) =>
  field(name,label,value,'number',`min="${min}" max="${max}" step="${step}" ${required ? 'required' : ''}`);
const price = (name,label,value,required=false) => numeric(name,label,value,{step:'.01',required});
const day = (name,label,value,required=false) => field(name,label,value,'date',required ? 'required' : '');
const textarea = (name,label,value) => `<label>${label}<textarea name="${name}" rows="3" maxlength="4000">${esc(value)}</textarea></label>`;
const choice = (name,label,value,options) => `<label>${label}<select name="${name}">${options.map(option => {
  const [id,title] = Array.isArray(option) ? option : [option,option];
  return `<option value="${esc(id)}" ${String(id) === String(value ?? '') ? 'selected' : ''}>${esc(title)}</option>`;
}).join('')}</select></label>`;
const check = (name,label,value) => `<label class="check"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}> ${label}</label>`;
const file = (name,label,accept,required=false) => `<label>${label}<input type="file" name="${name}" accept="${accept}" ${required ? 'required' : ''}></label>`;
const images = 'image/jpeg,image/png,image/webp';
const imageField = (label='Eigen foto') => file('photo',label,images);
const documentField = (label='Foto of PDF') => file('attachment',label,images + ',application/pdf');
const wrapFields = (...fields) => `<div class="fields">${fields.join('')}</div>`;
const kinds = ['Accessoire','Motorkleding','Onderdeel','Onderhoudsproduct','Gereedschap','Overig'];
const expenseTypes = ['Variabel','Vast','Incidenteel'];
const defaults = () => ({ date: today(), km: mileage(state)?.km ?? null });
const labels = {
  bike: 'Motorgegevens', odometer: 'Kilometerstand', maintenance: 'Onderhoud', tasks: 'Onderhoudstaak en interval',
  tyres: 'Band', measure: 'Bandenmeting', costs: 'Kostenpost', recurring: 'Terugkerend tarief',
  budget: 'Budget en restwaarde', fuel: 'Tankbeurt', wishes: 'Wishlistproduct', equipment: 'Inventarisproduct',
  documents: 'Document', reminders: 'Herinnering', print: 'Verkoopoverzicht'
};
const templates = {
  bike: row => wrapFields(text('model','Model',row.model,true),text('type','Uitvoering',row.type),
    numeric('year','Bouwjaar',row.year,{min:1900,max:2100}),text('license','Rijbewijs',row.license),
    text('fuel','Brandstof',row.fuel),text('color','Kleurstelling',row.color),text('shed','Stalling',row.shed),
    text('purchaseFrom','Gekocht via',row.purchaseFrom),day('purchaseDate','Aankoopdatum',row.purchaseDate),
    price('purchasePrice','Aankoopprijs (€)',row.purchasePrice),numeric('purchaseKm','Kilometerstand bij aankoop',row.purchaseKm)) + imageField(),
  odometer: row => wrapFields(day('date','Datum',row.date,true),numeric('km','Kilometerstand (km)',row.km,{required:true})),
  maintenance: row => {
    const selected = row.tasks || [];
    return (`<p class="quiet">${row.id === 'offerte-beurt' ? 'Gegevens uit je offerte. Corrigeer waar nodig en vink bevestigen aan zodra het onderhoud en bedrag vaststaan.' : 'Kies een of meer werkzaamheden.'}</p>` +
      wrapFields(day('date','Datum',row.date,true),numeric('km','Kilometerstand (km)',row.km),text('title','Naam onderhoud',row.title),
        choice('category','Kostencategorie',row.category || 'Onderhoud',['Onderhoud','Banden','Reparaties']),price('amount','Totaal (€ incl. btw)',row.amount),
        choice('performed','Uitgevoerd door',row.performed,['Zelf','Garage']),text('provider','Naam garage',row.provider)) +
      `<fieldset class="task-list"><legend>Werkzaamheden</legend>${groupTasks(state.tasks).map(([category, tasks]) => `<details ${tasks.some(task => selected.includes(task.id)) ? 'open' : ''}><summary>${category}</summary>${tasks.map(task => `<label class="check"><input type="checkbox" name="task" value="${esc(task.id)}" ${selected.includes(task.id) ? 'checked' : ''}> ${esc(task.name)}</label>`).join('')}</details>`).join('')}</fieldset>` +
      textarea('products','Onderdelen en producten',row.products) + textarea('notes','Opmerkingen',row.notes) + documentField('Onderhoudsfoto of factuur') +
      check('confirmed','Bevestigd uitgevoerd en kosten gecontroleerd', row.confirmed ?? true));
  },
  tasks: row => text('name','Taaknaam',row.name,true) + wrapFields(numeric('km','Interval in kilometers',row.km,{min:1}),
    numeric('days','Interval in dagen',row.days,{min:1})) + textarea('why','Waarom of eigen instructie',row.why) +
    '<p class="quiet">Laat een veld leeg als je voor die eenheid geen eigen termijn wilt instellen.</p>',
  tyres: row => wrapFields(choice('position','Plaats',row.position,['Voor','Achter']),text('model','Merk en model',row.model,true),
    text('size','Maat',row.size),text('dot','Volledige DOT-code',row.dot),day('made','Productiedatum',row.made),
    day('date','Montagedatum',row.date),numeric('km','Kilometerstand bij montage',row.km),
    price('price','Aanschaf excl. montage (€)',row.price),price('fitting','Montage (€)',row.fitting)) +
    (row.service ? '<p class="quiet">Datum en kilometerstand volgen het gekoppelde onderhoud. Bewerk dat record om beide te corrigeren.</p>' : '') +
    check('active','Gemonteerd',row.active ?? true) +
    (!row.service ? check('bill','Band en montage als betaalde kosten opnemen',row.bill) : ''),
  measure: row => wrapFields(day('date','Datum',row.date,true),numeric('km','Kilometerstand',row.km),
    numeric('profile','Profieldiepte (mm)',row.profile,{step:'.1',max:50}),
    numeric('pressure','Koude bandenspanning (bar)',row.pressure,{step:'.01',max:10})),
  costs: row => text('title','Omschrijving',row.title,true) +
    wrapFields(day('date','Datum',row.date,true),price('amount','Bedrag (€)',row.amount,true),
      choice('category','Categorie',row.category || 'Overige kosten',categories),
      choice('type','Type',row.type || 'Variabel',expenseTypes)) +
    textarea('notes','Opmerkingen',row.notes) + documentField('Foto of factuur') + check('paid','Betaald',row.paid ?? true),
  recurring: row => text('title','Omschrijving',row.title,true) +
    wrapFields(choice('category','Categorie',row.category || 'Verzekering',categories),price('amount','Bedrag per periode (€)',row.amount,true),
      choice('frequency','Betaalfrequentie',row.frequency,['maand','kwartaal','jaar']),
      day('start','Ingangsdatum',row.start,Boolean(editing.rate)),day('end','Uiterste datum',row.end)) +
    text('coverage','Verzekeringsdekking (optioneel)',row.coverage),
  budget: row => wrapFields(price('budget','Budget (€)',row.budget),choice('budgetPeriod','Budgetperiode',row.budgetPeriod,['maand','jaar']),
    price('residual','Geschatte restwaarde (€)',row.residual)),
  fuel: row => wrapFields(day('date','Datum',row.date,true),numeric('km','Kilometerstand (km)',row.km,{required:true}),
    numeric('litres','Getankte liters',row.litres,{min:.01,max:200,step:'.01',required:true}),
    price('amount','Totaalprijs (€)',row.amount),numeric('unit','Of prijs per liter (€)',row.unit,{step:'.001',max:20}),
    choice('fuel','Brandstoftype',row.fuel,['E10','E5','Anders']),text('station','Tankstation (optioneel)',row.station)) +
    check('full','Tank volledig gevuld',row.full ?? true),
  wishes: row => text('title','Productnaam',row.title,true) +
    wrapFields(choice('kind','Categorie',row.kind,kinds),field('url','Webshoplink',row.url,'url'),text('shop','Webshop',row.shop),
      price('amount','Prijs (€)',row.amount),price('limit','Maximumprijs (€)',row.limit),choice('priority','Prioriteit',row.priority,['Normaal','Hoog','Laag']),
      text('fit','Past op de CB500F?',row.fit)) + textarea('notes','Productomschrijving en opmerkingen',row.notes) + imageField('Productfoto'),
  equipment: row => text('title','Productnaam',row.title,true) + wrapFields(choice('kind','Categorie',row.kind,kinds),
    day('date','Aankoopdatum',row.date),price('amount','Aankoopprijs (€)',row.amount),text('condition','Staat',row.condition),
    numeric('warranty','Garantie (maanden)',row.warranty)) + textarea('notes','Opmerkingen',row.notes) + imageField('Productfoto'),
  documents: row => text('title','Titel',row.title) + choice('kind','Type',row.kind,
    ['Factuur','Offerte','Aankoopbewijs','Verzekering','Handleiding','Onderhoudsfoto','Schadefoto','Motorfoto','Overig']) +
    choice('link','Koppelen aan',row.linked ? `${row.target}:${row.linked}` : '', [
      ['', 'Geen koppeling'], ...state.maintenance.map(row => [`maintenance:${row.id}`,row.title || 'Onderhoud']),
      ...state.costs.map(row => [`costs:${row.id}`,row.title])
    ]) + file('attachment',row.id ? 'Bestand vervangen' : 'Kies bestand',images + ',application/pdf',!row.id),
  reminders: row => text('title','Omschrijving',row.title,true) +
    wrapFields(day('date','Eerstvolgende datum',row.date,true),numeric('repeat','Herhalen na dagen',row.repeat,{min:1,max:3650})) +
    textarea('notes','Opmerkingen',row.notes),
  print: () => '<p>Je maakt een overzicht om te printen of als PDF te bewaren. Bekijk het overzicht vóór je het deelt.</p>' +
    check('financial','Bedragen van onderhoud en banden opnemen',false)
};

function openForm(key,id,options={}) {
  const dated = ['odometer', 'maintenance', 'tyres', 'measure', 'fuel', 'costs', 'reminders'];
  const row = key === 'bike' ? state.bike : key === 'budget' ? state.settings :
    options.row || state[key]?.find(item => item.id === id) || (dated.includes(key) ? defaults() : {});
  editing = { key,id,row,...options };
  $('modal').innerHTML = `<div class="section-head"><h2>${labels[key]}</h2>${button('Sluiten','close')}</div>
    <form id="form">${templates[key](row)}<p id="form-error" role="alert"></p>
    <button class="primary" type="submit">${key === 'print' ? 'Afdrukweergave openen' : 'Opslaan'}</button></form>`;
  if (!$('modal').open) $('modal').showModal();
}

function values(form) {
  const data = new FormData(form);
  return {
    text: name => String(data.get(name) || '').trim(),
    num: name => data.get(name) === '' || !data.has(name) ? null : Number(data.get(name)),
    check: name => data.has(name),
    many: name => data.getAll(name),
    getFile: name => { const candidate = data.get(name); return candidate?.size ? candidate : null; }
  };
}

function addAttachment(next,file,fields={}) {
  const id = newId();
  next.documents.push({ id, name: file.name, blob: file, ...fields });
  return id;
}

const dataFields = {
  bike: { text:['model','type','license','fuel','color','shed','purchaseFrom','purchaseDate'], num:['year','purchasePrice','purchaseKm'] },
  odometer: { text:['date'], num:['km'] },
  maintenance: { text:['date','title','category','performed','provider','products','notes'], num:['km','amount'], check:['confirmed'] },
  tasks: { text:['name','why'], num:['days','km'] },
  tyres: { text:['position','model','size','dot','made','date'], num:['km','price','fitting'], check:['active','bill'] },
  measure: { text:['date'], num:['km','profile','pressure'] },
  costs: { text:['title','date','category','type','notes'], num:['amount'], check:['paid'] },
  recurring: { text:['title','category','frequency','start','end','coverage'], num:['amount'] },
  budget: { text:['budgetPeriod'], num:['budget','residual'] },
  fuel: { text:['date','fuel','station'], num:['km','litres','amount'], check:['full'] },
  wishes: { text:['title','kind','url','shop','priority','fit','notes'], num:['amount','limit'] },
  equipment: { text:['title','kind','date','condition','notes'], num:['amount','warranty'] },
  documents: { text:['title','kind'] },
  reminders: { text:['title','date','notes'], num:['repeat'] }
};

async function submit(form) {
  if (busy) return;
  const { key,id,row,tyre,rate,buy } = editing;
  const read = values(form);
  const error = $('form-error');
  if (key === 'print') {
    $('print').innerHTML = printView(state,read.check('financial'));
    $('modal').close();
    window.print();
    return;
  }
  const fields = dataFields[key];
  const nextRow = { ...row, id: id || newId() };
  try {
    for (const type of ['text','num','check']) for (const name of fields[type] || []) nextRow[name] = read[type](name);
    if (['bike','budget','documents'].includes(key)) delete nextRow.km;
    const image = read.getFile('photo');
    const attachment = read.getFile('attachment');
    if (image) await acceptFile(image,true);
    if (attachment) await acceptFile(attachment);
    if (key === 'maintenance') {
      nextRow.tasks = read.many('task');
      if (!nextRow.tasks.length) throw new Error('Kies minstens één werkzaamheid.');
    }
    if (key === 'tyres' && !nextRow.service && (nextRow.date !== row.date || nextRow.km !== row.km)) nextRow.provisional = false;
    if (key === 'tyres' && nextRow.dot && !nextRow.made) nextRow.made = dotDate(nextRow.dot.trim().slice(-4)) || '';
    if (key === 'measure' && nextRow.profile === null && nextRow.pressure === null) throw new Error('Vul de spanning of profieldiepte in.');
    if (key === 'fuel') {
      const unit = read.num('unit');
      if (nextRow.amount === null && unit !== null) nextRow.amount = Math.round(unit * nextRow.litres * 100) / 100;
      if (nextRow.amount === null) throw new Error('Vul de totaalprijs of prijs per liter in.');
      if (state.fuel.some(entry => entry.id !== id && entry.km === nextRow.km && entry.date === nextRow.date)) {
        throw new Error('Er staat al een tankbeurt op deze datum en kilometerstand.');
      }
    }
    if (key === 'recurring' && nextRow.end && nextRow.start && nextRow.end < nextRow.start) throw new Error('Kies een einddatum na de ingangsdatum.');
    if (key === 'wishes' && nextRow.url) {
      const url = new URL(nextRow.url);
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password) throw new Error('Gebruik een gewone http- of https-webshoplink.');
      if (!nextRow.shop) nextRow.shop = url.hostname.replace(/^www\./,'');
    }
    if (key === 'documents' && !attachment && !id) throw new Error('Kies een bestand.');
    if (key === 'tasks' && (nextRow.km !== row.km || nextRow.days !== row.days)) nextRow.intervalSource = 'eigen';
    if (key === 'reminders') nextRow.done = false;

    const success = await commit(next => {
      if (image) nextRow.photo = addAttachment(next,image,{ kind: 'Foto', date: today() });
      if (key === 'bike') {
        delete nextRow.id;
        delete nextRow.date;
        next.bike = nextRow;
      } else if (key === 'budget') {
        next.settings = { ...next.settings, ...Object.fromEntries(['budget','budgetPeriod','residual'].map(name => [name,nextRow[name]])) };
      } else if (key === 'measure') {
        const parent = next.tyres.find(item => item.id === tyre);
        if (!parent) throw new Error('De band is niet langer aanwezig.');
        const index = parent.measurements.findIndex(item => item.id === nextRow.id);
        if (index < 0) parent.measurements.push(nextRow);
        else parent.measurements[index] = nextRow;
      } else if (key === 'documents') {
        const [target,linked] = read.text('link').split(':');
        appendOrEdit(next,key,{ ...nextRow, target: target || '', linked: linked || '',
          name: attachment?.name || row.name, blob: attachment || row.blob });
      } else {
        if (key === 'tyres') {
          nextRow.measurements = row.measurements || [];
          if (nextRow.active) {
            for (const old of next.tyres) {
              if (old.active && old.id !== nextRow.id && old.position === nextRow.position) {
                old.active = false;
                old.removedDate = nextRow.date;
                old.removedKm = nextRow.km;
              }
            }
            delete nextRow.removedDate;
            delete nextRow.removedKm;
          } else if (row.active) {
            nextRow.removedDate = today();
            nextRow.removedKm = mileage(state)?.km ?? null;
          }
        }
        if (key === 'recurring') {
          nextRow.group = rate?.group || row.group || newId();
          if (rate) {
            if (rate.start && nextRow.start <= rate.start) throw new Error('Kies een ingangsdatum na het vorige tarief.');
            const previous = next.recurring.find(item => item.id === rate.id);
            previous.end = plusDays(nextRow.start,-1);
          }
        }
        if (attachment) addAttachment(next,attachment,{ kind:'Bijlage', target:key, linked:nextRow.id, date:today() });
        if (buy) {
          const wish = next.wishes.find(item => item.id === buy);
          if (!wish || wish.bought) throw new Error('Dit product is al verwerkt.');
          wish.bought = true;
          next.equipment.push({ id: newId(), title: wish.title, kind: wish.kind || 'Accessoire',
            date: nextRow.date, amount: nextRow.amount, photo: wish.photo, notes: wish.notes });
        }
        appendOrEdit(next,key,nextRow);
      }
    });
    if (success) $('modal').close();
  } catch (problem) {
    error.textContent = problem.message;
  }
}

function download(blob,name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),60_000);
}

const icsText = value => String(value).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
function calendar(row) {
  const next = row.done && row.repeat ? plusDays(row.date,row.repeat) : row.date;
  const start = next.replaceAll('-','');
  const end = plusDays(next,1).replaceAll('-','');
  const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g,'');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rick OS//Mijn Motor//NL','BEGIN:VEVENT',
    `UID:${icsText(row.id)}@mijn-motor.local`,`DTSTAMP:${timestamp}`,`DTSTART;VALUE=DATE:${start}`,`DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${icsText(row.title)}`];
  if (row.repeat) lines.push(`RRULE:FREQ=DAILY;INTERVAL=${row.repeat}`);
  lines.push('BEGIN:VALARM','TRIGGER:-PT15H','ACTION:DISPLAY','DESCRIPTION:Motorherinnering','END:VALARM','END:VEVENT','END:VCALENDAR','');
  download(new Blob([lines.join('\r\n')], {type:'text/calendar'}),'mijn-motor-herinnering.ics');
}

function navigate(key,page='') {
  tab = key;
  sub = page;
  search = '';
  render();
  window.scrollTo(0,0);
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || !state) return;
  const { action,id } = target.dataset;
  const [key,recordId] = (id || '').split(':');
  switch(action) {
    case 'tab': navigate(id); break;
    case 'sub': navigate('more',id); break;
    case 'close': $('modal').close(); break;
    case 'edit':
      if (key === 'measure') openForm(key,'',{tyre:recordId,row:defaults()});
      else openForm(key,recordId);
      break;
    case 'winter-storage':
      void commit(next => { next.settings.winterStart = next.settings.winterStart ? '' : today(); },
        state.settings.winterStart ? 'Winterstalling beëindigd.' : 'Winterstalling gestart.');
      break;
    case 'log-task': {
      const task = state.tasks.find(item => item.id === id);
      if (task) openForm('maintenance', '', { row: { ...defaults(), title: task.name, tasks: [id] } });
      break;
    }
    case 'quick': {
      const task = state.tasks.find(item => item.id === id);
      if (!task) break;
      void commit(next => next.maintenance.push({ id:newId(), ...defaults(), title:task.name, tasks:[id],
        amount:null, category:'Onderhoud', confirmed:true, performed:'Zelf' }),task.name + ' geregistreerd.');
      break;
    }
    case 'hide-start': void commit(next => { next.settings.hideStart = !next.settings.hideStart; }); break;
    case 'theme': void commit(next => { next.settings.theme = next.settings.theme === 'light' ? 'dark' : 'light'; }); break;
    case 'remove':
      if (window.confirm('Deze registratie verwijderen?')) void commit(next => {
        if (key === 'maintenance') {
          const parent = next.maintenance.find(row => row.id === recordId);
          for (const tyre of next.tyres.filter(row => row.service === recordId)) {
            tyre.date = parent?.date || tyre.date;
            tyre.km = parent?.km ?? tyre.km;
            tyre.provisional = !parent?.confirmed;
            tyre.service = '';
          }
        }
        next[key] = next[key].filter(row => row.id !== recordId);
        if (key === 'documents') {
          if (next.bike.photo === recordId) next.bike.photo = '';
          for (const row of [...next.equipment,...next.wishes]) if (row.photo === recordId) row.photo = '';
        }
      });
      break;
    case 'measure-edit': {
      const row = state.tyres.find(item => item.id === key)?.measurements.find(item => item.id === recordId);
      if (row) openForm('measure',recordId,{tyre:key,row});
      break;
    }
    case 'measure-remove':
      if (window.confirm('Deze meting verwijderen?')) void commit(next => {
        const row = next.tyres.find(item => item.id === key);
        row.measurements = row.measurements.filter(item => item.id !== recordId);
      });
      break;
    case 'document': openForm('documents','',{row:{target:key,linked:recordId}}); break;
    case 'download': {
      const doc = state.documents.find(row => row.id === id);
      if (doc) download(doc.blob,doc.name);
      break;
    }
    case 'buy': {
      const wish = state.wishes.find(row => row.id === id);
      openForm('costs','',{buy:id,row:{date:today(),title:wish.title,amount:wish.amount,
        category:categories.includes(wish.kind) ? wish.kind : wish.kind === 'Accessoire' ? 'Accessoires' : 'Overige kosten',
        type:'Incidenteel',paid:true}});
      break;
    }
    case 'pay': {
      const plan = state.recurring.find(row => row.id === id);
      openForm('costs','',{row:{date:today(),title:plan.title,amount:plan.amount,category:plan.category,type:'Vast',paid:true}});
      break;
    }
    case 'new-rate': {
      const plan = state.recurring.find(row => row.id === id);
      openForm('recurring','',{rate:plan,row:{...plan,start:today(),end:''}});
      break;
    }
    case 'calendar': calendar(state.reminders.find(row => row.id === id)); break;
    case 'done-reminder': void commit(next => {
      const row = next.reminders.find(item => item.id === id);
      if (row.done && row.repeat) row.date = plusDays(row.date,row.repeat);
      row.done = true;
    }); break;
    case 'reset-checks': void commit(next => {
      for (const key of Object.keys(next.settings.checks)) if (key.startsWith(id + ':')) delete next.settings.checks[key];
    }); break;
    case 'export': void exportBackup(state).then(blob => download(blob,`mijn-motor-${today()}.json`)).catch(error => signal(error.message)); break;
  }
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'form') return;
  event.preventDefault();
  void submit(event.target);
});

document.addEventListener('input', event => {
  if (event.target.id !== 'search') return;
  const caret = event.target.selectionStart;
  search = event.target.value;
  render();
  $('search').focus();
  if (caret !== null) $('search').setSelectionRange(caret,caret);
});

document.addEventListener('change', async event => {
  const field = event.target;
  if (field.dataset.check) {
    await commit(next => { next.settings.checks[field.dataset.check] = field.checked; });
  } else if (field.id === 'include-purchase') {
    await commit(next => { next.settings.includePurchase = field.checked; });
  } else if (field.id === 'history-filter') {
    historyFilter = field.value;
    render();
  } else if (field.id === 'cost-period') {
    costFilter.period = field.value;
    render();
  } else if (field.id === 'cost-year') {
    costFilter.year = field.value;
    render();
  } else if (field.id === 'import' && field.files?.[0]) {
    const file = field.files[0];
    field.value = '';
    try {
      const fromBackup = await importBackup(file);
      if (window.confirm('Deze back-up vervangt je huidige garage en documenten. Doorgaan?')) {
        await commit(next => Object.assign(next,fromBackup),'Back-up geïmporteerd.');
      }
    } catch (error) {
      signal(error.message || 'Import is mislukt.');
    }
  }
});

try {
  state = await load();
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => signal('Offline installatie is niet gelukt.'));
} catch {
  $('view').setAttribute('aria-busy','false');
  $('view').textContent = 'De lokale opslag kon niet worden geopend. Open Mijn Motor in Safari met websiteopslag beschikbaar.';
}
