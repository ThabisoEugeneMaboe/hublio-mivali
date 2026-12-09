const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_FILE = path.join(__dirname, 'data.json');
const SESSION_HOURS = 12;
const MESSAGE_MAX = 280;
const VOICE_NOTE_MAX = 900000;
const CRITICAL_CONCERNS = ['Bullying or safety', 'Home or family'];

const sessions = new Map();

function nowIso() {
  return new Date().toISOString();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  if (!salt || !hash) return false;
  const check = crypto.scryptSync(String(password), salt, 64);
  const known = Buffer.from(hash, 'hex');
  if (known.length !== check.length) return false;
  return crypto.timingSafeEqual(known, check);
}

function nextId(items, field = 'id') {
  const max = items.reduce((n, item) => Math.max(n, Number(item[field]) || 0), 0);
  return String(max + 1).padStart(3, '0');
}

function relativeTime(iso) {
  if (!iso) return 'Just now';
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.round(ms / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function readRaw() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeRaw(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function ensureMyEdu(data) {
  let changed = false;
  if (!Array.isArray(data.lessons)) {
    data.lessons = [];
    changed = true;
  }
  if (!Array.isArray(data.lessonShares)) {
    data.lessonShares = [];
    changed = true;
  }
  if (!Array.isArray(data.lessonReflections)) {
    data.lessonReflections = [];
    changed = true;
  }
  if (!Array.isArray(data.scripts)) {
    data.scripts = [];
    changed = true;
  }
  if (!Array.isArray(data.scriptShares)) {
    data.scriptShares = [];
    changed = true;
  }

  const learner = (data.learners || []).find((item) => String(item.code) === '024') || data.learners?.[0];
  const className = learner?.className || 'Class 2B';
  const teacher = (data.teachers || []).find((item) => item.className === className) || data.teachers?.[0];

  if (!data.lessons.some((lesson) => lesson.id === 'lesson-fractions')) {
    data.lessons.unshift({
      id: 'lesson-fractions',
      className,
      subject: 'Mathematics',
      topic: 'Adding fractions with unlike denominators',
      taughtOn: '2026-11-24',
      teacherName: teacher?.name || 'Ms Kholofelo',
      format: 'whiteboard-video',
      summary: 'The class method for 1/2 + 1/3, so home and aftercare work from the same explanation.',
      steps: [
        { title: 'Read the question', board: '1/2 + 1/3', narration: 'The denominators are different, so the pieces are not the same size yet. Do not add the bottoms.' },
        { title: 'Find a common denominator', board: '2 and 3 → 6', narration: '2 and 3 both divide 6. Sixths are large enough for both fractions.' },
        { title: 'Rename each fraction', board: '1/2 = 3/6\n1/3 = 2/6', narration: 'One half is three sixths. One third is two sixths. The pieces now match.' },
        { title: 'Add the numerators', board: '3/6 + 2/6 = 5/6', narration: 'Add the tops and keep the common denominator.' },
        { title: 'Check simplest form', board: '5/6', narration: '5 and 6 share no common factor other than 1, so five sixths stays as it is.' },
      ],
      workedExample: '2/5 + 1/4. Common denominator 20. 2/5 = 8/20 and 1/4 = 5/20. 8/20 + 5/20 = 13/20.',
      recap: 'When denominators differ, find a common denominator, rename both fractions, add the numerators, then check whether the answer simplifies. For 1/2 + 1/3 the class answer is 5/6.',
      similarQuestion: '3/4 + 1/6',
      similarAnswer: '11/12',
      postingSeconds: 11 * 60,
      createdAt: '2026-11-24T14:20:00.000Z',
    });
    changed = true;
  }

  if (!data.scripts.some((script) => script.id === 'script-fractions')) {
    data.scripts.unshift({
      id: 'script-fractions',
      className,
      title: 'Class script: adding fractions',
      subject: 'Mathematics',
      body: 'Teacher says: Look at 1/2 + 1/3. The bottoms are different, so we do not add them.\n\nFind a common denominator. 2 and 3 both go into 6.\n\nRename: 1/2 becomes 3/6. 1/3 becomes 2/6.\n\nAdd the tops: 3/6 + 2/6 = 5/6.\n\nLearner tries 3/4 + 1/6 with the same steps. The class answer is 11/12.\n\nTutor: use this script only. Do not invent a different method.',
      fileName: '',
      audiences: ['learner', 'teacher', 'tutor'],
      uploadedBy: teacher?.name || 'Ms Kholofelo',
      uploadedById: 'u-teacher-1',
      createdAt: '2026-11-24T14:25:00.000Z',
    });
    changed = true;
  }

  if (learner && !data.users.some((user) => user.email === 'parent@school.local')) {
    data.users.push({
      id: 'u-parent-myedu',
      role: 'parent',
      name: 'Zanele Maboe',
      email: 'parent@school.local',
      password: 'demo',
      learnerId: learner.id,
      active: true,
    });
    changed = true;
  }

  if (!data.users.some((user) => user.email === 'tutor@school.local')) {
    data.users.push({
      id: 'u-tutor-myedu',
      role: 'tutor',
      name: 'Nomsa Dlamini',
      email: 'tutor@school.local',
      password: 'demo',
      active: true,
    });
    changed = true;
  }

  return changed;
}

function migrate(data) {
  data.school = data.school || {
    id: 'sch-001',
    name: 'Mivali Demo Primary',
    timezone: 'Africa/Johannesburg',
    checkInWindow: 'Weekday mornings',
    escalateSafetyImmediately: true,
  };
  data.classes = data.classes || [
    { id: 'cls-2b', name: 'Class 2B', grade: 'Grade 5B', teacherId: 1 },
    { id: 'cls-4a', name: 'Grade 4A', grade: 'Grade 4A', teacherId: 1 },
  ];
  data.teachers = data.teachers || (data.teacher ? [data.teacher] : []);
  data.learners = data.learners || (data.learner ? [data.learner] : []);
  data.users = data.users || [];
  data.cases = data.cases || [];
  data.followUps = data.followUps || [];
  data.audit = data.audit || [];
  data.checkIns = data.checkIns || [];
  data.alerts = data.alerts || [];
  data.stats = data.stats || { feelingOkay: 0, activeAlerts: 0, checkedInPercent: 0, awaitingFollowUp: 0 };

  if (!data.users.length) {
    data.users = [
      { id: 'u-admin', role: 'admin', name: 'School Admin', email: 'admin@demo.school', password: 'demo', active: true },
      {
        id: 'u-teacher-1',
        role: 'teacher',
        name: data.teachers[0]?.name || 'Ms Kholofelo',
        email: data.teachers[0]?.email || 'kholofelo@school.local',
        password: 'demo',
        teacherId: data.teachers[0]?.id || 1,
        active: true,
      },
      {
        id: 'u-learner-024',
        role: 'learner',
        name: data.learners[0]?.name || 'Thabiso Maboe',
        loginCode: data.learners[0]?.code || '024',
        pin: '1234',
        learnerId: data.learners[0]?.id || 1,
        active: true,
      },
    ];
  }

  let changed = false;
  if (ensureMyEdu(data)) changed = true;
  if (ensureDiary(data)) changed = true;

  for (const user of data.users) {
    if (user.password && !user.passwordHash) {
      const hashed = hashPassword(user.password);
      user.salt = hashed.salt;
      user.passwordHash = hashed.hash;
      delete user.password;
      changed = true;
    }
    if (user.pin && !user.pinHash) {
      const hashed = hashPassword(user.pin);
      user.pinSalt = hashed.salt;
      user.pinHash = hashed.hash;
      delete user.pin;
      changed = true;
    }
  }

  data.alerts.forEach((alert) => {
    if (!alert.caseId) {
      const caseId = `C${alert.id}`;
      alert.caseId = caseId;
      changed = true;
      if (!data.cases.find((c) => c.id === caseId)) {
        data.cases.push({
          id: caseId,
          alertId: alert.id,
          learnerName: alert.name,
          learnerCode: alert.id,
          grade: alert.grade,
          concern: alert.concern,
          message: alert.message,
          status: alert.status === 'Resolved' ? 'Resolved' : 'Open',
          createdAt: nowIso(),
          history: [{ at: nowIso(), event: 'Case created from prototype alert', by: 'System' }],
        });
      }
    }
  });

  if (changed) writeRaw(data);
  return data;
}

function load() {
  return migrate(readRaw());
}

function save(data) {
  writeRaw(data);
}

function audit(data, actor, action, detail) {
  data.audit.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 99)}`,
    at: nowIso(),
    actor: actor?.name || 'System',
    role: actor?.role || 'system',
    action,
    detail,
  });
  data.audit = data.audit.slice(0, 500);
}

function createSession(user) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { userId: user.id, expires: Date.now() + SESSION_HOURS * 3600 * 1000 });
  return token;
}

function getSession(token) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expires) {
    sessions.delete(token);
    return null;
  }
  const data = load();
  return data.users.find((u) => u.id === session.userId && u.active !== false) || null;
}

function destroySession(token) {
  sessions.delete(token);
}

function publicUser(user, data) {
  const learner = data.learners.find((l) => String(l.id) === String(user.learnerId));
  const teacher = data.teachers.find((t) => String(t.id) === String(user.teacherId));
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email || null,
    loginCode: user.loginCode || learner?.code || null,
    teacherId: user.teacherId || null,
    learnerId: user.learnerId || null,
    school: data.school,
    teacher: teacher || null,
    learner: learner || null,
  };
}

function teacherLearnerIds(data, user) {
  if (user.role === 'admin') return data.learners.map((l) => l.id);
  const teacher = data.teachers.find((t) => String(t.id) === String(user.teacherId));
  if (!teacher) return [];
  return data.learners
    .filter((l) => l.teacherId === teacher.id || l.className === teacher.className)
    .map((l) => l.id);
}

function canSeeAlert(data, user, alert) {
  if (user.role === 'admin') return true;
  if (alert.preferredTeacherId && String(user.teacherId) === String(alert.preferredTeacherId)) return true;
  const ids = teacherLearnerIds(data, user);
  const learner = data.learners.find((l) => l.name === alert.name || l.code === alert.learnerCode || String(l.id) === String(alert.learnerId));
  if (learner) return ids.includes(learner.id);
  return true;
}

function recomputeStats(data) {
  const open = data.alerts.filter((a) => a.status !== 'Resolved');
  const awaiting = data.cases.filter((c) => ['Open', 'Acknowledged', 'Monitoring', 'Escalated'].includes(c.status));
  const today = new Date().toISOString().slice(0, 10);
  const todays = data.checkIns.filter((c) => String(c.submittedAt || '').startsWith(today));
  const okay = todays.filter((c) => c.isOkay).length;
  const learnerCount = Math.max(data.learners.length, 1);
  const checkedIn = new Set(todays.map((c) => c.learnerId)).size;
  data.stats = {
    feelingOkay: okay || data.stats.feelingOkay,
    activeAlerts: open.length,
    checkedInPercent: Math.round((checkedIn / learnerCount) * 100) || data.stats.checkedInPercent,
    awaitingFollowUp: awaiting.length,
    learnersCheckedInToday: checkedIn,
  };
}

function computeActivity(data, user) {
  const today = new Date().toISOString().slice(0, 10);
  const scopedIds = teacherLearnerIds(data, user);
  const scopedNames = new Set(
    data.learners.filter((l) => scopedIds.includes(l.id)).map((l) => l.name)
  );
  const loginEvents = data.audit.filter(
    (a) =>
      a.action === 'login' &&
      a.role === 'learner' &&
      String(a.at || '').startsWith(today) &&
      (user.role === 'admin' || scopedNames.has(a.actor))
  );
  const checkInsToday = data.checkIns.filter(
    (c) => String(c.submittedAt || '').startsWith(today) && scopedIds.includes(c.learnerId)
  );
  const uniqueLogins = new Set(loginEvents.map((a) => a.actor)).size;
  const uniqueCheckIns = new Set(checkInsToday.map((c) => c.learnerId)).size;
  const recent = data.audit
    .filter(
      (a) =>
        (a.action === 'login' && a.role === 'learner') ||
        a.action === 'check_in'
    )
    .filter((a) => user.role === 'admin' || scopedNames.has(a.actor) || a.role === 'learner')
    .slice(0, 8)
    .map((a) => ({
      at: a.at,
      label: a.action === 'login' ? `${a.actor} signed in` : a.detail,
      kind: a.action === 'login' ? 'login' : 'checkin',
    }));
  return {
    learnerLoginsToday: uniqueLogins,
    learnerCheckInsToday: uniqueCheckIns,
    recent,
  };
}

function moodBreakdown(data) {
  const colors = { Happy: '#52c978', Okay: '#8c70d3', Tired: '#6d43c0', Anxious: '#f3a11b', Sad: '#df5948', Sick: '#df5948' };
  const counts = {};
  data.checkIns.forEach((c) => {
    const mood = c.mood || 'Okay';
    counts[mood] = (counts[mood] || 0) + 1;
  });
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(counts).map(([mood, count]) => ({
    mood,
    count,
    percent: Math.round((count / total) * 100),
    color: colors[mood] || '#6d43c0',
  }));
}

function login({ role, login, password }) {
  const data = load();
  const key = String(login || '').trim().toLowerCase();
  const user = data.users.find((u) => {
    if (role && u.role !== role) return false;
    if (u.email && u.email.toLowerCase() === key) return true;
    if (u.loginCode && String(u.loginCode).toLowerCase() === key) return true;
    return false;
  });
  if (!user || user.active === false) return { error: 'Invalid credentials', status: 401 };
  const secretOk =
    user.role === 'learner'
      ? verifyPassword(password, user.pinSalt, user.pinHash)
      : verifyPassword(password, user.salt, user.passwordHash);
  if (!secretOk) return { error: 'Invalid credentials', status: 401 };
  audit(data, user, 'login', `${user.role} signed in`);
  save(data);
  const token = createSession(user);
  return { token, user: publicUser(user, data) };
}

function dashboard(user) {
  if (user.role === 'parent' || user.role === 'tutor') {
    return { error: 'Wellness records stay with authorised Mivali staff', status: 403 };
  }
  const data = load();
  recomputeStats(data);
  save(data);
  const alerts = data.alerts.filter((a) => canSeeAlert(data, user, a)).map((a) => ({ ...a, time: relativeTime(a.createdAt) }));
  const cases = data.cases.filter((c) => alerts.some((a) => a.caseId === c.id || a.id === c.alertId));
  const learners = user.role === 'learner' ? data.learners.filter((l) => String(l.id) === String(user.learnerId)) : data.learners.filter((l) => teacherLearnerIds(data, user).includes(l.id));
  return {
    school: data.school,
    teacher: data.teachers.find((t) => String(t.id) === String(user.teacherId)) || data.teachers[0],
    learner: data.learners.find((l) => String(l.id) === String(user.learnerId)) || learners[0],
    alerts,
    cases,
    learners,
    teachers:
      user.role === 'learner' || user.role === 'admin'
        ? data.teachers
        : data.teachers.filter((t) => String(t.id) === String(user.teacherId)),
    classes: data.classes,
    followUps: data.followUps,
    stats: data.stats,
    activity: computeActivity(data, user),
    moodBreakdown: moodBreakdown(data),
    audit: user.role === 'admin' ? data.audit.slice(0, 80) : [],
    reports: reports(data, user),
  };
}

function reports(data, user) {
  const alerts = data.alerts.filter((a) => canSeeAlert(data, user, a));
  const byConcern = {};
  alerts.forEach((a) => {
    const key = a.concern || 'Unspecified';
    byConcern[key] = (byConcern[key] || 0) + 1;
  });
  const byStatus = {};
  data.cases.forEach((c) => {
    byStatus[c.status] = (byStatus[c.status] || 0) + 1;
  });
  return {
    totalCheckIns: data.checkIns.length,
    totalAlerts: alerts.length,
    openCases: data.cases.filter((c) => c.status !== 'Resolved').length,
    escalated: data.cases.filter((c) => c.status === 'Escalated').length,
    byConcern: Object.entries(byConcern).map(([label, count]) => ({ label, count })),
    byStatus: Object.entries(byStatus).map(([label, count]) => ({ label, count })),
  };
}

function submitCheckIn(user, payload) {
  if (user.role !== 'learner') return { error: 'Only learners can check in', status: 403 };
  const data = load();
  const learner = data.learners.find((l) => String(l.id) === String(user.learnerId));
  if (!learner) return { error: 'Learner profile not found', status: 400 };
  const message = String(payload.message || '').slice(0, MESSAGE_MAX);
  let voiceNote = null;
  if (!payload.isOkay && typeof payload.voiceNote === 'string' && payload.voiceNote.startsWith('data:audio/')) {
    voiceNote = payload.voiceNote.slice(0, VOICE_NOTE_MAX);
  }
  const concern = payload.concern || '';
  const mood = payload.mood || 'Okay';
  const isOkay = Boolean(payload.isOkay);
  let preferredTeacherId = null;
  let preferredTeacherName = null;
  if (!isOkay && payload.preferredTeacherId) {
    const pick = data.teachers.find((t) => String(t.id) === String(payload.preferredTeacherId));
    if (pick) {
      preferredTeacherId = pick.id;
      preferredTeacherName = pick.name;
    }
  }
  const checkIn = {
    id: nextId(data.checkIns),
    learnerId: learner.id,
    mood,
    isOkay,
    concern: isOkay ? null : concern,
    message: isOkay ? '' : message,
    voiceNote: isOkay ? null : voiceNote,
    preferredTeacherId: isOkay ? null : preferredTeacherId,
    preferredTeacherName: isOkay ? null : preferredTeacherName,
    submittedAt: nowIso(),
  };
  data.checkIns.push(checkIn);
  audit(data, user, 'check_in', isOkay ? "I'm Okay" : `I'm Not Okay · ${concern || mood}`);

  if (!isOkay) {
    const critical = data.school.escalateSafetyImmediately && CRITICAL_CONCERNS.includes(concern);
    const alertId = nextId(data.alerts);
    const caseId = `C${alertId}`;
    const alert = {
      id: alertId,
      caseId,
      learnerId: learner.id,
      learnerCode: learner.code,
      name: learner.name,
      grade: learner.grade,
      type: `Feeling ${String(mood).toLowerCase()}`,
      createdAt: nowIso(),
      level: critical ? 'Critical' : 'New',
      color: critical ? 'red' : 'purple',
      concern,
      message,
      voiceNote,
      preferredTeacherId,
      preferredTeacherName,
      status: 'Open',
    };
    data.alerts.unshift(alert);
    data.cases.unshift({
      id: caseId,
      alertId,
      learnerId: learner.id,
      learnerName: learner.name,
      learnerCode: learner.code,
      grade: learner.grade,
      concern,
      message,
      voiceNote,
      preferredTeacherId,
      preferredTeacherName,
      status: critical ? 'Escalated' : 'Open',
      createdAt: nowIso(),
      history: [
        { at: nowIso(), event: 'Case opened from learner check-in', by: learner.name },
        ...(critical ? [{ at: nowIso(), event: 'Auto-escalated: safety concern', by: 'System' }] : []),
      ],
    });
    audit(data, user, 'alert_created', `Alert ${alertId} for ${learner.name}`);
  }

  recomputeStats(data);
  save(data);
  return { ok: true, checkIn };
}

function updateAlert(user, id, payload) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const alert = data.alerts.find((a) => a.id === id);
  if (!alert) return { error: 'Alert not found', status: 404 };
  if (!canSeeAlert(data, user, alert)) return { error: 'Forbidden', status: 403 };
  const cse = data.cases.find((c) => c.id === alert.caseId || c.alertId === alert.id);
  if (payload.status === 'Acknowledged' || payload.acknowledge) {
    alert.status = 'Acknowledged';
    alert.level = alert.level === 'New' ? 'Attention' : alert.level;
    alert.color = alert.color === 'purple' ? 'orange' : alert.color;
    alert.acknowledgedAt = nowIso();
    alert.acknowledgedBy = user.name;
    if (cse && cse.status === 'Open') {
      cse.status = 'Acknowledged';
      cse.history.push({ at: nowIso(), event: 'Alert acknowledged', by: user.name });
    }
    audit(data, user, 'alert_acknowledged', `Alert ${alert.id}`);
  }
  if (payload.status && payload.status !== 'Acknowledged') {
    alert.status = payload.status;
  }
  save(data);
  return { ok: true, alert, case: cse };
}

