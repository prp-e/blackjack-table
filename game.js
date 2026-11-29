'use strict';

const get = id => document.getElementById(id);
const names = ['You', 'Avery', 'Jordan', 'Morgan'];
const ranks = 'A234567890JQK';
const suits = { C: '♣', D: '♦', H: '♥', S: '♠' };
const suitNames = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
const rankNames = { A: 'Ace', 0: '10', J: 'Jack', Q: 'Queen', K: 'King' };
const tableBetLimit = 1000;
const startingBalance = tableBetLimit;
const betPresets = [
  ['bet-five', 5], ['bet-ten', 10], ['bet-twentyfive', 25]
];
let balance = startingBalance;
let deck, dealer, players, handIndex, phase, activeSeat, reveal, stage, hint;

function value(card) {
  return card[0] === 'A' ? 1 : Number(card[0]) || 10;
}

function score(cards) {
  const low = cards.reduce((sum, card) => sum + value(card), 0);
  const soft = low + 10 <= 21 && cards.some(card => card[0] === 'A');
  return { total: low + (soft ? 10 : 0), soft };
}

function blackjack(hand) {
  return !hand.split && hand.cards.length === 2 && score(hand.cards).total === 21;
}

function totalLabel(hand) {
  const { total, soft } = score(hand.cards);
  if (total > 21) return 'Bust with ' + total;
  return blackjack(hand) ? 'Blackjack' : (soft ? 'Soft ' : '') + total;
}

function settle(hand, house) {
  const player = score(hand.cards).total;
  const bank = score(house.cards).total;
  if (player > 21) return { net: -hand.bet, reason: 'Bust' };
  if (blackjack(hand) && blackjack(house)) return { net: 0, reason: 'Both have blackjack' };
  if (blackjack(house)) return { net: -hand.bet, reason: 'Dealer blackjack' };
  if (blackjack(hand)) return { net: hand.bet * 1.5, reason: 'Blackjack pays 3:2' };
  if (bank > 21) return { net: hand.bet, reason: 'Dealer busted' };
  if (player === bank) return { net: 0, reason: 'Same total' };
  return player > bank
    ? { net: hand.bet, reason: 'Beat the dealer' }
    : { net: -hand.bet, reason: 'Dealer had the higher total' };
}

