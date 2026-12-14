const ACCOUNTS = [
  { email: 'thabiso@surface.local', name: 'Thabiso Maboe', role: 'Duty · this shift' },
  { email: 'kholofelo@surface.local', name: 'Kholofelo Mabilo', role: 'Backup · this shift' },
  { email: 'megan@surface.local', name: 'Megan Wright', role: 'Control room' },
  { email: 'johan@surface.local', name: 'Johan Pretorius', role: 'Duty · next shift' },
  { email: 'elize@surface.local', name: 'Elize van der Merwe', role: 'Backup · next shift' },
];

const VIEWS = {
  queue: { hash: '/queue', label: 'Queue' },
  devices: { hash: '/devices', label: 'Buttons' },
  roster: { hash: '/roster', label: 'Shift' },
  report: { hash: '/report', label: 'Report' },
  bench: { hash: '/bench', label: 'Bench' },
};

const state = {
  user: null,
  context: null,
  view: 'queue',
  jobId: null,
  filter: 'open',
  flash: null,
  error: null,
  queue: null,
  jobPayload: null,
  devicesPayload: null,
  roster: null,
  report: null,
  bench: null,
};

const app = document.getElementById('app');

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function clock(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function when(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function ago(iso) {
  if (!iso) return '';
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 15) return 'just now';
  if (seconds < 60) return seconds + 's ago';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + ' min ago';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? hours + 'h ' + rest + 'm ago' : hours + 'h ago';
}

function formatSeconds(seconds) {
  if (seconds == null) return '—';
  if (seconds < 60) return seconds + 's';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? minutes + ' min ' + rest + 's' : minutes + ' min';
}

function roleLabel(role) {
  return { duty: 'Duty supervisor', backup: 'Backup supervisor', control: 'Control room' }[role] || role;
}

function shiftName(id) {
  if (id === 'shift-day') return 'Day shift';
  if (id === 'shift-night') return 'Night shift';
  return 'the previous shift';
}

function parseRoute() {
  const hash = (location.hash || '#/queue').replace(/^#/, '');
  const job = hash.match(/^\/jobs\/([^/]+)$/);
  if (job) return { view: 'job', jobId: decodeURIComponent(job[1]) };
  const found = Object.entries(VIEWS).find(([, view]) => view.hash === hash);
  return { view: found ? found[0] : 'queue', jobId: null };
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/auth/login') {
    state.user = null;
    state.context = null;
    render({ force: true });
    const error = new Error(data.error || 'Please sign in');
    error.status = 401;
    throw error;
  }
  if (!res.ok) {
    const error = new Error(data.error || 'Request failed');
    error.status = res.status;
    throw error;
  }
  return data;
}

function takeContext(data) {
  if (data && data.context) state.context = data.context;
}

async function refresh(opts = {}) {
  if (!state.user) {
    render({ force: true });
    return;
  }
  const route = state.view;
  let data;
  if (route === 'job') data = await api('/api/jobs/' + encodeURIComponent(state.jobId));
  else if (route === 'devices') data = await api('/api/devices');
  else if (route === 'roster') data = await api('/api/roster');
  else if (route === 'report') data = await api('/api/report');
  else if (route === 'bench') data = await api('/api/bench');
  else data = await api('/api/queue');

  takeContext(data);
  if (route === 'job') state.jobPayload = data;
  else if (route === 'devices') state.devicesPayload = data;
  else if (route === 'roster') state.roster = data;
  else if (route === 'report') state.report = data;
  else if (route === 'bench') state.bench = data;
  else state.queue = data;
  const paintKey = Math.floor(Date.now() / 60000) + '\n' + JSON.stringify(data);
  if (!opts.force && paintKey === state.paintKey) return;
  if (render({ force: Boolean(opts.force) })) state.paintKey = paintKey;
}

async function run(fn) {
  state.error = null;
  try {
    const data = await fn();
    takeContext(data);
    if (data && data.message) state.flash = data.message;
    await refresh({ force: true });
  } catch (error) {
    if (error.status === 401) return;
    state.error = error.message;
    render({ force: true });
  }
}

function bind() {
  app.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'login') {
      signIn(button.dataset.email, 'demo');
      return;
    }
    if (action === 'signin') {
      const form = button.closest('form');
      signIn(form.email.value, form.secret.value);
      return;
    }
    if (action === 'logout') {
      logout();
      return;
    }
    if (action === 'filter') {
      state.filter = button.dataset.filter;
      render();
      return;
    }
    if (action === 'accept') return run(() => api('/api/jobs/' + button.dataset.id + '/accept', { method: 'POST' }));
    if (action === 'reopen') return run(() => api('/api/jobs/' + button.dataset.id + '/reopen', { method: 'POST' }));
    if (action === 'press') {
      const body = { deviceId: button.dataset.device, kind: button.dataset.kind || 'request' };
      if (button.dataset.delay === '1') body.pressedAt = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      return run(() => api('/api/events', { method: 'POST', body }));
    }
    if (action === 'connectivity') {
      return run(() => api('/api/devices/' + button.dataset.device + '/connectivity', {
        method: 'POST',
        body: { connectivity: button.dataset.value },
      }));
    }
    if (action === 'return') return run(() => api('/api/devices/' + button.dataset.device + '/return', { method: 'POST' }));
    if (action === 'lookup') return run(() => api('/api/devices/' + button.dataset.device + '/lookup', { method: 'POST' }));
    if (action === 'handover') return run(() => api('/api/roster/handover', { method: 'POST' }));
    if (action === 'interval') {
      return run(() => api('/api/roster/interval', { method: 'POST', body: { seconds: Number(button.dataset.seconds) } }));
    }
    if (action === 'reset') {
      if (!confirm('Reset bench data to the start of the day shift?')) return;
      return run(() => api('/api/demo/reset', { method: 'POST' }));
    }
  });

  app.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.action) return;
    event.preventDefault();
    const action = form.dataset.action;
    if (action === 'login-form') {
      signIn(form.email.value, form.secret.value);
      return;
    }
    const id = form.dataset.id;
    if (action === 'assign') {
      return run(() => api('/api/jobs/' + id + '/assign', { method: 'POST', body: { assigneeId: new FormData(form).get('assigneeId') } }));
    }
    if (action === 'action') {
      return run(() => api('/api/jobs/' + id + '/actions', { method: 'POST', body: { note: new FormData(form).get('note') } }));
    }
    if (action === 'close') {
      const body = Object.fromEntries(new FormData(form).entries());
      body.debriefConfirmed = form.debriefConfirmed.checked;
      return run(() => api('/api/jobs/' + id + '/close', { method: 'POST', body }));
    }
    if (action === 'issue') {
      return run(() => api('/api/devices/' + id + '/issue', { method: 'POST', body: { employeeId: new FormData(form).get('employeeId') } }));
    }
    if (action === 'register') {
      const body = Object.fromEntries(new FormData(form).entries());
      body.kind = form.dataset.kind;
      return run(() => api('/api/devices', { method: 'POST', body }));
    }
  });

  window.addEventListener('hashchange', () => {
    const route = parseRoute();
    state.view = route.view;
    state.jobId = route.jobId;
    state.error = null;
    state.flash = null;
    if (state.user) refresh({ force: true }).catch(showError);
    else render({ force: true });
  });
}

