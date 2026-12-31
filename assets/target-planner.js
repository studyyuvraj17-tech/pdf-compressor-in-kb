
(function(){
  "use strict";
  var byId=function(id){return document.getElementById(id)};
  var limit=byId("home-limit"),unit=byId("home-unit"),margin=byId("home-margin"),output=byId("home-plan-output"),note=byId("home-plan-note"),apply=byId("home-apply"),target=byId("kb"),drop=byId("drop");
  var planned=0;
  function recalculate(){
    var value=Number(limit.value),factor=Number(unit.value),reserve=Number(margin.value);
    if(!limit.validity.valid||!Number.isInteger(value)||value<1||value>100000){planned=0;output.textContent="Enter a valid limit";note.textContent="Use a whole number between 1 and 100,000.";apply.disabled=true;return;}
    var portalBytes=value*factor;
    var allowed=Math.floor(portalBytes*(100-reserve)/100);
    planned=Math.min(100000,Math.floor(allowed/1024));
    if(planned<10){output.textContent="Below 10 KB";note.textContent="The suggested target is below this compressor’s minimum of 10 KB. Check the portal rules or use a smaller source file.";apply.disabled=true;return;}
    output.textContent=planned.toLocaleString("en-US")+" KB";
    note.textContent=portalBytes.toLocaleString("en-US")+" byte limit; "+allowed.toLocaleString("en-US")+" bytes after the margin. This tool target permits up to "+(planned*1024).toLocaleString("en-US")+" bytes."+(Math.floor(allowed/1024)>100000?" Capped at the compressor's maximum setting.":"");
    apply.disabled=false;
  }
  [limit,unit,margin].forEach(function(el){el.addEventListener("input",recalculate);el.addEventListener("change",recalculate);});
  recalculate();
  apply.addEventListener("click",function(){
    if(planned<10)return;
    if(target.disabled){note.textContent="Compression is running. Apply the new target after it finishes.";return;}
    target.value=String(planned);
    target.dispatchEvent(new Event("input",{bubbles:true}));
    target.focus({preventScroll:true});
    byId("tool").scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  });
  drop.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!byId("file").disabled)byId("file").click();}});
  var checks=Array.from(byId("home-checklist").querySelectorAll("input"));
  function updateChecks(){var n=checks.filter(function(c){return c.checked;}).length;byId("home-check-bar").value=n;byId("home-check-status").textContent=n+" of "+checks.length+" checked";}
  checks.forEach(function(c){c.addEventListener("change",updateChecks);});updateChecks();
  if("IntersectionObserver" in window&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    var observer=new IntersectionObserver(function(entries){entries.forEach(function(entry){if(entry.isIntersecting){entry.target.classList.add("home-inview");observer.unobserve(entry.target);}});},{threshold:.08});
    document.querySelectorAll(".content>section").forEach(function(section){observer.observe(section);});
  }
})();
