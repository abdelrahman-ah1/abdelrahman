/* Shared behaviour: colour theme and English/Arabic switching.
   English lives in the HTML. Each page sets window.SITE_I18N = {ar:{...}, en:{...}} before
   loading this file: "ar" holds the Arabic for every data-i18n key, "en" only holds strings
   that are not in the markup (for example a button's temporary "copied" label).
   Markup hooks:
     data-i18n="key"        replaces textContent
     data-i18n-html="key"   replaces innerHTML (only for our own strings that carry inline tags)
     data-i18n-attr="alt:key;aria-label:key2"  replaces attributes */
(function(){
  var root=document.documentElement;
  var calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  var page=window.SITE_I18N||{};
  var base={
    en:{langButton:'العربية',langAria:'Switch to Egyptian Arabic',theme:'Theme',toDark:'Switch to dark theme',toLight:'Switch to light theme'},
    ar:{langButton:'English',langAria:'Switch to English',theme:'الوضع',toDark:'التبديل للوضع الداكن',toLight:'التبديل للوضع الفاتح',skipMain:'انتقل إلى المحتوى'}
  };
  var dict={en:{},ar:{}};
  ['en','ar'].forEach(function(l){
    [base[l],page[l]||{}].forEach(function(src){for(var k in src)dict[l][k]=src[k]});
  });

  // Remember the English that ships in the markup so switching back needs no second copy.
  var textEls=[].slice.call(document.querySelectorAll('[data-i18n]'));
  var htmlEls=[].slice.call(document.querySelectorAll('[data-i18n-html]'));
  var attrEls=[].slice.call(document.querySelectorAll('[data-i18n-attr]'));
  textEls.forEach(function(el){el._en=el.textContent;if(!(el.dataset.i18n in dict.en))dict.en[el.dataset.i18n]=el._en});
  htmlEls.forEach(function(el){el._en=el.innerHTML});
  attrEls.forEach(function(el){
    el._attrs=el.dataset.i18nAttr.split(';').map(function(pair){
      var p=pair.split(':');return {name:p[0].trim(),key:p[1].trim(),en:el.getAttribute(p[0].trim())};
    });
  });

  var current='en',listeners=[];
  function t(key){return current==='ar'&&dict.ar[key]!=null?dict.ar[key]:dict.en[key]}
  function pick(key,en){return current==='ar'&&dict.ar[key]!=null?dict.ar[key]:en}

  var langButton=document.getElementById('language');
  var themeButton=document.getElementById('theme');

  function isDark(){
    var cur=root.getAttribute('data-theme');
    return cur==='dark'||(!cur&&matchMedia('(prefers-color-scheme:dark)').matches);
  }
  function labelTheme(){
    if(!themeButton)return;
    themeButton.textContent=t('theme');
    themeButton.setAttribute('aria-label',t(isDark()?'toLight':'toDark'));
  }

  function setLanguage(lang){
    current=lang==='ar'?'ar':'en';
    var arabic=current==='ar';
    root.lang=arabic?'ar-EG':'en';
    root.dir=arabic?'rtl':'ltr';
    textEls.forEach(function(el){el.textContent=pick(el.dataset.i18n,el._en)});
    htmlEls.forEach(function(el){el.innerHTML=pick(el.dataset.i18nHtml,el._en)});
    attrEls.forEach(function(el){el._attrs.forEach(function(a){
      var v=pick(a.key,a.en);if(v!=null)el.setAttribute(a.name,v);
    })});
    if(langButton){
      langButton.textContent=t('langButton');
      langButton.setAttribute('lang',arabic?'en':'ar');
      langButton.setAttribute('aria-label',t('langAria'));
    }
    labelTheme();
    try{localStorage.setItem('language',current)}catch(e){}
    listeners.forEach(function(fn){fn(current)});
  }

  var saved='en';
  try{saved=localStorage.getItem('language')==='ar'?'ar':'en'}catch(e){}
  setLanguage(saved);
  if(langButton)langButton.addEventListener('click',function(){setLanguage(current==='ar'?'en':'ar')});

  if(themeButton)themeButton.addEventListener('click',function(){
    var next=isDark()?'light':'dark';
    var apply=function(){root.setAttribute('data-theme',next);try{localStorage.setItem('theme',next)}catch(e){}labelTheme()};
    if(document.startViewTransition&&!calm){
      var r=themeButton.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,end=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
      document.startViewTransition(apply).ready.then(function(){
        root.animate({clipPath:['circle(0 at '+x+'px '+y+'px)','circle('+end+'px at '+x+'px '+y+'px)']},{duration:700,easing:'cubic-bezier(.2,.7,.2,1)',pseudoElement:'::view-transition-new(root)'});
      });
    }else apply();
  });

  window.Site={
    t:t,
    calm:calm,
    lang:function(){return current},
    onLang:function(fn){listeners.push(fn)}
  };
})();