function showError(error) {
  if (error.status === 401) return;
  state.error = error.message;
  render();
}

async function signIn(email, secret) {
  state.error = null;
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: { email, secret } });
    state.user = data.user;
    state.context = data.context;
    state.flash = null;
    const route = parseRoute();
    state.view = route.view === 'job' ? 'queue' : route.view;
    state.jobId = null;
    if (location.hash !== '#/queue' && state.view === 'queue') location.hash = '#/queue';
    await refresh({ force: true });
  } catch (error) {
    if (error.status === 401 && state.user) return;
    state.error = error.message;
    state.user = null;
    render();
  }
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.context = null;
  state.flash = null;
  render();
}

function render(opts = {}) {
  const focused = document.activeElement;
  const typing = focused && app.contains(focused) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName);
  if (!opts.force && typing && state.user) return false;

  const content = document.querySelector('.content');
  const scroll = content ? content.scrollTop : 0;
  document.title = 'Mine Connect' + (state.user ? ' — ' + (state.view === 'job' ? 'Request' : VIEWS[state.view].label) : '');
  app.innerHTML = state.user ? shell(viewBody()) : login();
  const next = document.querySelector('.content');
  if (next) next.scrollTop = scroll;
  return true;
}

function login() {
  return `
    <div class="login">
      <section class="hero">
        <img src="vest.png" alt="High-visibility vest with a two-button device labelled ALERT and OK" />
        <div class="veil"></div>
        <div class="caption">
          <p class="kicker">Surface pilot</p>
          <h1>One press. A named person answers.</h1>
          <p>The button asks for help. Mine Connect records who accepted, who is backup, and when the request is closed. A system receipt is not a person responding.</p>
        </div>
      </section>
      <section class="signin">
        <div class="brand-lockup">
          <div class="mark" aria-hidden="true"><i></i><i></i></div>
          <p class="word">MINE<br />CONNECT</p>
        </div>
        <p class="lede">Employee assistance for a surface facility. This copy runs on its own, separate from Hublio wellness.</p>
        ${state.error ? `<div class="error">${esc(state.error)}</div>` : ''}
        <form data-action="login-form">
          <label class="field"><span>Work email</span><input name="email" type="email" autocomplete="username" required value="thabiso@surface.local" /></label>
          <label class="field"><span>Secret</span><input name="secret" type="password" autocomplete="current-password" required value="demo" /></label>
          <button class="btn primary block" type="submit">Sign in</button>
        </form>
        <div class="accounts">
          ${ACCOUNTS.map((account) => `
            <button class="account" type="button" data-action="login" data-email="${esc(account.email)}">
              <span><b>${esc(account.name)}</b><small>${esc(account.email)}</small></span>
              <small>${esc(account.role)}</small>
            </button>`).join('')}
        </div>
        <p class="fine">Demo secret: <strong>demo</strong>. ${esc('Emergency calls, underground use and hazardous areas are outside this trial.')}</p>
      </section>
    </div>`;
}