function addFollowUp(user, caseId, payload) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const cse = data.cases.find((c) => c.id === caseId);
  if (!cse) return { error: 'Case not found', status: 404 };
  const followUp = {
    id: nextId(data.followUps),
    caseId,
    teacherId: user.teacherId || null,
    by: user.name,
    type: payload.type || 'Private learner conversation',
    outcome: payload.outcome || 'Needs monitoring',
    note: String(payload.note || '').slice(0, 2000),
    at: nowIso(),
  };
  data.followUps.unshift(followUp);
  const statusMap = {
    'Resolved locally': 'Resolved',
    'Needs monitoring': 'Monitoring',
    Escalated: 'Escalated',
  };
  cse.status = statusMap[followUp.outcome] || cse.status;
  cse.history.push({ at: nowIso(), event: `Follow-up: ${followUp.type} · ${followUp.outcome}`, by: user.name, note: followUp.note });
  const alert = data.alerts.find((a) => a.caseId === cse.id || a.id === cse.alertId);
  if (alert && cse.status === 'Resolved') {
    alert.status = 'Resolved';
    alert.level = 'Resolved';
    alert.color = 'green';
  }
  if (alert && cse.status === 'Escalated') {
    alert.level = 'Critical';
    alert.color = 'red';
    alert.status = 'Escalated';
  }
  audit(data, user, cse.status === 'Escalated' ? 'case_escalated' : 'follow_up', `Case ${cse.id} → ${cse.status}`);
  recomputeStats(data);
  save(data);
  return { ok: true, followUp, case: cse };
}

