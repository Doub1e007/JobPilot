const headings=new Set('个人信息 基本信息 个人简介 自我介绍 个人优势 个人总结 技术栈 技术能力 技能特长 技能专长 职业技能 专业技能 技能清单 教育经历 教育背景 学习经历 工作经验 工作经历 工作履历 任职经历 实习经历 项目经验 项目经历 项目实践 项目介绍 校园经历 在校经历 求职意向 自我评价 证书荣誉 荣誉奖项 获奖经历 资格证书 个人作品 开源项目 其他信息'.split(' '));
const bullet=/^(?:[-*+•●▪◆◦·►]|\d{1,2}[、.)）](?!\d)|[（(]\d{1,2}[）)])\s*/;
const date=/^(?:19|20)\d{2}\s*[年./-]/;
const label=/^[\u4e00-\u9fff]{2,8}\s*[:：]/;

export function sectionName(line) {
  const name=line.replace(/^(?:#+|[•●◆▌]|\d{1,2}[、.])\s*/,'').replace(/[\s*【】]/g,'').replace(/[:：]$/,'');
  return headings.has(name)?name:'';
}

function joinRow(row,width) {
  let text='';
  for (const [index,box] of row.sort((first,second)=>first.left-second.left).entries()) {
    if (index) {
      const previous=row[index-1];
      const distance=(box.left-previous.right)*width;
      const unit=Math.min(previous.height,box.height);
      if (distance>unit*.95) text+='  ';
      else if (distance>unit*.14 || !box.native) text+=' ';
    }
    text+=box.text;
  }
  return text.trim();
}

function layout(boxes,width) {
  const rows=[];
  for (const box of boxes.sort((first,second)=>first.mid-second.mid)) {
    const last=rows.at(-1);
    if (last && box.mid-last[0].mid<Math.max(last[0].height,box.height)*.6) last.push(box);
    else rows.push([box]);
  }
  return rows.map(row=>joinRow(row,width));
}

export function readingOrder(boxes,width) {
  if (boxes.length<8) return layout(boxes,width);
  for (let split=.21;split<=.72;split+=.015) {
    const left=[],right=[],crossing=[];
    for (const box of boxes) {
      if (box.right<split-.009) left.push(box);
      else if (box.left>split+.009) right.push(box);
      else crossing.push(box);
    }
    if (left.length<4 || right.length<4) continue;
    const top=Math.max(Math.min(...left.map(box=>box.mid)),Math.min(...right.map(box=>box.mid)));
    const bottom=Math.min(Math.max(...left.map(box=>box.mid)),Math.max(...right.map(box=>box.mid)));
    if (bottom-top<width*.1 || crossing.some(box=>box.mid>=top && box.mid<=bottom)) continue;
    const first=layout(left,width),second=layout(right,width);
    if (first.length<4 || second.length<4 || first.every(line=>date.test(line)) || second.every(line=>date.test(line))) continue;
    return [...layout(crossing.filter(box=>box.mid<top),width),...first,'',...second,...layout(crossing.filter(box=>box.mid>bottom),width)];
  }
  return layout(boxes,width);
}

export function pdfText(items,viewport) {
  const boxes=[];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [left,baseline]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
    const height=item.height||Math.abs(item.transform[3])||10;
    boxes.push({left:left/viewport.width,right:(left+item.width)/viewport.width,mid:baseline-height*.4,height,text:item.str,native:true});
  }
  return readingOrder(boxes,viewport.width).join('\n');
}

export function formatResume(raw) {
  const lines=[];
  let separate=true;
  for (const source of raw.split(/\r\n?|\n/)) {
    let line=source.trim().replace(/[\t\u00a0]+/g,'  ').replace(/ {3,}/g,'  ')
      .replace(/(?:\p{Script=Han} ){2,}\p{Script=Han}/gu,word=>word.replaceAll(' ',''));
    if (!line) {separate=true;continue;}
    const heading=sectionName(line);
    const previous=lines.at(-1)||'';
    if (heading) {
      if (previous) lines.push('');
      lines.push(heading);
      separate=true;
      continue;
    }
    line=line.replace(/^(?:[-*+]\s+|[•●▪◆◦►]\s*)(?=\S)/,'• ');
    const continuation=/[，、,（(]$/.test(previous) || (previous.length>=26 && /[\u4e00-\u9fff]$/.test(previous) && /^[\u4e00-\u9fff]/.test(line) && /[，。；]/.test(line));
    if (!separate && continuation && !bullet.test(line) && !date.test(line) && !label.test(line) && !date.test(previous) && !line.includes('  ')) {
      lines[lines.length-1]+=line;
    } else {
      if (previous && !sectionName(previous) && (separate || date.test(line)) && !bullet.test(line)) lines.push('');
      lines.push(line);
    }
    separate=false;
  }
  return lines.join('\n');
}
