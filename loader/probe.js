(function(){
/* XMLV3 驗證探針：檢查版面規則能否執行、AI 回覆的畫面結構、cg 生圖結果 */
if(window.XXP)return;window.XXP=1;
var box=document.createElement('div');
box.style.cssText='position:fixed;right:8px;top:70px;z-index:2147483000;width:340px;max-height:70vh;overflow:auto;background:#101418;color:#e6e1d6;border:2px solid #d8b46a;border-radius:10px;padding:8px;font:12px/1.5 sans-serif';
box.innerHTML='<b style="color:#d8b46a">🔍 驗證探針（版面規則已執行）</b><div id="xxp-st"></div>'+
'<div style="display:flex;gap:4px;flex-wrap:wrap;margin:6px 0"><button id="xxp-cov">覆蓋畫面：關</button><button id="xxp-dom">抓取最新 AI 回覆結構</button><button id="xxp-cp">複製</button></div>'+
'<textarea id="xxp-out" style="width:100%;height:160px;background:#000;color:#9fd;font:11px monospace"></textarea>';
document.body.appendChild(box);
var cov=null;
function q(id){return document.getElementById(id)}
q('xxp-cov').onclick=function(){if(cov){cov.remove();cov=null;this.textContent='覆蓋畫面：關';return}
cov=document.createElement('div');cov.style.cssText='position:fixed;inset:0;z-index:2147482000;background:rgba(10,14,18,.97);color:#d8b46a;display:flex;align-items:center;justify-content:center;font-size:20px';cov.textContent='覆蓋中：模擬全接管面板（聊天畫面在下面）';document.body.appendChild(cov);this.textContent='覆蓋畫面：開'};
function ais(){var a=[].slice.call(document.querySelectorAll('.message-item.is-ai,[data-lt="message"][data-lt-role="ai"]'));var v=a.filter(function(e){return e.getClientRects().length>0});return v.length?v:a}
function tags(el){var m={};[].forEach.call(el.querySelectorAll('*'),function(x){var k=x.tagName.toLowerCase()+(x.className&&typeof x.className==='string'?'.'+x.className.trim().split(/\s+/).slice(0,2).join('.'):'');m[k]=(m[k]||0)+1});return Object.keys(m).slice(0,60).join(' | ')}
function imgs(el){return [].slice.call(el.querySelectorAll('img')).map(function(i){return i.src.slice(0,120)+' ['+i.naturalWidth+'x'+i.naturalHeight+']'})}
function cgs(el){return [].slice.call(el.querySelectorAll('[class*="cg"],[data-cg],cg,[class*="vn"]')).map(function(c){return c.tagName.toLowerCase()+'.'+(c.className||'')+' text='+(c.textContent||'').trim().slice(0,40)})}
setInterval(function(){try{var a=ais(),m=a[a.length-1];
var L=window.luna,lk=L?Object.keys(L).join(','):'無';
q('xxp-st').innerHTML='AI 訊息數：'+a.length+'<br>luna：'+lk+'<br>最新回覆 img：'+(m?imgs(m).length:0)+'　cg 類元素：'+(m?cgs(m).length:0)+'<br>pre/code 數：'+(m?m.querySelectorAll('pre,code').length:0);
}catch(e){q('xxp-st').textContent='錯誤：'+e.message}},2000);
q('xxp-dom').onclick=function(){var a=ais(),m=a[a.length-1];if(!m){q('xxp-out').value='找不到 AI 訊息';return}
var h=m.outerHTML.replace(/\s+/g,' ');
q('xxp-out').value='【標籤統計】'+tags(m)+'\n\n【img】'+imgs(m).join('\n')+'\n\n【cg 類】'+cgs(m).join('\n')+'\n\n【innerText 前 400 字】'+(m.innerText||'').slice(0,400)+'\n\n【outerHTML 前 6000 字】'+h.slice(0,6000)};
q('xxp-cp').onclick=function(){var t=q('xxp-out');t.select();try{navigator.clipboard.writeText(t.value)}catch(e){document.execCommand('copy')}this.textContent='已複製'};
})();
