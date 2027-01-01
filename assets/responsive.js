(function(){
 function viewport(){document.documentElement.style.setProperty('--visual-viewport-height',Math.round(window.visualViewport?.height||window.innerHeight)+'px')}
 window.visualViewport?.addEventListener('resize',viewport);window.addEventListener('resize',viewport);viewport();
})();
