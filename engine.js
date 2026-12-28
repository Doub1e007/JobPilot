import {eligibility} from './eligibility.js';
import {experienceProfile,compareExperience,listingStatus} from './evidence.js';

const terms = 'Java|JavaScript,JS|TypeScript,TS|Python|Go,Golang|Rust|C++|C#|PHP|Kotlin|Swift|Spring Boot,SpringBoot|Spring Cloud,SpringCloud|MyBatis|MySQL|PostgreSQL,Postgres|SQL|Redis|Kafka|RabbitMQ|Elasticsearch|Vue,Vue.js,Vue3|React,React.js|Node.js,Nodejs|HTML|CSS|Linux|Shell|Bash|Docker|Kubernetes,K8s|Jenkins|Git|GitLab|CI/CD,CICD|Nginx|Prometheus|Grafana|Terraform|Ansible|Selenium|Playwright|Cypress|Appium|Pytest|JUnit|JMeter|Postman|接口测试|性能测试|自动化测试|功能测试|测试用例|故障排查|微服务|高并发|Flink|Spark|Hadoop|PyTorch|TensorFlow|RAG|LLM,大模型|机器学习|数据分析'.split('|').map(group => group.split(','));

const negated = /(?:不会|不懂|不熟悉|不了解|不具备|未掌握|没(?:有)?|缺乏|从未|尚未|未曾|未|无|无需|不要求|无须|暂不|not familiar with|no experience (?:with|in))(?:接触|使用|学过|学习|实践|用|掌握|熟悉|了解)?过?\s*$/i;

const skillPatterns=terms.map(aliases=>aliases.map(alias=>new RegExp(`(?<![a-z0-9])${alias.replace(/[.+]/g,'\\$&')}(?![a-z0-9])`,'ig')));

