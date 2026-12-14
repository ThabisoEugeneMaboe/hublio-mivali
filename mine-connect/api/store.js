const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_PATH = path.join(__dirname, 'data.json');
const OUTCOMES = [
  'Supplies delivered',
  'Could not deliver',
  'No longer needed',
  'Assistance provided',
  'Could not assist',
];

function hashSecret(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function fail(status, error) {
  return { error, status };
}

function agoIso(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function seed() {
  const secret = hashSecret('demo');
  const users = [
    { id: 'u-thabiso', name: 'Thabiso Maboe', role: 'duty', email: 'thabiso@surface.local', secret },
    { id: 'u-kholofelo', name: 'Kholofelo Mabilo', role: 'backup', email: 'kholofelo@surface.local', secret },
    { id: 'u-megan', name: 'Megan Wright', role: 'control', email: 'megan@surface.local', secret },
    { id: 'u-johan', name: 'Johan Pretorius', role: 'duty', email: 'johan@surface.local', secret },
    { id: 'u-elize', name: 'Elize van der Merwe', role: 'backup', email: 'elize@surface.local', secret },
  ];

  const data = {
    version: 1,
    settings: {
      siteName: 'Surface facility',
      escalationSeconds: 60,
      overdueSeconds: 30 * 60,
      staleLookupSeconds: 10 * 60,
      scope:
        'Routine service requests at two surface locations. Emergency calls, underground use and hazardous areas are outside this trial.',
    },
    seq: { job: 1003, event: 5005 },
    currentShiftId: 'shift-day',
    users,
    facilities: [
      {
        id: 'fac-north',
        name: 'Ablution Block North',
        area: 'Surface ablution, north of the change house',
      },
      {
        id: 'fac-south',
        name: 'Ablution Block South',
        area: 'Surface ablution, south gate',
      },
    ],
    shifts: [
      {
        id: 'shift-day',
        name: 'Day shift',
        window: '06:00–18:00',
        dutyUserId: 'u-thabiso',
        backupUserId: 'u-kholofelo',
      },
      {
        id: 'shift-night',
        name: 'Night shift',
        window: '18:00–06:00',
        dutyUserId: 'u-johan',
        backupUserId: 'u-elize',
      },
    ],
    devices: [
      {
        id: 'FLIC-XL-01',
        kind: 'fixed',
        label: 'North ablution button',
        requestType: 'Request supplies',
        facilityId: 'fac-north',
        connectivity: 'online',
        employeeId: null,
        custody: [],
        lookup: null,
        note: 'Fixed button. Identifies the facility, not a person.',
      },
      {
        id: 'FLIC-XL-02',
        kind: 'fixed',
        label: 'South ablution button',
        requestType: 'Request supplies',
        facilityId: 'fac-south',
        connectivity: 'online',
        employeeId: null,
        custody: [],
        lookup: null,
        note: 'Fixed button. Identifies the facility, not a person.',
      },
      {
        id: 'FLIC-2-01',
        kind: 'wearable',
        label: 'Vest button',
        requestType: 'Assistance',
        facilityId: null,
        connectivity: 'online',
        employeeId: 'TEST-2041',
        custody: [
          {
            action: 'issued',
            employeeId: 'TEST-2041',
            at: agoIso(70),
            by: 'u-megan',
          },
        ],
        lookup: {
          label: 'Surface yard, gate 2',
          at: agoIso(40),
          source: 'Permitted lookup',
        },
        note: 'Bench comparison only. This button cannot confirm that a person is responding.',
      },
      {
        id: 'FLIC-2-02',
        kind: 'wearable',
        label: 'Spare vest button',
        requestType: 'Assistance',
        facilityId: null,
        connectivity: 'unknown',
        employeeId: null,
        custody: [],
        lookup: null,
        note: 'In stores. Issue it against a test identifier before a bench press.',
      },
    ],
    jobs: [],
    events: [],
    handoverLog: [],
    sessions: {},
  };

  const north = data.devices[0];
  const south = data.devices[1];
  const vest = data.devices[2];

  const jobA = {
    id: 'JOB-1001',
    shiftId: 'shift-day',
    openedShiftId: 'shift-day',
    deviceId: north.id,
    facilityId: north.facilityId,
    requestType: north.requestType,
    source: 'fixed',
    employeeId: null,
    location: locate(data, north),
    pressedAt: agoIso(8),
    receivedAt: agoIso(8),
    delayed: false,
    status: 'open',
    acceptedAt: null,
    acceptedBy: null,
    assignedTo: null,
    escalatedAt: agoIso(7),
    escalatedTo: 'u-kholofelo',
    closedAt: null,
    closedBy: null,
    outcome: null,
    closeNote: null,
    debriefConfirmed: false,
    pressCount: 1,
    handedFrom: null,
    timeline: [
      {
        at: agoIso(8),
        kind: 'received',
        text: 'System recorded the press. This is not a person responding.',
        actorId: null,
      },
      {
        at: agoIso(8),
        kind: 'located',
        text: 'Registered facility: Ablution Block North.',
        actorId: null,
      },
      {
        at: agoIso(7),
        kind: 'escalated',
        text: 'No acceptance within the agreed interval. Backup notified: Kholofelo Mabilo.',
        actorId: null,
      },
    ],
  };

  const jobB = {
    id: 'JOB-1002',
    shiftId: 'shift-day',
    openedShiftId: 'shift-day',
    deviceId: south.id,
    facilityId: south.facilityId,
    requestType: south.requestType,
    source: 'fixed',
    employeeId: null,
    location: locate(data, south),
    pressedAt: agoIso(50),
    receivedAt: agoIso(50),
    delayed: false,
    status: 'accepted',
    acceptedAt: agoIso(42),
    acceptedBy: 'u-thabiso',
    assignedTo: 'u-thabiso',
    escalatedAt: agoIso(49),
    escalatedTo: 'u-kholofelo',
    closedAt: null,
    closedBy: null,
    outcome: null,
    closeNote: null,
    debriefConfirmed: false,
    pressCount: 2,
    handedFrom: null,
    timeline: [
      {
        at: agoIso(50),
        kind: 'received',
        text: 'System recorded the press. This is not a person responding.',
        actorId: null,
      },
      {
        at: agoIso(50),
        kind: 'located',
        text: 'Registered facility: Ablution Block South.',
        actorId: null,
      },
      {
        at: agoIso(49),
        kind: 'escalated',
        text: 'No acceptance within the agreed interval. Backup notified: Kholofelo Mabilo.',
        actorId: null,
      },
      {
        at: agoIso(42),
        kind: 'accepted',
        text: 'Accepted by Thabiso Maboe.',
        actorId: 'u-thabiso',
      },
      {
        at: agoIso(42),
        kind: 'assigned',
        text: 'Assigned to Thabiso Maboe.',
        actorId: 'u-thabiso',
      },
      {
        at: agoIso(40),
        kind: 'action',
        text: 'Stores confirmed soap and paper towels. Collection arranged from the surface yard.',
        actorId: 'u-thabiso',
      },
      {
        at: agoIso(20),
        kind: 'repeat',
        text: 'Repeat press from FLIC-XL-02. No second job opened.',
        actorId: null,
      },
    ],
  };

  const jobC = {
    id: 'JOB-1003',
    shiftId: 'shift-day',
    openedShiftId: 'shift-day',
    deviceId: north.id,
    facilityId: north.facilityId,
    requestType: north.requestType,
    source: 'fixed',
    employeeId: null,
    location: locate(data, north),
    pressedAt: agoIso(180),
    receivedAt: agoIso(180),
    delayed: false,
    status: 'closed',
    acceptedAt: agoIso(178),
    acceptedBy: 'u-thabiso',
    assignedTo: 'u-thabiso',
    escalatedAt: null,
    escalatedTo: null,
    closedAt: agoIso(150),
    closedBy: 'u-thabiso',
    outcome: 'Supplies delivered',
    closeNote: 'Towels and soap signed in at the debrief.',
    debriefConfirmed: true,
    pressCount: 1,
    handedFrom: null,
    timeline: [
      {
        at: agoIso(180),
        kind: 'received',
        text: 'System recorded the press. This is not a person responding.',
        actorId: null,
      },
      {
        at: agoIso(180),
        kind: 'located',
        text: 'Registered facility: Ablution Block North.',
        actorId: null,
      },
      {
        at: agoIso(178),
        kind: 'accepted',
        text: 'Accepted by Thabiso Maboe.',
        actorId: 'u-thabiso',
      },
      {
        at: agoIso(150),
        kind: 'closed',
        text: 'Closed by Thabiso Maboe. Outcome: Supplies delivered. Worker confirmed receipt at the debrief.',
        actorId: 'u-thabiso',
      },
    ],
  };

  data.jobs = [jobA, jobB, jobC];
  data.events = [
    eventRow('EVT-5001', north, jobA, 'job', false, jobA.pressedAt),
    eventRow('EVT-5002', south, jobB, 'job', false, jobB.pressedAt),
    eventRow('EVT-5003', south, jobB, 'duplicate', false, agoIso(20)),
    eventRow('EVT-5004', north, jobC, 'job', false, jobC.pressedAt),
    {
      id: 'EVT-5005',
      deviceId: vest.id,
      shiftId: 'shift-day',
      pressedAt: agoIso(15),
      receivedAt: agoIso(15),
      kind: 'ok',
      result: 'ok',
      delivery: 'live',
      delayed: false,
      held: false,
      jobId: null,
      employeeId: 'TEST-2041',
      note: 'OK recorded for TEST-2041. No request opened.',
    },
  ];

  return data;
}

function eventRow(id, device, job, result, delayed, pressedAt) {
  return {
    id,
    deviceId: device.id,
    shiftId: 'shift-day',
    pressedAt,
    receivedAt: pressedAt,
    kind: 'request',
    result,
    delivery: 'live',
    delayed,
    held: false,
    jobId: job.id,
    employeeId: null,
    note: result === 'duplicate' ? 'Retry attached to ' + job.id + '.' : 'New request opened.',
  };
}

function load() {
  if (!fs.existsSync(DATA_PATH)) {
    const data = seed();
    save(data);
    return data;
  }
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  return JSON.parse(raw);
}

function save(data) {
  const tmp = DATA_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DATA_PATH);
}

function userById(data, id) {
  return data.users.find((user) => user.id === id) || null;
}

function currentShift(data) {
  return data.shifts.find((shift) => shift.id === data.currentShiftId) || data.shifts[0];
}

function onShift(user, data) {
  if (!user) return false;
  if (user.role === 'control') return true;
  const shift = currentShift(data);
  return user.id === shift.dutyUserId || user.id === shift.backupUserId;
}

function locate(data, device) {
  if (device.kind === 'fixed') {
    const facility = data.facilities.find((item) => item.id === device.facilityId);
    if (!facility) {
      return {
        status: 'missing',
        label: 'Facility not registered',
        detail: 'This button has no facility.',
        source: 'Registered facility',
        at: null,
      };
    }
    return {
      status: 'known',
      label: facility.name,
      detail: facility.area,
      source: 'Registered facility',
      at: null,
    };
  }
  if (!device.lookup) {
    return {
      status: 'missing',
      label: 'Location unavailable',
      detail: 'No permitted lookup on file.',
      source: 'Permitted lookup',
      at: null,
    };
  }
  const age = Date.now() - new Date(device.lookup.at).getTime();
  const stale = age > data.settings.staleLookupSeconds * 1000;
  return {
    status: stale ? 'stale' : 'known',
    label: device.lookup.label,
    detail: stale ? 'Lookup is older than 10 minutes.' : 'Lookup is current.',
    source: device.lookup.source || 'Permitted lookup',
    at: device.lookup.at,
  };
}

function publicUser(user, data) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email,
    onShift: onShift(user, data),
  };
}

