(function(){
"use strict";
const $=id=>document.getElementById(id);
const config=JSON.parse($("compact-config").textContent);
const locale=document.documentElement.lang||"en";
const num=new Intl.NumberFormat(locale);
let file=null,busy=false,activeUrl=null,pdfLibrariesPromise=null;
const input=$("file"),targetInput=$("kb"),go=$("go"),out=$("out"),drop=$("drop");
if(!input||!targetInput||!go||!out||!drop)return;
function text(tag,value,className){
 const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el;
}
function progress(v){
 const bar=$("bar");if(!bar)return;bar.style.display=v==null?"none":"block";
 if(v!=null&&bar.firstElementChild)bar.firstElementChild.style.width=Math.round(Math.max(0,Math.min(1,v))*100)+"%";
}
function clear(){if(activeUrl){URL.revokeObjectURL(activeUrl);activeUrl=null;}out.replaceChildren();}
function fail(message){clear();out.append(text("p",message,"err"));}
function setFile(f){
 if(!f||busy)return;clear();file=null;go.disabled=true;
 if((f.type!=="application/pdf"&&!/\.pdf$/i.test(f.name))||f.size<5){input.value="";fail(config.invalid);return;}
 if(f.size>100*1024*1024){input.value="";fail("PDF ≤ 100 MiB");return;}
 file=f;$("fname").textContent=f.name;$("fsize").textContent=num.format(f.size)+" B";go.disabled=false;
}
function choose(n){
 if(!busy&&Number.isInteger(n)&&n>=10&&n<=100000){targetInput.value=String(n);}
}
const requested=Number(new URLSearchParams(location.search).get("size"));choose(requested);
input.addEventListener("change",e=>setFile(e.target.files[0]));
drop.setAttribute("tabindex","0");drop.setAttribute("role","button");
drop.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!busy)input.click();}});
for(const event of ["dragenter","dragover"])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.add("over");});
for(const event of ["dragleave","drop"])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.remove("over");});
drop.addEventListener("drop",e=>setFile(e.dataTransfer.files[0]));
document.querySelectorAll("#chips a, [data-size]").forEach(button=>{
 const raw=Number(button.dataset.size||button.textContent.trim());
 const n=raw===1000?1024:raw;if(!Number.isInteger(n))return;
 if(button.tagName==="A"){button.href="#tool";button.setAttribute("role","button");}
 button.addEventListener("click",e=>{e.preventDefault();choose(n);});
 button.addEventListener("keydown",e=>{if(e.key===" "){e.preventDefault();choose(n);}});
});
window.addEventListener("beforeunload",()=>{if(activeUrl)URL.revokeObjectURL(activeUrl);});
function lock(on){busy=on;go.disabled=on||!file;input.disabled=on;targetInput.disabled=on;}
function show(result,cap,method,original){
 clear();const actual=result.size,met=actual<=cap;
 out.append(text("p",num.format(original)+" B → "+num.format(actual)+" B","result-note"));
 out.append(text("strong",(met?"✓ ":"! ")+num.format(actual)+" B "+(met?"≤":">")+" "+num.format(cap)+" B",met?"ok":"warn"));
 if(config.range){
  const [low,high]=config.range.map(k=>k*1024);
  out.append(text("p",(actual>=low&&actual<=high?"✓ ":"! ")+num.format(actual)+" B / "+num.format(low)+"–"+num.format(high)+" B",actual>=low&&actual<=high?"ok":"warn"));
  if(actual<low)out.append(text("p","Below the requested range. This compressor does not pad files to a minimum size.","warn"));
 }
 if(method==="image")out.append(text("p",config.image,"result-note"));
 if(!met)out.append(text("p",config.over,"warn"));
 if(method==="original")out.append(text("p",config.original,"result-note"));
 if(method==="resave")out.append(text("p",config.resave,"result-note"));
 out.append(text("p",config.check,"result-note"));
 activeUrl=URL.createObjectURL(result);
 const link=text("a",config.download,"dl");link.href=activeUrl;
 link.download=file.name.replace(/\.pdf$/i,"")+"-compressed.pdf";out.append(link);
}
function loadScript(src){
 return new Promise(function(resolve,reject){
  var script=document.createElement("script");
  script.src=src;
  script.async=true;
  script.onload=resolve;
  script.onerror=function(){reject(new Error("libraries-unavailable"))};
  document.head.appendChild(script);
 });
}
function loadPdfLibraries(){
 if(!pdfLibrariesPromise){
  pdfLibrariesPromise=Promise.all([
   loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"),
   loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js")
  ]).then(function(){
   if(!window.pdfjsLib||!window.PDFLib)throw new Error("libraries-unavailable");
   window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }).catch(function(error){
   pdfLibrariesPromise=null;
   throw error;
  });
 }
 return pdfLibrariesPromise;
}
function toBlob(canvas,q){return new Promise(function(resolve,reject){canvas.toBlob(function(blob){if(blob)resolve(blob);else reject(new Error("Could not encode PDF page image"));},"image/jpeg",q)})}
async function buildCandidate(pdf,scale,quality,onProgress){
 var doc=await PDFLib.PDFDocument.create();
 var total=pdf.numPages;
 for(var i=1;i<=total;i++){
  var page=null,canvas=null;
  try{
   page=await pdf.getPage(i);
   var base=page.getViewport({scale:1});
   var pageScale=scale;
   var maxPixels=8000000;
   if(base.width*base.height*pageScale*pageScale>maxPixels){
    pageScale=Math.sqrt(maxPixels/(base.width*base.height));
   }
   var vp=page.getViewport({scale:pageScale});
   canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.floor(vp.width));
   canvas.height=Math.max(1,Math.floor(vp.height));
   var ctx=canvas.getContext("2d",{alpha:false});
   if(!ctx)throw new Error("canvas-unavailable");
   ctx.fillStyle="#fff";
   ctx.fillRect(0,0,canvas.width,canvas.height);
   await page.render({canvasContext:ctx,viewport:vp}).promise;
   var blob=await toBlob(canvas,quality);
   var image=await doc.embedJpg(await blob.arrayBuffer());
   var outPage=doc.addPage([base.width,base.height]);
   outPage.drawImage(image,{x:0,y:0,width:base.width,height:base.height});
   blob=null;image=null;
   if(onProgress)onProgress(i,total);
  }finally{
   if(canvas){canvas.width=0;canvas.height=0;canvas=null}
   if(page&&page.cleanup)page.cleanup();
  }
 }
 var bytes=await doc.save({useObjectStreams:true});
 return new Blob([bytes],{type:"application/pdf"});
}
async function compressToTarget(pdf,target){
 // Try the clearest render settings first. Then move to smaller renders/quality.
 // Stop once the target is met; keep only the best candidate to limit memory use.
 var settings=[
  [1.5,.88],[1.5,.78],[1.25,.82],[1.25,.72],
  [1,.82],[1,.70],[.85,.72],[.70,.68],
  [.55,.62],[.45,.55],[.35,.45]
 ];
 var best=null,attempt=0,total=settings.length;
 for(var i=0;i<settings.length;i++){
  attempt++;
  var candidate=await buildCandidate(pdf,settings[i][0],settings[i][1],function(page,totalPages){
   progress(Math.min(.94,.08+.84*((attempt-1+page/totalPages)/total)));
  });
  if(!best||candidate.size<best.size){
   best=candidate;
  }else{
   candidate=null;
  }
  if(best.size<=target){
   return {blob:best,fit:true,scale:settings[i][0],quality:settings[i][1]};
  }
 }
 return best?{blob:best,fit:false,scale:null,quality:null}:null;
}