export function skills(text) {
  return terms.filter((aliases,index)=>skillPatterns[index].some(pattern=>{
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(Math.max(0,match.index - 18),match.index);
      const after = text.slice(match.index + match[0].length);
      if (/^go$/i.test(match[0]) && (/\b(?:to|will|can|must|let['’]s)\s+$/i.test(before) || /^(?:[- ](?:to|live|getter|ahead|beyond|through|out|into|on|further)\b)/i.test(after))) continue;
      if (negated.test(before.replace(/(?:[a-z+#.]+\s*[、和或]\s*)+$/i,'')) || /^\s*(?:不会|不熟悉|不了解|未掌握|暂无经验|没有经验|经验不限|不做要求)/.test(after)) continue;
      return true;
    }
    return false;
  })).map(aliases=>aliases[0]);
}

export const degrees = ['高中','中专','大专','本科','硕士','博士'];
export const recommendations = ['优先考虑','可以尝试','待核实','不建议投'];
const numbers = {'一':1,'两':2,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
const yearsPattern = /(?<![\d.])(\d{1,2}(?:\.\d+)?|[一两二三四五六七八九十])\s*(?:[-~–—至到]\s*\d+)?\s*[+＋]?\s*年/;

function years(text) {
  const match = text.match(yearsPattern);
  return match ? numbers[match[1]] ?? Number(match[1]) : null;
}

function degree(text) {
  return text.match(/大专|专科|本科|硕士|博士|高中|中专/)?.[0].replace('专科','大专') || '';
}

export function profileOf(text, confirmed = {}) {
  const normalized=text.normalize('NFKC').replace(/(?<=[\u4e00-\u9fff])[ \t]+(?=[\u4e00-\u9fff])/g,'');
  const header=normalized.split(/教育经历|工作经历|项目经历|项目经验|工作内容/)[0].slice(0,600);
  const ageMatch=normalized.match(/(?:年龄|年齡|\bage\b)[ \t]*[:|]?\s*(\d[ \t]?\d)(?!\d|\s*年)/i) || header.match(/(?<![\d.])(\d\d)\s*(?:周岁|岁)(?!以下|以上)/);
  const age=Number(confirmed.age || ageMatch?.[1].replace(/\s/g,''));
  const experience=normalized.match(/(?:工作年限|工作经验|工龄)\s*[:|]?\s*(?:\d{1,2}(?:\.\d+)?|[一两二三四五六七八九十])\s*年/) || normalized.match(/(?<![\d.])(?:\d{1,2}(?:\.\d+)?|[一两二三四五六七八九十])\s*年(?:以上)?\s*(?:工作|开发|研发|运维|测试)?经验/);
  return {skills:skills(text),records:experienceProfile(text,skills),age:age>=14 && age<=99?age:null,years:confirmed.years !== '' && confirmed.years != null ? Number(confirmed.years) : years(experience?.[0] || ''),degree:confirmed.degree || degree(normalized)};
}

export function payRange(value) {
  const match = value?.match(/(\d+(?:\.\d+)?)\s*([kK千万元]?)\s*(?:[-~–—至到]\s*(\d+(?:\.\d+)?)\s*([kK千万元]?))?/);
  if (!match || /年薪|年包|\/年|每天|\/天|时薪/.test(value)) return null;
  const scale = (amount,unit) => Number(amount) * (unit === '万' ? 10 : unit === '元' || !unit && +amount >= 1000 ? .001 : 1);
  if (!(match[2] || match[4]) && +match[1] < 1000) return null;
  const low = scale(match[1],match[2] || match[4]);
  const high = match[3] ? scale(match[3],match[4] || match[2]) : /以上|\+/.test(value) ? Infinity : low;
  return [low,high];
}

export function parsePosting(text) {
  const result = {};
  const fields = {company:'公司名称|公司|企业名称',title:'职位名称|岗位名称|职位|岗位',city:'工作城市|工作地点|城市|地点',pay:'薪资范围|薪资|月薪|工资',published:'发布日期|发布时间'};
  for (const [key,label] of Object.entries(fields)) {
    const value = text.match(new RegExp(`(?:^|[\\n|｜;；])\\s*(?:${label})\\s*[:：]\\s*([^\\n|｜;；]+)`))?.[1].trim();
    if (value) result[key] = value;
  }
  const range = text.match(/\d+(?:\.\d+)?\s*[kK千万元]?\s*[-~–—至到]\s*\d+(?:\.\d+)?\s*[kK千万元](?:[·×*]\d+薪)?/)?.[0];
  if (!result.pay && range && !/年薪|年包|\/年|\/天/.test(text)) result.pay = range;
  const first = text.trim().split(/\n/)[0].replace(range || '','').trim();
  if (!result.title && first.length < 46 && /工程师|开发|经理|研究员|设计师|架构师|运维|测试|SRE/i.test(first)) result.title = first;
  const url = text.match(/https?:\/\/[^\s，。；]+/)?.[0];
  if (url) result.url = url;
  if (result.published && !/^\d{4}-\d\d-\d\d$/.test(result.published)) delete result.published;
  return result;
}

export const companyKey=name=>String(name||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');

const brands = [
  ['腾讯','tencent','深圳市腾讯计算机系统有限公司','腾讯科技（深圳）有限公司'],
  ['字节跳动','bytedance','北京字节跳动科技有限公司'],
  ['阿里巴巴','alibaba','阿里巴巴（中国）有限公司'],
  ['美团','meituan','北京三快科技有限公司'],['京东','jd.com','北京京东世纪贸易有限公司'],
  ['文远知行','weride'],['拳头游戏','riot games']
].map(group=>group.map(companyKey));

export function blockedCompany(company, blacklist='') {
  const key=companyKey(company);
  return blacklist.split(/[,，、;；\n]/).map(companyKey).some(name=>{
    if (!name) return false;
    if (name.startsWith('=')) return key===name.slice(1);
    return key===name || brands.some(group=>group.includes(name) && group.includes(key)) ||
      (/[\u4e00-\u9fff]/.test(name) && name.length>=2 && key.includes(name));
  });
}

export function matchesTarget(text,target) {
  const word=companyKey(target);
  const literal=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const normalized=text.normalize('NFKC').toLowerCase();
  const pattern=new RegExp(`${/^[a-z]/.test(word)?'(?<![a-z])':''}${literal}${/[a-z]$/.test(word)?'(?![a-z])':''}`);
  return pattern.test(normalized) || pattern.test(companyKey(text));
}

const splitWords=value=>(value||'').split(/[,，、;；\n]/).map(part=>part.trim()).filter(Boolean);
const roleKey=title=>companyKey(title).replace(/初级|中级|高级|资深|工程师|（.*?）|\(.*?\)|senior|junior/g,'');

export function feedbackFor(jobs) {
  const votes=new Map();
  for (const job of jobs) {
    const role=roleKey(job.title);
    if (role && [1,-1].includes(job.feedback)) votes.set(role,(votes.get(role)||0)+job.feedback);
  }
  return votes;
}

function scopeFor(job,prefs) {
  const places=(job.city||'').split(/[、,，\/／;；]/).map(place=>place.trim().replace(/[·\s—–－\-（(].*$/,'').replace(/市.*$/,'')).filter(Boolean);
  const salary=payRange(job.pay);
  const rules=prefs.subscriptions?.length?prefs.subscriptions:[prefs];
  const scopes=rules.map(rule=>{
    const targets=splitWords(rule.targets);
    const direct=targets.some(word=>matchesTarget(job.title,word));
    const found=!targets.length || direct || (!prefs.strictRole && targets.some(word=>matchesTarget(job.jd,word)));
    const company=!rule.employer || companyKey(job.company).includes(companyKey(rule.employer));
    const city=!places.length || places.some(place=>/^(?:(?:全国|全职|纯|全)?远程(?:办公|工作)?|remote)$/i.test(place)?prefs.remote:!rule.cities.length || rule.cities.includes(place) || place==='全国');
    const salaryFits=!+rule.minimum || !salary || salary[1]>=+rule.minimum;
    const plausible=company && (city || !!job.summary && job.jd.includes('与列表地点')) && salaryFits;
    const certain=(!+rule.minimum || salary && salary[0]>=+rule.minimum) && (places.length || !rule.cities.length);
    const score=Number(plausible)*16+Number(found)*8+Number(company)*4+Number(!!certain)*2+Number(direct);
    return {score,rule,direct,found,company,city,places,salary,plausible};
  }).sort((left,right)=>right.score-left.score);
  return {...scopes[0],names:scopes.filter(item=>item.found && item.plausible && item.rule.name).map(item=>item.rule.name)};
}

export function assess(job, profile, prefs) {
  const scope=scopeFor(job,prefs);
  const {rule,places,salary}=scope;
  const required = [], optional = [];
  let bonusSection = false;
  for (const part of job.jd.split(/[，,。；;\n]|(?=加分项[:：])/)) {
    if (/^\s*(加分项|优先条件|优先考虑|任职加分项|nice to have)(?:\s*[:：]|\s*$)/i.test(part)) bonusSection = true;
    if (/^\s*(任职要求|岗位职责|职位要求|必备|基本要求)/.test(part)) bonusSection = false;
    const bonus = bonusSection || /优先|加分|非必需|非必须|更佳|preferred|nice to have/i.test(part);
    (bonus ? optional : required).push(part);
  }
  const core = required.join('，');
  const alternatives=[];
  const simplified=core.replace(/(?:[a-z][\w.+#-]*(?:\s+boot)?\s*(?:或者|或|\bor\b)\s*)+[a-z][\w.+#-]*(?:\s+boot)?/gi,phrase=>{
    const choices=skills(phrase);
    if (choices.length<2) return phrase;
    alternatives.push(choices.join(' 或 '));
    return choices.find(term=>profile.skills.includes(term))||choices[0];
  });
  const titleSkills=skills(job.title);
  const critical=new Set([...titleSkills,...skills(simplified.split('，').filter(part=>/必须|精通|必备|硬性|must have|required/i.test(part)).join('，'))]);
  const terms = skills(`${job.title}\n${simplified}`);
  const hits = terms.filter(term => profile.skills.includes(term));
  const missing = terms.filter(term => !profile.skills.includes(term));
  const bonus = skills(optional.join('，')).filter(term => !terms.includes(term));
  const conflicts = [], unknown = [], benefits = [];
  eligibility(job,prefs,conflicts,unknown);
  const experienceMatch=compareExperience(job,profile,hits,skills);
  const status=listingStatus(job);
  if (job.summary) unknown.push('只有摘要，需补全任职要求');
  if (status==='近期未核对') unknown.push('超过 7 天未核对来源，请确认仍在招聘');
  for (const gap of experienceMatch.gaps) unknown.push(`缺少对应项目证据：${gap}`);
  if (experienceMatch.learning.length && !experienceMatch.practice.length) unknown.push('主要是学习或练习记录，需确认实际经验');
  const keyGaps=missing.filter(term=>critical.has(term));
  if (keyGaps.length) unknown.push(`缺少核心技能证据：${keyGaps.join('、')}`);
  if (job.missingRuns>=2) unknown.push('连续两次未出现在完整岗位列表，请核实是否在招');
  if (job.detailStale) unknown.push('岗位列表有变化，建议刷新任职要求');
  if (job.summary && job.jd.includes('与列表地点')) unknown.push('标题与列表地点不一致，请核实工作城市');
  for (const choice of alternatives) {
    if (!skills(choice).some(term=>profile.skills.includes(term))) unknown.push(`至少一项待核实：${choice}`);
    else benefits.push(`满足备选项：${choice}`);
  }
  if (!scope.company) conflicts.push('公司不符订阅条件');
  if (!places.length && rule.cities.length) unknown.push('工作地点未注明');
  if (!scope.city) {
    (job.summary && job.jd.includes('与列表地点')?unknown:conflicts).push(`地点不符：${job.city}`);
  }
  if (+rule.minimum) {
    if (!salary) unknown.push('月薪范围未明确');
    else if (salary[1] < +rule.minimum) conflicts.push(`薪资低于 ${rule.minimum}K 底线`);
    else if (salary[0] < +rule.minimum) unknown.push(`需确认能否达到 ${rule.minimum}K`);
  }
  if (+prefs.ideal && salary?.[0] >= +prefs.ideal) benefits.push('达到理想薪资');
  const minDegree = degree(core.replace(/学历不限|不限学历/g,'')) || (/bachelor['’]?s? degree/i.test(core)?'本科':'');
  if (minDegree) {
    if (!profile.degree) unknown.push(`学历要求：${minDegree}`);
    else if (degrees.indexOf(profile.degree) < degrees.indexOf(minDegree)) (/学历.{0,10}放宽|同等经验|equivalent experience/i.test(core)?unknown:conflicts).push(`要求${minDegree}，简历为${profile.degree}`);
  }
  const experience = required.find(part => yearsPattern.test(part) && !/薪|公司成立|管理经验|年假|年终|以下|以内|年制/.test(part) && /经验|年及?以上|开发|工作|年限|年[+＋]|[-~–—至到]\s*\d+年/.test(part));
  const english=core.match(/\b(\d{1,2})(?:\s*[-–~]\s*\d{1,2})?\+?\s*years?['’]?\s+(?:of\s+)?(?:relevant |work |professional |software |development |engineering |industry )*experience/i);
  const minYears = years(experience || '') ?? (english?Number(english[1]):null);
  if (minYears !== null) {
    if (profile.years === null) unknown.push(`需确认 ${minYears} 年经验`);
    else if (profile.years < minYears) {
      const flexible=/优秀者.{0,8}放宽|年限.{0,8}放宽|经验.{0,8}放宽|年限不限/.test(job.jd);
      (flexible?unknown:conflicts).push(`需要 ${minYears} 年经验，当前 ${profile.years} 年${flexible?'，可尝试争取放宽':''}`);
    }
  }
  if (/管理经验|带队经验|带团队/.test(core)) unknown.push('核实团队管理经历');
  const info = [job.title, job.jd].join(' ');
  const blocked=blockedCompany(job.company,prefs.blacklist);
  if (blocked) conflicts.unshift('公司在排除名单中');
  if (scope.direct) benefits.push('符合目标岗位');
  if (!scope.found) (prefs.strictRole?conflicts:unknown).push(prefs.strictRole?'职位名称与目标岗位不符':'未命中当前目标关键词');
  for (const preference of splitWords(prefs.favor)) if (info.includes(preference)) benefits.push(preference);
  if (!terms.length) unknown.push('岗位技能信息不足');
  else if (terms.length === 1) unknown.push('仅识别到一项核心技能，需核实岗位职责');
  if (/资深|高级|专家|架构师|负责人|总监|经理|主管|senior|lead/i.test(job.title) && minYears===null) unknown.push('需核实岗位级别与经验要求');
  const bonusHits = bonus.filter(term => profile.skills.includes(term));
  const weight=term=>critical.has(term)?3:1;
  const total=values=>values.reduce((sum,term)=>sum+weight(term),0);
  const ratio = terms.length ? total(hits) / total(terms) : 0;
  if (hits.length && ratio<0.5) unknown.push('核心技能证据不足一半，请核实岗位方向');
  const group = conflicts.length ? 3 : unknown.length || !profile.skills.length || !hits.length ? 2 : missing.length ? 1 : 0;
  const reason = conflicts[0] || unknown[0] || (!profile.skills.length ? '请先补充简历' : !hits.length ? '尚未找到相关技能证据' : missing.length ? `待核实 ${missing.slice(0,3).join('、')}` : `${hits.slice(0,3).join('、')} 等技能均有提及`);
  const feedbackWeight=Math.max(-2,Math.min(2,profile.votes?.get(roleKey(job.title))||0))*.08;
  const rank=ratio + .12 * benefits.length + .03 * bonusHits.length - (job.summary ? .18 : 0) + feedbackWeight +
    .15*experienceMatch.practice.length/Math.max(1,terms.length)+.08*Math.min(3,experienceMatch.relevantTopics.length)-.12*Math.min(3,experienceMatch.gaps.length);
  const detailsMissing=[job.summary && '完整要求',!salary && '月薪',!places.length && '工作地点',!job.published && '发布时间'].filter(Boolean);
  return {...job,blocked,hits,missing,bonus,bonusHits,conflicts,unknown,benefits,group,reason,minYears,minDegree,ratio,rank,
    experienceMatch,status,detailsMissing,feedbackWeight,direct:scope.direct,targetMatch:scope.found,subscriptions:scope.names,subscription:scope.names[0]||''};
}

async function recognize(worker,canvas,signal,report) {
  const image=await createImageBitmap(canvas);
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const cancel=()=>reject(signal.reason);
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onerror=event=>reject(Error(event.message));
    worker.onmessage=({data})=>{
      if (data.progress) return report(data.progress);
      signal?.removeEventListener('abort',cancel);
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    worker.postMessage(image,[image]);
  });
}

export async function loadPdf(arrayBuffer) {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const assets = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/pdf-assets/';
  return pdf.getDocument({data:arrayBuffer,cMapUrl:assets+'cmaps/',cMapPacked:true,standardFontDataUrl:assets+'standard_fonts/',wasmUrl:assets+'wasm/'});
}

import { pdfText } from './resume-layout.js';

export async function extract(file, {signal, onProgress=()=>{},onUncertain=()=>{}}={}) {
  if (!file.size) throw Error('文件为空，请重新选择或导出简历。');
  if (file.size > 10 * 1024 ** 2) throw Error('文件超过 10 MB，请粘贴简历文字');
  const name = file.name.toLowerCase();
  if (/\.(md|txt)$/i.test(name) || /text\/(plain|markdown)/i.test(file.type)) return file.text();
  const arrayBuffer = await file.arrayBuffer();
  if (/\.docx$/i.test(name) || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const {default: mammoth} = await import('mammoth/mammoth.browser.min.js');
    const result = await mammoth.extractRawText({arrayBuffer}).catch(()=>{throw Error('无法读取 DOCX，请用 Word 或 WPS 另存为未加密的 DOCX 后重试。');});
    return result.value || '';
  }
  if (!/\.pdf$/i.test(name) && file.type !== 'application/pdf') throw Error('请选择 PDF、DOCX、TXT 或 MD');
  const task = await loadPdf(arrayBuffer);
  let worker, currentPage, totalPages;
  const stop=()=>worker?.terminate();
  signal?.addEventListener('abort',stop,{once:true});
  try {
    const doc = await task.promise;
    totalPages=doc.numPages;
    const pages = [];
    for (let index = 1; index <= doc.numPages; index++) {
      signal?.throwIfAborted();
      const page = await doc.getPage(index);
      const content = await page.getTextContent();
      let text=pdfText(content.items,page.getViewport({scale:1})).replace(/\u0000/g,'').trim();
      if (text.replace(/\s/g,'').length<24) {
        currentPage=index;
        const report=message=>onProgress(`本地文字识别 · 第 ${currentPage}/${totalPages} 页 · ${message}`);
        report('准备中…');
        const canvas=document.createElement('canvas');
        try {
          worker??=new Worker(new URL('./resume-ocr.js',import.meta.url),{type:'module'});
          signal?.throwIfAborted();
          const {width,height}=page.getViewport({scale:1});
          const scale=Math.min(1900/width,6000/height,Math.sqrt(6000000/(width*height)));
          const viewport=page.getViewport({scale});
          canvas.width=Math.ceil(viewport.width);
          canvas.height=Math.ceil(viewport.height);
          await page.render({canvas,viewport,background:'white'}).promise;
          signal?.throwIfAborted();
          const result=await recognize(worker,canvas,signal,report);
          if (result.text.length>text.length) {
            text=result.text;
            onUncertain(result.uncertain);
          }
        } finally {canvas.width=canvas.height=0;}
        currentPage=0;
      }
      pages.push(text);
      page.cleanup();
    }
    return pages.join('\n\n');
  } catch (error) {
    if (currentPage) throw Error(`第 ${currentPage} 页本地文字识别失败，请刷新重试，或从 CodeCV 复制 Markdown 原文。`);
    if (error.name==='PasswordException') throw Error('PDF 有密码保护，请另存为未加密的 PDF 后重试。');
    if (error.name==='InvalidPDFException') throw Error('PDF 格式无效或文件损坏，请重新导出。');
    throw Error('PDF 读取失败，请刷新页面重试，或改用 DOCX。');
  } finally {
    signal?.removeEventListener('abort',stop);
    await stop();
    await task.destroy();
  }
}
