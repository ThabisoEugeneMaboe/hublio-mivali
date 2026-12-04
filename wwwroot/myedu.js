const API = '/api';
const app = document.querySelector('#app');
const brand = `<div class="brand"><img src="mivali-logo.png" alt="Mivali" class="brand-logo" /></div>`;

let me = null;
let library = null;
let openId = '';
let stepIndex = 0;
let playing = false;
let progress = 0;
let timer = null;
let reason = 'revisit';
let notice = '';
const publishStarted = Date.now();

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
  const date = String(value).length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatLabel(format) {
  if (format === 'audio-example') return 'Audio and worked example';
  if (format === 'written-recap') return 'Written recap';
  return 'Whiteboard video';
}

function stopPlay() {
  if (timer) clearInterval(timer);
  timer = null;
}

function paintPlay() {
  const lesson = lessonById(openId);
  const bar = document.querySelector('.edu-progress i');
  const label = document.querySelector('.edu-board span');
  const playBtn = document.querySelector('.edu-actions .btn');
  if (!lesson || !bar || !label) return;
  bar.style.width = `${progress}%`;
  label.textContent = `Step ${stepIndex + 1} of ${lesson.steps.length}${playing ? '' : ' · Paused'}`;
  if (playBtn) playBtn.textContent = playing ? 'Pause' : 'Play';
}

function startPlay() {
  stopPlay();
  playing = true;
  const started = Date.now() - (progress / 100) * 4200;
  timer = setInterval(() => {
    progress = Math.min(100, ((Date.now() - started) / 4200) * 100);
    if (progress >= 100) {
      playing = false;
      stopPlay();
    }
    paintPlay();
  }, 120);
}

function lessonById(id) {
  return (library?.lessons || []).find((lesson) => lesson.id === id) || null;
}

function shareFor(id) {
  return (library?.shares || []).find((share) => share.lessonId === id && !share.withdrawnAt) || null;
}

function cardCue(lesson) {
  const share = shareFor(lesson.id);
  if (me.role === 'parent') {
    if (!share) return 'Request this replay';
    if (share.status === 'pending') return 'Waiting for the teacher';
    return 'Approved · revoke when it ends';
  }
  if ((me.role === 'teacher' || me.role === 'admin') && share?.status === 'pending') return 'Approve aftercare';
  if ((me.role === 'teacher' || me.role === 'admin') && share) return 'Aftercare can replay';
  return 'Open and replay';
}

function shell(content) {
  const staff = me?.role === 'teacher' || me?.role === 'admin';
  if (!staff) {
    const foot = me?.role === 'learner'
      ? '<p class="edu-phone-foot"><a href="index.html">Wellness check-in</a></p>'
      : '<p class="edu-phone-foot"><button class="link" type="button" onclick="logout()">Sign out</button></p>';
    return `<div class="phone-wrap"><div class="phone edu-phone"><div class="phone-head">${brand}<span class="avatar">${me?.role === 'tutor' ? '✎' : '★'}</span></div><div class="phone-content">${content}${foot}</div></div></div>`;
  }
  return `<div class="shell"><aside class="sidebar">${brand}<nav class="nav"><button onclick="location.href='dashboard.html'">▦ &nbsp; Wellness</button><button class="active">📚 &nbsp; MY-EDU</button></nav><div class="profile"><span class="avatar">👩</span><div><b>${esc(me?.name)}</b><br><small>${esc(me?.role)}</small><br><button class="link" onclick="logout()">Sign out</button></div></div></aside><main class="main">${content}</main></div>`;
}

