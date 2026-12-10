/* AfterSignal for Pi — pure core logic. No Pi SDK, no DOM, no network.
   Runs identically in the browser (window.AfterSignalCore) and Node (tests).
   IMPORTANT LIMIT: this logic decides *when a plan becomes releasable*.
   It cannot and does not move Pi out of a Pioneer's wallet. Release means
   revealing the owner's pre-written instructions to the named successor
   after grace + guardian quorum — never a custodial transfer. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AfterSignalCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;
  const STATUS = Object.freeze({
    ACTIVE: 'ACTIVE', DUE_SOON: 'DUE_SOON', REMINDED: 'REMINDED',
    GRACE: 'GRACE', RELEASE_READY: 'RELEASE_READY', RELEASED: 'RELEASED',
  });
  // Pi usernames: conservative shape check only; Pi auth is the source of truth.
  const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/;

  function fail(msg) { throw new Error(msg); }
  function isPosNum(n) { return typeof n === 'number' && Number.isFinite(n) && n > 0; }

  /* cyrb53 — tamper-evidence chain for the local check-in log.
     NOT cryptography and NOT a signature; labelled as such in the UI. */
  function hash53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
  }

  function validatePeople(plan) {
    if (!plan || typeof plan !== 'object') fail('plan required');
    if (!USERNAME_RE.test(plan.owner || '')) fail('owner Pi username invalid');
    if (!USERNAME_RE.test(plan.successor || '')) fail('successor Pi username invalid');
    if (plan.successor.toLowerCase() === plan.owner.toLowerCase()) fail('successor cannot be the owner');
    const g = plan.guardians || [];
    if (!Array.isArray(g) || g.length < 1 || g.length > 7) fail('guardians: 1-7 required');
    const seen = new Set();
    for (const name of g) {
      if (!USERNAME_RE.test(name || '')) fail(`guardian username invalid: ${name}`);
      const k = name.toLowerCase();
      if (seen.has(k)) fail(`duplicate guardian: ${name}`);
      if (k === plan.owner.toLowerCase()) fail('owner cannot be own guardian');
      if (k === plan.successor.toLowerCase()) fail('successor cannot also be guardian (separation of duties)');
      seen.add(k);
    }
    if (!Number.isInteger(plan.quorum) || plan.quorum < 1 || plan.quorum > g.length)
      fail('quorum must be an integer between 1 and number of guardians');
  }

  function createPlan(input, now = Date.now()) {
    const plan = {
      version: 1,
      owner: String(input.owner || '').trim(),
      successor: String(input.successor || '').trim(),
      guardians: (input.guardians || []).map(s => String(s).trim()).filter(Boolean),
      quorum: input.quorum,
      intervalDays: input.intervalDays,
      graceDays: input.graceDays,
      sealedNote: String(input.sealedNote || ''), // local-only; see README privacy note
      createdAt: now,
      lastCheckInAt: now,
      checkIns: [],
      attestations: [], // {guardian, at, note} — only count in GRACE/RELEASE_READY window
      releasedAt: null,
    };
    validatePeople(plan);
    if (!isPosNum(plan.intervalDays) || plan.intervalDays < 1 || plan.intervalDays > 365)
      fail('intervalDays must be 1-365');
    if (!isPosNum(plan.graceDays) || plan.graceDays < 1 || plan.graceDays > 180)
      fail('graceDays must be 1-180');
    if (plan.sealedNote.length > 4000) fail('sealedNote max 4000 chars');
    return appendCheckIn(plan, now, 'plan-created');
  }

  function appendCheckIn(plan, now, kind = 'check-in') {
    const prev = plan.checkIns.length ? plan.checkIns[plan.checkIns.length - 1].hash : 'GENESIS';
    const entry = { at: now, kind, prev, hash: hash53(`${prev}|${plan.owner}|${now}|${kind}`) };
    return { ...plan, lastCheckInAt: now, checkIns: [...plan.checkIns, entry], attestations: [] };
  }

  function checkIn(plan, now = Date.now()) {
    if (plan.releasedAt) fail('plan already released; create a new plan');
    if (now < plan.lastCheckInAt) fail('check-in time cannot go backwards');
    return appendCheckIn(plan, now, 'check-in');
  }

  function deadlines(plan) {
    const dueAt = plan.lastCheckInAt + plan.intervalDays * DAY;
    const graceEndsAt = dueAt + plan.graceDays * DAY;
    return { dueAt, graceEndsAt, remindAt: dueAt - Math.min(3, plan.intervalDays / 2) * DAY };
  }

  function validAttestations(plan, now) {
    const { dueAt } = deadlines(plan);
    const guardians = new Set(plan.guardians.map(g => g.toLowerCase()));
    const byGuardian = new Map();
    for (const a of plan.attestations || []) {
      // Attestations before the deadline, or after a newer check-in, never count.
      if (a.at < dueAt || a.at > now) continue;
      const k = String(a.guardian || '').toLowerCase();
      if (guardians.has(k) && !byGuardian.has(k)) byGuardian.set(k, a);
    }
    return [...byGuardian.values()];
  }

  function evaluate(plan, now = Date.now()) {
    const { dueAt, graceEndsAt, remindAt } = deadlines(plan);
    const atts = validAttestations(plan, now);
    const quorumMet = atts.length >= plan.quorum;
    let status;
    if (plan.releasedAt) status = STATUS.RELEASED;
    else if (now >= graceEndsAt && quorumMet) status = STATUS.RELEASE_READY;
    else if (now >= dueAt) status = STATUS.GRACE; // incl. past grace but quorum unmet: still not releasable
    else if (now >= remindAt) status = STATUS.REMINDED;
    else if (dueAt - now <= 7 * DAY) status = STATUS.DUE_SOON;
    else status = STATUS.ACTIVE;
    return {
      status, dueAt, graceEndsAt, remindAt,
      msToDue: dueAt - now, msToGraceEnd: graceEndsAt - now,
      attestations: atts, attestationCount: atts.length,
      quorum: plan.quorum, quorumMet,
      pastGrace: now >= graceEndsAt,
      releasable: status === STATUS.RELEASE_READY,
      streak: plan.checkIns.length,
    };
  }

  function attest(plan, guardian, now = Date.now(), note = '') {
    const { dueAt } = deadlines(plan);
    if (plan.releasedAt) fail('plan already released');
    if (now < dueAt) fail('guardians can only attest after the check-in deadline passes');
    if (!plan.guardians.some(g => g.toLowerCase() === String(guardian).toLowerCase()))
      fail('only a named guardian can attest');
    if (validAttestations(plan, now).some(a => a.guardian.toLowerCase() === String(guardian).toLowerCase()))
      fail('guardian already attested for this cycle');
    return { ...plan, attestations: [...plan.attestations, { guardian, at: now, note: String(note).slice(0, 280) }] };
  }

  /* Release reveals instructions to the successor. It moves no funds. */
  function release(plan, claimant, now = Date.now()) {
    const ev = evaluate(plan, now);
    if (!ev.releasable) fail(`not releasable: status=${ev.status} quorum=${ev.attestationCount}/${plan.quorum} pastGrace=${ev.pastGrace}`);
    if (String(claimant).toLowerCase() !== plan.successor.toLowerCase())
      fail('only the named successor can claim release');
    return { plan: { ...plan, releasedAt: now }, sealedNote: plan.sealedNote, releasedAt: now };
  }

  function verifyChain(plan) {
    let prev = 'GENESIS';
    for (const e of plan.checkIns) {
      if (e.prev !== prev) return false;
      if (e.hash !== hash53(`${prev}|${plan.owner}|${e.at}|${e.kind}`)) return false;
      prev = e.hash;
    }
    return true;
  }

  /* Pi payment intent validation (frontend). Server approval/completion is
     mandatory per Pi docs — see src/pi.js + server.js. Amount in Pi. */
  function buildPaymentIntent({ amount, memo, metadata }) {
    if (!isPosNum(amount) || amount > 10000) fail('amount must be > 0 and <= 10000 Pi');
    const m = String(memo || '').trim();
    if (!m || m.length > 140) fail('memo required, max 140 chars');
    if (metadata !== undefined && (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)))
      fail('metadata must be a plain object');
    return { amount: Math.round(amount * 1e7) / 1e7, memo: m, metadata: metadata || {} };
  }

  return { DAY, STATUS, USERNAME_RE, hash53, createPlan, checkIn, deadlines, evaluate, attest, release, verifyChain, buildPaymentIntent, validatePeople };
});