function shell(body) {
  const ctx = state.context;
  const nav = ctx ? ctx.nav : { open: 0, escalated: 0, held: 0 };
  const links = [
    ['queue', 'Queue', nav.open],
    ['bench', 'Bench', nav.held],
    ['devices', 'Buttons', null],
    ['roster', 'Shift', null],
    ['report', 'Report', null],
  ];
  return `
    <div class="shell">
      <aside class="side">
        <div class="brand-lockup">
          <div class="mark" aria-hidden="true"><i></i><i></i></div>
          <p class="word">MINE<br />CONNECT</p>
        </div>
        <div class="tape" aria-hidden="true"></div>
        <nav class="nav">
          ${links.map(([id, label, count]) => `
            <a href="#${VIEWS[id].hash}" class="${state.view === id ? 'active' : ''}">
              <span>${label}</span>
              ${count ? `<span class="count">${count}</span>` : count === 0 ? `<span class="count quiet">0</span>` : ''}
            </a>`).join('')}
        </nav>
        <div class="side-user">
          <p class="who">${esc(state.user.name)}</p>
          <p class="role-pill">${esc(roleLabel(state.user.role))}${ctx && ctx.onShift ? '' : ' · off shift'}</p>
          <button class="btn small" type="button" data-action="logout">Sign out</button>
          <p class="scope">${esc(ctx ? ctx.scope : '')}</p>
        </div>
      </aside>
      <div class="main">
        ${topbar()}
        ${state.flash ? `<div class="flash" role="status">${esc(state.flash)}</div>` : ''}
        ${state.error ? `<div class="error" role="alert">${esc(state.error)}</div>` : ''}
        <div class="content">${body}</div>
      </div>
    </div>`;
}

function topbar() {
  const ctx = state.context;
  const titles = {
    queue: 'Live queue',
    job: state.jobId || 'Request',
    devices: 'Button register',
    roster: 'Shift roster',
    report: 'Shift report',
    bench: 'Bench test',
  };
  return `
    <header class="top">
      <div>
        <p class="kicker">${esc(ctx ? ctx.siteName : 'Surface facility')}</p>
        <h1>${esc(titles[state.view] || 'Mine Connect')}</h1>
      </div>
      ${ctx ? `
        <div class="shift-chip">
          <b>${esc(ctx.shift.name)}</b>
          <span>${esc(ctx.shift.window)} · Duty ${esc(ctx.shift.duty)} · Backup ${esc(ctx.shift.backup)}</span>
        </div>` : ''}
    </header>`;
}

function viewBody() {
  if (state.view === 'job') return jobView();
  if (state.view === 'devices') return devicesView();
  if (state.view === 'roster') return rosterView();
  if (state.view === 'report') return reportView();
  if (state.view === 'bench') return benchView();
  return queueView();
}

function queueView() {
  const data = state.queue;
  if (!data) return '<p>Loading the queue…</p>';
  const jobs = data.jobs || [];
  const filters = [
    ['open', 'Open', jobs.filter((job) => job.status !== 'closed').length],
    ['escalated', 'Needs a person', jobs.filter((job) => job.status !== 'closed' && !job.acceptedAt).length],
    ['overdue', 'Overdue', jobs.filter((job) => job.overdue).length],
    ['closed', 'Closed', jobs.filter((job) => job.status === 'closed').length],
    ['all', 'All', jobs.length],
  ];
  const shown = filterJobs(jobs);
  return `
    <p class="sub">A press opens one request for the duty supervisor. If nobody accepts within ${formatSeconds(data.context.escalationSeconds)}, the backup is flagged. The system receipt is not a person responding.</p>
    <div class="filters">
      ${filters.map(([id, label, count]) => `
        <button class="btn small" type="button" data-action="filter" data-filter="${id}" aria-pressed="${state.filter === id}">
          ${label} ${count}
        </button>`).join('')}
    </div>
    ${shown.length ? `<div class="cards">${shown.map(card).join('')}</div>` : `<div class="empty">Nothing in this view. Presses from the surface buttons land on the open queue.</div>`}`;
}

