// Cards cycle through their pictures. Videos play a short snippet from the start, then hand over.
document.querySelectorAll('.rotate').forEach(function(box){
  var items=box.querySelectorAll('img,video');
  if(items.length<2)return;
  var i=0,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var show=function(el){el.classList.add('on');if(el.tagName==='VIDEO'){el.currentTime=0;el.play().catch(function(){})}};
  var hide=function(el){el.classList.remove('on');if(el.tagName==='VIDEO')setTimeout(function(){el.pause()},700)};
  show(items[0]);
  if(reduce)return;
  var step=function(){
    hide(items[i]);
    i=(i+1)%items.length;
    show(items[i]);
    setTimeout(step,items[i].tagName==='VIDEO'?2400:1800);
  };
  setTimeout(step,items[0].tagName==='VIDEO'?2400:1800);
});