function names(data) {
  const map = {};
  data.users.forEach((user) => {
    map[user.id] = user.name;
  });
  return map;
}

function navCounts(data) {
  const jobs = data.jobs.filter((job) => job.shiftId === data.currentShiftId);
  return {
    open: jobs.filter((job) => job.status !== 'closed').length,
    escalated: jobs.filter((job) => job.status !== 'closed' && job.escalatedAt && !job.acceptedAt).length,
    held: data.events.filter((event) => event.held).length,
  };
}

function contextFor(data, user) {
  const shift = currentShift(data);
  const duty = userById(data, shift.dutyUserId);
  const backup = userById(data, shift.backupUserId);
  return {
    siteName: data.settings.siteName,
    scope: data.settings.scope,
    shift: {
      id: shift.id,
      name: shift.name,
      window: shift.window,
      duty: duty ? duty.name : 'Unassigned',
      backup: backup ? backup.name : 'Unassigned',
    },
    escalationSeconds: data.settings.escalationSeconds,
    overdueSeconds: data.settings.overdueSeconds,
    onShift: onShift(user, data),
    nav: navCounts(data),
    viewer: publicUser(user, data),
  };
}

function isOverdue(data, job) {
  if (job.status === 'closed') return false;
  return Date.now() - new Date(job.receivedAt).getTime() > data.settings.overdueSeconds * 1000;
}

