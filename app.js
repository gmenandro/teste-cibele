/* Teste de usabilidade · Agente Comercial da Cibele (PBI 7480)
   Protótipo funcional do agente no WhatsApp, com 9 missões de uma ação cada, SEQ, SUS e registro automático.
   Clientes, pedidos e valores são fictícios. O login é uma conexão automática (SSO), sem senha. */
(() => {
  'use strict';
  const CFG = window.TESTE_CONFIG || {};
  const $ = s => document.querySelector(s);
  const msgs = $('#msgs'), txt = $('#txt'), overlay = $('#overlay');

  // ---------- utilidades ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const norm = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pad = n => String(n).padStart(2, '0');
  const hhmm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const ddmm = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------- tarefas ----------
  // Uma ação por missão
  const TASKS = [
    { id: 'T1', name: 'Primeiro acesso', text: 'Comece a usar a Cibele aqui no WhatsApp.' },
    { id: 'T2', name: 'Carteira', text: 'Descubra quanto a Fazenda Boa Esperança, de Rio Verde (GO), ainda tem a faturar.' },
    { id: 'T3', name: 'Boleto', text: 'Consiga o PDF da 2ª via do boleto do pedido 4521.' },
    { id: 'T4', name: 'Boleto de outro cliente', text: 'Peça a 2ª via do boleto do pedido 4588, da Agro Serra Azul.' },
    { id: 'T5', name: 'Nota fiscal', text: 'Peça a nota fiscal do pedido 4522, da Fazenda Boa Esperança.' },
    { id: 'T6', name: 'Aviso de preço', text: 'A Cibele vai te mandar um aviso. Abra o arquivo com a lista de preço completa.' },
    { id: 'T7', name: 'Criar lembrete', text: 'Peça para a Cibele te lembrar amanhã, às 10h, de mandar o preço da ureia para a Fazenda Boa Esperança.' },
    { id: 'T8', name: 'Mudar o lembrete', text: 'Mude o horário desse lembrete para as 15h.' },
    { id: 'T9', name: 'Cancelar o lembrete', text: 'Cancele esse lembrete.' }
  ];
  const SUS = [
    'Eu acho que gostaria de usar a Cibele com frequência.',
    'Eu achei a Cibele desnecessariamente complexa.',
    'Eu achei a Cibele fácil de usar.',
    'Eu acho que precisaria da ajuda de uma pessoa com conhecimento técnico para usar a Cibele.',
    'Eu achei que as várias funções da Cibele estão bem integradas.',
    'Eu achei que a Cibele apresenta muita inconsistência.',
    'Eu imagino que a maioria das pessoas aprenderia a usar a Cibele rapidamente.',
    'Eu achei a Cibele muito complicada de usar.',
    'Eu me senti muito confiante usando a Cibele.',
    'Eu precisei aprender muitas coisas antes de conseguir usar a Cibele.'
  ];
  const SUS_SCALE = ['Discordo totalmente', 'Discordo', 'Neutro', 'Concordo', 'Concordo totalmente'];

  // ---------- registro ----------
  const R = {
    version: '1.0', participant: '', startedAt: null, finishedAt: null,
    device: { ua: navigator.userAgent, w: innerWidth, h: innerHeight },
    tasks: [], sus: [], susScore: null, open: {}, events: []
  };
  let t0 = 0, cur = null, taskIdx = -1;
  let ph = null;

  function log(type, props = {}) {
    const ev = { t: t0 ? Date.now() - t0 : 0, at: new Date().toISOString(), task: cur && !cur.endedAt ? cur.id : null, type, ...props };
    R.events.push(ev);
    if (ph) { try { ph.capture(type, { ...props, task: ev.task, participant: R.participant }); } catch (e) { /* sem rede */ } }
    save();
  }
  function screen(id) {
    log('tela', { tela: id });
    if (cur && !cur.endedAt) cur.path.push(id);
  }
  function save() { try { localStorage.setItem('teste-cibele-' + (R.participant || 'x'), JSON.stringify(R)); } catch (e) { /* sem armazenamento */ } }

  function initPosthog() {
    if (!CFG.POSTHOG_KEY) return;
    const s = document.createElement('script');
    s.src = 'assets/vendor/posthog.full.js';
    s.onload = () => {
      try {
        window.posthog.init(CFG.POSTHOG_KEY, {
          api_host: CFG.POSTHOG_HOST || 'https://us.i.posthog.com',
          person_profiles: 'always', autocapture: true, capture_pageview: true,
          session_recording: { maskAllInputs: false, maskTextSelector: null }
        });
        window.posthog.identify(R.participant, { participante: R.participant });
        window.posthog.register({ teste: 'agente-comercial-cibele', participante: R.participant });
        ph = window.posthog;
      } catch (e) { ph = null; }
    };
    document.head.appendChild(s);
  }

  // ---------- estado da conversa ----------
  const S = { ms: false, sf: false, client: null, pending: null, awaiting: null, lastPedido: null, rem: null, f: {} };
  // Dados fictícios do teste: nomes, produtos, preços e pedidos inventados para dar contexto às tarefas
  const CLIENTES = {
    A1: { nome: 'Fazenda Boa Esperança', cidade: 'Rio Verde (GO)', aFaturar: 'R$ 296.000,00', nAF: 1, faturadoAno: 'R$ 2.450.000,00' },
    A2: { nome: 'Fazenda Boa Esperança', cidade: 'Sorriso (MT)', aFaturar: 'R$ 520.000,00', nAF: 1, faturadoAno: 'R$ 1.180.000,00' },
    B: { nome: 'Agro Serra Azul', cidade: 'Jataí (GO)', aFaturar: 'R$ 0,00', nAF: 0, faturadoAno: 'R$ 940.000,00' }
  };
  const label = c => `${CLIENTES[c].nome} · ${CLIENTES[c].cidade}`;
  const PED = {
    '4521': { c: 'A1', prod: 'Ureia', t: 120, valor: 'R$ 384.000,00', fat: true, vence: '15/01' },
    '4522': { c: 'A1', prod: 'MAP 11-52', t: 80, valor: 'R$ 296.000,00', fat: false },
    '4530': { c: 'A1', prod: 'KCl', t: 60, valor: 'R$ 132.000,00', fat: true, vence: '30/01' },
    '4610': { c: 'A2', prod: 'NPK 04-14-08', t: 200, valor: 'R$ 520.000,00', fat: false },
    '4615': { c: 'A2', prod: 'Ureia', t: 90, valor: 'R$ 288.000,00', fat: true, vence: '22/01' },
    '4588': { c: 'B', prod: 'MAP 11-52', t: 50, valor: 'R$ 185.000,00', fat: true, vence: '10/01', cedido: true }
  };
  const pedidosDe = c => Object.keys(PED).filter(p => PED[p].c === c);
  const slug = c => CLIENTES[c].nome.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  const PRECOS = [
    ['Ureia', 520, 535], ['MAP 11-52', 690, 702], ['KCl', 365, 358], ['NPK 04-14-08', 410, 410], ['Superfosfato simples', 295, 295]
  ];
  const difUS = (a, b) => (b > a ? '+' : b < a ? '−' : '') + Math.abs(b - a);
  const varPct = (a, b) => { const v = (b - a) / a * 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '%'; };
  const handlers = new Map(); let hid = 0;

  // ---------- render ----------
  const ICON = {
    download: '<svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="16" fill="none" stroke="#8696A0" stroke-width="1.5"/><path d="M17 10v12M12 17.5l5 5 5-5" fill="none" stroke="#54656F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    reply: '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    link: '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M3.33333 14C2.96667 14 2.65278 13.8694 2.39167 13.6083C2.13056 13.3472 2 13.0333 2 12.6667V3.33333C2 2.96667 2.13056 2.65278 2.39167 2.39167C2.65278 2.13056 2.96667 2 3.33333 2H8V3.33333H3.33333V12.6667H12.6667V8H14V12.6667C14 13.0333 13.8694 13.3472 13.6083 13.6083C13.3472 13.8694 13.0333 14 12.6667 14H3.33333ZM6.46667 10.4667L5.53333 9.53333L11.7333 3.33333H9.33333V2H14V6.66667H12.6667V4.26667L6.46667 10.4667Z" fill="currentColor"/></svg>',
    chain: '<svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M6.67 8.67a3.33 3.33 0 0 0 4.71 0l2-2a3.33 3.33 0 0 0-4.71-4.71l-1 1M9.33 7.33a3.33 3.33 0 0 0-4.71 0l-2 2a3.33 3.33 0 0 0 4.71 4.71l1-1" stroke="#667781" stroke-width="1.33" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ticks: '<svg width="16" height="16" viewBox="0 0 17 17"><path d="M9.62634 3.8468C9.87378 3.53886 10.324 3.4893 10.6322 3.73645C10.9403 3.98373 10.9904 4.43403 10.7435 4.74231L4.55798 12.4474C4.43076 12.6059 4.24235 12.7028 4.03943 12.714C3.83648 12.7251 3.63831 12.6496 3.49451 12.506L0.994507 10.006C0.714986 9.72647 0.71405 9.27283 0.99353 8.99329C1.27299 8.71399 1.72672 8.71405 2.00623 8.99329L3.94177 10.9288L9.62634 3.8468ZM13.7123 3.8468C13.9598 3.53864 14.4109 3.48904 14.7191 3.73645C15.0271 3.98379 15.0764 4.43409 14.8295 4.74231L8.64392 12.4474C8.51664 12.6059 8.32834 12.7029 8.12537 12.714C7.92238 12.7251 7.72425 12.6497 7.58044 12.506L6.58044 11.507C6.3011 11.2276 6.3005 10.7738 6.57947 10.4943C6.85887 10.2149 7.3126 10.2142 7.59216 10.4933L8.02771 10.9279L13.7123 3.8468Z" fill="#007BFC"/></svg>'
  };

  const FILE_ICON = {
    // ícones genéricos de arquivo: folha com a ponta dobrada e linhas de planilha ou texto
    xlsx: '<svg width="30" height="38" viewBox="0 0 30 38"><path d="M3 0h17l10 10v25a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z" fill="#1F8B4C"/><path d="M20 0l10 10h-7a3 3 0 0 1-3-3z" fill="#0F6B37"/><g stroke="#fff" stroke-width="1.4" fill="none" opacity=".95"><rect x="6" y="15" width="18" height="12" rx="1"/><path d="M6 19h18M6 23h18M12 15v12M18 15v12"/></g></svg>',
    pdf: '<svg width="30" height="38" viewBox="0 0 30 38"><path d="M3 0h17l10 10v25a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z" fill="#E0393E"/><path d="M20 0l10 10h-7a3 3 0 0 1-3-3z" fill="#B32025"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round"><path d="M7 16h16M7 20h16M7 24h11"/></g></svg>'
  };

  function scrollDown() { requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; }); }
  function append(html) {
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    const el = wrap.firstChild;
    msgs.appendChild(el); scrollDown();
    return el;
  }
  function addOut(text) {
    append(`<div class="row out"><div class="bubble">${esc(text)}<span class="out-meta">${hhmm()} ${ICON.ticks}</span></div></div>`);
  }
  function btnHtml(b) {
    const id = 'b' + (++hid);
    handlers.set(id, b);
    return `<button class="cbtn" data-act="btn" data-id="${id}">${b.url ? ICON.link : ICON.reply}<span>${esc(b.label)}</span></button>`;
  }
  // Mensagem da Cibele. o = { title, body, header: {type:'link'|'doc', ...}, buttons, sig }
  function addIn(o) {
    if (typeof o === 'string') o = { body: o };
    const sig = o.sig === false ? '' : '<span class="sig">Cibele • Comercial</span>';
    let head = '';
    if (o.header && o.header.type === 'link') head = `<div class="linkprev">${ICON.chain}<span>${esc(o.header.domain)}</span></div>`;
    if (o.header && o.header.type === 'doc') {
      const d = o.header;
      head = `<button class="doc" data-act="doc" data-doc="${esc(d.kind)}" data-name="${esc(d.name)}"><span class="ico ${d.ext}" aria-hidden="true">${FILE_ICON[d.ext] || ''}<b>${d.ext.toUpperCase()}</b></span><span class="dinfo"><span class="dname">${esc(d.name)}</span><span class="dmeta">${esc(d.meta)}</span></span><span class="ddl" aria-label="Baixar">${ICON.download}</span></button>`;
    }
    const title = o.title ? `<div class="card-title">${esc(o.title)}</div>` : '';
    const body = o.body ? `<div>${rich(o.body)}</div>` : '';
    const btns = o.buttons && o.buttons.length ? `<div class="cbtns">${o.buttons.map(btnHtml).join('')}</div>` : '';
    const card = !!(o.buttons && o.buttons.length) || !!o.header || !!o.title;
    const html = card
      ? `<div class="row in"><div class="bubble card">${head}<div class="card-body">${title}${body}<div class="meta">${sig}<span>${hhmm()}</span></div></div>${btns}</div></div>`
      : `<div class="row in"><div class="bubble">${body}<div class="meta">${sig}<span>${hhmm()}</span></div></div></div>`;
    return append(html);
  }
  let typingEl = null;
  async function typing(ms = 1100) {
    typingEl = append('<div class="row in"><div class="bubble typing"><i></i><i></i><i></i></div></div>');
    await wait(ms);
    typingEl.remove(); typingEl = null;
  }
  // Fila para as respostas da Cibele não se atropelarem
  let queue = Promise.resolve();
  function bot(fn) { queue = queue.then(fn).catch(e => console.error(e)); return queue; }
  async function say(o, ms = 900) { await typing(ms); addIn(o); }

  function toast(text, ms = 2200) {
    const t = $('#toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
  }

  // ---------- camadas (sheets) ----------
  function openSheet(html, full) {
    overlay.innerHTML = `<div class="sheet${full ? ' full' : ''}">${html}</div>`;
    overlay.hidden = false;
    return overlay.firstChild;
  }
  function closeSheet() { overlay.hidden = true; overlay.innerHTML = ''; }

  // ---------- intenções ----------
  function parse(n) {
    const r = {};
    if (/serra azul/.test(n)) r.client = 'B';
    else if (/boa esperanca|esperanca|fazenda/.test(n)) r.client = /rio verde/.test(n) ? 'A1' : /sorriso/.test(n) ? 'A2' : 'A?';
    else if (/rio verde/.test(n)) r.client = 'A1';
    else if (/sorriso/.test(n)) r.client = 'A2';
    const m = n.match(/\b(\d{4})\b/);
    if (m) r.pedido = m[1];
    return r;
  }

  function handleUser(text) {
    const n = norm(text);
    log('mensagem', { texto: text });
    if (cur && !cur.endedAt) cur.messages.push(text);

    if (S.awaiting === 'remEdit') return bot(() => remEdit(text, n));
    if (S.awaiting === 'remWhen') return bot(() => remCreate(text, n));
    if (S.awaiting === 'boletoFix') {
      const p = parse(n).pedido;
      if (p) { S.awaiting = null; return bot(() => (PED[p] ? boleto(p) : say(`Não encontrei o pedido ${p}. Confere o número?`))); }
    }
    if (S.awaiting === 'chooseA') {
      const c = parse(n).client;
      if (c === 'A1' || c === 'A2') { S.awaiting = null; S.client = c; const req = S.pending; S.pending = null; return bot(() => run({ ...req, client: c })); }
    }
    if (S.awaiting === 'client') {
      const c = parse(n).client;
      if (c) { S.awaiting = null; const req = S.pending; S.pending = null; return bot(() => run({ ...req, client: c })); }
    }
    if (!S.ms) return bot(loginCard);
    if (/sem acesso/.test(n)) return bot(semAcesso);
    if (S.rem && !S.rem.cancelled && /cancel/.test(n)) return bot(remCancelAsk);
    if (S.rem && !S.rem.cancelled && /\b(muda|mude|alter|troca|troque|edita|edite|passa|passe|adia)/.test(n)) return bot(() => remEdit(text, n));
    if (S.rem && !S.rem.cancelled && !S.rem.draft && !/lembr|me avis|agend/.test(n) && (parseWhen(text).time || parseWhen(text).dayLabel)) return bot(() => remEdit(text, n));
    if (/lembr|me avis|agend/.test(n)) return bot(() => remCreate(text, n));
    if (/boleto|\b2a via|segunda via|\b2 via/.test(n)) return bot(() => needSF({ kind: 'boleto', ...parse(n) }));
    if (/\bnota\b|\bnf\b|\bnfe\b|danfe|fiscal/.test(n)) return bot(() => needSF({ kind: 'nota', ...parse(n) }));
    if (/carteira|faturar|faturad|em aberto|saldo|resumo|deve\b|boa esperanca|serra azul|fazenda/.test(n)) return bot(() => needSF({ kind: 'carteira', ...parse(n) }));
    if (/detalhe|pedidos/.test(n)) return bot(() => needSF({ kind: 'detalhe', ...parse(n) }));
    if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai|opa)\b/.test(n)) return bot(() => say('Oi! Posso trazer a carteira de um cliente, a 2ª via de boleto, a nota fiscal ou criar um lembrete. É só pedir.'));
    if (/obrigad|valeu|brigad/.test(n)) return bot(() => say('Por nada! Se precisar, é só me chamar.'));
    log('nao_entendeu', { texto: text });
    if (cur) cur.extra.naoEntendeu = (cur.extra.naoEntendeu || 0) + 1;
    return bot(() => say('Não entendi. Posso trazer a carteira de um cliente, a 2ª via de boleto, a nota fiscal ou criar um lembrete. Como posso ajudar?'));
  }

  // ---------- primeiro acesso ----------
  async function loginCard() {
    await say({
      header: { type: 'link', domain: 'login.microsoftonline.com' }, title: 'Bem-vindo(a)!',
      body: 'Para interagir com a Cibele, autentique-se com sua conta Microsoft da Cibra', sig: false,
      buttons: [{ label: 'Entrar', url: true, run: () => simLogin('ms') }]
    }, 700);
    screen('W1-login');
  }
  // Login por SSO: o comercial já está conectado no celular da empresa, então a conexão acontece sozinha
  function simLogin(which) {
    const ms = which === 'ms';
    const sistema = ms ? 'microsoft' : 'salesforce';
    log('login_aberto', { sistema });
    const el = openSheet(`
      <div class="sso">
        <div class="spinner" aria-hidden="true"></div>
        <h2>${ms ? 'Entrando com a sua conta da Cibra' : 'Conectando ao Salesforce'}</h2>
        <p>${ms ? 'Usando a conta já conectada neste celular.' : 'Usando o seu acesso da Cibra.'}</p>
      </div>
      <button class="secondary" data-sheet="cancel">Cancelar</button>`);
    let cancelled = false;
    el.querySelector('[data-sheet=cancel]').onclick = () => { cancelled = true; closeSheet(); log('login_cancelado', { sistema }); };
    setTimeout(() => {
      if (cancelled) return;
      el.querySelector('.sso').innerHTML = `<div class="done-check"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#1DAA61" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>${ms ? 'Conta conectada' : 'Salesforce conectado'}</h2><p>Voltando para a conversa…</p>`;
      el.querySelector('[data-sheet=cancel]').remove();
      setTimeout(() => {
        if (cancelled) return;
        closeSheet(); log('login_ok', { sistema });
        if (ms) { S.ms = true; bot(intro); } else { S.sf = true; const req = S.pending; S.pending = null; if (req) bot(() => run(req)); }
      }, 900);
    }, 1800);
  }
  async function intro() {
    await say('**Pronto! Sou a Cibele.** Busco carteira, boleto e nota dos seus clientes, resumo o áudio do produtor e te lembro do que você pedir. Também aviso quando sai lista nova de preço. Seu gestor não vê esta conversa. Quer testar? Peça a carteira de um cliente seu.', 1200);
    screen('W1-apresentacao');
    if (is('T1')) done(true);
  }

  // ---------- Salesforce ----------
  function what(req) {
    const c = req.client && CLIENTES[req.client] ? CLIENTES[req.client].nome : (req.client === 'A?' ? 'Fazenda Boa Esperança' : null);
    if (req.kind === 'carteira') return c ? `a carteira da ${c}` : 'a carteira do cliente';
    if (req.kind === 'boleto') return req.pedido ? `o boleto do pedido ${req.pedido}` : 'o boleto';
    if (req.kind === 'nota') return req.pedido ? `a nota fiscal do pedido ${req.pedido}` : 'a nota fiscal';
    return 'os pedidos';
  }
  async function needSF(req) {
    if (S.sf) return run(req);
    S.pending = req;
    await say({
      title: 'Conecte-se ao Salesforce',
      body: `Para trazer ${what(req)}, preciso que você entre com a sua conta do Salesforce da Cibra. Depois do login, eu sigo com o seu pedido.\nSem acesso? Responda “sem acesso” que eu te passo o caminho.`,
      buttons: [{ label: 'Entrar no Salesforce', url: true, run: () => simLogin('sf') }]
    });
    screen('W2-salesforce');
  }
  async function semAcesso() {
    await say('Sem problema. Peça o acesso ao Salesforce pelo portal Serviços de tecnologia. Assim que liberar, é só me chamar de novo.');
    screen('W2-sem-acesso');
  }

  // ---------- roteamento com cliente ----------
  async function run(req) {
    // O número do pedido identifica o cliente, como no sistema real
    if (req.pedido && PED[req.pedido] && (req.kind === 'boleto' || req.kind === 'nota')) {
      const c = PED[req.pedido].c; S.client = c;
      return req.kind === 'boleto' ? boleto(req.pedido) : nota(req.pedido);
    }
    if (req.pedido && !PED[req.pedido] && (req.kind === 'boleto' || req.kind === 'nota')) {
      await say(`Não encontrei o pedido ${req.pedido} na sua carteira. Confere o número? Se quiser, me diga o cliente que eu listo os pedidos em aberto.`);
      screen('pedido-nao-encontrado');
      return;
    }
    let c = req.client;
    if (c === 'A?') c = (S.client === 'A1' || S.client === 'A2') ? S.client : null;
    else if (!c) c = S.client;
    if (!c) {
      if (req.client === 'A?') {
        S.pending = req; S.awaiting = 'chooseA';
        await say({
          title: 'Qual Fazenda Boa Esperança?', body: 'Achei 2 clientes com esse nome.\nSe não for nenhum dos dois, me diga a cidade ou o CNPJ.',
          buttons: ['A1', 'A2'].map(k => ({ label: CLIENTES[k].cidade, reply: true, run: () => { S.awaiting = null; S.client = k; S.pending = null; bot(() => run({ ...req, client: k })); } }))
        });
        screen('W3-mesmo-nome');
        return;
      }
      S.pending = req; S.awaiting = 'client';
      await say('De qual cliente? Me diga o nome.');
      return;
    }
    S.client = c;
    if (req.kind === 'carteira') return carteira(c);
    if (req.kind === 'boleto' || req.kind === 'nota') return picker(req.kind, c);
    return detalhe(c);
  }

  async function carteira(c) {
    screen('W4-pensando');
    await typing(1600);
    const C = CLIENTES[c], ab = pedidosDe(c);
    addIn({
      title: label(c),
      body: `A faturar: ${C.aFaturar} em ${C.nAF} pedido${C.nAF === 1 ? '' : 's'}\nFaturado no ano: ${C.faturadoAno}\nPedidos em aberto: ${ab.join(', ').replace(/, ([^,]*)$/, ' e $1')}\nConsultado às ${hhmm()}`,
      buttons: [
        { label: 'Detalhe por pedido', reply: true, run: () => bot(() => detalhe(c)) },
        { label: '2ª via de boleto', reply: true, run: () => bot(() => picker('boleto', c)) },
        { label: 'Nota fiscal', reply: true, run: () => bot(() => picker('nota', c)) }
      ]
    });
    screen('W5-carteira-' + c);
    if (is('T2') && c === 'A1') done(true);
  }
  async function detalhe(c) {
    const linhas = pedidosDe(c).map(p => { const d = PED[p]; return `${p} · ${d.prod} · ${d.t} t · ${d.valor} · ${d.fat ? 'faturado' : 'a faturar'}`; }).join('\n');
    await say(`**Pedidos em aberto da ${label(c)}**\n${linhas}`, 1200);
    screen('detalhe-pedidos');
  }
  async function picker(kind, c) {
    const ps = pedidosDe(c);
    if (ps.length === 1) return kind === 'boleto' ? boleto(ps[0]) : nota(ps[0]);
    await say({
      title: 'De qual pedido?', body: ps.map(p => `${p} · ${PED[p].prod} · ${PED[p].valor}`).join('\n'),
      buttons: ps.slice(0, 3).map(p => ({ label: 'Pedido ' + p, reply: true, run: () => bot(() => kind === 'boleto' ? boleto(p) : nota(p)) }))
    }, 700);
    screen('escolher-pedido-' + kind);
  }

  // ---------- boleto ----------
  async function boleto(p) {
    const d = PED[p]; S.client = d.c;
    if (d.cedido) {
      await say({
        title: 'Boleto pelo financeiro',
        body: `O título do pedido ${p} foi cedido a um fundo, então o boleto sai pelo financeiro. Fale com o financeiro pelo ramal 2040.`,
        buttons: [{ label: 'Outro documento', reply: true, run: () => bot(() => say('Qual documento você quer? Posso trazer a 2ª via de boleto ou a nota fiscal.', 700)) }]
      }, 1300);
      screen('W9-titulo-cedido');
      if (is('T4')) done(true);
      return;
    }
    if (!d.fat) { await say(`Ainda não há boleto para o pedido ${p}: ele não foi faturado. Quando faturar, é só me pedir de novo.`); screen('boleto-nao-faturado'); return; }
    S.lastPedido = p;
    await say({
      title: 'Confere os dados?', body: `2ª via de boleto\n${label(d.c)} · pedido ${p}\n${d.prod} · ${d.t} t\nVence ${d.vence} · ${d.valor}`,
      buttons: [
        { label: 'Gerar', reply: true, run: () => bot(() => gerar(p)) },
        { label: 'Corrigir', reply: true, run: () => bot(async () => { S.awaiting = 'boletoFix'; await say('O que precisa corrigir? Me diga o número certo do pedido.', 700); screen('W6-corrigir'); }) }
      ]
    });
    screen('W6-confirmacao');
  }
  async function gerar(p) {
    const d = PED[p];
    await say(`Gerando o boleto do pedido ${p}. Já te envio por aqui.`, 700);
    screen('W7-gerando');
    await typing(2600);
    addIn({ header: { type: 'doc', kind: 'pdf', ext: 'pdf', name: `boleto_${slug(d.c)}_pedido-${p}.pdf`, meta: '1 página · PDF · 84 kB' }, body: `2ª via do pedido ${p}, ${d.valor}, vence ${d.vence}. É só encaminhar ao cliente.` });
    screen('W8-pdf-boleto');
    if (is('T3') && p === '4521') done(true, 2200);
    await wait(700);
    await say({ body: 'Quer a nota fiscal deste pedido também?', buttons: [{ label: 'Quero a nota', reply: true, run: () => bot(() => nota(p)) }] }, 600);
  }

  // ---------- nota ----------
  async function nota(p) {
    const d = PED[p]; S.client = d.c;
    if (!d.fat) {
      await say(`Ainda não há nota para o pedido ${p}: ele não foi faturado. Quando faturar, é só me pedir de novo.`, 1200);
      screen('W9-nota-nao-faturada');
      if (is('T5') && p === '4522') done(true);
      return;
    }
    await typing(1800);
    addIn({ header: { type: 'doc', kind: 'pdf', ext: 'pdf', name: `nota_${slug(d.c)}_pedido-${p}.pdf`, meta: '1 página · PDF · 84 kB' }, body: `Nota fiscal do pedido ${p} (${d.prod}, ${d.t} t). É só encaminhar ao cliente.` });
    screen('nota-pdf');
  }
  // ---------- aviso de lista de preço ----------
  function datasLista() { const h = new Date(), a = new Date(); a.setDate(h.getDate() - 7); return { hoje: ddmm(h), ant: ddmm(a) }; }
  async function aviso() {
    const { hoje, ant } = datasLista();
    await wait(1500);
    addIn('Lista de preço suspensa às ' + hhmm() + '. Te aviso assim que a nova sair.');
    screen('W11-suspensa');
    await wait(3500);
    // Só o que mudou hoje: anterior → atual e a diferença em US$ e em %
    const linhas = PRECOS.filter(([, a, b]) => a !== b).map(([n, a, b]) => `**${n}**\n${a} → ${b} · ${b > a ? '▲' : '▼'} ${difUS(a, b)} (${varPct(a, b)})`).join('\n\n');
    addIn(`**Lista nova de hoje (${hoje})**\nSó o que mudou desde a lista de ${ant}.\nPreço anterior → atual, em US$/t:\n\n${linhas}\n\nA lista completa vai no arquivo abaixo.`);
    screen('W11-lista-nova');
    // O arquivo chega como anexo, numa mensagem própria, como no WhatsApp
    await typing(1300);
    addIn({ header: { type: 'doc', kind: 'xlsx', ext: 'xlsx', name: `lista-de-precos_${hoje.replace('/', '-')}.xlsx`, meta: 'Planilha do Excel · XLSX · 14 kB' }, body: '' });
    screen('W11-arquivo');
  }

  // ---------- lembrete ----------
  function parseWhen(text) {
    const n = norm(text);
    const d = new Date(); let day = null, dayLabel = null;
    if (/depois de amanha/.test(n)) { d.setDate(d.getDate() + 2); day = ddmm(d); dayLabel = `depois de amanhã (${day})`; }
    else if (/amanha/.test(n)) { d.setDate(d.getDate() + 1); day = ddmm(d); dayLabel = `amanhã (${day})`; }
    else if (/\bhoje\b/.test(n)) { day = ddmm(d); dayLabel = `hoje (${day})`; }
    else {
      const dias = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
      const i = dias.findIndex(x => new RegExp('\\b' + x).test(n));
      if (i >= 0) { const add = ((i - d.getDay()) + 7) % 7 || 7; d.setDate(d.getDate() + add); day = ddmm(d); dayLabel = `${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][i]} (${day})`; }
    }
    let time = null;
    const m = n.match(/\b(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?\b/) || n.match(/\bas\s+(\d{1,2})\b/);
    if (m) { const h = +m[1], mi = m[2] ? +m[2] : 0; if (h < 24 && mi < 60) time = `${pad(h)}:${pad(mi)}`; }
    else if (/meio[- ]dia/.test(n)) time = '12:00';
    return { dayLabel, time };
  }
  function parseWhat(text) {
    // Fronteiras de palavra que entendem acentos (\b do JavaScript não entende "amanhã" ou "às")
    const W = (p) => new RegExp('(?<![\\p{L}\\p{N}])(?:' + p + ')(?![\\p{L}\\p{N}])', 'giu');
    let s = ' ' + text + ' ';
    s = s.replace(W('(?:me\\s+)?(?:lembr\\p{L}*|avis\\p{L}*|agend\\p{L}*|cri\\p{L}*\\s+um\\s+lembrete|lembrete)(?:\\s+me)?'), ' ');
    s = s.replace(W('depois de amanh[ãa]|amanh[ãa]|hoje|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo'), ' ').replace(/-feira/gi, ' ');
    s = s.replace(W('(?:(?:[àa]s|à)\\s+)?\\d{1,2}\\s*(?:h|:|horas?)\\s*(?:\\d{2})?'), ' ');
    s = s.replace(W('[àa]s\\s+\\d{1,2}'), ' ').replace(W('(?:ao\\s+)?meio[- ]dia'), ' ');
    s = s.replace(/\s+/g, ' ').trim().replace(/^[,.;:\s]+|[,.;:\s]+$/g, '');
    for (let i = 0; i < 2; i++) s = s.replace(/^(de|para|pra|que|por favor|a|o)\s+/i, '');
    if (!s || s.length < 3) return null;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function remBody(extra) {
    return `O que: ${S.rem.what}\nQuando: ${S.rem.dayLabel}, às ${S.rem.time}${extra || ''}`;
  }
  function remButtons() {
    return [
      { label: 'Editar', reply: true, run: () => bot(async () => { S.awaiting = 'remEdit'; await say('O que você quer mudar? Pode me dizer o novo horário ou o novo texto do lembrete.', 700); screen('W13-editar'); }) },
      { label: 'Cancelar lembrete', reply: true, run: () => bot(remCancelAsk) }
    ];
  }
  async function remCreate(text, n) {
    const prev = S.awaiting === 'remWhen' && S.rem && S.rem.draft ? S.rem : null;
    const w = parseWhen(text);
    const whatTxt = parseWhat(text);
    const r = prev || { what: null, dayLabel: null, time: null, draft: true, edited: false, cancelled: false };
    if (whatTxt && !r.what) r.what = whatTxt;
    if (w.dayLabel) r.dayLabel = w.dayLabel;
    if (w.time) r.time = w.time;
    S.rem = r;
    if (!r.dayLabel || !r.time) {
      S.awaiting = 'remWhen';
      await say(!r.dayLabel && !r.time ? 'Para quando? Me diga o dia e o horário.' : !r.time ? 'Que horas?' : 'Para qual dia?', 700);
      screen('W12-pergunta-quando');
      return;
    }
    if (!r.what) { r.what = 'Lembrete'; }
    S.awaiting = null; r.draft = false;
    await say({ title: 'Lembrete agendado', body: remBody('\n\nDá para editar ou cancelar até a hora do lembrete.'), buttons: remButtons() });
    screen('W12-agendado');
    log('lembrete_criado', { o_que: r.what, quando: r.dayLabel + ' ' + r.time });
    if (is('T7')) done(true, 1800);
  }
  async function remEdit(text, n) {
    if (!S.rem || S.rem.cancelled) { S.awaiting = null; return say('Você não tem lembrete agendado. Quer criar um?'); }
    const w = parseWhen(text);
    let changed = false;
    if (w.dayLabel) { S.rem.dayLabel = w.dayLabel; changed = true; }
    if (w.time) { S.rem.time = w.time; changed = true; }
    if (!changed) {
      const wt = parseWhat(text.replace(/^(muda|mude|altera|altere|troca|troque|edita|edite)\s+(o\s+texto\s+)?(para|pra)?\s*/i, ''));
      if (wt) { S.rem.what = wt; changed = true; }
    }
    if (!changed) { await say('Não entendi a mudança. Me diga o novo horário (por exemplo, amanhã às 10h) ou o novo texto.', 700); S.awaiting = 'remEdit'; return; }
    S.awaiting = null; S.rem.edited = true;
    await say({ title: 'Lembrete atualizado', body: remBody(), buttons: remButtons() });
    screen('W13-atualizado');
    log('lembrete_editado', { o_que: S.rem.what, quando: S.rem.dayLabel + ' ' + S.rem.time });
    if (is('T8') && (w.time || w.dayLabel)) done(true, 1800);
  }
  async function remCancelAsk() {
    if (!S.rem || S.rem.cancelled || S.rem.draft) return say('Você não tem lembrete agendado.', 600);
    S.awaiting = null;
    await say({
      title: 'Quer mesmo cancelar este lembrete?', body: remBody(),
      buttons: [
        { label: 'Sim, cancelar', reply: true, run: () => bot(remCancel) },
        { label: 'Manter lembrete', reply: true, run: () => bot(async () => { await say('Combinado, o lembrete continua de pé.', 600); screen('W14-mantido'); }) }
      ]
    }, 700);
    screen('W14-confirmar-cancelamento');
  }
  async function remCancel() {
    if (!S.rem || S.rem.cancelled) return;
    S.rem.cancelled = true;
    await say('Lembrete cancelado. Você não vai receber esse aviso. Se precisar, é só pedir um novo.', 700);
    screen('W14-cancelado');
    log('lembrete_cancelado', { editado_antes: S.rem.edited });
    if (is('T9')) done(true, 1800);
  }

  // Prepara o lembrete na hora (para a próxima mensagem já encontrá-lo) e mostra o card na fila da conversa
  function ensureReminder() {
    if (S.rem && !S.rem.cancelled && !S.rem.draft) return;
    const d = new Date(); d.setDate(d.getDate() + 1);
    S.rem = { what: 'Mandar o preço da ureia para a Fazenda Boa Esperança', dayLabel: `amanhã (${ddmm(d)})`, time: '10:00', draft: false, edited: false, cancelled: false };
    S.awaiting = null; S.ms = true;
    log('lembrete_preparado');
    bot(async () => {
      await say({ title: 'Lembrete agendado', body: remBody('\n\nDá para editar ou cancelar até a hora do lembrete.'), buttons: remButtons() }, 600);
      screen('W12-agendado');
    });
  }

  // ---------- visualizadores ----------
  function openDoc(kind, name) {
    log('documento_aberto', { arquivo: name });
    let content;
    if (kind === 'xlsx') {
      const { hoje, ant } = datasLista();
      const cols = ['A', 'B', 'C', 'D', 'E'];
      const head = ['Produto', 'Anterior', 'Atual', 'Dif.', 'Var.'];
      const linhas = PRECOS.map(([n, a, b]) => [n, a, b, a === b ? '0' : difUS(a, b), varPct(a, b), a !== b, b > a ? 'up' : b < a ? 'down' : '']);
      const row = (i, cells, cls = '') => `<tr class="${cls}"><th class="rn">${i}</th>${cells}</tr>`;
      let html = `<tr><th class="rn"></th>${cols.map(c => `<th class="cl">${c}</th>`).join('')}</tr>`;
      html += row(1, head.map(h => `<td class="hd">${h}</td>`).join(''));
      linhas.forEach((l, i) => { html += row(i + 2, `<td class="p">${l[0]}</td><td class="n">${l[1]}</td><td class="n">${l[2]}</td><td class="n ${l[6]}">${l[3]}</td><td class="n ${l[6]}">${l[4]}</td>`, l[5] ? 'chg' : ''); });
      for (let i = linhas.length + 2; i <= 12; i++) html += row(i, '<td></td><td></td><td></td><td></td><td></td>');
      content = `<div class="xl-bar"><span class="xl-fx">fx</span><span>US$/t · anterior ${ant} · atual ${hoje}</span></div><div class="xl-wrap"><table class="xl">${html}</table></div><div class="xl-tabs"><span class="xl-tab">Lista ${hoje}</span></div><p style="font-size:12.5px;margin:0">Dados fictícios, usados só neste teste.</p>`;
    } else {
      content = `<div class="sim" style="height:60%;display:grid;place-items:center">Documento de exemplo usado no teste.<br>No uso real, aqui abre o PDF.</div>`;
    }
    const el = openSheet(`<div class="viewer-top"><button class="closebtn" data-sheet="close">Fechar</button><span class="vt-name"><b>${esc(name)}</b><small>${kind === 'xlsx' ? 'Planilha do Excel' : 'Documento PDF'}</small></span><span class="vt-ico">${ICON.download}</span></div>${content}`, true);
    el.querySelector('[data-sheet=close]').onclick = () => {
      closeSheet();
      if (kind === 'xlsx' && is('T6')) done(true, 400);
    };
  }

  // ---------- fluxo das tarefas ----------
  const is = id => cur && cur.id === id && !cur.endedAt;
  // A barra do topo conduz todo o fluxo: apresenta a missão, mostra a conclusão,
  // faz a pergunta e o SEQ. Nada cobre a conversa, e a pessoa avança quando quiser.
  const QUESTAO_M4 = {
    pergunta: 'Pelo que a Cibele respondeu, como você consegue o boleto do pedido 4588?',
    opcoes: ['Pedindo de novo à Cibele', 'Falando com o financeiro', 'Pedindo à própria Agro Serra Azul', 'Não sei'],
    correta: 1
  };
  function bar(html, state) {
    const m = $('#mission');
    m.hidden = false; m.dataset.state = state;
    $('#m-inner').innerHTML = html;
    $('#chat').classList.toggle('locked', state !== 'active' && state !== 'confirm');
    scrollDown();
  }
  const mLabel = (txt, extra = '') => `<div class="m-top"><span class="m-label">${txt}</span>${extra}</div>`;
  function showTask(i) {
    taskIdx = i; const T = TASKS[i];
    bar(`${mLabel(`Missão ${i + 1} de ${TASKS.length}`)}
      <div class="m-text">${esc(T.text)}</div>
      <button class="m-btn" data-act="m-start">Começar missão</button>`, 'intro');
  }
  function startTask() {
    const T = TASKS[taskIdx];
    cur = { id: T.id, name: T.name, scenario: T.text, startedAt: new Date().toISOString(), _t: Date.now(), endedAt: null, durationMs: null, success: null, gaveUp: false, messages: [], taps: 0, misclicks: 0, path: [], seq: null, extra: {} };
    R.tasks.push(cur);
    activeBar();
    log('tarefa_inicio', { tarefa: T.id });
    if (T.id === 'T6') bot(aviso);
    if (T.id === 'T8' || T.id === 'T9') ensureReminder();
  }
  function activeBar() {
    const T = TASKS[taskIdx];
    bar(`${mLabel(`Missão ${taskIdx + 1} de ${TASKS.length}`, '<button class="m-give" data-act="giveup">Não consegui</button>')}
      <div class="m-text">${esc(T.text)}</div>`, 'active');
  }
  function confirmGiveUp() {
    if (!cur || cur.endedAt) return;
    log('desistencia_aberta');
    bar(`${mLabel(`Missão ${taskIdx + 1} de ${TASKS.length}`)}
      <div class="m-text">Quer pular esta missão? Tudo bem não conseguir: isso mostra o que precisa melhorar.</div>
      <div class="m-row"><button class="m-btn" data-act="give-yes">Sim, pular</button><button class="m-btn ghost" data-act="give-no">Continuar tentando</button></div>`, 'confirm');
  }
  function done(success) {
    if (!cur || cur.endedAt) return;
    cur.endedAt = new Date().toISOString();
    cur.durationMs = Date.now() - cur._t;
    cur.success = success;
    log('tarefa_fim', { tarefa: cur.id, sucesso: success, desistiu: cur.gaveUp, duracao_ms: cur.durationMs, mensagens: cur.messages.length, toques: cur.taps, toques_fora: cur.misclicks });
    const T = TASKS[taskIdx];
    bar(`${mLabel(success ? `✓ Missão ${taskIdx + 1} concluída` : `Missão ${taskIdx + 1} pulada`)}
      <div class="m-text muted">${esc(T.text)}</div>
      <div class="m-hint">Leia a conversa com calma. Quando quiser, continue.</div>
      <button class="m-btn" data-act="m-continue">Continuar</button>`, 'done');
  }
  function afterDone() {
    if (cur.id === 'T4' && cur.success && !cur.extra.compreensao) {
      bar(`${mLabel('Pergunta rápida')}
        <div class="m-text">${esc(QUESTAO_M4.pergunta)}</div>
        <div class="m-opts">${QUESTAO_M4.opcoes.map((o, i) => `<button data-act="q-opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>`, 'question');
      return;
    }
    seq();
  }
  function seq() {
    bar(`${mLabel(`Missão ${taskIdx + 1} de ${TASKS.length}`)}
      <div class="m-text">De 1 a 7, quão fácil foi fazer esta missão?</div>
      <div class="m-scale">${[1, 2, 3, 4, 5, 6, 7].map(v => `<button data-act="seq" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="m-ends"><span>Muito difícil</span><span>Muito fácil</span></div>`, 'seq');
  }
  function onSeq(v, btn) {
    btn.classList.add('sel');
    cur.seq = v; log('seq', { tarefa: cur.id, nota: v });
    delete cur._t; save();
    setTimeout(() => { if (taskIdx + 1 < TASKS.length) showTask(taskIdx + 1); else susIntro(); }, 250);
  }

  // ---------- SUS e perguntas finais ----------
  function susIntro() {
    $('#mission').hidden = true; $('#chat').classList.remove('locked');
    const el = openSheet(`
      <span class="kicker">Últimas perguntas</span>
      <h2>Agora, 10 frases rápidas sobre a Cibele</h2>
      <p>Marque o quanto você concorda com cada uma, pensando no que acabou de usar. Não existe resposta certa.</p>
      <button class="primary" data-sheet="go">Começar</button>`, true);
    el.querySelector('[data-sheet=go]').onclick = () => susStep(0);
  }
  function susStep(i) {
    const el = openSheet(`
      <div class="progress"><i style="width:${(i / SUS.length) * 100}%"></i></div>
      <span class="kicker">Frase ${i + 1} de ${SUS.length}</span>
      <h2>${esc(SUS[i])}</h2>
      <div class="scale five">${SUS_SCALE.map((l, k) => `<button data-v="${k + 1}" class="${R.sus[i] === k + 1 ? 'sel' : ''}">${k + 1} · ${l}</button>`).join('')}</div>
      ${i > 0 ? '<button class="secondary" data-sheet="back">Voltar</button>' : ''}`, true);
    el.querySelectorAll('.scale button').forEach(b => b.onclick = () => {
      R.sus[i] = +b.dataset.v; b.classList.add('sel');
      log('sus', { item: i + 1, nota: R.sus[i] });
      setTimeout(() => (i + 1 < SUS.length ? susStep(i + 1) : openQs()), 220);
    });
    const back = el.querySelector('[data-sheet=back]'); if (back) back.onclick = () => susStep(i - 1);
  }
  function openQs() {
    const el = openSheet(`
      <span class="kicker">Para terminar (opcional)</span>
      <h2>O que mais te ajudou na Cibele neste teste?</h2>
      <textarea id="q1" placeholder="Escreva aqui"></textarea>
      <h2>Se você pudesse mudar uma coisa, o que seria?</h2>
      <textarea id="q2" placeholder="Escreva aqui"></textarea>
      <button class="primary" data-sheet="send">Enviar respostas</button>`, true);
    el.querySelector('[data-sheet=send]').onclick = () => {
      R.open = { ajudou: el.querySelector('#q1').value.trim(), mudaria: el.querySelector('#q2').value.trim() };
      finish();
    };
  }
  function susScore(a) {
    if (a.length !== 10 || a.some(v => !v)) return null;
    return a.reduce((s, v, i) => s + (i % 2 === 0 ? v - 1 : 5 - v), 0) * 2.5;
  }
  async function finish() {
    R.finishedAt = new Date().toISOString();
    R.susScore = susScore(R.sus);
    log('teste_fim', { sus: R.susScore });
    const resumo = {
      participante: R.participant, sus: R.susScore,
      tarefas: R.tasks.map(t => ({ id: t.id, sucesso: t.success, desistiu: t.gaveUp, duracao_s: Math.round((t.durationMs || 0) / 1000), seq: t.seq, mensagens: t.messages.length, toques_fora: t.misclicks }))
    };
    if (ph) { try { ph.capture('resultado_final', { resumo, resultado: JSON.stringify(R) }); } catch (e) { /* sem rede */ } }
    let sent = !!ph;
    if (CFG.WEBHOOK_URL) {
      try { await fetch(CFG.WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(R) }); sent = true; } catch (e) { /* segue com o download */ }
    }
    save();
    const el = openSheet(`
      <div class="done-check"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#1DAA61" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h2 style="text-align:center">Obrigado!</h2>
      <p style="text-align:center">Suas respostas vão direto para a próxima rodada de ajustes da Cibele.</p>
      ${sent ? '' : '<p style="text-align:center;font-size:14px">Avise quem está conduzindo o teste antes de fechar esta página.</p>'}
      ${CFG.MOSTRAR_DOWNLOAD !== false ? '<button class="secondary" data-sheet="dl">Baixar resultado (para o facilitador)</button>' : ''}`, true);
    const dl = el.querySelector('[data-sheet=dl]');
    if (dl) dl.onclick = () => {
      const blob = new Blob([JSON.stringify(R, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `resultado_${R.participant || 'participante'}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      log('resultado_baixado');
    };
  }

  // ---------- eventos da interface ----------
  function sendText() {
    const v = txt.value.trim(); if (!v) return;
    txt.value = ''; autosize(); toggleSend();
    addOut(v);
    handleUser(v);
  }
  function toggleSend() {
    const has = !!txt.value.trim();
    $('#btn-send').hidden = !has; $('#btn-mic').hidden = has; $('#btn-cam').hidden = has;
  }
  function autosize() { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 110) + 'px'; }
  txt.addEventListener('input', () => { autosize(); toggleSend(); });
  txt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); } });

  const NOOP_MSG = { audio: 'Áudio não faz parte deste teste. Escreva sua mensagem.', camera: 'Câmera não faz parte deste teste.', anexo: 'Anexos não fazem parte deste teste.', voltar: 'Neste teste, fique nesta conversa.', menu: 'Opções do contato não fazem parte deste teste.', meta: 'Aviso da Meta. Não faz parte deste teste.' };

  $('#chat').addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    const inField = e.target.closest('.field');
    const inBar = e.target.closest('#mission');
    if (cur && !cur.endedAt && !inBar) {
      cur.taps++;
      if (!a && !inField) { cur.misclicks++; log('toque_fora', { alvo: (e.target.className && typeof e.target.className === 'string') ? e.target.className : e.target.tagName }); }
    }
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'send') return sendText();
    if (act === 'm-start') return startTask();
    if (act === 'giveup') return confirmGiveUp();
    if (act === 'give-no') { log('desistencia_cancelada'); return activeBar(); }
    if (act === 'give-yes') { cur.gaveUp = true; return done(false); }
    if (act === 'm-continue') return afterDone();
    if (act === 'q-opt') {
      const i = +a.dataset.i;
      cur.extra.compreensao = { resposta: QUESTAO_M4.opcoes[i], correta: i === QUESTAO_M4.correta };
      log('compreensao', cur.extra.compreensao);
      a.classList.add('sel'); return setTimeout(seq, 250);
    }
    if (act === 'seq') return onSeq(+a.dataset.v, a);
    if (act === 'noop') { log('toque_indisponivel', { o_que: a.dataset.what }); return toast(NOOP_MSG[a.dataset.what] || 'Não faz parte deste teste.'); }
    if (act === 'doc') return openDoc(a.dataset.doc, a.dataset.name);
    if (act === 'btn') {
      const b = handlers.get(a.dataset.id); if (!b) return;
      log('botao', { rotulo: b.label });
      if (cur && !cur.endedAt) cur.messages.push('[botão] ' + b.label);
      if (b.reply) addOut(b.label);
      b.run();
    }
  });

  // ---------- início ----------
  const params = new URLSearchParams(location.search);
  const pc = $('#pcode'), bs = $('#btn-start');
  if (params.get('p')) pc.value = params.get('p').toUpperCase().slice(0, 8);
  const chk = () => { bs.disabled = !pc.value.trim(); };
  pc.addEventListener('input', chk); chk();
  bs.addEventListener('click', () => {
    R.participant = pc.value.trim().toUpperCase();
    R.startedAt = new Date().toISOString(); t0 = Date.now();
    initPosthog();
    log('teste_inicio', { participante: R.participant });
    $('#start').classList.remove('active');
    $('#chat').classList.add('active');
    append('<div class="daychip">Hoje</div>');
    append('<div class="metanote" data-act="noop" data-what="meta">Esta empresa usa um serviço seguro da Meta para gerenciar esta conversa. Toque para saber mais.</div>');
    setTimeout(() => showTask(0), 300);
  });
})();