function requireAdmin(user) {
  if (user.role !== 'admin') return { error: 'Admin only', status: 403 };
  return null;
}

function createTeacher(user, payload) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const id = (data.teachers.reduce((n, t) => Math.max(n, Number(t.id) || 0), 0) || 0) + 1;
  const teacher = {
    id,
    name: payload.name,
    email: payload.email,
    className: payload.className || 'Unassigned',
    avatarUrl: payload.avatarUrl || '',
  };
  data.teachers.push(teacher);
  const hashed = hashPassword(payload.password || 'demo');
  data.users.push({
    id: `u-teacher-${id}`,
    role: 'teacher',
    name: teacher.name,
    email: teacher.email,
    teacherId: id,
    salt: hashed.salt,
    passwordHash: hashed.hash,
    active: true,
  });
  if (payload.className) {
    data.classes.push({ id: `cls-${id}`, name: payload.className, grade: payload.grade || payload.className, teacherId: id });
  }
  audit(data, user, 'teacher_created', teacher.name);
  save(data);
  return { ok: true, teacher };
}

function createLearner(user, payload) {
  if (!['admin', 'teacher'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const id = (data.learners.reduce((n, l) => Math.max(n, Number(l.id) || 0), 0) || 0) + 1;
  const code = payload.code || String(100 + id);
  const learner = {
    id,
    code,
    name: payload.name,
    grade: payload.grade || 'Unassigned',
    className: payload.className || 'Unassigned',
    teacherId: Number(payload.teacherId) || user.teacherId || data.teachers[0]?.id,
  };
  data.learners.push(learner);
  const hashed = hashPassword(payload.pin || '1234');
  data.users.push({
    id: `u-learner-${code}`,
    role: 'learner',
    name: learner.name,
    loginCode: code,
    learnerId: id,
    pinSalt: hashed.salt,
    pinHash: hashed.hash,
    active: true,
  });
  audit(data, user, 'learner_created', `${learner.name} (${code})`);
  save(data);
  return { ok: true, learner };
}

function updateSchool(user, payload) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  data.school = { ...data.school, ...payload };
  audit(data, user, 'school_updated', data.school.name);
  save(data);
  return { ok: true, school: data.school };
}

function classForUser(data, user) {
  if (user.role === 'learner' || user.role === 'parent') {
    const learner = data.learners.find((item) => String(item.id) === String(user.learnerId));
    return learner?.className || '';
  }
  if (user.role === 'teacher') {
    const teacher = data.teachers.find((item) => String(item.id) === String(user.teacherId));
    return teacher?.className || '';
  }
  return '';
}

function activeShare(data, lessonId) {
  return (data.lessonShares || []).find((share) => share.lessonId === lessonId && !share.withdrawnAt) || null;
}

function shareIsApproved(share) {
  return Boolean(share) && !share.withdrawnAt && share.status !== 'pending';
}

function tutorShare(data, user, lessonId) {
  return (data.lessonShares || []).find(
    (share) => share.lessonId === lessonId && share.tutorId === user.id && !share.withdrawnAt,
  ) || null;
}

function presentLesson(data, user, lesson) {
  const open = user.role === 'learner' ? lessonOpenFor(data, user, lesson.id) : null;
  const windowInfo = user.role === 'learner' ? availability(open) : null;
  const expired = Boolean(windowInfo && windowInfo.expired);
  const teacherNote = expired ? null : (lesson.teacherNote || null);
  const presented = {
    id: lesson.id,
    className: lesson.className,
    subject: lesson.subject,
    topic: lesson.topic,
    taughtOn: lesson.taughtOn,
    teacherName: lesson.teacherName,
    format: lesson.format,
    summary: lesson.summary || '',
    teacherNote,
    availability: windowInfo,
  };
  if (user.role === 'tutor') {
    presented.access = tutorShare(data, user, lesson.id) ? 'shared' : 'sent';
    presented.feedbackRecipients = tutorRecipients(data, user, lesson);
  }
  if (expired) return presented;
  presented.steps = lesson.steps || [];
  presented.workedExample = lesson.workedExample || '';
  presented.recap = lesson.recap || '';
  presented.similarQuestion = lesson.similarQuestion || '';
  presented.similarAnswer = lesson.similarAnswer || '';
  presented.quiz = quizFor(user, lesson);
  return presented;
}

function visibleLessons(data, user) {
  const lessons = data.lessons || [];
  if (user.role === 'admin') return lessons;
  if (user.role === 'teacher') {
    const className = classForUser(data, user);
    return lessons.filter((lesson) => lesson.className === className);
  }
  if (user.role === 'learner' || user.role === 'parent') {
    const className = classForUser(data, user);
    return lessons.filter((lesson) => lesson.className === className);
  }
  if (user.role === 'tutor') {
    const ids = new Set(
      (data.lessonShares || [])
        .filter((share) => share.tutorId === user.id && !share.withdrawnAt)
        .map((share) => share.lessonId),
    );
    (data.lessonSends || []).forEach((send) => {
      if (send.targetUserId === user.id && !send.withdrawnAt) ids.add(send.lessonId);
    });
    return lessons.filter((lesson) => ids.has(lesson.id));
  }
  return [];
}

function myEduSummary(data) {
  const reflections = data.lessonReflections || [];
  const learners = reflections.filter((item) => item.role === 'learner');
  const posting = (data.lessons || []).reduce((sum, lesson) => sum + (lesson.postingSeconds || 0), 0);
  return {
    lessonCount: (data.lessons || []).length,
    averagePostingSeconds: data.lessons?.length ? Math.round(posting / data.lessons.length) : 0,
    revisit: learners.filter((item) => item.reason === 'revisit').length,
    revise: learners.filter((item) => item.reason === 'revise').length,
    catchUp: learners.filter((item) => item.reason === 'catch-up').length,
    similarCorrect: learners.filter((item) => item.similarCorrect).length,
    activeShares: (data.lessonShares || []).filter((share) => shareIsApproved(share)).length,
    pendingShares: (data.lessonShares || []).filter((share) => share.status === 'pending' && !share.withdrawnAt).length,
  };
}

function parentLearnerIds(parent) {
  const ids = Array.isArray(parent?.learnerIds) ? parent.learnerIds.map((id) => String(id)) : [];
  if (parent?.learnerId != null && parent.learnerId !== '') ids.push(String(parent.learnerId));
  return [...new Set(ids)];
}

function linkedParent(data, user) {
  if (user.role !== 'learner') return null;
  const parent = (data.users || []).find(
    (item) => item.role === 'parent' && item.active !== false && parentLearnerIds(item).includes(String(user.learnerId)),
  );
  return parent ? { id: parent.id, name: parent.name } : null;
}

function visibleScriptShares(data, user, scripts) {
  const ids = new Set(scripts.map((script) => script.id));
  return (data.scriptShares || []).filter((share) => {
    if (!ids.has(share.scriptId) || share.withdrawnAt) return false;
    if (user.role === 'learner') return share.sharedById === user.id;
    if (user.role === 'parent' || user.role === 'tutor') return share.targetUserId === user.id;
    return true;
  });
}

function myEduLibrary(user) {
  const data = ensureEdu(load());
  const lessons = visibleLessons(data, user).map((lesson) => presentLesson(data, user, lesson));
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const scripts = visibleScripts(data, user).map((script) => presentScript(data, user, script));
  const tutor = data.users.find((item) => item.role === 'tutor' && item.active !== false);
  const parent = linkedParent(data, user);
  const className = classForUser(data, user);
  const classLearners = ['teacher', 'admin'].includes(user.role)
    ? (data.learners || [])
      .filter((learner) => user.role === 'admin' || learner.className === className)
      .map((learner) => {
        const linked = (data.users || []).find((item) => item.role === 'parent' && item.active !== false && parentLearnerIds(item).includes(String(learner.id)));
        return { id: learner.id, name: learner.name, parentName: linked?.name || '' };
      })
    : [];
  return {
    role: user.role,
    personName: user.name,
    className,
    school: data.school?.name || 'Mivali',
    tutor: tutor ? { id: tutor.id, name: tutor.name } : null,
    parent: parent ? { id: parent.id, name: parent.name } : null,
    classes: (data.classes || []).map((item) => ({ id: item.id, name: item.name, grade: item.grade })),
    classLearners,
    lessons,
    scripts,
    scriptShares: visibleScriptShares(data, user, scripts),
    shares: (data.lessonShares || []).filter((share) => lessonIds.has(share.lessonId)),
    sends: visibleSends(data, user, lessonIds),
    checks: visibleChecks(data, user, lessonIds),
    bookings: visibleBookings(data, user, lessonIds),
    slots: ['learner', 'teacher', 'admin'].includes(user.role) ? bookingSlots() : [],
    feedback: visibleFeedback(data, user),
    blueFile: user.role === 'learner' ? (data.blueFile || []).filter((item) => item.learnerId === user.id) : [],
    quizAttempts: user.role === 'learner'
      ? (data.quizAttempts || []).filter((item) => item.learnerId === user.id).map((item) => ({ lessonId: item.lessonId, score: item.score, total: item.total }))
      : [],
    reflections: ['teacher', 'admin'].includes(user.role)
      ? (data.lessonReflections || []).filter((item) => lessonIds.has(item.lessonId))
      : (data.lessonReflections || []).filter((item) => item.personId === user.id),
    measures: ['teacher', 'admin'].includes(user.role) ? myEduSummary(data) : null,
  };
}

function publishLesson(user, payload) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'Only a teacher can publish a lesson', status: 403 };
  const topic = String(payload.topic || '').trim();
  if (!topic) return { error: 'Add the topic learners will search for', status: 400 };
  const data = load();
  const className = user.role === 'admin' ? String(payload.className || classForUser(data, user) || data.classes[0]?.name || '') : classForUser(data, user);
  const teacher = data.teachers.find((item) => String(item.id) === String(user.teacherId));
  const lines = String(payload.steps || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const recap = String(payload.recap || '').trim();
  if (payload.format === 'written-recap' && !recap) return { error: 'A written recap needs the readable explanation', status: 400 };
  if (payload.format !== 'written-recap' && !lines.length) return { error: 'Add at least one step', status: 400 };
  const steps = (lines.length ? lines : [recap]).map((line, index) => ({
    title: `Step ${index + 1}`,
    board: line,
    narration: line,
  }));
  const textbook = String(payload.textbook || '').trim().slice(0, 160);
  const guidance = String(payload.guidance || '').trim().slice(0, 800);
  const practice = String(payload.practice || '').trim().slice(0, 800);
  const quiz = parseQuiz(payload.quizText);
  const lesson = {
    id: `lesson-${Date.now()}`,
    className,
    subject: String(payload.subject || 'Mathematics').trim().slice(0, 80) || 'Mathematics',
    topic,
    taughtOn: payload.taughtOn || new Date().toISOString().slice(0, 10),
    teacherName: teacher?.name || user.name,
    format: payload.format || 'whiteboard-video',
    summary: String(payload.summary || recap || steps[0].narration).trim(),
    steps,
    workedExample: String(payload.workedExample || '').trim() || 'Worked example to be added in class.',
    recap: recap || 'Replay the steps above. This short recap is for families who prefer text.',
    similarQuestion: '',
    similarAnswer: '',
    teacherNote: textbook || guidance || practice ? {
      textbook,
      guidance,
      practice,
      updatedBy: user.name,
      updatedAt: nowIso(),
    } : null,
    quiz,
    postingSeconds: Math.max(1, Number(payload.postingSeconds) || 1),
    createdAt: nowIso(),
  };
  data.lessons.unshift(lesson);
  audit(data, user, 'lesson_published', `${lesson.topic} · ${lesson.className}`);
  save(data);
  return { ok: true, lesson };
}

