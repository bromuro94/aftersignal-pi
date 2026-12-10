/* Pi SDK wrapper — exact surface from Pi Docs (see docs/RESEARCH.md).
   SDK: https://sdk.minepi.com/pi-sdk.js  ->  window.Pi
   Pi.init({version:"2.0", sandbox}) before any other call.
   Pi.authenticate(scopes, onIncompletePaymentFound) -> {accessToken, user:{uid,username}}
   Pi.createPayment({amount,memo,metadata}, {onReadyForServerApproval,
     onReadyForServerCompletion, onCancel, onError})
   Backend MUST verify /me, approve and complete via Platform API with the
   Server API Key (never in client code). Outside Pi Browser / without a
   registered app, auth+payments will fail — we surface that, never fake it. */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  // Sandbox defaults ON for this hackathon build; production must set ?sandbox=0
  // AND register the production URL + validation-key.txt in Developer Portal.
  const SANDBOX = params.get('sandbox') !== '0';
  let accessToken = null, authedUser = null, inited = false;

  function log(msg) { document.dispatchEvent(new CustomEvent('pi-log', { detail: msg })); }
  function available() { return typeof window.Pi !== 'undefined'; }

  function init() {
    if (!available()) { log('Pi SDK not loaded (offline or blocked). Demo mode only.'); return false; }
    if (!inited) { window.Pi.init({ version: '2.0', sandbox: SANDBOX }); inited = true; }
    log(`Pi SDK initialised (version 2.0, sandbox=${SANDBOX}).`);
    return true;
  }

  async function backend(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `backend ${path} -> HTTP ${res.status} (is server.js running with PI_API_KEY?)`);
    return data;
  }

  // Fires during authenticate(), before accessToken exists — backend completes
  // by paymentId+txid with the Server API Key. See server.js /api/payments/incomplete.
  function onIncompletePaymentFound(payment) {
    log(`Incomplete payment found: ${payment && payment.identifier} — asking backend to complete.`);
    backend('/api/payments/incomplete', { payment }).catch(e => log(`Incomplete-payment completion failed: ${e.message}`));
  }

  async function authenticate() {
    if (!init()) throw new Error('Pi SDK unavailable — open this app inside Pi Browser (or Sandbox).');
    const auth = await window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound);
    accessToken = auth.accessToken; authedUser = auth.user;
    // Client user object is presentation-only; backend verifies via GET /v2/me.
    const verified = await backend('/api/verify', {});
    log(`Authenticated as @${auth.user.username}; backend /me verified uid=${verified.uid || '(see server)'}.`);
    return { ...auth, verified };
  }

  function createPayment(intent) {
    if (!authedUser) return Promise.reject(new Error('Authenticate with Pi first.'));
    return new Promise((resolve, reject) => {
      window.Pi.createPayment(intent, {
        onReadyForServerApproval: paymentId =>
          backend('/api/payments/approve', { paymentId })
            .then(() => log(`Payment ${paymentId} approved by backend.`))
            .catch(e => { log(`Approval failed: ${e.message}`); reject(e); }),
        onReadyForServerCompletion: (paymentId, txid) =>
          backend('/api/payments/complete', { paymentId, txid })
            .then(() => { log(`Payment ${paymentId} completed (txid ${txid}).`); resolve({ paymentId, txid }); })
            .catch(e => { log(`Completion failed: ${e.message}`); reject(e); }),
        onCancel: paymentId => { log(`Payment cancelled: ${paymentId}`); reject(new Error('payment cancelled')); },
        onError: (error, payment) => { log(`Payment error: ${error && error.message}`); reject(error); },
      });
    });
  }

  window.AfterSignalPi = { init, authenticate, createPayment, available, SANDBOX, user: () => authedUser };
})();
