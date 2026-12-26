(() => {
  const viewport = document.querySelector('.display-viewport');
  const stage = document.querySelector('.display-stage');
  const clockEl = document.getElementById('liveClock');
  const dateEl = document.getElementById('liveDate');
  const callingListEl = document.getElementById('calling-list');
  const waitingListEl = document.getElementById('waiting-list');
  const calledCountEl = document.getElementById('called-count');
  const waitingCountEl = document.getElementById('waiting-count');
  const staleEl = document.getElementById('stale-indicator');

  const CALLED_PAGE_SIZE = 8;
  const WAITING_PAGE_SIZE = 20;
  const PAGE_ROTATE_MS = 6000;

  let lastValidData = null;
  let calledPage = 0;
  let waitingPage = 0;
  let initialized = false;
  let failureCount = 0;
  let retryTimer = null;

  const seenCalledKeys = new Set();
  const recentlyAnnounced = new Map();

  function fitDisplay() {
    if (!viewport || !stage) return;
    const scale = Math.min(viewport.clientWidth / 1600, viewport.clientHeight / 900);
    stage.style.setProperty('--display-scale', String(scale));
  }

  new ResizeObserver(fitDisplay).observe(viewport);
  fitDisplay();

  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    hour12: true,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  });

  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  function updateClock() {
    const now = new Date();
    clockEl.textContent = timeFormatter.format(now);
    dateEl.textContent = dateFormatter.format(now).toUpperCase();
  }

  function extractFirstName(nameOrMasked) {
    if (!nameOrMasked || typeof nameOrMasked !== 'string') return '';
    return nameOrMasked.trim().split(/\s+/)[0] || '';
  }

  function makeCallKey(item) {
    return `${item.display_name || ''}|${item.service || ''}|${item.called_time || ''}`;
  }

  function pickPreferredVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find(v => v.localService && /^en-US$/i.test(v.lang)) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-us')) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en')) ||
      voices[0] ||
      null
    );
  }

  const fullscreen = document.getElementById('fullscreen');
  function syncFullscreen() {
    fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  }
  document.addEventListener('fullscreenchange', syncFullscreen);
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreen.textContent = 'Use browser fullscreen';
      setTimeout(syncFullscreen, 4000);
    }
  });

  const soundButton = document.querySelector('.sound-test');
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) {
    soundButton.textContent = 'Voice unavailable';
    soundButton.disabled = true;
  } else {
    synth.getVoices();
    soundButton.onclick = () => announce('Guest announcements are on.');
  }

  function announce(text) {
    if (soundButton.disabled) return;
    function failed(reason) {
      soundButton.textContent = 'Sound issue - Retry';
      soundButton.title = reason;
      console.warn('TV speech failed:', reason);
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const preferred = pickPreferredVoice();
      if (preferred) utterance.voice = preferred;
      utterance.lang = preferred?.lang || 'en-US';
      utterance.rate = 0.92;
      utterance.onstart = () => {
        soundButton.textContent = 'Speaking...';
        soundButton.title = '';
      };
      utterance.onend = () => { soundButton.textContent = 'Sound on - Test'; };
      utterance.onerror = event => failed(event.error);
      if (synth.paused) synth.resume();
      // Queue consecutive calls so the next name never cuts off the previous one.
      synth.speak(utterance);
    } catch (error) {
      failed(error.message);
    }
  }

  function speakFirstName(firstName, stylist = '') {
    if (!firstName) return;
    const key = firstName.toLowerCase() + '|' + stylist;
    if (recentlyAnnounced.has(key)) return;
    recentlyAnnounced.set(key, true);
    setTimeout(() => recentlyAnnounced.delete(key), 5000);
    announce(firstName + ', please proceed.');
  }

  function createWaveformSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'waveform');
    svg.setAttribute('viewBox', '0 0 40 36');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');

    const bars = [
      { x: 2, y: 12, h: 12 },
      { x: 10, y: 6, h: 24 },
      { x: 18, y: 2, h: 32 },
      { x: 26, y: 8, h: 20 },
      { x: 34, y: 13, h: 10 }
    ];
    bars.forEach((b) => {
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(b.x));
      rect.setAttribute('y', String(b.y));
      rect.setAttribute('width', '4');
      rect.setAttribute('height', String(b.h));
      rect.setAttribute('rx', '2');
      svg.appendChild(rect);
    });
    return svg;
  }

  function buildCallingCard(item, absoluteIndex, slotIndex) {
    const card = document.createElement('div');
    card.className = 'calling-card';

    const badge = document.createElement('div');
    badge.className = 'calling-badge';
    badge.textContent = `#${absoluteIndex + 1}`;

    const info = document.createElement('div');
    info.className = 'calling-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'calling-name';
    nameEl.textContent = item.display_name || '';
    info.appendChild(nameEl);

    if (item.service) {
      const serviceEl = document.createElement('div');
      serviceEl.className = 'calling-service';
      serviceEl.textContent = item.service;
      info.appendChild(serviceEl);
    }

    const wave = createWaveformSvg();

    const script = document.createElement('div');
    script.className = 'calling-script';
    if (slotIndex === 0) {
      script.textContent = 'Your Turn!';
    } else {
      script.appendChild(document.createTextNode('Please'));
      script.appendChild(document.createElement('br'));
      script.appendChild(document.createTextNode('Proceed'));
    }

    card.appendChild(badge);
    card.appendChild(info);
    card.appendChild(wave);
    card.appendChild(script);
    return card;
  }

  function buildWaitingRow(item, displayNumber) {
    const row = document.createElement('div');
    row.className = 'waiting-row';

    const badge = document.createElement('div');
    badge.className = 'waiting-badge';
    badge.textContent = `#${displayNumber}`;

    const nameEl = document.createElement('div');
    nameEl.className = 'waiting-name';
    nameEl.textContent = item.display_name || '';

    const serviceEl = document.createElement('div');
    serviceEl.className = 'waiting-service';
    serviceEl.textContent = item.service || '';

    row.appendChild(badge);
    row.appendChild(nameEl);
    row.appendChild(serviceEl);
    return row;
  }

  function renderCurrentPage() {
    if (!lastValidData) return;

    const called = Array.isArray(lastValidData.called) ? lastValidData.called : [];
    const waiting = Array.isArray(lastValidData.waiting) ? lastValidData.waiting : [];

    calledCountEl.textContent = `${called.length} CALLED`;
    waitingCountEl.textContent = `${waiting.length} WAITING`;

    const calledPages = Math.max(1, Math.ceil(called.length / CALLED_PAGE_SIZE));
    if (calledPage >= calledPages) calledPage = 0;

    const waitingPages = Math.max(1, Math.ceil(waiting.length / WAITING_PAGE_SIZE));
    if (waitingPage >= waitingPages) waitingPage = 0;

    // Keep row sizes stable when rotating through overflow pages.
    const calls = Math.ceil(Math.min(called.length, CALLED_PAGE_SIZE) / 2);
    const rows = Math.max(1, Math.ceil(Math.min(waiting.length, WAITING_PAGE_SIZE) / 2));
    const callHeight = [60, 106, 156, 186, 202][calls];
    const gap = rows > 7 ? 2 : 6;
    const rowHeight = Math.min(104, Math.floor((480 - callHeight - gap * (rows - 1)) / rows));
    callingListEl.style.height = callHeight + 'px';
    callingListEl.style.gridTemplateRows = 'repeat(' + (calls || 1) + ', 1fr)';
    callingListEl.style.fontSize = [24, 42, 34, 29, 26][calls] + 'px';
    callingListEl.classList.toggle('compact', calls >= 3);
    waitingListEl.style.gridAutoRows = rowHeight + 'px';
    waitingListEl.style.rowGap = gap + 'px';
    waitingListEl.style.fontSize = Math.min(40, Math.floor(rowHeight * 0.79)) + 'px';

    callingListEl.textContent = '';
    if (called.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-slot-message';
      empty.textContent = 'Ready to Serve You';
      callingListEl.appendChild(empty);
    } else {
      const start = calledPage * CALLED_PAGE_SIZE;
      const slice = called.slice(start, start + CALLED_PAGE_SIZE);
      slice.forEach((item, slotIdx) => {
        callingListEl.appendChild(buildCallingCard(item, start + slotIdx, slotIdx));
      });
    }


    waitingListEl.textContent = '';
    if (waiting.length === 0) {
      const emptyWait = document.createElement('div');
      emptyWait.className = 'empty-wait-message';
      emptyWait.textContent = 'Walk-in waitlist is currently clear.';
      waitingListEl.appendChild(emptyWait);
    } else {
      const start = waitingPage * WAITING_PAGE_SIZE;
      const slice = waiting.slice(start, start + WAITING_PAGE_SIZE);
      slice.forEach((item, idx) => {
        const ticketNum = called.length + start + idx + 1;
        waitingListEl.appendChild(buildWaitingRow(item, ticketNum));
      });
    }
  }

  function applyQueueData(data) {
    const called = Array.isArray(data.called) ? data.called : [];

    // Detect newly called guests
    let hasNewCall = false;
    const nextKeys = new Set();
    called.forEach((item) => {
      const key = makeCallKey(item);
      nextKeys.add(key);
      if (initialized && !seenCalledKeys.has(key)) {
        hasNewCall = true;
        speakFirstName(item.first_name || extractFirstName(item.display_name), item.stylist || '');
      }
    });
    seenCalledKeys.clear();
    nextKeys.forEach((k) => seenCalledKeys.add(k));
    initialized = true;

    lastValidData = data;
    if (hasNewCall) {
      calledPage = 0;
    }

    failureCount = 0;
    staleEl.hidden = true;
    renderCurrentPage();
  }

  async function refreshDisplay() {
    try {
      const res = await fetch('/api/display', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) return location.replace('/login');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      applyQueueData(data);
    } catch (_) {
      failureCount += 1;
      if (failureCount >= 3) {
        staleEl.hidden = false;
      }
      if (retryTimer) clearTimeout(retryTimer);
      const backoffMs = Math.min(15000, 2000 * Math.pow(2, Math.min(failureCount - 1, 3)));
      retryTimer = setTimeout(refreshDisplay, backoffMs);
    }
  }

  function connectEvents() {
    const evtSource = new EventSource('/api/events');
    evtSource.onopen = () => {
      failureCount = 0;
      staleEl.hidden = true;
    };
    evtSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'customer_called' && payload.called) {
          calledPage = 0;
          const spokenName = payload.called.first_name || extractFirstName(payload.called.display_name);
          speakFirstName(spokenName, payload.called.stylist || '');
        }
      } catch (_) {}
      refreshDisplay();
    };
    evtSource.onerror = () => {
      // Keep existing display intact; EventSource reconnects automatically
    };
  }

  // Rotate overflow pages cleanly every 6 seconds without touching poll timers
  setInterval(() => {
    if (!lastValidData) return;
    const called = Array.isArray(lastValidData.called) ? lastValidData.called : [];
    const waiting = Array.isArray(lastValidData.waiting) ? lastValidData.waiting : [];
    let changed = false;

    const calledPages = Math.ceil(called.length / CALLED_PAGE_SIZE);
    if (calledPages > 1) {
      calledPage = (calledPage + 1) % calledPages;
      changed = true;
    }

    const waitingPages = Math.ceil(waiting.length / WAITING_PAGE_SIZE);
    if (waitingPages > 1) {
      waitingPage = (waitingPage + 1) % waitingPages;
      changed = true;
    }

    if (changed) renderCurrentPage();
  }, PAGE_ROTATE_MS);

  updateClock();
  setInterval(updateClock, 1000);
  refreshDisplay();
  connectEvents();
  setInterval(refreshDisplay, 15000);
})();