function filterJobs(jobs) {
  if (state.filter === 'escalated') return jobs.filter((job) => job.status !== 'closed' && !job.acceptedAt);
  if (state.filter === 'overdue') return jobs.filter((job) => job.overdue);
  if (state.filter === 'closed') return jobs.filter((job) => job.status === 'closed');
  if (state.filter === 'all') return jobs;
  return jobs.filter((job) => job.status !== 'closed');
}

function card(job) {
  const where = job.employeeId ? esc(job.employeeId) : esc(job.location ? job.location.label : job.deviceId);
  return `
    <article class="card ${job.stamp === 'Escalated' ? 'escalated' : ''}">
      <div class="card-top">
        <p class="kicker">${esc(job.requestType)} · ${esc(job.deviceId)}</p>
        <div class="stamps">
          <span class="stamp ${esc(stampClass(job))}">${esc(job.stamp)}</span>
          ${job.overdue ? '<span class="stamp overdue">Overdue</span>' : ''}
          ${job.delayed ? '<span class="stamp waiting">Delayed</span>' : ''}
        </div>
      </div>
      <h2>${where}</h2>
      ${locationLine(job.location)}
      ${job.handedFrom ? `<p class="sub">Handed over from ${esc(shiftName(job.handedFrom))}.</p>` : ''}
      <dl class="facts">
        <div><dt>System</dt><dd>Received ${esc(clock(job.receivedAt))} · ${esc(ago(job.receivedAt))}</dd></div>
        <div><dt>Person</dt><dd class="${job.acceptedBy ? '' : 'warn'}">${job.acceptedBy ? 'Accepted by ' + esc(job.acceptedBy) + ' · ' + esc(ago(job.acceptedAt)) : 'No one has accepted'}</dd></div>
      </dl>
      ${job.pressCount > 1 ? `<p class="sub">${job.pressCount} presses, one job.</p>` : ''}
      ${job.escalatedAt && job.acceptedBy ? `<p class="sub">Backup was flagged before someone accepted.</p>` : ''}
      ${job.escalatedTo && !job.acceptedBy ? `<p class="note">Backup notified · ${esc(job.escalatedTo)}</p>` : ''}
      <div class="card-actions">
        ${job.permissions.accept ? `<button class="btn primary" type="button" data-action="accept" data-id="${esc(job.id)}">Accept request</button>` : ''}
        <a href="#/jobs/${encodeURIComponent(job.id)}">Open ${esc(job.id)}</a>
      </div>
    </article>`;
}

function stampClass(job) {
  if (job.status === 'closed') return 'closed';
  if (!job.acceptedAt && job.escalatedAt) return 'escalated';
  if (job.acceptedAt) return 'accepted';
  return 'waiting';
}

function locationLine(location) {
  if (!location) return '';
  const cls = location.status === 'known' ? '' : location.status;
  const extra = location.status === 'stale'
    ? esc([location.label, location.detail].filter(Boolean).join(' · '))
    : esc(location.detail || '');
  const label = location.status === 'known' ? esc(location.source) : location.status === 'stale' ? 'Stale location' : 'Location unavailable';
  return `<p class="loc ${cls}">${label}${extra ? ' · ' + extra : ''}${location.at ? ' · ' + esc(ago(location.at)) : ''}</p>`;
}

