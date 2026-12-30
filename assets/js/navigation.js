document.addEventListener('DOMContentLoaded', () => {
  const header = document.getElementById('site-header');
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.getElementById('main-nav');
  function close() { toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-label','Open menu'); nav.classList.remove('open'); }
  toggle.addEventListener('click', () => { if(toggle.getAttribute('aria-expanded')==='true') close(); else {toggle.setAttribute('aria-expanded','true'); toggle.setAttribute('aria-label','Close menu'); nav.classList.add('open');} });
  nav.addEventListener('click', e => { if (e.target.closest('a')) close(); });
  document.addEventListener('keydown', e => { if(e.key==='Escape' && nav.classList.contains('open')) {close(); toggle.focus();} });
  let pending = false;
  function update(){header.classList.toggle('scrolled',window.scrollY>30); pending=false;}
  window.addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(update);}}, {passive:true});
  update();
});