function shareLesson(user, lessonId) {
  if (user.role !== 'parent') return { error: 'A linked parent shares one lesson with the tutor', status: 403 };
  const data = load();
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not in your class', status: 404 };
  const existing = activeShare(data, lessonId);
  if (existing) {
    if (existing.status === 'pending') {
      existing.status = 'shared';
      existing.sharedAt = nowIso();
      audit(data, user, 'lesson_shared', `${lesson.topic} for ${existing.tutorName}`);
      save(data);
    }
    return { ok: true, share: existing };
  }
  const tutor = data.users.find((item) => item.role === 'tutor' && item.active !== false);
  if (!tutor) return { error: 'No aftercare tutor account is set up for this school', status: 400 };
  const share = {
    id: `share-${Date.now()}`,
    lessonId,
    tutorId: tutor.id,
    tutorName: tutor.name,
    sharedBy: user.name,
    sharedById: user.id,
    status: 'shared',
    sharedAt: nowIso(),
  };
  data.lessonShares.push(share);
  audit(data, user, 'lesson_shared', `${lesson.topic} for ${tutor.name}`);
  save(data);
  return { ok: true, share };
}

function approveLesson(user, lessonId) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'The class teacher approves aftercare access', status: 403 };
  const data = load();
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not in your class', status: 404 };
  const share = (data.lessonShares || []).find((item) => item.lessonId === lessonId && item.status === 'pending' && !item.withdrawnAt);
  if (!share) return { error: 'There is no request waiting for approval', status: 404 };
  share.status = 'approved';
  share.approvedBy = user.name;
  share.approvedAt = nowIso();
  audit(data, user, 'lesson_approved', `${lesson.topic} for ${share.tutorName}`);
  save(data);
  return { ok: true, share };
}

function withdrawLesson(user, lessonId) {
  if (user.role !== 'parent') return { error: 'A linked parent withdraws tutor access', status: 403 };
  const data = load();
  let found = false;
  data.lessonShares.forEach((share) => {
    if (share.lessonId === lessonId && !share.withdrawnAt) {
      share.withdrawnAt = nowIso();
      found = true;
    }
  });
  if (!found) return { error: 'This lesson is not shared', status: 404 };
  audit(data, user, 'lesson_withdrawn', lessonId);
  save(data);
  return { ok: true };
}

function saveLessonReflection(user, lessonId, payload) {
  if (!['learner', 'parent', 'tutor'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not open to you', status: 404 };
  if (user.role === 'tutor' && !tutorShare(data, user, lessonId)) {
    return { error: 'The parent has not shared this lesson with you', status: 403 };
  }
  const note = String(payload.note || '').trim().slice(0, 500);
  const reflection = {
    id: `ref-${Date.now()}`,
    lessonId,
    role: user.role,
    personId: user.id,
    personName: user.name,
    reason: payload.reason || '',
    similarCorrect: Boolean(payload.similarCorrect),
    note,
    createdAt: nowIso(),
  };
  data.lessonReflections = (data.lessonReflections || []).filter(
    (item) => !(item.lessonId === lessonId && item.personId === user.id),
  );
  data.lessonReflections.push(reflection);
  save(data);
  return { ok: true, reflection };
}

const SCRIPT_AUDIENCES = ['learner', 'teacher', 'tutor'];
const SCRIPT_MAX = 120000;

function scriptAudiences(payload) {
  const raw = Array.isArray(payload?.audiences) ? payload.audiences : String(payload?.audiences || '').split(',');
  return [...new Set(raw.map((item) => String(item).trim().toLowerCase()).filter((item) => SCRIPT_AUDIENCES.includes(item)))];
}

function shareTargets(payload) {
  const raw = Array.isArray(payload?.targets) ? payload.targets : payload?.target ? [payload.target] : [];
  return [...new Set(raw.map((item) => String(item).trim().toLowerCase()).filter((item) => item === 'parent' || item === 'tutor'))];
}

function schoolTutor(data) {
  return (data.users || []).find((item) => item.role === 'tutor' && item.active !== false) || null;
}

function visibleScripts(data, user) {
  const scripts = data.scripts || [];
  if (user.role === 'admin') return scripts;
  if (user.role === 'teacher') {
    const className = classForUser(data, user);
    return scripts.filter((script) => script.className === className);
  }
  if (user.role === 'learner') {
    const className = classForUser(data, user);
    return scripts.filter((script) => script.className === className && (script.audiences || []).includes('learner'));
  }
  if (user.role === 'tutor') {
    const sharedIds = new Set(
      (data.scriptShares || [])
        .filter((share) => share.targetRole === 'tutor' && !share.withdrawnAt && share.targetUserId === user.id)
        .map((share) => share.scriptId),
    );
    return scripts.filter((script) => (script.audiences || []).includes('tutor') || sharedIds.has(script.id));
  }
  if (user.role === 'parent') {
    const sharedIds = new Set(
      (data.scriptShares || [])
        .filter((share) => share.targetRole === 'parent' && !share.withdrawnAt && share.targetUserId === user.id)
        .map((share) => share.scriptId),
    );
    return scripts.filter((script) => sharedIds.has(script.id));
  }
  return [];
}

function uploadScript(user, payload) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'Only a teacher or school admin can upload a script', status: 403 };
  const title = String(payload.title || '').trim().slice(0, 160);
  const body = String(payload.body || '').replace(/\r\n/g, '\n').trim();
  if (!title) return { error: 'Add a title for this script', status: 400 };
  if (!body) return { error: 'Upload or paste the script text', status: 400 };
  if (body.length > SCRIPT_MAX) return { error: 'That script is too long', status: 400 };
  const audiences = scriptAudiences(payload);
  if (!audiences.length) return { error: 'Choose who this script is for: learner, teacher, or tutor', status: 400 };
  const data = load();
  let className = classForUser(data, user);
  if (user.role === 'admin') {
    const requested = String(payload.className || '').trim();
    const known = (data.classes || []).map((item) => item.name);
    className = known.includes(requested) ? requested : known[0] || '';
  }
  if (!className) return { error: 'Choose a class for this script', status: 400 };
  const requestedLesson = String(payload.lessonId || '').trim();
  const linkedLesson = (data.lessons || []).find((lesson) => lesson.id === requestedLesson && lesson.className === className);
  const script = {
    id: `script-${Date.now()}`,
    className,
    lessonId: linkedLesson ? linkedLesson.id : '',
    title,
    subject: String(payload.subject || 'General').trim().slice(0, 80) || 'General',
    body,
    fileName: path.basename(String(payload.fileName || '').trim()).slice(0, 180),
    audiences,
    uploadedBy: user.name,
    uploadedById: user.id,
    createdAt: nowIso(),
  };
  data.scripts.unshift(script);
  audit(data, user, 'script_uploaded', `${script.title} · ${script.className} · ${audiences.join(', ')}`);
  save(data);
  return { ok: true, script };
}

function shareScript(user, scriptId, payload) {
  if (user.role !== 'learner') return { error: 'A learner shares a script with a parent or tutor', status: 403 };
  const targets = shareTargets(payload);
  if (!targets.length) return { error: 'Choose parent, tutor, or both', status: 400 };
  const data = load();
  const script = visibleScripts(data, user).find((item) => item.id === scriptId);
  if (!script) return { error: 'That script is not open to you', status: 404 };
  const shares = [];
  for (const target of targets) {
    const person = target === 'parent' ? linkedParent(data, user) && data.users.find((item) => item.id === linkedParent(data, user).id) : schoolTutor(data);
    if (!person) {
      return { error: target === 'parent' ? 'No parent account is linked to you' : 'No tutor account is set up for this school', status: 400 };
    }
    const existing = (data.scriptShares || []).find(
      (share) => share.scriptId === scriptId && share.targetRole === target && share.targetUserId === person.id && share.sharedById === user.id && !share.withdrawnAt,
    );
    if (existing) {
      shares.push(existing);
      continue;
    }
    const share = {
      id: `sshare-${Date.now()}-${target}`,
      scriptId,
      targetRole: target,
      targetUserId: person.id,
      targetName: person.name,
      sharedBy: user.name,
      sharedById: user.id,
      sharedAt: nowIso(),
    };
    data.scriptShares.push(share);
    shares.push(share);
    audit(data, user, 'script_shared', `${script.title} with ${person.name}`);
  }
  save(data);
  return { ok: true, shares };
}

function withdrawScriptShare(user, scriptId, payload) {
  if (user.role !== 'learner') return { error: 'The learner who shared a script can withdraw it', status: 403 };
  const targets = shareTargets(payload);
  if (!targets.length) return { error: 'Choose parent or tutor', status: 400 };
  const data = load();
  let found = false;
  (data.scriptShares || []).forEach((share) => {
    if (share.scriptId === scriptId && share.sharedById === user.id && targets.includes(share.targetRole) && !share.withdrawnAt) {
      share.withdrawnAt = nowIso();
      found = true;
    }
  });
  if (!found) return { error: 'This script is not shared with them', status: 404 };
  audit(data, user, 'script_withdrawn', `${scriptId} · ${targets.join(', ')}`);
  save(data);
  return { ok: true };
}

