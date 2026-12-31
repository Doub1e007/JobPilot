const encoder=new TextEncoder();
const encode=bytes=>{
  const chunks=[];
  for (let offset=0;offset<bytes.length;offset+=32768) chunks.push(String.fromCharCode(...bytes.subarray(offset,offset+32768)));
  return btoa(chunks.join(''));
};
function decode(text,maximum) {
  if (typeof text!=='string' || text.length>maximum*1.4+8 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw Error('加密备份格式无效');
  return Uint8Array.from(atob(text),letter=>letter.charCodeAt(0));
}
async function keyFor(password,salt,usage) {
  const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,{name:'AES-GCM',length:256},false,[usage]);
}
export async function sealBackup(value,password) {
  if (password.length<12 || password.length>1024) throw Error('密码请使用 12 至 1024 个字符');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await keyFor(password,salt,'encrypt');
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('JobPilot/encrypted/1')},key,encoder.encode(JSON.stringify(value)));
  return {format:'JobPilot/encrypted/1',salt:encode(salt),iv:encode(iv),cipher:encode(new Uint8Array(cipher))};
}
export async function openBackup(value,password) {
  if (value?.format!=='JobPilot/encrypted/1') return value;
  if (!password || password.length>1024) throw Error('请输入备份密码');
  const salt=decode(value.salt,16),iv=decode(value.iv,12),cipher=decode(value.cipher,14000000);
  if (salt.length!==16 || iv.length!==12 || cipher.length<16) throw Error('加密备份格式无效');
  try {
    const key=await keyFor(password,salt,'decrypt');
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode('JobPilot/encrypted/1')},key,cipher);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {throw Error('密码不正确或备份已损坏，本地数据未改变');}
}
