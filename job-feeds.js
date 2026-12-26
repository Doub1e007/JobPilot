import {catalog} from './cities.js';
import {sources} from './job-sources.js';

const cache=new Map();
const directories=new Map();

async function directory(market) {
  const cached=directories.get(market);
  if (cached?.expires>Date.now()) return cached.promise;
  const promise=read(`https://www.cninfo.com.cn/new/data/${market}_stock.json`,AbortSignal.timeout(20000)).then(({stockList})=>{
    const rows=stockList.filter(row=>/^\d{5,6}$/.test(row.code) && /^[a-zA-Z0-9]+$/.test(row.orgId) && typeof row.zwjc==='string');
    if (!rows.length) throw Error();
    return {at:Date.now(),rows:rows.map(row=>({name:row.zwjc,market:row.category,code:row.code,org:row.orgId}))};
  }).catch(()=>{directories.delete(market);return {error:true,rows:[]};});
  directories.set(market,{promise,expires:Date.now()+6*3600000});
  return promise;
}

export async function companyDirectory() {
  const markets=await Promise.all(['szse','hke'].map(directory));
  return {rows:markets.flatMap(item=>item.rows),partial:markets.some(item=>item.error),at:Math.min(...markets.map(item=>item.at||Infinity))};
}
const cities=new Map(catalog.flatMap(({name,pinyin})=>[[name,name],[pinyin,name]]));
cities.set('hong kong','香港');
const tech=/engineer|developer|programmer|devops|data scientist|data analyst|researcher|architect|technical support|software|security|\bSRE\b|\bQA\b|工程师|开发|研发|算法|测试|运维|数据分析/i;

function location(text) {
  if (/^(?:china[ ,\-]+remote|remote(?:[ ,\-]+china)?|远程办公|远程)$/i.test(text.trim())) return '远程';
  const tokens=text.toLowerCase().replaceAll("'",'').split(/[,;，、；/()（）|]+| - /);
  return [...new Set(tokens.map(part=>cities.get(part.trim().replace(/市$/,''))).filter(Boolean))].join('、');
}

function plain(value) {
  return String(value||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/<\/?(?:br|p|li|h[1-6]|div)\b[^>]*>/gi,'\n').replace(/<[^>]{1,1000}>/g,'')
    .replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&#(\d{1,6});/g,(_,code)=>String.fromCodePoint(Number(code)))
    .replace(/\r/g,'').replace(/\n\s*\n/g,'\n').trim();
}

async function read(url,signal,html=false) {
  const response=await fetch(url,{signal,redirect:'error',headers:{Accept:html?'text/html':'application/json'}});
  if (!response.ok) throw Error('来源返回 '+response.status);
  const chunks=[];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if (size>16000000) throw Error('数据量异常');
    chunks.push(chunk);
  }
  const text=Buffer.concat(chunks).toString();
  return html?text:JSON.parse(text);
}

async function listings(campus,signal) {
  const page=campus?'https://www.zhipin.com/xiaoyuan/wh/':'https://www.liepin.com/zpjavafwdzc/';
  const html=await read(page,signal,true);
  const cards=html.split(campus?'class="job-card"':'data-nick="job-detail-job-info"').slice(1);
  const items=[];
  for (const card of cards) {
    const path=card.match(campus?/href="(\/job_detail\/([\w~-]+)\.html)"/:/href="https:\/\/www\.liepin\.com(\/(?:job|a)\/(\d+)\.shtml)"/);
    if (!path) continue;
    const field=pattern=>plain(card.match(pattern)?.[1]);
    const title=field(campus?/class="title-text"[^>]*>([^<]+)/:/class="job-title-box"[^>]*>\s*<div[^>]*>([^<]+)/);
    const company=field(campus?/class="com-name"[^>]*>([^<]+)/:/class="job-company-info-box"[\s\S]*?<img[^>]*alt="([^"]+)"/);
    const city=location(field(campus?/class="job-text"[^>]*>\s*<span[^>]*>([^<]+)/:/class="job-dq-box"[\s\S]*?class="ellipsis-1"[^>]*>([^<]+)/).split('-')[0]);
    const pay=field(campus?/class="salary"[^>]*>([^<]+)/:/class="job-salary"[^>]*>([^<]+)/);
    const labels=card.match(campus?/class="job-text"[^>]*>([\s\S]*?)<\/p>/:/class="job-labels-box"[^>]*>([\s\S]*?)<\/div>/)?.[1]||'';
    const titledCity=location(title.split(/[-·【】()（）]/).join('、'));
    const warning=titledCity && !titledCity.split('、').includes(city)?`标题地点 ${titledCity} 与列表地点 ${city} 不一致，请核实`:'';
    const jd=[title,...Array.from(labels.matchAll(/<span[^>]*>([^<]+)<\/span>/g),match=>plain(match[1])),warning].filter(Boolean).join('，');
    if (company && title && city) items.push({id:path[2],company,title,city,pay,jd,summary:true,url:new URL(path[1],page).href});
  }
  if (!items.length) throw Error('公开列表不可用');
  return {items,limited:true};
}

