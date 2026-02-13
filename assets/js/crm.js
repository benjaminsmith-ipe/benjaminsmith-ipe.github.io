/* ============================================================
   PawTracker CRM - Dog Walking & Sitting Business Manager
   ============================================================ */

(function () {
    'use strict';

    // ── Utility helpers ──────────────────────────────────────
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

    function formatDate(dateStr) {
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function formatTime(timeStr) {
        if (!timeStr) return '';
        const [h, m] = timeStr.split(':').map(Number);
        const period = h >= 12 ? 'PM' : 'AM';
        const hour = h % 12 || 12;
        return `${hour}:${m.toString().padStart(2, '0')} ${period}`;
    }

    function todayStr() {
        return new Date().toISOString().slice(0, 10);
    }

    function getWeekDates(centerDate) {
        const d = new Date(centerDate + 'T00:00:00');
        const day = d.getDay();
        const start = new Date(d);
        start.setDate(d.getDate() - day);
        const dates = [];
        for (let i = 0; i < 7; i++) {
            const dt = new Date(start);
            dt.setDate(start.getDate() + i);
            dates.push(dt.toISOString().slice(0, 10));
        }
        return dates;
    }

    const COLORS = ['#6C63FF', '#FF6B9D', '#00C9A7', '#FFB347', '#FF6B6B', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8'];
    function hashColor(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
        return COLORS[Math.abs(hash) % COLORS.length];
    }

    function escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ── Data Layer (localStorage) ────────────────────────────
    const STORAGE_KEY = 'pawtracker_data';

    const DEFAULT_DATA = {
        clients: [],
        dogs: [],
        appointments: [],
        rates: {
            walk: 25,
            sit: 40,
            overnight: 75,
            dropin: 20
        },
        invoices: []
    };

    function loadData() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const data = JSON.parse(raw);
                // Ensure all keys exist
                return { ...DEFAULT_DATA, ...data };
            }
        } catch (e) {
            console.error('Failed to load data', e);
        }
        return JSON.parse(JSON.stringify(DEFAULT_DATA));
    }

    function saveData(data) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }

    let DATA = loadData();

    // ── Toast ────────────────────────────────────────────────
    function toast(msg) {
        let el = $('#toast-el');
        if (!el) {
            el = document.createElement('div');
            el.id = 'toast-el';
            el.className = 'toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove('show'), 2500);
    }

    // ── Modal helpers ────────────────────────────────────────
    const modalOverlay = $('#modal-overlay');
    const modalTitle = $('#modal-title');
    const modalBody = $('#modal-body');
    const modalClose = $('#modal-close');
    const confirmOverlay = $('#confirm-overlay');

    function openModal(title, bodyHtml) {
        modalTitle.textContent = title;
        modalBody.innerHTML = bodyHtml;
        modalOverlay.classList.add('active');
    }

    function closeModal() {
        modalOverlay.classList.remove('active');
    }

    modalClose.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });

    function confirmDialog(title, message) {
        return new Promise((resolve) => {
            $('#confirm-title').textContent = title;
            $('#confirm-message').textContent = message;
            confirmOverlay.classList.add('active');
            const onOk = () => { cleanup(); resolve(true); };
            const onCancel = () => { cleanup(); resolve(false); };
            const cleanup = () => {
                confirmOverlay.classList.remove('active');
                $('#confirm-ok').removeEventListener('click', onOk);
                $('#confirm-cancel').removeEventListener('click', onCancel);
            };
            $('#confirm-ok').addEventListener('click', onOk);
            $('#confirm-cancel').addEventListener('click', onCancel);
        });
    }

    // ── Navigation ───────────────────────────────────────────
    let currentView = 'dashboard';
    let viewState = {}; // per-view state (detail ids, etc.)

    const navBtns = $$('.nav-btn');
    const appMain = $('#app-main');

    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            navigateTo(view);
        });
    });

    function navigateTo(view, state = {}) {
        currentView = view;
        viewState = state;
        navBtns.forEach(b => b.classList.toggle('active', b.dataset.view === view));
        renderView();
    }

    function renderView() {
        // Remove any existing FAB
        const existingFab = $('.fab');
        if (existingFab) existingFab.remove();

        switch (currentView) {
            case 'dashboard': renderDashboard(); break;
            case 'clients': viewState.id ? renderClientDetail(viewState.id) : renderClients(); break;
            case 'dogs': viewState.id ? renderDogDetail(viewState.id) : renderDogs(); break;
            case 'schedule': renderSchedule(); break;
            case 'billing': renderBilling(); break;
        }
    }

    // ── Helper: get related data ─────────────────────────────
    function getClient(id) { return DATA.clients.find(c => c.id === id); }
    function getDog(id) { return DATA.dogs.find(d => d.id === id); }
    function getDogsForClient(clientId) { return DATA.dogs.filter(d => d.clientId === clientId); }
    function getAppointmentsForDate(dateStr) {
        return DATA.appointments.filter(a => a.date === dateStr).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }
    function getAppointmentsForDog(dogId) { return DATA.appointments.filter(a => a.dogId === dogId); }
    function getAppointmentsForClient(clientId) {
        const dogIds = getDogsForClient(clientId).map(d => d.id);
        return DATA.appointments.filter(a => dogIds.includes(a.dogId));
    }

    // ── FAB ──────────────────────────────────────────────────
    function addFab(onClick) {
        const fab = document.createElement('button');
        fab.className = 'fab';
        fab.innerHTML = '+';
        fab.addEventListener('click', onClick);
        document.body.appendChild(fab);
    }

    // ══════════════════════════════════════════════════════════
    // ── DASHBOARD VIEW ───────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    function renderDashboard() {
        const today = todayStr();
        const todayAppts = getAppointmentsForDate(today);
        const scheduledToday = todayAppts.filter(a => a.status === 'scheduled' || a.status === 'in-progress');
        const completedToday = todayAppts.filter(a => a.status === 'completed');

        // Revenue this month
        const monthStart = today.slice(0, 7);
        const monthAppts = DATA.appointments.filter(a => a.date.startsWith(monthStart) && a.status === 'completed');
        let monthRevenue = 0;
        monthAppts.forEach(a => { monthRevenue += (a.rate || DATA.rates[a.serviceType] || 0); });

        // Upcoming (next 7 days, not today)
        const upcoming = [];
        for (let i = 1; i <= 7; i++) {
            const d = new Date();
            d.setDate(d.getDate() + i);
            const ds = d.toISOString().slice(0, 10);
            getAppointmentsForDate(ds).forEach(a => {
                if (a.status === 'scheduled') upcoming.push(a);
            });
        }

        const greetHour = new Date().getHours();
        const greetText = greetHour < 12 ? 'Good morning' : greetHour < 17 ? 'Good afternoon' : 'Good evening';

        let html = `
            <div class="greeting">
                <h2>${greetText}! 🐾</h2>
                <p>${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            </div>

            <div class="quick-actions">
                <button class="quick-action" onclick="PawTracker.quickAddAppt()">
                    <span class="qa-icon">📅</span> New Appointment
                </button>
                <button class="quick-action" onclick="PawTracker.quickAddClient()">
                    <span class="qa-icon">👤</span> New Client
                </button>
                <button class="quick-action" onclick="PawTracker.quickAddDog()">
                    <span class="qa-icon">🐕</span> New Dog
                </button>
            </div>

            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon">📋</div>
                    <div class="stat-value">${scheduledToday.length}</div>
                    <div class="stat-label">Today</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon">✅</div>
                    <div class="stat-value">${completedToday.length}</div>
                    <div class="stat-label">Done</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon">🐕</div>
                    <div class="stat-value">${DATA.dogs.length}</div>
                    <div class="stat-label">Dogs</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon">💰</div>
                    <div class="stat-value">$${monthRevenue}</div>
                    <div class="stat-label">This Month</div>
                </div>
            </div>
        `;

        // Today's Schedule
        html += `<div class="section-header"><h3>Today's Schedule</h3><button class="see-all" onclick="PawTracker.nav('schedule')">See all</button></div>`;

        if (todayAppts.length === 0) {
            html += `<div class="empty-state"><div class="empty-icon">🌤️</div><p>No appointments today. Enjoy the day!</p></div>`;
        } else {
            todayAppts.forEach(a => { html += renderApptCard(a); });
        }

        // Upcoming
        if (upcoming.length > 0) {
            html += `<div class="section-header mt-16"><h3>Upcoming</h3></div>`;
            upcoming.slice(0, 5).forEach(a => { html += renderApptCard(a); });
        }

        appMain.innerHTML = html;
    }

    function renderApptCard(a) {
        const dog = getDog(a.dogId);
        const client = dog ? getClient(dog.clientId) : null;
        const dogName = dog ? escapeHtml(dog.name) : 'Unknown';
        const clientName = client ? escapeHtml(client.name) : '';
        const serviceLabels = { walk: 'Walk', sit: 'Sitting', overnight: 'Overnight', dropin: 'Drop-in' };

        return `
            <div class="appt-card" onclick="PawTracker.editAppt('${a.id}')">
                <div class="appt-time">
                    <span class="time">${formatTime(a.time) || '--:--'}</span>
                </div>
                <div class="appt-info">
                    <div class="dog-name">${dogName}</div>
                    <div class="service-type">${serviceLabels[a.serviceType] || a.serviceType}${a.duration ? ' · ' + a.duration + ' min' : ''}</div>
                    <div class="client-name">${clientName}</div>
                </div>
                <span class="appt-status status-${a.status}">${a.status}</span>
            </div>
        `;
    }

    // ══════════════════════════════════════════════════════════
    // ── CLIENTS VIEW ─────────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    function renderClients() {
        let html = `
            <div class="search-bar">
                <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input type="text" id="client-search" placeholder="Search clients..." oninput="PawTracker.filterClients(this.value)">
            </div>
            <div id="clients-list">
        `;

        if (DATA.clients.length === 0) {
            html += `<div class="empty-state"><div class="empty-icon">👥</div><h3>No clients yet</h3><p>Tap + to add your first client</p></div>`;
        } else {
            DATA.clients.sort((a, b) => a.name.localeCompare(b.name)).forEach(c => {
                const dogsCount = getDogsForClient(c.id).length;
                html += `
                    <div class="list-item" onclick="PawTracker.viewClient('${c.id}')">
                        <div class="list-item-avatar" style="background:${hashColor(c.name)}">${escapeHtml(c.name.charAt(0).toUpperCase())}</div>
                        <div class="list-item-info">
                            <div class="name">${escapeHtml(c.name)}</div>
                            <div class="detail">${dogsCount} dog${dogsCount !== 1 ? 's' : ''}${c.phone ? ' · ' + escapeHtml(c.phone) : ''}</div>
                        </div>
                        <span class="list-item-arrow">›</span>
                    </div>
                `;
            });
        }

        html += '</div>';
        appMain.innerHTML = html;
        addFab(() => openClientForm());
    }

    function filterClients(query) {
        const q = query.toLowerCase();
        const list = $('#clients-list');
        if (!list) return;
        const items = $$('.list-item', list);
        items.forEach(item => {
            const name = item.querySelector('.name')?.textContent.toLowerCase() || '';
            const detail = item.querySelector('.detail')?.textContent.toLowerCase() || '';
            item.style.display = (name.includes(q) || detail.includes(q)) ? '' : 'none';
        });
    }

    function openClientForm(client = null) {
        const isEdit = !!client;
        const title = isEdit ? 'Edit Client' : 'New Client';
        const html = `
            <form id="client-form">
                <div class="form-group">
                    <label>Name *</label>
                    <input type="text" name="name" required value="${isEdit ? escapeHtml(client.name) : ''}" placeholder="Jane Smith">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Phone</label>
                        <input type="tel" name="phone" value="${isEdit ? escapeHtml(client.phone || '') : ''}" placeholder="(555) 123-4567">
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="email" value="${isEdit ? escapeHtml(client.email || '') : ''}" placeholder="jane@email.com">
                    </div>
                </div>
                <div class="form-group">
                    <label>Address</label>
                    <input type="text" name="address" value="${isEdit ? escapeHtml(client.address || '') : ''}" placeholder="123 Main St, City">
                </div>
                <div class="form-group">
                    <label>Emergency Contact</label>
                    <input type="text" name="emergencyContact" value="${isEdit ? escapeHtml(client.emergencyContact || '') : ''}" placeholder="Name - Phone">
                </div>
                <div class="form-group">
                    <label>Notes</label>
                    <textarea name="notes" placeholder="Gate code, preferred times, etc.">${isEdit ? escapeHtml(client.notes || '') : ''}</textarea>
                </div>
                <div class="form-actions">
                    <button type="button" class="btn btn-secondary" onclick="PawTracker.closeModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Save' : 'Add Client'}</button>
                </div>
            </form>
        `;
        openModal(title, html);

        $('#client-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = Object.fromEntries(fd.entries());
            if (!obj.name.trim()) return;

            if (isEdit) {
                Object.assign(client, obj);
            } else {
                obj.id = uid();
                obj.createdAt = todayStr();
                DATA.clients.push(obj);
            }
            saveData(DATA);
            closeModal();
            toast(isEdit ? 'Client updated' : 'Client added');
            renderView();
        });
    }

    function renderClientDetail(id) {
        const client = getClient(id);
        if (!client) { navigateTo('clients'); return; }
        const dogs = getDogsForClient(id);
        const appts = getAppointmentsForClient(id);
        const completedAppts = appts.filter(a => a.status === 'completed');
        let totalSpent = 0;
        completedAppts.forEach(a => { totalSpent += (a.rate || DATA.rates[a.serviceType] || 0); });

        let html = `
            <button class="back-btn" onclick="PawTracker.nav('clients')">← Clients</button>
            <div class="detail-header">
                <div class="detail-avatar" style="background:${hashColor(client.name)}">${escapeHtml(client.name.charAt(0).toUpperCase())}</div>
                <h2>${escapeHtml(client.name)}</h2>
                <p>Client since ${formatDate(client.createdAt || todayStr())}</p>
            </div>
            <div class="detail-actions">
                <button class="btn btn-primary btn-sm" onclick="PawTracker.editClient('${id}')">Edit</button>
                <button class="btn btn-danger btn-sm" onclick="PawTracker.deleteClient('${id}')">Delete</button>
            </div>
            <div class="card">
                <div class="detail-section">
                    <h3>Contact Info</h3>
                    ${client.phone ? `<div class="detail-row"><span class="label">Phone</span><span class="value"><a href="tel:${escapeHtml(client.phone)}">${escapeHtml(client.phone)}</a></span></div>` : ''}
                    ${client.email ? `<div class="detail-row"><span class="label">Email</span><span class="value"><a href="mailto:${escapeHtml(client.email)}">${escapeHtml(client.email)}</a></span></div>` : ''}
                    ${client.address ? `<div class="detail-row"><span class="label">Address</span><span class="value">${escapeHtml(client.address)}</span></div>` : ''}
                    ${client.emergencyContact ? `<div class="detail-row"><span class="label">Emergency</span><span class="value">${escapeHtml(client.emergencyContact)}</span></div>` : ''}
                    <div class="detail-row"><span class="label">Total Visits</span><span class="value">${completedAppts.length}</span></div>
                    <div class="detail-row"><span class="label">Total Revenue</span><span class="value">$${totalSpent}</span></div>
                </div>
            </div>
        `;

        if (client.notes) {
            html += `<div class="card"><div class="detail-section"><h3>Notes</h3><div class="notes-text">${escapeHtml(client.notes)}</div></div></div>`;
        }

        // Dogs
        html += `<div class="section-header"><h3>Dogs (${dogs.length})</h3><button class="btn btn-primary btn-sm" onclick="PawTracker.addDogForClient('${id}')">+ Add Dog</button></div>`;
        if (dogs.length === 0) {
            html += `<p style="color:var(--text-muted);font-size:0.85rem;">No dogs added yet</p>`;
        } else {
            dogs.forEach(d => {
                html += `
                    <div class="mini-dog-card" onclick="PawTracker.viewDog('${d.id}')">
                        <span class="mini-dog-emoji">🐕</span>
                        <div class="mini-dog-info">
                            <div class="name">${escapeHtml(d.name)}</div>
                            <div class="breed">${escapeHtml(d.breed || 'Unknown breed')} · ${escapeHtml(d.size || 'Medium')}</div>
                        </div>
                    </div>
                `;
            });
        }

        // Recent appointments
        const recentAppts = appts.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
        if (recentAppts.length > 0) {
            html += `<div class="section-header mt-16"><h3>Recent Appointments</h3></div>`;
            recentAppts.forEach(a => { html += renderApptCard(a); });
        }

        appMain.innerHTML = html;
    }

    async function deleteClient(id) {
        const ok = await confirmDialog('Delete Client', 'This will also remove all associated dogs and appointments. Are you sure?');
        if (!ok) return;
        const dogIds = getDogsForClient(id).map(d => d.id);
        DATA.clients = DATA.clients.filter(c => c.id !== id);
        DATA.dogs = DATA.dogs.filter(d => d.clientId !== id);
        DATA.appointments = DATA.appointments.filter(a => !dogIds.includes(a.dogId));
        saveData(DATA);
        toast('Client deleted');
        navigateTo('clients');
    }

    // ══════════════════════════════════════════════════════════
    // ── DOGS VIEW ────────────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    function renderDogs() {
        let html = `
            <div class="search-bar">
                <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input type="text" id="dog-search" placeholder="Search dogs..." oninput="PawTracker.filterDogs(this.value)">
            </div>
            <div id="dogs-list">
        `;

        if (DATA.dogs.length === 0) {
            html += `<div class="empty-state"><div class="empty-icon">🐕</div><h3>No dogs yet</h3><p>Tap + to add your first dog</p></div>`;
        } else {
            DATA.dogs.sort((a, b) => a.name.localeCompare(b.name)).forEach(d => {
                const client = getClient(d.clientId);
                html += `
                    <div class="list-item" onclick="PawTracker.viewDog('${d.id}')">
                        <div class="list-item-avatar" style="background:${hashColor(d.name)}">🐕</div>
                        <div class="list-item-info">
                            <div class="name">${escapeHtml(d.name)}</div>
                            <div class="detail">${escapeHtml(d.breed || 'Unknown breed')} · ${escapeHtml(d.size || '')}${client ? ' · ' + escapeHtml(client.name) : ''}</div>
                        </div>
                        <span class="list-item-arrow">›</span>
                    </div>
                `;
            });
        }

        html += '</div>';
        appMain.innerHTML = html;
        addFab(() => openDogForm());
    }

    function filterDogs(query) {
        const q = query.toLowerCase();
        const list = $('#dogs-list');
        if (!list) return;
        $$('.list-item', list).forEach(item => {
            const name = item.querySelector('.name')?.textContent.toLowerCase() || '';
            const detail = item.querySelector('.detail')?.textContent.toLowerCase() || '';
            item.style.display = (name.includes(q) || detail.includes(q)) ? '' : 'none';
        });
    }

    function openDogForm(dog = null, presetClientId = null) {
        const isEdit = !!dog;
        const title = isEdit ? 'Edit Dog' : 'New Dog';
        const clientOptions = DATA.clients.sort((a, b) => a.name.localeCompare(b.name))
            .map(c => `<option value="${c.id}" ${(isEdit && dog.clientId === c.id) || (!isEdit && presetClientId === c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
            .join('');

        const html = `
            <form id="dog-form">
                <div class="form-group">
                    <label>Name *</label>
                    <input type="text" name="name" required value="${isEdit ? escapeHtml(dog.name) : ''}" placeholder="Buddy">
                </div>
                <div class="form-group">
                    <label>Owner *</label>
                    <select name="clientId" required>
                        <option value="">Select a client</option>
                        ${clientOptions}
                    </select>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Breed</label>
                        <input type="text" name="breed" value="${isEdit ? escapeHtml(dog.breed || '') : ''}" placeholder="Golden Retriever">
                    </div>
                    <div class="form-group">
                        <label>Size</label>
                        <select name="size">
                            <option value="Small" ${isEdit && dog.size === 'Small' ? 'selected' : ''}>Small (0-25 lbs)</option>
                            <option value="Medium" ${(!isEdit || dog.size === 'Medium') ? 'selected' : ''}>Medium (25-50 lbs)</option>
                            <option value="Large" ${isEdit && dog.size === 'Large' ? 'selected' : ''}>Large (50-100 lbs)</option>
                            <option value="X-Large" ${isEdit && dog.size === 'X-Large' ? 'selected' : ''}>X-Large (100+ lbs)</option>
                        </select>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Age</label>
                        <input type="text" name="age" value="${isEdit ? escapeHtml(dog.age || '') : ''}" placeholder="3 years">
                    </div>
                    <div class="form-group">
                        <label>Weight</label>
                        <input type="text" name="weight" value="${isEdit ? escapeHtml(dog.weight || '') : ''}" placeholder="55 lbs">
                    </div>
                </div>
                <div class="form-group">
                    <label>Vet Info</label>
                    <input type="text" name="vetInfo" value="${isEdit ? escapeHtml(dog.vetInfo || '') : ''}" placeholder="Vet name, phone, last visit">
                </div>
                <div class="form-group">
                    <label>Medications</label>
                    <input type="text" name="medications" value="${isEdit ? escapeHtml(dog.medications || '') : ''}" placeholder="Any medications or supplements">
                </div>
                <div class="form-group">
                    <label>Special Needs / Notes</label>
                    <textarea name="notes" placeholder="Behavioral notes, allergies, favorite treats, etc.">${isEdit ? escapeHtml(dog.notes || '') : ''}</textarea>
                </div>
                <div class="form-actions">
                    <button type="button" class="btn btn-secondary" onclick="PawTracker.closeModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Save' : 'Add Dog'}</button>
                </div>
            </form>
        `;
        openModal(title, html);

        $('#dog-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = Object.fromEntries(fd.entries());
            if (!obj.name.trim() || !obj.clientId) return;

            if (isEdit) {
                Object.assign(dog, obj);
            } else {
                obj.id = uid();
                obj.createdAt = todayStr();
                DATA.dogs.push(obj);
            }
            saveData(DATA);
            closeModal();
            toast(isEdit ? 'Dog updated' : 'Dog added');
            renderView();
        });
    }

    function renderDogDetail(id) {
        const dog = getDog(id);
        if (!dog) { navigateTo('dogs'); return; }
        const client = getClient(dog.clientId);
        const appts = getAppointmentsForDog(id);
        const completedAppts = appts.filter(a => a.status === 'completed');

        let html = `
            <button class="back-btn" onclick="PawTracker.nav('dogs')">← Dogs</button>
            <div class="detail-header">
                <div class="detail-avatar" style="background:${hashColor(dog.name)}">🐕</div>
                <h2>${escapeHtml(dog.name)}</h2>
                <p>${escapeHtml(dog.breed || 'Unknown breed')} · ${escapeHtml(dog.size || 'Medium')}</p>
            </div>
            <div class="detail-actions">
                <button class="btn btn-primary btn-sm" onclick="PawTracker.editDog('${id}')">Edit</button>
                <button class="btn btn-accent btn-sm" onclick="PawTracker.bookForDog('${id}')">Book Appt</button>
                <button class="btn btn-danger btn-sm" onclick="PawTracker.deleteDog('${id}')">Delete</button>
            </div>
            <div class="card">
                <div class="detail-section">
                    <h3>Details</h3>
                    ${client ? `<div class="detail-row"><span class="label">Owner</span><span class="value"><a href="javascript:void(0)" onclick="PawTracker.viewClient('${client.id}')">${escapeHtml(client.name)}</a></span></div>` : ''}
                    ${dog.age ? `<div class="detail-row"><span class="label">Age</span><span class="value">${escapeHtml(dog.age)}</span></div>` : ''}
                    ${dog.weight ? `<div class="detail-row"><span class="label">Weight</span><span class="value">${escapeHtml(dog.weight)}</span></div>` : ''}
                    ${dog.vetInfo ? `<div class="detail-row"><span class="label">Vet</span><span class="value">${escapeHtml(dog.vetInfo)}</span></div>` : ''}
                    ${dog.medications ? `<div class="detail-row"><span class="label">Medications</span><span class="value">${escapeHtml(dog.medications)}</span></div>` : ''}
                    <div class="detail-row"><span class="label">Total Visits</span><span class="value">${completedAppts.length}</span></div>
                </div>
            </div>
        `;

        if (dog.notes) {
            html += `<div class="card"><div class="detail-section"><h3>Notes</h3><div class="notes-text">${escapeHtml(dog.notes)}</div></div></div>`;
        }

        // Recent appointments
        const recentAppts = appts.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
        if (recentAppts.length > 0) {
            html += `<div class="section-header mt-16"><h3>Appointment History</h3></div>`;
            recentAppts.forEach(a => { html += renderApptCard(a); });
        }

        appMain.innerHTML = html;
    }

    async function deleteDog(id) {
        const ok = await confirmDialog('Delete Dog', 'This will also remove all appointments for this dog. Are you sure?');
        if (!ok) return;
        DATA.dogs = DATA.dogs.filter(d => d.id !== id);
        DATA.appointments = DATA.appointments.filter(a => a.dogId !== id);
        saveData(DATA);
        toast('Dog deleted');
        navigateTo('dogs');
    }

    // ══════════════════════════════════════════════════════════
    // ── SCHEDULE VIEW ────────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    let scheduleDate = todayStr();

    function renderSchedule() {
        const weekDates = getWeekDates(scheduleDate);
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const today = todayStr();

        // Week navigation
        const centerD = new Date(scheduleDate + 'T00:00:00');
        const monthYear = centerD.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        let html = `
            <div class="calendar-nav">
                <button onclick="PawTracker.schedPrev()">‹</button>
                <h3>${monthYear}</h3>
                <button onclick="PawTracker.schedNext()">›</button>
            </div>
            <div class="date-strip">
        `;

        weekDates.forEach(ds => {
            const d = new Date(ds + 'T00:00:00');
            const dayAppts = getAppointmentsForDate(ds);
            const isActive = ds === scheduleDate;
            const isToday = ds === today;
            const hasEvents = dayAppts.length > 0;
            html += `
                <div class="date-chip ${isActive ? 'active' : ''} ${isToday ? 'today' : ''} ${hasEvents ? 'has-events' : ''}" onclick="PawTracker.schedSelectDate('${ds}')">
                    <span class="day-name">${dayNames[d.getDay()]}</span>
                    <span class="day-num">${d.getDate()}</span>
                    <span class="dot"></span>
                </div>
            `;
        });

        html += '</div>';

        // Day's appointments
        const dayAppts = getAppointmentsForDate(scheduleDate);
        const dateLabel = new Date(scheduleDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        html += `<div class="section-header"><h3>${dateLabel}</h3><span style="font-size:0.8rem;color:var(--text-light)">${dayAppts.length} appointment${dayAppts.length !== 1 ? 's' : ''}</span></div>`;

        if (dayAppts.length === 0) {
            html += `<div class="empty-state"><div class="empty-icon">📅</div><p>No appointments on this day</p></div>`;
        } else {
            dayAppts.forEach(a => { html += renderApptCard(a); });
        }

        appMain.innerHTML = html;
        addFab(() => openApptForm(null, scheduleDate));
    }

    function openApptForm(appt = null, presetDate = null) {
        const isEdit = !!appt;
        const title = isEdit ? 'Edit Appointment' : 'New Appointment';

        const dogOptions = DATA.dogs.sort((a, b) => a.name.localeCompare(b.name))
            .map(d => {
                const client = getClient(d.clientId);
                return `<option value="${d.id}" ${isEdit && appt.dogId === d.id ? 'selected' : ''}>${escapeHtml(d.name)}${client ? ' (' + escapeHtml(client.name) + ')' : ''}</option>`;
            }).join('');

        const dateVal = isEdit ? appt.date : (presetDate || todayStr());
        const timeVal = isEdit ? (appt.time || '') : '';

        const html = `
            <form id="appt-form">
                <div class="form-group">
                    <label>Dog *</label>
                    <select name="dogId" required>
                        <option value="">Select a dog</option>
                        ${dogOptions}
                    </select>
                </div>
                <div class="form-group">
                    <label>Service Type *</label>
                    <select name="serviceType" required>
                        <option value="walk" ${isEdit && appt.serviceType === 'walk' ? 'selected' : ''}>Walk ($${DATA.rates.walk})</option>
                        <option value="sit" ${isEdit && appt.serviceType === 'sit' ? 'selected' : ''}>Sitting ($${DATA.rates.sit})</option>
                        <option value="overnight" ${isEdit && appt.serviceType === 'overnight' ? 'selected' : ''}>Overnight ($${DATA.rates.overnight})</option>
                        <option value="dropin" ${isEdit && appt.serviceType === 'dropin' ? 'selected' : ''}>Drop-in ($${DATA.rates.dropin})</option>
                    </select>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Date *</label>
                        <input type="date" name="date" required value="${dateVal}">
                    </div>
                    <div class="form-group">
                        <label>Time</label>
                        <input type="time" name="time" value="${timeVal}">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Duration (min)</label>
                        <input type="number" name="duration" value="${isEdit ? (appt.duration || '') : '30'}" min="5" step="5">
                    </div>
                    <div class="form-group">
                        <label>Rate ($)</label>
                        <input type="number" name="rate" id="appt-rate" value="${isEdit ? (appt.rate || '') : ''}" min="0" step="0.01" placeholder="Auto from rates">
                    </div>
                </div>
                <div class="form-group">
                    <label>Status</label>
                    <select name="status">
                        <option value="scheduled" ${!isEdit || appt.status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
                        <option value="in-progress" ${isEdit && appt.status === 'in-progress' ? 'selected' : ''}>In Progress</option>
                        <option value="completed" ${isEdit && appt.status === 'completed' ? 'selected' : ''}>Completed</option>
                        <option value="cancelled" ${isEdit && appt.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Notes</label>
                    <textarea name="notes" placeholder="Walk route, behavior notes, etc.">${isEdit ? escapeHtml(appt.notes || '') : ''}</textarea>
                </div>
                <div class="form-actions">
                    ${isEdit ? `<button type="button" class="btn btn-danger" onclick="PawTracker.deleteAppt('${appt.id}')">Delete</button>` : ''}
                    <button type="button" class="btn btn-secondary" onclick="PawTracker.closeModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Save' : 'Book'}</button>
                </div>
            </form>
        `;
        openModal(title, html);

        // Auto-fill rate when service type changes
        const serviceSelect = $('[name="serviceType"]', modalBody);
        const rateInput = $('#appt-rate');
        if (serviceSelect && rateInput) {
            serviceSelect.addEventListener('change', () => {
                if (!rateInput.value || !isEdit) {
                    rateInput.value = DATA.rates[serviceSelect.value] || '';
                }
            });
            if (!isEdit) {
                rateInput.value = DATA.rates[serviceSelect.value] || '';
            }
        }

        $('#appt-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = Object.fromEntries(fd.entries());
            if (!obj.dogId || !obj.serviceType || !obj.date) return;
            obj.duration = obj.duration ? parseInt(obj.duration) : null;
            obj.rate = obj.rate ? parseFloat(obj.rate) : DATA.rates[obj.serviceType] || 0;

            if (isEdit) {
                Object.assign(appt, obj);
            } else {
                obj.id = uid();
                obj.createdAt = todayStr();
                DATA.appointments.push(obj);
            }
            saveData(DATA);
            closeModal();
            toast(isEdit ? 'Appointment updated' : 'Appointment booked');
            renderView();
        });
    }

    async function deleteAppt(id) {
        const ok = await confirmDialog('Delete Appointment', 'Are you sure you want to delete this appointment?');
        if (!ok) return;
        DATA.appointments = DATA.appointments.filter(a => a.id !== id);
        saveData(DATA);
        closeModal();
        toast('Appointment deleted');
        renderView();
    }

    // ══════════════════════════════════════════════════════════
    // ── BILLING VIEW ─────────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    let billingTab = 'overview';

    function renderBilling() {
        const today = todayStr();
        const monthStart = today.slice(0, 7);

        // Calculate revenue
        const allCompleted = DATA.appointments.filter(a => a.status === 'completed');
        const monthCompleted = allCompleted.filter(a => a.date.startsWith(monthStart));
        let monthRevenue = 0;
        monthCompleted.forEach(a => { monthRevenue += (a.rate || DATA.rates[a.serviceType] || 0); });
        let totalRevenue = 0;
        allCompleted.forEach(a => { totalRevenue += (a.rate || DATA.rates[a.serviceType] || 0); });

        // Unpaid invoices
        const unpaidInvoices = DATA.invoices.filter(i => i.status === 'unpaid' || i.status === 'overdue');
        let outstandingTotal = 0;
        unpaidInvoices.forEach(i => { outstandingTotal += (i.amount || 0); });

        let html = `
            <div class="tabs">
                <button class="tab-btn ${billingTab === 'overview' ? 'active' : ''}" onclick="PawTracker.setBillingTab('overview')">Overview</button>
                <button class="tab-btn ${billingTab === 'invoices' ? 'active' : ''}" onclick="PawTracker.setBillingTab('invoices')">Invoices</button>
                <button class="tab-btn ${billingTab === 'rates' ? 'active' : ''}" onclick="PawTracker.setBillingTab('rates')">Rates</button>
            </div>
        `;

        if (billingTab === 'overview') {
            html += `
                <div class="billing-summary">
                    <div class="billing-stat">
                        <div class="amount">$${monthRevenue}</div>
                        <div class="label">This Month</div>
                    </div>
                    <div class="billing-stat">
                        <div class="amount">$${totalRevenue}</div>
                        <div class="label">All Time</div>
                    </div>
                    <div class="billing-stat">
                        <div class="amount">${monthCompleted.length}</div>
                        <div class="label">Services (Month)</div>
                    </div>
                    <div class="billing-stat outstanding">
                        <div class="amount">$${outstandingTotal}</div>
                        <div class="label">Outstanding</div>
                    </div>
                </div>
            `;

            // Revenue by service type this month
            html += `<div class="card"><div class="detail-section"><h3>This Month by Service</h3>`;
            const serviceLabels = { walk: 'Walk', sit: 'Sitting', overnight: 'Overnight', dropin: 'Drop-in' };
            ['walk', 'sit', 'overnight', 'dropin'].forEach(type => {
                const typeAppts = monthCompleted.filter(a => a.serviceType === type);
                let typeRev = 0;
                typeAppts.forEach(a => { typeRev += (a.rate || DATA.rates[type] || 0); });
                html += `<div class="detail-row"><span class="label"><span class="tag tag-${type}">${serviceLabels[type]}</span> x${typeAppts.length}</span><span class="value">$${typeRev}</span></div>`;
            });
            html += `</div></div>`;

            // Revenue by client this month
            html += `<div class="card"><div class="detail-section"><h3>Revenue by Client</h3>`;
            const clientRevMap = {};
            monthCompleted.forEach(a => {
                const dog = getDog(a.dogId);
                if (dog) {
                    const cid = dog.clientId;
                    if (!clientRevMap[cid]) clientRevMap[cid] = 0;
                    clientRevMap[cid] += (a.rate || DATA.rates[a.serviceType] || 0);
                }
            });
            const sortedClients = Object.entries(clientRevMap).sort((a, b) => b[1] - a[1]);
            if (sortedClients.length === 0) {
                html += `<p style="color:var(--text-muted);font-size:0.85rem;padding:8px 0;">No revenue this month yet</p>`;
            }
            sortedClients.forEach(([cid, rev]) => {
                const client = getClient(cid);
                html += `<div class="detail-row"><span class="label">${client ? escapeHtml(client.name) : 'Unknown'}</span><span class="value">$${rev}</span></div>`;
            });
            html += `</div></div>`;

        } else if (billingTab === 'invoices') {
            html += `<div class="section-header"><h3>Invoices</h3></div>`;

            if (DATA.invoices.length === 0) {
                html += `<div class="empty-state"><div class="empty-icon">🧾</div><h3>No invoices yet</h3><p>Create an invoice to track payments</p></div>`;
            } else {
                DATA.invoices.sort((a, b) => b.date.localeCompare(a.date)).forEach(inv => {
                    const client = getClient(inv.clientId);
                    html += `
                        <div class="invoice-item" onclick="PawTracker.editInvoice('${inv.id}')">
                            <div class="inv-info">
                                <div class="inv-client">${client ? escapeHtml(client.name) : 'Unknown'}</div>
                                <div class="inv-date">${formatDate(inv.date)}${inv.description ? ' · ' + escapeHtml(inv.description) : ''}</div>
                            </div>
                            <div>
                                <div class="inv-amount">$${inv.amount || 0}</div>
                                <span class="invoice-status inv-${inv.status}">${inv.status}</span>
                            </div>
                        </div>
                    `;
                });
            }
            addFab(() => openInvoiceForm());

        } else if (billingTab === 'rates') {
            html += `
                <div class="card rates-card">
                    <div class="detail-section">
                        <h3>Service Rates</h3>
                        <div class="rate-row">
                            <div class="rate-service"><span class="tag tag-walk">Walk</span></div>
                            <span class="rate-amount">$${DATA.rates.walk}</span>
                        </div>
                        <div class="rate-row">
                            <div class="rate-service"><span class="tag tag-sit">Sitting</span></div>
                            <span class="rate-amount">$${DATA.rates.sit}</span>
                        </div>
                        <div class="rate-row">
                            <div class="rate-service"><span class="tag tag-overnight">Overnight</span></div>
                            <span class="rate-amount">$${DATA.rates.overnight}</span>
                        </div>
                        <div class="rate-row">
                            <div class="rate-service"><span class="tag tag-dropin">Drop-in</span></div>
                            <span class="rate-amount">$${DATA.rates.dropin}</span>
                        </div>
                    </div>
                </div>
                <button class="btn btn-primary btn-block" onclick="PawTracker.editRates()">Edit Rates</button>
            `;
        }

        appMain.innerHTML = html;
    }

    function openInvoiceForm(invoice = null) {
        const isEdit = !!invoice;
        const title = isEdit ? 'Edit Invoice' : 'New Invoice';

        const clientOptions = DATA.clients.sort((a, b) => a.name.localeCompare(b.name))
            .map(c => `<option value="${c.id}" ${isEdit && invoice.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
            .join('');

        const html = `
            <form id="invoice-form">
                <div class="form-group">
                    <label>Client *</label>
                    <select name="clientId" required>
                        <option value="">Select a client</option>
                        ${clientOptions}
                    </select>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Amount ($) *</label>
                        <input type="number" name="amount" required min="0" step="0.01" value="${isEdit ? invoice.amount : ''}" placeholder="0.00">
                    </div>
                    <div class="form-group">
                        <label>Date *</label>
                        <input type="date" name="date" required value="${isEdit ? invoice.date : todayStr()}">
                    </div>
                </div>
                <div class="form-group">
                    <label>Status</label>
                    <select name="status">
                        <option value="unpaid" ${!isEdit || invoice.status === 'unpaid' ? 'selected' : ''}>Unpaid</option>
                        <option value="paid" ${isEdit && invoice.status === 'paid' ? 'selected' : ''}>Paid</option>
                        <option value="overdue" ${isEdit && invoice.status === 'overdue' ? 'selected' : ''}>Overdue</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Description</label>
                    <textarea name="description" placeholder="Services included, time period, etc.">${isEdit ? escapeHtml(invoice.description || '') : ''}</textarea>
                </div>
                <div class="form-actions">
                    ${isEdit ? `<button type="button" class="btn btn-danger" onclick="PawTracker.deleteInvoice('${invoice.id}')">Delete</button>` : ''}
                    <button type="button" class="btn btn-secondary" onclick="PawTracker.closeModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary">${isEdit ? 'Save' : 'Create'}</button>
                </div>
            </form>
        `;
        openModal(title, html);

        $('#invoice-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = Object.fromEntries(fd.entries());
            if (!obj.clientId || !obj.amount || !obj.date) return;
            obj.amount = parseFloat(obj.amount);

            if (isEdit) {
                Object.assign(invoice, obj);
            } else {
                obj.id = uid();
                DATA.invoices.push(obj);
            }
            saveData(DATA);
            closeModal();
            toast(isEdit ? 'Invoice updated' : 'Invoice created');
            renderView();
        });
    }

    async function deleteInvoice(id) {
        const ok = await confirmDialog('Delete Invoice', 'Are you sure you want to delete this invoice?');
        if (!ok) return;
        DATA.invoices = DATA.invoices.filter(i => i.id !== id);
        saveData(DATA);
        closeModal();
        toast('Invoice deleted');
        renderView();
    }

    function editRates() {
        const html = `
            <form id="rates-form">
                <div class="form-group">
                    <label>Walk (per visit)</label>
                    <input type="number" name="walk" min="0" step="0.01" value="${DATA.rates.walk}">
                </div>
                <div class="form-group">
                    <label>Sitting (per visit)</label>
                    <input type="number" name="sit" min="0" step="0.01" value="${DATA.rates.sit}">
                </div>
                <div class="form-group">
                    <label>Overnight (per night)</label>
                    <input type="number" name="overnight" min="0" step="0.01" value="${DATA.rates.overnight}">
                </div>
                <div class="form-group">
                    <label>Drop-in (per visit)</label>
                    <input type="number" name="dropin" min="0" step="0.01" value="${DATA.rates.dropin}">
                </div>
                <div class="form-actions">
                    <button type="button" class="btn btn-secondary" onclick="PawTracker.closeModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save Rates</button>
                </div>
            </form>
        `;
        openModal('Edit Rates', html);

        $('#rates-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            DATA.rates.walk = parseFloat(fd.get('walk')) || 0;
            DATA.rates.sit = parseFloat(fd.get('sit')) || 0;
            DATA.rates.overnight = parseFloat(fd.get('overnight')) || 0;
            DATA.rates.dropin = parseFloat(fd.get('dropin')) || 0;
            saveData(DATA);
            closeModal();
            toast('Rates updated');
            renderView();
        });
    }

    // ══════════════════════════════════════════════════════════
    // ── EXPORT / IMPORT ──────────────────────────────────────
    // ══════════════════════════════════════════════════════════
    $('#btn-export').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(DATA, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pawtracker-backup-${todayStr()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast('Data exported');
    });

    $('#btn-import').addEventListener('click', () => {
        $('#import-file').click();
    });

    $('#import-file').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const imported = JSON.parse(ev.target.result);
                const ok = await confirmDialog('Import Data', 'This will replace all current data. Are you sure?');
                if (!ok) return;
                DATA = { ...DEFAULT_DATA, ...imported };
                saveData(DATA);
                toast('Data imported successfully');
                renderView();
            } catch (err) {
                toast('Invalid file format');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    // ══════════════════════════════════════════════════════════
    // ── PUBLIC API (for inline onclick handlers) ─────────────
    // ══════════════════════════════════════════════════════════
    window.PawTracker = {
        nav: (view, state) => navigateTo(view, state),
        closeModal,

        // Dashboard
        quickAddAppt: () => openApptForm(),
        quickAddClient: () => openClientForm(),
        quickAddDog: () => openDogForm(),

        // Clients
        viewClient: (id) => navigateTo('clients', { id }),
        editClient: (id) => openClientForm(getClient(id)),
        deleteClient,
        filterClients,

        // Dogs
        viewDog: (id) => navigateTo('dogs', { id }),
        editDog: (id) => openDogForm(getDog(id)),
        deleteDog,
        addDogForClient: (clientId) => openDogForm(null, clientId),
        bookForDog: (dogId) => openApptForm(null, todayStr()),
        filterDogs,

        // Schedule
        editAppt: (id) => {
            const appt = DATA.appointments.find(a => a.id === id);
            if (appt) openApptForm(appt);
        },
        deleteAppt,
        schedPrev: () => {
            const d = new Date(scheduleDate + 'T00:00:00');
            d.setDate(d.getDate() - 7);
            scheduleDate = d.toISOString().slice(0, 10);
            renderSchedule();
        },
        schedNext: () => {
            const d = new Date(scheduleDate + 'T00:00:00');
            d.setDate(d.getDate() + 7);
            scheduleDate = d.toISOString().slice(0, 10);
            renderSchedule();
        },
        schedSelectDate: (ds) => {
            scheduleDate = ds;
            renderSchedule();
        },

        // Billing
        setBillingTab: (tab) => { billingTab = tab; renderBilling(); },
        editRates,
        editInvoice: (id) => {
            const inv = DATA.invoices.find(i => i.id === id);
            if (inv) openInvoiceForm(inv);
        },
        deleteInvoice,
    };

    // ── Initial render ───────────────────────────────────────
    renderDashboard();

})();
