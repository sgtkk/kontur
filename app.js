'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scrolling = () => reduceMotion.matches ? 'instant' : 'smooth';

// Keep section links in sync with scrolling, including direct #fragment visits.
const header = $('.masthead');
const sections = $$('main > section[id]');
const sectionLinks = $$('header nav a, dialog nav a');
let frame = 0;
let lastSection;
function updateHeader() {
  frame = 0;
  header.classList.toggle('scrolled', window.scrollY > 24);
  const marker = Math.max(header.offsetHeight + 20, window.innerHeight * 0.32);
  const visible = sections.filter(section => section.getBoundingClientRect().top <= marker);
  const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
  const name = atBottom ? 'contacts' : visible.at(-1)?.id;
  if (name === lastSection) return;
  lastSection = name;
  sectionLinks.forEach(link => {
    if (link.hash === '#' + name) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function requestHeaderUpdate() {
  if (!frame) frame = requestAnimationFrame(updateHeader);
}
window.addEventListener('scroll', requestHeaderUpdate, { passive: true });
window.addEventListener('resize', requestHeaderUpdate);
window.addEventListener('pageshow', requestHeaderUpdate);
new ResizeObserver(requestHeaderUpdate).observe(document.body);
updateHeader();

const menu = $('#mobile-menu');
const trigger = $('header .menu');
trigger.addEventListener('click', () => {
  menu.showModal();
  scheduleSlide();
  trigger.setAttribute('aria-expanded', 'true');
});
menu.addEventListener('close', () => {
  trigger.setAttribute('aria-expanded', 'false');
  scheduleSlide();
});
menu.addEventListener('click', event => {
  if (event.target.closest('a,button') || event.target === menu) menu.close();
});
matchMedia('(min-width:941px)').addEventListener('change', event => {
  if (event.matches && menu.open) menu.close();
});

const album = $('.slides');
const slides = $$('img', album);
const hero = $('.hero');
const previewBar = $('.previews');
const previews = $$('.previews button');
const slideDelay = 3000;
let current = 0;
let slideTimer;
let heroVisible = false;
let swipe;

// Each return to the hero or manual selection earns the photo a full interval.
function scheduleSlide() {
  clearTimeout(slideTimer);
  if (reduceMotion.matches || !heroVisible || document.hidden || menu.open || swipe ||
      previewBar.querySelector(':focus-visible')) return;
  slideTimer = setTimeout(() => {
    const next = slides[(current + 1) % slides.length];
    if (next.complete && next.naturalWidth) advance(1, 'auto');
    else scheduleSlide();
  }, slideDelay);
}
reduceMotion.addEventListener('change', scheduleSlide);
document.addEventListener('visibilitychange', scheduleSlide);
previewBar.addEventListener('focusin', scheduleSlide);
previewBar.addEventListener('focusout', scheduleSlide);
new IntersectionObserver(([entry]) => {
  heroVisible = entry.intersectionRatio >= .2;
  scheduleSlide();
}, {threshold:.2}).observe(hero);

function advance(step, source = 'manual') {
  current = (current + step + slides.length) % slides.length;
  album.classList.toggle('auto', source === 'auto');
  album.classList.toggle('instant', source === 'keyboard');
  slides.forEach((image, index) => {
    image.classList.toggle('active', index === current);
    image.setAttribute('aria-hidden', String(index !== current));
  });
  previews.forEach((button,index) => button.setAttribute('aria-pressed',String(index === current)));
  scheduleSlide();
}
previews.forEach((button,index) => {
  button.onclick = event => advance(index - current, event.detail ? 'manual' : 'keyboard');
  button.onkeydown = event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    advance(event.key === 'ArrowRight' ? 1 : -1, 'keyboard');
    previews[current].focus({preventScroll:true});
  };
});
hero.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.target.closest('button,a') || event.pointerType === 'mouse') return;
  swipe = { x: event.clientX, y: event.clientY };
  scheduleSlide();
});
hero.addEventListener('pointercancel', () => {
  swipe = null;
  scheduleSlide();
});
hero.addEventListener('pointerup', event => {
  if (!swipe || !event.isPrimary) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.4)) {
    advance(dx < 0 ? 1 : -1);
  } else scheduleSlide();
});

