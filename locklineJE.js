/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 */
define(['N/currentRecord','N/search','N/record','N/ui/message'], (currentRecord, search, record, message) => {

  const SUBLIST = 'line';
  const ACCOUNT_FID = 'account';
  const AUTO_SKIP_LOCKED = false; // set true to auto-jump off locked lines

  const BLOCKED_TYPES = new Set([
    'bank',
    'accounts receivable',
    'accounts payable'
  ]);
  
  // === State ===
  const acctTypeCache = {};           // accountId -> "Bank"/"Accounts Receivable"/"Accounts Payable"/...
  const lockedLineByIndex = {};       // lineIndex -> { accountId }
  let lastToast = 0;

  // when we allow a NEW blocked line, arm a post-commit lock in sublistChanged
  let pendingNewLocked = { armed: false, accountId: null };

  // === Helpers ===
  function toast(msg) {
    const now = Date.now();
    if (now - lastToast < 800) return;
    lastToast = now;
    try {
      message.create({ title: 'Notice', message: msg, type: message.Type.WARNING }).show({ duration: 3500 });
    } catch (_) { alert(msg); }
  }

  // ---- NEW: Approval gate ----
  // JE and intercompany journals commonly have an "approved" checkbox. :contentReference[oaicite:5]{index=5}
  // Some accounts also expose approvalstatus/status values. This function checks multiple safely.
  function isApprovedTransaction(rec) {
    // 1) Preferred: approved checkbox
    try {
      const approved = rec.getValue({ fieldId: 'approved' });
      if (approved === true) return true;
      if (approved === false) return false;
    } catch (_) {}

    // 2) Fallback: approvalstatus internal value (often "2" for approved in many approval lists)
    // Not guaranteed in every account, but harmless as a fallback.
    try {
      const approvalstatus = rec.getValue({ fieldId: 'approvalstatus' });
      if (approvalstatus === '2' || approvalstatus === 2) return true;
      if (approvalstatus) return false;
    } catch (_) {}

    // 3) Fallback: status text containing "Approved"
    try {
      const statusText = rec.getValue({ fieldId: 'status' }) || '';
      if (String(statusText).toLowerCase().indexOf('approved') !== -1) return true;
    } catch (_) {}

    // Default: not approved
    return false;
  }

  function shouldEnforceLocks(rec) {
    return isApprovedTransaction(rec);
  }

  function clearLocksState() {
    // If user flips approval off (or is editing an unapproved record),
    // we do not want to keep stale "lockedLineByIndex" behavior.
    for (const k in lockedLineByIndex) delete lockedLineByIndex[k];
    pendingNewLocked = { armed: false, accountId: null };
  }

  function getAccountTypeText(acctId) {
    if (!acctId) return '';
    if (acctTypeCache[acctId]) return acctTypeCache[acctId];

    let txt = '';
    try {
      // Account search: column id is "type" (returns UI label like "Bank")
      const r = search.create({
        type: search.Type.ACCOUNT,
        filters: [['internalid','anyof', acctId]],
        columns: ['type']
      }).run().getRange({ start: 0, end: 1 });
      if (r && r.length) txt = r[0].getText({ name: 'type' }) || '';
    } catch (_) {}

    if (!txt) { // fallback
      try {
        txt = record.load({ type: record.Type.ACCOUNT, id: acctId })
                    .getText({ fieldId: 'accttype' }) || '';
      } catch (_) {}
    }
    return (acctTypeCache[acctId] = (txt || '').toString());
  }

  const isBlockedType = (t) => BLOCKED_TYPES.has((t || '').toLowerCase());

  function lineCount(rec) {
    return rec.getLineCount({ sublistId: SUBLIST });
  }

  function currentIndex(rec) {
    return rec.getCurrentSublistIndex({ sublistId: SUBLIST });
  }

  // In the editor, the blank “new row” has index === current lineCount
  function isOnBlankNewRow(rec) {
    try { return currentIndex(rec) === lineCount(rec); } catch (_) { return false; }
  }

  function markLockIfBlockedAtIndex(rec, idx) {
    if (idx < 0) return false;
    const acctId = rec.getSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID, line: idx });
    if (isBlockedType(getAccountTypeText(acctId))) {
      lockedLineByIndex[idx] = { accountId: acctId };
      return true;
    }
    return false;
  }

  function markLockIfBlockedCurrent(rec) {
    const idx = currentIndex(rec);
    if (idx < 0) return false;
    const acctId = rec.getCurrentSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID });
    if (isBlockedType(getAccountTypeText(acctId))) {
      lockedLineByIndex[idx] = { accountId: acctId };
      return true;
    }
    delete lockedLineByIndex[idx];
    return false;
  }

  function isLockedCurrent(rec) {
    const idx = currentIndex(rec);
    return !!lockedLineByIndex[idx];
  }

  function ensureOnEditableLine(rec) {
    try {
      const count = lineCount(rec);
      const start = currentIndex(rec);
      for (let step = 1; step <= count; step++) {
        const next = (start + step < count) ? (start + step) : (start - step);
        if (next >= 0 && next < count) {
          rec.selectLine({ sublistId: SUBLIST, line: next });
          if (!markLockIfBlockedCurrent(rec)) break;
        }
      }
      if (isLockedCurrent(rec) && rec.selectNewLine) rec.selectNewLine({ sublistId: SUBLIST });
    } catch(_) {}
  }

  // === Entry points ===

  function lineInit(ctx) {
    if (ctx.sublistId !== SUBLIST) return;
    const rec = ctx.currentRecord;

    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return;
    }

    if (markLockIfBlockedCurrent(rec)) {
      toast('This line is locked because the Account Type is Bank, AR, or AP, and the JE is approved.');
      if (AUTO_SKIP_LOCKED) ensureOnEditableLine(rec);
    }
  }

  function validateField(ctx) {
    if (ctx.sublistId !== SUBLIST) return true;

    const rec = ctx.currentRecord;
    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return true;
    }

    if (isLockedCurrent(rec)) {
      toast('Editing is blocked because the JE is approved and this line is Bank, AR, or AP.');
      return false;
    }
    return true;
  }

  function validateLine(ctx) {
    if (ctx.sublistId !== SUBLIST) return true;

    const rec = ctx.currentRecord;
    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return true;
    }

    if (isLockedCurrent(rec)) {
      toast('You can’t modify/commit a line whose Account Type is Bank, AR, or AP, because the JE is approved.');
      return false;
    }

    const acctId = rec.getCurrentSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID });
    const blocked = isBlockedType(getAccountTypeText(acctId));

    if (isOnBlankNewRow(rec)) {
      // committing a NEW line (bottom blank row)
      pendingNewLocked = blocked ? { armed: true, accountId: acctId } : { armed: false, accountId: null };
      return true; // allow adding new Bank/AR/AP lines, then lock them post-commit
    }

    // editing an existing line — do not allow switching it to Bank/AR/AP
    if (blocked) {
      toast('Changing an existing line to a Bank/AR/AP account is not allowed when the JE is approved.');
      return false;
    }
    return true;
  }

  function validateDelete(ctx) {
    if (ctx.sublistId !== SUBLIST) return true;

    const rec = ctx.currentRecord;
    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return true;
    }

    if (isLockedCurrent(rec)) {
      toast('Remove blocked: Bank/AR/AP lines cannot be deleted when the JE is approved.');
      return false;
    }
    return true;
  }

  function sublistChanged(ctx) {
    if (ctx.sublistId !== SUBLIST) return;

    const rec = ctx.currentRecord;
    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return;
    }

    if (!pendingNewLocked.armed) return;

    const i = lineCount(rec) - 1; // newly committed line is last
    try {
      const acctIdAtI = rec.getSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID, line: i });
      if (acctIdAtI === pendingNewLocked.accountId && isBlockedType(getAccountTypeText(acctIdAtI))) {
        lockedLineByIndex[i] = { accountId: acctIdAtI };
      }
    } catch (_) {}
    pendingNewLocked = { armed: false, accountId: null };
  }

  function fieldChanged(ctx) {
    if (ctx.sublistId !== SUBLIST || ctx.fieldId !== ACCOUNT_FID) return;

    const rec = ctx.currentRecord;
    if (!shouldEnforceLocks(rec)) {
      clearLocksState();
      return;
    }

    if (isLockedCurrent(rec)) {
      const idx = currentIndex(rec);
      const original = lockedLineByIndex[idx]?.accountId ?? null;
      try {
        rec.setCurrentSublistValue({
          sublistId: SUBLIST,
          fieldId: ACCOUNT_FID,
          value: original,
          ignoreFieldChange: true
        });
      } catch (_) {}
      toast('This line is locked (Bank/AR/AP) because the JE is approved.');
      return;
    }

    // Not locked. If on an existing line (not the blank new row) and user picks a blocked type, revert.
    if (!isOnBlankNewRow(rec)) {
      const acctId = rec.getCurrentSublistValue({ sublistId: SUBLIST, fieldId: ACCOUNT_FID });
      if (isBlockedType(getAccountTypeText(acctId))) {
        try {
          rec.setCurrentSublistValue({
            sublistId: SUBLIST,
            fieldId: ACCOUNT_FID,
            value: null,
            ignoreFieldChange: true
          });
        } catch (_) {}
        toast('Changing an existing line to Bank/AR/AP is not allowed when the JE is approved.');
      }
    }
  }

  return { lineInit, validateField, validateLine, validateDelete, sublistChanged, fieldChanged };
});