function createClass(user, payload) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const item = {
    id: `cls-${Date.now()}`,
    name: payload.name,
    grade: payload.grade || payload.name,
    teacherId: Number(payload.teacherId) || null,
  };
  data.classes.push(item);
  audit(data, user, 'class_created', item.name);
  save(data);
  return { ok: true, class: item };
}

function deleteLearner(user, id) {
  if (!['admin', 'teacher'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const learner = data.learners.find((l) => String(l.id) === String(id) || String(l.code) === String(id));
  if (!learner) return { error: 'Learner not found', status: 404 };
  const scoped = teacherLearnerIds(data, user);
  if (user.role === 'teacher' && !scoped.includes(learner.id)) return { error: 'Forbidden', status: 403 };
  data.learners = data.learners.filter((l) => l.id !== learner.id);
  data.users.forEach((u) => {
    if (String(u.learnerId) === String(learner.id)) u.active = false;
  });
  audit(data, user, 'learner_deleted', `${learner.name} (${learner.code})`);
  save(data);
  return { ok: true };
}

function deleteTeacher(user, id) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const teacher = data.teachers.find((t) => String(t.id) === String(id));
  if (!teacher) return { error: 'Teacher not found', status: 404 };
  data.teachers = data.teachers.filter((t) => t.id !== teacher.id);
  data.users.forEach((u) => {
    if (String(u.teacherId) === String(teacher.id)) u.active = false;
  });
  audit(data, user, 'teacher_deleted', teacher.name);
  save(data);
  return { ok: true };
}

function deleteClass(user, id) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const item = data.classes.find((c) => String(c.id) === String(id));
  if (!item) return { error: 'Class not found', status: 404 };
  data.classes = data.classes.filter((c) => c.id !== item.id);
  audit(data, user, 'class_deleted', item.name);
  save(data);
  return { ok: true };
}

function updateLearner(user, id, payload) {
  if (!['admin', 'teacher'].includes(user.role)) return { error: 'Forbidden', status: 403 };
  const data = load();
  const learner = data.learners.find((l) => String(l.id) === String(id));
  if (!learner) return { error: 'Learner not found', status: 404 };
  const scoped = teacherLearnerIds(data, user);
  if (user.role === 'teacher' && !scoped.includes(learner.id)) return { error: 'Forbidden', status: 403 };
  if (payload.name) learner.name = String(payload.name).trim();
  if (payload.code) learner.code = String(payload.code).trim();
  if (payload.grade) learner.grade = String(payload.grade).trim();
  if (payload.className) learner.className = String(payload.className).trim();
  if (payload.teacherId) learner.teacherId = Number(payload.teacherId);
  const account = data.users.find((u) => String(u.learnerId) === String(learner.id));
  if (account) {
    account.name = learner.name;
    account.loginCode = learner.code;
    account.active = true;
    if (payload.pin) {
      const hashed = hashPassword(payload.pin);
      account.pinSalt = hashed.salt;
      account.pinHash = hashed.hash;
    }
  }
  audit(data, user, 'learner_updated', `${learner.name} (${learner.code})`);
  save(data);
  return { ok: true, learner };
}

function updateTeacher(user, id, payload) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const teacher = data.teachers.find((t) => String(t.id) === String(id));
  if (!teacher) return { error: 'Teacher not found', status: 404 };
  if (payload.name) teacher.name = String(payload.name).trim();
  if (payload.email) teacher.email = String(payload.email).trim().toLowerCase();
  if (payload.className !== undefined) teacher.className = String(payload.className).trim();
  const account = data.users.find((u) => String(u.teacherId) === String(teacher.id));
  if (account) {
    account.name = teacher.name;
    account.email = teacher.email;
    account.active = true;
    if (payload.password) {
      const hashed = hashPassword(payload.password);
      account.salt = hashed.salt;
      account.passwordHash = hashed.hash;
    }
  }
  audit(data, user, 'teacher_updated', teacher.name);
  save(data);
  return { ok: true, teacher };
}

function updateClass(user, id, payload) {
  const denied = requireAdmin(user);
  if (denied) return denied;
  const data = load();
  const item = data.classes.find((c) => String(c.id) === String(id));
  if (!item) return { error: 'Class not found', status: 404 };
  if (payload.name) item.name = String(payload.name).trim();
  if (payload.grade !== undefined) item.grade = String(payload.grade).trim();
  if (payload.teacherId !== undefined && payload.teacherId !== '') item.teacherId = Number(payload.teacherId);
  audit(data, user, 'class_updated', item.name);
  save(data);
  return { ok: true, class: item };
}

const OPEN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function ensureEdu(data) {
  data.lessonOpens = data.lessonOpens || [];
  data.blueFile = data.blueFile || [];
  data.lessonSends = data.lessonSends || [];
  data.lessonChecks = data.lessonChecks || [];
  data.bookings = data.bookings || [];
  data.feedback = data.feedback || [];
  data.quizAttempts = data.quizAttempts || [];
  return data;
}

function lessonOpenFor(data, user, lessonId) {
  return (data.lessonOpens || []).find((item) => item.lessonId === lessonId && item.learnerId === user.id) || null;
}

function availability(open) {
  if (!open) return { started: false, daysLeft: 7, expiresAt: null, expired: false };
  const left = Date.parse(open.expiresAt) - Date.now();
  const expired = left <= 0;
  return {
    started: true,
    expired,
    daysLeft: expired ? 0 : Math.ceil(left / 86400000),
    expiresAt: open.expiresAt,
    openedAt: open.openedAt,
  };
}

function quizFor(user, lesson) {
  const quiz = lesson.quiz || [];
  if (user.role === 'teacher' || user.role === 'admin') return quiz;
  return quiz.map((item) => ({ prompt: item.prompt, choices: item.choices }));
}

function parseQuiz(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split('|').map((part) => part.trim()).filter(Boolean);
    const choices = parts.slice(1).map((part) => part.replace(/^\*/, ''));
    let answer = parts.slice(1).findIndex((part) => part.startsWith('*'));
    if (answer < 0) answer = 0;
    return { prompt: parts[0], choices, answer };
  }).filter((item) => item.prompt && item.choices.length >= 2);
}

function zaYmd(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function addDays(ymd, count) {
  const [year, month, day] = ymd.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + count, 10)).toISOString().slice(0, 10);
}

function bookingSlots() {
  const slots = [];
  let ymd = zaYmd(new Date());
  while (slots.length < 6) {
    ymd = addDays(ymd, 1);
    const [year, month, day] = ymd.split('-').map(Number);
    const stamp = new Date(Date.UTC(year, month - 1, day, 10));
    if (stamp.getUTCDay() === 0 || stamp.getUTCDay() === 6) continue;
    const labelDate = stamp.toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
    ['14:30', '15:15'].forEach((time) => {
      slots.push({ id: `${ymd}-${time.replace(':', '')}`, label: `${labelDate} · ${time}` });
    });
  }
  return slots.slice(0, 6);
}

function classTeacherUser(data, className) {
  const teacher = (data.teachers || []).find((item) => item.className === className);
  if (!teacher) return (data.users || []).find((item) => item.role === 'teacher' && item.active !== false) || null;
  return (data.users || []).find((item) => item.role === 'teacher' && String(item.teacherId) === String(teacher.id) && item.active !== false) || null;
}

function parentForTutorLesson(data, user, lessonId) {
  const share = (data.lessonShares || []).find((item) => item.lessonId === lessonId && item.tutorId === user.id && !item.withdrawnAt);
  if (share) return (data.users || []).find((item) => item.id === share.sharedById) || null;
  const sent = (data.lessonSends || []).find((item) => item.lessonId === lessonId && item.targetUserId === user.id && !item.withdrawnAt);
  if (!sent) return null;
  const learner = (data.users || []).find((item) => item.id === sent.sharedById);
  return (data.users || []).find((item) => item.role === 'parent' && item.active !== false && String(item.learnerId) === String(learner?.learnerId)) || null;
}

function tutorRecipients(data, user, lesson) {
  const recipients = [];
  const parent = parentForTutorLesson(data, user, lesson.id);
  const teacher = classTeacherUser(data, lesson.className);
  if (parent) recipients.push({ role: 'parent', id: parent.id, name: parent.name });
  if (teacher) recipients.push({ role: 'teacher', id: teacher.id, name: teacher.name });
  return recipients;
}

function presentScript(data, user, script) {
  if (user.role === 'learner' && script.lessonId && availability(lessonOpenFor(data, user, script.lessonId)).expired) {
    return { ...script, body: '', expired: true };
  }
  return script;
}

function visibleSends(data, user, lessonIds) {
  return (data.lessonSends || []).filter((send) => {
    if (send.withdrawnAt || !lessonIds.has(send.lessonId)) return false;
    if (user.role === 'learner') return send.sharedById === user.id;
    if (user.role === 'parent' || user.role === 'tutor') return send.targetUserId === user.id;
    return ['teacher', 'admin'].includes(user.role);
  });
}

function visibleChecks(data, user, lessonIds) {
  return (data.lessonChecks || []).filter((item) => {
    if (!lessonIds.has(item.lessonId)) return false;
    if (user.role === 'learner') return item.learnerId === user.id;
    return ['teacher', 'admin'].includes(user.role);
  });
}

function visibleBookings(data, user, lessonIds) {
  return (data.bookings || []).filter((item) => {
    if (!lessonIds.has(item.lessonId)) return false;
    if (user.role === 'learner') return item.learnerId === user.id;
    if (user.role === 'teacher') return item.teacherUserId === user.id;
    return user.role === 'admin';
  });
}

function visibleFeedback(data, user) {
  return (data.feedback || []).filter((item) => item.authorId === user.id || item.recipientId === user.id);
}

function requireLearnerLesson(user, lessonId) {
  if (user.role !== 'learner') return { error: 'A learner uses this lesson action', status: 403 };
  const data = ensureEdu(load());
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not in your class', status: 404 };
  return { data, lesson };
}

function openLessonWindow(user, lessonId) {
  const found = requireLearnerLesson(user, lessonId);
  if (found.error) return found;
  const { data, lesson } = found;
  let open = lessonOpenFor(data, user, lessonId);
  if (!open) {
    const openedAt = nowIso();
    open = {
      id: `open-${Date.now()}`,
      lessonId,
      learnerId: user.id,
      openedAt,
      expiresAt: new Date(Date.parse(openedAt) + OPEN_WINDOW_MS).toISOString(),
    };
    data.lessonOpens.push(open);
    audit(data, user, 'lesson_opened', lesson.topic);
    save(data);
  }
  const windowInfo = availability(open);
  return { ok: true, availability: windowInfo, expired: windowInfo.expired, lesson };
}

