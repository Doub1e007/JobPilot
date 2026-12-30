import {icon} from './visuals.js';

const palette=['#1046ff','#00c663','#b43cff','#ff4237','#ff8700','#00c2af','#ffcf00','#333946','#7133fc'];
const bands=[
  {radius:204,height:19,width:3.05,count:184,ends:[[25,0],[28,7],[55,0],[59,7],[108,0],[122,8],[137,0],[159,3],[164,7],[221,3],[242,2],[256,6],[268,3],[314,0],[320,7],[360,0]]},
  {radius:249,height:22,width:2.8,count:211,ends:[[18,3],[34,6],[77,3],[97,2],[119,8],[166,0],[180,6],[213,3],[240,6],[262,4],[276,6],[350,4],[360,3]]},
  {radius:294,height:19,width:2.35,count:235,ends:[[18,2],[34,3],[49,7],[68,0],[95,6],[122,1],[155,3],[188,2],[208,1],[226,7],[252,2],[298,3],[314,0],[353,3],[360,2]]},
  {radius:338,height:12,width:1.95,count:262,ends:[[17,7],[39,1],[62,2],[90,7],[115,4],[130,5],[166,3],[197,7],[217,4],[246,2],[268,1],[290,7],[337,0],[349,1],[360,7]]}
];
const turn=Math.PI*2;
const wave=phase=>(1-Math.cos(phase*turn))/2;
const ticks=bands.flatMap(({radius,height,width,count,ends},band)=>Array.from({length:count},(_,index)=>{
  const degrees=index*360/count+band*0.31;
  const angle=degrees*turn/360;
  const [,color]=ends.find(([end])=>degrees<end);
  const peak=wave((degrees+band*29)/[64,54,48,45][band]);
  const pulse=wave((degrees+band*5)/[94,75,111,96][band])**2;
  const start=radius+Math.sin(angle*4+band*0.28)*[1.2,1.8,3.5,3.3][band];
  const length=(height+peak*[4,7,10,7][band]+pulse*[3,6,9,10][band])*(color===7?0.78:1);
  return {horizontal:Math.sin(angle),vertical:-Math.cos(angle),start,length,color,angle,
    weight:(width+peak*0.95+pulse*0.8)*(color===7?0.73:1),
    dot:band===3 && index%2===0 && Math.abs(Math.sin(2*angle))>0.88};
}).filter((tick,index)=>index%17!==6));
const particles=palette.slice(0,6).map((_,color)=>{
  const matching=ticks.filter(tick=>tick.color===color);
  return Array.from({length:32},(_,index)=>matching[Math.floor(index*matching.length/32)]);
});

function hitTest(canvas,event) {
  const rect=canvas.getBoundingClientRect();
  const horizontal=(event.clientX-rect.left)*820/rect.width-410;
  const vertical=(event.clientY-rect.top)*820/rect.height-410;
  const radius=Math.hypot(horizontal,vertical);
  if (radius<197 || radius>384) return -1;
  const band=bands[[239,285,330,385].findIndex(boundary=>radius<boundary)];
  const degrees=(Math.atan2(horizontal,-vertical)*360/turn+360)%360;
  const [,color]=band.ends.find(([end])=>degrees<end);
  return color<6?color:-1;
}

export function ringOverview({label,count,total,progress=count/total,action,verb,shortcuts}) {
  return `<section class="jobRing" aria-label="${label}">
    <div class="dial"><canvas aria-hidden="true" data-progress="${progress}"></canvas>
      <div class="ringCenter"><h2>${label}</h2><strong class="${count>=1000?'longCount':''}">${count}${total?`<small> / ${total}</small>`:''}</strong>
        <button class="primary" data-action="${action}">${verb} ${icon('arrow')}</button>
      </div>
    </div>
    ${shortcuts.map(([target,title,symbol,value='',description=''],index)=>`<button class="ringLabel slot${index}" data-action="${target}"${description?` title="${description}"`:''}>${icon(symbol)}${title}${value!==''?`<span>${value}</span>`:''}</button>`).join('')}
  </section>`;
}