function jobView() {
  const payload = state.jobPayload;
  if (!payload || !payload.job || payload.job.id !== state.jobId) return '<p>Loading the request…</p>';
  const job = payload.job;
  const outcomes = (job.source === 'wearable'
    ? ['Assistance provided', 'Could not assist', 'No longer needed']
    : ['Supplies delivered', 'Could not deliver', 'No longer needed']);
  return `
    <div class="stages">
      ${job.stages.map((stage) => `
        <div class="stage ${esc(stage.state)}">
          <b>${esc(stage.label)}</b>
          <span>${esc(stageWord(stage.state))}</span>
        </div>`).join('')}
    </div>
    <div class="split">
      <section class="panel">
        <div class="row-between">
          <div>
            <p class="kicker">${esc(job.requestType)} · ${esc(job.source === 'wearable' ? 'Bench wearable' : 'Fixed button')}</p>
            <h2 style="font-family:var(--cond);font-size:40px;margin:4px 0;">${esc(job.employeeId || (job.location && job.location.label) || job.deviceId)}</h2>
          </div>
          <div class="stamps">
            <span class="stamp ${esc(stampClass(job))}">${esc(job.stamp)}</span>
            ${job.overdue ? '<span class="stamp overdue">Overdue</span>' : ''}
          </div>
        </div>
        ${locationLine(job.location)}
        ${job.latestLocation && job.latestLocation.at !== (job.location && job.location.at) ? `<p class="sub">Latest lookup: ${esc(job.latestLocation.label)} · ${esc(job.latestLocation.status)} · ${esc(ago(job.latestLocation.at))}. The press kept the earlier location.</p>` : ''}
        <p class="sub">${esc(job.deviceLabel)} · ${esc(job.deviceId)} · connectivity ${esc(job.connectivity)} · ${job.pressCount} press${job.pressCount === 1 ? '' : 'es'}</p>
        ${job.delayed ? '<p class="note">This event arrived late and is flagged delayed.</p>' : ''}
        <h3 class="section-title">What happened</h3>
        <ol class="timeline">
          ${job.timeline.map((entry) => `
            <li>
              <time>${esc(clock(entry.at))}</time>
              <span>${esc(entry.text)}</span>
            </li>`).join('')}
        </ol>
      </section>
      <aside class="panel">
        <h3>Who is responsible</h3>
        <div class="person-block">
          <dt>System receipt</dt>
          <dd>${esc(when(job.receivedAt))}</dd>
          <p class="sub">This does not mean someone is on the way.</p>
        </div>
        <div class="person-block">
          <dt>Supervisor</dt>
          <dd class="${job.acceptedBy ? '' : 'warn'}">${job.acceptedBy ? esc(job.acceptedBy) + ' · ' + esc(ago(job.acceptedAt)) : 'No person yet'}</dd>
          ${!job.acceptedBy ? `<p class="sub">Duty this shift: ${esc(state.context.shift.duty)}</p>` : ''}
        </div>
        <div class="person-block">
          <dt>Backup</dt>
          <dd>${job.escalatedTo ? esc(job.escalatedTo) + ' · notified ' + esc(ago(job.escalatedAt)) : 'Not flagged. ' + esc(state.context.shift.backup) + ' is the named backup.'}</dd>
        </div>
        <div class="person-block">
          <dt>Assigned</dt>
          <dd>${job.assignedTo ? esc(job.assignedTo) : 'Nobody yet'}</dd>
        </div>
        ${job.status === 'closed' ? `
          <div class="person-block">
            <dt>Closed</dt>
            <dd>${esc(job.outcome)} · ${esc(job.closedBy)}</dd>
            <p class="sub">${esc(when(job.closedAt))}${job.debriefConfirmed ? ' · Confirmed at the debrief.' : ''}</p>
            ${job.closeNote ? `<p>${esc(job.closeNote)}</p>` : ''}
          </div>
          ${job.permissions.reopen ? `<button class="btn" type="button" data-action="reopen" data-id="${esc(job.id)}">Reopen</button>` : ''}
        ` : ''}
        ${job.permissions.accept ? `<button class="btn primary" type="button" data-action="accept" data-id="${esc(job.id)}" style="width:100%;margin-top:12px;">Accept request</button>` : ''}
        ${!state.context.onShift && job.status !== 'closed' ? `<p class="note">You are not on ${esc(state.context.shift.name)}. You can read this request. The duty supervisor or control room acts on it.</p>` : ''}
        ${job.permissions.work ? workForms(job, payload.team, outcomes) : ''}
      </aside>
    </div>`;
}

function stageWord(stageState) {
  return {
    done: 'Done',
    current: 'Now',
    waiting: 'Waiting',
    skipped: 'Not needed',
    attention: 'Check location',
  }[stageState] || stageState;
}

function workForms(job, team, outcomes) {
  return `
    <form data-action="assign" data-id="${esc(job.id)}" style="margin-top:14px;">
      <label class="field"><span>Assign</span>
        <select name="assigneeId">
          ${team.map((person) => `<option value="${esc(person.id)}" ${person.id === job.assignedToId ? 'selected' : ''}>${esc(person.name)}</option>`).join('')}
        </select>
      </label>
      <button class="btn" type="submit">Save assignment</button>
    </form>
    <form data-action="action" data-id="${esc(job.id)}" style="margin-top:12px;">
      <label class="field"><span>Action taken</span><textarea name="note" maxlength="500" placeholder="What was arranged"></textarea></label>
      <button class="btn" type="submit">Add action</button>
    </form>
    <form data-action="close" data-id="${esc(job.id)}" style="margin-top:12px;">
      <label class="field"><span>Outcome</span>
        <select name="outcome">${outcomes.map((outcome) => `<option>${esc(outcome)}</option>`).join('')}</select>
      </label>
      <label class="field"><span>Note</span><textarea name="note" maxlength="500" placeholder="Optional"></textarea></label>
      <label class="checkline"><input type="checkbox" name="debriefConfirmed" /> Worker confirmed receipt at the debrief</label>
      <button class="btn primary" type="submit">Close request</button>
    </form>`;
}

