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
cities.set('hongkong','香港');
const ambiguous={
  suzhou:[['苏州',/江苏|jiangsu|\b32\b/i],['宿州',/安徽|anhui|\b34\b/i]],
  fuzhou:[['福州',/福建|fujian|\b35\b/i],['抚州',/江西|jiangxi|\b36\b/i]],
  taizhou:[['台州',/浙江|zhejiang|\b33\b/i],['泰州',/江苏|jiangsu|\b32\b/i]],
  yichun:[['宜春',/江西|jiangxi|\b36\b/i],['伊春',/黑龙江|heilongjiang|\b23\b/i]],
  yulin:[['榆林',/陕西|shaanxi|\b61\b/i],['玉林',/广西|guangxi|\b45\b/i]]
};
const tech=/engineer|developer|programmer|devops|data scien(?:tist|ce)|data analyst|researcher|applied scientist|architect|technical support|software|cybersecurity|\b(?:SRE|SDE|SDET|DBA|QA|IT|back[- ]?end|front[- ]?end|full[- ]?stack|AI agent)\b|工程师|开发|研发|算法|测试|运维|数据分析|架构师|机器学习/i;
const nonTech=/\b(?:sales|mechanical|manufacturing|industrial|packaging|construction|facilities|civil|field service|process|environmental|supplier quality) engineer|business developer|business development|销售工程师|机械工程师|土建工程师|工艺工程师|客户开发|市场开发|商务开发/i;

