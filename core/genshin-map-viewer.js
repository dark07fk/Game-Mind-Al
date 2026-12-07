'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinMapViewer=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const TILE=256;
  const COLORS={waypoint:'#72d6ff',statue:'#f5d76e',chest:'#f2ad55',oculus:'#9fe870',puzzle:'#d59cff',world_quest:'#ff8f9d',hidden_area:'#8ed9c4',other:'#e5e7eb'};
  function zoomSuffix(z){return (z<0?'N':'P')+Math.abs(z);}
  function tileUrl(meta,x,y,z){
    const template=meta.cdnTileUrlTemplate||meta.tileUrlTemplate;
    if(!template)throw new Error('بيانات الخريطة لا تحتوي قالب روابط المربعات');
    return template.replace(/\{mapId\}/g,String(meta.mapId))
      .replace(/\{mapVersion\}/g,String(meta.mapVersion))
      .replace(/\{x\}/g,String(x)).replace(/\{y\}/g,String(y))
      .replace(/\{suffix\}/g,zoomSuffix(z));
  }
  function gameToWorld(meta,x,y){return {x:x+meta.origin[0],y:y+meta.origin[1]};}
  function gridSize(meta,z){const s=2**z;return {cols:Math.floor(meta.totalSize[0]*s/TILE),rows:Math.floor(meta.totalSize[1]*s/TILE)};}
  function createGenshinMapViewer({canvas,onMarkerSelect=()=>{},onStatus=()=>{}}){
    if(!canvas||!canvas.getContext)throw new Error('عنصر لوحة الخريطة غير متاح');
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('تعذر إنشاء سياق رسم الخريطة');
    let meta=null,slug='',markers=[],zoom=-3,cx=0,cy=0,dpr=1,raf=0,destroyed=false;
    const images=new Map(),pointers=new Map();
    let lastPinch=0,lastMid=null;\n    const markerBuckets=new Map(),pointerStarts=new Map();\n    const bucketSize=512;\n    function bucketKey(x,y){return Math.floor(x/bucketSize)+','+Math.floor(y/bucketSize);}\n    function nearbyMarkers(wx,wy,radius){const found=[];const x0=Math.floor((wx-radius)/bucketSize),x1=Math.floor((wx+radius)/bucketSize),y0=Math.floor((wy-radius)/bucketSize),y1=Math.floor((wy+radius)/bucketSize);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const rows=markerBuckets.get(x+','+y);if(rows)found.push(...rows);}return found;}
    function size(){const r=canvas.getBoundingClientRect();return {w:Math.max(1,r.width),h:Math.max(1,r.height)};}
    function resize(){
      const s=size();dpr=Math.min(2,window.devicePixelRatio||1);
      canvas.width=Math.round(s.w*dpr);canvas.height=Math.round(s.h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);draw();
    }
    function clamp(){
      if(!meta)return;
      const s=size(),scale=2**zoom,halfW=s.w/2/scale,halfH=s.h/2/scale;
      const w=meta.totalSize[0],h=meta.totalSize[1];
      cx=w>=halfW*2?Math.max(halfW,Math.min(w-halfW,cx)):w/2;
      cy=h>=halfH*2?Math.max(halfH,Math.min(h-halfH,cy)):h/2;
    }
    function screen(worldX,worldY){
      const s=size(),scale=2**zoom;
      return {x:(worldX-cx)*scale+s.w/2,y:(worldY-cy)*scale+s.h/2};
    }
    function queue(){if(raf||destroyed)return;raf=requestAnimationFrame(()=>{raf=0;draw();});}
    function imageFor(url){
      if(images.has(url))return images.get(url);
      const img=new Image();img.decoding='async';
      const entry={img,ready:false,failed:false};
      img.onload=()=>{entry.ready=true;queue();};
      img.onerror=()=>{entry.failed=true;onStatus('بعض مربعات الخريطة لم تُحمّل؛ تحقق من اتصال الإنترنت أو توفر المربعات.');};
      img.src=url;images.set(url,entry);
      if(images.size>180){const first=images.keys().next().value;if(first)images.delete(first);}
      return entry;
    }
    function drawTiles(s){
      const z=Math.max(meta.minZoom,Math.min(meta.maxZoom,Math.round(zoom)));
      const scale=2**z,worldTile=TILE/scale;
      const halfW=s.w/2/2**zoom,halfH=s.h/2/2**zoom;
      const left=Math.max(0,Math.floor((cx-halfW)/worldTile));
      const right=Math.min(gridSize(meta,z).cols-1,Math.floor((cx+halfW)/worldTile));
      const top=Math.max(0,Math.floor((cy-halfH)/worldTile));
      const bottom=Math.min(gridSize(meta,z).rows-1,Math.floor((cy+halfH)/worldTile));
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const p=screen(x*worldTile,y*worldTile);
        const w=worldTile*2**zoom;
        const entry=imageFor(tileUrl(meta,x,y,z));
        if(entry.ready)ctx.drawImage(entry.img,p.x,p.y,w+1,w+1);
        else if(!entry.failed){ctx.fillStyle='#27332c';ctx.fillRect(p.x,p.y,w+1,w+1);}
      }
    }
    function drawMarkers(s){
      const scale=2**zoom,halfW=s.w/2/scale,halfH=s.h/2/scale;
      const left=cx-halfW-30/scale,right=cx+halfW+30/scale,top=cy-halfH-30/scale,bottom=cy+halfH+30/scale;
      for(const marker of markers){
        if(!Number.isFinite(marker.x)||!Number.isFinite(marker.y))continue;
        const p=gameToWorld(meta,marker.x,marker.y);
        if(p.x<left||p.x>right||p.y<top||p.y>bottom)continue;
        const q=screen(p.x,p.y),radius=Math.max(2.5,Math.min(7,3.5+zoom));
        ctx.beginPath();ctx.arc(q.x,q.y,radius,0,Math.PI*2);
        ctx.fillStyle=COLORS[marker.type]||COLORS.other;ctx.fill();
        ctx.lineWidth=1;ctx.strokeStyle='#17211b';ctx.stroke();
      }
    }
    function draw(){
      if(destroyed)return;
      const s=size();ctx.clearRect(0,0,s.w,s.h);ctx.fillStyle='#1b2720';ctx.fillRect(0,0,s.w,s.h);
      if(!meta){ctx.fillStyle='#e7eee8';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('حمّل بيانات meta.json ثم افتح الخريطة',s.w/2,s.h/2);return;}
      drawTiles(s);drawMarkers(s);
      ctx.fillStyle='#f2f5f1';ctx.font='12px system-ui';ctx.textAlign='left';
      ctx.fillText('مواقع معروضة: '+markers.length+' · التكبير: '+zoom.toFixed(1),10,s.h-12);
    }
    function setMeta(next,selectedSlug){
      if(!next||!Array.isArray(next.origin)||!Array.isArray(next.totalSize)||!Number.isFinite(next.mapId)||!Number.isFinite(next.minZoom)||!Number.isFinite(next.maxZoom))throw new Error('ملف meta.json لا يحتوي بيانات خريطة مكتملة');
      meta=next;slug=selectedSlug||'';
      zoom=meta.minZoom;cx=meta.totalSize[0]/2;cy=meta.totalSize[1]/2;
      images.clear();clamp();queue();
    }
    function setMarkers(rows){
      const prefix=slug+':';
      markers=(rows||[]).filter(m=>m.id.startsWith(prefix)&&Number.isFinite(m.x)&&Number.isFinite(m.y));
      queue();return markers.length;
    }
    function zoomBy(delta,anchor){
      if(!meta)return;
      const s=size(),px=anchor?.x??s.w/2,py=anchor?.y??s.h/2,old=2**zoom;
      const wx=cx+(px-s.w/2)/old,wy=cy+(py-s.h/2)/old;
      zoom=Math.max(meta.minZoom,Math.min(meta.maxZoom,zoom+delta));
      const next=2**zoom;cx=wx-(px-s.w/2)/next;cy=wy-(py-s.h/2)/next;clamp();queue();
    }
    function reset(){if(!meta)return;zoom=meta.minZoom;cx=meta.totalSize[0]/2;cy=meta.totalSize[1]/2;clamp();queue();}
    function pointerDown(e){canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pointerStarts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const a=[...pointers.values()];lastPinch=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);lastMid={x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};}}
    function pointerMove(e){
      if(!pointers.has(e.pointerId))return;
      const previous=pointers.get(e.pointerId),next={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,next);
      if(pointers.size===1){const scale=2**zoom;cx-=(next.x-previous.x)/scale;cy-=(next.y-previous.y)/scale;clamp();queue();}
      else if(pointers.size===2){
        const a=[...pointers.values()],distance=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),mid={x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};
        const rect=canvas.getBoundingClientRect();
        if(lastMid){const scale=2**zoom;cx-=(mid.x-lastMid.x)/scale;cy-=(mid.y-lastMid.y)/scale;}
        if(lastPinch>0&&distance>0)zoomBy(Math.log2(distance/lastPinch),{x:mid.x-rect.left,y:mid.y-rect.top});
        lastPinch=distance;lastMid=mid;clamp();queue();
      }
    }
    function pointerUp(e){
      const wasTap=pointers.size===1;
      pointers.delete(e.pointerId);
      if(pointers.size<2){lastPinch=0;lastMid=null;}
      if(wasTap&&!moved&&meta){
        const r=canvas.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top,s=size(),scale=2**zoom;
        const wx=cx+(sx-s.w/2)/scale,wy=cy+(sy-s.h/2)/scale;
        let best=null,bestD=13**2;
        for(const marker of markers){const p=gameToWorld(meta,marker.x,marker.y),q=screen(p.x,p.y),d=(q.x-sx)**2+(q.y-sy)**2;if(d<bestD){best=marker;bestD=d;}}
        onMarkerSelect(best);
      }
    }
    function wheel(e){e.preventDefault();const r=canvas.getBoundingClientRect();zoomBy(-e.deltaY/500,{x:e.clientX-r.left,y:e.clientY-r.top});}
    canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
    canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);
    canvas.addEventListener('wheel',wheel,{passive:false});
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
    observer?.observe(canvas);
    resize();
    return Object.freeze({setMeta,setMarkers,zoomIn:()=>zoomBy(.5),zoomOut:()=>zoomBy(-.5),reset,draw,destroy(){
      destroyed=true;if(raf)cancelAnimationFrame(raf);observer?.disconnect();
      canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);
      canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerUp);
      canvas.removeEventListener('wheel',wheel);
    }});
  }
  return Object.freeze({zoomSuffix,tileUrl,gameToWorld,gridSize,createGenshinMapViewer});
});
