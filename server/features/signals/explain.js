// server/features/signals/explain.js
// Builds an AI explanation of a stock signal using Groq.
// Falls back to a plain-text template if the key is missing or the call fails.

import Groq from 'groq-sdk';

const MODEL = 'openai/gpt-oss-20b';

function templateExplanation(signal) {
    const lines = [`## Signal summary for ${signal.symbol} (${signal.name})\n`];
    lines.push(`**Bias:** ${signal.bias} | **Score:** ${signal.score}/100 | **Strength:** ${signal.strength}`);
    lines.push(`**Price:** ₹${signal.close} as of ${signal.asOf}\n`);
    lines.push('### Rules that fired:\n');
    for (const r of signal.reasons) {
        const arrow = r.effect > 0 ? '↑' : r.effect < 0 ? '↓' : '→';
        lines.push(`- ${arrow} **${r.rule}**: ${r.text}`);
    }
    if (signal.historicalContext?.available) {
        lines.push(`\n### Historical context\nIn the past, when ${signal.symbol} showed a ${signal.bias} bias, the price was higher 20 trading days later in ${signal.historicalContext.positiveOutcomePct}% of cases (${signal.historicalContext.samples} instances). ${signal.historicalContext.disclaimer}`);
    }
    lines.push('\n*Educational information only. Not investment advice.*');
    return lines.join('\n');
}

export async function explainSignal(signal) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        return { explanation: templateExplanation(signal), aiGenerated: false, reason: 'AI API key not configured.' };
    }

    const prompt = `You are Quanty, an AI assistant in a stock dashboard. The user wants a simple explanation of this stock's technical signal. Use ONLY the numbers provided. Do NOT predict future prices, do NOT recommend buying or selling, do NOT guarantee anything. This is educational information only. All amounts are in Indian rupees (₹).

Stock: ${signal.symbol} (${signal.name})
Price: ₹${signal.close} as of ${signal.asOf}
Bias: ${signal.bias} (score ${signal.score}/100, ${signal.strength})

Indicators:
${JSON.stringify(signal.indicators, null, 2)}

Rules that fired:
${signal.reasons.map(r => `- ${r.rule}: ${r.text} (effect: ${r.effect > 0 ? '+' : ''}${r.effect})`).join('\n')}

${signal.historicalContext?.available ? `Historical context: In the past, ${signal.historicalContext.positiveOutcomePct}% of similar ${signal.bias} signals on this stock were followed by a positive 20-day return (sample size: ${signal.historicalContext.samples}). This is past behaviour, not a forecast.` : ''}

Explain each rule in plain English. What does each indicator mean? Keep it simple and educational. End with a clear disclaimer.`;

    try {
        const groq = new Groq({ apiKey });
        const completion = await groq.chat.completions.create({
            messages: [
                { role: 'system', content: 'You are Quanty, a helpful financial education assistant. Never give investment advice. Never guarantee returns. Use only the data provided.' },
                { role: 'user', content: prompt },
            ],
            model: MODEL,
            temperature: 0.5,
            max_tokens: 1500,
        });

        const text = completion.choices[0]?.message?.content;
        if (text) {
            return { explanation: text, aiGenerated: true };
        }
        return { explanation: templateExplanation(signal), aiGenerated: false, reason: 'AI returned empty response.' };
    } catch (err) {
        console.error('Groq explain error:', err?.message || err);
        return { explanation: templateExplanation(signal), aiGenerated: false, reason: err?.message || 'AI call failed.' };
    }
}
