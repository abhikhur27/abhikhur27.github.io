export async function readBoundedText(response,limit) {
 if(!Number.isSafeInteger(limit)||limit<1||limit>2000000)throw new Error('Invalid body limit');
 if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw new Error('Response too large');}
 if(!response.body)return '';
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('Response too large');}text+=decoder.decode(value,{stream:true});}
  return text+decoder.decode();
 }finally{reader.releaseLock();}
}
