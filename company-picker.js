import { companyKey } from './engine.js';
import { directory } from './company-directory.js';

const byId=id=>document.getElementById(id);
const names=value=>value.split(/[,，、;；\r\n\t]+/).map(item=>item.trim()).filter(Boolean);
const historyKey='jobpilot.companyHistory';
const pageSize=40;

function relevance(token,item,query) {
  if (!query || token===query) return 0;
  if (token.startsWith(query)) return 1;
  if (item.terms.includes(query)) return 2;
  if (token.includes(query)) return 3;
  if (query.length<2) return -1;
  if (item.terms.some(term=>term.startsWith(query))) return 4;
  if (token.length>=2 && query.includes(token)) return 5;
  let offset=0;
  for (const character of query) {
    offset=token.indexOf(character,offset);
    if (offset<0) return -1;
    offset++;
  }
  return 6;
}

export function companyPicker(getJobs) {
  const root=byId('blacklist'),input=byId('companySearch'),menu=byId('companyMenu');
  const results=byId('companyResults'),picked=root.querySelector('.pickedTags');
  const batch=byId('companyNames'),custom=byId('customCompany');
  const selected=new Map(),candidates=new Map();
  const scopes=byId('companyScopes');
  let visible=[],scope='all',rendered=0;

  function remember(name,source) {
    const token=companyKey(name);
    if (!token || candidates.has(token)) return;
    candidates.set(token,{name,source,terms:directory.get(token)?.terms||[]});
  }

  function addNames(value) {
    for (const name of names(value)) {
      const token=companyKey(name);
      remember(name,'自定义');
      selected.set(token,name);
    }
  }
  function sync() {
    byId('blockCount').textContent=`已选 ${selected.size} 项`;
    picked.replaceChildren();
    for (const [token,name] of selected) {
      const remove=document.createElement('button');
      remove.type='button';
      remove.textContent=`${name} ×`;
      remove.setAttribute('aria-label',`移除 ${name}`);
      remove.onclick=()=>{selected.delete(token);refresh();};
      picked.append(remove);
    }
    for (const box of results.querySelectorAll('input')) box.checked=selected.has(box.value);
    const count=visible.filter(([token])=>selected.has(token)).length;
    byId('matchesCount').textContent=`${visible.length.toLocaleString()} 项 · 已选 ${count}`;
    byId('selectMatches').disabled=count===visible.length || visible.length>100;
    byId('selectMatches').textContent=visible.length>100?'缩小范围后全选':'全选结果';
    byId('clearMatches').disabled=!count;
  }
  function refresh() {
    if (scope==='selected') search();
    else sync();
  }
  function search() {
    const query=companyKey(input.value);
    const buckets=Array.from({length:7},()=>[]);
    for (const entry of candidates) {
      const [token,item]=entry;
      if (scope==='jobs' && item.source!=='已收集') continue;
      if (scope==='selected' && !selected.has(token)) continue;
      const rank=relevance(token,item,query);
      if (rank>=0) buckets[rank].push(entry);
    }
    visible=buckets.flat();
    for (const button of scopes.children) button.setAttribute('aria-pressed',button.dataset.scope===scope);
    results.replaceChildren();
    rendered=0;
    appendPage();
    if (!visible.length) results.textContent=scope!=='all'?'当前范围没有匹配项，试试「全部」。':'未找到匹配公司，可直接添加关键词。';
    results.scrollTop=0;
    custom.hidden=!query || candidates.has(query) || scope!=='all';
    custom.textContent=`＋ 添加排除关键词「${input.value.trim()}」`;
    sync();
  }
  function appendPage() {
    for (const [token,{name,source}] of visible.slice(rendered,rendered+pageSize)) {
      const row=document.createElement('label');
      const checkbox=document.createElement('input');
      checkbox.type='checkbox';
      checkbox.value=token;
      checkbox.onchange=()=>{
        if (checkbox.checked) selected.set(token,name);
        else selected.delete(token);
        refresh();
      };
      const badge=document.createElement('small');
      badge.textContent=source;
      const title=document.createElement('span');
      title.textContent=name;
      row.append(checkbox,title,badge);
      results.append(row);
      rendered++;
    }
    if (rendered<visible.length) {
      const more=document.createElement('button');
      more.type='button';
      more.textContent=`查看更多 · 剩余 ${visible.length-rendered} 项`;
      more.onclick=()=>{more.remove();appendPage();sync();};
      results.append(more);
    }
  }
  scopes.onclick=event=>{
    if (!event.target.dataset.scope) return;
    scope=event.target.dataset.scope;
    search();
  };
  function expand(open) {
    const opening=open && menu.hidden;
    menu.hidden=!open;
    input.setAttribute('aria-expanded',open);
    byId('toggleCompanies').textContent=open?'收起':'展开';
    if (open) {
      search();
      if (opening) menu.scrollIntoView({block:'nearest'});
    }
  }
  input.onfocus=()=>expand(true);
  input.oninput=()=>expand(true);
  input.onkeydown=event=>{
    if (event.isComposing) return;
    if (event.key==='Enter') {
      event.preventDefault();
      if (menu.hidden) expand(true);
      else if (!visible.length && !custom.hidden) custom.click();
      else results.querySelector('input')?.focus();
    }
    if (event.key==='Escape' && !menu.hidden) {event.preventDefault();expand(false);}
    if (event.key==='ArrowDown') {event.preventDefault();results.querySelector('input')?.focus();}
  };
  input.onpaste=event=>{
    const text=event.clipboardData.getData('text');
    if (names(text).length<2) return;
    event.preventDefault();
    addNames(text);
    input.value='';
    expand(true);
  };
  byId('toggleCompanies').onclick=()=>expand(menu.hidden);
  byId('selectMatches').onclick=()=>{
    for (const [token,item] of visible) selected.set(token,item.name);
    sync();
  };
  byId('clearMatches').onclick=()=>{
    for (const [token] of visible) selected.delete(token);
    refresh();
  };
  custom.onclick=()=>{addNames(input.value);input.value='';expand(true);};
  byId('locationDialog').addEventListener('click',event=>{
    if (!event.target.closest('#blacklist, [aria-controls="prefBlock"]')) expand(false);
  });
  function toggleBatch(open) {
    byId('companyBatch').hidden=!open;
    byId('batchCompanies').setAttribute('aria-expanded',open);
    if (open) {expand(false);batch.focus();byId('companyBatch').scrollIntoView({block:'nearest'});}
  }
  byId('batchCompanies').onclick=()=>toggleBatch(byId('companyBatch').hidden);
  byId('applyBatch').onclick=()=>{
    addNames(batch.value);
    batch.value='';
    toggleBatch(false);
    search();
  };
  return {
    reset(value) {
      candidates.clear();selected.clear();
      scope='all';visible=[];results.replaceChildren();
      for (const {company} of getJobs()) if (company?.trim()) remember(company.trim(),'已收集');
      try {
        const history=JSON.parse(localStorage.getItem(historyKey)||'[]');
        if (Array.isArray(history)) for (const name of history) if (typeof name==='string') remember(name.trim(),'最近添加');
      } catch {}
      for (const [token,item] of directory) if (!candidates.has(token)) candidates.set(token,item);
      input.value=batch.value='';
      addNames(value||'');
      toggleBatch(false);
      expand(false);
      sync();
    },
    read() {
      if (!byId('companyBatch').hidden) addNames(batch.value);
      const recent=[...candidates].filter(([token,item])=>!directory.has(token) && item.source!=='已收集' && (selected.has(token) || item.source==='最近添加'));
      recent.sort(([first],[second])=>Number(selected.has(second))-Number(selected.has(first)));
      try {localStorage.setItem(historyKey,JSON.stringify(recent.slice(0,50).map(([,item])=>item.name)));} catch {}
      return [...selected.values()].join('，');
    }
  };
}
