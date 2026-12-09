const API = '/api';
const app = document.querySelector('#app');
const brand = `<div class="brand"><img src="mivali-logo.png" alt="Mivali" class="brand-logo" /></div>`;
const folderIcon = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#1d6fd6" d="M6 14a4 4 0 0 1 4-4h8l4 4h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V14z"/></svg>';

let me = null;
let library = null;
let screen = 'home';
let openId = '';
let openScriptId = '';
let stepIndex = 0;
let playing = false;
let progress = 0;
let timer = null;
let reason = 'revisit';
let notice = '';
let query = '';
let blueSubject = '';
let quizResult = null;
const openPanels = { book: false, quiz: false, stuck: false, help: false };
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

function formatLong(value) {
  return new Date(value).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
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

function sendsFor(id) {
  return (library?.sends || []).filter((send) => send.lessonId === id && !send.withdrawnAt);
}

function checkFor(id) {
  return (library?.checks || []).find((item) => item.lessonId === id) || { understood: false, stuckNote: '' };
}

function notesForLesson(id) {
  return (library?.scripts || []).filter((script) => script.lessonId === id);
}

function looseNotes() {
  return (library?.scripts || []).filter((script) => !script.lessonId);
}

function scriptById(id) {
  return (library?.scripts || []).find((script) => script.id === id) || null;
}

function scriptSharesFor(id) {
  return (library?.scriptShares || []).filter((share) => share.scriptId === id && !share.withdrawnAt);
}

function matchesQuery(parts) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return parts.join(' ').toLowerCase().includes(needle);
}

function lessonMatches(lesson) {
  const notes = notesForLesson(lesson.id).map((script) => script.title);
  return matchesQuery([lesson.topic, lesson.subject, lesson.className, lesson.summary, lesson.teacherName, ...notes]);
}