const filters = $$('.filters button');
const more = $('.more');
const works = $$('.grid .piece');
let category = 'all';
let expanded = false;
function showWorks() {
  const count = expanded || category !== 'all' ? works.length : 6;
  works.forEach((piece, index) => {
    piece.hidden = index >= count || (category !== 'all' && piece.dataset.category !== category);
  });
  filters.forEach(button => button.setAttribute('aria-pressed', String(category === button.dataset.filter)));
  more.hidden = category !== 'all';
  more.setAttribute('aria-expanded', String(expanded));
  more.textContent = expanded ? 'Свернуть' : 'Показать ещё';
}
filters.forEach(button => button.onclick = () => {
  if (button.dataset.filter === category) return;
  category = button.dataset.filter;
  showWorks();
});
more.addEventListener('click', () => {
  expanded = !expanded;
  showWorks();
  if (expanded) works[6].focus({preventScroll:true});
  (expanded ? works[6] : $('#works')).scrollIntoView({block:'start', behavior:scrolling()});
});
showWorks();

const rail = $('.rail');
const prev = $('#sketches .prev');
const next = $('#sketches .next');
function railState() {
  prev.disabled = rail.scrollLeft < 8;
  next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 8;
}
function moveRail(dir) {
  const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
  const page = Math.max(1, Math.floor((rail.clientWidth + 10) / step));
  rail.scrollBy({left:dir * step * page, behavior:scrolling()});
}
prev.onclick = () => moveRail(-1);
next.onclick = () => moveRail(1);
rail.addEventListener('scroll',railState,{passive:true});
new ResizeObserver(railState).observe(rail);
railState();

// Use the active filter and preserve each work's Telegram draft while paging.
function openWork(piece, entries = $$('.piece:not([hidden])', piece.closest('.collection'))) {
  const viewer = new PhotoSwipe({
    dataSource:entries.map(entry => {
      if (entry.dataset.category === 'route') {
        const { alt, width, height } = entry.dataset;
        return { src:entry.href, alt, width:Number(width), height:Number(height) };
      }
      const thumbnail = $('img',entry);
      return {
        src:entry.href, msrc:thumbnail.src, alt:thumbnail.alt,
        width:Number(thumbnail.getAttribute('width')),
        height:Number(thumbnail.getAttribute('height')),
        element:entry, thumbCropped:true
      };
    }),
    index:entries.indexOf(piece),
    paddingFn:({x,y}) => ({top:y<500?38:56,bottom:x<=720?116:86,left:0,right:0}),
    bgOpacity:1, showHideAnimationType:'fade',
    showAnimationDuration:reduceMotion.matches?0:200, hideAnimationDuration:reduceMotion.matches?0:160,
    closeTitle:'Закрыть',zoomTitle:'Изменить масштаб',
    arrowPrevSVG:'Назад',arrowNextSVG:'Далее',
    arrowPrevTitle:'Предыдущая работа',arrowNextTitle:'Следующая работа',
    indexIndicatorSep:' из ',errorMsg:'Не удалось загрузить фото', tapAction:'zoom'
  });
  viewer.on('uiRegister', () => {
    viewer.ui.registerElement({
      name:'caption',appendTo:'root',order:10,
      onInit(el) {
        const name = document.createElement('span');
        name.setAttribute('aria-live','polite');
        const contact = $('header .btn').cloneNode(true);
        contact.className = 'btn primary';
        el.append(name,contact);
        viewer.on('change', () => {
          const info = entries[viewer.currIndex].dataset;
          name.textContent = info.title;
          contact.href = info.ask;
          if (info.category === 'route') {
            contact.querySelector('use').setAttribute('href','#pin');
            contact.lastChild.textContent = 'Яндекс Карты';
          } else contact.lastChild.textContent = info.category === 'sketch' ? 'Обсудить эскиз' : 'Обсудить с Анной';
        });
      }
    });
  });
  viewer.on('afterInit', () => viewer.element.setAttribute('aria-label',piece.dataset.category === 'route' ? 'Путь до кабинета' : 'Просмотр работы'));
  viewer.init();
}
$$('.piece').forEach(piece => piece.addEventListener('click',event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !window.PhotoSwipe) return;
  event.preventDefault();
  openWork(piece);
}));


$('.route-photo:not([hidden])').addEventListener('click', event => {
  if (!window.PhotoSwipe || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const entries = $$('.route-photo');
  const photoIndex = $$('.route-thumbs img', event.currentTarget).indexOf(event.target);
  openWork(entries[photoIndex] || entries[0], entries);
});


