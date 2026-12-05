export function rgb(color) {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('请选择六位 RGB 颜色。');
  return [1,3,5].map(index => Number.parseInt(color.slice(index,index+2),16));
}

function linear(channel) {
  const n=channel/255;
  return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
}

export function luminance(color) {
  const [red,green,blue]=rgb(color).map(linear);
  return .2126*red+.7152*green+.0722*blue;
}

export function ratio(foreground,background) {
  const a=luminance(foreground),b=luminance(background);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

export function criteria(value,role='body') {
  if(!['body','large','ui'].includes(role))throw new Error('请选择文字或非文字界面口径。');
  const baseline=role==='body'?4.5:3;
  const enhanced=role==='body'?7:role==='large'?4.5:null;
  return {value,baseline,enhanced,pass:value>=baseline,passEnhanced:enhanced!==null?value>=enhanced:null};
}

export function readableBackground(foreground) {
  const dark=ratio(foreground,'#000000'), light=ratio(foreground,'#ffffff');
  return dark>light?{color:'#000000',ratio:dark}:{color:'#ffffff',ratio:light};
}

export function computedColor(text) {
  const trimmed=text.trim();
  const pair=/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(1(?:\.0+)?))?\s*\)$/i.exec(trimmed);
  if(!pair)return;
  const channels=pair.slice(1,4).map(Number);
  if(channels.some(channel=>channel>255))return;
  return '#'+channels.map(channel=>channel.toString(16).padStart(2,'0')).join('');
}

export function solidPair(target,view) {
  const color=computedColor(view.getComputedStyle(target).color);
  if(!color)return;
  for(let candidate=target; candidate; candidate=candidate.parentElement){
    const appearance=view.getComputedStyle(candidate);
    if(appearance.backgroundImage!=='none'||Number(appearance.opacity)!==1)return;
    const background=computedColor(appearance.backgroundColor);
    if(background)return {foreground:color,background};
    if(appearance.backgroundColor!=='rgba(0, 0, 0, 0)')return;
  }
  return {foreground:color,background:'#ffffff'};
}
