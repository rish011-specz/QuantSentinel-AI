// server/features/execution/guardrail.js
// Reads the Risk Guardrail (R in {0,1}) for a symbol from the LangGraph consensus that the app already serves.
// If the guardrail cannot be read for any reason, it reports "unavailable" and the gate refuses a BUY (fail-closed).

export function createConsensusGuardrail({
    baseUrl = `http://127.0.0.1:${process.env.PORT || 3001}`,
    timeoutMs = 120000,
    fetchImpl = fetch,
} = {}) {
    return async function getGuardrail(symbol) {
        try {
            const response = await fetchImpl(`${baseUrl}/api/consensus/${encodeURIComponent(symbol)}`, {
                signal: AbortSignal.timeout(timeoutMs),
            });
            const data = await response.json();
            if (!response.ok) return { available: false, error: data?.error || `Consensus returned status ${response.status}.` };

            const risk = data?.consensus?.risk;
            if (!risk || risk.ok === false || risk.approved === null || risk.approved === undefined) {
                return { available: false, error: 'Risk telemetry was not available.' };
            }
            return {
                available: true,
                approved: risk.approved === true,
                riskStatus: risk.status,
                verdict: data.consensus?.verdict ?? null,
                reasons: risk.approved === true ? [] : (Array.isArray(risk.reasons) ? risk.reasons : []),
                asOf: data.asOf ?? null,
            };
        } catch (error) {
            return { available: false, error: error?.message || String(error) };
        }
    };
}