async function tencent(signal) {
  const items=[];
  let total=0;
  for (let page=1;page<=10;page++) {
    const url=`https://careers.tencent.com/tencentcareer/api/post/Query?pageIndex=${page}&pageSize=100&language=zh-cn&area=cn&parentCategoryId=40001`;
    const {Code,Data}=await read(url,signal);
    if (Code!==200 || !Number.isInteger(Data?.Count) || (Data.Count && !Array.isArray(Data.Posts))) throw Error('数据格式变化');
    total=Data.Count;
    for (const post of Data.Posts||[]) {
      if (post.IsValid===false || post.CountryName!=='中国' || !/^\d+$/.test(post.PostId)) continue;
      const title=post.RecruitPostName;
      const city=location(`${post.LocationName}、${title.match(/[（(]([^()（）]+)[）)]/)?.[1]||''}`);
      const jd=[post.RequireWorkYearsName,post.Responsibility].filter(Boolean).join('\n');
      items.push({id:post.PostId,title,city,jd,summary:true,sourceUpdated:post.LastUpdateTime,url:`https://careers.tencent.com/jobdesc.html?postId=${post.PostId}`});
    }
    if (page*100>=total) break;
  }
  return {items,limited:total>1000};
}

async function smartBoard(name,signal) {
  const items=[];
  let offset=0,total=0;
  do {
    const rows=await read(`https://api.smartrecruiters.com/v1/companies/${name}/postings?country=cn&limit=100&offset=${offset}`,signal);
    if (!Array.isArray(rows.content) || !Number.isInteger(rows.totalFound)) throw Error('来源格式变化');
    total=rows.totalFound;
    if (!rows.content.length) break;
    for (const row of rows.content) {
      if (row.location?.country?.toLowerCase()!=='cn' || !/^\d+$/.test(row.id)) continue;
      const city=location(row.location.city||'') || location(row.location.region||'');
      const jd=[row.name,row.department?.label,row.typeOfEmployment?.label,row.experienceLevel?.label].filter(Boolean).join('\n');
      items.push({id:row.id,title:row.name,city:row.location.remote && !row.location.hybrid?'远程':city,jd,summary:true,
        published:row.releasedDate?.slice(0,10),url:`https://jobs.smartrecruiters.com/${name}/${row.id}`});
    }
    offset+=rows.content.length;
  } while (offset<total && offset<600);
  return {items,limited:offset<total};
}

export async function jobDescription(feedId) {
  const match=typeof feedId==='string' && feedId.match(/^([a-z]+):(\d{6,24})$/);
  const source=match && sources.find(item=>item.id===match[1]);
  if (!source || !(source.board || source.id==='tencent')) return {error:'该来源暂不支持补全'};
  const signal=AbortSignal.timeout(12000);
  try {
    const id=match[2];
    let responsibilities,requirements;
    if (source.id==='tencent') {
      const {Code,Data}=await read(`https://careers.tencent.com/tencentcareer/api/post/ByPostId?postId=${id}&language=zh-cn`,signal);
      if (Code!==200 || String(Data?.PostId)!==id) throw Error();
      responsibilities=plain(Data.Responsibility);
      requirements=plain(Data.Requirement);
    } else {
      const row=await read(`https://api.smartrecruiters.com/v1/companies/${source.board}/postings/${id}`,signal);
      if (String(row.id)!==id) throw Error();
      const sections=row.jobAd.sections;
      responsibilities=plain(sections.jobDescription?.text);
      requirements=plain(sections.qualifications?.text);
    }
    if (!responsibilities || !requirements) throw Error();
    const jd=`岗位职责\n${responsibilities}\n任职要求\n${requirements}`;
    return {jd:jd.slice(0,16000),summary:jd.length>16000};
  } catch {return {error:'未取得完整要求，请查看原文。原记录已保留。'};}
}

async function board({id,board:boardName},signal) {
  if (boardName) return smartBoard(boardName,signal);
  if (id==='boss-campus' || id==='liepin-java') return listings(id==='boss-campus',signal);
  if (id==='tencent') return tencent(signal);
  if (id==='weride') {
    const rows=await read('https://api.lever.co/v0/postings/weride?mode=json',signal);
    return {items:rows.map(row=>({id:row.id,title:row.text,url:row.hostedUrl,
      city:location(`${row.categories.location}、${row.text}`),
      jd:[row.descriptionPlain,...(row.lists||[]).flatMap(list=>[list.text,plain(list.content)])].filter(Boolean).join('\n')}))};
  }
  const {jobs}=await read(`https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`,signal);
  return {items:jobs.map(row=>({id:row.id,title:row.title,url:row.absolute_url,city:location(row.location.name),
    jd:plain(row.content),published:row.first_published?.slice(0,10)}))};
}

async function load(source) {
  const {items,limited}=await board(source,AbortSignal.timeout(30000));
  const jobs=new Map();
  for (const item of items) {
    const url=URL.parse(item.url);
    if (!item.city || !item.title || !item.id || !item.jd?.trim() || url?.protocol!=='https:' || url.username || url.password) continue;
    if (source.id!=='tencent' && !tech.test(item.title)) continue;
    const feedId=`${source.id}:${item.id}`;
    jobs.set(feedId,{feedId,company:item.company||source.company,source:item.company?source.company:'企业官网',title:item.title.trim(),city:item.city,sourceUpdated:item.sourceUpdated||'',
      jd:item.jd.trim().slice(0,8000),summary:!!item.summary || item.jd.length>8000,url:url.href,pay:item.pay||'',published:item.published||''});
  }
  return {jobs:[...jobs.values()],limited:!!limited,fetchedAt:Date.now()};
}

export async function getFeed(id) {
  const source=sources.find(item=>item.id===id);
  if (!source) return {error:'未配置该来源'};
  const entry=cache.get(id);
  if (entry && entry.expires>Date.now()) return entry.promise;
  const promise=load(source).catch(error=>{
    cache.delete(id);
    const message=error.name==='TimeoutError'?'请求超时':error.cause?.code?'网络连接失败':/^来源返回 \d+$/.test(error.message)?error.message:'来源暂不可用';
    return {error:message};
  });
  cache.set(id,{promise,expires:Date.now()+15*60000});
  return promise;
}
