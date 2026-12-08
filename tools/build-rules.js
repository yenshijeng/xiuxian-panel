/* 產生版面規則 loader/rules.json：只放一小段，載入 GitHub Pages 上的 loader/loader.js（每 10 分鐘換一次快取參數）。
 * 之後改載入器只要 push，不必改版面規則。用法：node tools/build-rules.js */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), out = path.join(root, 'loader/rules.json');
var LOADER = 'https://yenshijeng.github.io/xiuxian-panel/loader/loader.js';
var old = JSON.parse(fs.readFileSync(out, 'utf8'));
var js = "this.onerror=null;window.XX_LOADER=1;if(!window.XXS&&!document.getElementById('xx-ld')){var s=document.createElement('script');s.id='xx-ld';s.src='" + LOADER + "?v='+Math.floor(Date.now()/600000);s.onload=function(){s.remove()};s.onerror=function(){s.remove()};document.head.appendChild(s)}";
old[0].replace = '<span hidden></span><img src="data:," alt="" style="display:none" onerror="' + js + '">';
fs.writeFileSync(out, JSON.stringify(old, null, 2));
console.log('寫入 loader/rules.json', fs.statSync(out).size, 'bytes');
