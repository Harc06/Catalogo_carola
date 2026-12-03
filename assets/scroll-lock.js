/* Bloqueo del scroll de fondo mientras una hoja (bottom sheet) o ventana está abierta.
 *
 * Uso: <script src="/assets/scroll-lock.js" data-sheets=".sheet,.cart" defer></script>
 *
 * - Detecta si alguna capa de data-sheets está realmente visible (no oculta,
 *   no transparente y dentro de la pantalla), sin importar cómo se abra
 *   (clase open/show, atributo hidden o elemento agregado al DOM).
 * - Bloquea el fondo de forma compatible con Safari de iPhone/iPad: fija el body
 *   en su posición actual y la restaura al cerrar. Si el contenido hace scroll en
 *   "body > main" (iPad/PC), también lo congela.
 * - Evita que el scroll de la hoja se propague a la página y que la hoja se
 *   desplace hacia los lados.
 */
(function(){
  var script=document.currentScript;
  var SELECTOR=String((script&&script.dataset.sheets)||"").trim();
  if(!SELECTOR)return;

  // Contención del scroll dentro de cada hoja (sin afectar sus carruseles internos).
  var css=SELECTOR.split(",").map(function(s){s=s.trim();return s?s+"{overscroll-behavior:contain;overflow-x:hidden}"+s+" *{overscroll-behavior:contain}":""}).join("");
  var style=document.createElement("style");
  style.setAttribute("data-scroll-lock","");
  style.textContent=css;
  (document.head||document.documentElement).appendChild(style);

  var locked=false,savedY=0,savedMain=null,raf=0;

  function shown(el){
    if(el.hidden)return false;
    var cs=getComputedStyle(el);
    if(cs.display==="none"||cs.visibility==="hidden"||Number(cs.opacity)===0)return false;
    var r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.bottom>1&&r.right>1&&r.top<innerHeight-1&&r.left<innerWidth-1;
  }
  function mainScroller(){
    var m=document.querySelector("body > main");
    if(!m)return null;
    var oy=getComputedStyle(m).overflowY;
    return (oy==="auto"||oy==="scroll")&&m.scrollHeight>m.clientHeight?m:null;
  }
  function lock(){
    if(locked||!document.body)return;
    locked=true;
    savedY=window.scrollY||window.pageYOffset||0;
    var b=document.body.style;
    b.position="fixed";b.top=(-savedY)+"px";b.left="0";b.right="0";b.width="100%";b.overflow="hidden";
    savedMain=mainScroller();
    if(savedMain)savedMain.style.overflow="hidden";
    document.documentElement.classList.add("sheet-scroll-locked");
  }
  function unlock(){
    if(!locked||!document.body)return;
    locked=false;
    var b=document.body.style;
    b.position="";b.top="";b.left="";b.right="";b.width="";b.overflow="";
    if(savedMain){savedMain.style.overflow="";savedMain=null}
    document.documentElement.classList.remove("sheet-scroll-locked");
    // Restaura al instante (sin la animación de scroll-behavior:smooth).
    var html=document.documentElement,prev=html.style.scrollBehavior;
    html.style.scrollBehavior="auto";
    window.scrollTo(0,savedY);
    html.style.scrollBehavior=prev;
  }
  function check(){
    raf=0;
    var els=document.querySelectorAll(SELECTOR),open=false;
    for(var i=0;i<els.length;i++){if(shown(els[i])){open=true;break}}
    if(open)lock();else unlock();
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(check)}

  new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["class","style","hidden","open","aria-hidden"]});
  document.addEventListener("transitionend",schedule,true);
  document.addEventListener("animationend",schedule,true);
  window.addEventListener("resize",schedule);
  schedule();
})();