function libraryView() {
  const lessons = library?.lessons || [];
  const intro = {
    learner: 'Find the class explanation by subject, topic, or date. Pause on the step you missed.',
    parent: 'Request one specific lesson for aftercare. The tutor signs in with their own account, the class teacher approves, and you can revoke access when the lesson ends.',
    tutor: 'Sign in with your own account. A lesson appears here after the parent requests it and the teacher approves.',
    teacher: `Publish the method you used with ${esc(library?.className || 'your class')}.`,
    admin: 'MY-EDU is on for the pilot. Wellness records stay in the Mivali staff workspace.',
  }[me.role];
  const cards = lessons.length
    ? lessons.map((lesson) => `<button class="edu-card" onclick="openLesson('${esc(lesson.id)}')"><span>${esc(formatLabel(lesson.format))}</span><strong>${esc(lesson.topic)}</strong><small>${esc(lesson.subject)} · ${esc(formatDate(lesson.taughtOn))} · ${esc(lesson.className)}</small><em>${esc(cardCue(lesson))}</em></button>`).join('')
    : `<section class="panel"><h3>${me.role === 'tutor' ? 'No approved lessons yet' : 'No lessons in this class yet'}</h3><p>${me.role === 'tutor' ? 'The parent requests one lesson, then the teacher approves it for your account.' : 'The class teacher publishes the explanation learners should replay.'}</p></section>`;
  const measures = library?.measures
    ? `<div class="stats"><div class="stat"><strong>${library.measures.lessonCount}</strong><span>Lessons</span></div><div class="stat"><strong>${Math.max(1, Math.round(library.measures.averagePostingSeconds / 60))} min</strong><span>Average time to post</span></div><div class="stat"><strong>${library.measures.pendingShares || 0}</strong><span>Waiting for approval</span></div><div class="stat"><strong>${library.measures.activeShares}</strong><span>Approved for aftercare</span></div></div>`
    : '';
  const pending = (library?.shares || []).filter((share) => share.status === 'pending' && !share.withdrawnAt);
  const requests = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Aftercare requests</h3><p>The tutor signs in with their own account. They can open a lesson only after you approve the parent's request for that lesson.</p>${pending.length ? pending.map((share) => {
        const lesson = lessonById(share.lessonId);
        return `<div class="edu-request"><div><strong>${esc(lesson?.topic || 'Lesson')}</strong><small>${esc(share.sharedBy)} asked ${esc(share.tutorName)} to replay this lesson</small></div><button class="btn btn-primary btn-sm" type="button" onclick="approveShare('${esc(share.lessonId)}')">Approve</button></div>`;
      }).join('') : '<p>No requests are waiting.</p>'}</section>`
    : '';
  const publish = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Publish to ${esc(library?.className || 'the class')}</h3><form onsubmit="return publishLesson(event)"><div class="fields"><div class="field"><label>TOPIC</label><input name="topic" required placeholder="For example, converting mixed numbers" /></div><div class="field"><label>CLASS DATE</label><input name="taughtOn" type="date" value="2026-12-03" required /></div><div class="field"><label>FORMAT</label><select name="format"><option value="whiteboard-video">Whiteboard video</option><option value="audio-example">Audio and worked example</option><option value="written-recap">Written recap</option></select></div><div class="field full"><label>STEPS, ONE PER LINE</label><textarea name="steps" rows="4">Find what is different\nShow the class method\nLeave a similar question</textarea></div><div class="field full"><label>WRITTEN RECAP</label><textarea name="recap" rows="3" placeholder="A short readable explanation for families"></textarea></div></div><button class="btn btn-primary" type="submit">Publish lesson</button></form></section>`
    : '';
  return `<div class="topbar"><div><span class="eyebrow">${esc(library?.school || 'Mivali')} · MY-EDU</span><h1>${esc(me.name.split(' ')[0])}, your class lessons</h1><p>${intro}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${measures}${requests}<div class="edu-cards">${cards}</div>${publish}`;
}

