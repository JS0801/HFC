/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 *
 * JE line message: show a modal dialog when user selects a line whose Account Type
 * is Bank (Cash), Accounts Rec:contentReference[oaicite:3]{index=3}Payable, but only when the
 * Journal is Approved for Posting.
 *
 * Non-intrusive: it does NOT block edits; it just shows the message window.
 */
define(['N/currentRecord','N/search','N/record','N/ui/dialog'], (currentRecord, search, record, dialog) => {

  const SUBLIST = 'line';
  const ACCOUNT_FID = 'account';

  // Account types to trigger the message on (compare by UI label)
  const BLOCKED_TYPES = new Set([
    'bank',
    'accounts receivable',
    'accounts payable'
  ]);

  // simple caches / throttles
  const acctTypeCache = {};        // accountId -> "Bank" / "Accounts Receivable" / ...
  let lastAlertedKey = '';         // avoid spamming the same line repeatedly

  // Approval gate: only warn when transaction is approved for posting.
  // Journal Entry record has an "approved" checkbox. :contentReference[oaicite:4]{index=4}
  // Intercompany Journal Entry record has an "approved" checkbox. :contentReference[oaicite:5]{index=5}
  // Advanced intercompany JE UI also uses Approved box concept. :contentReference[oaicite:6]{index=6}
  function isApprovedForPosting(rec) {
    // 1) Preferred: approved checkbox
    try {
      const approved = rec.getValue({ fieldId: 'approved' });
      if (approved === true) return true;
      if (approved === false) return false;
    } catch (_) {}

    // 2) Fallback: approvalstatus internal value (commonly 2 = approved in many setups)
    // Keep as a fallback because some accounts use approval routing where the checkbox can be hidden.
    try {
      const approvalstatus = rec.getValue({ fieldId: 'approvalstatus' });
      if (approvalstatus === '2' || approvalstatus === 2) return true;
      if (approvalstatus) return false;
    } catch (_) {}

    // 3) Fallback: status text contains "Approved"
    try {
      const statusText = rec.getValue({ fieldId: 'status' }) || '';
      if (String(statusText).toLowerCase().indexOf('approved') !== -1) return true;
    } catch (_) {}

    return false;
  }

  function getAccountTypeText(acctId) {
    if (!acctId) return '';
    if (acctTypeCache[acctId]) return acctTypeCache[acctId];

    let txt = '';
    try {
      // Fast, lightweight: Account search; column id is "type" (returns UI label)
      const r = search.create({
        type: search.Type.ACCOUNT,
        filters: [['internalid','anyof', acctId]],
        columns: ['type']
      }).run().getRange({ start: 0, end: 1 });
      if (r && r.length) txt = r[0].getText({ name: 'type' }) || '';
    } catch (_) {}

    if (!txt) {
      try {
        // Fallback: load Account record; field id is 'accttype'
        txt = record.load({ type: record.Type.ACCOUNT, id: acctId })
                   .getText({ fieldId: 'accttype' }) || '';
      } catch (_) {}
    }
    return (acctTypeCache[acctId] = (txt || '').toString());
  }

  function shouldWarn(typeText) {
    return BLOCKED_TYPES.has((typeText || '').toLowerCase());
  }

  async function showDialogOnce(uniqueKey) {
    if (uniqueKey === lastAlertedKey) return;
    lastAlertedKey = uniqueKey;

    await dialog.alert({
      title: 'Editing not allowed',
      message: 'You cannot edit this GL line because the account is either a Cash, AR, or AP account type.'
    });
  }

  // Fires whenever a line is selected (existing line or new line).
  // Client scripts run in edit mode, so this will trigger when user clicks Edit and selects a line. :contentReference[oaicite:7]{index=7}
  function lineInit(ctx) {
    if (ctx.sublistId !== SUBLIST) return;

    const rec = ctx.currentRecord;

    // Only trigger when Approved for Posting
    if (!isApprovedForPosting(rec)) {
      lastAlertedKey = '';
      return;
    }

    const lineIdx = rec.getCurrentSublistIndex({ sublistId: SUBLIST });
    const acctId = rec.getCurrentSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID });

    if (!acctId) return;

    const typeTxt = getAccountTypeText(acctId);
    if (shouldWarn(typeTxt)) {
      // Unique key includes line index and account to avoid repeated popups on same selection
      const key = String(lineIdx) + '|' + String(acctId);
      showDialogOnce(key);
    }
  }

  return { lineInit };
});