function devicesView() {
  const data = state.devicesPayload;
  if (!data) return '<p>Loading the register…</p>';
  const fixed = data.devices.filter((device) => device.kind === 'fixed');
  const wearable = data.devices.filter((device) => device.kind === 'wearable');
  return `
    <p class="sub">Each fixed button is linked to one request type, one facility and the shift team. Wearables are a bench comparison: issue and return them against a test identifier.</p>
    <h2 class="section-title">Fixed buttons</h2>
    <div class="device-list">${fixed.map(deviceCard).join('')}</div>
    <h2 class="section-title">Wearables</h2>
    <p class="sub">Names stay in the mine’s own systems. This register keeps the test identifier only. No audio. No continuous tracking.</p>
    <div class="device-list">${wearable.map(deviceCard).join('')}</div>
    ${data.canRegister ? registerForms(data.facilities) : ''}
  `;
}

function deviceCard(device) {
  const place = device.kind === 'fixed'
    ? esc(device.facilityName || 'No facility') + ' · ' + esc(device.requestType)
    : device.employeeId ? 'Issued to ' + esc(device.employeeId) : 'In stores';
  return `
    <article class="device">
      <div>
        <p class="kicker">${esc(device.kind)} · ${esc(device.label)}</p>
        <h3>${esc(device.id)}</h3>
        <p>${place}</p>
        ${device.kind === 'fixed' ? `<p class="sub">${esc(device.facilityArea || '')}</p>` : locationLine(device.location)}
        <p class="sub">${esc(device.note || '')}</p>
        <p>Connectivity <span class="conn ${esc(device.connectivity)}">${esc(device.connectivity)}</span>
          ${device.held ? ' · ' + device.held + ' press' + (device.held === 1 ? '' : 'es') + ' held on the device' : ''}
          ${device.openJobId ? ' · open ' + esc(device.openJobId) : ''}
        </p>
        ${device.kind === 'wearable' && device.custody.length ? `<p class="sub">Last custody: ${esc(device.custody[device.custody.length - 1].action)} ${esc(device.custody[device.custody.length - 1].employeeId)} · ${esc(when(device.custody[device.custody.length - 1].at))}</p>` : ''}
      </div>
      <div class="inline" style="align-items:flex-start;">
        <button class="btn small" type="button" data-action="connectivity" data-device="${esc(device.id)}" data-value="${device.connectivity === 'online' ? 'offline' : 'online'}">
          ${device.connectivity === 'online' ? 'Mark offline' : 'Mark online'}
        </button>
        ${device.kind === 'wearable' && state.user.role === 'control' && device.employeeId ? `<button class="btn small" type="button" data-action="return" data-device="${esc(device.id)}">Return</button>` : ''}
        ${device.kind === 'wearable' && state.context.onShift ? `<button class="btn small" type="button" data-action="lookup" data-device="${esc(device.id)}">Refresh lookup</button>` : ''}
      </div>
      ${device.kind === 'wearable' && state.user.role === 'control' && !device.employeeId ? `
        <form data-action="issue" data-id="${esc(device.id)}" style="grid-column:1 / -1;" class="inline">
          <input class="grow" name="employeeId" placeholder="TEST-2048" aria-label="Test identifier" />
          <button class="btn" type="submit">Issue</button>
        </form>` : ''}
    </article>`;
}

function registerForms(facilities) {
  return `
    <div class="forms-2">
      <form class="panel" data-action="register" data-kind="fixed">
        <h3>Register a fixed button</h3>
        <label class="field"><span>Facility</span>
          <select name="facilityId">${facilities.map((facility) => `<option value="${esc(facility.id)}">${esc(facility.name)}</option>`).join('')}</select>
        </label>
        <label class="field"><span>Request type</span><input name="requestType" value="Request supplies" maxlength="60" /></label>
        <button class="btn primary" type="submit">Add button</button>
      </form>
      <form class="panel" data-action="register" data-kind="wearable">
        <h3>Register a wearable</h3>
        <p class="sub">For the bench comparison. It stays in stores until you issue it.</p>
        <button class="btn" type="submit">Add vest button</button>
      </form>
    </div>`;
}

