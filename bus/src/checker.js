// 58 step 1, point 5: the 15-second check (recover, then verify). Its errors are no longer swallowed: a check that throws, or that has not finished
// after 5 minutes, sends ONE phone alert with a generic text (nothing from a record) until it has run well again. A check never runs twice at once.
export function makeChecker({ run, alert = null, log = () => {}, now = () => Date.now(), stuckMs = 300000 }) {
  let running = false, startedAt = 0, errorAlerted = false, stuckAlerted = false;
  const send = async (text) => { try { if (alert) await alert(text); } catch { /* a failed alert never breaks the check */ } };
  async function tick() {
    if (running) { if (!stuckAlerted && now() - startedAt >= stuckMs) { stuckAlerted = true; await send("The bus check has not finished for 5 minutes. Look at the gateway log."); } return; }
    running = true; startedAt = now();
    try { await run(); errorAlerted = false; stuckAlerted = false; }
    catch (e) { try { log(`event-bus: check failed: ${String(e?.message ?? e).slice(0, 120)}`); } catch { /* ignore */ } if (!errorAlerted) { errorAlerted = true; await send("The bus check failed. Look at the gateway log."); } }
    finally { running = false; }
  }
  return { tick };
}