function stageState(job) {
  const accepted = Boolean(job.acceptedAt);
  const closed = job.status === 'closed';
  const escalated = Boolean(job.escalatedAt);
  let escalate = 'waiting';
  if (escalated) escalate = 'done';
  else if (accepted) escalate = 'skipped';

  let accept = 'waiting';
  if (accepted) accept = 'done';
  else accept = 'current';

  let close = 'waiting';
  if (closed) close = 'done';
  else if (accepted) close = 'current';

  const locateState = job.location && job.location.status === 'known' ? 'done' : 'attention';

  return [
    { id: 'register', label: 'Register', state: 'done' },
    { id: 'receive', label: 'Receive', state: 'done' },
    { id: 'locate', label: 'Locate', state: locateState },
    { id: 'accept', label: 'Accept', state: accept },
    { id: 'escalate', label: 'Escalate', state: escalate },
    { id: 'close', label: 'Close', state: close },
  ];
}

function presentJob(data, job, user) {
  const who = names(data);
  const device = data.devices.find((item) => item.id === job.deviceId);
  const overdue = isOverdue(data, job);
  let stamp = 'Received';
  if (job.status === 'closed') stamp = 'Closed';
  else if (!job.acceptedAt && job.escalatedAt) stamp = 'Escalated';
  else if (job.acceptedAt) stamp = 'Accepted';

  const acting = onShift(user, data);
  return {
    id: job.id,
    requestType: job.requestType,
    source: job.source,
    deviceId: job.deviceId,
    deviceLabel: device ? device.label : job.deviceId,
    connectivity: device ? device.connectivity : 'unknown',
    employeeId: job.employeeId,
    facilityId: job.facilityId,
    location: job.location,
    latestLocation: device && device.kind === 'wearable' ? locate(data, device) : null,
    pressedAt: job.pressedAt,
    receivedAt: job.receivedAt,
    delayed: job.delayed,
    status: job.status,
    stamp,
    overdue,
    acceptedAt: job.acceptedAt,
    acceptedBy: job.acceptedBy ? who[job.acceptedBy] : null,
    assignedTo: job.assignedTo ? who[job.assignedTo] : null,
    assignedToId: job.assignedTo,
    escalatedAt: job.escalatedAt,
    escalatedTo: job.escalatedTo ? who[job.escalatedTo] : null,
    closedAt: job.closedAt,
    closedBy: job.closedBy ? who[job.closedBy] : null,
    outcome: job.outcome,
    closeNote: job.closeNote,
    debriefConfirmed: job.debriefConfirmed,
    pressCount: job.pressCount,
    handedFrom: job.handedFrom,
    stages: stageState(job),
    timeline: job.timeline.map((entry) => ({
      ...entry,
      actor: entry.actorId ? who[entry.actorId] : null,
    })),
    permissions: {
      accept: acting && job.status !== 'closed' && !job.acceptedAt,
      work: acting && job.status !== 'closed' && Boolean(job.acceptedAt),
      reopen: acting && job.status === 'closed',
    },
  };
}

function tick(data) {
  let changed = false;
  for (const job of data.jobs) {
    if (job.status === 'closed' || job.acceptedAt || job.escalatedAt) continue;
    const age = Date.now() - new Date(job.receivedAt).getTime();
    if (age < data.settings.escalationSeconds * 1000) continue;
    const shift = data.shifts.find((item) => item.id === job.shiftId) || currentShift(data);
    const backup = userById(data, shift.backupUserId);
    job.escalatedAt = new Date().toISOString();
    job.escalatedTo = shift.backupUserId;
    job.timeline.push({
      at: job.escalatedAt,
      kind: 'escalated',
      text:
        'No acceptance within the agreed interval. Backup notified: ' +
        (backup ? backup.name : 'backup') +
        '.',
      actorId: null,
    });
    changed = true;
  }
  return changed;
}

function withTick(data) {
  if (tick(data)) save(data);
  return data;
}

