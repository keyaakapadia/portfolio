(function(){
  var root=new URL('../../index.html',document.currentScript.src).href;
  var norm=function(t){return t.trim().toLowerCase()};
  var works=document.querySelector('.sec-title + .works');
  var bar;
  function apply(tag){
    if(!works)return;
    var n=0;
    works.querySelectorAll('.work').forEach(function(w){
      var hit=!tag||[].some.call(w.querySelectorAll('.tag'),function(t){return norm(t.textContent)===tag});
      w.hidden=!hit;
      if(hit)n++;
    });
    if(!bar){
      bar=document.createElement('div');bar.className='tag-filter';
      works.parentNode.insertBefore(bar,works);
    }
    bar.hidden=!tag;
    if(tag){
      bar.innerHTML='<span>Showing <b></b> · '+n+' project'+(n==1?'':'s')+'</span><button type="button">Clear ✕</button>';
      var label=tag;
      [].some.call(works.querySelectorAll('.tag'),function(t){if(norm(t.textContent)===tag){label=t.textContent.trim();return true}});
      bar.querySelector('b').textContent=label;
      bar.querySelector('button').onclick=function(){history.replaceState(null,'',location.pathname+'#work');apply('')};
    }
  }
  document.addEventListener('click',function(e){
    var el=e.target.closest('.tag');
    if(!el)return;
    e.preventDefault();e.stopPropagation();
    var tag=norm(el.textContent);
    if(works){
      history.replaceState(null,'','?tag='+encodeURIComponent(tag)+'#work');
      apply(tag);
      document.getElementById('work').scrollIntoView({behavior:'smooth'});
    }else location.href=root+'?tag='+encodeURIComponent(tag)+'#work';
  },true);
  var q=new URLSearchParams(location.search).get('tag');
  if(q)apply(norm(q));

  // pixel icons: 9x9 bitmaps, drawn as one square per pixel so they can
  // print in row by row when the card is hovered
  var ICONS={
    code:['.........','.#.......','..#......','...#.....','..#......','.#..####.','.........','.........','.........'],
    cursor:['.#.......','.##......','.###.....','.####....','.#####...','.######..','.###.....','.#..##...','....##...'],
    chart:['.......#.','.......#.','.....#.#.','.....#.#.','...#.#.#.','...#.#.#.','.#.#.#.#.','.#.#.#.#.','#########'],
    spark:['....#....','....#....','...#.#...','..#...#..','##.....##','..#...#..','...#.#...','....#....','....#....'],
    browser:['#########','#########','#.......#','#.......#','#.......#','#.......#','#.......#','#########','.........'],
    monitor:['#########','#.......#','#.......#','#.......#','#.......#','#########','....#....','..#####..','.........'],
    page:['.#######.','.#.....#.','.#.###.#.','.#.....#.','.#.###.#.','.#.....#.','.#.##..#.','.#.....#.','.#######.'],
    book:['.........','###...###','#..#.#..#','#...#...#','#...#...#','#...#...#','###.#.###','...###...','.........'],
    megaphone:['.........','......##.','....##.#.','####...#.','#..#...#.','####...#.','....##.#.','......##.','.........'],
    heart:['.........','.##...##.','#..#.#..#','#...#...#','#.......#','.#.....#.','..#...#..','...#.#...','....#....'],
    box:['.........','#########','#...#...#','#########','.#.....#.','.#.....#.','.#.....#.','.#######.','.........'],
    particles:['##.......','##....#..','.........','....###..','....###..','#...###..','.........','..##....#','..##.....'],
    phone:['..#####..','..#...#..','..#...#..','..#...#..','..#...#..','..#...#..','..#...#..','..#.#.#..','..#####..'],
    printer:['..#####..','..#...#..','#########','#.......#','#.....#.#','#.......#','#.#####.#','..#...#..','..#####..'],
    poster:['....#....','.#######.','.#.....#.','.#.###.#.','.#.###.#.','.#.....#.','.#.###.#.','.#.....#.','.#######.'],
    play:['.........','....#....','....##...','##..###..','....####.','##..###..','....##...','....#....','.........'],
    grid:['.........','.###.###.','.###.###.','.###.###.','.........','.###.###.','.###.#.#.','.###.###.','.........'],
    eye:['.........','.........','..#####..','.#..#..#.','#..###..#','.#..#..#.','..#####..','.........','.........'],
    flow:['###......','#.#####..','###...#..','......#..','......#..','.....###.','.....#.#.','.....###.','.........'],
    tee:['..##.##..','.#..#..#.','#.......#','##.....##','..#...#..','..#...#..','..#...#..','..#####..','.........'],
    tree:['...###...','...###...','....#....','.#######.','.#.....#.','###...###','###...###','.........','.........'],
    pencil:['.......#.','......#.#','.....#.#.','....#.#..','...#.#...','..#.#....','.#.#.....','.##......','#........'],
    ai:['...#.....','...#.....','..###....','#######..','..###....','...#...#.','...#..###','.......#.','.........'],
    dot:['.........','.........','.........','....#....','...###...','....#....','.........','.........','.........'],
    // case-page labels and pills
    why:['...###...','..#...#..','......#..','.....#...','....#....','....#....','.........','....#....','.........'],
    did:['....#....','.#.###.#.','..#####..','.###.###.','###...###','.###.###.','..#####..','.#.###.#.','....#....'],
    learn:['...###...','..#...#..','.#.....#.','.#.....#.','..#...#..','...#.#...','...###...','...###...','....#....'],
    tools:['.##...##.','.#.....#.','.#.....#.','.#.....#.','.#.....#.','.#.....#.','.#.....#.','.##...##.','.........'],
    drop:['....#....','...#.#...','..#...#..','.#.....#.','.#.....#.','.#.....#.','..#...#..','...###...','.........'],
    arrow:['.........','...#####.','......##.','.....#.#.','....#..#.','...#...#.','..#......','.#.......','.........'],
    back:['.........','.........','..#......','.#.......','#########','.#.......','..#......','.........','.........']
  };
  var MAP={'creative coding':'code','computational design':'code','interaction design':'cursor','data visualization':'chart',
    'brand identity':'spark','visual identity':'eye','web design':'browser','digital design':'monitor','editorial design':'page',
    'zine':'book','campaign design':'megaphone','social art direction':'heart','packaging':'box','type design':'pencil','packaging design':'box',
    'generative design':'particles','product design':'phone','print design':'printer','poster design':'poster',
    'motion design':'play','visual system':'grid','prototyping':'flow','merchandise':'tee','information architecture':'tree',
    'illustration':'pencil','ai':'ai'};
  var NS='http://www.w3.org/2000/svg';
  function icon(name){
    var svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 9 9');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','px');
    ICONS[name].forEach(function(row,y){
      for(var x=0;x<9;x++)if(row[x]=='#'){
        var r=document.createElementNS(NS,'rect');
        r.setAttribute('x',x);r.setAttribute('y',y);r.setAttribute('width',1);r.setAttribute('height',1);
        r.style.setProperty('--d',(y*40+x*6)+'ms');
        svg.appendChild(r);
      }
    });
    return svg;
  }
  document.querySelectorAll('.tag').forEach(function(t){
    if(t.querySelector('svg'))return;
    t.insertBefore(icon(MAP[norm(t.textContent)]||'dot'),t.firstChild);
  });
  // anything else that asks for one by name: brief labels, the View pill
  document.querySelectorAll('[data-px]').forEach(function(el){
    if(el.querySelector('svg.px')||!ICONS[el.dataset.px])return;
    el.insertBefore(icon(el.dataset.px),el.firstChild);
  });
  window.pxIcon=function(name){return icon(ICONS[name]?name:'dot')};
})();
