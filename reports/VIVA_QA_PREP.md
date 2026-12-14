# Viva QA Preparation

This document is based only on the verified implementation and measured results. It does not claim production trading readiness or live-broker compliance.

## 1. What is QuantSentinel-AI?

It is an educational, end-of-day NSE-equity research platform combining React and Ant Design for the frontend, Node.js/Express and SQLite for application storage, and FastAPI/Python for LSTM, FinBERT, LangGraph consensus and RAG components.

## 2. Why does the LSTM not beat the baseline?

The verified LSTM mean accuracy was 50.64%, while the majority baseline was 50.88%. Persistence was 48.55%. The result is close to a coin-flip regime and does not demonstrate predictive edge. It should be presented as a baseline comparison, not as a reliable forecasting result.

## 3. Is the platform SEBI compliant?

No. The implementation is an educational practice-broker control model. It has pre-trade checks, a kill switch, named confirmation and a SHA-256 hash-chained audit log, but no live broker, no SEBI certification and no regulated-broker deployment.

## 4. What did the Objective 3 learning run show?

A real learning run used 11 single-reviewer reviews. The result was `REJECTED_NO_IMPROVEMENT`: the consensus weights remained at v1. It did not demonstrate improved decisions and did not trigger LSTM neural retraining.

## 5. Why is Objective 4 not complete?

Objective 4 is 70% and In Progress because only the practice-broker Compliant Execution Gate exists. A live broker, regulated deployment and SEBI certification are not implemented. Reaching 100% would require capabilities beyond the educational execution workflow.

## 6. What were the Backtest V2 results?

All five evaluated strategies lost money: mean returns ranged from -2.9% to -10.9%. Equal-weight Buy & Hold returned +5.8% over the compared period. Therefore, the viva presentation must describe backtesting as negative evidence and not claim that the strategies outperform the benchmark.

## 7. How does the architecture work?

React sends requests through Express/Node, Node communicates with SQLite and the Python FastAPI service, and the ML service coordinates LSTM, FinBERT, risk, RAG and consensus components. The final decision is human-readable and risk-gated.

## 8. What role does HITL play?

HITL stores reviewer feedback and retrieves related context through ChromaDB RAG. It also supports bounded consensus weight learning. The verified run did not improve performance, so HITL must not be described as having retrained or improved the LSTM.

## 9. What are the main limitations?

The system uses end-of-day data rather than live intraday ticks, the LSTM showed no demonstrated edge, the backtest strategies underperformed Buy & Hold, the 11-review learning sample did not pass its guard, and the practice-broker execution gate is not SEBI-certified. Corporate-action and survivorship-bias risks also require stronger handling before production use.

## 10. What is the honest conclusion?

The project demonstrates a complete multi-agent research and educational workflow, but it is not an accurate predictive system or an autonomous trading system. Its strongest evidence is the implemented software architecture, controls, audit trail and reproducible negative experimental results. Live trading and real-money deployment remain future work.
