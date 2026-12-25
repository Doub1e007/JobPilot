import { env, Tensor, InferenceSession } from 'onnxruntime-web/wasm';
import { readingOrder } from './resume-layout.js';

const base=new URL('/ocr/',self.location.origin).href;
env.wasm.wasmPaths=base;
env.wasm.numThreads=1;
let models;
async function load() {
  const detector=await InferenceSession.create(base+'ch_PP-OCRv4_det_infer.onnx');
  const reader=await InferenceSession.create(base+'ch_PP-OCRv4_rec_infer.onnx');
  const response=await fetch(base+'ppocr_keys_v1.txt');
  if (!response.ok) throw Error('无法读取字典');
  return {detector,reader,keys:['',...(await response.text()).trimEnd().split(/\r?\n/),' ']};
}

async function run(model,source,width,height,region) {
  const canvas=new OffscreenCanvas(width,height);
  const context=canvas.getContext('2d');
  context.fillStyle='white';
  context.fillRect(0,0,width,height);
  context.drawImage(source,...region,0,0,width,height);
  const pixels=context.getImageData(0,0,width,height).data;
  const size=width*height;
  const tensor=new Float32Array(size*3);
  const means=height===48?[.5,.5,.5]:[.485,.456,.406];
  const deviations=height===48?[.5,.5,.5]:[.229,.224,.225];
  for (let channel=0;channel<3;channel++) {
    for (let index=0;index<size;index++) {
      tensor[channel*size+index]=(pixels[index*4+2-channel]/255-means[channel])/deviations[channel];
    }
  }
  const input=new Tensor('float32',tensor,[1,3,height,width]);
  const output=await model.run({[model.inputNames[0]]:input});
  return output[model.outputNames[0]];
}

function regions({data,dims},source) {
  const [height,width]=dims.slice(-2);
  const queue=new Int32Array(width*height);
  const boxes=[];
  for (let start=0;start<data.length;start++) {
    if (data[start]<.32) continue;
    let left=width,right=0,top=height,bottom=0,count=1;
    queue[0]=start;
    data[start]=0;
    for (let cursor=0;cursor<count;cursor++) {
      const position=queue[cursor];
      const column=position%width,row=Math.floor(position/width);
      left=Math.min(left,column);right=Math.max(right,column);
      top=Math.min(top,row);bottom=Math.max(bottom,row);
      for (const next of [position-1,position+1,position-width,position+width]) {
        if (data[next]>=.32) {data[next]=0;queue[count++]=next;}
      }
    }
    if (count<12 || right-left<3 || bottom-top<2) continue;
    const margin=Math.min((bottom-top+1)*.62,(right-left+1)*.5);
    const scaleX=source.width/width,scaleY=source.height/height;
    boxes.push({left:left/width,right:right/width,mid:(top+bottom)/2,height:bottom-top,
      crop:[(left-margin)*scaleX,(top-margin)*scaleY,(right-left+1+2*margin)*scaleX,(bottom-top+1+2*margin)*scaleY]});
    if (boxes.length>600) throw Error('页面文字区域过多');
  }
  return boxes;
}

function decode({data,dims},keys) {
  const classes=dims.at(-1);
  let text='',previous=0,confidence=0,count=0;
  for (let offset=0;offset<data.length;offset+=classes) {
    let best=0;
    for (let index=1;index<classes;index++) if (data[offset+index]>data[offset+best]) best=index;
    if (best && best!==previous && keys[best]) {
      text+=keys[best];confidence+=data[offset+best];count++;
    }
    previous=best;
  }
  return {text:text.trim(),score:confidence/(count||1)};
}


self.onmessage=async ({data:source})=>{
  try {
    models??=await load();
    const {detector,reader,keys}=models;
    const scale=Math.min(1,1600/Math.max(source.width,source.height));
    const round=value=>Math.max(32,Math.round(value*scale/32)*32);
    const map=await run(detector,source,round(source.width),round(source.height),[0,0,source.width,source.height]);
    const boxes=regions(map,source);
    const lines=[];
    for (const [index,box] of boxes.entries()) {
      const width=Math.max(12,Math.min(3200,Math.round(48*box.crop[2]/box.crop[3])));
      const line=decode(await run(reader,source,width,48,box.crop),keys);
      if (line.text && line.score>.45) lines.push({...box,...line});
      if (index%5===0) self.postMessage({progress:`识别文字 ${index+1}/${boxes.length}`});
    }
    const suspect=lines.filter(line=>line.score<.87 || (line.right-line.left<.04 && /^[^\d\s]$/u.test(line.text)));
    self.postMessage({text:readingOrder(lines,map.dims.at(-1)).join('\n'),uncertain:suspect.map(line=>line.text)});
  } catch (error) {self.postMessage({error:error.message});}
  finally {source.close();}
};