function login(payload) {
  const data = load();
  const email = String(payload.email || '').trim().toLowerCase();
  const secret = String(payload.secret || '');
  const user = data.users.find((item) => item.email === email);
  if (!user || !safeEqual(hashSecret(secret), user.secret)) {
    return fail(401, 'Those details do not match a Mine Connect account.');
  }
  const token = crypto.randomBytes(24).toString('hex');
  data.sessions[token] = {
    userId: user.id,
    expires: Date.now() + 12 * 60 * 60 * 1000,
  };
  save(data);
  return { token, user: publicUser(user, data), context: contextFor(data, user) };
}

function destroySession(token) {
  if (!token) return;
  const data = load();
  if (data.sessions[token]) {
    delete data.sessions[token];
    save(data);
  }
}

function getSession(token) {
  if (!token) return null;
  const data = load();
  const session = data.sessions[token];
  if (!session || session.expires < Date.now()) return null;
  const user = userById(data, session.userId);
  if (!user) return null;
  return user;
}

function requireShift(user, data) {
  if (!onShift(user, data)) {
    const shift = currentShift(data);
    return fail(403, 'You are not on ' + shift.name + '. Control hands unresolved requests over at the end of the shift.');
  }
  return null;
}

function queue(user) {
  const data = withTick(load());
  const jobs = data.jobs
    .filter((job) => job.shiftId === data.currentShiftId)
    .map((job) => presentJob(data, job, user))
    .sort(compareJobs);
  return { context: contextFor(data, user), jobs, outcomes: OUTCOMES };
}

function compareJobs(a, b) {
  const rank = (job) => {
    if (job.status !== 'closed' && !job.acceptedAt && job.escalatedAt) return 0;
    if (job.status !== 'closed' && !job.acceptedAt) return 1;
    if (job.status !== 'closed' && job.overdue) return 2;
    if (job.status !== 'closed') return 3;
    return 4;
  };
  const diff = rank(a) - rank(b);
  if (diff) return diff;
  return new Date(a.receivedAt) - new Date(b.receivedAt);
}

function getJob(user, id) {
  const data = withTick(load());
  const job = data.jobs.find((item) => item.id === id);
  if (!job) return fail(404, 'That request is not on the platform.');
  return {
    context: contextFor(data, user),
    job: presentJob(data, job, user),
    team: data.users.map((item) => ({ id: item.id, name: item.name, role: item.role })),
    outcomes: OUTCOMES,
  };
}

function mutateJob(user, id, change) {
  const data = withTick(load());
  const denied = requireShift(user, data);
  if (denied) return denied;
  const job = data.jobs.find((item) => item.id === id);
  if (!job) return fail(404, 'That request is not on the platform.');
  const result = change(data, job);
  if (result && result.error) return result;
  save(data);
  return {
    context: contextFor(data, user),
    job: presentJob(data, job, user),
    message: result && result.message,
  };
}

function accept(user, id) {
  return mutateJob(user, id, (data, job) => {
    if (job.status === 'closed') return fail(409, 'This request is already closed.');
    if (job.acceptedAt) return fail(409, 'A person has already accepted this request.');
    job.status = 'accepted';
    job.acceptedAt = new Date().toISOString();
    job.acceptedBy = user.id;
    if (!job.assignedTo) job.assignedTo = user.id;
    job.timeline.push({
      at: job.acceptedAt,
      kind: 'accepted',
      text: 'Accepted by ' + user.name + '.',
      actorId: user.id,
    });
    return {
      message: 'You accepted ' + job.id + '. The button cannot show this to the worker.',
    };
  });
}

function assign(user, id, payload) {
  return mutateJob(user, id, (data, job) => {
    if (!job.acceptedAt) return fail(409, 'Accept the request before assigning it.');
    if (job.status === 'closed') return fail(409, 'Reopen the request before assigning it.');
    const assignee = userById(data, payload.assigneeId);
    if (!assignee) return fail(400, 'Choose a person on the team.');
    job.assignedTo = assignee.id;
    job.timeline.push({
      at: new Date().toISOString(),
      kind: 'assigned',
      text: 'Assigned to ' + assignee.name + '.',
      actorId: user.id,
    });
    return { message: job.id + ' is assigned to ' + assignee.name + '.' };
  });
}

function addAction(user, id, payload) {
  return mutateJob(user, id, (data, job) => {
    if (!job.acceptedAt) return fail(409, 'Accept the request before adding an action.');
    if (job.status === 'closed') return fail(409, 'Reopen the request before adding an action.');
    const note = String(payload.note || '').trim();
    if (!note) return fail(400, 'Write what was done.');
    if (note.length > 500) return fail(400, 'Keep the note under 500 characters.');
    job.timeline.push({
      at: new Date().toISOString(),
      kind: 'action',
      text: note,
      actorId: user.id,
    });
    return { message: 'Action recorded on ' + job.id + '.' };
  });
}

function close(user, id, payload) {
  return mutateJob(user, id, (data, job) => {
    if (!job.acceptedAt) {
      return fail(409, 'Accept the request first. Closing it is not a substitute for a person taking it.');
    }
    if (job.status === 'closed') return fail(409, 'This request is already closed.');
    const outcome = String(payload.outcome || '');
    if (!OUTCOMES.includes(outcome)) return fail(400, 'Choose an outcome.');
    const note = String(payload.note || '').trim();
    if (note.length > 500) return fail(400, 'Keep the note under 500 characters.');
    job.status = 'closed';
    job.closedAt = new Date().toISOString();
    job.closedBy = user.id;
    job.outcome = outcome;
    job.closeNote = note || null;
    job.debriefConfirmed = Boolean(payload.debriefConfirmed);
    const debrief = job.debriefConfirmed ? ' Worker confirmed receipt at the debrief.' : '';
    job.timeline.push({
      at: job.closedAt,
      kind: 'closed',
      text: 'Closed by ' + user.name + '. Outcome: ' + outcome + '.' + (note ? ' ' + note : '') + debrief,
      actorId: user.id,
    });
    return { message: job.id + ' is closed. Outcome: ' + outcome + '.' };
  });
}