function saveBlueFile(user, lessonId) {
  const opened = openLessonWindow(user, lessonId);
  if (opened.error) return opened;
  if (opened.expired) return { error: 'This replay has ended. Notes already in My Blue File stay there for revision.', status: 403 };
  const data = ensureEdu(load());
  const lesson = opened.lesson;
  const notes = (data.scripts || [])
    .filter((script) => script.lessonId === lessonId && (script.audiences || []).includes('learner'))
    .map((script) => `${script.title}\n${script.body}`);
  const teacherNote = lesson.teacherNote || {};
  const body = [
    lesson.summary,
    teacherNote.textbook ? `Textbook: ${teacherNote.textbook}` : '',
    teacherNote.guidance || '',
    teacherNote.practice || '',
    lesson.recap || '',
    notes.join('\n\n'),
  ].filter(Boolean).join('\n\n');
  const title = teacherNote.textbook ? `Teacher notes · ${teacherNote.textbook}` : 'Teacher notes';
  const existing = data.blueFile.find((item) => item.learnerId === user.id && item.lessonId === lessonId);
  if (existing) {
    existing.title = title;
    existing.body = body;
    existing.subject = lesson.subject;
    existing.topic = lesson.topic;
    existing.savedAt = nowIso();
  } else {
    data.blueFile.unshift({
      id: `blue-${Date.now()}`,
      learnerId: user.id,
      lessonId,
      subject: lesson.subject,
      topic: lesson.topic,
      title,
      body,
      savedAt: nowIso(),
    });
  }
  audit(data, user, 'blue_file_saved', lesson.topic);
  save(data);
  return { ok: true };
}

function sendLessonMaterial(user, lessonId, payload) {
  const target = String(payload.target || '').toLowerCase();
  if (target !== 'parent' && target !== 'tutor') return { error: 'Choose a parent or a tutor', status: 400 };
  const opened = openLessonWindow(user, lessonId);
  if (opened.error) return opened;
  if (opened.expired) return { error: 'This replay has ended, so it can no longer be sent.', status: 403 };
  const data = ensureEdu(load());
  const person = target === 'parent'
    ? (data.users || []).find((item) => item.id === linkedParent(data, user)?.id)
    : schoolTutor(data);
  if (!person) return { error: target === 'parent' ? 'No parent or guardian is linked to you' : 'No tutor account is set up for this school', status: 400 };
  const message = String(payload.message || '').trim().slice(0, 500);
  let send = data.lessonSends.find((item) => item.lessonId === lessonId && item.sharedById === user.id && item.targetUserId === person.id && !item.withdrawnAt);
  if (!send) {
    send = {
      id: `send-${Date.now()}`,
      lessonId,
      subject: opened.lesson.subject,
      topic: opened.lesson.topic,
      sharedById: user.id,
      sharedBy: user.name,
      targetRole: target,
      targetUserId: person.id,
      targetName: person.name,
      message,
      sentAt: nowIso(),
    };
    data.lessonSends.push(send);
  } else {
    send.message = message;
    send.sentAt = nowIso();
  }
  audit(data, user, 'lesson_sent', `${opened.lesson.topic} to ${person.name}`);
  save(data);
  return { ok: true, send };
}

function unsendLesson(user, lessonId, payload) {
  if (user.role !== 'learner') return { error: 'The learner who sent a lesson can take it back', status: 403 };
  const target = String(payload.target || '').toLowerCase();
  const data = ensureEdu(load());
  let found = false;
  data.lessonSends.forEach((send) => {
    if (send.lessonId === lessonId && send.sharedById === user.id && send.targetRole === target && !send.withdrawnAt) {
      send.withdrawnAt = nowIso();
      found = true;
    }
  });
  if (!found) return { error: 'This lesson is not shared with them', status: 404 };
  audit(data, user, 'lesson_unsent', `${lessonId} · ${target}`);
  save(data);
  return { ok: true };
}

function saveLessonCheck(user, lessonId, payload) {
  const found = requireLearnerLesson(user, lessonId);
  if (found.error) return found;
  const { data, lesson } = found;
  let check = data.lessonChecks.find((item) => item.lessonId === lessonId && item.learnerId === user.id);
  if (!check) {
    check = { id: `check-${Date.now()}`, lessonId, learnerId: user.id, learnerName: user.name, understood: false, stuckNote: '' };
    data.lessonChecks.push(check);
  }
  if (payload.understood !== undefined) check.understood = Boolean(payload.understood);
  if (payload.stuckNote !== undefined) check.stuckNote = String(payload.stuckNote || '').trim().slice(0, 500);
  check.updatedAt = nowIso();
  audit(data, user, 'lesson_check', `${lesson.topic}${check.understood ? ' · understood' : ''}`);
  save(data);
  return { ok: true, check };
}

function bookLessonSlot(user, lessonId, payload) {
  const found = requireLearnerLesson(user, lessonId);
  if (found.error) return found;
  const slots = bookingSlots();
  const slot = slots.find((item) => item.id === String(payload.slot || ''));
  if (!slot) return { error: 'Choose one of the open times', status: 400 };
  const { data, lesson } = found;
  const existing = data.bookings.find((item) => item.lessonId === lessonId && item.learnerId === user.id && item.slot === slot.id && item.status !== 'cancelled');
  if (existing) return { ok: true, booking: existing };
  const teacher = classTeacherUser(data, lesson.className);
  const booking = {
    id: `book-${Date.now()}`,
    lessonId,
    subject: lesson.subject,
    topic: lesson.topic,
    learnerId: user.id,
    learnerName: user.name,
    teacherUserId: teacher?.id || '',
    slot: slot.id,
    slotLabel: slot.label,
    status: 'pending',
    createdAt: nowIso(),
  };
  data.bookings.push(booking);
  audit(data, user, 'lesson_booked', `${lesson.topic} · ${slot.label}`);
  save(data);
  return { ok: true, booking };
}

function confirmBooking(user, bookingId) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'The class teacher confirms a session', status: 403 };
  const data = ensureEdu(load());
  const booking = data.bookings.find((item) => item.id === bookingId);
  if (!booking) return { error: 'That booking was not found', status: 404 };
  if (user.role === 'teacher' && booking.teacherUserId !== user.id) return { error: 'This session is with another teacher', status: 403 };
  booking.status = 'confirmed';
  booking.confirmedAt = nowIso();
  booking.confirmedBy = user.name;
  audit(data, user, 'booking_confirmed', `${booking.topic} · ${booking.slotLabel}`);
  save(data);
  return { ok: true, booking };
}

function submitQuiz(user, lessonId, payload) {
  const opened = openLessonWindow(user, lessonId);
  if (opened.error) return opened;
  if (opened.expired) return { error: 'This quiz closed when the replay ended. Saved notes stay in My Blue File.', status: 403 };
  const quiz = opened.lesson.quiz || [];
  if (!quiz.length) return { error: 'This lesson has no quiz yet', status: 404 };
  const answers = Array.isArray(payload.answers) ? payload.answers : [];
  const correct = quiz.map((item, index) => Number(answers[index]) === Number(item.answer));
  const score = correct.filter(Boolean).length;
  const data = ensureEdu(load());
  data.quizAttempts = data.quizAttempts.filter((item) => !(item.lessonId === lessonId && item.learnerId === user.id));
  data.quizAttempts.push({
    id: `quiz-${Date.now()}`,
    lessonId,
    learnerId: user.id,
    score,
    total: quiz.length,
    createdAt: nowIso(),
  });
  audit(data, user, 'quiz_submitted', `${opened.lesson.topic} · ${score}/${quiz.length}`);
  save(data);
  return { ok: true, score, total: quiz.length, correct };
}

function saveTeacherNote(user, lessonId, payload) {
  if (!['teacher', 'admin'].includes(user.role)) return { error: 'The class teacher adds lesson notes', status: 403 };
  const data = ensureEdu(load());
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not in your class', status: 404 };
  lesson.teacherNote = {
    textbook: String(payload.textbook || '').trim().slice(0, 160),
    guidance: String(payload.guidance || '').trim().slice(0, 800),
    practice: String(payload.practice || '').trim().slice(0, 800),
    updatedBy: user.name,
    updatedAt: nowIso(),
  };
  if (String(payload.quizText || '').trim()) {
    const quiz = parseQuiz(payload.quizText);
    if (!quiz.length) return { error: 'Write each quiz question as: question | choice | *correct choice', status: 400 };
    lesson.quiz = quiz;
  }
  audit(data, user, 'teacher_note_saved', lesson.topic);
  save(data);
  return { ok: true, teacherNote: lesson.teacherNote };
}

function sendFeedback(user, lessonId, payload) {
  const body = String(payload.body || '').trim().slice(0, 800);
  if (!body) return { error: 'Write the feedback first', status: 400 };
  if (!['teacher', 'admin', 'tutor'].includes(user.role)) return { error: 'The class teacher or tutor sends this note', status: 403 };
  const data = ensureEdu(load());
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not open to you', status: 404 };
  let recipient = null;
  let learnerName = '';
  if (user.role === 'tutor') {
    const recipients = tutorRecipients(data, user, lesson);
    recipient = recipients.find((item) => item.role === String(payload.recipient || 'parent'));
    recipient = recipient ? (data.users || []).find((item) => item.id === recipient.id) : null;
    const parent = parentForTutorLesson(data, user, lessonId);
    const learner = (data.learners || []).find((item) => String(item.id) === String(parent?.learnerId));
    learnerName = learner?.name || '';
  } else {
    const learner = (data.learners || []).find((item) => String(item.id) === String(payload.learnerId));
    if (!learner) return { error: 'Choose the learner this note is about', status: 400 };
    learnerName = learner.name;
    recipient = (data.users || []).find((item) => item.role === 'parent' && item.active !== false && String(item.learnerId) === String(learner.id));
  }
  if (!recipient) return { error: 'Choose the parent, guardian, or class teacher who should receive this note', status: 400 };
  const note = {
    id: `fb-${Date.now()}`,
    lessonId,
    subject: lesson.subject,
    topic: lesson.topic,
    authorId: user.id,
    authorName: user.name,
    authorRole: user.role,
    recipientId: recipient.id,
    recipientRole: recipient.role,
    recipientName: recipient.name,
    learnerName,
    body,
    createdAt: nowIso(),
  };
  data.feedback.push(note);
  audit(data, user, 'feedback_sent', `${lesson.topic} to ${recipient.name}`);
  save(data);
  return { ok: true, feedback: note };
}