function placesFor(text,region='') {
  if (/^(?:china[ ,\-]+remote|remote[ ,\-]+china|中国[ ·\-]*远程(?:办公)?)$/i.test(text.trim())) return {city:'远程'};
  const tokens=text.toLowerCase().split(/[,;，、；/()（）|]+| - /);
  const names=tokens.map(part=>part.trim().replace(/(?:市|\s+(?:shi|city|sar))$/,'').replace(/[\s'’]/g,''));
  let cityNote='';
  const places=names.map(name=>{
    if (!Object.hasOwn(ambiguous,name)) return cities.get(name);
    const options=ambiguous[name];
    const match=options.find(([,pattern])=>pattern.test(`${text} ${region}`));
    if (!match) cityNote=`${name} 可能指${options.map(([city])=>city).join('或')}，请核实所在省份`;
    return (match||options[0])[0];
  });
  return {city:[...new Set(places.filter(Boolean))].join('、'),cityNote};
}
const location=text=>placesFor(text).city;

function plain(value) {
  return String(value||'').replace(/&amp;(?=(?:lt|gt|nbsp|quot|apos|#\w+);)/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
    .replace(/<\/?(?:br|p|li|h[1-6]|div)\b[^>]*>/gi,'\n').replace(/<[^>]{1,1000}>/g,'')
    .replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&#(x[\da-f]{1,6}|\d{1,7});/gi,(entity,code)=>{
      const value=Number(code.replace(/^x/i,'0x'));
      return value<=0x10ffff?String.fromCodePoint(value):entity;
    }).replace(/\r/g,'').replace(/[^\S\n]+/g,' ').replace(/ *\n[\s]*/g,'\n').trim();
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

async function listings(campus,signal,path='/zpjavafwdzc/') {
  const page=campus?'https://www.zhipin.com/xiaoyuan/wh/':`https://www.liepin.com${path}`;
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
  let total=0,received=0,limited=false;
  for (let page=1;page<=10;page++) {
    const url=`https://careers.tencent.com/tencentcareer/api/post/Query?pageIndex=${page}&pageSize=100&language=zh-cn&area=cn&parentCategoryId=40001`;
    const {Code,Data}=await read(url,signal).catch(error=>{
      if (!received) throw error;
      return {};
    });
    if (Code!==200 || !Number.isInteger(Data?.Count) || (Data.Count && !Array.isArray(Data.Posts))) {
      if (received) return {items,limited:true};
      throw Error('数据格式变化');
    }
    if (received && total!==Data.Count) limited=true;
    total=Data.Count;
    if (!Data.Posts?.length) break;
    received+=Data.Posts.length;
    for (const post of Data.Posts||[]) {
      if (post.IsValid===false || post.CountryName!=='中国' || !/^\d+$/.test(post.PostId)) continue;
      const title=post.RecruitPostName;
      const city=location(`${post.LocationName}、${title.match(/[（(]([^()（）]+)[）)]/)?.[1]||''}`);
      const jd=[post.RequireWorkYearsName,post.Responsibility].filter(Boolean).join('\n');
      items.push({id:post.PostId,title,city,jd,summary:true,sourceUpdated:post.LastUpdateTime,url:`https://careers.tencent.com/jobdesc.html?postId=${post.PostId}`});
    }
    if (page*100>=total) break;
  }
  return {items,limited:limited || received!==total};
}

function amazonCities(row) {
  const places=[placesFor(row.city||'',row.state)];
  for (const raw of Array.isArray(row.locations)?row.locations:[]) {
    try {
      const place=typeof raw==='string'?JSON.parse(raw):raw;
      if ((place?.normalizedCountryCode||place?.countryIso3a)==='CHN') places.push(placesFor(place.normalizedCityName||place.city||'',place.region));
    } catch {continue;}
  }
  return {city:[...new Set(places.map(item=>item.city).filter(Boolean))].join('、'),cityNote:places.find(item=>item.cityNote)?.cityNote};
}

async function amazon(signal) {
  const items=[],seen=new Set();
  let total,offset=0,limited=false;
  do {
    let page;
    try {
      page=await read(`https://www.amazon.jobs/en/search.json?country=CHN&result_limit=100&offset=${offset}`,signal);
      if (!Array.isArray(page.jobs) || !Number.isInteger(page.hits) || page.hits<0) throw Error('来源格式变化');
    } catch (error) {
      if (!offset) throw error;
      limited=true;
      break;
    }
    if (total!==undefined && total!==page.hits) limited=true;
    total=page.hits;
    if (!page.jobs.length) break;
    for (const row of page.jobs) {
      const id=String(row.id_icims);
      const path=row.job_path?.match(/^\/en\/jobs\/((?:SF)?\d+)(?:\/[\w%-]*)?$/);
      if (row.country_code!=='CHN' || !path || path[1]!==id || seen.has(id)) {limited=true;continue;}
      seen.add(id);
      const duties=plain(row.description),required=plain(row.basic_qualifications),bonus=plain(row.preferred_qualifications);
      const jd=[duties && `岗位职责\n${duties}`,required && `任职要求\n${required}`,bonus && `加分项\n${bonus}`].filter(Boolean).join('\n');
      const date=Date.parse(`${row.posted_date} UTC`);
      items.push({id,title:row.title,...amazonCities(row),jd,summary:!required || !duties,
        url:`https://www.amazon.jobs${row.job_path}`,published:Number.isFinite(date)?new Date(date).toISOString().slice(0,10):''});
    }
    offset+=page.jobs.length;
  } while (offset<total && offset<600);
  return {items,limited:limited || offset!==total};
}

async function smartBoard(name,signal) {
  const items=[];
  let offset=0,total=0,limited=false;
  do {
    const rows=await read(`https://api.smartrecruiters.com/v1/companies/${name}/postings?country=cn&limit=100&offset=${offset}`,signal).catch(error=>{
      if (!offset) throw error;
      return {};
    });
    if (!Array.isArray(rows.content) || !Number.isInteger(rows.totalFound)) {
      if (offset) return {items,limited:true};
      throw Error('来源格式变化');
    }
    if (offset && total!==rows.totalFound) limited=true;
    total=rows.totalFound;
    if (!rows.content.length) break;
    for (const row of rows.content) {
      if (row.location?.country?.toLowerCase()!=='cn' || !/^\d+$/.test(row.id)) continue;
      const place=placesFor(row.location.city||row.location.region||'',row.location.region);
      const jd=[row.name,row.department?.label,row.typeOfEmployment?.label,row.experienceLevel?.label].filter(Boolean).join('\n');
      items.push({id:row.id,title:row.name,...(row.location.remote && !row.location.hybrid?{city:'远程'}:place),jd,summary:true,
        published:row.releasedDate?.slice(0,10),url:`https://jobs.smartrecruiters.com/${name}/${row.id}`});
    }
    offset+=rows.content.length;
  } while (offset<total && offset<600);
  return {items,limited:limited || offset!==total};
}

export async function jobDescription(feedId) {
  const match=typeof feedId==='string' && feedId.match(/^([a-z]+(?:-[a-z]+)*):(\d{6,24})$/);
  const source=match && sources.find(item=>item.id===match[1]);
  if (!source || !(source.board || source.id==='tencent' || source.id.startsWith('liepin-'))) return {error:'该来源暂不支持补全'};
  const signal=AbortSignal.timeout(12000);
  try {
    const id=match[2];
    if (source.id.startsWith('liepin-')) {
      const html=await read(`https://www.liepin.com/job/${id}.shtml`,signal,true);
      const rows=[];
      for (const script of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        try {
          const parsed=JSON.parse(script[1]);
          rows.push(...(Array.isArray(parsed)?parsed:parsed['@graph']||[parsed]));
        } catch {continue;}
      }
      const row=rows.find(item=>[item?.['@type']].flat().includes('JobPosting') && (String(item.identifier?.value??item.identifier)===id || new RegExp(`/(?:job|a)/${id}\\.shtml(?:[?#]|$)`).test(String(item.url||''))));
      const jd=plain(row?.description);
      if (jd.length<80) throw Error();
      return {jd:jd.slice(0,16000),summary:jd.length>16000};
    }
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

async function board({id,board:boardName,ashby,listingPath},signal) {
  if (ashby) {
    const {jobs}=await read(`https://api.ashbyhq.com/posting-api/job-board/${id}`,signal);
    const items=[];
    for (const row of jobs) {
      if (row.isListed!==true) continue;
      const locations=[row,...(row.secondaryLocations||[])].flatMap(item=>{
        const address=item.address?.postalAddress;
        if (!/^(?:cn|china|中国)$/i.test(address?.addressCountry)) return [];
        return [address.addressLocality||item.location];
      });
      if (!locations.length) continue;
      items.push({id:row.id,title:row.title,url:row.jobUrl,...placesFor(locations.join('、')),
        jd:row.descriptionPlain || plain(row.descriptionHtml),published:row.publishedAt?.slice(0,10)});
    }
    return {items};
  }
  if (boardName) return smartBoard(boardName,signal);
  if (id==='boss-campus' || id.startsWith('liepin-')) return listings(id==='boss-campus',signal,listingPath);
  if (id==='tencent') return tencent(signal);
  if (id==='amazon') return amazon(signal);
  if (id==='weride') {
    const rows=await read('https://api.lever.co/v0/postings/weride?mode=json',signal);
    return {items:rows.map(row=>({id:row.id,title:row.text,url:row.hostedUrl,
      ...placesFor(`${row.categories.location}、${row.text}`),
      jd:[row.descriptionPlain,...(row.lists||[]).flatMap(list=>[list.text,plain(list.content)])].filter(Boolean).join('\n')}))};
  }
  const {jobs}=await read(`https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`,signal);
  return {items:jobs.map(row=>({id:row.id,title:row.title,url:row.absolute_url,...placesFor(row.location?.name||''),
    jd:plain(row.content),published:row.first_published?.slice(0,10)}))};
}

async function load(source) {
  const {items,limited}=await board(source,AbortSignal.timeout(30000));
  const jobs=new Map();
  let partial=!!limited;
  for (const item of items) {
    const url=URL.parse(item.url);
    if (!item.city || !item.title || !item.id || !item.jd?.trim() || url?.protocol!=='https:' || url.username || url.password) continue;
    if (source.id!=='tencent' && (!tech.test(item.title) || nonTech.test(item.title))) continue;
    const feedId=`${source.id}:${item.id}`;
    if (jobs.has(feedId)) {partial=true;continue;}
    jobs.set(feedId,{feedId,company:item.company||source.company,source:item.company?source.company:'企业官网',title:item.title.trim(),city:item.city,cityNote:item.cityNote||'',sourceUpdated:item.sourceUpdated||'',
      jd:item.jd.trim().slice(0,16000),summary:!!item.summary || item.jd.length>16000 || item.jd.trim().length<80,url:url.href,pay:item.pay||'',published:item.published||''});
  }
  return {jobs:[...jobs.values()],limited:partial,fetchedAt:Date.now()};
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