function reopen(user, id) {
  return mutateJob(user, id, (data, job) => {
    if (job.status !== 'closed') return fail(409, 'This request is still open.');
    const previous = job.outcome;
    job.status = 'accepted';
    job.closedAt = null;
    job.closedBy = null;
    job.outcome = null;
    job.closeNote = null;
    job.debriefConfirmed = false;
    job.acceptedAt = new Date().toISOString();
    job.acceptedBy = user.id;
    job.timeline.push({
      at: job.acceptedAt,
      kind: 'reopened',
      text: 'Reopened by ' + user.name + '. Previous outcome: ' + (previous || 'unrecorded') + '.',
      actorId: user.id,
    });
    return { message: job.id + ' is open again, accepted by you.' };
  });
}

function presentDevice(data, device) {
  const facility = data.facilities.find((item) => item.id === device.facilityId);
  const openJob = data.jobs.find((job) => job.deviceId === device.id && job.status !== 'closed');
  return {
    id: device.id,
    kind: device.kind,
    label: device.label,
    requestType: device.requestType,
    facilityId: device.facilityId,
    facilityName: facility ? facility.name : null,
    facilityArea: facility ? facility.area : null,
    connectivity: device.connectivity,
    employeeId: device.employeeId,
    custody: device.custody,
    location: locate(data, device),
    note: device.note,
    openJobId: openJob ? openJob.id : null,
    held: data.events.filter((event) => event.deviceId === device.id && event.held).length,
  };
}

function devices(user) {
  const data = withTick(load());
  return {
    context: contextFor(data, user),
    devices: data.devices.map((device) => presentDevice(data, device)),
    facilities: data.facilities,
    canRegister: user.role === 'control',
  };
}

function createDevice(user, payload) {
  if (user.role !== 'control') return fail(403, 'The control room registers buttons.');
  const data = load();
  const kind = payload.kind === 'wearable' ? 'wearable' : 'fixed';
  if (kind === 'fixed') {
    const facility = data.facilities.find((item) => item.id === payload.facilityId);
    if (!facility) return fail(400, 'Choose a facility.');
    const requestType = String(payload.requestType || '').trim();
    if (!requestType || requestType.length > 60) return fail(400, 'Give the button one request type.');
    const id = nextDeviceId(data, 'FLIC-XL-');
    data.devices.push({
      id,
      kind,
      label: facility.name + ' button',
      requestType,
      facilityId: facility.id,
      connectivity: 'online',
      employeeId: null,
      custody: [],
      lookup: null,
      note: 'Fixed button. Identifies the facility, not a person.',
    });
    save(data);
    return { context: contextFor(data, user), devices: data.devices.map((device) => presentDevice(data, device)), message: id + ' is linked to ' + facility.name + '.' };
  }
  const id = nextDeviceId(data, 'FLIC-2-');
  data.devices.push({
    id,
    kind,
    label: 'Vest button',
    requestType: 'Assistance',
    facilityId: null,
    connectivity: 'unknown',
    employeeId: null,
    custody: [],
    lookup: null,
    note: 'Bench comparison only. This button cannot confirm that a person is responding.',
  });
  save(data);
  return { context: contextFor(data, user), message: id + ' is in stores. Issue it before a bench press.' };
}

function nextDeviceId(data, prefix) {
  const numbers = data.devices
    .filter((device) => device.id.startsWith(prefix))
    .map((device) => Number(device.id.slice(prefix.length)))
    .filter((value) => Number.isFinite(value));
  const next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  return prefix + String(next).padStart(2, '0');
}

function setConnectivity(user, id, payload) {
  const data = load();
  const device = data.devices.find((item) => item.id === id);
  if (!device) return fail(404, 'That button is not registered.');
  const connectivity = payload.connectivity;
  if (!['online', 'offline', 'unknown'].includes(connectivity)) {
    return fail(400, 'Connectivity must be online, offline or unknown.');
  }
  const was = device.connectivity;
  device.connectivity = connectivity;
  let flushed = 0;
  if (connectivity === 'online' && was !== 'online') {
    const held = data.events.filter((event) => event.deviceId === device.id && event.held);
    held.forEach((event) => {
      deliver(data, event, 'recovered');
      flushed += 1;
    });
  }
  save(data);
  const message =
    flushed > 0
      ? flushed + ' held press' + (flushed === 1 ? '' : 'es') + ' delivered from ' + device.id + '. Late ones are flagged.'
      : device.id + ' is ' + connectivity + '.';
  return {
    context: contextFor(data, user),
    device: presentDevice(data, device),
    flushed,
    message,
  };
}

function issue(user, id, payload) {
  if (user.role !== 'control') return fail(403, 'The control room records issue and return.');
  const data = load();
  const device = data.devices.find((item) => item.id === id);
  if (!device || device.kind !== 'wearable') return fail(400, 'Only a wearable is issued to a person.');
  if (device.employeeId) return fail(409, 'Return ' + device.id + ' before issuing it again.');
  const employeeId = String(payload.employeeId || '').trim().toUpperCase();
  if (!/^TEST-[A-Z0-9]{3,8}$/.test(employeeId)) {
    return fail(400, 'Use a test identifier such as TEST-2048. Names stay off this record.');
  }
  device.employeeId = employeeId;
  device.custody.push({
    action: 'issued',
    employeeId,
    at: new Date().toISOString(),
    by: user.id,
  });
  if (!device.lookup) {
    device.lookup = {
      label: 'Surface yard, gate 2',
      at: new Date().toISOString(),
      source: 'Permitted lookup',
    };
  }
  save(data);
  return { context: contextFor(data, user), message: device.id + ' issued to ' + employeeId + '.' };
}