function ensureDiary(data) {
  let changed = false;
  if (!Array.isArray(data.diaryPlanners)) {
    data.diaryPlanners = [];
    changed = true;
  }
  if (!Array.isArray(data.diaryEvents)) {
    data.diaryEvents = [];
    changed = true;
  }
  if (!Array.isArray(data.diaryNotifications)) {
    data.diaryNotifications = [];
    changed = true;
  }
  if (!Array.isArray(data.diaryRsvps)) {
    data.diaryRsvps = [];
    changed = true;
  }
  if (!Array.isArray(data.diaryConsents)) {
    data.diaryConsents = [];
    changed = true;
  }
  const parent = (data.users || []).find((item) => item.email === 'parent@school.local');
  const grade5 = (data.learners || []).filter((learner) => String(learner.grade || '').toLowerCase().startsWith('grade 5')).map((learner) => learner.id);
  if (parent && grade5.length >= 2 && !Array.isArray(parent.learnerIds)) {
    parent.learnerIds = grade5.slice(0, 2);
    changed = true;
  }
  if (!data.diaryPlanners.some((item) => item.id === 'planner-2026')) {
    data.diaryPlanners.unshift({
      id: 'planner-2026',
      title: '2026 school planner',
      fileName: '2026-school-planner.txt',
      body: 'Term dates, assemblies, and excursions for staff reference. Publish each item as its own School Diary event before families can see it.',
      uploadedBy: 'Ms Kholofelo',
      uploadedById: 'u-teacher-1',
      createdAt: '2026-12-09T08:00:00.000Z',
    });
    changed = true;
  }
  if (!data.diaryEvents.some((item) => item.id === 'event-excursion')) {
    data.diaryEvents.unshift({
      id: 'event-excursion',
      title: 'Grade 5 museum excursion',
      date: '2026-12-18',
      time: '08:30',
      venue: 'Science Museum',
      description: 'Grade 5 leaves for the Science Museum after register and returns before the end of the school day. Learners need a hat, water, and a packed lunch.',
      audience: { scope: 'grade', grade: 'Grade 5', className: '' },
      response: 'both',
      deadline: '2026-12-11',
      status: 'published',
      form: {
        fileName: 'grade-5-excursion-permission.txt',
        mime: 'text/plain',
        body: 'Mivali Demo Primary\nPermission for the Grade 5 museum excursion\n\nI give permission for my child to travel to the Science Museum on Friday 18 December 2026.\n\nChild: ____________________\nParent or guardian: ____________________\nSignature: ____________________\nDate: ____________________',
        data: '',
      },
      createdBy: 'Ms Kholofelo',
      createdById: 'u-teacher-1',
      publishedAt: '2026-12-09T08:05:00.000Z',
      updatedAt: '2026-12-09T08:05:00.000Z',
    });
    changed = true;
  }
  if (parent && !data.diaryNotifications.some((item) => item.eventId === 'event-excursion' && item.kind === 'published')) {
    data.diaryNotifications.push({
      id: 'dn-excursion-published',
      userId: parent.id,
      eventId: 'event-excursion',
      kind: 'published',
      title: 'Grade 5 museum excursion',
      body: 'A new school event is in your diary. A permission form is due on Friday 11 December.',
      createdAt: '2026-12-09T08:05:00.000Z',
      readAt: null,
    });
    changed = true;
  }
  return changed;
}

function diaryStaff(user) {
  return ['teacher', 'admin'].includes(user.role);
}

function audienceLabel(audience) {
  if (audience?.scope === 'school') return 'Whole school';
  if (audience?.scope === 'class') return audience.className || 'Class';
  return audience?.grade || 'Grade';
}

function learnerInAudience(learner, audience) {
  if (!audience) return false;
  if (audience.scope === 'school') return true;
  if (audience.scope === 'class') return learner.className === audience.className;
  const want = String(audience.grade || '').trim().toLowerCase();
  const grade = String(learner.grade || '').trim().toLowerCase();
  return Boolean(want) && (grade === want || grade.startsWith(want));
}

function eligibleLearners(data, event) {
  return (data.learners || []).filter((learner) => learnerInAudience(learner, event.audience));
}

function parentChildren(data, user) {
  const ids = new Set(parentLearnerIds(user));
  return (data.learners || []).filter((learner) => ids.has(String(learner.id)));
}

function parentsForEvent(data, event) {
  const learnerIds = new Set(eligibleLearners(data, event).map((learner) => String(learner.id)));
  return (data.users || []).filter((user) => user.role === 'parent' && user.active !== false && parentLearnerIds(user).some((id) => learnerIds.has(id)));
}

function needsRsvp(event) {
  return event.response === 'rsvp' || event.response === 'both';
}

function needsConsent(event) {
  return event.response === 'consent' || event.response === 'both';
}

function eventRsvp(data, eventId, learnerId) {
  return (data.diaryRsvps || []).find((item) => item.eventId === eventId && String(item.learnerId) === String(learnerId)) || null;
}

function eventConsent(data, eventId, learnerId) {
  return (data.diaryConsents || []).find((item) => item.eventId === eventId && String(item.learnerId) === String(learnerId)) || null;
}

function notifyDiaryParents(data, event, kind, body) {
  parentsForEvent(data, event).forEach((parent, index) => {
    data.diaryNotifications.push({
      id: `dn-${Date.now()}-${index}-${kind}`,
      userId: parent.id,
      eventId: event.id,
      kind,
      title: event.title,
      body,
      createdAt: nowIso(),
      readAt: null,
    });
  });
}

function childStatus(data, event, learner) {
  const rsvp = eventRsvp(data, event.id, learner.id);
  const consent = eventConsent(data, event.id, learner.id);
  return {
    id: learner.id,
    name: learner.name,
    grade: learner.grade,
    className: learner.className,
    rsvp: rsvp ? { status: rsvp.status, note: rsvp.note || '', updatedAt: rsvp.updatedAt } : null,
    consent: consent ? { id: consent.id, fileName: consent.fileName, mime: consent.mime, data: consent.data, submittedAt: consent.submittedAt } : null,
    rsvpOutstanding: needsRsvp(event) && event.status !== 'cancelled' && !rsvp,
    consentOutstanding: needsConsent(event) && event.status !== 'cancelled' && !consent,
  };
}

function presentDiaryEvent(data, user, event) {
  const base = {
    id: event.id,
    title: event.title,
    date: event.date,
    time: event.time || '',
    venue: event.venue || '',
    description: event.description || '',
    audience: event.audience,
    audienceLabel: audienceLabel(event.audience),
    response: event.response,
    deadline: event.deadline || '',
    status: event.status,
    needsRsvp: needsRsvp(event),
    needsConsent: needsConsent(event),
    form: event.form?.body || event.form?.data ? {
      fileName: event.form.fileName || 'permission-form.txt',
      mime: event.form.mime || 'text/plain',
      body: event.form.body || '',
      data: event.form.data || '',
    } : null,
    createdBy: event.createdBy,
  };
  if (user.role === 'parent') {
    const children = parentChildren(data, user).filter((learner) => learnerInAudience(learner, event.audience)).map((learner) => childStatus(data, event, learner));
    return { ...base, children };
  }
  const tracking = eligibleLearners(data, event).map((learner) => {
    const parent = (data.users || []).find((item) => item.role === 'parent' && item.active !== false && parentLearnerIds(item).includes(String(learner.id)));
    return { ...childStatus(data, event, learner), parentName: parent?.name || '' };
  });
  return { ...base, tracking };
}

function visibleDiaryEvents(data, user) {
  const events = data.diaryEvents || [];
  if (diaryStaff(user)) return events;
  if (user.role !== 'parent') return [];
  return events.filter((event) => parentChildren(data, user).some((learner) => learnerInAudience(learner, event.audience)));
}

function ensureDiaryReminders(data, user) {
  if (user.role !== 'parent') return false;
  const today = zaYmd(new Date());
  let changed = false;
  const before = data.diaryNotifications.length;
  data.diaryNotifications = data.diaryNotifications.filter((item) => {
    if (item.userId !== user.id || item.kind !== 'reminder') return true;
    const event = (data.diaryEvents || []).find((entry) => entry.id === item.eventId);
    if (!event || event.status === 'cancelled') return false;
    const outstanding = parentChildren(data, user)
      .filter((learner) => learnerInAudience(learner, event.audience))
      .filter((learner) => (needsRsvp(event) && !eventRsvp(data, event.id, learner.id)) || (needsConsent(event) && !eventConsent(data, event.id, learner.id)));
    return outstanding.length > 0;
  });
  if (data.diaryNotifications.length !== before) changed = true;
  visibleDiaryEvents(data, user).forEach((event) => {
    if (event.status === 'cancelled' || !event.deadline || event.deadline < today) return;
    const [year, month, day] = today.split('-').map(Number);
    const [dueYear, dueMonth, dueDay] = event.deadline.split('-').map(Number);
    const days = Math.round((Date.UTC(dueYear, dueMonth - 1, dueDay) - Date.UTC(year, month - 1, day)) / 86400000);
    if (days > 3) return;
    const outstanding = parentChildren(data, user)
      .filter((learner) => learnerInAudience(learner, event.audience))
      .filter((learner) => (needsRsvp(event) && !eventRsvp(data, event.id, learner.id)) || (needsConsent(event) && !eventConsent(data, event.id, learner.id)));
    if (!outstanding.length) return;
    if ((data.diaryNotifications || []).some((item) => item.userId === user.id && item.eventId === event.id && item.kind === 'reminder')) return;
    data.diaryNotifications.push({
      id: `dn-reminder-${event.id}-${user.id}`,
      userId: user.id,
      eventId: event.id,
      kind: 'reminder',
      title: event.title,
      body: `A response is still outstanding for ${outstanding.map((learner) => learner.name).join(' and ')}. The deadline is ${event.deadline}.`,
      createdAt: nowIso(),
      readAt: null,
    });
    changed = true;
  });
  return changed;
}