export function mountRing(root) {
  const canvas=root.querySelector('canvas');
  const context=canvas.getContext('2d');
  if (!context) return;
  const progress=Number(canvas.dataset.progress);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const labels=[...root.querySelectorAll('.ringLabel')];
  let hovered=-1,frame,lastPaint=0,highlightedAt=0,visible=false;
  function draw(time) {
    const phase=reduced.matches?0:time/1000;
    const scale=canvas.width/820;
    context.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
    context.clearRect(-410,-410,820,820);
    context.lineCap='butt';
    for (const tick of ticks) {
      const {horizontal,vertical,start,length,weight,color,angle}=tick;
      const selected=color===hovered;
      const breath=reduced.matches?0:Math.sin(phase*1.6+angle*4)*2.8+Math.sin(phase*2.4-angle*7)*1.25;
      const end=start+length+breath+(selected?8.6:0);
      context.globalAlpha=hovered>=0 && !selected?0.35:color===7?0.75:1;
      context.strokeStyle=palette[color];
      context.lineWidth=weight;
      context.beginPath();
      context.moveTo(horizontal*start,vertical*start);
      context.lineTo(horizontal*end,vertical*end);
      context.stroke();
      if (tick.dot) {
        context.fillStyle=palette[color];
        context.beginPath();
        context.arc(horizontal*(end+13),vertical*(end+13),1.8,0,turn);
        context.fill();
      }
    }
    const elapsed=(time-highlightedAt)/1550;
    if (!reduced.matches && hovered>=0 && elapsed<1) {
      context.fillStyle=palette[hovered];
      particles[hovered].forEach(({horizontal,vertical,start,length},index)=>{
        const distance=start+length+10+elapsed*(19+index%5*6);
        context.globalAlpha=1-elapsed;
        context.beginPath();
        context.arc(horizontal*distance,vertical*distance,1.8,0,turn);
        context.fill();
      });
    }
    context.globalAlpha=1;
    context.lineCap='round';
    context.lineWidth=2.5;
    context.strokeStyle='#ebeff8';
    context.beginPath();
    context.arc(0,0,187,0,turn);
    context.stroke();
    if (!progress) return;
    const end=turn*(progress-0.25);
    context.lineWidth=4.2;
    context.strokeStyle=palette[0];
    context.beginPath();
    context.arc(0,0,187,-turn/4,end);
    context.stroke();
    context.fillStyle=palette[0];
    context.beginPath();
    context.arc(187*Math.cos(end),187*Math.sin(end),4,0,turn);
    context.fill();
  }
  function animate(time) {
    if (time-lastPaint>=50) {draw(time);lastPaint=time;}
    frame=requestAnimationFrame(animate);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (!visible) return;
    draw(performance.now());
    if (!reduced.matches) frame=requestAnimationFrame(animate);
  }
  function highlight(index) {
    if (index===hovered) return;
    labels[hovered]?.classList.remove('highlight');
    hovered=index;
    labels[hovered]?.classList.add('highlight');
    highlightedAt=performance.now();
    draw(highlightedAt);
  }
  canvas.onpointermove=event=>{
    const index=hitTest(canvas,event);
    canvas.style.cursor=index<0?'':'pointer';
    highlight(index);
  };
  canvas.onpointerleave=()=>highlight(-1);
  canvas.onclick=event=>labels[hitTest(canvas,event)]?.click();
  labels.forEach((button,index)=>{
    button.onpointerenter=button.onfocus=()=>highlight(index);
    button.onpointerleave=button.onblur=()=>highlight(-1);
  });
  const size=new ResizeObserver(()=>{
    canvas.width=canvas.height=Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio));
    update();
  });
  const visibility=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    update();
  });
  size.observe(canvas);
  visibility.observe(canvas);
  reduced.addEventListener('change',update);
  return ()=>{
    size.disconnect();visibility.disconnect();
    cancelAnimationFrame(frame);
    reduced.removeEventListener('change',update);
  };
}