function returnDevice(user, id) {
  if (user.role !== 'control') return fail(403, 'The control room records issue and return.');
  const data = load();
  const device = data.devices.find((item) => item.id === id);
  if (!device || device.kind !== 'wearable') return fail(400, 'Only a wearable is returned.');
  if (!device.employeeId) return fail(409, device.id + ' is already in stores.');
  const openJob = data.jobs.find((job) => job.deviceId === device.id && job.status !== 'closed');
  if (openJob) return fail(409, 'Close ' + openJob.id + ' before returning this button.');
  const employeeId = device.employeeId;
  device.custody.push({
    action: 'returned',
    employeeId,
    at: new Date().toISOString(),
    by: user.id,
  });
  device.employeeId = null;
  save(data);
  return { context: contextFor(data, user), message: device.id + ' returned from ' + employeeId + '.' };
}

function refreshLookup(user, id) {
  const data = load();
  const denied = requireShift(user, data);
  if (denied) return denied;
  const device = data.devices.find((item) => item.id === id);
  if (!device || device.kind !== 'wearable') return fail(400, 'Fixed buttons use their registered facility.');
  device.lookup = {
    label: device.lookup && device.lookup.label ? device.lookup.label : 'Surface yard, gate 2',
    at: new Date().toISOString(),
    source: 'Permitted lookup',
  };
  data.jobs
    .filter((job) => job.deviceId === device.id && job.status !== 'closed')
    .forEach((job) => {
      job.timeline.push({
        at: device.lookup.at,
        kind: 'located',
        text: 'Permitted lookup refreshed. The location stored at the press is unchanged.',
        actorId: user.id,
      });
    });
  save(data);
  return { context: contextFor(data, user), message: 'Lookup refreshed for ' + device.id + '. It is a single permitted check, not continuous tracking.' };
}

function roster(user) {
  const data = withTick(load());
  const who = names(data);
  const shifts = data.shifts.map((shift) => ({
    id: shift.id,
    name: shift.name,
    window: shift.window,
    current: shift.id === data.currentShiftId,
    duty: who[shift.dutyUserId],
    backup: who[shift.backupUserId],
  }));
  const current = currentShift(data);
  const next = data.shifts.find((shift) => shift.id !== current.id);
  const unresolved = data.jobs.filter((job) => job.shiftId === current.id && job.status !== 'closed').length;
  return {
    context: contextFor(data, user),
    shifts,
    nextShift: next ? next.name : null,
    unresolved,
    canManage: user.role === 'control',
    handoverLog: data.handoverLog.slice(-6).reverse().map((entry) => ({
      ...entry,
      byName: who[entry.by] || 'Control',
    })),
    team: data.users.map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      email: item.email,
    })),
  };
}

function handover(user) {
  if (user.role !== 'control') return fail(403, 'The control room hands the shift over.');
  const data = load();
  const current = currentShift(data);
  const next = data.shifts.find((shift) => shift.id !== current.id);
  if (!next) return fail(400, 'There is no next shift.');
  const moving = data.jobs.filter((job) => job.shiftId === current.id && job.status !== 'closed');
  const at = new Date().toISOString();
  moving.forEach((job) => {
    job.handedFrom = current.id;
    job.shiftId = next.id;
    job.timeline.push({
      at,
      kind: 'handover',
      text: 'Unresolved request handed to ' + next.name + '.',
      actorId: user.id,
    });
  });
  data.currentShiftId = next.id;
  data.handoverLog.push({
    at,
    from: current.name,
    to: next.name,
    jobs: moving.length,
    by: user.id,
  });
  save(data);
  return {
    context: contextFor(data, user),
    message:
      moving.length +
      ' unresolved request' +
      (moving.length === 1 ? '' : 's') +
      ' handed to ' +
      next.name +
      '. Duty is now ' +
      userById(data, next.dutyUserId).name +
      '.',
  };
}

function setIntervalSeconds(user, payload) {
  if (user.role !== 'control') return fail(403, 'The control room sets the agreed interval.');
  const seconds = Number(payload.seconds);
  if (!Number.isFinite(seconds) || seconds < 30 || seconds > 7200) {
    return fail(400, 'Use an interval between 30 seconds and 2 hours.');
  }
  const data = load();
  data.settings.escalationSeconds = Math.round(seconds);
  save(data);
  tick(data);
  save(data);
  return {
    context: contextFor(data, user),
    message: 'Backup is notified if nobody accepts within ' + data.settings.escalationSeconds + ' seconds.',
  };
}

function nextEventId(data) {
  data.seq.event += 1;
  return 'EVT-' + data.seq.event;
}

function nextJobId(data) {
  data.seq.job += 1;
  return 'JOB-' + data.seq.job;
}

function ingest(user, payload) {
  const data = withTick(load());
  const device = data.devices.find((item) => item.id === payload.deviceId);
  if (!device) return fail(404, 'That button is not registered.');
  let kind = payload.kind || (device.kind === 'fixed' ? 'request' : 'alert');
  if (device.kind === 'fixed') kind = 'request';
  if (!['request', 'alert', 'ok'].includes(kind)) return fail(400, 'Unknown press.');
  if (device.kind === 'wearable' && !device.employeeId) {
    return fail(409, device.id + ' is not issued. Record an issue against a test identifier first.');
  }

  let pressedAt = new Date().toISOString();
  if (payload.pressedAt) {
    const when = new Date(payload.pressedAt);
    if (Number.isNaN(when.getTime()) || when.getTime() > Date.now() + 5000) {
      return fail(400, 'That press time is not usable.');
    }
    pressedAt = when.toISOString();
  }

  const event = {
    id: nextEventId(data),
    deviceId: device.id,
    shiftId: data.currentShiftId,
    pressedAt,
    receivedAt: null,
    kind,
    result: null,
    delivery: null,
    delayed: false,
    held: false,
    jobId: null,
    employeeId: device.employeeId,
    note: '',
  };

  if (device.connectivity === 'offline') {
    event.result = 'held';
    event.held = true;
    event.delivery = 'held';
    event.note = 'Held on the device. Not on the platform yet.';
    data.events.push(event);
    save(data);
    return {
      context: contextFor(data, user),
      event: publicEvent(data, event),
      message:
        'Press held on ' +
        device.id +
        '. It is not on the queue until the device is back. It is not a silent loss.',
    };
  }

  const outcome = deliver(data, event, 'live');
  save(data);
  return {
    context: contextFor(data, user),
    event: publicEvent(data, event),
    job: outcome.job ? presentJob(data, outcome.job, user) : null,
    message: outcome.message,
  };
}