function playerView(lesson) {
  const step = lesson.steps[stepIndex] || lesson.steps[0];
  const share = shareFor(lesson.id);
  const steps = lesson.steps.map((item, index) => `<button class="${index === stepIndex ? 'selected' : ''}" onclick="goStep(${index})">${index + 1}. ${esc(item.title)}</button>`).join('');
  let extra = '';
  if (me.role === 'learner' && lesson.similarAnswer) {
    extra = `<section class="panel"><h3>Try ${esc(lesson.similarQuestion)}</h3><div class="field"><label>YOUR ANSWER</label><input id="edu-answer" placeholder="For example 11/12" /></div><button class="btn btn-light" type="button" onclick="checkAnswer()">Check</button><div class="edu-reasons"><label><input type="radio" name="reason" ${reason === 'revisit' ? 'checked' : ''} onchange="reason='revisit'" /> Revisit a step</label><label><input type="radio" name="reason" ${reason === 'revise' ? 'checked' : ''} onchange="reason='revise'" /> Revise</label><label><input type="radio" name="reason" ${reason === 'catch-up' ? 'checked' : ''} onchange="reason='catch-up'" /> Catch up</label></div><button class="btn btn-primary" type="button" onclick="saveUse()">Save how I used it</button></section>`;
  }
  if (me.role === 'parent') {
    const waiting = share?.status === 'pending';
    const approved = share && !waiting;
    const copy = waiting
      ? `Waiting for ${esc(lesson.teacherName)} to approve this lesson for ${esc(share.tutorName)}. They sign in with their own account after approval.`
      : approved
        ? `${esc(share.approvedBy || lesson.teacherName)} approved this lesson for ${esc(share.tutorName)}. Revoke access when the lesson ends.`
        : `Ask the teacher to let ${esc(library?.tutor?.name || 'the tutor')} replay this lesson only. They use their own account.`;
    const action = !share
      ? `<button class="btn btn-primary" type="button" onclick="shareLesson()">Request this lesson</button>`
      : `<button class="btn btn-light" type="button" onclick="withdrawShare()">${waiting ? 'Cancel request' : 'Revoke access'}</button>`;
    extra = `<section class="panel"><h3>Aftercare for this lesson</h3><p>${copy}</p>${action}<div class="field" style="margin-top:14px"><label>WHERE DID THIS HELP?</label><textarea id="edu-note" rows="3" placeholder="Homework or a stuck step"></textarea></div><button class="btn btn-primary" type="button" onclick="saveNote()">Save note</button></section>`;
  }
  if (me.role === 'tutor') {
    extra = `<section class="panel"><h3>Approved for your account</h3><p>${esc(share?.approvedBy || lesson.teacherName)} approved ${esc(share?.sharedBy || 'the parent')}'s request. Use ${esc(lesson.teacherName)}'s method. If the parent revokes access, this lesson leaves your library.</p><div class="field"><label>WHERE DID THE SAME EXPLANATION HELP?</label><textarea id="edu-note" rows="3"></textarea></div><button class="btn btn-primary" type="button" onclick="saveNote()">Save note</button></section>`;
  }
  if (me.role === 'teacher' || me.role === 'admin') {
    const notes = (library.reflections || []).filter((item) => item.lessonId === lesson.id);
    const approval = share?.status === 'pending'
      ? `<p>${esc(share.sharedBy)} asked ${esc(share.tutorName)} to replay this lesson with their own account.</p><button class="btn btn-primary" type="button" onclick="approveShare()">Approve</button>`
      : share
        ? `<p>Approved for ${esc(share.tutorName)}${share.approvedBy ? ` by ${esc(share.approvedBy)}` : ''}. The parent can revoke access when the lesson ends.</p>`
        : '<p>No aftercare request for this lesson yet.</p>';
    extra = `<section class="panel"><h3>Aftercare access</h3>${approval}</section><section class="panel"><h3>Pilot signals</h3>${notes.length ? notes.map((item) => `<p><b>${esc(item.personName)}</b> ${esc(item.reason)} ${item.similarCorrect ? '· similar question matched' : ''} ${esc(item.note || '')}</p>`).join('') : '<p>No learner, parent, or tutor notes yet.</p>'}</section>`;
  }
  const board = `<div class="edu-board"><span>Step ${stepIndex + 1} of ${lesson.steps.length}${playing ? '' : ' · Paused'}</span><strong>${esc(step?.board || '')}</strong><p>${esc(step?.narration || '')}</p><div class="edu-progress"><i style="width:${progress}%"></i></div></div><div class="edu-steps">${steps}</div><div class="edu-actions"><button class="btn btn-light" type="button" onclick="togglePlay()">${playing ? 'Pause' : 'Play'}</button><button class="btn btn-primary" type="button" onclick="replayStep()">Replay this step</button></div>`;
  return `<button class="back" onclick="closeLesson()">←</button><div class="topbar"><div><span class="eyebrow">${esc(lesson.subject)} · ${esc(formatDate(lesson.taughtOn))}</span><h1>${esc(lesson.topic)}</h1><p>${esc(formatLabel(lesson.format))} by ${esc(lesson.teacherName)}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="edu-layout"><section>${lesson.format === 'written-recap' ? `<section class="panel"><h3>Readable recap</h3><p>${esc(lesson.recap)}</p></section>` : ''}${board}</section><aside><section class="panel"><h3>Worked example</h3><p>${esc(lesson.workedExample)}</p><h3>Written recap</h3><p>${esc(lesson.recap)}</p></section>${extra}</aside></div>`;
}

