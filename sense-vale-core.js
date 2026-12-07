/* =====================================================================
   SENSE × VALE — MERCADO CENTRAL
   sense-vale-core.js
     1) CONFIGURAÇÃO  (único bloco que você edita)
     2) LÓGICA COMPARTILHADA (tracking, atribuição, aviso de rascunho)
   Usado por: sense-vale-lp.html e sense-vale-obrigado.html

   MAPA DE EVENTOS (dataLayer → GA4 → Meta)
   ----------------------------------------------------------------------
   Página de inscrição
     cta_click          {cta_id: header|hero|sticky}
     scroll_depth       {percent_scrolled: 25|50|75|100}
     video_start / video_progress / video_complete   (padrão GA4, YouTube)
     form_start         primeira interação com o formulário
     lead_form_submit   tentativa válida de envio
     lead_form_error    {error_type: validation|network|http_xxx}
   Página de obrigado
     generate_lead      ← CONVERSÃO. GA4: marcar como evento-chave.
                          Meta: evento "Lead" com o mesmo event_id
                          (deduplica com a API de Conversões).
     calendar_add       {method: ics|google}
     share              {method: native|whatsapp}
     select_promotion   clique nos cards da loja
     copy_coupon        cópia do cupom
   ===================================================================== */

/* ---------------------------------------------------------------------
   1) CONFIGURAÇÃO
   Valores entre colchetes [ ] = PENDÊNCIA. Enquanto houver pendência, a
   página mostra um aviso "RASCUNHO" no canto da tela.
--------------------------------------------------------------------- */
window.SENSE_LP = {

  evento: {
    nome: 'Projeto Uso Futuro — Vale no Mercado Central',
    data: 'A partir de 12/12',              // início do evento (sem horário)
    premio: 'Sense React Sport V1',               // o que está sendo sorteado
    sorteioData: '26/02/2027, às 11h',      // texto exibido na página (confirme o ano)
    local: 'Estande Vale · Projeto Uso Futuro',
    cidade: 'Mercado Central, Belo Horizonte',
    // Botão "Salvar a data do sorteio" (página de obrigado). Formato AAAA-MM-DD; vazio = botão oculto
    inicioISO: '',
    // Uma frase sobre o que a Sense leva ao estande (aparece na seção da marca):
    papelSense: 'A Sense sorteia uma Sense React Sport V1 entre todos os inscritos desta página.'
  },

  midia: {
    logoSrc: './images/logo-sense-branco.png',   // logo Sense (versão branca, p/ fundo escuro)
    logoValeSrc: './images/logo-vale.png',
    logoMercadoSrc: './images/logo-mercado-central.jpg',
    bannerSrc: '',                          // Ex.: './images/banner.jpg' (horizontal, mín. 2000 px)
    bannerAlt: '',
    youtubeId: 'kQi_SZNes2w',               // só o ID do vídeo
    videoTitulo: '',
    imagemSrc: '',                          // usado no lugar do vídeo, se youtubeId estiver vazio
    imagemAlt: ''
  },

  form: {
    endpoint: 'https://script.google.com/macros/s/AKfycbyb_IhfHNOTbY9-aBVUqN9ZmcNlSVbZVohpHOS_EmGGOBdFBGMA5h-UQdjvdobt4bIH/exec',                           // COLE AQUI a URL do Apps Script (ver apps-script-planilha.gs)
    contentType: 'text/plain;charset=utf-8',// evita "preflight" de CORS em webhooks. Troque p/ application/json se o destino exigir
    timeoutMs: 12000,
    thanksUrl: './sense-vale-obrigado.html',
    privacyUrl: './politica-de-privacidade.html',
    regulamentoUrl: './regulamento.html',                         // link da Política de Privacidade (obrigatório p/ LGPD)
    whatsapp: ''                            // Ex.: '5531999999999' (fallback de erro e dúvidas)
  },

  tracking: {
    mode: 'gtm',                            // 'gtm'    = a página só alimenta o dataLayer (GA4 e Meta ficam no GTM)
                                            // 'direct' = a página dispara gtag e fbq (use SÓ um dos modos: evita duplicar)
    gtmId: '',                              // Ex.: 'GTM-XXXXXXX' (deixe vazio se a plataforma já injeta o GTM)
    ga4Id: '',                              // modo direct. Ex.: 'G-XXXXXXXXXX'
    metaPixelId: '',                        // modo direct. Ex.: '1234567890'
    leadEventName: 'generate_lead'
  },

  campanha: {
    lpUrl: 'https://doti7.github.io/sense-vale-sorteio/',                              // URL pública final da página de inscrição (botão "convidar")
    utm: { source: 'lp-vale-mercado-central', medium: 'obrigado', campaign: 'vale-uso-futuro' }
  },

  loja: {
    base: 'https://www.sensebike.com.br',
    cupom: '',                              // Ex.: 'VALE10'. Vazio = bloco de cupom não aparece
    cupomTexto: '',                         // Ex.: 'Exclusivo para inscritos, válido até 31/12.'
    cards: [
      { id: 'mtb',   titulo: 'Mountain bikes',      texto: 'Hardtail e full suspension para a trilha que você escolher.', path: '/collections/mtb' },
      { id: 'emtb',  titulo: 'Bikes elétricas',     texto: 'A linha E-MTB da Sense, com assistência para ir mais longe.',  path: '/pages/bikes-eletricas' },
      { id: 'todas', titulo: 'Todas as bicicletas', texto: 'Da GROM infantil às urbanas: veja a linha completa.',          path: '/collections/todos-os-produtos' }
    ]
  }
};


