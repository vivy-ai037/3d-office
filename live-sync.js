/* Live sync layer (2026-12-28): small additive patch, does not rewrite index.html. See SYNC_LIVE.md. */
(function(){
'use strict';
var style=document.createElement('style');
style.textContent='.quotaBar{background-image:none!important;opacity:1!important}.quotaBar.stale{background-image:none!important;opacity:1!important}';
document.head.appendChild(style);
function quotaColour(p){return p>=50?'#35c759':(p>=20?'#f5c518':'#e5484d');}
function fixQuota(){
 document.querySelectorAll('.quotaBar').forEach(function(bar){
  bar.classList.remove('stale','expired','grey','gray');
  var pct=parseFloat(bar.style.width);
  if(!isNaN(pct)){bar.style.background=quotaColour(pct);bar.style.backgroundImage='none';bar.style.opacity='1';}
 });
 document.querySelectorAll('.quotaMeta,.quotaRow').forEach(function(el){
  el.childNodes.forEach(function(n){if(n.nodeType===3)n.textContent=n.textContent.replace(/\s*[·・-]?\s*(stale|expired)/gi,'');});
 });
}
var panoramaDone=false;
function panorama(){if(panoramaDone)return;var b=document.getElementById('viewFull');if(b){panoramaDone=true;if(!b.classList.contains('active'))b.click();}}
function officeMoveTo(who,x,z){var cmd={who:who,type:'moveTo',x:Number(x),z:Number(z),goto:{x:Number(x),z:Number(z)}};if(window.officeCommands&&window.officeCommands.apply)window.officeCommands.apply(cmd);return cmd;}
window.officeMoveTo=officeMoveTo;window.officeGoto=officeMoveTo;
function wrapCommands(){var oc=window.officeCommands;if(!oc||oc.__liveSyncWrapped||typeof oc.apply!=='function')return;var orig=oc.apply.bind(oc);oc.apply=function(cmd){if(cmd&&(cmd.type==='moveTo'||cmd.action==='moveTo'))cmd=Object.assign({},cmd,{goto:cmd.goto||{x:Number(cmd.x),z:Number(cmd.z)}});return orig(cmd);};oc.__liveSyncWrapped=true;}
var ws=null,wsRetry=0;
function connectWS(){
 if(!/^https?:$/.test(location.protocol))return;
 try{ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');}catch(e){return;}
 ws.onopen=function(){wsRetry=0;window.__officeWS=ws;};
 ws.onmessage=function(ev){var msg;try{msg=JSON.parse(ev.data);}catch(e){return;}var type=msg.type||msg.kind||'';var data=msg.data||msg.payload||msg;try{
  if(type==='command'||type==='commands'){(Array.isArray(data)?data:[data]).forEach(function(c){if(window.officeCommands)window.officeCommands.apply(c);});}
  else if(type==='quota'){if(window.officeQuota&&window.officeQuota.apply)window.officeQuota.apply(data);fixQuota();}
  else if(type==='task'||type==='tasks'||type==='speech'||type==='say'){window.dispatchEvent(new CustomEvent('office:'+type,{detail:data}));if(type==='speech'||type==='say'){var c=Object.assign({},data,{say:data.say||data.text||data.message});if(window.officeCommands)window.officeCommands.apply(c);}}
 }catch(e){}};
 ws.onclose=function(){ws=null;window.__officeWS=null;if(wsRetry<5){wsRetry++;setTimeout(connectWS,2000*wsRetry);}};
 ws.onerror=function(){try{ws.close();}catch(e){}};
}
function tick(){fixQuota();panorama();wrapCommands();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){tick();connectWS();});else{tick();connectWS();}
new MutationObserver(function(){fixQuota();panorama();wrapCommands();}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']});
setInterval(tick,1000);
})();
