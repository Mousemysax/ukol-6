const gamesList = document.querySelector('#games-list');
const notice = document.querySelector('#notice');
const gameDialog = document.querySelector('#game-dialog');
const availabilityDialog = document.querySelector('#availability-dialog');
const reservationDialog = document.querySelector('#reservation-dialog');
const gameForm = document.querySelector('#game-form');
const availabilityForm = document.querySelector('#availability-form');
const reservationForm = document.querySelector('#reservation-form');
let games = [];
let activeGameId = null;
let activePlayerId = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function dateLabel(date, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat('cs-CZ', options).format(new Date(`${date}T12:00:00`));
}

function prettyDate(date) {
  return date ? dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Termín zatím nebyl vybrán';
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Požadavek se nepodařilo dokončit.');
  return data;
}

function showNotice(message, type = 'success') {
  notice.textContent = message;
  notice.className = `notice ${type}`;
  notice.hidden = false;
  window.setTimeout(() => { notice.hidden = true; }, 5000);
}

function statusText(game) {
  if (game.status === 'confirmed') return 'Datum potvrzeno';
  if (game.status === 'selected') return 'Čeká na potvrzení';
  return 'Sbíráme dostupnost';
}

function renderPlayer(game, player) {
  const answered = Boolean(player.submitted);
  const count = player.availableDates.length;
  const details = answered
    ? count ? `${count} ${count === 1 ? 'termín' : count < 5 ? 'termíny' : 'termínů'} volných` : 'Nemůže v žádném termínu'
    : 'Čeká na odpověď';
  const initials = player.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('cs-CZ');
  return `<div class="player-row">
    <span class="avatar ${answered ? 'answered' : ''}">${escapeHtml(initials)}</span>
    <div class="player-info"><strong>${escapeHtml(player.name)}</strong><span>${escapeHtml(details)}</span></div>
    <span class="player-state ${answered ? 'done' : ''}" aria-label="${answered ? 'Dostupnost odeslána' : 'Čeká na odpověď'}">${answered ? '✓' : '·'}</span>
    <button class="text-button" type="button" data-action="availability" data-game="${game.id}" data-player="${player.id}">${answered ? 'Upravit' : 'Vyplnit'}</button>
  </div>`;
}

function renderGame(game, index) {
  const submittedCount = game.players.filter(player => player.submitted).length;
  const selection = game.selectedDate ? `<div class="selected-date ${game.status === 'confirmed' ? 'confirmed' : ''}"><div><span>${game.status === 'confirmed' ? 'POTVRZENÝ TERMÍN' : 'NEJLEPŠÍ TERMÍN'}</span><strong>${escapeHtml(prettyDate(game.selectedDate))}</strong></div></div>` : '';
  const reservationLabel = game.reservation.status === 'reserved'
    ? `<span class="reservation-state reserved">✓ Klubovna zamluvena${game.reservation.reservedBy ? ` · ${escapeHtml(game.reservation.reservedBy)}` : ''}</span>`
    : game.reservation.status === 'failed'
      ? '<span class="reservation-state failed">! Rezervaci se nepodařilo zajistit</span>'
      : '';
  const openCount = game.players.length - submittedCount;
  const noAvailability = game.players.length > 0 && game.players.every(player => player.submitted) && game.players.every(player => player.availableDates.length === 0);
  const actions = game.status === 'collecting'
    ? `<button class="primary-button compact" type="button" data-action="select-date" data-game="${game.id}" ${openCount > 0 || noAvailability ? 'disabled' : ''}>Vybrat nejlepší datum <span aria-hidden="true">→</span></button>`
    : game.status === 'selected'
      ? `<button class="primary-button compact" type="button" data-action="confirm-date" data-game="${game.id}">Potvrdit datum <span aria-hidden="true">→</span></button>`
      : `<button class="${game.reservation.status === 'reserved' ? 'secondary-button compact' : 'primary-button compact'}" type="button" data-action="reservation" data-game="${game.id}">${game.reservation.status === 'reserved' ? 'Upravit rezervaci' : 'Zaznamenat rezervaci'} <span aria-hidden="true">→</span></button>`;
  const disabledHint = game.status === 'collecting' && openCount > 0
    ? `<span class="waiting-hint">${openCount} ${openCount === 1 ? 'hráč ještě neodpověděl' : 'hráči ještě neodpověděli'}</span>`
    : noAvailability ? '<span class="waiting-hint">Nikdo není dostupný</span>' : '';

  return `<article class="game-card" style="--card-order:${index}">
    <div class="game-card-top"><div><div class="game-meta"><span>${escapeHtml(game.storyteller)} · VYPRAVĚČ</span></div><h2>${escapeHtml(game.title)}</h2></div><span class="status-pill ${game.status}"><i></i>${statusText(game)}</span></div>
    <div class="response-caption"><span>DOSTUPNOST HRÁČŮ</span><strong>${submittedCount}<span> / ${game.players.length}</span></strong></div>
    <div class="players-list">${game.players.map(player => renderPlayer(game, player)).join('')}</div>
    ${selection}
    <div class="game-card-bottom"><div class="card-result">${reservationLabel || `<span class="date-proposals">${game.dates.length} navržených ${game.dates.length === 1 ? 'termín' : game.dates.length < 5 ? 'termíny' : 'termínů'}</span>`}</div><div class="card-actions">${disabledHint}${actions}</div></div>
  </article>`;
}

function render() {
  if (!games.length) {
    gamesList.innerHTML = '<section class="empty-state"><h2>Zatím tu nejsou žádné hry</h2><p>Vytvořte hru tlačítkem Naplánovat hru.</p></section>';
    return;
  }
  gamesList.innerHTML = games.map(renderGame).join('');
}

