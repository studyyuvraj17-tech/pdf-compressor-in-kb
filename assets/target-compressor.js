
(function(){
var $=function(id){return document.getElementById(id)},file=null,busy=false;
var params=new URLSearchParams(location.search),requested=parseInt(params.get("size"),10);
if(Number.isFinite(requested)&&requested>=10){$("kb").value=Math.min(requested,100000)}
if(location.hash==="#tool"){window.addEventListener("load",function(){setTimeout(function(){$("tool").scrollIntoView({behavior:"smooth",block:"start"});$("drop").focus({preventScroll:true})},80)})}
var pdfLibrariesPromise=null;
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
function fmt(b){return b>=1048576?(b/1048576).toFixed(2)+" MB":Math.round(b/1024)+" KB"}
function say(h){$("out").innerHTML=h}
var sampleSelected=false;
function track(name,params){if(!sampleSelected&&window.__pdfkbAnalyticsAllowed===true&&typeof window.gtag==="function"){window.gtag("event",name,params||{})}}
function clearPreviousResult(){if(activeObjectUrl){URL.revokeObjectURL(activeObjectUrl);activeObjectUrl=null}say("");progress(null)}
function progress(p){var b=$("bar");b.style.display=p==null?"none":"block";if(p!=null)b.firstElementChild.style.width=Math.max(0,Math.min(100,Math.round(p*100)))+"%"}
function setFile(f,isSample){
 if(busy||!f)return;
 sampleSelected=isSample===true;
 if(f.type!=="application/pdf"&&!/\.pdf$/i.test(f.name)){file=null;$("go").disabled=true;$("fname").textContent="";$("fsize").textContent="";$("file").value="";say('<span class="err">That is not a PDF.</span>');return}
 if(f.size===0){file=null;$("go").disabled=true;$("fname").textContent="";$("fsize").textContent="";say('<span class="err">The selected file is empty.</span>');return}
 clearPreviousResult();file=f;$("fname").textContent=f.name;$("fsize").textContent=fmt(f.size);$("go").disabled=false;track("pdf_file_selected",{file_size_kb:Math.round(f.size/1024)})
}
$("file").addEventListener("change",function(e){setFile(e.target.files[0])});
$("sample-pdf").addEventListener("click",async function(){
 if(busy)return;
 busy=true;$("sample-pdf").disabled=true;$("go").disabled=true;$("file").disabled=true;
 $("sample-status").textContent="Creating sample PDF…";
 try{
  await loadPdfLibraries();
  var doc=await PDFLib.PDFDocument.create(), font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  var page=doc.addPage([595,842]);
  page.drawText("PDFCompressInKB - synthetic test document",{x:35,y:790,size:20,font:font});
  page.drawText("Not a real certificate. Use only for compression testing.",{x:35,y:760,size:12,font:font});
  [8,10,12,16].forEach(function(size,i){page.drawText("Fine print "+size+" pt: ABC 0123456789",{x:35,y:705-i*36,size:size,font:font});});
  page.drawText("Check selectable text, thin lines and page order.",{x:35,y:515,size:12,font:font});
  for(var i=0;i<15;i++)page.drawLine({start:{x:35,y:470-i*8},end:{x:550,y:470-i*8},thickness:.25+i*.08});
  var canvas=document.createElement("canvas");canvas.width=1200;canvas.height=900;
  var ctx=canvas.getContext("2d"),pixels=ctx.createImageData(canvas.width,canvas.height),seed=42;
  for(var p=0;p<pixels.data.length;p+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;var x=(p/4)%canvas.width,y=Math.floor(p/4/canvas.width),noise=(seed>>>24)%65;pixels.data[p]=(x/5+noise)%256;pixels.data[p+1]=(y/4+noise)%256;pixels.data[p+2]=(x/8+y/6+noise)%256;pixels.data[p+3]=255;}
  ctx.putImageData(pixels,0,0);
  var img=await doc.embedJpg(await (await toBlob(canvas,.96)).arrayBuffer());
  canvas.width=canvas.height=1;
  var second=doc.addPage([595,842]);second.drawText("Page 2 - detailed synthetic image",{x:35,y:790,size:17,font:font});second.drawImage(img,{x:35,y:300,width:525,height:393.75});
  var data=await doc.save({useObjectStreams:true});busy=false;
  $("file").value="";setFile(new File([data],"synthetic-compression-test.pdf",{type:"application/pdf"}),true);
  $("sample-status").textContent="Sample loaded: "+data.length.toLocaleString("en-US")+" bytes. Choose a target, compress and compare the actual results.";
 }catch(e){$("sample-status").textContent="Could not generate the sample. Check your connection and retry.";}
 finally{busy=false;$("sample-pdf").disabled=false;$("file").disabled=false;$("go").disabled=!file;}
});
var drop=$("drop");
["dragenter","dragover"].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add("over")})});
["dragleave","drop"].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove("over")})});
drop.addEventListener("drop",function(e){setFile(e.dataTransfer.files[0])});
function updatePresets(){var value=Number($("kb").value);$("chips").querySelectorAll("button[data-kb]").forEach(function(button){var active=Number(button.getAttribute("data-kb"))===value;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});}
$("chips").addEventListener("click",function(e){var button=e.target.closest("button[data-kb]");if(!button)return;$("kb").value=button.getAttribute("data-kb");updatePresets();});
$("kb").addEventListener("input",updatePresets);
updatePresets();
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
var activeObjectUrl=null;
var previewState={original:null,compressed:null,page:1,zoom:1,mode:"both",method:"lossless"};
function makeEl(tag,className,textContent){var el=document.createElement(tag);if(className)el.className=className;if(textContent!=null)el.textContent=textContent;return el}
function renderPdfPage(pdf,pageNumber,canvas,scale){
 return pdf.getPage(pageNumber).then(function(page){
  var viewport=page.getViewport({scale:scale});
  canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));
  var ctx=canvas.getContext("2d",{alpha:false});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
  return page.render({canvasContext:ctx,viewport:viewport}).promise;
 });
}
function updatePreviewPage(){
 var state=previewState,wraps=$("out").querySelectorAll(".preview-canvas-wrap");
 if(!state.original||!state.compressed)return;
 var pairs=[{pdf:state.original,canvas:$("preview-original")},{pdf:state.compressed,canvas:$("preview-compressed")}];
 pairs.forEach(function(pair){if(pair.canvas)renderPdfPage(pair.pdf,state.page,pair.canvas,1.15*state.zoom).catch(function(){})});
 wraps.forEach(function(wrap){wrap.style.display=state.mode==="before"?(wrap.dataset.side==="after"?"none":"block"):state.mode==="after"?(wrap.dataset.side==="before"?"none":"block"):"block"});
 var label=$("preview-page-label");if(label)label.textContent="Page "+state.page+" of "+Math.min(3,state.original.numPages,state.compressed.numPages);
 var thumbs=$("out").querySelectorAll("[data-preview-page]");thumbs.forEach(function(button){button.setAttribute("aria-pressed",String(Number(button.dataset.previewPage)===state.page))});
}
async function renderPreview(result,sourceFile,method){
 var panel=$("out").querySelector(".preview-panel");if(!panel)return;
 var loading=panel.querySelector(".preview-loading");
 try{
  await loadPdfLibraries();
  var originalTask=pdfjsLib.getDocument({data:await sourceFile.arrayBuffer(),isEvalSupported:false});
  var compressedTask=pdfjsLib.getDocument({data:await result.arrayBuffer(),isEvalSupported:false});
  var docs=await Promise.all([originalTask.promise,compressedTask.promise]);
  previewState.original=docs[0];previewState.compressed=docs[1];previewState.page=1;previewState.zoom=1;previewState.mode="both";previewState.method=method;
  var count=Math.min(3,docs[0].numPages,docs[1].numPages),thumbs=panel.querySelector(".preview-thumbs");
  for(var i=1;i<=count;i++){
   var btn=makeEl("button","preview-thumb");btn.type="button";btn.dataset.previewPage=String(i);btn.setAttribute("aria-pressed",String(i===1));
   var canvas=makeEl("canvas");var label=makeEl("span","","Page "+i);btn.appendChild(canvas);btn.appendChild(label);thumbs.appendChild(btn);
   await renderPdfPage(docs[0],i,canvas,.22);
   btn.addEventListener("click",function(){previewState.page=Number(this.dataset.previewPage);updatePreviewPage()});
  }
  if(loading)loading.remove();
  updatePreviewPage();
 }catch(error){
  if(loading)loading.textContent="Preview could not be rendered in this browser. You can still download and inspect the PDF in a PDF viewer.";
 }
}
function addPreview(card,result,sourceFile,method){
 var panel=makeEl("section","preview-panel");panel.setAttribute("aria-label","PDF preview before download");
 var head=makeEl("div","preview-head");head.appendChild(makeEl("strong","","Preview before download"));
 var badge=makeEl("span","preview-badge",method==="image"?"Image-based compression":method==="original"?"Original file retained":"Lossless");
 head.appendChild(badge);panel.appendChild(head);
 if(method==="image"){
  panel.appendChild(makeEl("p","preview-warning","This output may lose text selectability and image clarity. Review every page before submitting. Text may be flattened into images."));
 }
 panel.appendChild(makeEl("p","preview-loading","Preparing a preview of the first pages…"));
 var thumbs=makeEl("div","preview-thumbs");thumbs.setAttribute("aria-label","Page thumbnails");panel.appendChild(thumbs);
 var controls=makeEl("div","preview-controls");
 var before=makeEl("button","","Before");before.type="button";before.addEventListener("click",function(){previewState.mode="before";updatePreviewPage()});
 var after=makeEl("button","","After");after.type="button";after.addEventListener("click",function(){previewState.mode="after";updatePreviewPage()});
 var both=makeEl("button","","Compare");both.type="button";both.addEventListener("click",function(){previewState.mode="both";updatePreviewPage()});
 var minus=makeEl("button","","−");minus.type="button";minus.setAttribute("aria-label","Zoom out");minus.addEventListener("click",function(){previewState.zoom=Math.max(.65,previewState.zoom-.15);updatePreviewPage()});
 var plus=makeEl("button","","+");plus.type="button";plus.setAttribute("aria-label","Zoom in");plus.addEventListener("click",function(){previewState.zoom=Math.min(2.2,previewState.zoom+.15);updatePreviewPage()});
 var pageLabel=makeEl("span","","Page 1");pageLabel.id="preview-page-label";controls.append(before,after,both,minus,plus,pageLabel);panel.appendChild(controls);
 var compare=makeEl("div","preview-compare");
 function pageSide(label,id,side){var box=makeEl("div","preview-page");box.appendChild(makeEl("h4","",label));var wrap=makeEl("div","preview-canvas-wrap");wrap.dataset.side=side;var canvas=makeEl("canvas");canvas.id=id;wrap.appendChild(canvas);box.appendChild(wrap);return box}
 compare.append(pageSide("Original PDF","preview-original","before"),pageSide("Compressed PDF","preview-compressed","after"));panel.appendChild(compare);
 card.appendChild(panel);
}
function showResult(result,target,originalSize,note,sourceFile,method){
 if(activeObjectUrl){URL.revokeObjectURL(activeObjectUrl);activeObjectUrl=null}
 var under=result.size<=target,percent=originalSize>0?Math.max(0,(1-result.size/originalSize)*100):0;
 var card=document.createElement("div");card.className="result-card";
 var heading=document.createElement("div");heading.className="result-heading";
 var icon=document.createElement("span");icon.className="status-icon "+(under?"ok":"warn");icon.textContent=under?"✓":"!";
 var title=document.createElement("span");title.textContent=under?"Within your size limit — check before upload":"Target not reached";
 heading.appendChild(icon);heading.appendChild(title);card.appendChild(heading);
 var stats=document.createElement("div");stats.className="result-stats";
 function stat(label,value){var el=document.createElement("div");el.className="result-stat";var l=document.createElement("span");l.textContent=label;var v=document.createElement("strong");v.textContent=value;el.appendChild(l);el.appendChild(v);stats.appendChild(el)}
 stat("Original size",fmt(originalSize));stat("Compressed size",(result.size/1024).toFixed(1)+" KB");
 stat("Size reduction",(originalSize>result.size?percent.toFixed(1):"0.0")+"%");stat("Target",(target/1024).toFixed(0)+" KB maximum");stat("Exact output bytes",result.size.toLocaleString("en-US"));stat("Limit difference",Math.abs(target-result.size).toLocaleString("en-US")+" bytes "+(under?"available":"over"));card.appendChild(stats);
 var detail=document.createElement("p");detail.className="result-note";detail.textContent=under?(note||"The output is within your selected size target. Open the downloaded file and check that all text, signatures and details remain readable."):(note||"The output is larger than your selected target. Do not submit it where the size limit is strict.");card.appendChild(detail);
 addPreview(card,result,sourceFile,method||"lossless");
 activeObjectUrl=URL.createObjectURL(result);var name=sourceFile.name.replace(/\.pdf$/i,"").replace(/[\\/:"*?<>|]/g,"_")+"-compressed.pdf";
 var actions=document.createElement("div");actions.className="result-actions";
 var link=document.createElement("a");link.className="dl";link.href=activeObjectUrl;link.download=name;link.textContent=method==="original"?"Download original PDF":"Download compressed PDF";link.addEventListener("click",function(){track("pdf_download_click",{target_met:under,output_size_kb:Math.round(result.size/1024)})});actions.appendChild(link);
 if(!under){var retry=document.createElement("button");retry.type="button";retry.className="retry";retry.textContent="Try a larger target ("+(Math.ceil(result.size/1024)+10)+" KB)";retry.addEventListener("click",function(){$("kb").value=Math.min(100000,Math.ceil(result.size/1024)+10);updatePresets();$("kb").focus();say('<span class="warn">Target updated. Click Compress PDF to try again.</span>');});actions.appendChild(retry)}
 if(method==="image"){
  var softer=document.createElement("button");softer.type="button";softer.className="retry";softer.textContent="Try a softer quality";softer.addEventListener("click",function(){
   var current=Number($("kb").value)||Math.ceil(target/1024);$("kb").value=Math.min(100000,Math.max(current+10,Math.ceil(current*1.2),Math.ceil(result.size/1024)+5));updatePresets();run();
  });actions.appendChild(softer);
 }
 var adjust=document.createElement("button");adjust.type="button";adjust.className="retry";adjust.textContent="Adjust target size";adjust.addEventListener("click",function(){$("kb").disabled=false;$("kb").focus();$("kb").scrollIntoView({behavior:"smooth",block:"center"});});actions.appendChild(adjust);
 var another=document.createElement("button");another.type="button";another.className="retry";another.textContent="Choose another PDF";another.addEventListener("click",function(){clearPreviousResult();file=null;$("file").value="";$("fname").textContent="Drop your PDF here or browse";$("fsize").textContent="PDF files up to 100 MB · Your file stays on your device";$("go").disabled=true;$("file").click()});actions.appendChild(another);card.appendChild(actions);
 say("");$("out").appendChild(card);renderPreview(result,sourceFile,method||"lossless");card.setAttribute("tabindex","-1");card.focus({preventScroll:true});track("pdf_compression_complete",{target_met:under,input_size_kb:Math.round(originalSize/1024),output_size_kb:Math.round(result.size/1024),target_size_kb:Math.round(target/1024)})
}
async function run(){
 if(busy||!file)return;
 var kb=Number($("kb").value);
 if(!Number.isFinite(kb)||!Number.isInteger(kb)||kb<10||kb>100000){
  say('<span class="err">Enter a whole-number target between 10 and 100000 KB.</span>');return;
 }
 var target=kb*1024;
 if(file.size>100*1024*1024){
  say('<span class="err">This file is larger than the 100 MB browser-processing limit. Please use a smaller PDF.</span>');return;
 }
 busy=true;$("go").disabled=true;$("file").disabled=true;$("kb").disabled=true;$("preserve-text").disabled=true;$("sample-pdf").disabled=true;
 var preserve=$("preserve-text").checked;
 track("pdf_compression_start",{input_size_kb:Math.round(file.size/1024),target_size_kb:kb});say("Validating PDF…");progress(.02);
 try{
  var bytes=await file.arrayBuffer();
  var signature=new Uint8Array(bytes,0,Math.min(bytes.byteLength,5));
  if(signature.length<5||String.fromCharCode.apply(null,signature)!=="%PDF-"){
   throw new Error("invalid-pdf");
  }
  if(file.size<=target){
   showResult(file,target,file.size,"No compression was needed because the original file is already within your selected target.",file,"original");
   return;
  }
  say("Loading PDF tools…");progress(.05);
  await loadPdfLibraries();
  var result=null,note="",method="lossless";
  try{
   var doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});
   var lossless=new Blob([await doc.save({useObjectStreams:true})],{type:"application/pdf"});
   if(lossless.size<=target){result=lossless;note="Lossless re-save reached the target; the document structure is preserved as supported by pdf-lib."}
   else if(preserve){result=lossless.size<file.size?lossless:file;method=result===file?"original":"lossless";note="Text-preservation mode: the target was not reached. Pages were not converted to images. Increase the limit or explicitly allow image compression.";}
  }catch(e){
   if(e&&(/encrypted|password/i.test(String(e.message))||e.name==="EncryptedPDFError")){
    throw new Error("encrypted-pdf");
   }
   // Some PDFs cannot be parsed by pdf-lib but can still be rendered by PDF.js.
  }
  if(!result&&preserve){throw new Error("preserve-unavailable");}
  if(!result){
   method="image";
   say("Preparing PDF for compression…");
   var loading=pdfjsLib.getDocument({data:bytes.slice(0),isEvalSupported:false});
   var pdf;
   try{pdf=await loading.promise}catch(e){
    if(e&&((e.name==="PasswordException")||/password|encrypted/i.test(String(e.message))))throw new Error("encrypted-pdf");
    throw new Error("invalid-pdf");
   }
   if(pdf.numPages>150)throw new Error("too-many-pages");
   var best=await compressToTarget(pdf,target);
   if(!best||!best.blob)throw new Error("compression-failed");
   result=best.blob;
   if(result.size>=file.size){result=file;method="original";}
   note=best.fit
    ?"Target reached using image-based compression. Text selection, links, forms, bookmarks and accessibility information may not be preserved."
    :"The smallest tested result is still above your target. Try a larger target to improve readability.";
   if(pdf.destroy)await pdf.destroy();
  }
  progress(1);
  if(result.size>target&&!preserve)note="Target not reached: the smallest available output is still above the limit. You can inspect the result, but do not submit it where the size limit is strict.";
  showResult(result,target,file.size,note,file,method);
 }catch(err){
  console.error(err);
  var message="Could not process this PDF. Please try another file.";
  if(err.message==="libraries-unavailable")message="The PDF tools could not be loaded. Check your internet connection and try again.";
  else if(err.message==="invalid-pdf")message="This file does not appear to be a valid PDF, or the PDF is damaged.";
  else if(err.message==="encrypted-pdf")message="This PDF is password-protected. Remove its password protection and try again.";
  else if(err.message==="too-many-pages")message="This PDF has more than 150 pages, which exceeds the current browser-processing limit.";
  else if(err.message==="canvas-unavailable")message="Your browser could not create a canvas for this PDF page.";
  else if(err.message==="preserve-unavailable")message="A structural re-save was not possible. The original was not changed. Choose a larger target or explicitly allow image compression.";
  else if(err.message==="compression-failed")message="Compression could not create a valid output. Try a different PDF.";
  track("pdf_compression_error",{reason:err&&err.message?String(err.message).slice(0,40):"unknown"});
  $("out").textContent=message;
 }finally{
  progress(null);busy=false;$("go").disabled=!file;$("file").disabled=false;$("kb").disabled=false;$("preserve-text").disabled=false;$("sample-pdf").disabled=false;
 }
}
window.addEventListener("beforeunload",function(){if(activeObjectUrl)URL.revokeObjectURL(activeObjectUrl)});
$("go").addEventListener("click",run);
})();
