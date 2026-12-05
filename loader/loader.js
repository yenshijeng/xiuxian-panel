(function(){
/* 滄瀾界修仙面板 載入器 v0.2：從異世界迷宮載入器 v1.3 分支；v0.2 同一對話重新開始時只看最後一則開場白之後 */
if(window.XXS)return;
var URL_='https://yenshijeng.github.io/xiuxian-panel/',SEEN='xx.embed.seen.v1',UIK='xx.embed.ui.v1',OPN='[['+'XXS]]',CLS='[['+'/XXS]]',TAILK='（以上是'+'面板狀態';
function lg(k){try{return localStorage.getItem(k)}catch(e){return null}}
function ls(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function djb(s){var h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h}
var waiting=false,wStart=0,gseen=0,ROLE=new window.URL(location.href).searchParams.get('roleId'),L0=window.luna,timer=null,gone=false,away=false,seen={},order=[],open=lg(UIK)!=='min',frame=null,root=null,histSig='',ready=false,wait={},armed=null;
try{order=JSON.parse(lg(SEEN)||'[]')}catch(e){order=[]}
order.forEach(function(k){seen[k]=1});
function mark(k){if(seen[k])return;seen[k]=1;order.push(k);if(order.length>300)delete seen[order.shift()];ls(SEEN,JSON.stringify(order))}
var CSS='#xx-root{position:fixed;z-index:9999;left:0;top:0;width:100%;height:100%;background:#12161a;overflow:hidden}'+
'#xx-root *{box-sizing:border-box}#xx-root.xx-min{width:auto;height:auto;left:auto;right:10px;top:auto;bottom:120px;background:none;overflow:visible}'+
'#xx-root iframe{display:block;width:100%;height:100%;border:0;background:#12161a}'+
'.xx-fab{min-width:58px;height:58px;padding:0 6px;border-radius:29px;background:#1a2026;border:2px solid #d8b46a;color:#d8b46a;font-size:22px;cursor:pointer;line-height:1}.xx-fab small{display:block;font-size:10px;color:#e6e1d6}'+
'.xx-fab.xx-spin{animation:xxp 1.1s ease-in-out infinite}@keyframes xxp{0%,100%{box-shadow:0 0 0 0 rgba(216,180,106,.7)}50%{box-shadow:0 0 0 10px rgba(216,180,106,0)}}'+
'@media (max-width:700px){#xx-root.xx-min{bottom:calc(90px + env(safe-area-inset-bottom,0px))}}';
function inputEl(){var a=[].slice.call(document.querySelectorAll('textarea.uni-textarea-textarea'));return a.filter(function(el){return el.offsetParent!==null||el.getClientRects().length>0})[0]||a[0]||null}
function ui(){if(!root)return;root.className=open?'':'xx-min';
if(frame)frame.style.display=open?'block':'none';
var fab=root.querySelector('.xx-fab'),sec=waiting?Math.floor((Date.now()-wStart)/1000):0;
if(fab){fab.style.display=open?'none':'block';fab.className='xx-fab'+(waiting?' xx-spin':'');fab.innerHTML=waiting?'⏳<small>'+sec+'s</small>':'☯<small>面板</small>'}}
function wOn(){if(waiting)return;waiting=true;wStart=Date.now();ui();send({t:'busy',on:true})}
function wOff(){if(!waiting)return;waiting=false;ui();send({t:'busy',on:false});setTimeout(histScan,200)}
function setOpen(v){open=v;ls(UIK,v?'open':'min');ui()}
function send(m){try{frame.contentWindow.postMessage(Object.assign({lt:1},m),'*')}catch(e){}}
function fill(text,go,keep,safe){var ta=inputEl();
if(ta&&safe&&String(ta.value||'').trim()&&ta.value!==text)return '輸入框已有草稿，請先送出或清掉草稿再試';
if(!ta){try{navigator.clipboard.writeText(text)}catch(e){}return '找不到聊天輸入框，已改為複製到剪貼簿，請按「回聊天」自行貼上'}
Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,text);
ta.dispatchEvent(new Event('input',{bubbles:true}));
if(go){var clk=function(){var b=document.querySelector('[data-lt="send"]');if(b)b.click()};setTimeout(function(){clk();setTimeout(function(){try{if(ta.isConnected&&ta.value===text){clk();setTimeout(function(){try{if(ta.isConnected&&ta.value===text)send({t:'fillres',s:'沒有自動送出，內容已在聊天輸入框，請按「回聊天」後送出'})}catch(e){}},1200)}}catch(e){}},1200)},150);if(!keep)setOpen(false);return '已送出'}
if(!keep)setOpen(false);return '已填入輸入框，請按送出'}
/* AI 事件區塊 */
var RX=/"protocol"\s*:\s*"xiuxian\/v1"/;
function scan(){if(!ready)return;
var nodes=[].slice.call(document.querySelectorAll('pre code,.xx-ev')).filter(function(c){return !root.contains(c)});
var W=welc().el;
nodes.forEach(function(c){var t=c.textContent||'';if(t.indexOf(OPN)>=0)return;if(!RX.test(t)&&!((' '+(c.className||'')+' ').indexOf(' language-xxs ')>=0&&/"type"\s*:/.test(t)))return;
var mm=c.closest('.message-item,[data-lt="message"]');if(mm&&isUser(mm))return;if(mm&&before(mm,W))return;
var hd=mm?(mm.textContent||'').replace(/\s+/g,'').slice(0,160):'',k=djb(t)+':'+t.length+':'+djb(hd);if(seen[k]||wait[k])return;wait[k]=1;send({t:'events',id:k,text:t})})}
function loreAdd(A,t){var keys=(A.lk||[]).slice(),pool=A.pool||[];if(!pool.length)return{obj:A.obj,keys:keys};var x=String(t||'').replace(/[​\s]/g,''),hit=pool.filter(function(e){return (e.a||[]).some(function(k){return k&&k.length>=2&&x.indexOf(k)>=0})}).slice(0,A.mx||6);if(!hit.length)return{obj:A.obj,keys:keys};
var o=JSON.parse(JSON.stringify(A.obj));hit.forEach(function(e){if(!Array.isArray(o[e.c]))o[e.c]=[];o[e.c].push(e.l);keys.push(e.k)});return{obj:o,keys:keys}}
function blkTxt(el){var c=el.cloneNode(true);[].forEach.call(c.querySelectorAll('br'),function(b){b.replaceWith('\n')});return (c.textContent||'').replace(/\n{3,}/g,'\n\n').trim()}
function isDlg(t){var m0=t.match(/^[「『][^」』]*[」』]/);return (!!m0&&m0[0].length===t.length)||/^[^\s：:「」]{1,10}[：:]\s*[「『]/.test(t)}
function parseMsg(item){var rt=item.querySelector('.message-bubble')||item,out=[];
var els=rt.querySelectorAll('p,hc-btn,hc-collapse,.hc-hr,li');
[].forEach.call(els,function(el){var tg=el.tagName;
if(el.closest('pre,.xx-ev,hc-form,.action-buttons,.message-actions,.thinking-panel,#xx-root'))return;
if(tg!=='HC-COLLAPSE'&&el.closest('hc-collapse'))return;
if(tg!=='HC-BTN'&&el.closest('hc-btn'))return;
if(tg==='HC-BTN'){var t=blkTxt(el);if(t)out.push({k:'btn',s:(el.getAttribute('send')||t),t:t});return}
if(tg==='HC-COLLAPSE'){out.push({k:'col',h:el.getAttribute('title')||'',t:blkTxt(el)});return}
if(el.classList.contains('hc-hr')){out.push({k:'hr'});return}
if(el.classList.contains('hc-h1'))return;
var t2=blkTxt(el);if(!t2)return;
var c=el.classList,k=c.contains('hc-st')?'st':c.contains('hc-d')?'d':c.contains('hc-p')?'p':isDlg(t2)?'d':'p';out.push({k:k,t:t2})});
if(!out.length){var tx=(rt.innerText||'').trim();if(tx)tx.split(/\n+/).forEach(function(l){l=l.trim();if(l)out.push({k:isDlg(l)?'d':'p',t:l})})}
return out}
function vis(a){var on=a.some(function(e){return e.getClientRects().length>0});return on?a.filter(function(e){return e.getClientRects().length>0}):a}
function msgs(sel){return vis([].slice.call(document.querySelectorAll(sel)).filter(function(m){return !root.contains(m)}))}
function isUser(m){return m.classList.contains('is-user')||m.getAttribute('data-lt-role')==='user'}
/* 開場白：同一對話裡重新開始時，舊的一輪留在畫面上，只取最後一則開場白之後；run 是開場白前一則訊息的雜湊，沒有就空字串 */
var WELK='你的仙途'+'，從今天開始';
function allMsgs(){var all=[].slice.call(document.querySelectorAll('.message-item,[data-lt="message"]')).filter(function(m){return !root.contains(m)&&!m.classList.contains('is-system-only')&&!m.classList.contains('summary-message')});return vis(all.filter(function(m){return !all.some(function(o){return o!==m&&o.contains(m)})}))}
function welc(){var all=allMsgs(),i=-1;for(var j=all.length-1;j>=0;j--){var m=all[j];if(!isUser(m)&&((m.querySelector('.message-bubble')||m).innerText||'').indexOf(WELK)>=0){i=j;break}}
var run='';if(i>0){var pv=all[i-1];run=String(djb(((pv.querySelector('.message-bubble')||pv).innerText||'').replace(/\s+/g,'').slice(0,300)))}return {all:all,i:i,el:i>=0?all[i]:null,run:run}}
function before(m,w){return !!(w&&m&&m!==w&&(m.compareDocumentPosition(w)&Node.DOCUMENT_POSITION_FOLLOWING))}
function userText(m){var rt=m.querySelector('.message-bubble')||m,t=(rt.innerText||'').trim(),i=t.indexOf(OPN);if(i>=0)t=t.slice(0,i);i=t.indexOf(TAILK);if(i>=0)t=t.slice(0,i);return t.replace(/🧭\s*已附面板狀態/g,'').trim()}
/* 整段對話：最近 40 則交給面板畫劇情串流 */
function histScan(){if(!ready)return;
var w=welc(),all=w.i>0?w.all.slice(w.i):w.all;
var items=[];all.slice(-40).forEach(function(m){if(isUser(m)){var t=userText(m);if(t)items.push({r:'u',t:t})}else{var b=parseMsg(m);if(b.length)items.push({r:'a',b:b})}});
var sig=djb(JSON.stringify(items))+':'+items.length;
if(sig!==histSig){histSig=sig;send({t:'hist',items:items,busy:waiting})}}
/* 對話 ID：沿用 v1.3 */
function cvWalkV(vn,d,o){if(!vn||d>400||typeof vn!=='object')return;if(vn.component){cvWalkI(vn.component,d+1,o);return}if(vn.suspense&&vn.suspense.activeBranch)cvWalkV(vn.suspense.activeBranch,d+1,o);if(Array.isArray(vn.children))for(var i=0;i<vn.children.length;i++)cvWalkV(vn.children[i],d+1,o)}
function cvWalkI(ins,d,o){if(!ins||d>400)return;var n=ins.type&&(ins.type.name||ins.type.__name);if(n==='rw-chatDetail'&&ins.props&&ins.props.conversationId)o.push(ins);cvWalkV(ins.subTree,d+1,o)}
function convVue(){try{var a=document.querySelector('#app'),r=a&&a.__vue_app__&&a.__vue_app__._instance;if(!r)return '';var o=[];cvWalkI(r,0,o);if(!o.length)return '';var v=o.filter(function(x){var el=x.subTree&&x.subTree.el;return el&&el.isConnected&&(!el.getClientRects||el.nodeType!==1||el.getClientRects().length>0)});var id=String((v[v.length-1]||o[o.length-1]).props.conversationId);if(id)window.__xxVueLast=id;return id}catch(e){return ''}}
function netHook(){if(window.__xxNetHook)return;window.__xxNetHook=1;var P=XMLHttpRequest.prototype,O=P.open,S=P.send,re=/conversation[_-]?id["']?\s*[:=]\s*["']?([0-9a-f-]{36})/i;function rec(id){if(id){var cv=convVue()||window.__xxVueLast||'';window.__xxNet={id:id,vue:cv,at:Date.now()}}}P.open=function(m,u){this.__xxu=String(u||'');return O.apply(this,arguments)};P.send=function(b){var x=this,u=x.__xxu||'';try{if(u.indexOf('/role/loadConversation')>=0){var m=(u+' '+(typeof b==='string'?b:'')).match(re);if(m)rec(m[1])}else if(u.indexOf('/conversation/saveAndStartNew')>=0){x.addEventListener('load',function(){try{var t=String(x.responseText||''),j=JSON.parse(t),d=j&&(j.data||j.result)||{},id=d.conversationId||(t.match(re)||[])[1];rec(id)}catch(e){}})}}catch(e){}return S.apply(this,arguments)}}
function convId(){var v=convVue(),n=window.__xxNet;if(n&&n.id&&n.vue===v)return n.id;return v}
var cvLast=null,cvPrev='',cvN=0;function convWatch(force){if(!ready)return;var ai=msgs('.message-item.is-ai,[data-lt="message"][data-lt-role="ai"]').length;if(!ai)return;var id=convId(),w=welc(),u=(w.i>0?w.all.slice(w.i):w.all).filter(isUser).length,k=id+'|'+(u>0?1:0)+'|'+w.run;if(k!==cvPrev){cvPrev=k;cvN=0}cvN++;if(cvN<2)return;if(!force&&k===cvLast)return;cvLast=k;send({t:'conv',id:id,u:u,run:w.run})}
function onMsg(e){var d=e.data;if(!d||d.lt!==1||!frame||e.source!==frame.contentWindow)return;
if(d.t==='hello'){ready=true;cvLast=null;histSig='';setTimeout(histScan,300);setTimeout(function(){convWatch(true)},1200)}
else if(d.t==='min')setOpen(false);
else if(d.t==='fill')send({t:'fillres',s:fill(d.text,d.send,d.keep,d.safe)});
else if(d.t==='arm'){armed=d.off?null:{obj:d.obj,tail:d.tail,pool:Array.isArray(d.pool)?d.pool:[],lk:Array.isArray(d.lk)?d.lk:[],mx:d.mx|0||6}}
else if(d.t==='ingested'){delete wait[d.id];if(d.status==='later')return;mark(d.id)}}
window.addEventListener('message',onMsg);
function dispose(){if(gone)return;gone=true;clearInterval(timer);window.removeEventListener('message',onMsg);armed=null;try{if(L0&&L0.beforeSend)L0.beforeSend(null)}catch(e){}try{root&&root.remove()}catch(e){}if(window.XXS&&window.XXS.dispose===dispose)delete window.XXS}
var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
root=document.createElement('div');root.id='xx-root';
root.innerHTML='<button class="xx-fab" data-a="open"></button>';
frame=document.createElement('iframe');frame.setAttribute('title','xiuxian-panel');frame.src=URL_+(URL_.indexOf('?')<0?'?':'&')+'_='+Date.now();
root.insertBefore(frame,root.firstChild);
root.addEventListener('click',function(e){var a=e.target.closest('[data-a]');if(a)setOpen(true)});
document.body.appendChild(root);ui();try{netHook()}catch(e){}
window.XXS={ver:'0.2',dispose:dispose};
try{if(window.luna){
if(typeof luna.beforeSend==='function')luna.beforeSend(function(t){try{
if(typeof t!=='string'||!t.trim()||t.indexOf(OPN)>=0||!armed)return t;
var L=loreAdd(armed,t),out=t+'\n\n'+OPN+JSON.stringify(L.obj)+CLS+armed.tail;send({t:'consumed',lore:L.keys});wOn();return out}catch(e){return t}});
if(typeof luna.on==='function')luna.on('dispose',dispose);
if(typeof luna.on==='function')try{luna.on('conversation:switch',function(){cvLast=null;histSig='';setTimeout(function(){convWatch(true);histScan()},600)})}catch(e){}
if(typeof luna.on==='function')luna.on('message:done',function(){wOff();setTimeout(function(){try{scan();histScan()}catch(e){}},300)})}}catch(e){}
function thinking(){try{var L=document.querySelectorAll('uni-text span');for(var i=L.length-1;i>=0;i--){if((L[i].textContent||'').trim()==='思考'+'中')return true}}catch(e){}return false}
timer=setInterval(function(){try{var r=new window.URL(location.href).searchParams.get('roleId');if(r&&ROLE&&r!==ROLE){dispose();return}
if(!r){if(!away){away=true;if(root)root.style.display='none'}return}
if(away){away=false;cvLast=null;histSig=''}
if(root)root.style.display=location.pathname.indexOf('historySelect')<0?'':'none';
if(!root.isConnected){dispose();return}
var g=document.body.innerText.indexOf('正在'+'回覆')>=0||thinking()||!!document.querySelector('[data-lt="send"].is-stop');if(g){gseen=Date.now();wOn()}else if(waiting&&Date.now()-gseen>2500&&Date.now()-wStart>3000)wOff();if(waiting)ui();
if(!document.hidden){scan();histScan();convWatch()}}catch(e){}},1000);
})();
