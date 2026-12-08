const API = '/api';
const app = document.querySelector('#app');
const brand = `<div class="brand"><img src="mivali-logo.png" alt="Mivali" class="brand-logo" /></div>`;

let me = null;
let library = null;
let openId = '';
let openScriptId = '';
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

function scriptById(id) {
  return (library?.scripts || []).find((script) => script.id === id) || null;
}

function scriptSharesFor(id) {
  return (library?.scriptShares || []).filter((share) => share.scriptId === id && !share.withdrawnAt);
}

function audienceLabel(audiences) {
  const names = { learner: 'Learner', teacher: 'Teacher', tutor: 'Tutor' };
  return (audiences || []).map((item) => names[item] || item).join(', ') || 'Nobody yet';
}

function scriptCue(script) {
  const shares = scriptSharesFor(script.id);
  if (me.role === 'learner') {
    const parent = shares.some((share) => share.targetRole === 'parent');
    const tutor = shares.some((share) => share.targetRole === 'tutor');
    if (parent && tutor) return 'Shared with parent and tutor';
    if (parent) return 'Shared with parent';
    if (tutor) return 'Shared with tutor';
    return 'Share with parent or tutor';
  }
  if (me.role === 'parent') {
    const share = shares[0];
    return share ? `Shared by ${share.sharedBy}` : 'Shared with you';
  }
  if (me.role === 'tutor') {
    const share = shares.find((item) => item.targetRole === 'tutor');
    if (share && !(script.audiences || []).includes('tutor')) return `Shared by ${share.sharedBy}`;
    return 'Uploaded for you';
  }
  return `For ${audienceLabel(script.audiences)}`;
}

function lessonIsPending(lesson) {
  const share = shareFor(lesson.id);
  return me?.role === 'tutor' && (share?.status === 'pending' || lesson.access === 'pending');
}

