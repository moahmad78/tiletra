export interface MapPoint {
  lat: number;
  lng: number;
}

/** A real place in India, or null: orders without a saved pin hold 0 or nothing. */
export function mapPoint(lat: unknown, lng: unknown): MapPoint | null {
  const point = { lat: Number(lat), lng: Number(lng) };
  return point.lat > 6 && point.lat < 38 && point.lng > 68 && point.lng < 98 ? point : null;
}

const icon = (paths: string) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const SHOP = icon('<path d="M3 9l2-5h14l2 5M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>');
const HOME = icon('<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>');
const TRUCK = icon('<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>');

/** One small page that draws OpenStreetMap pictures, the pins and drag, pinch and zoom. */
export function orderMapHtml(shop: MapPoint | null, home: MapPoint | null, controls: boolean): string {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}html,body{margin:0;height:100%;overflow:hidden;background:#e9eff7;font-family:system-ui,sans-serif}
#m{position:absolute;inset:0;touch-action:none;overflow:hidden}#t img{position:absolute;left:0;top:0;width:256px;height:256px;opacity:0;transition:opacity .2s}#t img.ok{opacity:1}
svg.l{position:absolute;inset:0;width:100%;height:100%}.l path{fill:none;stroke:#08264f;stroke-width:3;stroke-dasharray:2 8;stroke-linecap:round;opacity:.65}
.p{position:absolute;left:0;top:0;width:36px;height:36px;border-radius:50%;display:none;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 2px 8px rgba(8,38,79,.35)}
.s{background:#08264f}.h{background:#0b7a4b}.d{background:#c2410c;width:42px;height:42px;transition:transform 1s linear}
.z{position:absolute;right:12px;bottom:34px;display:${controls ? "grid" : "none"};gap:8px}.z button{width:44px;height:44px;border:0;border-radius:14px;background:#fff;color:#08264f;font-size:22px;box-shadow:0 2px 8px rgba(8,38,79,.2)}
.o{position:absolute;right:0;bottom:0;padding:2px 7px;font-size:10px;color:#0b2447;background:rgba(255,255,255,.85)}
</style></head><body><div id="m"><div id="t"></div><svg class="l"><path/></svg><span class="p s">${SHOP}</span><span class="p h">${HOME}</span><span class="p d">${TRUCK}</span></div>
<div class="z"><button data-z="1">+</button><button data-z="-1">&minus;</button></div><div class="o">&copy; OpenStreetMap contributors</div><script>
var shop=${JSON.stringify(shop)},home=${JSON.stringify(home)},driver=null,z=15,cx=0,cy=0,moved=false,tiles={},m=document.getElementById("m"),t=document.getElementById("t"),q=function(s){return document.querySelector(s)};
function X(p,k){return(p.lng+180)/360*256*Math.pow(2,k)}function Y(p,k){var s=Math.sin(p.lat*Math.PI/180);return(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*256*Math.pow(2,k)}
function fit(){var a=[shop,home,driver].filter(Boolean),W=m.clientWidth,H=m.clientHeight;if(!a.length)return;var r=function(f){var v=a.map(function(p){return f(p,z)});return[Math.min.apply(0,v),Math.max.apply(0,v)]},x,y;
for(z=15;;z--){x=r(X);y=r(Y);if(z<=4||(x[1]-x[0]<W-90&&y[1]-y[0]<H-90))break}cx=(x[0]+x[1])/2;cy=(y[0]+y[1])/2;draw()}
function draw(){var W=m.clientWidth,H=m.clientHeight,L=cx-W/2,T=cy-H/2,n=Math.pow(2,z),want={};
for(var x=Math.floor(L/256);x*256<L+W;x++)for(var y=Math.floor(T/256);y*256<T+H;y++){if(x<0||y<0||x>=n||y>=n)continue;var k=z+"/"+x+"/"+y;want[k]=1;if(!tiles[k]){var i=new Image();i.alt="";i.draggable=false;i.onload=function(){this.className="ok"};i.src="https://tile.openstreetmap.org/"+k+".png";tiles[k]=i;t.appendChild(i)}tiles[k].style.transform="translate("+Math.round(x*256-L)+"px,"+Math.round(y*256-T)+"px)"}
for(var o in tiles)if(!want[o]){tiles[o].remove();delete tiles[o]}
[[".s",shop],[".h",home],[".d",driver]].forEach(function(a){var e=q(a[0]);e.style.display=a[1]?"flex":"none";if(a[1])e.style.transform="translate("+(X(a[1],z)-L)+"px,"+(Y(a[1],z)-T)+"px) translate(-50%,-50%)"});
var from=driver||shop;q(".l path").setAttribute("d",from&&home?"M"+(X(from,z)-L)+" "+(Y(from,z)-T)+"L"+(X(home,z)-L)+" "+(Y(home,z)-T):"")}
function zoom(d){var n=Math.min(18,Math.max(4,z+d));if(n===z)return;var f=Math.pow(2,n-z);cx*=f;cy*=f;z=n;moved=true;draw()}
window.setDriver=function(p){driver=p;moved?draw():fit()};
var pts={},gap=0;function far(){var v=Object.keys(pts).map(function(k){return pts[k]});return v.length>1?Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]):0}
m.addEventListener("pointerdown",function(e){pts[e.pointerId]=[e.clientX,e.clientY];gap=far();q(".d").style.transition="none"});
m.addEventListener("pointermove",function(e){var p=pts[e.pointerId];if(!p)return;if(Object.keys(pts).length===1){cx-=e.clientX-p[0];cy-=e.clientY-p[1];moved=true}pts[e.pointerId]=[e.clientX,e.clientY];var g=far();if(gap&&g>gap*1.4){gap=g;zoom(1)}else if(gap&&g<gap/1.4){gap=g;zoom(-1)}draw()});
["pointerup","pointercancel","pointerleave"].forEach(function(n){m.addEventListener(n,function(e){delete pts[e.pointerId];gap=0;q(".d").style.transition=""})});
q(".z").addEventListener("click",function(e){var d=e.target.dataset.z;if(d)zoom(+d)});window.addEventListener("resize",function(){moved?draw():fit()});fit();
</script></body></html>`;
}
