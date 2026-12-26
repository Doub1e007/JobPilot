import { catalog, matchingCities, popular } from './cities.js';
import { setupPickers } from './fields.js';

const byId = id => document.getElementById(id);
const dialog = byId('locationDialog');
const field = byId('citySearch');
const panel = byId('cityOptions');
const letters = byId('letters');
const regions = Map.groupBy(catalog, city => city.initials[0].toUpperCase());
let draft;

function load() {
  return JSON.parse(localStorage.getItem('preferences') || 'null') || {cities:[], remote:false};
}

export let preferences = load();

function citiesMarkup(names, selected = false) {
  return names.map(name => `<button data-city="${name}" aria-pressed="${draft.has(name)}">${name}${selected ? ' ×' : ''}</button>`).join('');
}

function refreshSelection() {
  byId('nationwide').setAttribute('aria-pressed', !draft.size);
  byId('picked').innerHTML = citiesMarkup([...draft], true);
  for (const button of panel.querySelectorAll('[data-city]')) {
    button.setAttribute('aria-pressed', draft.has(button.dataset.city));
  }
}

function browse() {
  letters.hidden = Boolean(field.value.trim());
  if (letters.hidden) {
    const result = matchingCities(field.value).map(city => city.name);
    panel.innerHTML = result.length ? `<div class="cityButtons">${citiesMarkup(result)}</div>` : '<p>未找到城市，请尝试其他名称或拼音。</p>';
  } else {
    panel.innerHTML = `<section id="hot"><b>热门</b><div class="cityButtons">${citiesMarkup(popular)}</div></section>` +
      [...regions].map(([letter,items]) => `<section id="city-${letter}"><b>${letter}</b><div class="cityButtons">${citiesMarkup(items.map(city => city.name))}</div></section>`).join('');
  }
  panel.scrollTop = 0;
}

export function initPreferences(update,getJobs) {
  const pickers=setupPickers(getJobs);
  byId('exclude').innerHTML = ['外包','驻场','派遣','大小周','出差'].map(value => `<label class="tick"><input type="checkbox" value="${value}">${value}</label>`).join('');
  const options = document.createElement('datalist');
  options.id = 'jobCities';
  options.innerHTML = ['远程',...catalog.map(city => city.name)].map(name => `<option value="${name}"></option>`).join('');
  document.body.append(options);
  const jobLocation = byId('jobForm').elements.city;
  jobLocation.setAttribute('list',options.id);
  jobLocation.placeholder = '选择城市或远程';
  letters.innerHTML = '<button data-target="hot">热门</button>' + [...regions.keys()].map(letter => `<button data-target="city-${letter}">${letter}</button>`).join('');
  letters.onclick = event => {
    const target = event.target.dataset.target;
    if (target) panel.scrollTop = byId(target).offsetTop;
  };
  field.oninput = browse;
  dialog.onclick = event => {
    const name = event.target.dataset.city;
    if (!name) return;
    if (draft.has(name)) draft.delete(name);
    else draft.add(name);
    refreshSelection();
  };
  byId('nationwide').onclick = () => { draft.clear(); refreshSelection(); };
  const sections=byId('prefSections');
  function selectSection(id) {
    for (const button of sections.children) {
      const panel=byId(button.getAttribute('aria-controls'));
      panel.hidden=panel.id!==id;
      button.setAttribute('aria-pressed',!panel.hidden);
    }
    dialog.querySelector('.prefBody').scrollTop=0;
    if (id==='prefBlock') {
      if (matchMedia('(pointer:fine)').matches) byId('companySearch').focus();
      else if (byId('companyMenu').hidden) byId('toggleCompanies').click();
    }
  }
  sections.onclick=event=>{
    const id=event.target.getAttribute('aria-controls');
    if (id) selectSection(id);
  };
  byId('preferences').onclick = () => openPreferences();
  function openPreferences(section='prefBasics') {
    draft = new Set(preferences.cities);
    byId('identity').value=preferences.identity||'';
    byId('graduation').value=preferences.graduation||'';
    byId('remote').checked = preferences.remote;
    pickers.open(preferences);
    byId('strictRole').checked = !!preferences.strictRole;
    for (const input of byId('exclude').querySelectorAll('input')) input.checked = preferences.exclude?.includes(input.value) || false;
    field.value = '';
    browse(); refreshSelection();
    dialog.showModal();
    selectSection(section);
    dialog.scrollTop = 0;
  }
  byId('saveLocation').onclick = () => {
    if (!byId('graduation').validity.valid) {selectSection('prefRoles');byId('graduation').reportValidity();return;}
    if (byId('salaryHint').classList.contains('invalid') || !byId('minimum').validity.valid || !byId('ideal').validity.valid) {
      selectSection('prefBasics');
      byId('salaryHint').scrollIntoView({block:'nearest'});
      if (byId('salaryHint').classList.contains('invalid')) return;
    }
    const values=pickers.read();
    if (!values) return;
    preferences = {cities:[...draft], remote:byId('remote').checked, strictRole:byId('strictRole').checked,
      identity:byId('identity').value,graduation:byId('graduation').value,
      exclude:[...byId('exclude').querySelectorAll(':checked')].map(input => input.value)};
    Object.assign(preferences,values);
    localStorage.setItem('preferences', JSON.stringify(preferences));
    dialog.close(); update(true);
  };
  window.addEventListener('storage', event => {
    if (event.key !== 'preferences') return;
    preferences = load(); update();
  });
  return openPreferences;
}
