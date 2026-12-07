import {Buffer} from 'node:buffer';
// Dependency-free GIF89a encoder. At most 120 frames, 32×32, two colors.
// Repeated LZW clear codes keep the code width fixed and the encoder auditable.
export function historyGif(events,size,palette){
  if(size!==32||events.length>50000||palette.length!==2)throw Error('export_bounds');
  const le=n=>Buffer.from([n&255,(n>>8)&255]);
  const out=[Buffer.from('GIF89a'),le(size),le(size),Buffer.from([0x80,0,0]),...palette.map(s=>Buffer.from(s.slice(1),'hex'))];
  const pixels=new Uint8Array(size*size),frames=[pixels.slice()],stride=Math.max(1,Math.ceil(events.length/118));
  events.forEach((e,i)=>{pixels[e.y*size+e.x]=e.color;if((i+1)%stride===0||i===events.length-1)frames.push(pixels.slice());});
  for(const frame of frames){
    out.push(Buffer.from([0x21,0xf9,4,0]),le(12),Buffer.from([0,0,0x2c]),le(0),le(0),le(size),le(size),Buffer.from([0,2]));
    const codes=[4];for(const color of frame)codes.push(color,4);codes.push(5);
    const bytes=[];let bits=0,packed=0;
    for(const code of codes){packed|=code<<bits;bits+=3;while(bits>=8){bytes.push(packed&255);packed>>=8;bits-=8;}}
    if(bits)bytes.push(packed&255);
    for(let i=0;i<bytes.length;i+=255){const part=bytes.slice(i,i+255);out.push(Buffer.from([part.length]),Buffer.from(part));}
    out.push(Buffer.from([0]));
  }
  out.push(Buffer.from([0x3b]));return Buffer.concat(out);
}
