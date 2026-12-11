// server/features/execution/broker.js
// The only way the execution gate can place an order. Only the PRACTICE broker exists.
// A live broker (for example Dhan) is deliberately NOT built: asking for one makes the execution gate refuse
// to load (the rest of the app keeps running) instead of silently falling back to practice, so nothing can
// look like it is trading with real money.

import { executeOrder } from '../paper/store.js';

export class LiveBrokerNotImplemented extends Error {
    constructor() {
        super('Live broker execution is not implemented. Only the practice (paper) broker is available.');
        this.name = 'LiveBrokerNotImplemented';
    }
}

export function createPaperBroker({ db }) {
    return {
        mode: 'PAPER',
        live: false,
        // fill = { symbol, side, quantity, price, charges, priceDate }; newBrokerCash is the wallet balance after the fill.
        execute(fill, newBrokerCash, now = Date.now()) {
            return executeOrder(db, { ...fill, exchange: 'NSE' }, newBrokerCash, now);
        },
    };
}

export function resolveBroker({ db, mode = 'paper' }) {
    if (String(mode).toLowerCase() !== 'paper') throw new LiveBrokerNotImplemented();
    return createPaperBroker({ db });
}
