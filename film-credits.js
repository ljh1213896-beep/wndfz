const reel = document.querySelector('#credits-roll');
const windowFrame = document.querySelector('#credits-window');
const skip = document.querySelector('#skip-credits');
const end = document.querySelector('#credits-end');
const replay = document.querySelector('#replay-route');
const route = new URLSearchParams(location.search).get('room');
if (['rural','town'].includes(route)) replay.href = './prototype.html?story=opening&room='+route;
let scroll;
function finish() {
  scroll?.cancel();
  windowFrame.hidden = skip.hidden = true;
  end.hidden = false;
  window.scrollTo(0,0);
  replay.focus({preventScroll:true});
}
skip.addEventListener('click',finish);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  skip.textContent = '结束字幕';
} else {
  scroll = reel.animate([
    {transform:'translateY(100dvh)'},
    {transform:'translateY(-100%)'},
  ], {duration:24000, easing:'linear', fill:'both'});
  scroll.onfinish = finish;
}