function rosterView() {
  const data = state.roster;
  if (!data) return '<p>Loading the roster…</p>';
  return `
    <p class="sub">The duty supervisor accepts requests. The backup is named in advance. Unresolved work moves to the next shift instead of disappearing.</p>
    <div class="shifts">
      ${data.shifts.map((shift) => `
        <article class="shift-card ${shift.current ? 'current' : ''}">
          <p class="kicker">${shift.current ? 'On now' : 'Next'}</p>
          <h3>${esc(shift.name)}</h3>
          <p>${esc(shift.window)}</p>
          <p><b>Duty</b> ${esc(shift.duty)}</p>
          <p><b>Backup</b> ${esc(shift.backup)}</p>
        </article>`).join('')}
    </div>
    ${data.canManage ? `
      <h2 class="section-title">Handover</h2>
      <p>${data.unresolved} unresolved request${data.unresolved === 1 ? '' : 's'} on this shift.</p>
      <button class="btn primary" type="button" data-action="handover">Hand unresolved requests to ${esc(data.nextShift)}</button>
      <h2 class="section-title">Agreed interval</h2>
      <p class="sub">If the duty supervisor does not accept within this interval, the backup is flagged. The bench default is 60 seconds so the path can be seen. A live site would set its own interval.</p>
      <div class="inline">
        ${[60, 180, 900].map((seconds) => `
          <button class="btn ${state.context.escalationSeconds === seconds ? 'primary' : ''}" type="button" data-action="interval" data-seconds="${seconds}">
            ${formatSeconds(seconds)}
          </button>`).join('')}
      </div>
      <p class="sub">Current interval: ${formatSeconds(state.context.escalationSeconds)}.</p>
    ` : `<p class="note">Handover and the interval are set by the control room.</p>`}
    <h2 class="section-title">Recent handovers</h2>
    ${data.handoverLog.length ? `<ul class="log">${data.handoverLog.map((entry) => `<li>${esc(when(entry.at))} · ${esc(entry.from)} to ${esc(entry.to)} · ${entry.jobs} unresolved · ${esc(entry.byName)}</li>`).join('')}</ul>` : '<p class="sub">None this session.</p>'}
  `;
}

