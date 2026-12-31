import {skills} from './job-language.js';

const numberNames={'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
const duration=/(?<![\d.])(\d{1,2}(?:\.\d+)?|[一二两三四五六七八九十])\s*(?:[-~–—至到]\s*\d+)?\s*[+＋]?\s*(?:年(?!薪|假|包|制|度|奖|终|内|以下|以内|前|毕业)|years?\b|yrs?\b)/gi;
const period=/((?:19|20)\d\d)[年./-](\d{1,2})月?\s*(?:[-~—–至到]+)\s*(?:((?:19|20)\d\d)[年./-](\d{1,2})月?|至今|今|目前|present|now|current)/i;
const specialties=[['后端',/后端|服务端|back[- ]?end/i],['前端',/前端|front[- ]?end/i],['测试',/测试|\bQA\b|testing/i],['管理',/管理经验|管理岗|带队|团队管理|management experience/i],['运维',/运维|\bSRE\b/i],['开发',/开发|研发|software engineering|development/i],['相关',/相关经验|相关工作|relevant experience/i]];
const excluded=/实习|在校|培训|自学|练习|课程|毕业设计|个人项目|学习|未使用|没有|不具备|intern(ship)?\b|coursework|personal project/i;
const topics=text=>[...skills(text),...specialties.filter(([,pattern])=>pattern.test(text)).map(([name])=>name)];

function statements(text) {
  const output=[];
  for (const phrase of text.normalize('NFKC').split(/[。；;，,\n]/)) {
    if (!phrase.trim() || /成立|历史|年限不限|经验不限|不要求|无需|非必需|年以下|年以内|up to \d/i.test(phrase)) continue;
    const matches=[...phrase.matchAll(duration)];
    for (const [index,match] of matches.entries()) {
      const part=phrase.slice(index?match.index:0,matches[index+1]?.index).trim();
      const terms=topics(part);
      if (!terms.length && !/经验|工龄|年限|工作|经历|experience|以上|^\d+[-~–—至到]\d+年$/i.test(part)) continue;
      const names=skills(part);
      const labels=names.length?names:[terms[0]||'工作'];
      const years=numberNames[match[1]]??Number(match[1]);
      if (years>0 && years<=60) output.push({part,labels,years});
    }
  }
  return output;
}

export function buildTenure(text,now=new Date()) {
  const declared=new Map(),months=new Map();
  const current=now.getFullYear()*12+now.getMonth();
  let skip=false;
  for (const line of text.normalize('NFKC').split(/\n/)) {
    if (/^\s*(教育经历|教育背景|实习经历|项目经历|项目经验|在校经历|education|projects|internships)\s*[:：]?\s*$/i.test(line)) skip=true;
    if (/^\s*(工作经历|工作经验|职业经历|任职经历|work experience|employment history)/i.test(line)) skip=false;
    if (skip || excluded.test(line)) continue;
    const dates=line.match(period);
    if (!dates) {
      for (const {labels,years,part} of statements(line)) {
        if (labels.length!==1 || /目标|期望|要求|招聘|年以上|years? or more/i.test(part)) continue;
        const [label]=labels;
        declared.set(label,Math.max(declared.get(label)||0,years));
      }
      continue;
    }
    const [,startYear,startMonth,endYear,endMonth]=dates;
    const start=+startYear*12+Number(startMonth)-1;
    const end=endYear?+endYear*12+Number(endMonth)-1:current;
    if (+startMonth<1 || +startMonth>12 || endYear && (+endMonth<1 || +endMonth>12) || end>current || end<=start || end-start>720) continue;
    const description=line.replace(dates[0],'').split(/职责|负责|技术栈|使用|[。；]/)[0];
    if (!/工程师|开发|测试|运维|架构师|研发|专员|经理|工程|engineer|developer|manager/i.test(description)) continue;
    for (const label of ['工作',...topics(description)]) {
      if (!months.has(label)) months.set(label,new Set());
      for (let month=start;month<end;month++) months.get(label).add(month);
    }
  }
  return {declared,months};
}

export function checkTenure(clauses,profile,title,conflicts,unknown) {
  const evidence=[];
  const {declared,months}=profile.tenure||buildTenure('');
  const flexible=clauses.some(({raw})=>/优秀者.{0,8}放宽|年限.{0,8}放宽|经验.{0,8}放宽|年限不限/.test(raw));
  let maximum=null;
  for (const clause of clauses) {
    for (const {part,years,labels} of statements(clause.text)) {
      maximum=Math.max(maximum,years);
      for (let label of labels) {
        if (label==='相关') label=topics(title)[0]||label;
        const total=profile.years;
        const stated=label==='工作'?total:declared.get(label);
        const counted=months.get(label)?.size;
        const demand=`${label}经验要求 ${years} 年`;
        const detail=stated!=null?`简历 ${stated} 年`:counted?`任职时间可佐证 ${counted} 个月`:'未找到明确年限';
        const line=`${demand}，${detail}`;
        evidence.push({part,line});
        if (total!=null && total<years || stated!=null && stated<years) {
          const message=total!=null && total<years?`${demand}，总工龄仅 ${total} 年`:line;
          (flexible?unknown:conflicts).push(message+(flexible?'，可尝试争取放宽':''));
        } else if (stated==null && (counted||0)<years*12) unknown.push(`${line}，需核实`);
      }
    }
  }
  return {minYears:maximum,evidence};
}