function cardCue(lesson) {
  const share = shareFor(lesson.id);
  if (me.role === 'parent') {
    if (!share) return 'Request this replay';
    if (share.status === 'pending') return 'Sent to the tutor · waiting for the teacher';
    return 'Approved · revoke when it ends';
  }
  if (me.role === 'tutor') {
    if (lessonIsPending(lesson)) return 'On your account · waiting for the teacher';
    return 'Approved · open and replay';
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
    learner: 'Open a script your teacher uploaded, then share it with your parent and your tutor. Lessons stay here for replay.',
    parent: 'Scripts appear when your learner shares them with you. You can still request one lesson for aftercare, and the class teacher approves that lesson.',
    tutor: 'When a parent requests one lesson, it lands on this account straight away. You can replay it after the teacher approves. The parent can revoke it when the lesson ends.',
    teacher: `Upload a script for learners, teachers, or the tutor in ${esc(library?.className || 'your class')}, and publish the method you used in class.`,
    admin: 'Upload a script and choose who can open it: learner, teacher, tutor, or all three. Wellness records stay in the Mivali staff workspace.',
  }[me.role];
  const cards = lessons.length
    ? lessons.map((lesson) => `<button class="edu-card" onclick="openLesson('${esc(lesson.id)}')"><span>${esc(formatLabel(lesson.format))}</span><strong>${esc(lesson.topic)}</strong><small>${esc(lesson.subject)} · ${esc(formatDate(lesson.taughtOn))} · ${esc(lesson.className)}</small><em>${esc(cardCue(lesson))}</em></button>`).join('')
    : `<section class="panel"><h3>${me.role === 'tutor' ? 'Nothing has been sent yet' : 'No lessons in this class yet'}</h3><p>${me.role === 'tutor' ? 'The parent requests one specific lesson. It shows up here for your account, and you can replay it after the teacher approves.' : 'The class teacher publishes the explanation learners should replay.'}</p></section>`;
  const measures = library?.measures
    ? `<div class="stats"><div class="stat"><strong>${library.measures.lessonCount}</strong><span>Lessons</span></div><div class="stat"><strong>${Math.max(1, Math.round(library.measures.averagePostingSeconds / 60))} min</strong><span>Average time to post</span></div><div class="stat"><strong>${library.measures.pendingShares || 0}</strong><span>Waiting for approval</span></div><div class="stat"><strong>${library.measures.activeShares}</strong><span>Approved for aftercare</span></div></div>`
    : '';
  const pending = (library?.shares || []).filter((share) => share.status === 'pending' && !share.withdrawnAt);
  const requests = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Aftercare requests</h3><p>The tutor signs in with their own account and can already see the request. They can replay the lesson after you approve it. The parent can revoke access when the lesson ends.</p>${pending.length ? pending.map((share) => {
        const lesson = lessonById(share.lessonId);
        return `<div class="edu-request"><div><strong>${esc(lesson?.topic || 'Lesson')}</strong><small>${esc(share.sharedBy)} asked ${esc(share.tutorName)} to replay this lesson</small></div><button class="btn btn-primary btn-sm" type="button" onclick="approveShare('${esc(share.lessonId)}')">Approve</button></div>`;
      }).join('') : '<p>No requests are waiting.</p>'}</section>`
    : '';
  const publish = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Publish to ${esc(library?.className || 'the class')}</h3><form onsubmit="return publishLesson(event)"><div class="fields"><div class="field"><label>TOPIC</label><input name="topic" required placeholder="For example, converting mixed numbers" /></div><div class="field"><label>CLASS DATE</label><input name="taughtOn" type="date" value="2026-12-03" required /></div><div class="field"><label>FORMAT</label><select name="format"><option value="whiteboard-video">Whiteboard video</option><option value="audio-example">Audio and worked example</option><option value="written-recap">Written recap</option></select></div><div class="field full"><label>STEPS, ONE PER LINE</label><textarea name="steps" rows="4">Find what is different\nShow the class method\nLeave a similar question</textarea></div><div class="field full"><label>WRITTEN RECAP</label><textarea name="recap" rows="3" placeholder="A short readable explanation for families"></textarea></div></div><button class="btn btn-primary" type="submit">Publish lesson</button></form></section>`
    : '';
  const classField = me.role === 'admin'
    ? `<div class="field"><label>CLASS</label><select name="className">${(library?.classes || []).map((item) => `<option value="${esc(item.name)}">${esc(item.name)}</option>`).join('')}</select></div>`
    : '';
  const upload = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Upload a script</h3><p>Choose who can open it. Learners can then share a script that was uploaded for them with their parent and tutor.</p><form onsubmit="return uploadScript(event)"><div class="fields">${classField}<div class="field"><label>TITLE</label><input name="title" required placeholder="For example, fractions class script" /></div><div class="field"><label>SUBJECT</label><input name="subject" value="Mathematics" /></div><div class="field full"><label>WHO CAN OPEN IT</label><div class="edu-audiences"><label><input type="checkbox" name="audience" value="learner" checked /> Learner</label><label><input type="checkbox" name="audience" value="teacher" checked /> Teacher</label><label><input type="checkbox" name="audience" value="tutor" checked /> Tutor</label></div></div><div class="field full"><label>SCRIPT FILE (.txt or .md)</label><input name="file" type="file" accept=".txt,.md,.text,text/plain" /></div><div class="field full"><label>OR PASTE THE SCRIPT</label><textarea name="body" rows="5" placeholder="Paste the class script if you are not uploading a file"></textarea></div></div><button class="btn btn-primary" type="submit">Upload script</button></form></section>`
    : '';
  const scriptCards = (library?.scripts || []).length
    ? (library.scripts || []).map((script) => `<button class="edu-card" onclick="openScript('${esc(script.id)}')"><span>Script${script.fileName ? ` · ${esc(script.fileName)}` : ''}</span><strong>${esc(script.title)}</strong><small>${esc(script.subject)} · ${esc(script.className)} · ${esc(formatDate(script.createdAt))}</small><em>${esc(scriptCue(script))}</em></button>`).join('')
    : `<section class="panel"><h3>${me.role === 'parent' ? 'No shared scripts yet' : 'No scripts yet'}</h3><p>${me.role === 'learner' ? 'When your teacher or admin uploads a script for learners, you can share it with your parent and tutor.' : me.role === 'parent' ? 'Your learner chooses which script to share with you.' : me.role === 'tutor' ? 'A teacher can upload a script for tutors, or a learner can share one with you.' : 'Upload a script for the learner, the teacher, the tutor, or all three.'}</p></section>`;
  const heading = me.role === 'tutor' ? 'lessons sent to you' : 'your class lessons';
  const scriptsBlock = `<h2 class="edu-section">Scripts</h2><div class="edu-cards">${scriptCards}</div>${upload}`;
  const lessonsBlock = `<h2 class="edu-section">${me.role === 'tutor' ? 'Lessons sent to you' : 'Lessons'}</h2><div class="edu-cards">${cards}</div>`;
  const libraryBlocks = me.role === 'tutor' ? `${lessonsBlock}${scriptsBlock}` : `${scriptsBlock}${lessonsBlock}`;
  return `<div class="topbar"><div><span class="eyebrow">${esc(library?.school || 'Mivali')} · MY-EDU</span><h1>${esc(me.name.split(' ')[0])}, ${heading}</h1><p>${intro}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${measures}${requests}${libraryBlocks}${publish}`;
}

function scriptView(script) {
  const shares = scriptSharesFor(script.id);
  const withParent = shares.some((share) => share.targetRole === 'parent');
  const withTutor = shares.some((share) => share.targetRole === 'tutor');
  let extra = '';
  if (me.role === 'learner') {
    const parentName = library?.parent?.name || 'your parent';
    const tutorName = library?.tutor?.name || 'your tutor';
    extra = `<section class="panel"><h3>Share this script</h3><p>Share it with your parent, your tutor, or both. You can take it back later.</p><div class="edu-actions"><button class="btn ${withParent ? 'btn-light' : 'btn-primary'}" type="button" onclick="${withParent ? "withdrawScript('parent')" : "shareScript('parent')"}">${withParent ? `Stop sharing with ${esc(parentName)}` : `Share with ${esc(parentName)}`}</button><button class="btn ${withTutor ? 'btn-light' : 'btn-primary'}" type="button" onclick="${withTutor ? "withdrawScript('tutor')" : "shareScript('tutor')"}">${withTutor ? `Stop sharing with ${esc(tutorName)}` : `Share with ${esc(tutorName)}`}</button></div></section>`;
  } else if (me.role === 'parent') {
    const share = shares.find((item) => item.targetRole === 'parent');
    extra = `<section class="panel"><h3>Shared with you</h3><p>${esc(share?.sharedBy || 'Your learner')} shared this script so you can follow the same explanation.</p></section>`;
  } else if (me.role === 'tutor') {
    const share = shares.find((item) => item.targetRole === 'tutor');
    const parts = [];
    if ((script.audiences || []).includes('tutor')) parts.push(`${script.uploadedBy} uploaded this script for tutors.`);
    if (share) parts.push(`${share.sharedBy} shared this script with you.`);
    extra = `<section class="panel"><h3>Your copy</h3><p>${esc(parts.join(' ') || 'This script is open on your account.')}</p></section>`;
  } else {
    const lines = shares.length
      ? shares.map((share) => `<p>${esc(share.sharedBy)} shared this with ${esc(share.targetName)}.</p>`).join('')
      : '<p>No learner has shared this script yet.</p>';
    extra = `<section class="panel"><h3>Who it is for</h3><p>${esc(audienceLabel(script.audiences))} in ${esc(script.className)}.</p><h3>Learner shares</h3>${lines}</section>`;
  }
  return `<button class="back" onclick="closeScript()">←</button><div class="topbar"><div><span class="eyebrow">${esc(script.subject)} · ${esc(script.className)}</span><h1>${esc(script.title)}</h1><p>Uploaded by ${esc(script.uploadedBy)} · ${esc(formatDate(script.createdAt))}${script.fileName ? ` · ${esc(script.fileName)}` : ''}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="edu-layout"><section class="panel"><h3>Script</h3><pre class="edu-script">${esc(script.body)}</pre></section><aside>${extra}</aside></div>`;
}

function playerView(lesson) {
  const share = shareFor(lesson.id);
  if (lessonIsPending(lesson)) {
    return `<button class="back" onclick="closeLesson()">←</button><div class="topbar"><div><span class="eyebrow">${esc(lesson.subject)} · ${esc(formatDate(lesson.taughtOn))}</span><h1>${esc(lesson.topic)}</h1><p>Sent by ${esc(share?.sharedBy || 'the parent')} · ${esc(lesson.className)}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<section class="panel"><h3>Waiting for the teacher</h3><p>${esc(share?.sharedBy || 'The parent')} requested this lesson for your account. ${esc(lesson.teacherName)} approves it before you can replay the class method. The parent can revoke access when the lesson ends.</p></section>`;
  }
  const step = (lesson.steps || [])[stepIndex] || (lesson.steps || [])[0];
  const steps = (lesson.steps || []).map((item, index) => `<button class="${index === stepIndex ? 'selected' : ''}" onclick="goStep(${index})">${index + 1}. ${esc(item.title)}</button>`).join('');
  let extra = '';
  if (me.role === 'learner' && lesson.similarAnswer) {
    extra = `<section class="panel"><h3>Try ${esc(lesson.similarQuestion)}</h3><div class="field"><label>YOUR ANSWER</label><input id="edu-answer" placeholder="For example 11/12" /></div><button class="btn btn-light" type="button" onclick="checkAnswer()">Check</button><div class="edu-reasons"><label><input type="radio" name="reason" ${reason === 'revisit' ? 'checked' : ''} onchange="reason='revisit'" /> Revisit a step</label><label><input type="radio" name="reason" ${reason === 'revise' ? 'checked' : ''} onchange="reason='revise'" /> Revise</label><label><input type="radio" name="reason" ${reason === 'catch-up' ? 'checked' : ''} onchange="reason='catch-up'" /> Catch up</label></div><button class="btn btn-primary" type="button" onclick="saveUse()">Save how I used it</button></section>`;
  }
  if (me.role === 'parent') {
    const waiting = share?.status === 'pending';
    const approved = share && !waiting;
    const copy = waiting
      ? `${esc(share.tutorName)} can already see this request on their own account. They can replay it after ${esc(lesson.teacherName)} approves.`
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
  const board = `<div class="edu-board"><span>Step ${stepIndex + 1} of ${(lesson.steps || []).length}${playing ? '' : ' · Paused'}</span><strong>${esc(step?.board || '')}</strong><p>${esc(step?.narration || '')}</p><div class="edu-progress"><i style="width:${progress}%"></i></div></div><div class="edu-steps">${steps}</div><div class="edu-actions"><button class="btn btn-light" type="button" onclick="togglePlay()">${playing ? 'Pause' : 'Play'}</button><button class="btn btn-primary" type="button" onclick="replayStep()">Replay this step</button></div>`;
  return `<button class="back" onclick="closeLesson()">←</button><div class="topbar"><div><span class="eyebrow">${esc(lesson.subject)} · ${esc(formatDate(lesson.taughtOn))}</span><h1>${esc(lesson.topic)}</h1><p>${esc(formatLabel(lesson.format))} by ${esc(lesson.teacherName)}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="edu-layout"><section>${lesson.format === 'written-recap' ? `<section class="panel"><h3>Readable recap</h3><p>${esc(lesson.recap)}</p></section>` : ''}${board}</section><aside><section class="panel"><h3>Worked example</h3><p>${esc(lesson.workedExample)}</p><h3>Written recap</h3><p>${esc(lesson.recap)}</p></section>${extra}</aside></div>`;
}

function render() {
  const script = openScriptId ? scriptById(openScriptId) : null;
  const lesson = !script && openId ? lessonById(openId) : null;
  app.innerHTML = shell(script ? scriptView(script) : lesson ? playerView(lesson) : libraryView());
}

window.openLesson = (id) => {
  openScriptId = '';
  openId = id;
  stepIndex = 0;
  progress = 0;
  notice = '';
  render();
  if ((lessonById(id)?.steps || []).length) startPlay();
};

window.closeLesson = () => {
  openId = '';
  stopPlay();
  playing = false;
  notice = '';
  render();
};

window.openScript = (id) => {
  stopPlay();
  playing = false;
  openId = '';
  openScriptId = id;
  notice = '';
  render();
};

window.closeScript = () => {
  openScriptId = '';
  notice = '';
  render();
};

window.shareScript = async (target) => {
  try {
    await api(`/myedu/scripts/${openScriptId}/share`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
    library = await api('/myedu');
    notice = target === 'parent' ? 'Shared with your parent.' : 'Shared with your tutor.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.withdrawScript = async (target) => {
  try {
    await api(`/myedu/scripts/${openScriptId}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
    library = await api('/myedu');
    notice = target === 'parent' ? 'Your parent can no longer open this script.' : 'Stopped sharing this script with your tutor.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.uploadScript = async (event) => {
  event.preventDefault();
  const form = event.target;
  const file = form.file?.files?.[0];
  let body = form.body.value.trim();
  let fileName = '';
  if (file) {
    const name = file.name || '';
    const textType = String(file.type || '').startsWith('text/');
    if (!/\.(txt|md|text)$/i.test(name) && !textType) {
      notice = 'Upload a .txt or .md script, or paste the text.';
      render();
      return false;
    }
    if (file.size > 120000) {
      notice = 'That script file is too large. Keep it under 120 KB.';
      render();
      return false;
    }
    const text = (await file.text()).trim();
    if (text) {
      body = text;
      fileName = name;
    }
  }
  const audiences = [...form.querySelectorAll('input[name="audience"]:checked')].map((item) => item.value);
  try {
    await api('/myedu/scripts', {
      method: 'POST',
      body: JSON.stringify({
        title: form.title.value,
        subject: form.subject.value,
        className: form.className?.value || '',
        body,
        fileName,
        audiences,
      }),
    });
    library = await api('/myedu');
    notice = 'Script uploaded.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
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