function deliver(data, event, mode) {
  const device = data.devices.find((item) => item.id === event.deviceId);
  event.receivedAt = new Date().toISOString();
  event.held = false;
  event.delivery = mode;
  event.delayed = new Date(event.receivedAt).getTime() - new Date(event.pressedAt).getTime() > 30000;
  if (!data.events.includes(event)) data.events.push(event);

  if (event.kind === 'ok') {
    event.result = 'ok';
    event.note = 'OK recorded for ' + (device.employeeId || 'the issued identifier') + '. No request opened.';
    return { event, job: null, message: event.note };
  }

  const existing = data.jobs.find((job) => job.deviceId === device.id && job.status !== 'closed');
  if (existing) {
    existing.pressCount += 1;
    existing.timeline.push({
      at: event.receivedAt,
      kind: 'repeat',
      text: 'Repeat press from ' + device.id + '. No second job opened.',
      actorId: null,
    });
    event.result = 'duplicate';
    event.jobId = existing.id;
    event.note = 'Retry attached to ' + existing.id + '.';
    const where = existing.location ? existing.location.label : device.id;
    return {
      event,
      job: existing,
      message: where + ' already has ' + existing.id + ' open. This press was logged against it. No second job.',
    };
  }

  const location = locate(data, device);
  const job = {
    id: nextJobId(data),
    shiftId: data.currentShiftId,
    openedShiftId: data.currentShiftId,
    deviceId: device.id,
    facilityId: device.facilityId,
    requestType: device.requestType,
    source: device.kind === 'wearable' ? 'wearable' : 'fixed',
    employeeId: device.employeeId,
    location,
    pressedAt: event.pressedAt,
    receivedAt: event.receivedAt,
    delayed: event.delayed,
    status: 'open',
    acceptedAt: null,
    acceptedBy: null,
    assignedTo: null,
    escalatedAt: null,
    escalatedTo: null,
    closedAt: null,
    closedBy: null,
    outcome: null,
    closeNote: null,
    debriefConfirmed: false,
    pressCount: 1,
    handedFrom: null,
    timeline: [
      {
        at: event.receivedAt,
        kind: 'received',
        text: event.delayed
          ? 'System recorded a late press. This is not a person responding.'
          : 'System recorded the press. This is not a person responding.',
        actorId: null,
      },
      {
        at: event.receivedAt,
        kind: 'located',
        text: location.source + ': ' + location.label + (location.status === 'known' ? '.' : ' — ' + location.detail),
        actorId: null,
      },
    ],
  };
  data.jobs.push(job);
  event.result = event.delayed ? 'delayed' : 'job';
  event.jobId = job.id;
  event.note = event.delayed ? 'Delivered late. Marked delayed.' : 'New request opened.';
  const message =
    job.id +
    ' is on the queue for ' +
    location.label +
    '. System received it. No person has accepted yet. The button cannot show that.' +
    (event.delayed ? ' The press is flagged delayed.' : '') +
    (location.status === 'stale' ? ' The location is stale.' : '') +
    (location.status === 'missing' ? ' Location is unavailable.' : '');
  return { event, job, message };
}

function bench(user) {
  const data = withTick(load());
  const recent = data.events.slice(-12).reverse().map((event) => publicEvent(data, event));
  return {
    context: contextFor(data, user),
    devices: data.devices.map((device) => presentDevice(data, device)),
    events: recent,
  };
}

function publicEvent(data, event) {
  const device = data.devices.find((item) => item.id === event.deviceId);
  const facility = device && data.facilities.find((item) => item.id === device.facilityId);
  return {
    id: event.id,
    deviceId: event.deviceId,
    where: facility ? facility.name : event.employeeId || device && device.label,
    kind: event.kind,
    result: event.result,
    delivery: event.delivery,
    delayed: event.delayed,
    held: event.held,
    jobId: event.jobId,
    pressedAt: event.pressedAt,
    receivedAt: event.receivedAt,
    note: event.note,
  };
}

function shiftJobs(data) {
  return data.jobs.filter((job) => job.shiftId === data.currentShiftId);
}

