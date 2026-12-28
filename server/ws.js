'use strict';
/* Zero-dependency WebSocket push (Live sync 2026-12-28).
   Pushes commands/quota/tasks/speech snapshots when data changes;
   HTTP polling in index.html remains the fallback. No secrets. */
const crypto=require('crypto');
function frame(text){
 const data=Buffer.from(text);let head;
 if(data.length<126){head=Buffer.alloc(2);head[1]=data.length;}
 else if(data.length<65536){head=Buffer.alloc(4);head[1]=126;head.writeUInt16BE(data.length,2);}
 else{head=Buffer.alloc(10);head[1]=127;head.writeBigUInt64BE(BigInt(data.length),2);}
 head[0]=0x81;return Buffer.concat([head,data]);
}
function attach(server,getSnapshot){
 const clients=new Set();let last='';
 function broadcast(){
  let snap;try{snap=getSnapshot();}catch(e){return;}
  const messages=[];
  if(snap.commands)messages.push({type:'commands',data:snap.commands});
  if(snap.quota)messages.push({type:'quota',data:snap.quota});
  if(snap.tasks)messages.push({type:'tasks',data:snap.tasks});
  if(snap.speech)messages.push({type:'speech',data:snap.speech});
  const key=JSON.stringify(messages);
  if(key===last)return;last=key;
  for(const m of messages){const f=frame(JSON.stringify(m));for(const s of clients){try{s.write(f);}catch(e){clients.delete(s);}}}
 }
 server.on('upgrade',(req,socket)=>{
  if(!req.url||!req.url.startsWith('/ws')){socket.destroy();return;}
  const key=req.headers['sec-websocket-key'];if(!key){socket.destroy();return;}
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  clients.add(socket);last='';broadcast();
  socket.on('data',()=>{});
  socket.on('close',()=>clients.delete(socket));
  socket.on('error',()=>clients.delete(socket));
 });
 const timer=setInterval(broadcast,1000);
 if(timer.unref)timer.unref();
 return{broadcast,clients};
}
module.exports={attach};