function reportView() {
  const data = state.report;
  if (!data) return '<p>Loading the report…</p>';
  const totals = data.totals;
  return `
    <p class="sub">Facilities, device IDs, test identifiers and the staff who responded. Worker names are not in this report.</p>
    <div class="stats">
      <div class="stat"><b>${totals.presses}</b><span>Presses this shift</span></div>
      <div class="stat"><b>${totals.outstanding}</b><span>Still open</span></div>
      <div class="stat"><b>${formatSeconds(totals.medianResponseSeconds)}</b><span>Median time to a person</span></div>
      <div class="stat"><b>${totals.closed}</b><span>Closed</span></div>
    </div>
    <div class="checks">
      ${data.checks.map((check) => {
        const mark = check.pass === true ? ['pass', 'Met'] : check.pass === false ? ['miss', 'Watch'] : ['wait', 'Not yet'];
        return `<article class="check"><div class="badge ${mark[0]}">${mark[1]}</div><div><b>${esc(check.title)}</b><div class="sub">${esc(check.detail)}</div></div></article>`;
      }).join('')}
    </div>
    <div class="inline" style="margin-bottom:14px;">
      <a class="btn primary" href="/api/report.csv">Download shift CSV</a>
      ${data.canReset ? '<button class="btn" type="button" data-action="reset">Reset bench data</button>' : ''}
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Request</th><th>Where</th><th>System</th><th>Person</th><th>Response</th><th>Outcome</th></tr></thead>
        <tbody>
          ${data.rows.map((row) => `
            <tr>
              <td><a href="#/jobs/${encodeURIComponent(row.id)}">${esc(row.id)}</a><div class="sub">${esc(row.requestType)} · ${esc(row.deviceId)}</div></td>
              <td>${esc(row.where)}${row.handedFrom ? '<div class="sub">Handed in</div>' : ''}</td>
              <td>${esc(clock(row.receivedAt))}${row.delayed ? '<div class="sub">Delayed</div>' : ''}</td>
              <td>${row.acceptedBy ? esc(row.acceptedBy) : '<span class="warn">Waiting</span>'}${row.escalated ? '<div class="sub">Backup flagged</div>' : ''}</td>
              <td>${row.responseSeconds == null ? '—' : esc(formatSeconds(row.responseSeconds))}</td>
              <td>${row.outcome ? esc(row.outcome) : row.overdue ? 'Overdue' : row.status === 'closed' ? 'Closed' : 'Open'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="fine">Held on a device: ${totals.held}. Repeat presses: ${totals.duplicates}. OK checks: ${totals.okChecks}. Connected presses within 30 seconds: ${totals.within30} of ${totals.live}. This report does not establish emergency reliability or underground suitability.</p>
  `;
}

function benchView() {
  const data = state.bench;
  if (!data) return '<p>Loading the bench…</p>';
  const fixed = data.devices.filter((device) => device.kind === 'fixed');
  const vest = data.devices.find((device) => device.id === 'FLIC-2-01') || data.devices.find((device) => device.kind === 'wearable' && device.employeeId);
  return `
    <p class="sub">Stand-in for a button event. No gateway is connected. Every press is written to the test log, including presses held while a device is offline.</p>
    <h2 class="section-title">Pilot path · request supplies</h2>
    <div class="plates">
      ${fixed.map((device) => `
        <div>
          <button class="plate" type="button" data-action="press" data-device="${esc(device.id)}" data-kind="request">
            <span class="kicker" style="color:#3d4030;">${esc(device.connectivity)}</span>
            <span class="big">${esc(device.requestType)}</span>
            <span class="meta">${esc(device.facilityName || device.label)}</span>
            <span class="meta">${esc(device.id)}${device.openJobId ? ' · ' + esc(device.openJobId) + ' already open' : ''}</span>
          </button>
          <div class="plate-tools">
            <button class="btn small" type="button" data-action="press" data-device="${esc(device.id)}" data-delay="1">Send a press timestamped 2 min ago</button>
            <button class="btn small" type="button" data-action="connectivity" data-device="${esc(device.id)}" data-value="${device.connectivity === 'online' ? 'offline' : 'online'}">
              ${device.connectivity === 'online' ? 'Mark offline' : 'Mark online'}
            </button>
          </div>
        </div>`).join('')}
    </div>
    <p class="note">The button cannot tell the worker that a person is coming. If nobody responds, use the site’s existing reporting channel.</p>
    <h2 class="section-title">Bench comparison · vest button</h2>
    <div class="panel wear-grid">
      <div class="puck" aria-label="Vest device">
        <button type="button" data-action="press" data-device="${vest ? esc(vest.id) : ''}" data-kind="alert" ${vest && vest.employeeId ? '' : 'disabled'}>ALERT</button>
        <button type="button" data-action="press" data-device="${vest ? esc(vest.id) : ''}" data-kind="ok" ${vest && vest.employeeId ? '' : 'disabled'}>OK</button>
      </div>
      <div>
        <p class="kicker">Not the pilot path</p>
        <h3>${vest ? esc(vest.id) : 'No wearable issued'}</h3>
        <p>${vest && vest.employeeId ? 'Issued to ' + esc(vest.employeeId) + '.' : 'Issue a wearable on the Buttons page before using ALERT or OK.'}</p>
        ${vest ? locationLine(vest.location) : ''}
        <p>ALERT opens an assistance request. OK records a status and does not open a job. This device cannot confirm that a supervisor accepted. Treat any light or buzz on a future device as unproven until a live test shows what it means.</p>
        ${vest && vest.employeeId ? `<button class="btn small" type="button" data-action="lookup" data-device="${esc(vest.id)}">Refresh permitted lookup</button>` : ''}
      </div>
    </div>
    <h2 class="section-title">Test log</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Event</th><th>Where</th><th>Pressed</th><th>On the platform</th><th>Result</th></tr></thead>
        <tbody>
          ${(data.events || []).map((event) => `
            <tr>
              <td>${esc(event.id)}<div class="sub">${esc(event.deviceId)}</div></td>
              <td>${esc(event.where || '')}</td>
              <td>${esc(clock(event.pressedAt))}</td>
              <td>${event.receivedAt ? esc(clock(event.receivedAt)) : 'Not yet'}${event.delayed ? '<div class="sub">Delayed</div>' : ''}</td>
              <td>${esc(event.note || event.result || '')}${event.jobId ? '<div><a href="#/jobs/' + encodeURIComponent(event.jobId) + '">' + esc(event.jobId) + '</a></div>' : ''}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

async function boot() {
  bind();
  const route = parseRoute();
  state.view = route.view;
  state.jobId = route.jobId;
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    state.context = data.context;
    await refresh({ force: true });
  } catch (error) {
    state.user = null;
    render({ force: true });
  }
  setInterval(() => {
    if (!state.user) return;
    const focused = document.activeElement;
    if (focused && app.contains(focused) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName)) return;
    refresh().catch(() => {});
  }, 4000);
}

boot();
