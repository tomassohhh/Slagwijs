/* Browser UI. A turn advances only through explicit user actions. */
'use strict';
const K = globalThis.Klaver, $ = id => document.getElementById(id);
const players = ['Jij', 'Bas', 'Noor', 'Eva'];
let state, selected = null, storageAvailable = true;
let progress = { xp: 0, games: 0, choices: 0 };
try {
  const saved = JSON.parse(localStorage.getItem('slagwijs-progress-v1'));
  if (saved && ['xp','games','choices'].every(k => Number.isSafeInteger(saved[k]) && saved[k] >= 0)) progress = saved;
} catch { storageAvailable = false; }
function save() { try { localStorage.setItem('slagwijs-progress-v1', JSON.stringify(progress)); } catch { storageAvailable = false; } }
function growth() {
  const levels = ['Nieuw aan tafel', 'Oplettende speler', 'Slimme samenspeler', 'Vaste tafelgenoot'];
  $('level').textContent = levels[Math.min(3,Math.floor(progress.xp/200))];
  $('xp-bar').style.width = `${progress.xp%200/2}%`;
  $('progress-text').textContent = `${progress.xp} XP · ${200-progress.xp%200} tot je volgende mijlpaal${storageAvailable ? '' : ' · opslag niet beschikbaar'}`;
  $('badges').textContent = [progress.choices >= 1 ? '✦ Eerste stap' : '○ Eerste stap', progress.games >= 1 ? '✦ Acht slagen' : '○ Acht slagen', progress.games >= 5 ? '✦ Doorzetter' : '○ Doorzetter'].join('  ');
}
const teams = ['Jij & Noor', 'Bas & Eva'];
const rankNames = { B: 'Boer', '9': 'Negen', A: 'Aas', '10': 'Tien', H: 'Heer', V: 'Vrouw', '8': 'Acht', '7': 'Zeven' };
let rotation = 0;
// The starter picks trump and leads; their team plays (verplicht spelen).
function start(dealt = null, starter = null) {
  if (starter === null) {
    const setting = $('starter').value;
    starter = setting === 'rotate' ? rotation : Number(setting);
    if (setting === 'rotate') rotation = (rotation+1)%4;
  }
  const hands = (dealt || K.deal()).map(h => h.slice());
  state = { dealt: hands.map(h => h.slice()), hands, starter, maker: starter%2, trump: null, variant: $('variant').value, trick: [], seen: [], history: [], scores: [0,0], tricks: [0,0], turn: starter, phase: 'choose' };
  selected = null;
  $('feedback').textContent = '';
  if (starter === 0) { render(); return; }
  state.trump = K.adviseTrump(hands[starter]).best.suit;
  state.phase = 'play';
  advance();
}
// Settings may still change until you have played a card yourself.
function fresh() {
  return state.phase === 'choose' || (state.phase === 'play' && !state.history.length && !state.trick.some(p => p.player === 0));
}
function renderRanks() {
  const list = (title, trump) => {
    const order = K.ranks.slice().sort((a,b) => K.strength({s:'S',r:b},trump)-K.strength({s:'S',r:a},trump));
    return `<h3>${title}</h3><ol class="rank-list">${order.map(r => `<li><b>${r}</b><span>${rankNames[r]}</span><small>${K.points({s:'S',r},trump)}</small></li>`).join('')}</ol>`;
  };
  const t = state.trump;
  $('ranks').innerHTML = list(`Troef${t ? ` · ${K.symbols[t]} ${K.names[t]}` : ''}`, 'S')
    + list(`Niet-troef${t ? ` · ${K.suits.filter(s => s !== t).map(s => K.symbols[s]).join(' ')}` : ''}`, 'H')
    + '<p class="rank-note">Getal rechts = kaartpunten. Boer en negen zijn alleen in troef de hoogste; in de andere kleuren is de aas het hoogst.</p>';
}
function cardMarkup(card, extra = '') {
  return `<span class="card-face ${['D','H'].includes(card.s) ? 'red' : ''} ${extra}"><span class="corner">${card.r}<small>${K.symbols[card.s]}</small></span><span class="pip">${K.symbols[card.s]}</span><span class="bottom-corner">${card.r}</span></span>`;
}
function play(player, card) {
  const allowed = K.legal(state.hands[player],state.trick,player,state.trump,state.variant);
  if (!allowed.some(c => K.id(c) === K.id(card))) return false;
  state.hands[player] = state.hands[player].filter(c => K.id(c) !== K.id(card));
  state.trick.push({player,card});
  state.turn = (player+1)%4;
  return true;
}
function advance() {
  while (state.trick.length < 4 && state.turn !== 0) {
    const advice = K.advise(state.hands[state.turn], state.trick, state.turn, state.trump, state.variant, state.seen);
    play(state.turn, advice.best.card);
  }
  if (state.trick.length === 4) {
    const win = K.winner(state.trick,state.trump), team = win.player%2;
    const cards = state.trick.map(p => p.card);
    const base = cards.reduce((sum,c) => sum+K.points(c,state.trump),0) + (state.history.length === 7 ? 10 : 0);
    const bonus = K.roem(cards,state.trump);
    state.scores[team] += base+bonus;
    state.tricks[team]++;
    state.history.push({ trick: state.trick.slice(), winner: win.player, base, bonus });
    state.seen.push(...cards);
    state.turn = win.player;
    state.phase = 'review';
  }
  render();
}
function chooseCard(card) {
  selected = card;
  render();
}
function explanation(choice) { return `<p>${choice.reason}</p>${choice.details.map(detail => `<p>${detail}</p>`).join('')}`; }
function confirmCard() {
  if (!selected || state.phase !== 'play' || state.turn !== 0) return;
  const advice = K.advise(state.hands[0],state.trick,0,state.trump,state.variant,state.seen);
  const choice = advice.candidates.find(c => K.id(c.card) === K.id(selected));
  if (!choice) return;
  const match = K.id(selected) === K.id(advice.best.card);
  $('feedback').innerHTML = `<span class="eyebrow">JOUW KEUZE · ${K.label(selected)}</span><h3>${match ? 'Zo denkt je coach ook.' : 'Een andere afweging.'}</h3>${explanation(choice)}${match ? '' : `<p><b>De coach koos ${K.label(advice.best.card)}:</b></p>${explanation(advice.best)}`}<small>+5 XP voor oefenen</small>`;
  play(0,selected);
  selected = null;
  progress.xp += 5; progress.choices++; save();
  advance();
}
function nextTrick() {
  if (state.phase !== 'review') return;
  if (state.history.length === 8) {
    const final = K.settle(state.scores,state.tricks,state.maker);
    state.scores = final.scores; state.result = final.type; state.phase = 'done';
    progress.games++; progress.xp += 20; save(); render(); return;
  }
  state.trick = []; state.phase = 'play'; selected = null; advance();
}
function render() {
  growth();
  renderRanks();
  const active = state.phase === 'play' && state.turn === 0;
  const advice = active ? K.advise(state.hands[0],state.trick,0,state.trump,state.variant,state.seen) : null;
  const allowed = advice ? advice.candidates.map(c => K.id(c.card)) : [];
  $('variant').disabled = $('starter').disabled = !fresh() && state.phase !== 'done';
  $('our-score').textContent = state.scores[0]; $('their-score').textContent = state.scores[1];
  $('round-label').textContent = state.phase === 'done' ? 'Spel afgerond' : `Slag ${Math.min(8,state.history.length+(state.phase === 'review' ? 0 : 1))} / 8`;
  $('trump-label').textContent = state.trump ? `${K.symbols[state.trump]} ${K.names[state.trump]} is troef · ${players[state.starter]} speelt` : 'Jij maakt troef';
  $('table-cards').innerHTML = state.trick.length ? state.trick.map(p => `<div class="played position-${p.player}">${cardMarkup(p.card)}<small>${players[p.player]}</small></div>`).join('') : `<div class="table-message"><span>♣</span>${state.phase === 'choose' ? 'Een goede hand begint<br>met een goed plan.' : 'De tafel is aan jou.'}</div>`;
  $('hand').innerHTML = '';
  $('hand').classList.toggle('preview', state.phase === 'choose');
  const hand = state.hands[0].slice().sort((a,b) => K.suits.indexOf(a.s)-K.suits.indexOf(b.s) || K.strength(b,state.trump)-K.strength(a,state.trump));
  for (const card of hand) {
    const button = document.createElement('button');
    const playable = active && allowed.includes(K.id(card));
    const recommended = playable && !$('coach-panel').hidden && $('hints').checked && K.id(card) === K.id(advice.best.card);
    button.className = `hand-card ${selected && K.id(selected) === K.id(card) ? 'selected' : ''} ${recommended ? 'recommended' : ''}`;
    button.disabled = !playable;
    button.innerHTML = cardMarkup(card) + (recommended ? '<span class="card-tip">TIP</span>' : '');
    button.setAttribute('aria-label',`${card.r} ${K.names[card.s]}${state.trump === card.s ? ', troef' : ''}${recommended ? ', coachadvies' : ''}${!playable && active ? ', niet toegestaan' : ''}`);
    button.setAttribute('aria-pressed',String(!!selected && K.id(selected) === K.id(card)));
    button.title = active && !playable ? advice.rule : `${K.label(card)} · ${K.points(card,state.trump)} punten`;
    button.onclick = () => chooseCard(card);
    $('hand').append(button);
  }
  $('hand-help').textContent = state.phase === 'choose' ? 'Bekijk je hand en kies troef' : active ? 'Selecteer een kaart, lees en speel' : 'Neem rustig de slag door';
  const action = $('action-area'); action.innerHTML = '';
  if (state.phase === 'choose') {
    const trumpAdvice = K.adviseTrump(state.hands[0]);
    for (const suit of K.suits) {
      const b = document.createElement('button'); b.className = 'suit-choice'; b.textContent = `${K.symbols[suit]} ${K.names[suit]}`;
      if ($('hints').checked && suit === trumpAdvice.best.suit) b.textContent += ' · Tip';
      b.onclick = () => { state.trump = suit; state.variant = $('variant').value; state.phase = 'play'; render(); };
      action.append(b);
    }
    $('status').textContent = 'Jij begint: kies troef en kom uit. Jouw team speelt verplicht. Wie begint stel je bovenaan in.';
    $('coach').innerHTML = $('hints').checked
      ? `<div class="eyebrow">MIJN TROEFADVIES</div><h3>Kies ${K.symbols[trumpAdvice.best.suit]} ${K.names[trumpAdvice.best.suit]}</h3><p>Met deze kleur heb je ${trumpAdvice.best.reason}</p><p>${trumpAdvice.note}</p><details><summary>Vergelijk de andere kleuren</summary>${trumpAdvice.candidates.slice(1).map(c => `<p><b>${K.symbols[c.suit]} ${K.names[c.suit]}:</b> ${c.reason}</p>`).join('')}</details><div class="rule-box">Kies hieronder de troefkleur. In deze oefenvorm moet je kiezen; er is geen biedronde of mogelijkheid om te passen.</div>`
      : '<div class="coach-icon">✧</div><h3>Waar zit jouw kracht?</h3><p>Zoek een kleur met meerdere kaarten, liefst de boer en negen. Zet advies aan voor een concrete suggestie op basis van jouw hand.</p>';
  } else if (active) {
    const b = document.createElement('button'); b.className='primary'; b.disabled=!selected; b.textContent=selected ? `Speel ${K.label(selected)} →` : 'Kies een kaart'; b.onclick=confirmCard; action.append(b);
    const opening = state.starter !== 0 && !state.history.length ? `${players[state.starter]} koos ${K.symbols[state.trump]} ${K.names[state.trump]} als troef en kwam uit; ${teams[state.maker]} speelt verplicht. ` : '';
    $('status').textContent = opening + advice.rule;
    $('coach').innerHTML = $('hints').checked ? `<div class="eyebrow">${advice.candidates.length === 1 ? 'VERPLICHTE ZET' : 'MIJN SUGGESTIE'}</div><div class="suggestion">${K.label(advice.best.card)}</div>${explanation(advice.best)}<div class="rule-box">${advice.rule}</div>${selected && K.id(selected)!==K.id(advice.best.card) ? `<p><b>Jouw alternatief:</b></p>${explanation(advice.candidates.find(c=>K.id(c.card)===K.id(selected)))}` : ''}` : '<div class="coach-icon">◇</div><h3>Eerst zelf proberen</h3><p>Wie ligt voor? Hoeveel punten liggen er? Welke hoge kaarten zijn al weg? Maak je keuze; daarna krijg je feedback.</p>';
  } else if (state.phase === 'review') {
    const last=state.history.at(-1);
    const b=document.createElement('button'); b.className='primary'; b.textContent=state.history.length===8 ? 'Bekijk de eindstand →' : 'Volgende slag →'; b.onclick=nextTrick; action.append(b);
    $('status').textContent=`${players[last.winner]} wint: ${last.base} kaartpunten${last.bonus ? ` + ${last.bonus} roem` : ''}.`;
    $('coach').innerHTML=`<div class="coach-icon">${last.winner%2===0 ? '✦' : '◇'}</div><h3>${last.winner%2===0 ? 'Deze is voor jullie.' : 'Deze is voor de tegenpartij.'}</h3><p>Bekijk de vier kaarten: ${K.label(K.winner(last.trick,state.trump).card)} is de hoogste ${last.trick.some(p=>p.card.s===state.trump) ? 'troef' : 'kaart van de gevraagde kleur'}. De winnaar komt de volgende slag uit.</p>${last.bonus ? `<div class="rule-box">${last.bonus} roem! Combinaties tellen automatisch mee.</div>` : ''}`;
  } else {
    const b=document.createElement('button'); b.className='primary'; b.textContent='Nog een spel oefenen →'; b.onclick=()=>start(); action.append(b);
    $('status').textContent=state.maker===0
      ? (state.result==='nat' ? 'Nat: jouw team haalde niet méér punten. Alle punten gaan naar Bas & Eva.' : state.result==='pit' ? 'Pit! Alle acht slagen voor jullie, met 100 bonuspunten.' : 'Gespeeld! Jullie hebben het contract gehaald.')
      : (state.result==='nat' ? 'Bas & Eva gaan nat: zij haalden niet méér punten. Alle punten gaan naar jullie.' : state.result==='pit' ? 'Pit voor Bas & Eva: alle acht slagen, met 100 bonuspunten.' : 'Bas & Eva hebben het gehaald: zij speelden en haalden meer punten.');
    $('coach').innerHTML=`<div class="coach-icon">✦</div><h3>Acht slagen wijzer.</h3><p>${$('status').textContent}</p><p>Jullie wonnen ${state.tricks[0]} van de 8 slagen. Bekijk hieronder je slagen en neem één inzicht mee naar je volgende spel.</p><div class="rule-box">+20 XP · ${progress.games} ${progress.games===1 ? 'spel' : 'spellen'} voltooid</div>`;
  }
  const seen=new Set([...state.seen,...state.trick.map(p=>p.card)].map(K.id));
  $('memory').innerHTML=state.trump ? K.ranks.map(r=>`<span class="${seen.has(state.trump+r) ? 'seen' : ''}">${K.symbols[state.trump]}${r}${seen.has(state.trump+r) ? ' ✓' : ''}</span>`).join('')+'<p>✓ = gespeeld. Niet afgevinkt kan ook in je eigen hand zitten.</p>' : 'Kies eerst troef.';
  $('history').innerHTML=state.history.length ? state.history.map((h,i)=>`<article class="history-item"><b>Slag ${i+1} · ${players[h.winner]}</b><p>${h.trick.map(p=>`${players[p.player]}: ${K.label(p.card)}`).join(' · ')}</p><small>${h.base} punten + ${h.bonus} roem</small></article>`).join('') : '<p>Je eerste slag verschijnt hier.</p>';
}
$('new-game').onclick = () => { if (fresh() || state.phase === 'done' || confirm('Dit spel afbreken en opnieuw delen? Je verdiende XP blijft bewaard.')) start(); };
// Before your first card, a changed setting replays the same deal so bot moves stay legal.
$('variant').onchange = () => { state.variant=$('variant').value; if (state.phase === 'play' && fresh()) start(state.dealt, state.starter); };
$('starter').onchange = () => {
  const rotate = $('starter').value === 'rotate';
  if (fresh()) start(state.dealt, rotate ? state.starter : Number($('starter').value));
  if (rotate) rotation = (state.starter+1)%4;
};
$('hints').onchange = render;
function panelToggle(button, panel, cls, labels) {
  button.onclick = () => {
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.textContent = labels[open ? 1 : 0];
    document.querySelector('.workspace').classList.toggle(cls, open);
    render();
  };
}
panelToggle($('coach-toggle'), $('coach-panel'), 'coach-open', ['Advies ▸', 'Advies ◂']);
panelToggle($('ranks-toggle'), $('ranks-panel'), 'ranks-open', ['◂ Rangorde', '▸ Rangorde']);
$('rules-open').onclick = () => $('rules').showModal();
$('rules-close').onclick = () => $('rules').close();
// A click on the backdrop (outside the dialog box) closes it.
$('rules').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  if (e.target === e.currentTarget && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) e.currentTarget.close();
});
start();
