/* Comportamiento unificado para hojas (bottom sheets) y ventanas.
 *
 * Mejora las hojas existentes sin cambiar cómo se abren ni cómo se cierran:
 *   - Barrita superior y gesto de deslizar hacia abajo para cerrar (pantallas táctiles,
 *     solo en hojas ancladas al borde inferior).
 *   - Tecla Escape cierra la hoja de arriba.
 *   - Botones de acción fijos al fondo (data-footers), con el fondo real del panel.
 *   - role="dialog" y aria-modal en paneles que no los tienen.
 * Para cerrar usa el propio botón de cerrar de cada hoja (data-close); si no hay,
 * hace clic en data-close-fallback o en el fondo de la hoja, igual que una persona.
 *
 * <script src="/assets/sheet-kit.js" defer
 *   data-sheets=".modal"            capas raíz
 *   data-panels=".modal-panel"      panel dentro de la capa (o la capa misma)
 *   data-close=".modal-close"       botón de cerrar
 *   data-heads=".modal-head"        zonas desde donde se puede arrastrar
 *   data-handles=".existing-handle" barritas que ya existen (no se agrega otra)
 *   data-footers=".modal-actions"   pies de acción a fijar
 *   data-close-fallback=".overlay"></script>
 */
(function(){
  var d=(document.currentScript&&document.currentScript.dataset)||{};
  var ROOTS=(d.sheets||"").trim();
  if(!ROOTS)return;
  var PANELS=(d.panels||"").trim(),CLOSE=(d.close||"").trim(),HEADS=(d.heads||"").trim(),
      HANDLES=(d.handles||"").trim(),FOOTERS=(d.footers||"").trim(),FALLBACK=(d.closeFallback||"").trim();
  var touch=window.matchMedia&&matchMedia("(pointer:coarse)").matches;

  var css=".sk-handle{flex:none;width:44px;height:5px;margin:9px auto 3px;border-radius:999px;background:rgba(120,104,90,.38)}"+
    "@media (pointer:fine){.sk-handle{display:none}}"+
    ".sk-dragging{transition:none!important}"+
    (FOOTERS?"@media (max-width:700px){"+FOOTERS.split(",").map(function(s){return s.trim()+"{position:sticky;bottom:0;z-index:6;padding-top:10px;padding-bottom:calc(10px + env(safe-area-inset-bottom))}"}).join("")+"}":"");
  var st=document.createElement("style");st.setAttribute("data-sheet-kit","");st.textContent=css;
  (document.head||document.documentElement).appendChild(st);

  function shown(el){
    if(el.hidden)return false;
    var cs=getComputedStyle(el);
    if(cs.display==="none"||cs.visibility==="hidden"||Number(cs.opacity)===0)return false;
    var r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.bottom>1&&r.right>1&&r.top<innerHeight-1&&r.left<innerWidth-1;
  }
  function openRoots(){
    return Array.prototype.filter.call(document.querySelectorAll(ROOTS),shown);
  }
  function topRoot(){
    var roots=openRoots(),best=null,bz=-Infinity;
    roots.forEach(function(r){var z=parseInt(getComputedStyle(r).zIndex,10);z=isNaN(z)?0:z;if(z>=bz){bz=z;best=r}});
    return best;
  }
  function panelOf(root){
    if(PANELS&&root.matches(PANELS))return root;
    return (PANELS&&root.querySelector(PANELS))||root;
  }
  function rootOf(el){return el&&el.closest?el.closest(ROOTS):null}
  function isBottomSheet(panel){
    var r=panel.getBoundingClientRect();
    return r.bottom>=innerHeight-2&&r.top>40;
  }
  function closeRoot(root){
    if(!root)return;
    var btn=CLOSE?root.querySelector(CLOSE):null;
    if(btn){btn.click();return}
    var f=FALLBACK?document.querySelector(FALLBACK):null;
    if(f){f.click();return}
    root.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}));
  }
  function surface(el){
    for(var n=el.parentElement;n&&n!==document.documentElement;n=n.parentElement){
      var bg=getComputedStyle(n).backgroundColor;
      if(bg&&bg!=="transparent"&&!/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)/.test(bg))return bg;
    }
    return "";
  }

  // Mejora cada hoja cuando se vuelve visible.
  function enhance(){
    raf=0;
    openRoots().forEach(function(root){
      var panel=panelOf(root);
      if(!panel.hasAttribute("role"))panel.setAttribute("role","dialog");
      if(!panel.hasAttribute("aria-modal"))panel.setAttribute("aria-modal","true");
      if(touch&&isBottomSheet(panel)&&!panel.querySelector(".sk-handle")&&!(HANDLES&&panel.querySelector(HANDLES))){
        var h=document.createElement("div");h.className="sk-handle";h.setAttribute("aria-hidden","true");
        panel.insertBefore(h,panel.firstChild);
      }
      if(FOOTERS)Array.prototype.forEach.call(root.querySelectorAll(FOOTERS),function(f){
        var bg=surface(f);if(bg)f.style.backgroundColor=bg;
      });
    });
  }
  var raf=0;function schedule(){if(!raf)raf=requestAnimationFrame(enhance)}
  new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["class","style","hidden","aria-hidden"]});
  document.addEventListener("transitionend",schedule,true);
  schedule();

  // Escape cierra la hoja de arriba.
  document.addEventListener("keydown",function(e){
    if(e.key!=="Escape"||e.defaultPrevented)return;
    var root=topRoot();if(!root)return;
    e.preventDefault();closeRoot(root);
  });

  // Deslizar hacia abajo para cerrar, desde la barrita o el encabezado.
  var drag=null;
  var DRAG_ZONES=[".sk-handle",HANDLES,HEADS].filter(Boolean).join(",");
  function interactive(t){return t.closest("button,a,input,select,textarea,label,[contenteditable],[role=button]")}
  document.addEventListener("touchstart",function(e){
    if(e.touches.length!==1||!DRAG_ZONES)return;
    var t=e.target;if(!t.closest||!t.closest(DRAG_ZONES)||interactive(t))return;
    var root=rootOf(t);if(!root||!shown(root))return;
    var panel=panelOf(root);if(!isBottomSheet(panel))return;
    drag={root:root,panel:panel,y0:e.touches[0].clientY,t0:Date.now(),dy:0};
    panel.classList.add("sk-dragging");
  },{passive:true});
  document.addEventListener("touchmove",function(e){
    if(!drag)return;
    var dy=Math.max(0,e.touches[0].clientY-drag.y0);
    drag.dy=dy;drag.panel.style.translate="0 "+dy+"px";
    if(dy>0&&e.cancelable)e.preventDefault();
  },{passive:false});
  function endDrag(){
    if(!drag)return;
    var g=drag;drag=null;
    var v=g.dy/Math.max(1,Date.now()-g.t0);
    g.panel.classList.remove("sk-dragging");
    g.panel.style.transition="translate .22s ease";
    if(g.dy>110||(g.dy>40&&v>0.6)){
      g.panel.style.translate="0 100vh";
      setTimeout(function(){closeRoot(g.root);setTimeout(function(){g.panel.style.translate="";g.panel.style.transition=""},350)},180);
    }else{
      g.panel.style.translate="0 0";
      setTimeout(function(){g.panel.style.translate="";g.panel.style.transition=""},240);
    }
  }
  document.addEventListener("touchend",endDrag,{passive:true});
  document.addEventListener("touchcancel",endDrag,{passive:true});
})();
