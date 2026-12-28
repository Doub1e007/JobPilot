export function recruiting(job) {
  const text=`${job.title} ${job.jd}`;
  const years=new Set();
  for (const match of text.matchAll(/(?<!\d)(?:20)?(\d{2})(?:\s*[-、/至~—]\s*(?:20)?(\d{2}))?\s*(?:届|校招|年毕业)/g)) {
    years.add(`20${match[1]}`);
    if (match[2]) years.add(`20${match[2]}`);
  }
  const intern=/实习|\bintern(ship)?\b/i.test(job.title) || /招聘实习生|实习岗位/.test(job.jd);
  const graduate=/应届|new grad|graduate program/i.test(text) || /^graduate\b/i.test(job.title) || years.size>0;
  const campus=intern || graduate || /校招|校园招聘/.test(text) || job.feedId?.startsWith('boss-campus:');
  const social=job.feedId?.startsWith('tencent:') || /社招|社会招聘|[1-9]\d*\s*年(?:以上|工作经验|开发经验)/.test(text);
  const campusTitle=intern || /应届|校招|校园招聘|^graduate\b|\bnew grad/i.test(job.title);
  const type=job.recruitType || (campusTitle?'校园招聘':social && campus?'待确认':social?'社会招聘':campus?'校园招聘':'待确认');
  return {type,years:[...years],intern,graduate};
}

export function eligibility(job,prefs,conflicts,unknown) {
  const {type,years,intern}=recruiting(job);
  const info=`${job.title}\n${job.jd}`;
  const restricted=/(?:仅限|只招|限招|面向|必须是).{0,12}(?:应届|届|在校生)|仅招实习生/.test(info);
  const flexible=!restricted && /应届生?也?可|应届生?优先|不限届|社招.*校招|校招.*社招/.test(info);
  if (prefs.identity==='社招' && (intern || type==='校园招聘'||restricted) && !flexible) conflicts.push('求职身份为社招，岗位面向校招或实习');
  else if (prefs.identity==='实习' && !intern && /全职|社招|正式岗|\bfull[- ]time\b/i.test(info)) conflicts.push('仅找实习，岗位为全职招聘');
  else if (prefs.identity==='应届' && intern && !/转正|正式岗/.test(info)) unknown.push('请核实实习转正机会');
  else if (!prefs.identity && (restricted || type==='校园招聘') && !flexible) unknown.push('请在求职偏好确认校招或实习资格');
  if (years.length && type!=='社会招聘' && !flexible) {
    if (!prefs.graduation) unknown.push(`需核实毕业年份：${years.join('、')} 届`);
    else if (!years.includes(String(prefs.graduation))) {
      (restricted || /\d{2}届/.test(job.title)?conflicts:unknown).push(`毕业年份与 ${years.join('、')} 届不符`);
    }
  }
  for (const condition of prefs.exclude||[]) {
    const cleaned=info.replace(/(?:不是|并非|非|不|无|无需|拒绝|不涉及|不需要)(?:接受|长期|频繁)?\s*(外包|驻场|派遣|大小周|出差)/g,'')
      .replace(/(?:对接|协调|管理|评审|监督|负责管理)\s*(?:第三方)?(?:外包|派遣)(?:供应商|商|公司|团队|人员|服务商)/g,'');
    if (!cleaned.includes(condition)) continue;
    if (condition==='外包' && !/外包/.test(job.title) && !/(?:属于|为|是|用工形式[：:]?|岗位性质[：:]?)\s*外包|外包(?:岗|职位|合同|用工|形式|编制|驻场|性质)|(?:^|[，,。；;\n])\s*外包\s*(?:$|[，,。；;\n])/.test(cleaned)) unknown.push('提及外包，需确认签约和用工方式');
    else conflicts.push(`不接受${condition}`);
  }
}
