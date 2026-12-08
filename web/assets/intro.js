'use strict';
// Jalan duluan di <head>: animasi masuk diputar kalau udah lewat 10 detik dari animasi terakhir.
// Alamat di address bar dibikin /#download.
(function startIntro() {
  const INTRO_GAP_MS = 10000;
  const INTRO_LENGTH_MS = 10000;
  const lastIntroAt = Number(localStorage.getItem('yd_intro_at') || 0);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (window.location.pathname !== '/' || window.location.hash !== '#download') history.replaceState(null, '', '/#download');
  if (reduceMotion || Date.now() - lastIntroAt < INTRO_GAP_MS) return;
  localStorage.setItem('yd_intro_at', String(Date.now()));
  document.documentElement.classList.add('intro-play');
  setTimeout(() => document.documentElement.classList.remove('intro-play'), INTRO_LENGTH_MS);
})();