function countdownText(lesson) {
  const item = lesson.availability;
  if (!item || !item.started) return 'Available for 7 days after you first open it';
  if (item.expired) return `Replay ended · ${formatLong(item.expiresAt)}`;
  const word = item.daysLeft === 1 ? 'day' : 'days';
  return `${item.daysLeft} ${word} left · Available until ${formatLong(item.expiresAt)}`;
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
    return 'Class notes';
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

function cardCue(lesson) {
  const share = shareFor(lesson.id);
  if (me.role === 'learner') return countdownText(lesson);
  if (me.role === 'parent') {
    if (!share) return 'Not shared with the tutor yet';
    return `Shared with ${share.tutorName} · revoke when it ends`;
  }
  if (me.role === 'tutor') return 'Open and teach this method';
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
  return `<div class="shell"><aside class="sidebar">${brand}<nav class="nav"><button onclick="location.href='dashboard.html'">▦ &nbsp; Wellness</button><button onclick="location.href='diary.html'">🗓 &nbsp; School Diary</button><button class="active">📚 &nbsp; MY-EDU</button></nav><div class="profile"><span class="avatar">👩</span><div><b>${esc(me?.name)}</b><br><small>${esc(me?.role)}</small><br><button class="link" onclick="logout()">Sign out</button></div></div></aside><main class="main">${content}</main></div>`;
}

function searchBar() {
  return `<label class="edu-search"><span>Search lessons</span><input id="edu-search" value="${esc(query)}" placeholder="Mathematics or fractions" oninput="setQuery(this.value)" /></label>`;
}

function blueButton() {
  const count = (library?.blueFile || []).length;
  return `<button class="edu-folder" type="button" onclick="openBlue()">${folderIcon}<span><b>My Blue File</b><small>${count ? `${count} saved for revision` : 'Teacher notes you save stay here'}</small></span></button>`;
}

function noteButtons(lesson) {
  const notes = notesForLesson(lesson.id);
  if (!notes.length) return '';
  return `<ul class="edu-note-list">${notes.map((script) => `<li><button type="button" onclick="openScript('${esc(script.id)}')">Class notes · ${esc(script.title)}</button></li>`).join('')}</ul>`;
}

function learnerActions(lesson) {
  const expired = Boolean(lesson.availability?.expired);
  const saved = (library?.blueFile || []).some((item) => item.lessonId === lesson.id);
  const sent = sendsFor(lesson.id).map((send) => send.targetName);
  const shared = [
    checkFor(lesson.id).understood ? 'Marked as understood' : '',
    sent.length ? `Shared with ${sent.join(' and ')}` : '',
  ].filter(Boolean).map((line) => `<em>${esc(line)}</em>`).join('');
  return `${noteButtons(lesson)}${shared}<div class="edu-card-actions"><button class="btn btn-primary btn-sm" type="button" onclick="openLesson('${esc(lesson.id)}')">Replay</button><button class="btn btn-light btn-sm" type="button" ${expired ? 'disabled' : ''} onclick="downloadLesson('${esc(lesson.id)}')">Download</button><button class="btn btn-light btn-sm" type="button" ${expired ? 'disabled' : ''} onclick="saveBlue('${esc(lesson.id)}')">${saved ? 'Saved in My Blue File' : 'Save to My Blue File'}</button><button class="btn btn-light btn-sm" type="button" ${expired ? 'disabled' : ''} onclick="openSend('${esc(lesson.id)}')">Send</button></div>`;
}

function lessonCard(lesson) {
  const summary = lesson.summary ? `<p class="edu-summary">${esc(lesson.summary)}</p>` : '';
  const meta = `${esc(lesson.subject)} · ${esc(lesson.className)} · ${esc(formatDate(lesson.taughtOn))}`;
  if (me.role === 'parent') {
    const share = shareFor(lesson.id);
    const tutorName = library?.tutor?.name || 'the tutor';
    const action = share
      ? `<button class="btn btn-light btn-sm" type="button" onclick="withdrawShare('${esc(lesson.id)}')">Revoke access</button>`
      : `<button class="btn btn-primary btn-sm" type="button" onclick="shareLesson('${esc(lesson.id)}')">Share with ${esc(tutorName)}</button>`;
    return `<article class="edu-card"><button class="edu-card-open" type="button" onclick="openLesson('${esc(lesson.id)}')"><span>${esc(formatLabel(lesson.format))}</span><strong>${esc(lesson.topic)}</strong><small>${meta}</small>${summary}<em>${esc(cardCue(lesson))}</em></button>${noteButtons(lesson)}${action}</article>`;
  }
  if (me.role === 'learner') {
    return `<article class="edu-card"><button class="edu-card-open" type="button" onclick="openLesson('${esc(lesson.id)}')"><span>${esc(formatLabel(lesson.format))}</span><strong>${esc(lesson.topic)}</strong><small>${meta}</small>${summary}<em>${esc(cardCue(lesson))}</em></button>${learnerActions(lesson)}</article>`;
  }
  return `<button class="edu-card" type="button" onclick="openLesson('${esc(lesson.id)}')"><span>${esc(formatLabel(lesson.format))}</span><strong>${esc(lesson.topic)}</strong><small>${meta}</small>${summary}<em>${esc(cardCue(lesson))}</em></button>`;
}

function scriptCard(script) {
  return `<button class="edu-card" type="button" onclick="openScript('${esc(script.id)}')"><span>Class notes${script.fileName ? ` · ${esc(script.fileName)}` : ''}</span><strong>${esc(script.title)}</strong><small>${esc(script.subject)} · ${esc(script.className)} · ${esc(formatDate(script.createdAt))}</small><em>${esc(scriptCue(script))}</em></button>`;
}

function bookingRequests() {
  if (me.role !== 'teacher' && me.role !== 'admin') return '';
  const bookings = library?.bookings || [];
  const pending = bookings.filter((item) => item.status === 'pending');
  const confirmed = bookings.filter((item) => item.status === 'confirmed');
  const rows = pending.map((item) => `<div class="edu-request"><div><strong>${esc(item.learnerName)}</strong><small>${esc(item.topic)} · ${esc(item.slotLabel)} · pending</small></div><button class="btn btn-primary btn-sm" type="button" onclick="confirmBooking('${esc(item.id)}')">Confirm</button></div>`).join('');
  const done = confirmed.map((item) => `<p>${esc(item.learnerName)} · ${esc(item.slotLabel)} · confirmed</p>`).join('');
  return `<section class="panel"><h3>Session requests</h3><p>A learner can ask for time with you from the lesson checklist. Confirm a slot here.</p>${rows || '<p>No session is waiting.</p>'}${done}</section>`;
}

function feedbackSection() {
  if (!['parent', 'tutor', 'teacher', 'admin'].includes(me.role)) return '';
  const notes = library?.feedback || [];
  const title = me.role === 'parent' ? 'Notes about your learner' : 'Private notes';
  const empty = me.role === 'parent'
    ? 'When the class teacher or tutor sends a note about a lesson, it appears here for you.'
    : 'Private notes you send, and notes sent to you, appear here.';
  const items = notes.length
    ? notes.map((note) => `<article class="edu-blue-item"><strong>${esc(note.subject)} · ${esc(note.topic)}</strong><small>${esc(note.authorName)} · ${esc(formatDate(note.createdAt))} · to ${esc(note.recipientName)}${note.learnerName ? ` · ${esc(note.learnerName)}` : ''}</small><p>${esc(note.body)}</p></article>`).join('')
    : `<p>${empty}</p>`;
  return `<h2 class="edu-section">${title}</h2><section class="panel">${items}</section>`;
}

function receivedSection() {
  if (me.role !== 'parent' && me.role !== 'tutor') return '';
  const sends = library?.sends || [];
  const title = me.role === 'parent' ? 'Sent by your learner' : 'Sent by the learner';
  const items = sends.length
    ? sends.map((send) => `<article class="edu-blue-item"><strong>${esc(send.topic)}</strong><small>${esc(send.subject)} · from ${esc(send.sharedBy)} · ${esc(formatDate(send.sentAt))}</small><p>${esc(send.message || 'The lesson material was shared with you.')}</p><button class="btn btn-light btn-sm" type="button" onclick="openLesson('${esc(send.lessonId)}')">Open lesson</button></article>`).join('')
    : '<p>When the learner sends a lesson, it appears here with their message.</p>';
  return `<h2 class="edu-section">${title}</h2><section class="panel">${items}</section>`;
}

function libraryView() {
  const lessons = (library?.lessons || []).filter(lessonMatches);
  const intro = {
    learner: 'Search by subject or topic. Open a lesson to replay the teacher’s explanation, practise, and ask for help. It stays available for 7 days. Notes you save in My Blue File remain for revision.',
    parent: `Share one lesson with ${esc(library?.tutor?.name || 'the tutor')} from the list below. They sign in and teach the same method. Revoke access on that lesson when it ends. Material your learner sends, and private notes from the teacher or tutor, appear further down.`,
    tutor: 'Open a lesson shared with you, replay the teacher’s method, and teach it the same way. From the lesson you can send a private note to the parent or the class teacher.',
    teacher: `Publish a lesson for ${esc(library?.className || 'your class')}, add a textbook reference, and confirm session requests. A private note goes only to the learner’s parent.`,
    admin: 'Publish a lesson, add class notes, and choose who can open them. Private feedback stays with the author and the person it was sent to.',
  }[me.role];
  const cards = lessons.length
    ? lessons.map(lessonCard).join('')
    : `<section class="panel"><h3>${query.trim() ? 'No lesson matches that search' : me.role === 'tutor' ? 'Nothing has been shared yet' : 'No lessons in this class yet'}</h3><p>${query.trim() ? 'Try a subject such as Mathematics, or a topic such as fractions.' : me.role === 'tutor' ? 'When a parent taps Share with the tutor, or a learner sends the lesson, it appears here.' : 'The class teacher publishes the explanation learners should replay.'}</p></section>`;
  const loose = looseNotes().filter((script) => matchesQuery([script.title, script.subject, script.className, script.body]));
  const measures = library?.measures
    ? `<div class="stats"><div class="stat"><strong>${library.measures.lessonCount}</strong><span>Lessons</span></div><div class="stat"><strong>${Math.max(1, Math.round(library.measures.averagePostingSeconds / 60))} min</strong><span>Average time to post</span></div><div class="stat"><strong>${library.measures.pendingShares || 0}</strong><span>Waiting for approval</span></div><div class="stat"><strong>${library.measures.activeShares}</strong><span>Approved for aftercare</span></div></div>`
    : '';
  const pending = (library?.shares || []).filter((share) => share.status === 'pending' && !share.withdrawnAt);
  const requests = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Aftercare requests</h3>${pending.length ? pending.map((share) => {
      const lesson = lessonById(share.lessonId);
      return `<div class="edu-request"><div><strong>${esc(lesson?.topic || 'Lesson')}</strong><small>${esc(share.sharedBy)} asked ${esc(share.tutorName)} to replay this lesson</small></div><button class="btn btn-primary btn-sm" type="button" onclick="approveShare('${esc(share.lessonId)}')">Approve</button></div>`;
    }).join('') : '<p>No requests are waiting.</p>'}</section>`
    : '';
  const publish = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Publish to ${esc(library?.className || 'the class')}</h3><form onsubmit="return publishLesson(event)"><div class="fields"><div class="field"><label>TOPIC</label><input name="topic" required placeholder="For example, converting mixed numbers" /></div><div class="field"><label>SUBJECT</label><input name="subject" value="Mathematics" /></div><div class="field"><label>CLASS DATE</label><input name="taughtOn" type="date" value="2026-12-03" required /></div><div class="field"><label>FORMAT</label><select name="format"><option value="whiteboard-video">Whiteboard video</option><option value="audio-example">Audio and worked example</option><option value="written-recap">Written recap</option></select></div><div class="field full"><label>WHAT THE LEARNER WILL COVER</label><input name="summary" placeholder="One sentence about this lesson" /></div><div class="field full"><label>TEXTBOOK REFERENCE</label><input name="textbook" placeholder="Mathematics Today, Grade 2, page 46" /></div><div class="field full"><label>TEACHER NOTES</label><textarea name="guidance" rows="2" placeholder="A worked example or what to watch for"></textarea></div><div class="field full"><label>QUESTIONS TO PRACTISE</label><textarea name="practice" rows="2"></textarea></div><div class="field full"><label>STEPS, ONE PER LINE</label><textarea name="steps" rows="4">Find what is different\nShow the class method\nLeave a similar question</textarea></div><div class="field full"><label>WRITTEN RECAP</label><textarea name="recap" rows="3" placeholder="A short readable explanation for families"></textarea></div><div class="field full"><label>QUIZ, ONE QUESTION PER LINE</label><textarea name="quizText" rows="3" placeholder="What is 1/2 + 1/3? | 2/5 | *5/6 | 3/6"></textarea></div></div><button class="btn btn-primary" type="submit">Publish lesson</button></form></section>`
    : '';
  const classField = me.role === 'admin'
    ? `<div class="field"><label>CLASS</label><select name="className">${(library?.classes || []).map((item) => `<option value="${esc(item.name)}">${esc(item.name)}</option>`).join('')}</select></div>`
    : '';
  const lessonField = `<div class="field"><label>LESSON</label><select name="lessonId"><option value="">Keep as separate class notes</option>${(library?.lessons || []).map((lesson) => `<option value="${esc(lesson.id)}">${esc(lesson.topic)}</option>`).join('')}</select></div>`;
  const upload = me.role === 'teacher' || me.role === 'admin'
    ? `<section class="panel"><h3>Add class notes</h3><p>Class notes are the written explanation that belongs with a lesson. Attach them to a lesson so the learner finds them with the replay.</p><form onsubmit="return uploadScript(event)"><div class="fields">${classField}${lessonField}<div class="field"><label>TITLE</label><input name="title" required placeholder="For example, fractions class notes" /></div><div class="field"><label>SUBJECT</label><input name="subject" value="Mathematics" /></div><div class="field full"><label>WHO CAN OPEN IT</label><div class="edu-audiences"><label><input type="checkbox" name="audience" value="learner" checked /> Learner</label><label><input type="checkbox" name="audience" value="teacher" checked /> Teacher</label><label><input type="checkbox" name="audience" value="tutor" checked /> Tutor</label></div></div><div class="field full"><label>CLASS NOTES FILE (.txt or .md)</label><input name="file" type="file" accept=".txt,.md,.text,text/plain" /></div><div class="field full"><label>OR PASTE THE NOTES</label><textarea name="body" rows="5" placeholder="Paste the class notes if you are not uploading a file"></textarea></div></div><button class="btn btn-primary" type="submit">Add class notes</button></form></section>`
    : '';
  const noteCards = loose.length
    ? loose.map(scriptCard).join('')
    : `<section class="panel"><h3>${me.role === 'parent' ? 'No class notes yet' : 'No separate class notes'}</h3><p>Class notes are the teacher’s written explanation. Notes attached to a lesson appear on that lesson.</p></section>`;
  const heading = me.role === 'tutor' ? 'lessons sent to you' : 'your class lessons';
  const lessonHeading = me.role === 'tutor' ? 'Lessons sent to you' : me.role === 'parent' ? 'Share with the tutor' : 'Lessons';
  const folder = me.role === 'learner' ? blueButton() : '';
  const diaryLink = me.role === 'parent' ? '<a class="btn btn-primary" href="diary.html">School Diary</a>' : '';
  return `<div class="topbar"><div><span class="eyebrow">${esc(library?.school || 'Mivali')} · MY-EDU</span><h1>${esc(me.name.split(' ')[0])}, ${heading}</h1><p>${intro}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${diaryLink}${searchBar()}${folder}${measures}${bookingRequests()}${requests}<h2 class="edu-section">${lessonHeading}</h2><div class="edu-cards">${cards}</div><h2 class="edu-section">Class notes</h2><div class="edu-cards">${noteCards}</div>${upload}${receivedSection()}${feedbackSection()}${publish}`;
}

function blueView() {
  const items = library?.blueFile || [];
  const subjects = [...new Set(items.map((item) => item.subject).filter(Boolean))];
  const shown = items.filter((item) => !blueSubject || item.subject === blueSubject);
  const chips = ['', ...subjects].map((subject) => `<button type="button" class="${blueSubject === subject ? 'selected' : ''}" onclick="setBlueSubject('${esc(subject)}')">${subject ? esc(subject) : 'All subjects'}</button>`).join('');
  const list = shown.length
    ? shown.map((item) => `<article class="edu-blue-item"><strong>${esc(item.title)}</strong><small>${esc(item.subject)} · from ${esc(item.topic)} · saved ${esc(formatDate(item.savedAt))}</small><p>${esc(item.body)}</p></article>`).join('')
    : '<p>Save teacher notes from a lesson and they stay here after the 7-day replay ends.</p>';
  return `<button class="back" type="button" onclick="closeBlue()">←</button><div class="topbar"><div><span class="eyebrow">MY-EDU file</span><h1>My Blue File</h1><p>Saved teacher notes and revision material, kept after a lesson replay ends.</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="edu-chips">${chips}</div><section class="panel">${list}</section>`;
}

function scriptView(script) {
  const shares = scriptSharesFor(script.id);
  const withParent = shares.some((share) => share.targetRole === 'parent');
  const withTutor = shares.some((share) => share.targetRole === 'tutor');
  let extra = '';
  if (me.role === 'learner') {
    const parentName = library?.parent?.name || 'your parent';
    const tutorName = library?.tutor?.name || 'your tutor';
    extra = `<section class="panel"><h3>Share these class notes</h3><p>Share them with your parent, your tutor, or both. You can take them back later.</p><div class="edu-actions"><button class="btn ${withParent ? 'btn-light' : 'btn-primary'}" type="button" onclick="${withParent ? "withdrawScript('parent')" : "shareScript('parent')"}">${withParent ? `Stop sharing with ${esc(parentName)}` : `Share with ${esc(parentName)}`}</button><button class="btn ${withTutor ? 'btn-light' : 'btn-primary'}" type="button" onclick="${withTutor ? "withdrawScript('tutor')" : "shareScript('tutor')"}">${withTutor ? `Stop sharing with ${esc(tutorName)}` : `Share with ${esc(tutorName)}`}</button></div></section>`;
  } else if (me.role === 'parent') {
    const share = shares.find((item) => item.targetRole === 'parent');
    extra = `<section class="panel"><h3>Shared with you</h3><p>${esc(share?.sharedBy || 'Your learner')} shared these class notes so you can follow the same explanation.</p></section>`;
  } else if (me.role === 'tutor') {
    const share = shares.find((item) => item.targetRole === 'tutor');
    const parts = [];
    if ((script.audiences || []).includes('tutor')) parts.push(`${script.uploadedBy} added these class notes for tutors.`);
    if (share) parts.push(`${share.sharedBy} shared these class notes with you.`);
    extra = `<section class="panel"><h3>Your copy</h3><p>${esc(parts.join(' ') || 'These class notes are open on your account.')}</p></section>`;
  } else {
    const lines = shares.length
      ? shares.map((share) => `<p>${esc(share.sharedBy)} shared this with ${esc(share.targetName)}.</p>`).join('')
      : '<p>No learner has shared these class notes yet.</p>';
    extra = `<section class="panel"><h3>Who it is for</h3><p>${esc(audienceLabel(script.audiences))} in ${esc(script.className)}.</p><h3>Learner shares</h3>${lines}</section>`;
  }
  const body = script.expired || !script.body
    ? '<p>These class notes closed with the lesson replay. A copy saved in My Blue File stays available.</p>'
    : `<pre class="edu-script">${esc(script.body)}</pre>`;
  return `<button class="back" type="button" onclick="closeScript()">←</button><div class="topbar"><div><span class="eyebrow">${esc(script.subject)} · ${esc(script.className)}</span><h1>${esc(script.title)}</h1><p>Class notes by ${esc(script.uploadedBy)} · ${esc(formatDate(script.createdAt))}${script.fileName ? ` · ${esc(script.fileName)}` : ''}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}<div class="edu-layout"><section class="panel"><h3>Class notes</h3>${body}</section><aside>${extra}</aside></div>`;
}

function quizText(lesson) {
  return (lesson.quiz || []).map((item) => {
    const choices = (item.choices || []).map((choice, index) => (index === item.answer ? `*${choice}` : choice));
    return [item.prompt, ...choices].join(' | ');
  }).join('\n');
}

function teacherNoteBlock(lesson) {
  const note = lesson.teacherNote;
  if (me.role === 'learner') {
    if (!note) return '';
    const saved = (library?.blueFile || []).some((item) => item.lessonId === lesson.id);
    const save = lesson.availability?.expired
      ? '<p>Saved copies stay in My Blue File.</p>'
      : `<button class="btn btn-primary btn-sm" type="button" onclick="saveBlue('${esc(lesson.id)}')">${saved ? 'Update My Blue File' : 'Save to My Blue File'}</button>`;
    return `<section class="panel"><h3>Teacher notes</h3>${note.textbook ? `<p><b>Textbook.</b> ${esc(note.textbook)}</p>` : ''}${note.guidance ? `<p>${esc(note.guidance)}</p>` : ''}${note.practice ? `<p><b>Practise.</b> ${esc(note.practice)}</p>` : ''}${save}</section>`;
  }
  if (!note) return '<section class="panel"><h3>Teacher notes</h3><p>The class teacher has not added a textbook reference yet.</p></section>';
  return `<section class="panel"><h3>Teacher notes</h3>${note.textbook ? `<p><b>Textbook.</b> ${esc(note.textbook)}</p>` : ''}${note.guidance ? `<p>${esc(note.guidance)}</p>` : ''}${note.practice ? `<p><b>Practise.</b> ${esc(note.practice)}</p>` : ''}<p><small>${esc(note.updatedBy || lesson.teacherName)} · ${esc(formatDate(note.updatedAt || lesson.taughtOn))}</small></p></section>`;
}

function classNotesBlock(lesson) {
  const notes = notesForLesson(lesson.id);
  if (!notes.length) return '';
  const body = notes.map((script) => (
    script.expired || !script.body
      ? `<p><b>${esc(script.title)}</b> closed with this replay.</p>`
      : `<p><b>${esc(script.title)}</b></p><pre class="edu-script">${esc(script.body)}</pre>`
  )).join('');
  return `<section class="panel"><h3>Class notes</h3>${body}</section>`;
}

function slotButtons(lesson) {
  const bookings = (library?.bookings || []).filter((item) => item.lessonId === lesson.id);
  const slots = library?.slots || [];
  if (!slots.length) return '<p>No open times are listed yet.</p>';
  return `<div class="edu-steps">${slots.map((slot) => {
    const booking = bookings.find((item) => item.slot === slot.id);
    const label = booking ? `${slot.label} · ${booking.status}` : slot.label;
    return `<button class="edu-slot ${booking ? esc(booking.status) : ''}" type="button" onclick="bookSlot('${esc(slot.id)}')">${esc(label)}</button>`;
  }).join('')}</div>`;
}

function helpBox(lesson) {
  if (lesson.availability?.expired) return '<p>This replay has ended, so it can no longer be sent.</p>';
  const parentName = library?.parent?.name || 'your parent';
  const tutorName = library?.tutor?.name || 'your tutor';
  const sends = sendsFor(lesson.id);
  const sent = sends.length ? `<p>Shared with ${esc(sends.map((send) => send.targetName).join(' and '))}.</p>` : '';
  const stops = sends.map((send) => `<button class="btn btn-light btn-sm" type="button" onclick="unsend('${esc(send.targetRole)}')">Stop sharing with ${esc(send.targetName)}</button>`).join('');
  return `${sent}<div class="field"><label>SEND THE LESSON TO</label><select id="edu-target"><option value="parent">${esc(parentName)}</option><option value="tutor">${esc(tutorName)}</option></select></div><div class="field"><label>SHORT MESSAGE</label><textarea id="edu-help" rows="3" placeholder="Which part should they help with?"></textarea></div><button class="btn btn-primary btn-sm" type="button" onclick="sendHelp()">Send lesson</button>${stops}`;
}

function checklist(lesson) {
  const check = checkFor(lesson.id);
  const attempt = (library?.quizAttempts || []).find((item) => item.lessonId === lesson.id);
  const expired = Boolean(lesson.availability?.expired);
  const quizLine = expired
    ? '<p>This quiz closed when the replay ended.</p>'
    : (lesson.quiz || []).length
      ? `<button class="btn btn-primary btn-sm" type="button" onclick="openQuiz()">Open the quiz</button>${attempt ? `<p>Last score ${attempt.score} of ${attempt.total}.</p>` : ''}`
      : '<p>No quiz is linked to this lesson yet.</p>';
  return `<section class="panel"><h3>What would help you with this lesson?</h3><div class="edu-check"><label class="choice"><input type="checkbox" ${check.understood ? 'checked' : ''} onchange="setUnderstood(this.checked)" /> I understand this lesson.</label><label class="choice"><input type="checkbox" ${openPanels.book ? 'checked' : ''} onchange="togglePanel('book', this.checked)" /> I’d like to book time with my teacher.</label>${openPanels.book ? slotButtons(lesson) : ''}<label class="choice"><input type="checkbox" ${openPanels.quiz ? 'checked' : ''} onchange="togglePanel('quiz', this.checked)" /> I’d like to try a short quiz.</label>${openPanels.quiz ? quizLine : ''}<label class="choice"><input type="checkbox" ${openPanels.stuck ? 'checked' : ''} onchange="togglePanel('stuck', this.checked)" /> I’m still stuck on something.</label>${openPanels.stuck ? `<div class="field"><textarea id="edu-stuck" rows="3" placeholder="Which part is still unclear?">${esc(check.stuckNote || '')}</textarea><button class="btn btn-primary btn-sm" type="button" onclick="saveStuck()">Save what I’m stuck on</button></div>` : ''}<label class="choice"><input type="checkbox" ${openPanels.help ? 'checked' : ''} onchange="togglePanel('help', this.checked)" /> I’d like help from my parent or tutor.</label>${openPanels.help ? helpBox(lesson) : ''}</div></section>`;
}

function teacherTools(lesson) {
  const note = lesson.teacherNote || {};
  const learners = library?.classLearners || [];
  const bookings = (library?.bookings || []).filter((item) => item.lessonId === lesson.id);
  const notes = feedbackOn(lesson.id);
  const bookingRows = bookings.map((item) => `<div class="edu-request"><div><strong>${esc(item.learnerName)}</strong><small>${esc(item.slotLabel)} · ${esc(item.status)}</small></div>${item.status === 'pending' ? `<button class="btn btn-primary btn-sm" type="button" onclick="confirmBooking('${esc(item.id)}')">Confirm</button>` : ''}</div>`).join('');
  return `<section class="panel"><h3>Teacher notes for this lesson</h3><form onsubmit="return saveTeacherNote(event)"><div class="field"><label>TEXTBOOK REFERENCE</label><input name="textbook" value="${esc(note.textbook || '')}" placeholder="Mathematics Today, Grade 2, page 46" /></div><div class="field"><label>GUIDANCE</label><textarea name="guidance" rows="3">${esc(note.guidance || '')}</textarea></div><div class="field"><label>QUESTIONS TO PRACTISE</label><textarea name="practice" rows="2">${esc(note.practice || '')}</textarea></div><div class="field"><label>QUIZ</label><textarea name="quizText" rows="4" placeholder="What is 1/2 + 1/3? | 2/5 | *5/6">${esc(quizText(lesson))}</textarea></div><button class="btn btn-primary" type="submit">Save teacher notes</button></form></section><section class="panel"><h3>Session requests</h3>${bookingRows || '<p>No learner has asked for a time yet.</p>'}</section><section class="panel"><h3>Private note to the parent</h3><p>Only you and the linked parent can read this note.</p><form onsubmit="return sendTeacherFeedback(event)"><div class="field"><label>LEARNER</label><select name="learnerId">${learners.map((learner) => `<option value="${esc(learner.id)}">${esc(learner.name)}${learner.parentName ? ` · ${esc(learner.parentName)}` : ''}</option>`).join('')}</select></div><div class="field"><label>WHAT TO PRACTISE AT HOME</label><textarea name="body" rows="4" placeholder="What this learner is struggling with, and what to practise"></textarea></div><button class="btn btn-primary" type="submit">Send to parent</button></form>${feedbackList(notes)}</section>`;
}

function tutorTools(lesson) {
  const recipients = lesson.feedbackRecipients || [];
  const options = recipients.map((item) => `<option value="${esc(item.role)}">${esc(item.name)} · ${item.role === 'teacher' ? 'class teacher' : 'parent'}</option>`).join('');
  return `<section class="panel"><h3>Teach this the same way</h3><p>${esc(shareFor(lesson.id)?.sharedBy || 'A linked adult')} shared ${esc(lesson.teacherName)}'s lesson with you. Replay it, then use the same steps with the learner.</p><div class="field"><label>WHERE DID THE SAME EXPLANATION HELP?</label><textarea id="edu-note" rows="3"></textarea></div><button class="btn btn-primary" type="button" onclick="saveNote()">Save note</button></section><section class="panel"><h3>Private note</h3><p>Send what you observed to the linked parent or the class teacher. Only you and that person can read it.</p><form onsubmit="return sendTutorFeedback(event)"><div class="field"><label>SEND TO</label><select name="recipient">${options}</select></div><div class="field"><label>WHAT YOU NOTICED</label><textarea name="body" rows="4" placeholder="The difficulty, and what to practise"></textarea></div><button class="btn btn-primary" type="submit">Send private note</button></form>${feedbackList(feedbackOn(lesson.id))}</section>`;
}

function feedbackOn(lessonId) {
  return (library?.feedback || []).filter((note) => note.lessonId === lessonId);
}

function feedbackList(notes) {
  if (!notes.length) return '';
  return notes.map((note) => `<article class="edu-blue-item"><strong>${esc(note.subject)} · ${esc(note.topic)}</strong><small>${esc(note.authorName)} · ${esc(formatDate(note.createdAt))} · to ${esc(note.recipientName)}</small><p>${esc(note.body)}</p></article>`).join('');
}

function quizView() {
  const lesson = lessonById(openId);
  if (!lesson) return '';
  const questions = (lesson.quiz || []).map((item, index) => `<fieldset class="panel"><legend><b>${index + 1}. ${esc(item.prompt)}</b></legend>${(item.choices || []).map((choice, choiceIndex) => `<label class="choice"><input type="radio" name="q${index}" value="${choiceIndex}" /> ${esc(choice)}</label>`).join('')}</fieldset>`).join('');
  const result = quizResult && quizResult.lessonId === lesson.id
    ? `<p class="edu-notice">Score ${quizResult.score} of ${quizResult.total}.</p>`
    : '';
  return `<button class="back" type="button" onclick="closeQuiz()">←</button><div class="topbar"><div><span class="eyebrow">${esc(lesson.subject)}</span><h1>Quiz · ${esc(lesson.topic)}</h1><p>A short check on the method from class.</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${result}<form onsubmit="return submitQuiz(event)"><div class="edu-check">${questions || '<p>This lesson has no quiz yet.</p>'}</div><button class="btn btn-primary" type="submit">Check my quiz</button></form>`;
}

function playerView(lesson) {
  const share = shareFor(lesson.id);
  const step = (lesson.steps || [])[stepIndex] || (lesson.steps || [])[0];
  const steps = (lesson.steps || []).map((item, index) => `<button class="${index === stepIndex ? 'selected' : ''}" type="button" onclick="goStep(${index})">${index + 1}. ${esc(item.title)}</button>`).join('');
  let extra = '';
  if (me.role === 'learner') extra = `${teacherNoteBlock(lesson)}${classNotesBlock(lesson)}${checklist(lesson)}`;
  if (me.role === 'parent') {
    const copy = share
      ? `${esc(share.tutorName)} can open this lesson and teach ${esc(lesson.teacherName)}'s method. Revoke access when the lesson ends.`
      : `Share this lesson with ${esc(library?.tutor?.name || 'the tutor')}. They sign in on their own account and use the same explanation.`;
    const action = !share
      ? `<button class="btn btn-primary" type="button" onclick="shareLesson()">Share with ${esc(library?.tutor?.name || 'the tutor')}</button>`
      : `<button class="btn btn-light" type="button" onclick="withdrawShare()">Revoke access</button>`;
    extra = `${teacherNoteBlock(lesson)}<section class="panel"><h3>Aftercare for this lesson</h3><p>${copy}</p>${action}<div class="field" style="margin-top:14px"><label>WHERE DID THIS HELP?</label><textarea id="edu-note" rows="3" placeholder="Homework or a stuck step"></textarea></div><button class="btn btn-primary" type="button" onclick="saveNote()">Save note</button></section>${feedbackList(feedbackOn(lesson.id))}`;
  }
  if (me.role === 'tutor') extra = `${teacherNoteBlock(lesson)}${classNotesBlock(lesson)}${tutorTools(lesson)}`;
  if (me.role === 'teacher' || me.role === 'admin') {
    const reflections = (library.reflections || []).filter((item) => item.lessonId === lesson.id);
    const stuck = (library.checks || []).filter((item) => item.lessonId === lesson.id && item.stuckNote);
    const approval = share?.status === 'pending'
      ? `<p>${esc(share.sharedBy)} asked ${esc(share.tutorName)} to replay this lesson.</p><button class="btn btn-primary" type="button" onclick="approveShare()">Approve</button>`
      : share
        ? `<p>Shared with ${esc(share.tutorName)}. The parent can revoke access when the lesson ends.</p>`
        : '<p>The parent has not shared this lesson with the tutor yet.</p>';
    extra = `${teacherTools(lesson)}<section class="panel"><h3>Aftercare access</h3>${approval}</section><section class="panel"><h3>Where learners are stuck</h3>${stuck.length ? stuck.map((item) => `<p><b>${esc(item.learnerName || 'Learner')}</b> ${esc(item.stuckNote)}</p>`).join('') : '<p>No stuck notes yet.</p>'}${reflections.length ? reflections.map((item) => `<p><b>${esc(item.personName)}</b> ${esc(item.note || item.reason || '')}</p>`).join('') : ''}</section>`;
  }
  const expired = Boolean(lesson.availability?.expired);
  const board = expired
    ? `<section class="panel"><h3>This replay has ended</h3><p>${esc(countdownText(lesson))}. Teacher notes you already saved stay in My Blue File.</p><button class="btn btn-primary" type="button" onclick="openBlue()">Open My Blue File</button></section>`
    : `${lesson.format === 'written-recap' ? `<section class="panel"><h3>Readable recap</h3><p>${esc(lesson.recap)}</p></section>` : ''}<div class="edu-board"><span>Step ${stepIndex + 1} of ${(lesson.steps || []).length}${playing ? '' : ' · Paused'}</span><strong>${esc(step?.board || '')}</strong><p>${esc(step?.narration || '')}</p><div class="edu-progress"><i style="width:${progress}%"></i></div></div><div class="edu-steps">${steps}</div><div class="edu-actions"><button class="btn btn-light" type="button" onclick="togglePlay()">${playing ? 'Pause' : 'Play'}</button><button class="btn btn-primary" type="button" onclick="replayStep()">Replay this step</button></div>${me.role === 'learner' && lesson.similarQuestion ? `<section class="panel"><h3>Practise what you’ve learnt</h3><p>${esc(lesson.similarQuestion)}</p><div class="field"><label>YOUR ANSWER</label><input id="edu-answer" placeholder="For example 11/12" /></div><button class="btn btn-light" type="button" onclick="checkAnswer()">Check</button></section>` : ''}${lesson.workedExample ? `<section class="panel"><h3>Worked example</h3><p>${esc(lesson.workedExample)}</p><h3>Written recap</h3><p>${esc(lesson.recap)}</p></section>` : ''}`;
  const banner = me.role === 'learner' ? `<p class="edu-banner">${esc(countdownText(lesson))}</p>` : '';
  const learnerTools = me.role === 'learner' && !expired
    ? `<div class="edu-card-actions"><button class="btn btn-light btn-sm" type="button" onclick="downloadLesson('${esc(lesson.id)}')">Download</button><button class="btn btn-light btn-sm" type="button" onclick="saveBlue('${esc(lesson.id)}')">Save to My Blue File</button><button class="btn btn-primary btn-sm" type="button" onclick="togglePanel('help', true)">Send</button></div>`
    : '';
  return `<button class="back" type="button" onclick="closeLesson()">←</button><div class="topbar"><div><span class="eyebrow">${esc(lesson.subject)} · ${esc(lesson.className)} · ${esc(formatDate(lesson.taughtOn))}</span><h1>${esc(lesson.topic)}</h1><p>${esc(lesson.summary || formatLabel(lesson.format))} · ${esc(lesson.teacherName)}</p></div></div>${notice ? `<p class="edu-notice">${esc(notice)}</p>` : ''}${banner}${learnerTools}<div class="edu-layout"><section>${board}</section><aside>${extra}</aside></div>`;
}

function render() {
  const script = screen === 'home' && openScriptId ? scriptById(openScriptId) : null;
  const lesson = screen === 'home' && !script && openId ? lessonById(openId) : null;
  let content = libraryView();
  if (screen === 'blue') content = blueView();
  else if (screen === 'quiz') content = quizView();
  else if (script) content = scriptView(script);
  else if (lesson) content = playerView(lesson);
  app.innerHTML = shell(content);
  if (playing) paintPlay();
}

function lessonPack(lesson) {
  const notes = notesForLesson(lesson.id).map((script) => script.body).filter(Boolean);
  const teacherNote = lesson.teacherNote || {};
  return [
    lesson.topic,
    `${lesson.subject} · ${lesson.className} · ${formatDate(lesson.taughtOn)}`,
    lesson.summary || '',
    '',
    'Teacher notes',
    teacherNote.textbook ? `Textbook: ${teacherNote.textbook}` : '',
    teacherNote.guidance || '',
    teacherNote.practice ? `Practise: ${teacherNote.practice}` : '',
    '',
    'Replay',
    ...(lesson.steps || []).map((step, index) => `${index + 1}. ${step.title}\n${step.board}\n${step.narration}`),
    '',
    lesson.recap || '',
    '',
    'Class notes',
    ...notes,
  ].filter((line) => line !== undefined).join('\n');
}

window.setQuery = (value) => {
  query = value;
  render();
  const input = document.getElementById('edu-search');
  if (input) {
    input.focus();
    input.setSelectionRange(query.length, query.length);
  }
};

window.setBlueSubject = (subject) => {
  blueSubject = subject;
  notice = '';
  render();
};

window.togglePanel = (name, open) => {
  openPanels[name] = open;
  render();
};

window.openBlue = () => {
  stopPlay();
  playing = false;
  screen = 'blue';
  notice = '';
  render();
};

window.closeBlue = () => {
  screen = 'home';
  notice = '';
  render();
};

window.openQuiz = () => {
  stopPlay();
  playing = false;
  screen = 'quiz';
  quizResult = null;
  notice = '';
  render();
};

window.closeQuiz = () => {
  screen = 'home';
  openPanels.quiz = true;
  notice = '';
  render();
};

window.openLesson = async (id) => {
  openScriptId = '';
  screen = 'home';
  openId = id;
  stepIndex = 0;
  progress = 0;
  notice = '';
  if (me.role === 'learner') {
    try {
      await api(`/myedu/lessons/${id}/open`, { method: 'POST', body: '{}' });
      library = await api('/myedu');
    } catch (err) {
      notice = err.message;
    }
  }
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

window.openSend = async (id) => {
  openPanels.help = true;
  await window.openLesson(id);
};

window.openScript = (id) => {
  stopPlay();
  playing = false;
  screen = 'home';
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

window.downloadLesson = async (id) => {
  try {
    if (me.role === 'learner') {
      await api(`/myedu/lessons/${id}/open`, { method: 'POST', body: '{}' });
      library = await api('/myedu');
    }
    const lesson = lessonById(id);
    if (!lesson?.steps?.length) {
      notice = 'This replay has ended. Notes already in My Blue File stay there.';
      render();
      return;
    }
    const blob = new Blob([lessonPack(lesson)], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${lesson.topic.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'lesson'}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
    notice = 'Saved the lesson material to this device.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.saveBlue = async (id) => {
  try {
    await api(`/myedu/lessons/${id}/blue-file`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = 'Saved to My Blue File. It stays there for revision after the replay ends.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.sendHelp = async () => {
  const target = document.getElementById('edu-target')?.value || 'parent';
  const message = document.getElementById('edu-help')?.value || '';
  try {
    await api(`/myedu/lessons/${openId}/send`, { method: 'POST', body: JSON.stringify({ target, message }) });
    library = await api('/myedu');
    const name = target === 'tutor' ? library?.tutor?.name : library?.parent?.name;
    notice = `Sent to ${name || 'them'} with your message.`;
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.unsend = async (target) => {
  try {
    await api(`/myedu/lessons/${openId}/unsend`, { method: 'POST', body: JSON.stringify({ target }) });
    library = await api('/myedu');
    notice = 'Stopped sharing this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.setUnderstood = async (understood) => {
  try {
    await api(`/myedu/lessons/${openId}/check`, { method: 'POST', body: JSON.stringify({ understood }) });
    library = await api('/myedu');
    notice = understood ? 'Marked as understood.' : 'Understood mark removed.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.saveStuck = async () => {
  const stuckNote = document.getElementById('edu-stuck')?.value || '';
  try {
    await api(`/myedu/lessons/${openId}/check`, { method: 'POST', body: JSON.stringify({ stuckNote }) });
    library = await api('/myedu');
    notice = 'Saved the part you are stuck on.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.bookSlot = async (slot) => {
  try {
    const result = await api(`/myedu/lessons/${openId}/book`, { method: 'POST', body: JSON.stringify({ slot }) });
    library = await api('/myedu');
    notice = result.booking?.status === 'confirmed'
      ? `Confirmed for ${result.booking.slotLabel}.`
      : `Requested ${result.booking?.slotLabel || 'that time'}. It stays pending until your teacher confirms.`;
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.confirmBooking = async (id) => {
  try {
    await api(`/myedu/bookings/${id}/confirm`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = 'Session confirmed.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.submitQuiz = async (event) => {
  event.preventDefault();
  const lesson = lessonById(openId);
  const answers = (lesson?.quiz || []).map((_, index) => {
    const selected = document.querySelector(`input[name="q${index}"]:checked`);
    return selected ? Number(selected.value) : -1;
  });
  try {
    quizResult = await api(`/myedu/lessons/${openId}/quiz`, { method: 'POST', body: JSON.stringify({ answers }) });
    quizResult.lessonId = openId;
    library = await api('/myedu');
    notice = `Score ${quizResult.score} of ${quizResult.total}.`;
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.saveTeacherNote = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api(`/myedu/lessons/${openId}/teacher-note`, {
      method: 'POST',
      body: JSON.stringify({
        textbook: form.textbook.value,
        guidance: form.guidance.value,
        practice: form.practice.value,
        quizText: form.quizText.value,
      }),
    });
    library = await api('/myedu');
    notice = 'Teacher notes saved on this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.sendTeacherFeedback = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api(`/myedu/lessons/${openId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ learnerId: form.learnerId.value, body: form.body.value }),
    });
    library = await api('/myedu');
    notice = 'Private note sent to the linked parent.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.sendTutorFeedback = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api(`/myedu/lessons/${openId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ recipient: form.recipient.value, body: form.body.value }),
    });
    library = await api('/myedu');
    notice = 'Private note sent.';
  } catch (err) {
    notice = err.message;
  }
  render();
  return false;
};

window.shareScript = async (target) => {
  try {
    await api(`/myedu/scripts/${openScriptId}/share`, { method: 'POST', body: JSON.stringify({ target }) });
    library = await api('/myedu');
    notice = target === 'parent' ? 'Shared with your parent.' : 'Shared with your tutor.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.withdrawScript = async (target) => {
  try {
    await api(`/myedu/scripts/${openScriptId}/withdraw`, { method: 'POST', body: JSON.stringify({ target }) });
    library = await api('/myedu');
    notice = target === 'parent' ? 'Your parent can no longer open these class notes.' : 'Stopped sharing these class notes with your tutor.';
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
      notice = 'Upload a .txt or .md file, or paste the notes.';
      render();
      return false;
    }
    if (file.size > 120000) {
      notice = 'That file is too large. Keep it under 120 KB.';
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
        lessonId: form.lessonId?.value || '',
        body,
        fileName,
        audiences,
      }),
    });
    library = await api('/myedu');
    notice = 'Class notes added.';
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

window.shareLesson = async (lessonId) => {
  const id = lessonId || openId;
  try {
    await api(`/myedu/lessons/${id}/share`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = `${library?.tutor?.name || 'The tutor'} can now open this lesson and teach the same method.`;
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

window.withdrawShare = async (lessonId) => {
  const id = lessonId || openId;
  try {
    await api(`/myedu/lessons/${id}/withdraw`, { method: 'POST', body: '{}' });
    library = await api('/myedu');
    notice = 'Access revoked. The tutor can no longer open this lesson.';
  } catch (err) {
    notice = err.message;
  }
  render();
};

window.saveNote = async () => {
  const note = document.getElementById('edu-note')?.value || '';
  await api(`/myedu/lessons/${openId}/reflection`, { method: 'POST', body: JSON.stringify({ note }) });
  notice = 'Note saved.';
  render();
};

window.publishLesson = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api('/myedu/lessons', {
      method: 'POST',
      body: JSON.stringify({
        topic: form.topic.value,
        subject: form.subject.value,
        taughtOn: form.taughtOn.value,
        format: form.format.value,
        summary: form.summary.value,
        textbook: form.textbook.value,
        guidance: form.guidance.value,
        practice: form.practice.value,
        steps: form.steps.value,
        recap: form.recap.value,
        quizText: form.quizText.value,
        postingSeconds: Math.max(1, Math.round((Date.now() - Number(publishStarted)) / 1000)),
      }),
    });
    library = await api('/myedu');
    notice = 'Published to the class library.';
  } catch (err) {
    notice = err.message;
  }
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
})();
