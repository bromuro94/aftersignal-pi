'use strict';
const C = window.AfterSignalCore, PiW = window.AfterSignalPi;
const $ = id => document.getElementById(id);
const KEY = 'aftersignal-pi-plan-v1';
let plan = null, clockOffsetDays = 0, demoUser = null;
const now = () => Date.now() + clockOffsetDays * C.DAY;
const fmt = ts => new Date(ts).toLocaleString();

function save() { plan ? localStorage.setItem(KEY, JSON.stringify(plan)) : localStorage.removeItem(KEY); }
function load() { try { plan = JSON.parse(localStorage.getItem(KEY)) || null; } catch { plan = null; } }

document.addEventListener('pi-log', e => { $('piLog').textContent += e.detail + '\n'; });
PiW.init();
$('modeBadge').textContent = PiW.SANDBOX ? 'Pi Sandbox' : 'Pi production';

$('btnAuth').onclick = async () => {
  try {
    const auth = await PiW.authenticate();
    $('piStatus').innerHTML = `Authenticated as <b>@${auth.user.username}</b> (backend-verified).`;
    document.querySelector('[name=owner]').value = auth.user.username;
    $('modeBadge').textContent = PiW.SANDBOX ? 'Pi Sandbox · authed' : 'Pi · authed';
  } catch (e) { $('piStatus').textContent = 'Pi authentication failed: ' + e.message + ' — expected outside Pi Browser / before app registration.'; }
};
$('btnDemo').onclick = () => {
  demoUser = 'demo_pioneer';
  $('piStatus').innerHTML = 'Demo identity <b>@demo_pioneer</b> (no Pi account involved; payments disabled in demo).';
  document.querySelector('[name=owner]').value = demoUser;
};

$('planForm').onsubmit = e => {
  e.preventDefault(); $('planErr').textContent = '';
  const f = new FormData(e.target);
  try {
    plan = C.createPlan({
      owner: f.get('owner'), successor: f.get('successor'),
      guardians: String(f.get('guardians')).split(','),
      quorum: Number(f.get('quorum')), intervalDays: Number(f.get('intervalDays')),
      graceDays: Number(f.get('graceDays')), sealedNote: f.get('sealedNote'),
    }, now());
    save(); render();
  } catch (err) { $('planErr').textContent = err.message; }
};

function render() {
  $('dash').hidden = !plan;
  if (!plan) return;
  const ev = C.evaluate(plan, now());
  $('statusPill').textContent = ev.status;
  $('statusPill').dataset.s = ev.status;
  const days = ms => (ms / C.DAY).toFixed(1);
  $('countdown').textContent = ev.status === 'RELEASED' ? `released ${fmt(plan.releasedAt)}`
    : ev.msToDue > 0 ? `check-in due in ${days(ev.msToDue)} days (${fmt(ev.dueAt)})`
    : `overdue by ${days(-ev.msToDue)} days · grace ends ${fmt(ev.graceEndsAt)}`;
  const total = ev.graceEndsAt - plan.lastCheckInAt;
  $('barFill').style.width = Math.min(100, Math.max(0, 100 * (now() - plan.lastCheckInAt) / total)) + '%';
  $('facts').innerHTML = [
    `Owner @${plan.owner} → successor @${plan.successor}`,
    `Guardians: ${plan.guardians.map(g => '@' + g).join(', ')} (quorum ${plan.quorum})`,
    `Attestations this cycle: ${ev.attestationCount}/${plan.quorum}${ev.quorumMet ? ' ✓ quorum met' : ''}`,
    `Check-ins: ${ev.streak} · last ${fmt(plan.lastCheckInAt)} · every ${plan.intervalDays}d + ${plan.graceDays}d grace`,
  ].map(s => `<li>${s}</li>`).join('');
  $('guardianSelect').innerHTML = plan.guardians.map(g => `<option>${g}</option>`).join('');
  $('logList').innerHTML = plan.checkIns.slice().reverse().map(e =>
    `<li>${fmt(e.at)} · ${e.kind} · <code>${e.hash.slice(0, 10)}…</code></li>`).join('');
  $('chainState').textContent = C.verifyChain(plan) ? '✓ Hash chain intact.' : '⚠ Hash chain broken — log was tampered with.';
  $('clockLabel').textContent = clockOffsetDays ? `demo clock +${clockOffsetDays}d` : 'real time';
}

$('btnCheckIn').onclick = () => { try { plan = C.checkIn(plan, now()); save(); render(); } catch (e) { alert(e.message); } };
$('btnAttest').onclick = () => { try { plan = C.attest(plan, $('guardianSelect').value, now()); save(); render(); } catch (e) { alert(e.message); } };
$('btnRelease').onclick = () => {
  try {
    const out = C.release(plan, plan.successor, now());
    plan = out.plan; save(); render();
    $('releasedBox').hidden = false; $('releasedNote').textContent = out.sealedNote || '(no note)';
  } catch (e) { alert(e.message); }
};
document.querySelectorAll('[data-shift]').forEach(b => b.onclick = () => {
  const v = Number(b.dataset.shift); clockOffsetDays = v === 0 ? 0 : clockOffsetDays + v; render();
});
$('btnExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
  a.download = 'aftersignal-pi-plan.json'; a.click();
};
$('fileImport').onchange = async e => {
  try { const p = JSON.parse(await e.target.files[0].text()); C.validatePeople(p); plan = p; save(); render(); }
  catch (err) { alert('Import failed: ' + err.message); }
};
$('btnWipe').onclick = () => { if (confirm('Delete local plan?')) { plan = null; save(); render(); } };
$('btnPay').onclick = async () => {
  $('payErr').textContent = '';
  try {
    const intent = C.buildPaymentIntent({ amount: 1, memo: 'AfterSignal Guardian Plus', metadata: { feature: 'guardian_plus' } });
    await PiW.createPayment(intent);
    alert('Payment completed and verified by backend.');
  } catch (e) { $('payErr').textContent = e.message; }
};

load(); render();
setInterval(render, 60000);
