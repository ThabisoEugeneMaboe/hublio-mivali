const API = '/api';
const app = document.querySelector('#app');
const brand = `<div class="brand"><img src="mivali-logo.png" alt="Mivali" class="brand-logo" /></div>`;

let me = null;
let diary = null;
let screen = 'home';
let openId = '';
let notice = '';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) {
    location.href = 'login.html';
    throw new Error('Please sign in');
  }
  if (!res.ok) throw new Error(body.error || 'Request failed');
  return body;
}

function formatDate(value) {
  if (!value) return '';
  const date = String(value).length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

function responseLabel(event) {
  if (event.status === 'cancelled') return 'Cancelled';
  if (event.response === 'notice') return 'Notice only';
  if (event.response === 'rsvp') return 'RSVP';
  if (event.response === 'consent') return 'Consent form';
  return 'RSVP and consent';
}

function eventById(id) {
  return (diary?.events || []).find((event) => event.id === id) || null;
}

function shell(content) {
  const staff = me?.role === 'teacher' || me?.role === 'admin';
  if (!staff) {
    return `<div class="phone-wrap"><div class="phone edu-phone"><div class="phone-head">${brand}<span class="avatar">★</span></div><div class="phone-content">${content}<p class="edu-phone-foot"><a href="myedu.html">MY-EDU</a> · <button class="link" type="button" onclick="logout()">Sign out</button></p></div></div></div>`;
  }
  return `<div class="shell"><aside class="sidebar">${brand}<nav class="nav"><button onclick="location.href='dashboard.html'">▦ &nbsp; Wellness</button><button class="active">🗓 &nbsp; School Diary</button><button onclick="location.href='myedu.html'">📚 &nbsp; MY-EDU</button></nav><div class="profile"><span class="avatar">👩</span><div><b>${esc(me?.name)}</b><br><small>${esc(me?.role)}</small><br><button class="link" onclick="logout()">Sign out</button></div></div></aside><main class="main">${content}</main></div>`;
}

function downloadFile(name, mime, bytes, text) {
  const blob = text != null
    ? new Blob([text], { type: mime || 'text/plain' })
    : new Blob([bytes], { type: mime || 'application/octet-stream' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name || 'form.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

function downloadForm(form) {
  if (!form) return;
  if (form.data) {
    const binary = atob(form.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    downloadFile(form.fileName, form.mime, bytes);
    return;
  }
  downloadFile(form.fileName || 'permission-form.txt', 'text/plain', null, form.body || '');
}

window.downloadStored = (name, mime, data) => {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  downloadFile(name, mime, bytes);
};

function childLine(child, event) {
  const parts = [];
  if (event.needsRsvp) parts.push(child.rsvp ? (child.rsvp.status === 'attending' ? 'Attending' : 'Can’t attend') : 'RSVP outstanding');
  if (event.needsConsent) parts.push(child.consent ? 'Form received' : 'Form outstanding');
  return parts.join(' · ');
}

function parentHome() {
  const notes = diary.notifications || [];
  const noteBlock = notes.length
    ? `<section class="panel"><h3>Notices</h3>${notes.map((item) => `<article class="edu-blue-item"><strong>${esc(item.title)}</strong><small>${esc(formatDate(item.createdAt))}${item.readAt ? '' : ' · new'}</small><p>${esc(item.body)}</p>${item.readAt ? '' : `<button class="btn btn-light btn-sm" type="button" onclick="readNote('${esc(item.id)}')">Mark as read</button>`}</article>`).join('')}</section>`
    : '';
  const cards = (diary.events || []).map((event) => {
    const children = (event.children || []).map((child) => `<small>${esc(child.name)} · ${esc(childLine(child, event) || 'No action needed')}</small>`).join('');
    return `<button class="edu-card" type="button" onclick="openEvent('${esc(event.id)}')"><span class="diary-pill ${event.status === 'cancelled' ? 'off' : ''}">${esc(responseLabel(event))}</span><strong>${esc(event.title)}</strong><small>${esc(formatDate(event.date))}${event.time ? ` · ${esc(event.time)}` : ''}${event.venue ? ` · ${esc(event.venue)}` : ''}</small><small>${esc(event.audienceLabel)}</small>${children}</button>`;
  }).join('');
  return `<div class="topbar"><div><span class="eyebrow">${esc(diary.school)} · School Diary</span><h1>${esc(me.name.split(' ')[0])}, your school diary</h1><p>Events for your linked children. Reply, return a form, and find your copies under My Forms.</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${noteBlock}<div class="edu-card-actions" style="margin:12px 0"><button class="btn btn-light" type="button" onclick="openForms()">My Forms</button></div><h2 class="edu-section">Upcoming</h2><div class="edu-cards">${cards || '<section class="panel"><h3>Nothing for your children yet</h3><p>When the school publishes an event for their grade or class, it appears here.</p></section>'}</div>`;
}

function childActions(event, child) {
  const rsvp = event.needsRsvp ? `<div class="edu-actions"><button class="btn ${child.rsvp?.status === 'attending' ? 'btn-primary' : 'btn-light'} btn-sm" type="button" onclick="sendRsvp(${child.id}, 'attending')">I’ll attend</button><button class="btn ${child.rsvp?.status === 'absent' ? 'btn-primary' : 'btn-light'} btn-sm" type="button" onclick="sendRsvp(${child.id}, 'absent')">I can’t attend</button></div><div class="field"><label>PRIVATE NOTE FOR THE SCHOOL</label><textarea id="note-${child.id}" rows="2" placeholder="For example, please offer another meeting time">${esc(child.rsvp?.note || '')}</textarea></div>` : '';
  const form = event.needsConsent ? `<div class="edu-actions"><button class="btn btn-light btn-sm" type="button" onclick="downloadEventForm()">Download form</button></div><div class="field"><label>SIGNED FORM FOR ${esc(child.name.toUpperCase())}</label><input id="file-${child.id}" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/*" /></div><button class="btn btn-primary btn-sm" type="button" onclick="sendConsent(${child.id})">${child.consent ? 'Replace signed form' : 'Upload signed form'}</button>${child.consent ? `<p class="edu-notice">Received for ${esc(child.name)} on ${esc(formatDate(child.consent.submittedAt))}.</p>` : ''}` : '';
  return `<section class="diary-child"><h3>${esc(child.name)}</h3><p>${esc(child.grade)} · ${esc(child.className)}</p><p>${esc(childLine(child, event) || 'No reply is needed for this child.')}</p>${rsvp}${form}</section>`;
}

function parentEvent(event) {
  const deadline = event.deadline ? `<p><b>Respond by</b> ${esc(formatDate(event.deadline))}</p>` : '';
  return `<button class="back" type="button" onclick="closeEvent()">←</button><div class="topbar"><div><span class="eyebrow">${esc(event.audienceLabel)} · ${esc(responseLabel(event))}</span><h1>${esc(event.title)}</h1><p>${esc(formatDate(event.date))}${event.time ? ` · ${esc(event.time)}` : ''}${event.venue ? ` · ${esc(event.venue)}` : ''}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<section class="panel"><p>${esc(event.description || 'The school has not added a longer description.')}</p>${deadline}</section>${(event.children || []).map((child) => childActions(event, child)).join('')}`;
}

function formsView() {
  const forms = diary.forms || [];
  const list = forms.length
    ? forms.map((item) => `<article class="edu-blue-item"><strong>${esc(item.eventTitle)}</strong><small>${esc(item.learnerName)} · received ${esc(formatDate(item.submittedAt))}</small><button class="btn btn-light btn-sm" type="button" onclick="downloadStored('${esc(item.fileName)}', '${esc(item.mime)}', '${item.data}')">Download submitted copy</button></article>`).join('')
    : '<p>When you upload a signed form, the school copy and your copy are filed here.</p>';
  return `<button class="back" type="button" onclick="closeEvent()">←</button><div class="topbar"><div><span class="eyebrow">School Diary</span><h1>My Forms</h1><p>Signed forms you have returned, one for each child.</p></div></div><section class="panel">${list}</section>`;
}

function staffHome() {
  const planners = (diary.planners || []).map((item) => `<article class="edu-blue-item"><strong>${esc(item.title)}</strong><small>${esc(item.uploadedBy)} · ${esc(formatDate(item.createdAt))}</small><p class="diary-note">${esc(item.body)}</p></article>`).join('') || '<p>No planner has been uploaded yet.</p>';
  const grades = (diary.grades || []).map((grade) => `<option value="${esc(grade)}">${esc(grade)}</option>`).join('');
  const classes = (diary.classes || []).map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
  const cards = (diary.events || []).map((event) => {
    const outstanding = (event.tracking || []).filter((row) => row.rsvpOutstanding || row.consentOutstanding).length;
    return `<button class="edu-card" type="button" onclick="openEvent('${esc(event.id)}')"><span class="diary-pill ${outstanding ? 'warn' : 'ok'}">${outstanding ? `${outstanding} outstanding` : 'Up to date'}</span><strong>${esc(event.title)}</strong><small>${esc(formatDate(event.date))} · ${esc(event.audienceLabel)} · ${esc(responseLabel(event))}</small></button>`;
  }).join('');
  return `<div class="topbar"><div><span class="eyebrow">${esc(diary.school)} · School Diary</span><h1>School Diary</h1><p>Keep the yearly planner for staff, then publish one event at a time to the families it concerns.</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="grid"><section class="panel"><h3>Yearly planner</h3><p>This stays with staff. Families only see an event after you publish it.</p>${planners}<form onsubmit="return uploadPlanner(event)"><div class="field"><label>TITLE</label><input name="title" required placeholder="2027 school planner" /></div><div class="field"><label>PLANNER TEXT</label><textarea name="body" rows="4" required placeholder="Paste the planner, or the entries staff should keep for reference"></textarea></div><button class="btn btn-light" type="submit">Upload planner</button></form></section><section class="panel"><h3>Publish an event</h3><form onsubmit="return publishEvent(event)"><div class="fields"><div class="field"><label>TITLE</label><input name="title" required /></div><div class="field"><label>DATE</label><input name="date" type="date" required /></div><div class="field"><label>TIME</label><input name="time" placeholder="08:30" /></div><div class="field"><label>VENUE</label><input name="venue" /></div><div class="field"><label>WHO IT IS FOR</label><select name="scope" onchange="scopeChanged(this.value)"><option value="grade">A grade</option><option value="class">A class</option><option value="school">Whole school</option></select></div><div class="field" id="grade-field"><label>GRADE</label><select name="grade">${grades}</select></div><div class="field" id="class-field" hidden><label>CLASS</label><select name="className">${classes}</select></div><div class="field"><label>WHAT FAMILIES DO</label><select name="response"><option value="notice">Notice only</option><option value="rsvp">RSVP</option><option value="consent">Consent form</option><option value="both">RSVP and consent</option></select></div><div class="field"><label>RESPONSE DEADLINE</label><input name="deadline" type="date" /></div><div class="field full"><label>DESCRIPTION</label><textarea name="description" rows="3"></textarea></div><div class="field full"><label>PERMISSION FORM, IF ONE IS NEEDED</label><textarea name="formBody" rows="4" placeholder="Paste the form parents will download, sign, and return"></textarea></div></div><button class="btn btn-primary" type="submit">Publish to families</button></form></section></div><h2 class="edu-section">Published events</h2><div class="edu-cards">${cards || '<p>No events yet.</p>'}</div>`;
}

function staffEvent(event) {
  const rows = (event.tracking || []).map((row) => `<tr><td><b>${esc(row.name)}</b><br><small>${esc(row.grade)} · ${esc(row.className)}<br>${esc(row.parentName || 'No linked parent')}</small></td><td>${event.needsRsvp ? (row.rsvp ? `<span class="diary-pill ${row.rsvp.status === 'attending' ? 'ok' : 'off'}">${row.rsvp.status === 'attending' ? 'I’ll attend' : 'Can’t attend'}</span>${row.rsvp.note ? `<p class="diary-note">${esc(row.rsvp.note)}</p>` : ''}` : '<span class="diary-pill warn">Outstanding</span>') : '—'}</td><td>${event.needsConsent ? (row.consent ? `<span class="diary-pill ok">Received</span><br><button class="link" type="button" onclick="downloadStored('${esc(row.consent.fileName)}', '${esc(row.consent.mime)}', '${row.consent.data}')">Download</button>` : '<span class="diary-pill warn">Outstanding</span>') : '—'}</td></tr>`).join('');
  return `<button class="back" type="button" onclick="closeEvent()">←</button><div class="topbar"><div><span class="eyebrow">${esc(event.audienceLabel)} · ${esc(responseLabel(event))}</span><h1>${esc(event.title)}</h1><p>${esc(formatDate(event.date))}${event.time ? ` · ${esc(event.time)}` : ''}${event.venue ? ` · ${esc(event.venue)}` : ''}${event.deadline ? ` · respond by ${esc(formatDate(event.deadline))}` : ''}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<section class="panel"><p>${esc(event.description || '')}</p>${event.status === 'cancelled' ? '<p><b>This event is cancelled.</b> Families have been told.</p>' : `<form onsubmit="return moveEvent(event)"><div class="fields"><div class="field"><label>NEW DATE</label><input name="date" type="date" value="${esc(event.date)}" required /></div><div class="field"><label>TIME</label><input name="time" value="${esc(event.time)}" /></div><div class="field"><label>VENUE</label><input name="venue" value="${esc(event.venue)}" /></div></div><button class="btn btn-primary btn-sm" type="submit">Update families</button> <button class="btn btn-light btn-sm" type="button" onclick="cancelEvent()">Cancel event</button></form>`}</section><section class="panel"><h3>Responses</h3><table class="diary-track"><thead><tr><th>Learner</th><th>RSVP</th><th>Consent</th></tr></thead><tbody>${rows || '<tr><td colspan="3">No linked learners match this audience.</td></tr>'}</tbody></table></section>`;
}

function render() {
  const event = openId ? eventById(openId) : null;
  let content = me.role === 'parent' ? parentHome() : staffHome();
  if (screen === 'forms') content = formsView();
  else if (event) content = me.role === 'parent' ? parentEvent(event) : staffEvent(event);
  app.innerHTML = shell(content);
}

window.scopeChanged = (scope) => {
  const grade = document.getElementById('grade-field');
  const klass = document.getElementById('class-field');
  if (grade) grade.hidden = scope !== 'grade';
  if (klass) klass.hidden = scope !== 'class';
};

window.openEvent = (id) => {
  openId = id;
  screen = 'home';
  notice = '';
  render();
};

window.closeEvent = () => {
  openId = '';
  screen = 'home';
  notice = '';
  render();
};

window.openForms = () => {
  screen = 'forms';
  openId = '';
  notice = '';
  render();
};

window.downloadEventForm = () => {
  const event = eventById(openId);
  if (!event?.form) {
    notice = 'The school has not attached a form yet.';
    render();
    return;
  }
  downloadForm(event.form);
};

window.readNote = async (id) => {
  try {
    await api(`/diary/notifications/${id}/read`, { method: 'POST', body: '{}' });
    diary = await api('/diary');
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.sendRsvp = async (learnerId, status) => {
  const note = document.getElementById(`note-${learnerId}`)?.value || '';
  try {
    await api(`/diary/events/${openId}/rsvp`, { method: 'POST', body: JSON.stringify({ learnerId, status, note }) });
    diary = await api('/diary');
    notice = status === 'attending' ? 'Attendance saved. The school can see your private note.' : 'The school has your apology. Your note stays with the event staff.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.sendConsent = async (learnerId) => {
  const input = document.getElementById(`file-${learnerId}`);
  const file = input?.files?.[0];
  if (!file) {
    notice = 'Choose the signed PDF or a clear photo first.';
    render();
    return;
  }
  if (file.size > 350000) {
    notice = 'That file is too large. Keep it under 350 KB.';
    render();
    return;
  }
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read that file'));
    reader.readAsDataURL(file);
  });
  try {
    const result = await api(`/diary/events/${openId}/consent`, {
      method: 'POST',
      body: JSON.stringify({ learnerId, fileName: file.name, mime: file.type || 'application/octet-stream', data }),
    });
    diary = await api('/diary');
    notice = `Received for ${result.consent.learnerName}. It is filed under My Forms.`;
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.uploadPlanner = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api('/diary/planners', { method: 'POST', body: JSON.stringify({ title: form.title.value, body: form.body.value }) });
    diary = await api('/diary');
    notice = 'Planner saved for staff. Publish an event before families can see it.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.publishEvent = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api('/diary/events', {
      method: 'POST',
      body: JSON.stringify({
        title: form.title.value,
        date: form.date.value,
        time: form.time.value,
        venue: form.venue.value,
        description: form.description.value,
        scope: form.scope.value,
        grade: form.grade?.value || '',
        className: form.className?.value || '',
        response: form.response.value,
        deadline: form.deadline.value,
        formBody: form.formBody.value,
      }),
    });
    diary = await api('/diary');
    notice = 'Published. Linked families can see it in School Diary.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.moveEvent = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api(`/diary/events/${openId}/update`, {
      method: 'POST',
      body: JSON.stringify({ date: form.date.value, time: form.time.value, venue: form.venue.value }),
    });
    diary = await api('/diary');
    notice = 'Families who can see this event have been told about the change.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.cancelEvent = async () => {
  try {
    await api(`/diary/events/${openId}/cancel`, { method: 'POST', body: '{}' });
    diary = await api('/diary');
    notice = 'Cancelled. The families have been notified.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.logout = async () => {
  await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'same-origin' });
  location.href = 'login.html';
};

(async function boot() {
  const meRes = await fetch(`${API}/auth/me`, { credentials: 'same-origin' });
  me = (await meRes.json()).user;
  if (!me) {
    location.href = 'login.html';
    return;
  }
  try {
    diary = await api('/diary');
  } catch (err) {
    app.innerHTML = `<div class="phone-wrap"><div class="phone"><div class="phone-content"><h1>School Diary</h1><p>${esc(err.message)}</p></div></div></div>`;
    return;
  }
  render();
})();