function diaryLibrary(user) {
  if (!diaryStaff(user) && user.role !== 'parent') return { error: 'School Diary is for parents and school staff', status: 403 };
  const data = load();
  if (ensureDiaryReminders(data, user)) save(data);
  const events = visibleDiaryEvents(data, user)
    .map((event) => presentDiaryEvent(data, user, event))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const grades = [...new Set((data.learners || []).map((learner) => String(learner.grade || '').replace(/[a-z]$/i, '').trim()).filter(Boolean))];
  return {
    role: user.role,
    personName: user.name,
    school: data.school?.name || 'Mivali',
    children: user.role === 'parent' ? parentChildren(data, user).map((learner) => ({ id: learner.id, name: learner.name, grade: learner.grade, className: learner.className })) : [],
    grades,
    classes: (data.classes || []).map((item) => item.name),
    planners: diaryStaff(user) ? data.diaryPlanners || [] : [],
    events,
    notifications: user.role === 'parent' ? (data.diaryNotifications || []).filter((item) => item.userId === user.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : [],
    forms: user.role === 'parent'
      ? (data.diaryConsents || []).filter((item) => item.parentId === user.id).map((item) => {
        const event = (data.diaryEvents || []).find((entry) => entry.id === item.eventId);
        const learner = (data.learners || []).find((entry) => String(entry.id) === String(item.learnerId));
        return { id: item.id, eventId: item.eventId, eventTitle: event?.title || 'Event', learnerName: learner?.name || 'Learner', fileName: item.fileName, mime: item.mime, data: item.data, submittedAt: item.submittedAt };
      })
      : [],
  };
}

function uploadPlanner(user, payload) {
  if (!diaryStaff(user)) return { error: 'A teacher or school admin uploads the planner', status: 403 };
  const title = String(payload.title || '').trim().slice(0, 160);
  const body = String(payload.body || '').trim().slice(0, 20000);
  if (!title || !body) return { error: 'Add a title and the planner text', status: 400 };
  const data = load();
  const planner = {
    id: `planner-${Date.now()}`,
    title,
    fileName: String(payload.fileName || '').slice(0, 180),
    body,
    uploadedBy: user.name,
    uploadedById: user.id,
    createdAt: nowIso(),
  };
  data.diaryPlanners.unshift(planner);
  audit(data, user, 'planner_uploaded', title);
  save(data);
  return { ok: true, planner };
}

function readAudience(data, payload) {
  const scope = String(payload.scope || '').toLowerCase();
  if (scope === 'school') return { scope: 'school', grade: '', className: '' };
  if (scope === 'class') {
    const className = String(payload.className || '').trim();
    const known = (data.classes || []).some((item) => item.name === className) || (data.learners || []).some((item) => item.className === className);
    if (!known) return { error: 'Choose a class' };
    return { scope: 'class', grade: '', className };
  }
  if (scope === 'grade') {
    const grade = String(payload.grade || '').trim();
    if (!grade) return { error: 'Choose a grade' };
    return { scope: 'grade', grade, className: '' };
  }
  return { error: 'Choose who this event is for' };
}

function readForm(payload) {
  const body = String(payload.formBody || '').trim().slice(0, 20000);
  const data = String(payload.formData || '');
  const fileName = String(payload.formFileName || 'permission-form.txt').slice(0, 180);
  if (data.length > 500000) return { error: 'That form file is too large. Keep it under 350 KB.' };
  if (!body && !data) return { error: 'Attach the permission form' };
  return { fileName, mime: String(payload.formMime || 'text/plain').slice(0, 80), body, data };
}

function createDiaryEvent(user, payload) {
  if (!diaryStaff(user)) return { error: 'A teacher or school admin publishes an event', status: 403 };
  const title = String(payload.title || '').trim().slice(0, 160);
  const date = String(payload.date || '').trim();
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Add a title and a date', status: 400 };
  const response = ['notice', 'rsvp', 'consent', 'both'].includes(payload.response) ? payload.response : '';
  if (!response) return { error: 'Choose whether families only read this, RSVP, or return a form', status: 400 };
  const data = load();
  const audience = readAudience(data, payload);
  if (audience.error) return { error: audience.error, status: 400 };
  let form = null;
  if (response === 'consent' || response === 'both') {
    form = readForm(payload);
    if (form.error) return { error: form.error, status: 400 };
  }
  const event = {
    id: `event-${Date.now()}`,
    title,
    date,
    time: String(payload.time || '').trim().slice(0, 20),
    venue: String(payload.venue || '').trim().slice(0, 160),
    description: String(payload.description || '').trim().slice(0, 2000),
    audience,
    response,
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(payload.deadline || '') ? payload.deadline : '',
    status: 'published',
    form,
    createdBy: user.name,
    createdById: user.id,
    publishedAt: nowIso(),
    updatedAt: nowIso(),
  };
  data.diaryEvents.unshift(event);
  notifyDiaryParents(data, event, 'published', `A new school event is in your diary${event.deadline ? `. Please respond by ${event.deadline}` : ''}.`);
  audit(data, user, 'event_published', `${event.title} · ${audienceLabel(audience)}`);
  save(data);
  return { ok: true, event };
}

function updateDiaryEvent(user, eventId, payload) {
  if (!diaryStaff(user)) return { error: 'A teacher or school admin updates an event', status: 403 };
  const data = load();
  const event = (data.diaryEvents || []).find((item) => item.id === eventId);
  if (!event || event.status === 'cancelled') return { error: 'That event is not open', status: 404 };
  const before = `${event.date} ${event.time} ${event.venue}`;
  if (payload.title) event.title = String(payload.title).trim().slice(0, 160);
  if (payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)) event.date = payload.date;
  if (payload.time !== undefined) event.time = String(payload.time || '').trim().slice(0, 20);
  if (payload.venue !== undefined) event.venue = String(payload.venue || '').trim().slice(0, 160);
  if (payload.description !== undefined) event.description = String(payload.description || '').trim().slice(0, 2000);
  if (payload.deadline !== undefined) event.deadline = /^\d{4}-\d{2}-\d{2}$/.test(payload.deadline || '') ? payload.deadline : '';
  event.updatedAt = nowIso();
  const after = `${event.date} ${event.time} ${event.venue}`;
  const moved = before !== after;
  const when = new Date(`${event.date}T12:00:00`).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
  notifyDiaryParents(data, event, 'changed', moved ? `${event.title} has moved to ${when}${event.time ? ` at ${event.time}` : ''}${event.venue ? `, ${event.venue}` : ''}.` : `${event.title} has been updated. Open School Diary for the latest details.`);
  audit(data, user, 'event_updated', event.title);
  save(data);
  return { ok: true, event };
}

function cancelDiaryEvent(user, eventId) {
  if (!diaryStaff(user)) return { error: 'A teacher or school admin cancels an event', status: 403 };
  const data = load();
  const event = (data.diaryEvents || []).find((item) => item.id === eventId);
  if (!event) return { error: 'That event was not found', status: 404 };
  event.status = 'cancelled';
  event.updatedAt = nowIso();
  notifyDiaryParents(data, event, 'cancelled', `${event.title} has been cancelled.`);
  audit(data, user, 'event_cancelled', event.title);
  save(data);
  return { ok: true };
}

function submitRsvp(user, eventId, payload) {
  if (user.role !== 'parent') return { error: 'A linked parent responds to an invitation', status: 403 };
  const status = payload.status === 'attending' ? 'attending' : payload.status === 'absent' ? 'absent' : '';
  if (!status) return { error: 'Choose I’ll attend or I can’t attend', status: 400 };
  const data = load();
  const event = visibleDiaryEvents(data, user).find((item) => item.id === eventId);
  if (!event || event.status === 'cancelled') return { error: 'That event is not open', status: 404 };
  if (!needsRsvp(event)) return { error: 'This event does not need an RSVP', status: 400 };
  const learner = parentChildren(data, user).find((item) => String(item.id) === String(payload.learnerId) && learnerInAudience(item, event.audience));
  if (!learner) return { error: 'Choose one of your linked children', status: 400 };
  const note = String(payload.note || '').trim().slice(0, 500);
  let rsvp = eventRsvp(data, eventId, learner.id);
  if (!rsvp) {
    rsvp = { id: `rsvp-${Date.now()}`, eventId, learnerId: learner.id, parentId: user.id };
    data.diaryRsvps.push(rsvp);
  }
  rsvp.status = status;
  rsvp.note = note;
  rsvp.updatedAt = nowIso();
  audit(data, user, 'event_rsvp', `${event.title} · ${learner.name} · ${status}`);
  save(data);
  return { ok: true, rsvp };
}

function submitConsent(user, eventId, payload) {
  if (user.role !== 'parent') return { error: 'A linked parent returns a consent form', status: 403 };
  const fileName = String(payload.fileName || '').trim().slice(0, 180);
  const dataUrl = String(payload.data || '');
  if (!fileName || !dataUrl) return { error: 'Upload the signed form', status: 400 };
  if (dataUrl.length > 500000) return { error: 'That file is too large. Keep it under 350 KB.', status: 400 };
  const data = load();
  const event = visibleDiaryEvents(data, user).find((item) => item.id === eventId);
  if (!event || event.status === 'cancelled') return { error: 'That event is not open', status: 404 };
  if (!needsConsent(event)) return { error: 'This event does not need a form', status: 400 };
  const learner = parentChildren(data, user).find((item) => String(item.id) === String(payload.learnerId) && learnerInAudience(item, event.audience));
  if (!learner) return { error: 'Choose one of your linked children', status: 400 };
  const existing = eventConsent(data, eventId, learner.id);
  const consent = {
    id: existing?.id || `consent-${Date.now()}`,
    eventId,
    learnerId: learner.id,
    parentId: user.id,
    fileName,
    mime: String(payload.mime || 'application/octet-stream').slice(0, 80),
    data: dataUrl,
    submittedAt: nowIso(),
  };
  if (existing) Object.assign(existing, consent);
  else data.diaryConsents.push(consent);
  audit(data, user, 'consent_received', `${event.title} · ${learner.name}`);
  save(data);
  return { ok: true, consent: { id: consent.id, fileName, submittedAt: consent.submittedAt, learnerName: learner.name } };
}

function readDiaryNotification(user, notificationId) {
  if (user.role !== 'parent') return { error: 'Forbidden', status: 403 };
  const data = load();
  const item = (data.diaryNotifications || []).find((entry) => entry.id === notificationId && entry.userId === user.id);
  if (!item) return { error: 'That notice was not found', status: 404 };
  item.readAt = item.readAt || nowIso();
  save(data);
  return { ok: true };
}

module.exports = {
  MESSAGE_MAX,
  getSession,
  destroySession,
  publicUser,
  login,
  dashboard,
  submitCheckIn,
  updateAlert,
  addFollowUp,
  createTeacher,
  createLearner,
  createClass,
  deleteLearner,
  deleteTeacher,
  deleteClass,
  updateLearner,
  updateTeacher,
  updateClass,
  updateSchool,
  load,
  myEduLibrary,
  publishLesson,
  shareLesson,
  approveLesson,
  withdrawLesson,
  saveLessonReflection,
  uploadScript,
  shareScript,
  withdrawScriptShare,
  openLessonWindow,
  saveBlueFile,
  sendLessonMaterial,
  unsendLesson,
  saveLessonCheck,
  bookLessonSlot,
  confirmBooking,
  submitQuiz,
  saveTeacherNote,
  sendFeedback,
  diaryLibrary,
  uploadPlanner,
  createDiaryEvent,
  updateDiaryEvent,
  cancelDiaryEvent,
  submitRsvp,
  submitConsent,
  readDiaryNotification,
};
