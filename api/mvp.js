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
  if (user.role !== 'tutor') return lesson;
  const share = tutorShare(data, user, lesson.id);
  if (share && share.status === 'pending') {
    return {
      id: lesson.id,
      className: lesson.className,
      subject: lesson.subject,
      topic: lesson.topic,
      taughtOn: lesson.taughtOn,
      teacherName: lesson.teacherName,
      format: lesson.format,
      access: 'pending',
      summary: '',
      steps: [],
      workedExample: '',
      recap: '',
      similarQuestion: '',
      similarAnswer: '',
    };
  }
  return { ...lesson, access: 'approved' };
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

function linkedParent(data, user) {
  if (user.role !== 'learner') return null;
  const parent = (data.users || []).find(
    (item) => item.role === 'parent' && item.active !== false && String(item.learnerId) === String(user.learnerId),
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
  const data = load();
  const lessons = visibleLessons(data, user).map((lesson) => presentLesson(data, user, lesson));
  const scripts = visibleScripts(data, user);
  const tutor = data.users.find((item) => item.role === 'tutor' && item.active !== false);
  const parent = linkedParent(data, user);
  return {
    role: user.role,
    personName: user.name,
    className: classForUser(data, user),
    school: data.school?.name || 'Mivali',
    tutor: tutor ? { id: tutor.id, name: tutor.name } : null,
    parent: parent ? { id: parent.id, name: parent.name } : null,
    classes: (data.classes || []).map((item) => ({ id: item.id, name: item.name, grade: item.grade })),
    lessons,
    scripts,
    scriptShares: visibleScriptShares(data, user, scripts),
    shares: (data.lessonShares || []).filter((share) => lessons.some((lesson) => lesson.id === share.lessonId)),
    reflections: ['teacher', 'admin'].includes(user.role)
      ? (data.lessonReflections || []).filter((item) => lessons.some((lesson) => lesson.id === item.lessonId))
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
  const lesson = {
    id: `lesson-${Date.now()}`,
    className,
    subject: 'Mathematics',
    topic,
    taughtOn: payload.taughtOn || new Date().toISOString().slice(0, 10),
    teacherName: teacher?.name || user.name,
    format: payload.format || 'whiteboard-video',
    summary: recap || steps[0].narration,
    steps,
    workedExample: String(payload.workedExample || '').trim() || 'Worked example to be added in class.',
    recap: recap || 'Replay the steps above. This short recap is for families who prefer text.',
    similarQuestion: '',
    similarAnswer: '',
    postingSeconds: Math.max(1, Number(payload.postingSeconds) || 1),
    createdAt: nowIso(),
  };
  data.lessons.unshift(lesson);
  audit(data, user, 'lesson_published', `${lesson.topic} · ${lesson.className}`);
  save(data);
  return { ok: true, lesson };
}

function shareLesson(user, lessonId) {
  if (user.role !== 'parent') return { error: 'A linked parent requests one lesson for aftercare', status: 403 };
  const data = load();
  const lesson = visibleLessons(data, user).find((item) => item.id === lessonId);
  if (!lesson) return { error: 'That lesson is not in your class', status: 404 };
  const existing = activeShare(data, lessonId);
  if (existing) return { ok: true, share: existing };
  const tutor = data.users.find((item) => item.role === 'tutor' && item.active !== false);
  if (!tutor) return { error: 'No aftercare tutor account is set up for this school', status: 400 };
  const share = {
    id: `share-${Date.now()}`,
    lessonId,
    tutorId: tutor.id,
    tutorName: tutor.name,
    sharedBy: user.name,
    sharedById: user.id,
    status: 'pending',
    requestedAt: nowIso(),
  };
  data.lessonShares.push(share);
  audit(data, user, 'lesson_requested', `${lesson.topic} for ${tutor.name}`);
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
  if (user.role === 'tutor' && !shareIsApproved(tutorShare(data, user, lessonId))) {
    return { error: 'The teacher has not approved this lesson yet', status: 403 };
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
  const script = {
    id: `script-${Date.now()}`,
    className,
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
};
