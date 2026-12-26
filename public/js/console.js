(() => {
  const checkinForm = document.getElementById('checkinForm');
  const checkinBtn = document.getElementById('checkinBtn');
  const phoneInput = document.getElementById('phoneInput');
  const customServiceInput = document.getElementById('customServiceInput');
  const stylistSelect = document.getElementById('stylistSelect');
  const callNextBtn = document.getElementById('callNextBtn');
  const calledList = document.getElementById('calledList');
  const waitingList = document.getElementById('waitingList');
  const syncStatus = document.getElementById('syncStatus');
  const toastEl = document.getElementById('toast');

  const removeModal = document.getElementById('removeModal');
  const removeModalDesc = document.getElementById('removeModalDesc');
  const removeReasonInput = document.getElementById('removeReasonInput');
  const cancelRemoveBtn = document.getElementById('cancelRemoveBtn');
  const confirmRemoveBtn = document.getElementById('confirmRemoveBtn');

  const selectedServices = new Set();
  let pendingRemoveId = null;
  let toastTimer = null;

  const savedStylist = localStorage.getItem('pfs_stylist_station');
  if (savedStylist) {
    stylistSelect.value = savedStylist;
  }
  stylistSelect.addEventListener('change', () => {
    localStorage.setItem('pfs_stylist_station', stylistSelect.value);
  });

  function showToast(msg, isError = false) {
    toastEl.textContent = msg;
    toastEl.style.borderColor = isError ? '#ef4444' : '#f59e0b';
    toastEl.style.color = isError ? '#fecaca' : '#fde68a';
    toastEl.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.display = 'none';
    }, 4000);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function formatPhone(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 10);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  phoneInput.addEventListener('input', () => {
    phoneInput.value = formatPhone(phoneInput.value);
  });

  document.getElementById('serviceChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const svc = btn.dataset.service;
    if (selectedServices.has(svc)) {
      selectedServices.delete(svc);
      btn.setAttribute('aria-pressed', 'false');
    } else {
      selectedServices.add(svc);
      btn.setAttribute('aria-pressed', 'true');
    }
  });

  function renderQueue(data) {
    const { called = [], waiting = [], stats = {} } = data;

    document.getElementById('statWaiting').textContent = stats.waiting_count ?? waiting.length;
    document.getElementById('statCalled').textContent = stats.called_count ?? called.length;
    document.getElementById('statServed').textContent = stats.served_today ?? 0;
    document.getElementById('statRemoved').textContent = stats.removed_today ?? 0;
    document.getElementById('statAvgWait').textContent = `${stats.avg_wait_min ?? 0}m`;

    document.getElementById('calledCountBadge').textContent = called.length;
    document.getElementById('waitingCountBadge').textContent = waiting.length;
    callNextBtn.disabled = waiting.length === 0;

    if (called.length === 0) {
      calledList.innerHTML = '<div class="empty-state">No customers currently called.</div>';
    } else {
      calledList.innerHTML = called
        .map((c) => {
          const waitMin = Math.max(0, c.wait_duration_min || 0);
          const calledMin = Math.max(0, c.called_duration_min || 0);
          return `
            <div class="queue-item called">
              <div class="item-meta">
                <div>
                  <span class="pos-pill">${escapeHtml(c.stylist_name || 'Stylist')}</span>
                  <strong>${escapeHtml(c.name)}</strong>
                </div>
                <div class="sub">
                  ${escapeHtml(c.service)} • 📞 ${escapeHtml(c.phone)} • Called ${calledMin}m ago (waited ${waitMin}m)
                  ${c.notes ? `<br/>📝 ${escapeHtml(c.notes)}` : ''}
                </div>
              </div>
              <div class="item-actions">
                <button type="button" class="btn-sm btn-serve" data-action="serve" data-id="${c.id}">✓ Mark Served</button>
                <button type="button" class="btn-sm btn-remove" data-action="remove" data-id="${c.id}" data-name="${escapeHtml(c.name)}">✕ Remove</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (waiting.length === 0) {
      waitingList.innerHTML = '<div class="empty-state">Waitlist is empty.</div>';
    } else {
      waitingList.innerHTML = waiting
        .map((w) => {
          const waitMin = Math.max(0, w.wait_duration_min || 0);
          return `
            <div class="queue-item">
              <div class="item-meta">
                <div>
                  <span class="pos-pill">#${w.position}</span>
                  <strong>${escapeHtml(w.name)}</strong>
                </div>
                <div class="sub">
                  ${escapeHtml(w.service)} • 📞 ${escapeHtml(w.phone)} • Waiting ${waitMin}m
                  ${w.notes ? `<br/>📝 ${escapeHtml(w.notes)}` : ''}
                </div>
              </div>
              <div class="item-actions">
                <button type="button" class="btn-sm btn-call" data-action="call-one" data-id="${w.id}">Call Guest</button>
                <button type="button" class="btn-sm btn-remove" data-action="remove" data-id="${w.id}" data-name="${escapeHtml(w.name)}">✕ Remove</button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  async function refreshQueue() {
    try {
      const res = await fetch('/api/queue');
      if (res.status === 401 || res.status === 403) return location.replace('/login');
      if (!res.ok) return;
      const data = await res.json();
      renderQueue(data);
    } catch (_) {}
  }

  checkinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first_name = document.getElementById('firstName').value.trim();
    const last_name = document.getElementById('lastName').value.trim();
    const phone = phoneInput.value.trim();
    const notes = document.getElementById('notesInput').value.trim();
    const customSvc = customServiceInput.value.trim();

    const services = Array.from(selectedServices);
    if (customSvc) services.push(customSvc);
    const service = services.join(', ');

    if (!first_name || !last_name || !phone || !service) {
      showToast('First name, last name, phone number, and at least one service are required.', true);
      return;
    }

    checkinBtn.disabled = true;
    checkinBtn.textContent = 'Adding...';

    try {
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name, last_name, phone, service, notes })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add customer');

      checkinForm.reset();
      selectedServices.clear();
      document.querySelectorAll('#serviceChips .chip').forEach((el) => el.setAttribute('aria-pressed', 'false'));
      showToast(`Added ${data.customer.name} to waitlist (Position #${data.position})`);
      await refreshQueue();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      checkinBtn.disabled = false;
      checkinBtn.textContent = '+ Add To Walk-In Queue';
    }
  });

  async function callCustomer(customerId = null) {
    callNextBtn.disabled = true;
    try {
      const res = await fetch('/api/call-next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stylist_name: stylistSelect.value,
          customer_id: customerId
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to call customer');

      if (!data.called) {
        showToast(data.message || 'No waiting customers.');
      } else {
        showToast(`Called ${data.called.name} for ${data.called.stylist_name}`);
      }
      await refreshQueue();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      callNextBtn.disabled = false;
    }
  }

  callNextBtn.addEventListener('click', () => callCustomer(null));

  async function handleActionClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = Number(btn.dataset.id);

    if (action === 'call-one') {
      await callCustomer(id);
      return;
    }

    if (action === 'serve') {
      btn.disabled = true;
      try {
        const res = await fetch(`/api/serve/${id}`, { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not mark served');
        showToast(`Marked ${data.customer.name} as served.`);
        await refreshQueue();
      } catch (err) {
        showToast(err.message, true);
        btn.disabled = false;
      }
      return;
    }

    if (action === 'remove') {
      pendingRemoveId = id;
      removeModalDesc.textContent = `Remove ${btn.dataset.name || 'this customer'} from the active queue?`;
      removeReasonInput.value = '';
      removeModal.style.display = 'flex';
      removeReasonInput.focus();
    }
  }

  calledList.addEventListener('click', handleActionClick);
  waitingList.addEventListener('click', handleActionClick);

  cancelRemoveBtn.addEventListener('click', () => {
    pendingRemoveId = null;
    removeModal.style.display = 'none';
  });

  confirmRemoveBtn.addEventListener('click', async () => {
    if (!pendingRemoveId) return;
    const id = pendingRemoveId;
    const reason = removeReasonInput.value.trim();
    confirmRemoveBtn.disabled = true;

    try {
      const res = await fetch(`/api/remove/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not remove customer');
      showToast(`Removed ${data.customer.name} from queue.`);
      removeModal.style.display = 'none';
      pendingRemoveId = null;
      await refreshQueue();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      confirmRemoveBtn.disabled = false;
    }
  });

  function connectEvents() {
    const evtSource = new EventSource('/api/events');
    evtSource.onopen = () => {
      syncStatus.textContent = 'Connected';
      syncStatus.style.color = '#6ee7b7';
    };
    evtSource.onmessage = () => {
      refreshQueue();
    };
    evtSource.onerror = () => {
      syncStatus.textContent = 'Reconnecting...';
      syncStatus.style.color = '#fde68a';
    };
  }

  refreshQueue();
  connectEvents();
  setInterval(refreshQueue, 15000);
})();