async function loadGames() {
  try {
    games = await api('/api/games');
    render();
  } catch (error) {
    showNotice(error.message, 'error');
  }
}

function upcomingWeekendDates() {
  const dates = [];
  const current = new Date();
  for (let offset = 1; dates.length < 12 && offset <= 50; offset += 1) {
    const date = new Date(current.getFullYear(), current.getMonth(), current.getDate() + offset);
    if (date.getDay() === 6 || date.getDay() === 0) {
      const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      dates.push(localDate);
    }
  }
  return dates;
}

function dateChoices(dates, selected = []) {
  return dates.map(date => {
    const checked = selected.includes(date);
    return `<label class="date-choice ${checked ? 'is-selected' : ''}"><input type="checkbox" value="${date}" ${checked ? 'checked' : ''}><span class="date-weekday">${escapeHtml(dateLabel(date, { weekday: 'short' }))}</span><strong>${escapeHtml(dateLabel(date, { day: 'numeric', month: 'short' }))}</strong><span class="check-mark">✓</span></label>`;
  }).join('');
}

function bindDateChoiceStyles(container) {
  container.addEventListener('change', event => {
    if (event.target.matches('input[type="checkbox"]')) event.target.closest('.date-choice').classList.toggle('is-selected', event.target.checked);
  });
}

function openGameDialog() {
  const picker = document.querySelector('#date-picker');
  picker.innerHTML = dateChoices(upcomingWeekendDates());
  gameDialog.showModal();
}

function openAvailability(game, player) {
  activeGameId = game.id;
  activePlayerId = player.id;
  document.querySelector('#availability-title').textContent = `${player.name}: dostupnost`;
  const picker = document.querySelector('#availability-dates');
  picker.innerHTML = dateChoices(game.dates, player.availableDates);
  availabilityDialog.showModal();
}

document.querySelector('#new-game-button').addEventListener('click', openGameDialog);
document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
[document.querySelector('#date-picker'), document.querySelector('#availability-dates')].forEach(bindDateChoiceStyles);

gameForm.addEventListener('submit', async event => {
  event.preventDefault();
  const dates = [...document.querySelectorAll('#date-picker input:checked')].map(input => input.value);
  if (!dates.length) {
    showNotice('Vyberte alespoň jeden navržený termín.', 'error');
    return;
  }
  const form = new FormData(gameForm);
  try {
    const game = await api('/api/games', {
      method: 'POST',
      body: JSON.stringify({
        title: form.get('title'),
        storyteller: form.get('storyteller'),
        players: String(form.get('players')).split(','),
        dates
      })
    });
    games.unshift(game);
    render();
    gameDialog.close();
    gameForm.reset();
    showNotice('Hra je založená. Hráči mohou vyplnit svou dostupnost.');
  } catch (error) {
    showNotice(error.message, 'error');
  }
});

availabilityForm.addEventListener('submit', async event => {
  event.preventDefault();
  const dates = [...document.querySelectorAll('#availability-dates input:checked')].map(input => input.value);
  try {
    await api(`/api/games/${activeGameId}/availability/${activePlayerId}`, { method: 'PUT', body: JSON.stringify({ dates }) });
    await loadGames();
    availabilityDialog.close();
    showNotice(dates.length ? 'Dostupnost hráče byla uložena.' : 'Uložili jste, že hráč nemůže v žádném termínu.');
  } catch (error) {
    showNotice(error.message, 'error');
  }
});

gamesList.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const game = games.find(item => item.id === button.dataset.game);
  if (!game) return;

  if (button.dataset.action === 'availability') {
    const player = game.players.find(item => item.id === button.dataset.player);
    if (player) openAvailability(game, player);
    return;
  }
  if (button.dataset.action === 'reservation') {
    activeGameId = game.id;
    document.querySelector('#reserved-by').value = game.reservation.reservedBy || '';
    const currentStatus = game.reservation.status === 'failed' ? 'failed' : 'reserved';
    document.querySelector(`input[name="reservation-status"][value="${currentStatus}"]`).checked = true;
    reservationDialog.showModal();
    return;
  }

  button.disabled = true;
  try {
    if (button.dataset.action === 'select-date') {
      const result = await api(`/api/games/${game.id}/select-date`, { method: 'POST', body: '{}' });
      await loadGames();
      if (result.unanimous) showNotice(`Všichni mohou ${prettyDate(result.game.selectedDate)}. Datum čeká na potvrzení vypravěče.`);
      else showNotice(`Nejvíce hráčů může ${prettyDate(result.game.selectedDate)} (${result.count} z ${game.players.length}).`, 'warning');
    } else {
      await api(`/api/games/${game.id}/confirm-date`, { method: 'POST', body: '{}' });
      await loadGames();
      showNotice('Datum hry je potvrzené. Je čas zajistit klubovnu.');
    }
  } catch (error) {
    showNotice(error.message, 'error');
  } finally {
    button.disabled = false;
  }
});

reservationForm.addEventListener('submit', async event => {
  event.preventDefault();
  const status = new FormData(reservationForm).get('reservation-status');
  try {
    await api(`/api/games/${activeGameId}/reservation`, {
      method: 'POST',
      body: JSON.stringify({ status, reservedBy: document.querySelector('#reserved-by').value })
    });
    await loadGames();
    reservationDialog.close();
    showNotice(status === 'reserved' ? 'Rezervace klubovny byla zaznamenána.' : 'Neúspěšná rezervace byla zaznamenána.', status === 'reserved' ? 'success' : 'warning');
  } catch (error) {
    showNotice(error.message, 'error');
  }
});

loadGames();
