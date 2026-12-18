const fs = require('fs');
const path = require('path');

const PAGE_W = 595.28;
const PAGE_H = 842.89;
const MARGIN_X = 42;
const MARGIN_TOP = 40;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

function pdfEscape(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrap(text, fontSize, maxWidth) {
  const avg = fontSize * 0.5;
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length * avg > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function rgb(hex) {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

const INK = rgb('#17153d');
const VIOLET = rgb('#6d43c0');
const MUTED = rgb('#5b6780');
const WHITE = '1 1 1';
const SOFT = rgb('#eee9fb');
const LINE = rgb('#e4e9f2');
const CANVAS = rgb('#f6f8fc');

const ops = [];
let y = PAGE_H - MARGIN_TOP;

function rect(x, yy, w, h, fill, stroke) {
  if (fill) ops.push(`${fill} rg`);
  if (stroke) ops.push(`${stroke} RG 0.8 w`);
  ops.push(`${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
  if (fill && stroke) ops.push('B');
  else if (fill) ops.push('f');
  else ops.push('S');
}

function text(str, x, yy, size, color, bold) {
  const font = bold ? 'F2' : 'F1';
  ops.push('BT');
  ops.push(`/${font} ${size} Tf`);
  ops.push(`${color} rg`);
  ops.push(`${x.toFixed(2)} ${yy.toFixed(2)} Td`);
  ops.push(`(${pdfEscape(str)}) Tj`);
  ops.push('ET');
}

function paragraph(str, size, color, leading, indent = 0) {
  const lines = wrap(str, size, CONTENT_W - indent);
  for (const line of lines) {
    text(line, MARGIN_X + indent, y, size, color, false);
    y -= leading;
  }
}

function heading(str) {
  y -= 6;
  text(str.toUpperCase(), MARGIN_X, y, 9, VIOLET, true);
  y -= 4;
  rect(MARGIN_X, y, 36, 1.6, VIOLET);
  y -= 14;
}

function bullets(items) {
  for (const item of items) {
    const lines = wrap(item, 9.5, CONTENT_W - 14);
    text('•', MARGIN_X, y, 9.5, VIOLET, true);
    text(lines[0], MARGIN_X + 12, y, 9.5, INK, false);
    y -= 13;
    for (let i = 1; i < lines.length; i++) {
      text(lines[i], MARGIN_X + 12, y, 9.5, INK, false);
      y -= 13;
    }
  }
}

rect(0, 0, PAGE_W, PAGE_H, WHITE);
rect(0, PAGE_H - 92, PAGE_W, 92, INK);

text('MIVALI', MARGIN_X, PAGE_H - 42, 22, WHITE, true);
text('Technical requirements  ·  Phase 3 MVP  ·  one-page brief', MARGIN_X, PAGE_H - 62, 10, rgb('#cfc6f3'), false);
text('Learner wellbeing check-in for schools', MARGIN_X, PAGE_H - 78, 9, rgb('#aeb4d1'), false);

y = PAGE_H - 118;

heading('Purpose');
paragraph(
  'Mivali gives a school a simple way for learners to say I’m Okay or I’m Not Okay, and for staff to acknowledge, follow up, and escalate. This MVP is the core digital workflow — not a school ERP, parent app, or AI counsellor.',
  9.5,
  INK,
  13
);

heading('Roles');
bullets([
  'Learner — own check-in only (learner code + PIN).',
  'Teacher — dashboard, alerts, cases, follow-up, basic reports (email + password).',
  'School admin — teacher functions plus school config, teachers, classes, audit trail.',
]);
paragraph('Sessions last 12 hours (HTTP-only cookie). Passwords and PINs are hashed (scrypt).', 9, MUTED, 12);

heading('Functional scope');
bullets([
  'I’m Okay / I’m Not Okay check-in with mood, concern category, and optional 280-character message.',
  'Not-okay check-ins create an alert, a case, and an audit event. Safety / home-or-family can auto-escalate.',
  'Case statuses: Open, Acknowledged, Monitoring, Escalated, Resolved. Staff record follow-up notes.',
  'Admin directory for teachers, learners, and classes, plus school settings and an audit trail.',
  'Role-based access: learners cannot open staff screens; only admin can add teachers/classes and view audit.',
]);

heading('Architecture');
bullets([
  'UI: responsive HTML/CSS/JS. Learner flow is phone-style; staff is a desktop portal.',
  'API: Node.js 20 HTTP service (start: node api/server.js). Port from PORT or 3000 locally.',
  'Demo data: JSON file. Production target: SQL Server / Azure SQL (schema provided).',
  'Hosting: Render web service with HTTPS. Notifications in this MVP are in-app only.',
]);

heading('Security (technical controls)');
paragraph(
  'Implemented: data minimisation, RBAC, hashed credentials, HTTP-only session cookie, HTTPS on the hosted demo, staff-only learner directory, audit logging, input length limits. This is not POPIA legal certification. The school remains responsible for lawful processing, consent, retention, and data-subject rights.',
  9.5,
  INK,
  13
);

heading('Out of scope');
paragraph(
  'AI counselling, parent platform, SMS/email gateways, native mobile apps, offline mode, advanced analytics, location or facial recognition, full school ERP, production SQL backups, and formal penetration testing — unless added later.',
  9.5,
  INK,
  13
);

heading('Links');
text('Demo    https://hublio-mivali.onrender.com/login.html', MARGIN_X, y, 9.5, INK, false);
y -= 13;
text('Source  https://github.com/ThabisoEugeneMaboe/hublio-mivali', MARGIN_X, y, 9.5, INK, false);
y -= 22;
paragraph(
  'Demo logins are for UAT only and must be changed before real-school use. The free hosted demo may sleep after idle; JSON data can reset on redeploy.',
  8.5,
  MUTED,
  12
);

rect(0, 0, PAGE_W, 28, INK);
text('Mivali  ·  Phase 3 MVP  ·  Internal technical brief', MARGIN_X, 11, 8, WHITE, false);

const stream = ops.join('\n') + '\n';
const streamBuf = Buffer.from(stream, 'utf8');

function obj(id, body) {
  return `${id} 0 obj\n${body}\nendobj\n`;
}

const objects = [];
objects.push(obj(1, '<< /Type /Catalog /Pages 2 0 R >>'));
objects.push(obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
objects.push(
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`
  )
);
objects.push(obj(4, `<< /Length ${streamBuf.length} >>\nstream\n${stream}endstream`));
objects.push(obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'));
objects.push(obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'));

let pdf = '%PDF-1.4\n';
const offsets = [0];
for (const o of objects) {
  offsets.push(Buffer.byteLength(pdf, 'utf8'));
  pdf += o;
}
const xrefStart = Buffer.byteLength(pdf, 'utf8');
pdf += `xref\n0 ${objects.length + 1}\n`;
pdf += '0000000000 65535 f \n';
for (let i = 1; i < offsets.length; i++) {
  pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\nout%%EOF\n`;

const out = path.join(__dirname, 'Mivali-Technical-Requirements.pdf');
fs.writeFileSync(out, pdf, 'utf8');
console.log('Wrote', out);
console.log('Remaining page space from y=', y.toFixed(1));