async function run(){
 if(busy||!file)return;
 const kb=Number(targetInput.value);
 if(!Number.isInteger(kb)||kb<10||kb>100000){fail(config.target);return;}
 const cap=kb*1024;lock(true);clear();out.append(text("p",config.loading));progress(.02);
 let pdf;
 try{
  const bytes=await file.arrayBuffer();
  if(String.fromCharCode(...new Uint8Array(bytes,0,Math.min(bytes.byteLength,5)))!=="%PDF-"){fail(config.invalid);return;}
  if(file.size<=cap){show(file,cap,"original",file.size);return;}
  await loadPdfLibraries();
  let result=file,method="original";
  try {
   const doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});
   const lossless=new Blob([await doc.save({useObjectStreams:true})],{type:"application/pdf"});
   if(lossless.size<result.size){result=lossless;method="resave";}
  } catch(error) {
   if(/encrypt|password/i.test(String(error.message))||error.name==="EncryptedPDFError")throw error;
  }
  if(result.size>cap){
   pdf=await pdfjsLib.getDocument({data:bytes.slice(0),isEvalSupported:false}).promise;
   if(pdf.numPages>150){fail("PDF ≤ 150 pages");return;}
   const best=await compressToTarget(pdf,cap);
   if(best&&best.blob&&best.blob.size<result.size){result=best.blob;method="image";}
  }
  show(result,cap,method,file.size);
 }catch(error){console.error(error);fail(config.error);}
 finally{if(pdf&&pdf.destroy)await pdf.destroy().catch(()=>{});progress(null);lock(false);}
}
go.addEventListener("click",run);
})();
