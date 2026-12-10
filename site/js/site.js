// BRM Asset — comportamento e animações do site.
// Mesmo vocabulário do site do Grupo Beiramar: revelação ao rolar, cabeçalho
// que muda com a rolagem e números que contam até o valor final.
(function () {
  var reduce = !document.documentElement.classList.contains('motion');

  // Tradução PT/EN. O HTML é sempre em português; os textos em inglês ficam em
  // js/i18n-en.js. A escolha fica salva no navegador (vale para todas as páginas)
  // e um link com ?lang=en abre o site direto em inglês.
  var I18N = (function () {
    var dict = window.BRM_I18N_EN || {};
    var lang = 'pt';
    var texts = new Map();     // nó de texto -> texto original em português
    var attrs = new Map();     // elemento -> { atributo: valor original }
    var title = null, description = null;
    var ATTRS = ['alt', 'aria-label', 'placeholder', 'title'];
    var listeners = [];

    function key(str) { return str.replace(/\s+/g, ' ').trim(); }
    function t(str) { return lang === 'en' && dict[key(str)] ? dict[key(str)] : str; }

    function translateNode(node) {
      var original = texts.has(node) ? texts.get(node) : node.nodeValue;
      var k = key(original);
      if (!dict[k]) return;
      if (!texts.has(node)) texts.set(node, original);
      var edges = original.match(/^(\s*)[\s\S]*?(\s*)$/);
      node.nodeValue = lang === 'en' ? edges[1] + dict[k] + edges[2] : original;
    }

    function translateAttrs(el) {
      ATTRS.forEach(function (name) {
        if (!el.hasAttribute(name)) return;
        var saved = attrs.get(el) || {};
        if (!(name in saved)) saved[name] = el.getAttribute(name);
        attrs.set(el, saved);
        var original = saved[name];
        el.setAttribute(name, lang === 'en' && dict[key(original)] ? dict[key(original)] : original);
      });
    }

    function apply(next) {
      lang = next === 'en' ? 'en' : 'pt';
      var root = document.documentElement;
      root.lang = lang === 'en' ? 'en' : 'pt-BR';
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var p = n.parentNode && n.parentNode.nodeName;
          return p === 'SCRIPT' || p === 'STYLE' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        }
      });
      while (walker.nextNode()) translateNode(walker.currentNode);
      document.querySelectorAll('[alt],[aria-label],[placeholder],[title]').forEach(translateAttrs);
      if (title === null) title = document.title;
      document.title = t(title);
      var meta = document.querySelector('meta[name="description"]');
      if (meta) {
        if (description === null) description = meta.getAttribute('content');
        meta.setAttribute('content', t(description));
      }
      document.querySelectorAll('[data-lang]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
      });
      listeners.forEach(function (fn) { fn(lang); });
      root.classList.remove('i18n-pending');
    }

    function set(next) {
      try { localStorage.setItem('brm-lang', next); } catch (e) {}
      apply(next);
    }

    function stored() {
      try { return localStorage.getItem('brm-lang') === 'en' ? 'en' : 'pt'; } catch (e) { return 'pt'; }
    }

    return {
      t: t, apply: apply, set: set, stored: stored,
      lang: function () { return lang; },
      decimal: function () { return lang === 'en' ? '.' : ','; },
      onChange: function (fn) { listeners.push(fn); }
    };
  })();

  document.addEventListener('DOMContentLoaded', function () {
    var header = document.querySelector('.page header');

    // Seletor de idioma: no cabeçalho e, no celular, também dentro do menu
    var switcher = document.querySelector('.lang-switch');
    var nav = header && header.querySelector('nav');
    if (switcher && nav) {
      var menuSwitch = switcher.cloneNode(true);
      menuSwitch.classList.add('lang-switch--menu');
      menuSwitch.removeAttribute('style');
      nav.appendChild(menuSwitch);
    }
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lang]');
      if (b) I18N.set(b.dataset.lang);
    });
    // Separador decimal dos números grandes ("+2,2" em português, "+2.2" em inglês)
    I18N.onChange(function () {
      document.querySelectorAll('.page span[style*="font-size: 60px"]').forEach(function (el) {
        var n = el.firstChild;
        if (n && n.nodeType === 3) n.nodeValue = n.nodeValue.replace(/(\d)[.,](\d)/, '$1' + I18N.decimal() + '$2');
      });
    });
    if (I18N.stored() === 'en') I18N.apply('en');

    var hero = document.querySelector('.page > section.hero');

    // Menu do cabeçalho em telas estreitas
    var toggle = document.querySelector('.nav-toggle');
    if (toggle && header) {
      var iconOpen = toggle.innerHTML;
      var iconClose = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';
      var setMenu = function (open) {
        header.classList.toggle('is-open', open);
        document.documentElement.classList.toggle('menu-open', open);
        toggle.innerHTML = open ? iconClose : iconOpen;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', I18N.t(open ? 'Fechar menu' : 'Abrir menu'));
      };
      toggle.addEventListener('click', function () { setMenu(!header.classList.contains('is-open')); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && header.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
      });
      window.addEventListener('resize', function () {
        if (window.innerWidth > 1200 && header.classList.contains('is-open')) setMenu(false);
      });
      window.addEventListener('pageshow', function () { setMenu(false); });
      I18N.onChange(function () { setMenu(header.classList.contains('is-open')); });
    }

    // Cabeçalho fixo e compacto depois do topo da página
    if (header) {
      var spacer = document.createElement('div');
      spacer.className = 'header-spacer';
      spacer.setAttribute('aria-hidden', 'true');
      header.parentNode.insertBefore(spacer, header);
      var progress = document.createElement('div');
      progress.className = 'scroll-progress';
      progress.setAttribute('aria-hidden', 'true');
      document.body.appendChild(progress);

      var ticking = false;
      var onScroll = function () {
        ticking = false;
        var y = window.scrollY;
        if (!header.classList.contains('is-stuck')) spacer.style.height = header.offsetHeight + 'px';
        header.classList.toggle('is-stuck', y > 140);
        var max = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
      };
      window.addEventListener('scroll', function () {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
      }, { passive: true });
      onScroll();
    }

    // Documentos oficiais: filtro por tipo nas páginas dos fundos
    document.querySelectorAll('.doc-filters').forEach(function (group) {
      var rows = group.parentElement.querySelectorAll('.doc-row');
      var chips = group.querySelectorAll('[data-doc-filter]');
      chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
          var type = chip.dataset.docFilter;
          chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
          rows.forEach(function (r) { r.hidden = !!type && r.dataset.docType !== type; });
        });
      });
    });

    // Carrossel de ativos da Home
    var carousel = document.querySelector('.hero-carousel');
    if (carousel) initCarousel(carousel);

    // Linha do tempo (Sobre): faixa horizontal com setas, progresso e arrastar;
    // cada marco acende quando entra na área visível
    var tl = document.querySelector('.tl');
    if (tl) {
      var scroller = tl.querySelector('.tl-scroller');
      var tlItems = Array.prototype.slice.call(tl.querySelectorAll('.tl-item'));
      var prev = tl.querySelector('.tl-prev');
      var next = tl.querySelector('.tl-next');
      var bar = tl.querySelector('.tl-progress span');
      var step = function () { return (tlItems[0] ? tlItems[0].offsetWidth : 300) * 2; };
      var update = function () {
        var max = scroller.scrollWidth - scroller.clientWidth;
        var pos = max > 0 ? scroller.scrollLeft / max : 1;
        bar.style.transform = 'scaleX(' + Math.max(pos, .04) + ')';
        prev.disabled = scroller.scrollLeft <= 2;
        next.disabled = scroller.scrollLeft >= max - 2;
        scroller.classList.toggle('is-end', scroller.scrollLeft >= max - 2);
      };
      prev.addEventListener('click', function () { scroller.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }); });
      next.addEventListener('click', function () { scroller.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }); });
      scroller.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      update();

      // arrastar com o mouse (no toque, o deslizar nativo já funciona)
      var drag = null;
      scroller.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        drag = { x: e.clientX, left: scroller.scrollLeft, moved: false };
      });
      window.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x;
        if (Math.abs(dx) > 5) { drag.moved = true; scroller.classList.add('is-dragging'); }
        if (drag.moved) scroller.scrollLeft = drag.left - dx;
      });
      window.addEventListener('pointerup', function () {
        if (!drag) return;
        var moved = drag.moved;
        drag = null;
        scroller.classList.remove('is-dragging');
        if (moved) scroller.addEventListener('click', function block(ev) { ev.preventDefault(); ev.stopPropagation(); scroller.removeEventListener('click', block, true); }, true);
      });

      // marcos acendem em sequência ao entrar na tela
      if (reduce || !('IntersectionObserver' in window)) tlItems.forEach(function (it) { it.classList.add('is-lit'); });
      else {
        var queue = [], timer = null;
        var flush = function () {
          var it = queue.shift();
          if (!it) { timer = null; return; }
          it.classList.add('is-lit');
          timer = setTimeout(flush, 220);
        };
        var litIO = new IntersectionObserver(function (entries) {
          entries.filter(function (e) { return e.isIntersecting; })
            .sort(function (x, y) { return tlItems.indexOf(x.target) - tlItems.indexOf(y.target); })
            .forEach(function (e) { queue.push(e.target); litIO.unobserve(e.target); });
          if (!timer) flush();
        }, { threshold: 0.6 });
        tlItems.forEach(function (it) { litIO.observe(it); });
      }
    }

    // Páginas legais: o sumário destaca a seção que está na tela
    var tocLinks = document.querySelectorAll('.legal-toc a');
    if (tocLinks.length && 'IntersectionObserver' in window) {
      var byId = {};
      tocLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
      var tocIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          tocLinks.forEach(function (a) { a.classList.remove('is-active'); });
          if (byId[e.target.id]) byId[e.target.id].classList.add('is-active');
        });
      }, { rootMargin: '-120px 0px -65% 0px' });
      document.querySelectorAll('.legal-body h2[id]').forEach(function (h) { tocIO.observe(h); });
    }

    if (reduce || !('IntersectionObserver' in window)) return;

    // Entrada do hero, em sequência
    var h1 = hero && hero.querySelector('h1');
    if (h1) {
      var col = h1.parentElement;
      var items = Array.prototype.slice.call(col.children);
      Array.prototype.forEach.call(col.parentElement.children, function (el) { if (el !== col) items.push(el); });
      Array.prototype.forEach.call(hero.children, function (el) {
        if (el !== header && !el.contains(h1) && el.className !== 'header-spacer' && !el.classList.contains('hero-bg')) items.push(el);
      });
      items.forEach(function (el, i) {
        el.classList.add('hero-item');
        el.style.animationDelay = (0.12 + i * 0.1).toFixed(2) + 's';
      });
    }
    if (hero) hero.classList.add('hero-ready');

    // Revelação ao rolar: títulos, textos, cartões e colunas do rodapé
    var selector = [
      '.page > section:not(.hero):not(.legal) h2',
      '.page > section:not(.hero):not(.legal) p',
      '.page > section:not(.hero):not(.legal) [style*="display: grid"]:not(.doc-row):not(.doc-table > *) > *',
      '.page > section:not(.hero):not(.legal) span[style*="text-transform: uppercase"]',
      '.page > section:not(.hero):not(.legal) img:not(.section-bg)',
      '.page > footer [style*="display: grid"] > *',
      '.page > footer [style*="border-top"]'
    ].join(',');
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -40px 0px' });
    var targets = [];
    document.querySelectorAll(selector).forEach(function (el) {
      for (var p = el.parentElement; p; p = p.parentElement) if (targets.indexOf(p) >= 0) return;
      targets.push(el);
    });
    targets.forEach(function (el) {
      var siblings = Array.prototype.filter.call(el.parentElement.children, function (s) { return targets.indexOf(s) >= 0; });
      el.classList.add('reveal');
      el.style.transitionDelay = (Math.min(siblings.indexOf(el), 5) * 0.08).toFixed(2) + 's';
      revealIO.observe(el);
    });

    // Números que contam até o valor final (ex.: "+2,2 Bi", "R$ 510 M")
    var countIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { countUp(e.target); countIO.unobserve(e.target); }
      });
    }, { threshold: 0.6 });
    document.querySelectorAll('.page span[style*="font-size: 60px"]').forEach(function (el) {
      var node = el.firstChild;
      if (!node || node.nodeType !== 3) return;
      var m = node.nodeValue.match(/^(\D*?)(\d+(?:,\d+)?)(.*)$/);
      if (!m) return;
      el._count = { node: node, pre: m[1], to: parseFloat(m[2].replace(',', '.')), dec: (m[2].split(',')[1] || '').length, post: m[3] };
      node.nodeValue = m[1] + (0).toFixed(el._count.dec).replace('.', I18N.decimal()) + m[3];
      countIO.observe(el);
    });
    function countUp(el) {
      var c = el._count, t0 = performance.now(), dur = 1300;
      (function step(t) {
        var p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
        c.node.nodeValue = c.pre + (c.to * e).toFixed(c.dec).replace('.', I18N.decimal()) + c.post;
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    }

    // Transição suave entre páginas do site
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var href = a.getAttribute('href');
      if (!/^[\w-]+\.html(#.*)?$/.test(href) || a.target) return;
      if (href.split('#')[0] === location.pathname.split('/').pop() && href.indexOf('#') >= 0) return;
      e.preventDefault();
      document.body.classList.add('is-leaving');
      setTimeout(function () { location.href = href; }, 280);
    });
    window.addEventListener('pageshow', function () { document.body.classList.remove('is-leaving'); });
  });

  // Carrossel: troca a cada 7 s. O tempo é a animação de preenchimento do ponto
  // ativo, então pausar a animação (hover, foco, fora da tela) pausa o carrossel,
  // e quem prefere menos movimento navega só pelas setas, pontos e miniaturas.
  function initCarousel(root) {
    var photos = Array.prototype.slice.call(root.querySelectorAll('.slide-photo'));
    var dots = Array.prototype.slice.call(root.querySelectorAll('.slide-dot'));
    var thumbs = Array.prototype.slice.call(root.querySelectorAll('.slide-thumb'));
    var count = root.querySelector('.slide-count');
    var name = root.querySelector('.slide-name');
    var place = root.querySelector('.slide-place');
    var fund = root.querySelector('.slide-fund');
    var total = photos.length, current = 0;
    if (total < 2) return;

    function show(index) {
      current = (index + total) % total;
      var photo = photos[current];
      photos.forEach(function (p, i) { p.classList.toggle('is-active', i === current); });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === current);
        d.setAttribute('aria-current', i === current ? 'true' : 'false');
      });
      [name, place, count].forEach(function (el) { el.classList.add('is-changing'); });
      setTimeout(function () {
        name.textContent = photo.dataset.name;
        place.textContent = photo.dataset.place;
        if (fund && photo.dataset.fund) fund.textContent = photo.dataset.fund;
        count.textContent = (current + 1 < 10 ? '0' : '') + (current + 1);
        [name, place, count].forEach(function (el) { el.classList.remove('is-changing'); });
      }, 280);
      // Miniaturas fixas (uma por ativo, sempre na mesma ordem): só a ativa muda
      thumbs.forEach(function (t) {
        var active = +t.dataset.index === current;
        t.classList.toggle('is-active', active);
        if (active) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
      });
    }

    dots.forEach(function (d, i) {
      d.addEventListener('click', function () { show(i); });
      d.addEventListener('animationend', function () { if (i === current) show(current + 1); });
    });
    thumbs.forEach(function (t) { t.addEventListener('click', function () { show(+t.dataset.index); }); });
    root.querySelector('.slide-prev').addEventListener('click', function () { show(current - 1); });
    root.querySelector('.slide-next').addEventListener('click', function () { show(current + 1); });

    // Deslizar no celular
    var startX = null;
    root.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 40) show(current + (dx < 0 ? 1 : -1));
      startX = null;
    });

    // Pausa quando o carrossel sai da tela ou a aba fica em segundo plano
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        root.classList.toggle('is-offscreen', !entries[0].isIntersecting);
      }, { threshold: 0.25 }).observe(root);
    }
    document.addEventListener('visibilitychange', function () { root.classList.toggle('is-hidden', document.hidden); });

    // A primeira foto já vem ativa no HTML, então não haveria transição: tira a
    // classe e devolve depois que a imagem carregar, para a aproximação lenta
    // (Ken Burns) acontecer também nela.
    var first = photos[0];
    first.style.transition = 'none';
    first.classList.remove('is-active');
    void first.offsetWidth;
    first.style.transition = '';
    // Se o visitante já escolheu outro ativo enquanto a foto carregava, respeita a escolha
    (first.decode ? first.decode() : Promise.resolve()).catch(function () {}).then(function () {
      requestAnimationFrame(function () {
        if (!photos.some(function (p) { return p.classList.contains('is-active'); })) show(current);
      });
    });
  }
  // Vídeos do YouTube: a capa é local e o player (youtube-nocookie) só é
  // carregado quando o visitante clica em reproduzir.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.video-play');
    if (!btn) return;
    var box = btn.closest('.video-embed');
    var id = box && box.dataset.youtube;
    if (!id || !/^[\w-]{6,20}$/.test(id)) return;
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1' + (I18N.lang() === 'en' ? '&hl=en' : '&hl=pt-BR');
    f.title = I18N.t(box.dataset.title || 'Vídeo');
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.classList.add('is-playing');
    box.appendChild(f);
    btn.remove();
    f.focus();
  });
  // Formulários: enviados para enviar.php, que manda um e-mail para
  // ri@brmasset.com.br. Sem JavaScript, o envio comum também funciona.
  var FORM_OK = {
    contato: 'Mensagem enviada. Nosso time retorna em até 2 dias úteis.',
    newsletter: 'Cadastro realizado. Você passará a receber nossos relatórios e avisos.',
    fundo: 'Inscrição realizada. Você receberá as atualizações do fundo no seu e-mail.'
  };
  var FORM_ERRO = {
    campos: 'Confira os campos obrigatórios e tente novamente.',
    limite: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
    padrao: 'Não foi possível enviar agora. Tente novamente ou escreva para ri@brmasset.com.br.'
  };
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.classList || !form.classList.contains('site-form') || !window.fetch || !window.FormData) return;
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    var status = form.querySelector('.form-status');
    if (btn.getAttribute('aria-busy') === 'true') return;
    function mostrar(classe, texto) {
      status.className = 'form-status' + (classe ? ' ' + classe : '');
      status.textContent = I18N.t(texto);
    }
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    mostrar('', 'Enviando…');
    fetch(form.getAttribute('action'), {
      method: 'POST', body: new FormData(form), credentials: 'same-origin', headers: { Accept: 'application/json' }
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (res) {
        if (res && res.ok) { form.reset(); mostrar('is-ok', FORM_OK[form.dataset.form] || FORM_OK.contato); }
        else mostrar('is-error', FORM_ERRO[res && res.erro] || FORM_ERRO.padrao);
      })
      .catch(function () { mostrar('is-error', FORM_ERRO.padrao); })
      .then(function () { btn.disabled = false; btn.removeAttribute('aria-busy'); });
  });

  // Retorno do envio sem JavaScript (enviar.php volta com ?enviado=1 ou ?erro=1)
  document.addEventListener('DOMContentLoaded', function () {
    var q = location.search, form = document.querySelector('form.site-form');
    if (!form || !/[?&](enviado|erro)=1/.test(q)) return;
    var status = form.querySelector('.form-status'), ok = /enviado=1/.test(q);
    status.className = 'form-status ' + (ok ? 'is-ok' : 'is-error');
    status.textContent = I18N.t(ok ? (FORM_OK[form.dataset.form] || FORM_OK.contato) : FORM_ERRO.padrao);
  });
})();