function shuffledDeck() {
  const cards = [...ranks].flatMap(rank => Object.keys(suits).map(suit => rank + suit));
  for (let index = cards.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return cards;
}

const hand = (bet = 0) => ({ cards: [], bet, split: false, result: null });
const current = () => players[0][handIndex];
const chips = amount => amount.toLocaleString('en', { maximumFractionDigits: 1 }) + (amount === 1 ? ' chip' : ' chips');
const resultLabel = net => net > 0 ? 'Won ' + chips(net) : net < 0 ? 'Lost ' + chips(-net) : 'Push · 0 chips';
const wait = ms => new Promise(resolve =>
  setTimeout(resolve, globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms)
);

function cardImage(card) {
  if (!card) return '<span class="empty-card" aria-hidden="true"></span>';
  const [rank, suit] = card;
  const label = card === 'back' ? 'Face-down card' : (rankNames[rank] || rank) + ' of ' + suitNames[suit];
  const fallback = card === 'back' ? '◆' : (rank === '0' ? '10' : rank) + suits[suit];
  const asset = card + '.svg';
  return '<span class="card ' + ('DH'.includes(suit) ? 'red' : '') + '"><span aria-hidden="true">' + fallback +
    '</span><img src="cards/' + asset + '" alt="' + label + '"></span>';
}

function displayHand(entry, hidden, number = '', active = false) {
  const cards = entry.cards.map((card, index) => hidden && index === 1 ? 'back' : card);
  const total = hidden ? 'Showing ' + score(entry.cards.slice(0, 1)).total : totalLabel(entry);
  const status = entry.cards.length ? total : 'Awaiting deal';
  const bet = entry.bet ? ' · ' + chips(entry.bet) + ' bet' : '';
  const result = entry.result ? '<p><strong>' + resultLabel(entry.result.net) + '</strong></p>' : '';
  const state = active ? ' hand-active' : '';
  const turn = active ? ' <span class="turn-marker">Playing</span>' : '';
  return '<div class="hand' + state + '"><div class="cards">' + (cards.length ? cards.map(cardImage).join('') : cardImage() + cardImage()) +
    '</div><p>' + number + status + bet + turn + '</p>' + result + '</div>';
}

function render() {
  get('balance').textContent = chips(balance);
  get('stage').textContent = stage;
  get('hint').textContent = hint;
  get('dealer').classList.toggle('active', activeSeat === 4);
  const dealerTurn = activeSeat === 4 ? ' <span class="turn-marker">Playing</span>' : '';
  get('dealer').innerHTML = '<h3>Dealer' + dealerTurn + '</h3>' + displayHand(dealer, dealer.cards.length > 0 && !reveal);
  const ownHands = players[0];
  const ownSeat = get('your-seat');
  ownSeat.hidden = phase === 'bet';
  ownSeat.innerHTML = '<h3>Your hand</h3>' + ownHands.map((entry, index) =>
    displayHand(entry, false, ownHands.length > 1 ? 'Hand ' + (index + 1) + ' · ' : '',
      phase === 'play' && handIndex === index)
  ).join('');
  get('players').innerHTML = players.slice(1).map(([entry], index) => {
    const active = activeSeat === index + 1;
    const title = names[index + 1] + (active ? ' <span class="turn-marker">Playing</span>' : '');
    return '<section class="seat' + (active ? ' active' : '') + '"><h3>' +
      title + '</h3>' + displayHand(entry, false) + '</section>';
  }).join('');
  get('betting').hidden = phase !== 'bet';
  get('actions').hidden = phase !== 'play';
  get('next').hidden = phase !== 'result';
  get('next').textContent = balance < 1 ? 'Restart with ' + chips(startingBalance) : 'Next round';
  if (phase === 'play') {
    const { cards, bet } = current();
    const canAddBet = cards.length === 2 && balance >= bet;
    get('double').disabled = !canAddBet;
    get('split').disabled = !canAddBet || players[0].length > 1 || value(cards[0]) !== value(cards[1]);
  }
}

function updateBetPresets() {
  const selected = Number(get('bet').value);
  for (const [id, amount] of betPresets) {
    const button = get(id);
    button.disabled = amount > balance;
    button.setAttribute('aria-pressed', String(selected === amount));
  }
}

function availableBetLimit() {
  return Math.min(tableBetLimit, Math.floor(balance));
}

function resetRound() {
  phase = 'bet';
  activeSeat = -1;
  reveal = false;
  dealer = hand();
  players = names.map(() => [hand()]);
  handIndex = 0;
  stage = 'Place your bet';
  hint = 'Choose your wager to take the first seat. All four players face the same dealer.';
  const limit = availableBetLimit();
  get('bet').max = limit;
  get('bet').value = Math.min(Number(get('bet').value) || 10, limit);
  const tableLimitNote = limit < tableBetLimit ? ' · Table limit ' + chips(tableBetLimit) : '';
  get('bet-limit').textContent = 'Min 1 chip · Max ' + chips(limit) + tableLimitNote;
  updateBetPresets();
  render();
}

function coach() {
  const label = totalLabel(current()).toLowerCase();
  stage = players[0].length === 2 ? 'Play hand ' + (handIndex + 1) + ' of 2' : 'Your turn';
  hint = 'You have ' + label + '. The dealer shows ' + score(dealer.cards.slice(0, 1)).total +
    '. Hit to draw a card or stand to keep your total.';
  if (current().cards.length === 2 && balance >= current().bet) {
    hint += ' Double down to match your bet and draw exactly one card.';
    if (players[0].length === 1 && value(current().cards[0]) === value(current().cards[1])) {
      hint += ' You can also split this pair into two hands.';
    }
  }
  render();
}

function finishRound() {
  phase = 'result';
  activeSeat = -1;
  reveal = true;
  for (const seat of players) {
    for (const entry of seat) entry.result = settle(entry, dealer);
  }
  const net = players[0].reduce((sum, entry) => sum + entry.result.net, 0);
  balance += players[0].reduce((sum, entry) => sum + entry.bet + entry.result.net, 0);
  stage = net === 0 && players[0].length > 1 ? 'Broke even · 0 chips' : resultLabel(net);
  const outcomes = players[0].map((entry, index) =>
    (players[0].length > 1 ? 'Hand ' + (index + 1) + ' · ' + resultLabel(entry.result.net) + '. ' : '') +
    entry.result.reason + '.');
  const dealerTotal = score(dealer.cards).total;
  const dealerSummary = blackjack(dealer) ? 'The dealer has blackjack.' :
    dealerTotal > 21 ? 'The dealer went over 21 with ' + dealerTotal + '.' :
      'The dealer finished with ' + totalLabel(dealer).toLowerCase() + '.';
  hint = dealerSummary + ' ' + outcomes.join(' ');
  render();
  get('next').focus();
}

async function playTable() {
  phase = 'table';
  for (let index = 1; index < players.length; index++) {
    const entry = players[index][0];
    activeSeat = index;
    stage = names[index] + '’s turn';
    hint = 'Players finish one at a time. ' + names[index] + ' hits below 17 and stands on 17 or higher.';
    render();
    await wait(450);
    while (score(entry.cards).total < 17) {
      entry.cards.push(deck.pop());
      render();
      await wait(380);
    }
  }
  activeSeat = 4;
  reveal = true;
  stage = 'Dealer’s turn';
  hint = 'The dealer reveals the hole card, draws on 16 or less, and stands on all 17s. If all hands have busted or have blackjack, the dealer skips the draw.';
  render();
  await wait(600);
  if (players.flat().some(entry => score(entry.cards).total <= 21 && !blackjack(entry))) {
    while (score(dealer.cards).total < 17) {
      dealer.cards.push(deck.pop());
      render();
      await wait(420);
    }
  }
  finishRound();
}

async function advance(note) {
  phase = 'table';
  stage = totalLabel(current());
  hint = note;
  render();
  get('stage').focus({ preventScroll: true });
  await wait(550);
  if (handIndex + 1 < players[0].length) {
    handIndex++;
    await startHand();
    return;
  }
  await playTable();
}

async function startHand() {
  if (score(current().cards).total === 21) {
    await advance(blackjack(current())
      ? 'An ace and a ten-value card make a natural blackjack. Your hand is complete.'
      : 'This split hand has 21 and pays as a regular win.');
    return;
  }
  phase = 'play';
  coach();
  get('hit').focus();
}

get('betting').addEventListener('submit', async event => {
  event.preventDefault();
  if (phase !== 'bet') return;
  const bet = Number(get('bet').value);
  if (!Number.isInteger(bet) || bet < 1 || bet > availableBetLimit()) return;
  balance -= bet;
  players[0][0].bet = bet;
  for (const seat of players.slice(1)) seat[0].bet = 10;
  deck = shuffledDeck();
  for (let pass = 0; pass < 2; pass++) {
    for (const seat of players) seat[0].cards.push(deck.pop());
    dealer.cards.push(deck.pop());
  }
  if (blackjack(dealer)) {
    phase = 'table';
    activeSeat = 4;
    stage = 'Dealer checks for blackjack';
    hint = 'The dealer shows an ace or ten-value card and checks the hole card before anyone acts.';
    render();
    await wait(650);
    finishRound();
    return;
  }
  activeSeat = 0;
  await startHand();
});

get('hit').addEventListener('click', () => {
  if (phase !== 'play') return;
  current().cards.push(deck.pop());
  const { total } = score(current().cards);
  if (total >= 21) advance(total > 21 ? 'You went over 21. This bet is lost, even if the dealer busts.' : 'You reached 21. Your hand is complete.');
  else coach();
});

get('stand').addEventListener('click', () => {
  if (phase === 'play') advance('You stood with ' + totalLabel(current()).toLowerCase() + '.');
});

get('double').addEventListener('click', () => {
  if (phase !== 'play' || get('double').disabled) return;
  balance -= current().bet;
  current().bet *= 2;
  current().cards.push(deck.pop());
  advance('You doubled your bet and drew exactly one card. Your hand is complete.');
});

get('split').addEventListener('click', () => {
  if (phase !== 'play' || get('split').disabled) return;
  const first = current();
  const second = hand(first.bet);
  balance -= first.bet;
  const aces = first.cards[0][0] === 'A';
  second.cards.push(first.cards.pop());
  first.cards.push(deck.pop());
  second.cards.push(deck.pop());
  first.split = second.split = true;
  players[0].push(second);
  if (aces) {
    handIndex = 1;
    advance('Split aces get one new card each. A 21 on either split hand pays as a regular win.');
    return;
  }
  startHand();
});

get('next').addEventListener('click', () => {
  if (balance < 1) balance = startingBalance;
  resetRound();
  get('bet').focus();
});

for (const [id, amount] of betPresets) {
  get(id).addEventListener('click', () => {
    get('bet').value = amount;
    updateBetPresets();
  });
}
get('bet').addEventListener('input', updateBetPresets);

function offerMobilePlay() {
  const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const dialog = get('phone-dialog');
  if (!desktopPointer.matches || typeof dialog.showModal !== 'function') return;

  try {
    if (sessionStorage.getItem('blackjack-mobile-invite')) return;
    sessionStorage.setItem('blackjack-mobile-invite', 'shown');
  } catch {
    // The popup still works when browser storage is unavailable.
  }

  dialog.addEventListener('close', () => get('bet').focus(), { once: true });
  dialog.showModal();
}

resetRound();
offerMobilePlay();

if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(error => {
    console.warn('Offline setup failed:', error);
  });
}
