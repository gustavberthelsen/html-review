/*! Hazeglow v0.6.1 (core) | MIT License | Copyright (c) 2026 Jakub Šalmík | hazeglow.dev
   Vendored, unmodified apart from packaging. Built from the official npm package hazeglow@0.6.1
   (integrity sha512-eN4TtGTwKJBXeofM8GZphzR1eyyPJhZq+sSyKAWAlx7aQLBDIGTvV0SvEQ9xiyi/KbZ3l4nt99g7sLzrQk97pg==)
   with esbuild 0.25.10: dist/core.mjs re-exporting createRenderer, parseConfig, resolveConfig, hexToOklab, toHex,
   bundled as a classic script that defines window.Hazeglow (--format=iife --global-name=Hazeglow --minify).

   MIT License. Copyright (c) 2026 Jakub Šalmík.
   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
   permit persons to whom the Software is furnished to do so, subject to the following conditions:
   The above copyright notice and this permission notice shall be included in all copies or substantial portions of
   the Software.
   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
   TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE. */
var Hazeglow=(()=>{var ce=Object.defineProperty;var mt=Object.getOwnPropertyDescriptor;var dt=Object.getOwnPropertyNames;var ht=Object.prototype.hasOwnProperty;var gt=(e,r)=>{for(var t in r)ce(e,t,{get:r[t],enumerable:!0})},_t=(e,r,t,n)=>{if(r&&typeof r=="object"||typeof r=="function")for(let o of dt(r))!ht.call(e,o)&&o!==t&&ce(e,o,{get:()=>r[o],enumerable:!(n=mt(r,o))||n.enumerable});return e};var xt=e=>_t(ce({},"__esModule",{value:!0}),e);var gr={};gt(gr,{createRenderer:()=>st,hexToOklab:()=>D,parseConfig:()=>Ve,resolveConfig:()=>tt,toHex:()=>ze});var vt=/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;function W(e){return typeof e=="string"&&vt.test(e)}function Et(e){if(!W(e))return null;let r=e.slice(1),t=r.length===3?r.replace(/./g,"$&$&"):r,n=Number.parseInt(t,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}function ee(e){return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}function ze(e){return`#${e.map(r=>Math.round(Math.min(1,Math.max(0,r))*255).toString(16).padStart(2,"0")).join("")}`}function $([e,r,t]){let n=Math.cbrt(.4122214708*e+.5363325363*r+.0514459929*t),o=Math.cbrt(.2119034982*e+.6806995451*r+.1073969566*t),l=Math.cbrt(.0883024619*e+.2817188376*r+.6299787005*t);return[.2104542553*n+.793617785*o-.0040720468*l,1.9779984951*n-2.428592205*o+.4505937099*l,.0259040371*n+.7827717662*o-.808675766*l]}function D(e){var t;let r=(t=Et(e))!=null?t:[0,0,0];return $([ee(r[0]),ee(r[1]),ee(r[2])])}var he=/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i,bt=/(deg|grad|rad|turn)$/i,St=/^--[A-Za-z0-9_-]+$/,xe=/[ \t\n\r\f]+/,Tt=/^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/i,ve=/^none$/i,De=/[^\t\n\f\r\x20-\x7e]/,yt=8,At=[[3.2409699419045213,-1.5373831775700935,-.4986107602930033],[-.9692436362808798,1.8759675015077206,.04155505740717561],[.05563007969699361,-.20397695888897657,1.0569715142428786]],Pt=[[.48657094864821626,.26566769316909294,.1982172852343625],[.22897456406974884,.6917385218365062,.079286914093745],[0,.045113381858902575,1.0439443689009757]],wt=[[.5766690429101308,.18555823790654627,.18822864623499472],[.29734497525053616,.627363566255466,.07529145849399789],[.027031361386412378,.07068885253582714,.9913375368376389]],Ft=[[.6369580483012913,.14461690358620838,.16888097516417205],[.26270021201126703,.677998071518871,.059301716469861945],[0,.028072693049087508,1.0609850577107909]],Mt=[[.7977666449006423,.13518129740053308,.0313477341283922],[.2880748288194013,.711835234241873,8993693872564e-17],[0,0,.8251046025104602]],Nt=[[.955473421488075,-.02309845494876471,.06325924320057072],[-.0283697093338637,1.0099953980813041,.021041441191917323],[.012314014864481998,-.020507649298898964,1.330365926242124]],we=[.9642956764295677,1,.8251046025104602],Z=903.2962962962963,fe=.008856451679035631;function _(e,r){if(ve.test(e))return 0;if(e.endsWith("%")){let n=e.slice(0,-1);if(!he.test(n))return null;let o=Number(n)/100*r;return Number.isFinite(o)?o:null}if(!he.test(e))return null;let t=Number(e);return Number.isFinite(t)?t:null}function He(e){if(ve.test(e))return 0;let r=bt.exec(e),t=r?e.slice(0,-r[0].length):e;if(!he.test(t))return null;let n=Number(t);if(!Number.isFinite(n))return null;let o=r?r[0].toLowerCase():"deg",l=n;return o==="deg"?l=n*Math.PI/180:o==="grad"?l=n*Math.PI/200:o==="turn"&&(l=n*2*Math.PI),Number.isFinite(l)?l:null}function ke(e){if(De.test(e))return null;let r=e.indexOf("(");return r<0||!e.endsWith(")")?null:{name:e.slice(0,r).toLowerCase(),inner:e.slice(r+1,-1)}}function Ct(e){return!xe.test(e)&&_(e,1)!==null}function k(e){let r=e.split("/");if(r.length>2)return null;let t=r[0].trim().split(xe);return r.length===2&&!Ct(r[1].trim())?null:t}function K(e,r,t){return Math.min(t,Math.max(r,e))}function Ue(e,r){let t=Math.max(0,e);return[t*Math.cos(r),t*Math.sin(r)]}function Be(e){let r=k(e);if(!r||r.length!==3)return null;let t=_(r[0],1),n=_(r[1],.4),o=He(r[2]);if(t===null||n===null||o===null)return null;let[l,i]=Ue(n,o);return[K(t,0,1),l,i]}function te(e){let r=ke(e);return r&&r.name==="oklch"?Be(r.inner):null}function Y(e){if(De.test(e)||e.slice(0,4).toLowerCase()!=="var("||!e.endsWith(")"))return null;let r=e.slice(4,-1),t=r.indexOf(","),n=(t<0?r:r.slice(0,t)).trim();return St.test(n)?{name:n,fallback:t<0?null:r.slice(t+1).trim()}:null}function Ge(e,r){if(W(e)||te(e))return!0;let t=Y(e);return!t||r>=yt?!1:t.fallback===null||Ge(t.fallback,r+1)}function V(e){return typeof e=="string"&&Ge(e,0)}function z(e,r){return e.map(t=>t.reduce((n,o,l)=>n+o*r[l],0))}function Rt(e,r){return e<0?-r(-e):r(e)}function Fe(e){return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}function It(e){return e**2.19921875}function Lt(e){return e<=.03125?e/16:e**1.8}function Ot(e){return e<.08124285829863151?e/4.5:((e+.09929682680944008)/1.09929682680944)**2.2222222222222223}function X(e){return $(z(At,e))}function ge(e){return X(z(Nt,e))}function Xe(e,r,t){let n=(e+16)/116,o=r/500+n,l=n-t/200,i=o**3,f=l**3,s=i>fe?i:(116*o-16)/Z,v=e>Z*fe?n**3:e/Z,c=f>fe?f:(116*l-16)/Z;return ge([s*we[0],v,c*we[2]])}function zt(e){let r=k(e);if(!r||r.length!==3)return null;let t=_(r[0],100),n=_(r[1],125),o=_(r[2],125);return t===null||n===null||o===null?null:Xe(K(t,0,100),n,o)}function Dt(e){let r=k(e);if(!r||r.length!==3)return null;let t=_(r[0],100),n=_(r[1],150),o=He(r[2]);if(t===null||n===null||o===null)return null;let[l,i]=Ue(n,o);return Xe(K(t,0,100),l,i)}function Ht(e){let r=k(e);if(!r||r.length!==3)return null;let t=_(r[0],1),n=_(r[1],.4),o=_(r[2],.4);return t===null||n===null||o===null?null:[K(t,0,1),n,o]}function kt(e){let r=k(e);if(!r||r.length!==4)return null;let t=r[0].toLowerCase(),n=[1,2,3].map(i=>_(r[i],1));if(n.some(i=>i===null))return null;let o=n,l=i=>o.map(f=>Rt(f,i));return t==="srgb"?$(l(Fe)):t==="srgb-linear"?$(o):t==="display-p3"?X(z(Pt,l(Fe))):t==="a98-rgb"?X(z(wt,l(It))):t==="rec2020"?X(z(Ft,l(Ot))):t==="prophoto-rgb"?ge(z(Mt,l(Lt))):t==="xyz"||t==="xyz-d65"?X(o):t==="xyz-d50"?ge(o):null}function We(e){let r=_(e,255);return r===null?null:K(r,0,255)}function $e(e){let[r,t,n]=e.map(o=>ee(o/255));return $([r,t,n])}function Ut(e){let r=e.split(",").map(l=>l.trim());if(r.length!==3&&r.length!==4||r.some(l=>l===""||xe.test(l)||ve.test(l)))return null;let t=r.slice(0,3),n=t.filter(l=>l.endsWith("%")).length;if(n!==0&&n!==3||r.length===4&&_(r[3],1)===null)return null;let o=t.map(We);return o.some(l=>l===null)?null:$e(o)}function Bt(e){if(e.includes(","))return Ut(e);let r=k(e);if(!r||r.length!==3)return null;let t=r.map(We);return t.some(n=>n===null)?null:$e(t)}function Gt(e){return Tt.test(e)?D(e.slice(0,e.length===5?4:7)):W(e)?D(e):null}function Me(e){if(e.startsWith("#"))return Gt(e);let r=ke(e);if(!r)return null;let{name:t,inner:n}=r;return t==="rgb"||t==="rgba"?Bt(n):t==="oklch"?Be(n):t==="oklab"?Ht(n):t==="lab"?zt(n):t==="lch"?Dt(n):t==="color"?kt(n):null}function se(e,r){return String(Number(e.toFixed(r)))}function Xt(e){let[r,t,n]=e,o=Number(Math.hypot(t,n).toFixed(4)),l=Math.atan2(n,t)*180/Math.PI;l<0&&(l+=360);let i=Number(l.toFixed(2)),f=o===0||i>=360?0:i;return`oklch(${se(r,4)} ${se(o,4)} ${se(f,2)})`}var Ye=["pill","band","blob","ring","mesh"],qe=["none","drift","breathe","flow"],Ke=["none","dither","ascii","halftone","pixelate","glass"],Wt=["pull","push"],$t=2,re=10,M=16,d={center:[0,1],size:[0,1.5],roundness:[0,1],softness:[0,1],rotation:[0,360],rampDirection:[0,1],angle:[0,360],warp:[0,1],warpScale:[.5,4],grain:[0,1],speed:[0,2],loop:[0,30],hover:[0,1],effectSize:[2,64],effectAmount:[0,1]},ie={version:1,seed:1,shape:"pill",center:[.5,.42],size:[.86,.6],roundness:.7,softness:.5,rotation:0,rampDirection:.9,angle:90,warp:.06,warpScale:1,palette:["#6a3df5","#35aef2","#c9a0e8","#f59a22","#3a5cf5","#5a28e8"],background:"#000000",mesh:[],grain:.3,motion:"drift",speed:1,loop:0,hover:0,hoverMode:"pull",effect:"none",effectSize:8,effectAmount:.5};function q(e,[r,t]){return Math.min(t,Math.max(r,e))}function H(e){return typeof e=="number"&&Number.isFinite(e)}function x(e,r,t){return H(e)?q(e,t):r}function Ne(e,r,t){if(!Array.isArray(e)||e.length!==2)return[r[0],r[1]];let[n,o]=e;return!H(n)||!H(o)?[r[0],r[1]]:[q(n,t),q(o,t)]}function J(e,r,t){return r.includes(e)?e:t}function Ce(e){let r=ie.palette;return r[Math.min(e,r.length-1)]}function Yt(e){if(!Array.isArray(e))return[...ie.palette];let r=e.slice(0,re).map((t,n)=>V(t)?t:Ce(n));for(;r.length<$t;)r.push(Ce(r.length));return r}function qt(e){if(!Array.isArray(e))return[];let r=[];for(let t of e){if(r.length===M)break;if(!Array.isArray(t)||t.length!==3)continue;let[n,o,l]=t;!H(n)||!H(o)||!V(l)||r.push([q(n,d.center),q(o,d.center),l])}return r}function Ve(e){let r=typeof e=="object"&&e!==null?e:{},t=ie;return{version:1,seed:H(r.seed)?Math.floor(r.seed)>>>0:t.seed,shape:J(r.shape,Ye,t.shape),center:Ne(r.center,t.center,d.center),size:Ne(r.size,t.size,d.size),roundness:x(r.roundness,t.roundness,d.roundness),softness:x(r.softness,t.softness,d.softness),rotation:x(r.rotation,t.rotation,d.rotation),rampDirection:x(r.rampDirection,t.rampDirection,d.rampDirection),angle:x(r.angle,t.angle,d.angle),warp:x(r.warp,t.warp,d.warp),warpScale:x(r.warpScale,t.warpScale,d.warpScale),palette:Yt(r.palette),background:V(r.background)?r.background:t.background,mesh:qt(r.mesh),grain:x(r.grain,t.grain,d.grain),motion:J(r.motion,qe,t.motion),speed:x(r.speed,t.speed,d.speed),loop:x(r.loop,t.loop,d.loop),hover:x(r.hover,t.hover,d.hover),hoverMode:J(r.hoverMode,Wt,t.hoverMode),effect:J(r.effect,Ke,t.effect),effectSize:x(r.effectSize,t.effectSize,d.effectSize),effectAmount:x(r.effectAmount,t.effectAmount,d.effectAmount)}}function Kt(e){let r=e>>>0;return()=>{r=r+1831565813>>>0;let t=Math.imul(r^r>>>15,1|r);return t=t+Math.imul(t^t>>>7,61|t)^t,((t^t>>>14)>>>0)/4294967296}}var je={dusk:{colors:["#6a3df5","#35aef2","#c9a0e8","#f59a22","#3a5cf5","#5a28e8"],backgrounds:["#05030f","#0a0828"]},pearl:{colors:["#b3c4f2","#c2c4ee","#d2c0e6","#eda424","#ee9cc4","#2f4de0"],backgrounds:["#02030c","#0b1030"]},ember:{colors:["#1d2c44","#5b6f8a","#a9a39c","#f58220","#ea4f08"],backgrounds:["#0a0402","#120a08"]},horizon:{colors:["#050e7a","#1232e0","#2a52f0","#8f9cf4","#f07a2a","#e59cf4"],backgrounds:["#01020a","#04061c"]},ultraviolet:{colors:["#ff9a2a","#ff4fc4","#f23fe2","#7a2be0","#2a0f6a"],backgrounds:["#07020f","#12052a"]},candy:{colors:["#4fc4f0","#a8e0f0","#f0d9a0","#f2a13a","#f0603c","#e83fd0"],backgrounds:["#3b2fd9","#b02fd0"]}},xr=Object.values(je);function O(e,r){return{...ie,palette:[...je[e].colors],...r}}var vr={dusk:O("dusk",{seed:1,center:[.5,.42],size:[.86,.6],roundness:.7,softness:.5,rampDirection:.9}),pearl:O("pearl",{seed:22,shape:"pill",center:[.2,.9],size:[1.5,1.3],roundness:1,softness:.4,rampDirection:.15,angle:315,warp:.6,warpScale:1.1}),ember:O("ember",{seed:3,shape:"pill",center:[.5,.3],size:[.9,1],roundness:.45,softness:.22,rampDirection:.55,angle:90,warp:.03}),horizon:O("horizon",{seed:4,shape:"band",center:[.5,.64],size:[1,.86],softness:.62,rampDirection:1,angle:90,warp:.02}),ultraviolet:O("ultraviolet",{seed:11,shape:"blob",center:[.6,.5],size:[1.5,1.05],roundness:.62,softness:.4,rampDirection:.15,angle:90,warp:.85,warpScale:1.2}),candy:O("candy",{seed:6,shape:"pill",center:[.5,.47],size:[.62,.56],roundness:.6,softness:.5,rampDirection:.92,angle:90,warp:.04,background:"#3b2fd9"})},Vt=/\s+/,Ze=8,Re=64,Je="(prefers-color-scheme: dark)",pe="light-dark(";function ae(e){var r,t;try{return(t=(r=e==null?void 0:e.ownerDocument)==null?void 0:r.defaultView)!=null?t:null}catch{return null}}function jt(e,r){var t;try{let n=ae(e);return!n||!e?"":String((t=n.getComputedStyle(e).getPropertyValue(r))!=null?t:"").trim()}catch{return""}}function Qe(e,r){try{let t=ae(e);if(!t||!e)return"";let n=t.getComputedStyle(e)[r];return typeof n=="string"?n.trim():""}catch{return""}}function Zt(e){var r,t;return(t=(r=e.ownerDocument.querySelector('meta[name="color-scheme"]'))==null?void 0:r.content)!=null?t:""}function Jt(e){try{let r=ae(e);if(!r||!e)return!1;let t=Qe(e,"colorScheme").toLowerCase();(t===""||t==="normal")&&(t=Zt(e).toLowerCase());let n=t.split(Vt),o=n.includes("dark"),l=n.includes("light");return o&&!l?!0:o&&l?r.matchMedia(Je).matches===!0:!1}catch{return!1}}function Qt(e){if(e.context!==void 0)return e.context;let r=null;try{let t=e.element;if(t){let n=t.ownerDocument.createElement("canvas");n.width=1,n.height=1,r=n.getContext("2d")}}catch{r=null}return e.context=r,r}function er(e,r){try{let t=Qt(r);if(!t)return null;t.fillStyle="#010203",t.fillStyle=e;let n=String(t.fillStyle);t.fillStyle="#040506",t.fillStyle=e;let o=String(t.fillStyle);return n===o?n:null}catch{return null}}function tr(e){let r=0;for(let t=0;t<e.length;t++){let n=e[t];if(n==="(")r++;else if(n===")")r--;else if(n===","&&r===0)return[e.slice(0,t).trim(),e.slice(t+1).trim()]}return null}function et(e,r,t,n){if(t>Ze)return null;let o=e;if(o.toLowerCase()==="currentcolor"){if(o=Qe(r,"color"),o==="")return null}else if(o.slice(0,pe.length).toLowerCase()===pe&&o.endsWith(")")){let f=tr(o.slice(pe.length,-1));return f?et(Jt(r)?f[1]:f[0],r,t+1,n):null}let l=Me(o);if(l)return l;let i=er(o,n);return i===null?null:Me(i)}function ne(e,r,t,n){var f;let o=Y(e);if(!o||t>Ze)return null;let l=r?jt(r,o.name):"";if(l!==""){let s=et(l,r,t,n);if(s){let v=W(l)?s:[Math.min(1,Math.max(0,s[0])),s[1],s[2]];return{text:W(l)||te(l)?l:Xt(v),lab:v}}}let i=o.fallback;return i===null||i===""?null:Y(i)?ne(i,r,t+1,n):{text:i,lab:(f=te(i))!=null?f:D(i)}}function rr(e,r){return e[0]===r[0]&&e[1]===r[1]&&e[2]===r[2]}function nr(e,r){let t=new Map,n=new Set,o={element:e,context:void 0},l=null,i=null,f=!1;function s(){try{return e===null||e.isConnected}catch{return!1}}function v(){var p,A;try{if(n.size===0)return;if(!e||!e.isConnected){for(let b of n)t.delete(b);n.clear(),N();return}let E=!1;for(let b of n){let T=(A=(p=ne(b,e,0,o))==null?void 0:p.lab)!=null?A:[0,0,0],S=t.get(b);(!S||!rr(S,T))&&(t.set(b,T),E=!0)}E&&r()}catch{return}}function c(){if(f)return;let p=ae(e);if(!(!p||!e)){if(l===null)try{l=new p.MutationObserver(v),l.observe(e.ownerDocument.documentElement,{attributes:!0,attributeFilter:["class","style","data-theme"]})}catch{l=null}if(i===null)try{i=p.matchMedia(Je),i.addEventListener("change",v)}catch{i=null}}}function N(){try{l==null||l.disconnect()}catch{l=null}try{i==null||i.removeEventListener("change",v)}catch{i=null}l=null,i=null}function g(p){var T,S,C;let A=t.get(p);if(A)return A;let E=V(p)&&Y(p)!==null,b=E?(S=(T=ne(p,e,0,o))==null?void 0:T.lab)!=null?S:[0,0,0]:(C=typeof p=="string"?te(p):null)!=null?C:D(p);if(!E||s()){if(t.size>=Re){for(let U of[...t.keys()])n.has(U)||t.delete(U);t.size>=Re&&(t.clear(),n.clear(),N())}t.set(p,b),E&&e!==null&&(n.add(p),c())}return b}function j(){f=!0,N(),t.clear(),n.clear(),o.context=void 0,o.element=null}return{get:g,dispose:j}}function me(e,r,t){var n,o;return typeof e!="string"||Y(e)===null||!V(e)?e:(o=(n=ne(e,r,0,t))==null?void 0:n.text)!=null?o:"#000000"}function tt(e,r){let t={element:r,context:void 0},n=e.palette.map(i=>me(i,r,t)),o=me(e.background,r,t),l=e.mesh.map(([i,f,s])=>[i,f,me(s,r,t)]);return{...e,palette:n,background:o,mesh:l}}function or(e,r,t,n){if(!(r>=d.effectSize[0]&&r<=d.effectSize[1]))return null;let o=r*Math.min(t,n)/1080,l=e==="ascii"?Math.max(7,o)*.999:e==="dither"||e==="pixelate"?Math.ceil(o-.501):0;return l>=2?{width:Math.floor(t/l)+2,height:Math.floor(n/l)+2}:null}var lr={x:.5,y:.5,force:0};var rt=`#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`,ir=[[".....",".....",".....",".....","..#.."],[".....","..#..",".....","..#..","....."],[".....",".....",".###.",".....","....."],[".....","..#..",".###.","..#..","....."],[".....",".###.",".....",".###.","....."],["#...#",".#.#.","..#..",".#.#.","#...#"],[".###.","#...#","#...#","#...#",".###."],[".###.","#...#",".###.","#...#",".###."],[".###.","#.#.#","#.###","#....",".####"],[".#.#.","#####",".#.#.","#####",".#.#."]];function ar(e){let r=0;return e.forEach((t,n)=>{for(let o=0;o<5;o++)t[o]==="#"&&(r|=1<<o+5*n)}),r}function Ie(e){return e.toString(2).replace(/0/g,"").length}function Ee(){return`#version 300 es
precision highp float;
precision highp int;

`}function be(){return`uniform vec2 u_resolution;
uniform float u_time;
uniform float u_loop;
uniform vec2 u_seed;
uniform uint u_grainSeed;
uniform int u_shape;
uniform int u_motion;
uniform vec2 u_center;
uniform vec2 u_size;
uniform float u_roundness;
uniform float u_softness;
uniform float u_rotation;
uniform float u_rampDirection;
uniform float u_angle;
uniform float u_warp;
uniform float u_warpScale;
uniform float u_grain;
uniform vec3 u_palette[${re}];
uniform int u_paletteCount;
uniform vec3 u_background;
uniform vec2 u_meshPoints[${M}];
uniform vec3 u_meshColors[${M}];
uniform int u_meshCount;
uniform int u_effect;
uniform float u_effectSize;
uniform float u_effectAmount;
uniform vec2 u_pointer;
uniform float u_pointerForce;

`}function Se(e){return`const int SHAPE_BAND = 1;
const int SHAPE_BLOB = 2;
const int SHAPE_RING = 3;
const int SHAPE_MESH = 4;
const float RING_RADIUS = 0.68;
const float RING_HALF_WIDTH = 0.32;
const float POINTER_REACH = 0.1;
const float POINTER_PULL = 1.6;
const float POINTER_PUSH = 0.8;
const float POINTER_PUSH_REACH = 0.25;
const int MOTION_DRIFT = 1;
const int MOTION_BREATHE = 2;
const int MOTION_FLOW = 3;
const int EFFECT_DITHER = 1;
const int EFFECT_ASCII = 2;
const int EFFECT_HALFTONE = 3;
const int EFFECT_PIXELATE = 4;
const int EFFECT_GLASS = 5;
const int GLYPH_COUNT = ${e.length};
const int GLYPHS[GLYPH_COUNT] = int[GLYPH_COUNT](${e.join(", ")});
const float TAU = 6.28318530718;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const mat2 HALFTONE_ROTATION = mat2(0.70710678, -0.70710678, 0.70710678, 0.70710678);

`}function Te(){return`uint hash(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}

`}function nt(){return`uint hash3(ivec3 p) {
  return hash(uint(p.x) + hash(uint(p.y) + hash(uint(p.z))));
}

vec3 gradientAt(ivec3 p) {
  uint h = hash3(p);
  vec3 g = vec3(float(h & 1023u), float((h >> 10) & 1023u), float((h >> 20) & 1023u)) / 511.5 - 1.0;
  return normalize(g + 1e-4);
}

float gradientNoise(vec3 p) {
  vec3 cell = floor(p);
  ivec3 i = ivec3(cell);
  vec3 f = p - cell;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = dot(gradientAt(i), f);
  float n100 = dot(gradientAt(i + ivec3(1, 0, 0)), f - vec3(1.0, 0.0, 0.0));
  float n010 = dot(gradientAt(i + ivec3(0, 1, 0)), f - vec3(0.0, 1.0, 0.0));
  float n110 = dot(gradientAt(i + ivec3(1, 1, 0)), f - vec3(1.0, 1.0, 0.0));
  float n001 = dot(gradientAt(i + ivec3(0, 0, 1)), f - vec3(0.0, 0.0, 1.0));
  float n101 = dot(gradientAt(i + ivec3(1, 0, 1)), f - vec3(1.0, 0.0, 1.0));
  float n011 = dot(gradientAt(i + ivec3(0, 1, 1)), f - vec3(0.0, 1.0, 1.0));
  float n111 = dot(gradientAt(i + ivec3(1, 1, 1)), f - vec3(1.0, 1.0, 1.0));
  float front = mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y);
  float back = mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y);
  return mix(front, back, u.z) * 1.6;
}

vec2 warpField(vec2 p, float z) {
  vec3 q = vec3(p, z);
  return vec2(gradientNoise(q), gradientNoise(q + vec3(19.1, 7.3, 3.7)));
}

float cycle(float rate) {
  if (u_loop <= 0.0) return u_time * rate;
  return TAU * max(1.0, floor(u_loop * rate / TAU + 0.5)) * u_time / u_loop;
}

float evolvingNoise(vec3 p, float rate) {
  if (u_motion != MOTION_DRIFT) return gradientNoise(p);
  if (u_loop <= 0.0) return gradientNoise(p + vec3(0.0, 0.0, u_time * rate));
  float phase = fract(u_time / u_loop);
  float blend = phase * phase * (3.0 - 2.0 * phase);
  float travel = u_loop * rate;
  float correlation = exp(-5.0 * travel * travel);
  float level = inversesqrt(1.0 - 2.0 * blend * (1.0 - blend) * (1.0 - correlation));
  float ahead = gradientNoise(p + vec3(0.0, 0.0, phase * travel));
  float behind = gradientNoise(p + vec3(0.0, 0.0, (phase - 1.0) * travel));
  return mix(ahead, behind, blend) * level;
}

vec2 evolvingField(vec2 p, float depth, float rate) {
  vec3 q = vec3(p, depth);
  return vec2(evolvingNoise(q, rate), evolvingNoise(q + vec3(19.1, 7.3, 3.7), rate));
}

vec3 stopAt(int index) {
  return u_palette[clamp(index, 0, u_paletteCount - 1)];
}

vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * float(u_paletteCount - 1);
  int i = int(floor(x));
  float f = x - float(i);
  vec3 p0 = stopAt(i - 1);
  vec3 p1 = stopAt(i);
  vec3 p2 = stopAt(i + 1);
  vec3 p3 = stopAt(i + 2);
  return 0.5 * (2.0 * p1
    + (p2 - p0) * f
    + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f * f
    + (3.0 * p1 - p0 - 3.0 * p2 + p3) * f * f * f);
}

vec3 oklabToLinear(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

`}function ot(){return`float grainHash(ivec2 p, uint salt) {
  return float(hash(uint(p.x) + hash(uint(p.y) + hash(u_grainSeed + salt)))) / 4294967295.0;
}

float grainNoise(vec2 p, uint salt) {
  vec2 cell = floor(p);
  ivec2 i = ivec2(cell);
  vec2 f = p - cell;
  float top = mix(grainHash(i, salt), grainHash(i + ivec2(1, 0), salt), f.x);
  float bottom = mix(grainHash(i + ivec2(0, 1), salt), grainHash(i + ivec2(1, 1), salt), f.x);
  return mix(top, bottom, f.y);
}

float bayer(ivec2 p) {
  int x = p.x & 7;
  int y = p.y & 7;
  int value = 0;
  for (int bit = 0; bit < 3; bit++) {
    int xBit = (x >> bit) & 1;
    int yBit = (y >> bit) & 1;
    value = (value << 2) | ((xBit ^ yBit) << 1) | yBit;
  }
  return (float(value) + 0.5) / 64.0;
}

float glyphBit(int glyph, ivec2 texel) {
  if (texel.x < 0 || texel.x > 4 || texel.y < 0 || texel.y > 4) return 0.0;
  return float((glyph >> (texel.x + 5 * texel.y)) & 1);
}

`}function lt(){return`vec3 meshColor(vec2 position, vec2 aspect, float breathe, float orbit) {
  if (u_meshCount == 0) return u_background;
  float sharpness = mix(3.0, 1.0, u_softness);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int index = 0; index < ${M}; index++) {
    if (index >= u_meshCount) break;
    float phase = float(index) * 2.399;
    vec2 point = 0.5 + (u_meshPoints[index] - 0.5) * (1.0 + 0.12 * breathe);
    point += 0.07 * (vec2(sin(orbit + phase), cos(orbit + phase * 1.3)) - vec2(sin(phase), cos(phase * 1.3)));
    vec2 delta = position - point * aspect;
    float weight = pow(dot(delta, delta) + 0.002, -sharpness);
    sum += weight * u_meshColors[index];
    total += weight;
  }
  return sum / total;
}

vec3 gradientAt(vec2 pixel) {
  float shortSide = min(u_resolution.x, u_resolution.y);
  vec2 aspect = u_resolution / shortSide;
  vec2 position = pixel / u_resolution * aspect;

  float breathe = u_motion == MOTION_BREATHE ? sin(cycle(1.0)) : 0.0;
  float flow = u_motion == MOTION_FLOW ? sin(cycle(0.6)) : 0.0;

  vec2 centered = position - 0.5 * aspect;
  vec2 warpPosition = centered * u_warpScale + u_seed;
  vec2 coarse = evolvingField(warpPosition, 0.0, 0.07);
  vec2 fine = evolvingField(warpPosition * 1.9 + coarse * 1.2 + 5.2, 4.0, 0.091);
  vec2 wobble = vec2(0.0);
  vec2 sway = vec2(0.0);
  if (u_motion == MOTION_DRIFT) {
    vec2 wobblePosition = centered * 0.9 + u_seed.yx;
    wobble = 0.1 * (evolvingField(wobblePosition, 20.0, 0.22) - warpField(wobblePosition, 20.0));
    sway = 0.04 * vec2(sin(cycle(0.5)), sin(cycle(0.37) + 1.3) - sin(1.3));
  }
  vec2 fromPointer = position - u_pointer * aspect;
  bool pulling = u_pointerForce > 0.0;
  float pointerGain = pulling ? POINTER_PULL : POINTER_PUSH;
  float pointerReach = pulling ? POINTER_REACH : POINTER_PUSH_REACH;
  vec2 pull = fromPointer * exp(-dot(fromPointer, fromPointer) / pointerReach) * u_pointerForce * pointerGain;
  vec2 displaced = position + (coarse + 0.3 * fine) * u_warp * 0.9 + wobble + sway + pull;
  if (u_shape == SHAPE_MESH) {
    float orbit = u_motion == MOTION_FLOW ? cycle(0.6) : 0.0;
    return linearToSrgb(oklabToLinear(meshColor(displaced, aspect, breathe, orbit)));
  }
  vec2 offset = displaced - u_center * aspect;
  float turnX = cos(u_rotation);
  float turnY = sin(u_rotation);
  vec2 p = vec2(turnX * offset.x + turnY * offset.y, turnX * offset.y - turnY * offset.x);

  vec2 halfExtent = max(u_size * aspect * 0.5, vec2(1e-3)) * (1.0 + 0.1 * breathe);
  float falloff = (0.006 + 0.5 * u_softness * u_softness) * (1.0 + 0.3 * breathe);
  vec2 axis = vec2(cos(u_angle), sin(u_angle));
  float along = dot(p, axis);

  float radial;
  float slope;
  float depth;
  float axisExtent;
  if (u_shape == SHAPE_BAND) {
    depth = halfExtent.y;
    radial = abs(along) / depth;
    slope = 1.0 / depth;
    axisExtent = depth;
  } else {
    float power = u_shape == SHAPE_BLOB ? 2.0 : mix(8.0, 2.0, u_roundness);
    vec2 scaled = abs(p) / halfExtent;
    radial = pow(pow(scaled.x, power) + pow(scaled.y, power), 1.0 / power);
    vec2 direction = scaled / max(radial, 1e-4);
    slope = max(length(pow(direction, vec2(power - 1.0)) / halfExtent), 1e-4);
    depth = min(halfExtent.x, halfExtent.y);
    axisExtent = abs(axis.x) * halfExtent.x + abs(axis.y) * halfExtent.y;
    if (u_shape == SHAPE_BLOB) {
      radial += mix(0.45, 0.08, u_roundness) * evolvingNoise(vec3(p / depth * 0.9 + u_seed.yx, 9.0), 0.07);
    }
    if (u_shape == SHAPE_RING) {
      radial = abs(radial - RING_RADIUS) / RING_HALF_WIDTH;
      slope /= RING_HALF_WIDTH;
    }
  }

  float edgeDistance = (radial - 1.0) / slope;
  float mask = 0.5 - 0.5 * tanh(1.6 * edgeDistance / falloff);

  float radialT = clamp(radial, 0.0, 1.0);
  radialT = radialT * radialT * (3.0 - 2.0 * radialT);
  float axisT = clamp(0.5 + 0.5 * along / axisExtent, 0.0, 1.0);
  float t = mix(radialT, axisT, u_rampDirection) + 0.15 * flow;

  vec3 lab = mix(u_background, ramp(t), mask);
  return linearToSrgb(oklabToLinear(lab));
}

`}function it(){return`void main() {
  float shortSide = min(u_resolution.x, u_resolution.y);
  vec3 color = applyEffect(vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y));

  float cellSize = max(1.0, shortSide / 1080.0);
  vec2 grainPosition = (gl_FragCoord.xy - 0.5) / cellSize;
  float fineGrain = grainNoise(grainPosition, 0u) + grainNoise(grainPosition, 7u) - 1.0;
  float coarseGrain = grainNoise(grainPosition * 0.5 + 100.0, 13u) - 0.5;
  float luma = dot(color, LUMA);
  float strength = u_grain * 0.14 * mix(0.3, 1.0, smoothstep(0.0, 0.2, luma));
  color += (0.8 * fineGrain + 0.4 * coarseGrain) * strength;

  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`}function ye(){return ir.map(ar).sort((e,r)=>Ie(e)-Ie(r))}function Q(){return Ee()+be()+`out vec4 outColor;

`+Se(ye())+Te()+nt()+ot()+lt()+`vec3 applyEffect(vec2 pixel) {
  float scale = min(u_resolution.x, u_resolution.y) / 1080.0;
  float cell = 1.0;
  vec2 id = vec2(0.0);
  vec2 grid = vec2(0.0);
  float rib = 1.0;
  float across = 0.0;
  vec2 samplePoint = pixel;

  if (u_effect == EFFECT_DITHER) {
    cell = max(1.0, round(u_effectSize * scale));
    id = floor(pixel / cell);
    samplePoint = (id + 0.5) * cell;
  } else if (u_effect == EFFECT_ASCII) {
    cell = max(7.0, u_effectSize * scale);
    id = floor(pixel / cell);
    samplePoint = (id + 0.5) * cell;
  } else if (u_effect == EFFECT_HALFTONE) {
    cell = max(3.0, u_effectSize * scale);
    grid = HALFTONE_ROTATION * pixel / cell;
    id = floor(grid) + 0.5;
    samplePoint = transpose(HALFTONE_ROTATION) * id * cell;
  } else if (u_effect == EFFECT_PIXELATE) {
    cell = max(1.0, round(u_effectSize * scale));
    samplePoint = (floor(pixel / cell) + 0.5) * cell;
  } else if (u_effect == EFFECT_GLASS) {
    rib = max(2.0, u_effectSize * scale);
    across = fract(pixel.x / rib) - 0.5;
    samplePoint = pixel + vec2(across * rib * u_effectAmount * 8.0, 0.0);
  }

  vec3 color = gradientAt(samplePoint);

  if (u_effect == EFFECT_DITHER) {
    float steps = floor(mix(1.0, 7.0, u_effectAmount) + 0.5);
    return floor(color * steps + bayer(ivec2(id))) / steps;
  }

  if (u_effect == EFFECT_ASCII) {
    float peak = max(color.r, max(color.g, color.b));
    float brightness = pow(clamp(mix(dot(color, LUMA), peak, 0.5), 0.0, 0.999), 0.75);
    int index = int(floor(brightness * float(GLYPH_COUNT + 1)));
    if (index == 0) return vec3(0.0);
    int glyph = GLYPHS[index - 1];
    float footprint = 7.0 / cell;
    vec2 low = fract(pixel / cell) * 7.0 - 1.0 - 0.5 * footprint;
    ivec2 texel = ivec2(floor(low));
    vec2 spill = clamp((low + footprint - vec2(texel) - 1.0) / footprint, 0.0, 1.0);
    float lit = mix(
      mix(glyphBit(glyph, texel), glyphBit(glyph, texel + ivec2(1, 0)), spill.x),
      mix(glyphBit(glyph, texel + ivec2(0, 1)), glyphBit(glyph, texel + ivec2(1, 1)), spill.x),
      spill.y);
    return mix(color, color / max(peak, 1e-3), u_effectAmount) * lit;
  }

  if (u_effect == EFFECT_HALFTONE) {
    float peak = max(color.r, max(color.g, color.b));
    float radius = sqrt(peak) * mix(0.4, 0.75, u_effectAmount);
    float edge = 0.75 / cell;
    float coverage = 1.0 - smoothstep(radius - edge, radius + edge, length(grid - id));
    return color / max(peak, 1e-3) * coverage;
  }

  if (u_effect == EFFECT_GLASS) {
    color *= 1.0 + 0.3 * u_effectAmount * across;
    return color * (1.0 - 0.3 * u_effectAmount * smoothstep(0.38, 0.5, abs(across)));
  }

  return color;
}

`+it()}function at(){return Ee()+be()+`out uvec4 outCell;

`+Se(ye())+Te()+nt()+lt()+`void main() {
  float scale = min(u_resolution.x, u_resolution.y) / 1080.0;
  float cell = u_effect == EFFECT_ASCII ? max(7.0, u_effectSize * scale) : max(1.0, round(u_effectSize * scale));
  vec2 id = floor(gl_FragCoord.xy);
  outCell = uvec4(floatBitsToUint(gradientAt((id + 0.5) * cell)), 0u);
}
`}function ut(){return Ee()+be()+`uniform highp usampler2D u_cells;

out vec4 outColor;

`+Se(ye())+Te()+ot()+`vec3 cellAt(vec2 id) {
  return uintBitsToFloat(texelFetch(u_cells, ivec2(id), 0).rgb);
}

vec3 applyEffect(vec2 pixel) {
  float scale = min(u_resolution.x, u_resolution.y) / 1080.0;

  if (u_effect == EFFECT_DITHER) {
    float cell = max(1.0, round(u_effectSize * scale));
    vec2 id = floor(pixel / cell);
    vec3 color = cellAt(id);
    float steps = floor(mix(1.0, 7.0, u_effectAmount) + 0.5);
    return floor(color * steps + bayer(ivec2(id))) / steps;
  }

  if (u_effect == EFFECT_ASCII) {
    float cell = max(7.0, u_effectSize * scale);
    vec2 id = floor(pixel / cell);
    vec3 color = cellAt(id);
    float peak = max(color.r, max(color.g, color.b));
    float brightness = pow(clamp(mix(dot(color, LUMA), peak, 0.5), 0.0, 0.999), 0.75);
    int index = int(floor(brightness * float(GLYPH_COUNT + 1)));
    if (index == 0) return vec3(0.0);
    int glyph = GLYPHS[index - 1];
    float footprint = 7.0 / cell;
    vec2 low = fract(pixel / cell) * 7.0 - 1.0 - 0.5 * footprint;
    ivec2 texel = ivec2(floor(low));
    vec2 spill = clamp((low + footprint - vec2(texel) - 1.0) / footprint, 0.0, 1.0);
    float lit = mix(
      mix(glyphBit(glyph, texel), glyphBit(glyph, texel + ivec2(1, 0)), spill.x),
      mix(glyphBit(glyph, texel + ivec2(0, 1)), glyphBit(glyph, texel + ivec2(1, 1)), spill.x),
      spill.y);
    return mix(color, color / max(peak, 1e-3), u_effectAmount) * lit;
  }

  if (u_effect == EFFECT_PIXELATE) {
    float cell = max(1.0, round(u_effectSize * scale));
    return cellAt(floor(pixel / cell));
  }

  return vec3(0.0);
}

`+it()}var ur=["u_resolution","u_time","u_loop","u_seed","u_grainSeed","u_shape","u_motion","u_center","u_size","u_roundness","u_softness","u_rotation","u_rampDirection","u_angle","u_warp","u_warpScale","u_grain","u_palette","u_paletteCount","u_background","u_meshPoints","u_meshColors","u_meshCount","u_effect","u_effectSize","u_effectAmount","u_pointer","u_pointerForce"],cr=1,de=16,fr=/swiftshader|llvmpipe|softpipe|lavapipe|basic render|software/i,sr="WebKit WebGL";function Le(e,r,t){let n=e.createShader(r);return n?(e.shaderSource(n,t),e.compileShader(n),!e.getShaderParameter(n,e.COMPILE_STATUS)&&!e.isContextLost()?(console.error("[hazeglow] shader compile failed:",e.getShaderInfoLog(n)),e.deleteShader(n),null):n):null}function ct(e,r){let t={};for(let n of ur)t[n]=e.getUniformLocation(r,n);return t}function oe(e,r){let t=e.createShader(e.VERTEX_SHADER),n=e.createShader(e.FRAGMENT_SHADER),o=e.createProgram();return!t||!n||!o?(t&&e.deleteShader(t),n&&e.deleteShader(n),o&&e.deleteProgram(o),null):(e.shaderSource(t,rt),e.compileShader(t),e.shaderSource(n,r),e.compileShader(n),e.attachShader(o,t),e.attachShader(o,n),e.linkProgram(o),e.deleteShader(t),e.deleteShader(n),o)}function _e(e,r){return!e.getProgramParameter(r,e.LINK_STATUS)&&!e.isContextLost()?(console.error("[hazeglow] program link failed:",e.getProgramInfoLog(r)),e.deleteProgram(r),null):{program:r,uniforms:ct(e,r)}}function le(e,r){let t=Le(e,e.VERTEX_SHADER,rt),n=Le(e,e.FRAGMENT_SHADER,r);if(!t||!n)return t&&e.deleteShader(t),n&&e.deleteShader(n),null;let o=e.createProgram();return e.attachShader(o,t),e.attachShader(o,n),e.linkProgram(o),e.deleteShader(t),e.deleteShader(n),!e.getProgramParameter(o,e.LINK_STATUS)&&!e.isContextLost()?(console.error("[hazeglow] program link failed:",e.getProgramInfoLog(o)),e.deleteProgram(o),null):{program:o,uniforms:ct(e,o)}}function pr(e){let r=le(e,at());if(!r)return null;let t=le(e,ut());return t?ft(e,r,t):(e.deleteProgram(r.program),null)}function mr(e,r){if(!r)return pr(e);let t=oe(e,at()),n=oe(e,ut());return t&&n?{pending:!0,cell:t,composite:n}:(t&&e.deleteProgram(t),n&&e.deleteProgram(n),null)}function dr(e,r,t){let n=i=>e.getProgramParameter(i,t.COMPLETION_STATUS_KHR)!==!1;if(!n(r.cell)||!n(r.composite))return r;let o=_e(e,r.cell),l=_e(e,r.composite);return o&&l?ft(e,o,l):(o&&e.deleteProgram(o.program),l&&e.deleteProgram(l.program),null)}function ft(e,r,t){let n=e.createTexture(),o=e.createFramebuffer();e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32UI,1,1,0,e.RGBA_INTEGER,e.UNSIGNED_INT,null),e.bindFramebuffer(e.FRAMEBUFFER,o),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,0);let l=e.checkFramebufferStatus(e.FRAMEBUFFER)===e.FRAMEBUFFER_COMPLETE;return e.bindFramebuffer(e.FRAMEBUFFER,null),l?{cell:r,composite:t,texture:n,framebuffer:o,limit:e.getParameter(e.MAX_TEXTURE_SIZE),width:1,height:1}:(e.deleteProgram(r.program),e.deleteProgram(t.program),e.deleteTexture(n),e.deleteFramebuffer(o),null)}function Oe(e,r){e.deleteProgram(r.cell.program),e.deleteProgram(r.composite.program),e.deleteTexture(r.texture),e.deleteFramebuffer(r.framebuffer)}function hr(e){let r=e.getParameter(e.RENDERER);if(typeof r=="string"&&r!==sr)return r;let t=e.getExtension("WEBGL_debug_renderer_info"),n=t?e.getParameter(t.UNMASKED_RENDERER_WEBGL):null;return typeof n=="string"?n:""}function st(e){var Pe;let r=e.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0});if(!r)return null;let t=r;if(fr.test(hr(t)))return(Pe=t.getExtension("WEBGL_lose_context"))==null||Pe.loseContext(),null;let n=t.getExtension("KHR_parallel_shader_compile"),o=null,l=null;if(n?l=oe(t,Q()):o=le(t,Q()),!o&&!l)return null;let i=()=>{},f=new Promise(m=>{i=m});o&&i(!0);let s=null,v=!1,c,N=0,g=null,j=new Float32Array(re*3),p=new Float32Array(M*2),A=new Float32Array(M*3),E=nr("ownerDocument"in e?e:null,()=>{g&&S(g.config,g.time,g.pointer)});function b(){if(o)return!0;if(!l||!n||t.isContextLost()||t.getProgramParameter(l,n.COMPLETION_STATUS_KHR)===!1)return!1;let m=l;return l=null,o=_e(t,m),i(o!==null),o!==null}function T(){if(s=null,!v){if(b()){g&&S(g.config,g.time,g.pointer);return}l&&(s=setTimeout(T,de))}}function S(m,P,y=lr){if(g={config:m,time:P,pointer:y},t.isContextLost()||!b())return;let u=o;if(!u)return;let R=m.palette.slice(0,re);R.forEach((I,L)=>j.set(E.get(I),L*3));let w=m.mesh.slice(0,M);w.forEach(([I,L,pt],ue)=>{p[ue*2]=I,p[ue*2+1]=L,A.set(E.get(pt),ue*3)});let B=t.drawingBufferWidth,G=t.drawingBufferHeight,a=or(m.effect,m.effectSize,B,G);a&&c===void 0&&(c=mr(t,n)),a&&c&&"pending"in c&&n&&(c=dr(t,c,n));let F=c&&!("pending"in c)?c:null,h=a&&F&&a.width<=F.limit&&a.height<=F.limit?F:null;if(a&&h&&(t.bindTexture(t.TEXTURE_2D,h.texture),a.width>h.width||a.height>h.height)){let I=Math.max(a.width,h.width),L=Math.max(a.height,h.height);t.texImage2D(t.TEXTURE_2D,0,t.RGBA32UI,I,L,0,t.RGBA_INTEGER,t.UNSIGNED_INT,null),t.getError()===t.NO_ERROR?(h.width=I,h.height=L):(Oe(t,h),c=null,h=null)}if(a&&h){t.bindFramebuffer(t.FRAMEBUFFER,h.framebuffer),C(h.cell,a.width,a.height,m,P,y,R.length,w.length),t.bindFramebuffer(t.FRAMEBUFFER,null),C(h.composite,B,G,m,P,y,R.length,w.length);return}C(u,B,G,m,P,y,R.length,w.length)}function C(m,P,y,u,R,w,B,G){let a=m.uniforms;t.viewport(0,0,P,y),t.useProgram(m.program),t.uniform2f(a.u_resolution,t.drawingBufferWidth,t.drawingBufferHeight),t.uniform1f(a.u_time,R),t.uniform1f(a.u_loop,u.loop*u.speed);let F=Kt(u.seed);t.uniform2f(a.u_seed,F()*100,F()*100),t.uniform1ui(a.u_grainSeed,u.seed>>>0),t.uniform1i(a.u_shape,Ye.indexOf(u.shape)),t.uniform1i(a.u_motion,qe.indexOf(u.motion)),t.uniform2f(a.u_center,u.center[0],u.center[1]),t.uniform2f(a.u_size,u.size[0],u.size[1]),t.uniform1f(a.u_roundness,u.roundness),t.uniform1f(a.u_softness,u.softness),t.uniform1f(a.u_rotation,u.rotation*Math.PI/180),t.uniform1f(a.u_rampDirection,u.rampDirection),t.uniform1f(a.u_angle,u.angle*Math.PI/180),t.uniform1f(a.u_warp,u.warp),t.uniform1f(a.u_warpScale,u.warpScale),t.uniform1f(a.u_grain,u.grain),t.uniform3fv(a.u_palette,j),t.uniform1i(a.u_paletteCount,Math.max(1,B)),t.uniform3fv(a.u_background,E.get(u.background)),t.uniform2fv(a.u_meshPoints,p),t.uniform3fv(a.u_meshColors,A),t.uniform1i(a.u_meshCount,G),t.uniform1i(a.u_effect,Ke.indexOf(u.effect)),t.uniform1f(a.u_effectSize,u.effectSize),t.uniform1f(a.u_effectAmount,u.effectAmount),t.uniform2f(a.u_pointer,w.x,w.y);let h=u.hoverMode==="push"?-1:1;t.uniform1f(a.u_pointerForce,w.force*u.hover*h),t.drawArrays(t.TRIANGLES,0,3)}function U(m){N+=1,N<=cr&&m.preventDefault(),o=null,l=null,c=void 0}function Ae(){if(n){l=oe(t,Q()),l&&s===null&&(s=setTimeout(T,de));return}o=le(t,Q()),o&&g&&S(g.config,g.time,g.pointer)}return e.addEventListener("webglcontextlost",U),e.addEventListener("webglcontextrestored",Ae),l&&(s=setTimeout(T,de)),{maxSize:Math.min(t.getParameter(t.MAX_RENDERBUFFER_SIZE),...t.getParameter(t.MAX_VIEWPORT_DIMS)),ready:f,render:S,resize(m,P){let y=Math.max(1,Math.round(m)),u=Math.max(1,Math.round(P));e.width!==y&&(e.width=y),e.height!==u&&(e.height=u)},dispose(){v=!0,s!==null&&clearTimeout(s),s=null,l&&t.deleteProgram(l),l=null,i(!1),E.dispose(),e.removeEventListener("webglcontextlost",U),e.removeEventListener("webglcontextrestored",Ae),o&&t.deleteProgram(o.program),c&&"pending"in c?(t.deleteProgram(c.cell),t.deleteProgram(c.composite)):c&&Oe(t,c),o=null,c=void 0}}}return xt(gr);})();