function shiftEvents(data) {
  return data.events.filter((event) => event.shiftId === data.currentShiftId);
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function report(user) {
  const data = withTick(load());
  const jobs = shiftJobs(data);
  const events = shiftEvents(data);
  const who = names(data);
  const live = events.filter((event) => event.delivery === 'live' && event.receivedAt);
  const within30 = live.filter(
    (event) => new Date(event.receivedAt) - new Date(event.pressedAt) <= 30000
  );
  const held = events.filter((event) => event.held);
  const silent = events.filter((event) => !event.held && !event.receivedAt);
  const responses = jobs
    .filter((job) => job.acceptedAt)
    .map((job) => Math.max(0, Math.round((new Date(job.acceptedAt) - new Date(job.receivedAt)) / 1000)));
  const interval = data.settings.escalationSeconds * 1000;
  const missedBackup = jobs.filter((job) => {
    if (job.acceptedAt || job.status === 'closed') return false;
    return Date.now() - new Date(job.receivedAt).getTime() >= interval && !job.escalatedAt;
  });

  const openByDevice = {};
  jobs
    .filter((job) => job.status !== 'closed')
    .forEach((job) => {
      openByDevice[job.deviceId] = (openByDevice[job.deviceId] || 0) + 1;
    });
  const duplicateJobs = Object.values(openByDevice).filter((count) => count > 1).length;

  const checks = [
    {
      id: 'accounted',
      title: 'Every press is accounted for',
      pass: silent.length === 0,
      detail:
        events.length +
        ' presses logged this shift. Held on a device: ' +
        held.length +
        '. Silent losses: ' +
        silent.length +
        '.',
    },
    {
      id: 'duplicates',
      title: 'Retries did not open a second job',
      pass: duplicateJobs === 0,
      detail:
        events.filter((event) => event.result === 'duplicate').length +
        ' repeat presses attached to an open job. Devices with two open jobs: ' +
        duplicateJobs +
        '.',
    },
    {
      id: 'speed',
      title: 'Connected presses appeared within 30 seconds',
      pass: live.length === 0 ? null : within30.length === live.length,
      detail:
        within30.length +
        ' of ' +
        live.length +
        ' connected presses. The site test aims for at least 48 of 50. Recovered offline presses are counted separately.',
    },
    {
      id: 'backup',
      title: 'Unattended requests reached the backup',
      pass: missedBackup.length === 0,
      detail:
        missedBackup.length === 0
          ? 'Every request past the agreed interval is flagged for the backup.'
          : missedBackup.length + ' request(s) passed the interval without a backup flag.',
    },
  ];

  const rows = jobs
    .slice()
    .sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt))
    .map((job) => ({
      id: job.id,
      requestType: job.requestType,
      where: job.employeeId || (job.location ? job.location.label : job.deviceId),
      deviceId: job.deviceId,
      receivedAt: job.receivedAt,
      delayed: job.delayed,
      acceptedBy: job.acceptedBy ? who[job.acceptedBy] : null,
      responseSeconds: job.acceptedAt
        ? Math.max(0, Math.round((new Date(job.acceptedAt) - new Date(job.receivedAt)) / 1000))
        : null,
      escalated: Boolean(job.escalatedAt),
      outcome: job.outcome,
      status: job.status,
      overdue: isOverdue(data, job),
      handedFrom: job.handedFrom,
      pressCount: job.pressCount,
    }));

  return {
    context: contextFor(data, user),
    totals: {
      presses: events.length,
      held: held.length,
      jobs: jobs.length,
      duplicates: events.filter((event) => event.result === 'duplicate').length,
      okChecks: events.filter((event) => event.result === 'ok').length,
      delayed: events.filter((event) => event.delayed && !event.held).length,
      within30: within30.length,
      live: live.length,
      outstanding: jobs.filter((job) => job.status !== 'closed').length,
      overdue: jobs.filter((job) => isOverdue(data, job)).length,
      closed: jobs.filter((job) => job.status === 'closed').length,
      medianResponseSeconds: median(responses),
      handedIn: jobs.filter((job) => job.handedFrom).length,
    },
    checks,
    rows,
    canReset: user.role === 'control',
  };
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  const guarded = /^[=+\-@]/.test(text) ? "'" + text : text;
  if (/[",\n]/.test(guarded)) return '"' + guarded.replace(/"/g, '""') + '"';
  return guarded;
}

function reportCsv(user) {
  const data = withTick(load());
  const who = names(data);
  const events = shiftEvents(data);
  const header = [
    'event_id',
    'pressed_at',
    'received_at',
    'device_id',
    'where',
    'kind',
    'delivery',
    'result',
    'delayed',
    'job_id',
    'accepted_by',
    'response_seconds',
    'escalated',
    'outcome',
  ];
  const lines = [header.join(',')];
  events.forEach((event) => {
    const job = data.jobs.find((item) => item.id === event.jobId);
    const device = data.devices.find((item) => item.id === event.deviceId);
    const facility = device && data.facilities.find((item) => item.id === device.facilityId);
    const where = facility ? facility.name : event.employeeId || '';
    const response =
      job && job.acceptedAt
        ? Math.max(0, Math.round((new Date(job.acceptedAt) - new Date(job.receivedAt)) / 1000))
        : '';
    const row = [
      event.id,
      event.pressedAt,
      event.receivedAt || '',
      event.deviceId,
      where,
      event.kind,
      event.delivery || '',
      event.result || '',
      event.delayed ? 'yes' : 'no',
      event.jobId || '',
      job && job.acceptedBy ? who[job.acceptedBy] : '',
      response,
      job && job.escalatedAt ? 'yes' : 'no',
      job && job.outcome ? job.outcome : '',
    ];
    lines.push(row.map(csvCell).join(','));
  });
  const shift = currentShift(data);
  return {
    filename: 'mine-connect-' + shift.id + '.csv',
    body: lines.join('\r\n') + '\r\n',
  };
}

function resetDemo(user, token) {
  if (user.role !== 'control') return fail(403, 'The control room resets bench data.');
  const fresh = seed();
  fresh.sessions[token] = {
    userId: user.id,
    expires: Date.now() + 12 * 60 * 60 * 1000,
  };
  save(fresh);
  return { context: contextFor(fresh, user), message: 'Bench data reset to the start of the day shift.' };
}

module.exports = {
  login,
  destroySession,
  getSession,
  queue,
  getJob,
  accept,
  assign,
  addAction,
  close,
  reopen,
  devices,
  createDevice,
  setConnectivity,
  issue,
  returnDevice,
  refreshLookup,
  roster,
  handover,
  setIntervalSeconds,
  ingest,
  bench,
  report,
  reportCsv,
  resetDemo,
  OUTCOMES,
};
