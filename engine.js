/* Pure game rules and public-information coaching. No DOM or dependencies. */
(function (root) {
  'use strict';
  const suits = ['C', 'D', 'H', 'S'];
  const symbols = { C: '♣', D: '♦', H: '♥', S: '♠' };
  const names = { C: 'klaveren', D: 'ruiten', H: 'harten', S: 'schoppen' };
  const ranks = ['7', '8', '9', '10', 'B', 'V', 'H', 'A'];
  const normal = ['7', '8', '9', 'B', 'V', 'H', '10', 'A'];
  const trumpRanks = ['7', '8', 'V', 'H', '10', 'A', '9', 'B'];
  const id = c => c.s + c.r;
  const label = c => `${symbols[c.s]} ${c.r}`;
  const deck = () => suits.flatMap(s => ranks.map(r => ({ s, r })));
  const strength = (c, trump) => (c.s === trump ? trumpRanks : normal).indexOf(c.r);
  const points = (c, trump) => c.s === trump && c.r === 'B' ? 20 : c.s === trump && c.r === '9' ? 14 : ({ A: 11, '10': 10, H: 4, V: 3, B: 2 }[c.r] || 0);
  function winner(trick, trump) {
    return trick.reduce((w, p) => !w || (p.card.s === w.card.s && strength(p.card, trump) > strength(w.card, trump)) || (p.card.s === trump && w.card.s !== trump) ? p : w, null);
  }
  function legal(hand, trick, player, trump, variant) {
    if (!trick.length) return hand.slice();
    const lead = trick[0].card.s, win = winner(trick, trump);
    const follow = hand.filter(c => c.s === lead);
    const higher = hand.filter(c => c.s === trump && (win.card.s !== trump || strength(c, trump) > strength(win.card, trump)));
    if (follow.length) return lead === trump && higher.length ? higher : follow;
    const trumps = hand.filter(c => c.s === trump), others = hand.filter(c => c.s !== trump);
    const partner = win.player % 2 === player % 2;
    if (variant === 'amsterdam' && partner) {
      return win.card.s === trump && others.length ? hand.filter(c => c.s !== trump || strength(c, trump) > strength(win.card, trump)) : hand.slice();
    }
    if (higher.length) return higher;
    if (win.card.s === trump) return others.length ? others : hand.slice();
    return trumps.length ? trumps : hand.slice();
  }
  function obligation(hand, trick, player, trump, variant) {
    if (!trick.length) return 'Je komt uit: je mag elke kaart kiezen.';
    const lead = trick[0].card.s;
    if (hand.some(c => c.s === lead)) return lead === trump ? 'Troef gevraagd: beken troef en overtroef als je kunt.' : `Je hebt ${names[lead]}: je moet kleur bekennen.`;
    if (variant === 'amsterdam' && winner(trick, trump).player % 2 === player % 2) return 'Je maat ligt voor. Amsterdams: je hoeft niet te troeven. Ondertroeven mag alleen als je niets anders hebt.';
    return 'Je kunt niet bekennen: troef of overtroef als dat kan. Kun je alleen ondertroeven, speel dan een andere kleur als je die hebt.';
  }
  function roem(cards, trump) {
    let total = 0;
    for (const s of suits) {
      const positions = cards.filter(c => c.s === s).map(c => ranks.indexOf(c.r)).sort((a,b) => a-b);
      let run = 1, best = 1;
      for (let i=1;i<positions.length;i++) { run = positions[i] === positions[i-1]+1 ? run+1 : 1; best = Math.max(best,run); }
      total += best === 4 ? 50 : best === 3 ? 20 : 0;
    }
    if (cards.some(c => c.s === trump && c.r === 'H') && cards.some(c => c.s === trump && c.r === 'V')) total += 20;
    if (cards.length === 4 && cards.every(c => c.r === cards[0].r)) total += cards[0].r === 'B' ? 200 : ['10','V','H','A'].includes(cards[0].r) ? 100 : 0;
    return total;
  }
  function settle(scores, tricks, maker = 0) {
    const result = scores.slice(), defender = 1-maker;
    if (tricks[maker] === 8) { result[maker] += 100; return { scores: result, type: 'pit' }; }
    if (result[maker] <= result[defender]) { result[defender] += result[maker]; result[maker] = 0; return { scores: result, type: 'nat' }; }
    return { scores: result, type: 'gespeeld' };
  }
  function advise(hand, trick, player, trump, variant, seen = []) {
    const options = legal(hand, trick, player, trump, variant);
    const known = new Set([...hand, ...seen, ...trick.map(p => p.card)].map(id));
    const outstanding = deck().filter(c => !known.has(id(c)));
    const current = winner(trick, trump);
    const partner = current && current.player % 2 === player % 2;
    const candidates = options.map(card => {
      const wins = !trick.length || winner([...trick, {player,card}], trump).player === player;
      const master = !outstanding.some(c => c.s === card.s && strength(c,trump) > strength(card,trump));
      let score, reason;
      if (!trick.length) {
        score = (master ? 25 : 0) + (card.s !== trump ? 5 : 0) - points(card,trump) * .3;
        reason = master ? 'Er is geen hogere kaart van deze kleur meer buiten je hand. De coach ziet hierin een kans om de slag te winnen en daarna opnieuw uit te komen.' : 'Begin voorzichtig met een goedkope kaart en bewaar je puntenkaarten. Zonder zekere winnaar blijft dit een afweging.';
        if (card.s === trump && master && hand.filter(c => c.s === trump).length >= 3 && outstanding.some(c => c.s === trump)) { score += 15; reason = 'Je hebt minstens drie troeven en niemand anders heeft een hogere troef dan deze. Trek troef om later je andere puntenkaarten beter te beschermen.'; }
      } else if (partner) {
        const safe = trick.length === 3 || (current.card.s === trump && !outstanding.some(c => c.s === trump && strength(c,trump) > strength(current.card,trump)));
        score = (!wins ? 12 : 0) + (safe ? points(card,trump) : -points(card,trump)) - (card.s === trump ? 8 : 0);
        reason = safe ? 'Je maat heeft de slag zeker. Geef punten mee en bewaar waar mogelijk je troef voor een volgende slag.' : 'Je maat ligt nu voor, maar er komt nog iemand na je. Bewaar kostbare kaarten zolang de slag niet zeker is.';
      } else if (wins) {
        score = 30 - strength(card,trump) - points(card,trump)*.15;
        reason = trick.length === 3 ? 'Pak de slag met zo weinig mogelijk kracht. Zo houd je hogere kaarten over voor later.' : 'Deze kaart neemt de leiding met zo weinig mogelijk kracht. Een speler na jou kan nog hoger spelen of troeven.';
      } else { score = -points(card,trump) - strength(card,trump)*.1; reason = 'Je kunt de slag nu niet overnemen. Geef zo weinig mogelijk punten weg en bewaar sterkere kaarten.'; }
      const details = [];
      const ownTrumps = hand.filter(c => c.s === trump).sort((a,b) => strength(b,trump)-strength(a,trump));
      const otherTrumps = outstanding.filter(c => c.s === trump).sort((a,b) => strength(b,trump)-strength(a,trump));
      if (!trick.length) {
        const higher = outstanding.filter(c => c.s === card.s && strength(c,trump) > strength(card,trump));
        details.push(higher.length
          ? `${label(card)} is nog geen vrije winnaar: ${higher.map(label).join(', ')} kan deze kaart in dezelfde kleur verslaan. Een lage kaart kost weinig punten, maar kan de slag aan de tegenpartij geven.`
          : `Niemand anders heeft nog een hogere ${names[card.s]} dan ${label(card)}. Hogere kaarten die je zelf hebt, vormen geen gevaar: je speelt maar één kaart per slag.`);
        details.push(`Je hebt ${ownTrumps.length} troeven${ownTrumps.length ? `: ${ownTrumps.map(label).join(', ')}` : ''}. ${otherTrumps.length ? `Nog niet gespeeld en niet in jouw hand: ${otherTrumps.map(label).join(', ')}. Die kunnen bij je maat of bij een tegenstander zitten; de coach weet niet bij wie.` : 'Alle troeven buiten jouw hand zijn al gespeeld.'}`);
        if (ownTrumps.length && otherTrumps.length) {
          const threats = otherTrumps.filter(c => strength(c,trump) > strength(ownTrumps[0],trump));
          details.push(threats.length
            ? `Veel troeven betekent niet automatisch dat je de hoogste hebt. ${threats.map(label).join(', ')} kan zelfs jouw hoogste troef ${label(ownTrumps[0])} verslaan. Open Rangorde links voor de volgorde van troef en niet-troef.`
            : `Jouw ${label(ownTrumps[0])} is de hoogste troef die nog in het spel zit. Troef trekken betekent troef uitkomen: iedereen die troef heeft moet die bijspelen. Zo haal je troeven weg, ook bij je maat.`);
        }
        if (card.s !== trump) {
          details.push(otherTrumps.length
            ? 'Wie deze kleur nog heeft, moet kleur bekennen en mag dus niet troeven. Wie deze kleur niet meer heeft, kan de slag met troef pakken. Een hoge kaart in een gewone kleur is daarom geen zekere slag.'
            : 'Er zit geen troef meer bij de andere spelers: zij kunnen deze kaart dus niet aftroeven.');
          details.push(master
            ? 'De coach geeft hier voorrang aan een kaart die binnen deze kleur niet te verslaan is, terwijl je troeven bewaart om later slagen over te nemen. Dat is een eenvoudige vuistregel, geen garantie dat wachten met troef het beste plan is.'
            : 'De coach probeert hier weinig punten te riskeren en bewaart je sterkere kaarten voor later. Dit geeft nog geen zekerheid over wie de slag wint.');
        }
      } else {
        const pot = trick.reduce((sum,p) => sum+points(p.card,trump),0);
        details.push(`Er liggen ${pot} kaartpunten op tafel, zonder eventuele roem. ${label(card)} voegt ${points(card,trump)} punten toe. ${trick.length === 3 ? 'Je speelt als laatste: na jouw kaart staat de winnaar vast.' : `Na jou ${3-trick.length === 1 ? 'speelt nog 1 speler' : `spelen nog ${3-trick.length} spelers`}; de huidige leider hoeft dus niet de winnaar te worden.`}`);
        if (partner) details.push(wins
          ? 'Met deze kaart neem je de leiding over van je maat. Jullie spelen samen: je maat laten winnen is ook winst voor jullie team, als de spelregels die keuze toelaten.'
          : 'Je maat ligt voor. Punten meegeven betekent dat je een puntenkaart bijspeelt in de hoop dat jullie team die punten binnenhaalt.');
        else details.push(wins
          ? `Je gaat over ${label(current.card)} heen${card.s === trump && current.card.s !== trump ? ': troef verslaat elke kaart van een gewone kleur' : ' met een hogere kaart van dezelfde kleur'}. De coach spaart bij voorkeur sterkere winnaars voor latere slagen.`
          : `${label(current.card)} blijft boven jouw kaart liggen. Als de tegenpartij deze slag wint, krijgt zij ook de punten van jouw kaart.`);
      }
      return { card, score, reason, details };
    }).sort((a,b) => b.score-a.score || id(a.card).localeCompare(id(b.card)));
    if (candidates.length === 1) {
      candidates[0].reason = 'Dit is je enige toegestane kaart. De spelregel bepaalt hier je keuze, niet de tactiek.';
      candidates[0].details = [obligation(hand,trick,player,trump,variant), ...candidates[0].details.slice(0,1)];
    }
    return { best: candidates[0], candidates, rule: obligation(hand,trick,player,trump,variant) };
  }
  function adviseTrump(hand) {
    const candidates = suits.map(suit => {
      const cards = hand.filter(c => c.s === suit).sort((a,b) => strength(b,suit)-strength(a,suit));
      const has = rank => cards.some(c => c.r === rank);
      const aces = hand.filter(c => c.s !== suit && c.r === 'A');
      // Simple hand evaluation: length, top trumps, then outside winners.
      const score = cards.length * 5 + (has('B') ? 12 : 0) + (has('9') ? 8 : 0)
        + (has('A') ? 4 : 0) + (has('10') ? 2 : 0) + aces.length * 3;
      const reasons = [`${cards.length} troeven${cards.length ? ` (${cards.map(label).join(', ')})` : ''}`];
      if (has('B')) reasons.push('de boer is de hoogste troef en kan niet worden overtroefd');
      if (has('9')) reasons.push(has('B') ? 'met de negen erbij heb je de twee hoogste troeven' : 'de negen is sterk, maar de troefboer kan hem verslaan');
      if (!has('B') && !has('9')) reasons.push('je mist de boer en negen, dus anderen hebben de twee hoogste troeven');
      if (aces.length) reasons.push(`${aces.map(label).join(', ')} ${aces.length === 1 ? 'kan' : 'kunnen'} buiten troef ook slagen opleveren, zolang niemand aftroeft`);
      return { suit, score, reason: reasons.join('; ') + '.' };
    }).sort((a,b) => b.score-a.score || suits.indexOf(a.suit)-suits.indexOf(b.suit));
    const tied = candidates.filter(c => c.score === candidates[0].score);
    return { best: candidates[0], candidates, note: tied.length > 1
      ? `${tied.map(c => names[c.suit]).join(' en ')} komen even sterk uit deze eenvoudige afweging. Je kunt elk van die kleuren kiezen.`
      : 'De coach weegt vooral het aantal troeven, de boer en negen en azen in andere kleuren. Dit is een inschatting op basis van jouw hand, geen garantie op winst.' };
  }
  function deal(random = Math.random) {
    const cards = deck();
    for (let i=cards.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [cards[i],cards[j]]=[cards[j],cards[i]]; }
    return [0,1,2,3].map(p => cards.slice(p*8,p*8+8));
  }
  root.Klaver = { suits,symbols,names,ranks,id,label,deck,strength,points,winner,legal,obligation,roem,settle,advise,adviseTrump,deal };
})(globalThis);