function render() {
  const lesson = openId ? lessonById(openId) : null;
  app.innerHTML = shell(lesson ? playerView(lesson) : libraryView());
}

window.openLesson = (id) => {
  openId = id;
  stepIndex = 0;
  progress = 0;
  notice = '';
  render();
  startPlay();
};

window.closeLesson = () => {
  openId = '';
  stopPlay();
  playing = false;
  notice = '';
  render();
};

window.goStep = (index) => {
  stepIndex = index;
  progress = 0;
  startPlay();
};

window.togglePlay = () => {
  if (playing) {
    playing = false;
    stopPlay();
    render();
    return;
  }
  if (progress >= 100) progress = 0;
  startPlay();
};

window.replayStep = () => {
  progress = 0;
  startPlay();
};

window.checkAnswer = () => {
  const lesson = lessonById(openId);
  const value = (document.getElementById('edu-answer')?.value || '').replace(/\s/g, '').toLowerCase();
  const expected = String(lesson?.similarAnswer || '').replace(/\s/g, '').toLowerCase();
  notice = value === expected ? 'That matches the class method.' : `Not yet. Replay the renaming step. The class answer is ${lesson?.similarAnswer}.`;
  render();
};

window.saveUse = async () => {
  const lesson = lessonById(openId);
  const value = (document.getElementById('edu-answer')?.value || '').replace(/\s/g, '').toLowerCase();
  const expected = String(lesson?.similarAnswer || '').replace(/\s/g, '').toLowerCase();
  await api(`/myedu/lessons/${openId}/reflection`, {
    method: 'POST',
    body: JSON.stringify({ reason, similarCorrect: Boolean(expected) && value === expected }),
  });
  library = await api('/myedu');
  notice = 'Saved for the pilot.';
  render();
};

window.shareLesson = async () => {
  try {
    await api(`/myedu/lessons/${openId}/share`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = 'Request sent. The teacher approves it before the tutor can open this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.approveShare = async (lessonId) => {
  try {
    await api(`/myedu/lessons/${lessonId || openId}/approve`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = 'Approved. The tutor can sign in and replay this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.withdrawShare = async () => {
  const pending = shareFor(openId)?.status === 'pending';
  try {
    await api(`/myedu/lessons/${openId}/withdraw`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = pending ? 'The request has been cancelled.' : 'Access revoked. The tutor can no longer open this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.saveNote = async () => {
  const note = document.getElementById('edu-note')?.value || '';
  await api(`/myedu/lessons/${openId}/reflection`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
  notice = 'Note saved.';
  render();
};

window.publishLesson = async (event) => {
  event.preventDefault();
  const form = event.target;
  const started = publishStarted;
  await api('/myedu/lessons', {
    method: 'POST',
    body: JSON.stringify({
      topic: form.topic.value,
      taughtOn: form.taughtOn.value,
      format: form.format.value,
      steps: form.steps.value,
      recap: form.recap.value,
      postingSeconds: Math.max(1, Math.round((Date.now() - Number(started)) / 1000)),
    }),
  });
  library = await api('/myedu');
  notice = 'Published to the class library.';
  render();
  return false;
};

window.logout = async () => {
  stopPlay();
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
  library = await api('/myedu');
  render();
  const form = document.querySelector('form');
  if (form) form.dataset.started = String(Date.now());
})();