/* ---------------------------------------------------------------------
   2) LÓGICA COMPARTILHADA — não precisa editar
--------------------------------------------------------------------- */
(function () {
  var C = window.SENSE_LP;
  var T = C.tracking;
  window.dataLayer = window.dataLayer || [];

  function pend(v) { return !v || String(v).charAt(0) === '['; }
  C.pend = pend;

  /* ---------- utilitários ---------- */
  C.uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  };

  C.sha256 = function (str) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    }).catch(function () { return ''; });
  };

  function cookie(name) {
    var re = new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)');
    var m = document.cookie.match(re);
    return m ? decodeURIComponent(m[1]) : '';
  }
  C.cookie = cookie;

  C.firstName = function (full) {
    var n = String(full || '').trim().split(/\s+/)[0] || '';
    return n.slice(0, 20);
  };

  C.withUtm = function (url, utm) {
    var u = new URL(url, location.href);
    Object.keys(utm || {}).forEach(function (k) { u.searchParams.set('utm_' + k, utm[k]); });
    return u.toString();
  };

  /* ---------- atribuição (guardada na sessão; não depende do tracker) ---------- */
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
              'gclid', 'gbraid', 'wbraid', 'fbclid'];
  C.attribution = function () {
    var store = {};
    try { store = JSON.parse(sessionStorage.getItem('sense_attr') || '{}'); } catch (e) {}
    var q = new URLSearchParams(location.search), changed = false;
    KEYS.forEach(function (k) {
      var v = q.get(k);
      if (v) { store[k] = v.slice(0, 200); changed = true; }
    });
    if (!('referrer' in store)) { store.referrer = document.referrer || ''; changed = true; }
    if (changed) { try { sessionStorage.setItem('sense_attr', JSON.stringify(store)); } catch (e) {} }
    return store;
  };

  // Identificadores para a API de Conversões (Meta) e Measurement Protocol (GA4), no servidor
  C.gaClientId = function () {
    var p = cookie('_ga').split('.');
    return p.length >= 4 ? p[2] + '.' + p[3] : '';
  };
  C.fbp = function () { return cookie('_fbp'); };
  C.fbc = function () {
    var c = cookie('_fbc');
    if (c) return c;
    var id = C.attribution().fbclid;
    return id ? 'fb.1.' + Date.now() + '.' + id : '';
  };

  /* ---------- carregadores de tag ---------- */
  function loadGTM(id) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }
  function loadGA4(id) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }
  function loadMeta(id, matching) {
    if (window.fbq) return;
    var n = window.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
    window.fbq('init', id, matching || {});
    window.fbq('track', 'PageView');
  }

  C.boot = function (opts) {
    opts = opts || {};
    if (T.mode === 'direct') {
      if (T.ga4Id) loadGA4(T.ga4Id);
      if (T.metaPixelId) loadMeta(T.metaPixelId, opts.matching);
    } else if (T.gtmId) {
      loadGTM(T.gtmId);
    }
  };

  /* ---------- disparo de evento ----------
     name   : nome do evento (GA4)
     params : parâmetros do evento (NUNCA incluir dados pessoais)
     meta   : { name, params, eventId, custom }  → evento do Meta (modo direct)
              No modo gtm, vai junto no dataLayer como meta_event.          */
  C.fire = function (name, params, meta) {
    params = params || {};
    if (T.mode === 'direct') {
      if (window.gtag) window.gtag('event', name, params);
      if (meta && window.fbq) {
        var fn = meta.custom ? 'trackCustom' : 'track';
        if (meta.eventId) window.fbq(fn, meta.name, meta.params || {}, { eventID: meta.eventId });
        else window.fbq(fn, meta.name, meta.params || {});
      }
    } else {
      var o = { event: name };
      Object.keys(params).forEach(function (k) { o[k] = params[k]; });
      if (meta) { o.meta_event = meta.name; if (meta.eventId) o.event_id = meta.eventId; }
      window.dataLayer.push(o);
    }
  };

  /* ---------- logo (arquivo oficial ou fallback em texto) ---------- */
  C.mountLogos = function () {
    var src = (C.midia && C.midia.logoSrc) || '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-logo-slot]'), function (slot) {
      function fallback() {
        C._logoMissing = true;
        slot.innerHTML = '';
        var s = document.createElement('span');
        s.className = 'logo-txt';
        s.textContent = 'SENSE';
        slot.appendChild(s);
      }
      if (!src) { fallback(); return; }
      var img = new Image();
      img.alt = 'Sense';
      img.decoding = 'async';
      img.onerror = fallback;
      slot.innerHTML = '';
      slot.appendChild(img);
      img.src = src;
    });
  };

  /* ---------- logos dos parceiros (Vale, Mercado Central) ---------- */
  C.mountPartners = function () {
    var m = C.midia, map = { vale: [m.logoValeSrc, 'VALE', 'Vale'], mercado: [m.logoMercadoSrc, 'MERCADO CENTRAL', 'Mercado Central'] };
    Array.prototype.forEach.call(document.querySelectorAll('[data-partner]'), function (slot) {
      var d = map[slot.getAttribute('data-partner')];
      if (!d) return;
      function fallback() {
        C._partnerMissing = true;
        slot.innerHTML = '';
        var s = document.createElement('span'); s.className = 'partner-txt'; s.textContent = d[1]; slot.appendChild(s);
      }
      if (!d[0]) { fallback(); return; }
      var img = new Image(); img.alt = d[2]; img.decoding = 'async'; img.onerror = fallback;
      slot.innerHTML = ''; slot.appendChild(img); img.src = d[0];
    });
  };

  /* ---------- preenche os campos do evento ([data-ev="chave"]) ---------- */
  C.fillEvent = function () {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ev]'), function (el) {
      var v = C.evento[el.getAttribute('data-ev')] || '';
      el.textContent = v;
      if (pend(v)) el.classList.add('is-pending');
    });
  };

  /* ---------- aviso de rascunho ---------- */
  C.draft = function (page, extra) {
    var list = [], e = C.evento, m = C.midia, f = C.form;
    if (C._logoMissing) list.push('arquivo do logo da Sense');
    if (C._partnerMissing) list.push('logos da Vale e do Mercado Central');
    if (pend(e.sorteioData)) list.push('data do sorteio');
    if (pend(e.papelSense)) list.push('papel da Sense no evento');
    if (page === 'lp') {
      if (!m.bannerSrc) list.push('foto do banner');
      if (!m.youtubeId && !m.imagemSrc) list.push('vídeo ou imagem');
      if (!f.endpoint) list.push('endpoint do formulário (hoje: modo teste, nada é enviado)');
    }
    if (page === 'obrigado' && !C.campanha.lpUrl) list.push('URL final da página de inscrição (botão de convite)');
    (extra || []).forEach(function (x) { list.push(x); });
    if (!list.length) return;

    var box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.setAttribute('data-draft', '');
    box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;max-width:min(380px,calc(100vw - 24px));' +
      'background:#B8FF01;color:#18301A;font:500 12px/1.45 "Moderat Mono",ui-monospace,monospace;letter-spacing:.02em;' +
      'padding:10px 38px 10px 12px;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.3)';
    box.textContent = 'RASCUNHO · falta definir: ' + list.join(', ') + '.';
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Fechar aviso de rascunho');
    x.textContent = '×';
    x.style.cssText = 'position:absolute;top:4px;right:6px;border:0;background:none;font:700 20px/1 sans-serif;color:#18301A;cursor:pointer;padding:4px 6px';
    x.addEventListener('click', function () { box.remove(); });
    box.appendChild(x);
    document.body.appendChild(box);
  };

  window.SENSE_LP = C;
})();
