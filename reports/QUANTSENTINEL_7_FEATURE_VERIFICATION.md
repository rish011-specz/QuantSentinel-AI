# QuantSentinel-AI: seven-feature verification (evidence log)
Generated 2026-12-03 13:48. READ-ONLY inventory. PASS/PARTIAL/FAIL status is assigned after the output is reviewed, not by this script.

## 1. Is there an official seven-feature list?
Documents scanned: 9
No official feature list found in any document.
README headings:
    # QuantSentinel-AI
    ## Important limits
    ## Requirements
    ## Setup
    ## Tests
    ## Tech
    # QuantSentinel-AI
    ## What is built and what is not
    ## Run it

## 2. Pages the app routes (src/App.jsx) and sidebar labels
Sidebar:
    { key: 'dashboard', icon: <DashboardOutlined />, label: 'Dashboard' },
    { key: 'markets', icon: <StockOutlined />, label: 'Markets' },
    { key: 'portfolio', icon: <FundOutlined />, label: 'Portfolio' },
    { key: 'paper', icon: <ExperimentOutlined />, label: 'Practice Trading' },
    { key: 'ai-signals', icon: <RobotOutlined />, label: 'AI Signals' },
    { key: 'analytics', icon: <LineChartOutlined />, label: 'Analytics' },
    { key: 'backtest', icon: <BarChartOutlined />, label: 'Backtest V2' },
    { key: 'prediction', icon: <RobotOutlined />, label: 'AI Prediction' },
    { key: 'risk', icon: <SafetyOutlined />, label: 'Risk Manager' },
    { key: 'screener', icon: <ThunderboltOutlined />, label: 'Stock Screener' },
    { key: 'global', icon: <GlobalOutlined />, label: 'Global Markets' },
    { key: 'alerts', icon: <BellOutlined />, label: 'Alerts' },
    { key: 'guide', icon: <BookOutlined />, label: 'Guide' },
    { key: 'caution', icon: <WarningOutlined />, label: 'Caution' },
    { key: 'settings', icon: <SettingOutlined />, label: 'Settings' },

## 3. Per-page frontend evidence

### dashboard -> Dashboard
- file: src\features\dashboard\DashboardPage.jsx
- files inspected: src\features\dashboard\DashboardPage.jsx, src\services\portfolioApi.js, src\features\marketdata\dataApi.js, src\components\NewsSentimentPanel.jsx
- API helper imports: ../../services/portfolioApi, ../marketdata/dataApi
- /api or localhost references: localhost:3001/api/portfolio, localhost:3001/api/data, localhost:8000
- fetch/axios calls: 3
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\features\dashboard\DashboardPage.jsx:2: // Dashboard built ONLY from your real portfolio and end-of-day index closes. No sample data.
    src\features\dashboard\DashboardPage.jsx:503: description="Everything on this page comes from your own portfolio records and real index closes. Nothing is simulated."

### markets -> Markets
- file: src\features\markets\MarketsPage.jsx
- files inspected: src\features\markets\MarketsPage.jsx, src\services\portfolioApi.js, src\features\marketdata\dataApi.js
- API helper imports: ../../services/portfolioApi, ../marketdata/dataApi
- /api or localhost references: localhost:3001/api/portfolio, localhost:3001/api/data
- fetch/axios calls: 2
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\features\markets\MarketsPage.jsx:132: placeholder="NSE symbol, for example TCS"
    src\features\markets\MarketsPage.jsx:258: description="Everything here is real daily data. Nothing is simulated. Educational information only, not investment advice."

### portfolio -> Portfolio
- file: src\pages\Portfolio.jsx
- files inspected: src\pages\Portfolio.jsx, src\services\portfolioApi.js, src\components\portfolio\AddInvestmentModal.jsx, src\components\portfolio\UpdatePriceModal.jsx, src\components\portfolio\TransactionHistory.jsx, src\components\portfolio\EditHoldingModal.jsx, src\components\portfolio\RemoveHoldingModal.jsx, src\components\portfolio\AllocationPanel.jsx, src\components\portfolio\PerformancePanel.jsx, src\components\portfolio\RiskPanel.jsx, src\components\portfolio\GoalsPanel.jsx, src\components\portfolio\AlertsPanel.jsx, src\features\marketdata\PortfolioValuePanel.jsx, src\features\marketdata\useAnalytics.js, src\features\marketdata\dataApi.js
- API helper imports: ../services/portfolioApi, ../features/marketdata/dataApi, ../../services/portfolioApi, ./dataApi
- /api or localhost references: localhost:3001/api/portfolio, /api/portfolio/transactions, /api/portfolio/performance, localhost:3001/api/data
- fetch/axios calls: 2
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 14
    src\pages\Portfolio.jsx:3: // All numbers come from the backend. Nothing here is sample data.
    src\components\portfolio\AddInvestmentModal.jsx:103: <Input placeholder="e.g. TCS" />
    src\components\portfolio\AddInvestmentModal.jsx:120: <Input placeholder="e.g. Tata Consultancy Services" />
    src\components\portfolio\AddInvestmentModal.jsx:128: <Input placeholder="e.g. IT Services" />

### ai-signals -> SignalsPage
- file: src\features\signals\SignalsPage.jsx
- files inspected: src\features\signals\SignalsPage.jsx, src\features\signals\signalsApi.js
- API helper imports: ./signalsApi
- /api or localhost references: localhost:3001/api/signals
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\features\signals\SignalsPage.jsx:377: placeholder="Search symbol or company…"
    src\features\signals\SignalsPage.jsx:603: ({s.historicalContext.samples} instances).

### analytics -> AnalyticsPage
- file: src\features\analytics\AnalyticsPage.jsx
- files inspected: src\features\analytics\AnalyticsPage.jsx, src\features\marketdata\dataApi.js, src\features\analytics\analyticsMath.js
- API helper imports: ../marketdata/dataApi
- /api or localhost references: localhost:3001/api/data
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\features\analytics\AnalyticsPage.jsx:3: // Built from your transactions and real end-of-day closes. No sample data. Educational only.
    src\features\analytics\AnalyticsPage.jsx:224: message="Returns use end-of-day closes and your recorded transactions. Nothing is simulated."

### risk -> RiskManagerPage
- file: src\features\risk-manager\RiskManagerPage.jsx
- files inspected: src\features\risk-manager\RiskManagerPage.jsx, src\services\portfolioApi.js, src\features\marketdata\dataApi.js, src\features\risk-manager\riskMath.js
- API helper imports: ../../services/portfolioApi, ../marketdata/dataApi
- /api or localhost references: localhost:3001/api/portfolio, localhost:3001/api/data, /api/data/portfolio-analytics
- fetch/axios calls: 2
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 3
    src\features\risk-manager\RiskManagerPage.jsx:3: // Everything comes from your holdings and end-of-day closes. No sample data. Educational only.
    src\features\risk-manager\RiskManagerPage.jsx:537: message="Risk is calculated from your real holdings and end-of-day closes. Nothing is simulated."
    src\features\risk-manager\riskMath.js:2: // Pure risk maths for the Risk Manager page. No network calls, no sample data.

### screener -> ScreenerPage
- file: src\features\screener\ScreenerPage.jsx
- files inspected: src\features\screener\ScreenerPage.jsx, src\features\screener\screenerApi.js, src\features\screener\filters.js
- API helper imports: ./screenerApi
- /api or localhost references: localhost:3001/api/screener
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 5
    src\features\screener\ScreenerPage.jsx:232: <Input allowClear placeholder="Search symbol or name" value={filters.text} onChange={(e) => setFilter('text', e.target.value)} />
    src\features\screener\ScreenerPage.jsx:242: <InputNumber placeholder="min %" value={filters.minReturn} onChange={(v) => setFilter('minReturn', v)} style={{ width: 100 }} />
    src\features\screener\ScreenerPage.jsx:243: <InputNumber placeholder="max %" value={filters.maxReturn} onChange={(v) => setFilter('maxReturn', v)} style={{ width: 100 }} />
    src\features\screener\ScreenerPage.jsx:254: <InputNumber min={0} max={100} placeholder="min" value={filters.rsiMin} onChange={(v) => setFilter('rsiMin', v)} style={{ width: 80 }} />

### global -> GlobalMarketsPage
- file: src\features\global-markets\GlobalMarketsPage.jsx
- files inspected: src\features\global-markets\GlobalMarketsPage.jsx
- API helper imports: none
- /api or localhost references: none
- fetch/axios calls: 0
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 1
    src\features\global-markets\GlobalMarketsPage.jsx:2: // Honest placeholder: global market data is not connected, so nothing is shown instead of invented numbers.

### alerts -> AlertsPage
- file: src\features\alerts\AlertsPage.jsx
- files inspected: src\features\alerts\AlertsPage.jsx, src\components\portfolio\AlertsPanel.jsx
- API helper imports: ../../services/portfolioApi
- /api or localhost references: none
- fetch/axios calls: 0
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\components\portfolio\AlertsPanel.jsx:82: placeholder="Choose..."
    src\components\portfolio\AlertsPanel.jsx:92: <Select style={{ width: 220 }} placeholder="Choose a stock" options={stocks} />

### guide -> GuidePage
- file: src\features\guide\GuidePage.jsx
- files inspected: src\features\guide\GuidePage.jsx
- API helper imports: none
- /api or localhost references: none
- fetch/axios calls: 0
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 1
    src\features\guide\GuidePage.jsx:160: <Text strong>Nothing is simulated.</Text> If data is missing, the app says so instead of filling in numbers.

### caution -> CautionPage
- file: src\features\caution\CautionPage.jsx
- files inspected: src\features\caution\CautionPage.jsx
- API helper imports: none
- /api or localhost references: none
- fetch/axios calls: 0
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 0

### profile -> ProfilePage
- file: src\features\profile\ProfilePage.jsx
- files inspected: src\features\profile\ProfilePage.jsx, src\context\SettingsContext.jsx, src\features\profile\profileApi.js
- API helper imports: ./profileApi
- /api or localhost references: localhost:3001/api/assistant
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 3
    src\features\profile\ProfilePage.jsx:93: <Select options={EXPERIENCE_OPTIONS} placeholder="Choose" />
    src\features\profile\ProfilePage.jsx:98: <Select options={RISK_OPTIONS} placeholder="Choose" />
    src\features\profile\ProfilePage.jsx:113: <Input.TextArea rows={3} maxLength={500} showCount placeholder="For example: build an emergency fund, save for a house in 5 years" />

### paper -> PaperTradingPage
- file: src\features\paper\PaperTradingPage.jsx
- files inspected: src\features\paper\PaperTradingPage.jsx, src\features\paper\paperApi.js
- API helper imports: ./paperApi
- /api or localhost references: localhost:3001/api/paper
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 10
    src\features\paper\PaperTradingPage.jsx:2: // PRACTICE trading: simulated bank, simulated broker wallet and virtual money.
    src\features\paper\PaperTradingPage.jsx:255: This creates a simulated bank balance. You then move money to a simulated broker wallet and place practice
    src\features\paper\PaperTradingPage.jsx:280: <Stat title="Practice bank" value={inr(account.bankBalance)} caption="Simulated" />
    src\features\paper\PaperTradingPage.jsx:283: <Stat title="Broker wallet" value={inr(account.brokerCash)} caption="Simulated cash to trade with" />

### backtest -> BacktestPage
- file: src\features\backtest\BacktestPage.jsx
- files inspected: src\features\backtest\BacktestPage.jsx, src\features\backtest\backtestApi.js, src\features\backtest\backtestMath.js
- API helper imports: ./backtestApi
- /api or localhost references: /api/backtest-v2, localhost:3001/api/backtest-v2
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 2
    src\features\backtest\BacktestPage.jsx:3: // A missing value is shown as an em dash and explained. Nothing is estimated, simulated or hardcoded.
    src\features\backtest\BacktestPage.jsx:68: { value: 'test', label: 'Test (out of sample)' },

### consensus -> ConsensusPage
- file: src\features\consensus\ConsensusPage.jsx
- files inspected: src\features\consensus\ConsensusPage.jsx
- API helper imports: none
- /api or localhost references: localhost:3001, /api/consensus/
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 0

### review -> FeedbackPage
- file: src\features\feedback\FeedbackPage.jsx
- files inspected: src\features\feedback\FeedbackPage.jsx
- API helper imports: none
- /api or localhost references: localhost:3001, /api/feedback
- fetch/axios calls: 2
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 1
    src\features\feedback\FeedbackPage.jsx:35: <Input placeholder="Optional note: why do you agree or disagree?" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />

### prediction -> PredictionPage
- file: src\features\prediction\PredictionPage.jsx
- files inspected: src\features\prediction\PredictionPage.jsx
- API helper imports: none
- /api or localhost references: localhost:8000
- fetch/axios calls: 1
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 0

### settings -> SettingsPage
- file: src\pages\Settings.jsx
- files inspected: src\pages\Settings.jsx, src\pages\settings\GeneralSettings.jsx, src\pages\settings\AppearanceSettings.jsx, src\pages\settings\AccountSettings.jsx, src\pages\settings\SecuritySettings.jsx, src\pages\settings\MarketDataSettings.jsx, src\pages\settings\NotificationsSettings.jsx, src\pages\settings\VoiceAssistantSettings.jsx, src\pages\settings\DataStorageSettings.jsx, src\pages\settings\AboutSettings.jsx
- API helper imports: none
- /api or localhost references: none
- fetch/axios calls: 0
- uses sampleData: no
- marker words (sample/mock/placeholder/TODO/fake/simulated): 11
    src\pages\settings\GeneralSettings.jsx:87: <Input placeholder="QuantSentinel-AI" maxLength={40} />
    src\pages\settings\AccountSettings.jsx:57: <Input prefix={<UserOutlined />} maxLength={2} disabled={!editing} placeholder="D" />
    src\pages\settings\MarketDataSettings.jsx:40: message="Sample Data Only"
    src\pages\settings\MarketDataSettings.jsx:41: description="All market data shown is simulated sample data for demonstration. No broker connection is active. API Connection Status: Not Connected."

## 4. Every /api or localhost reference in src/
- src\components\portfolio\PerformancePanel.jsx:2: // Performance charts built ONLY from your recorded transactions (via /api/portfolio/performance).
- src\components\portfolio\TransactionHistory.jsx:3: // Data comes from the backend (GET /api/portfolio/transactions). Nothing here is sample data.
- src\components\NewsSentimentPanel.jsx:5: const ML_URL = 'http://localhost:8000';
- src\components\QuantyAssistant.jsx:212: const response = await fetch('http://localhost:3001/api/chat', {
- src\features\backtest\backtestApi.js:2: const BASE = 'http://localhost:3001/api/backtest-v2';
- src\features\backtest\BacktestPage.jsx:2: // Backtest V2 dashboard. It reads the generated results through /api/backtest-v2 and shows only what is stored.
- src\features\consensus\ConsensusPage.jsx:5: const API = 'http://localhost:3001';
- src\features\consensus\ConsensusPage.jsx:32: fetch(`${API}/api/consensus/${symbol}`)
- src\features\feedback\FeedbackPage.jsx:6: const API = 'http://localhost:3001';
- src\features\feedback\FeedbackPage.jsx:16: const res = await fetch(`${API}/api/feedback`, {
- src\features\feedback\FeedbackPage.jsx:50: fetch(`${API}/api/feedback`)
- src\features\marketdata\dataApi.js:4: const API_BASE = 'http://localhost:3001/api/data';
- src\features\paper\paperApi.js:2: const BASE = 'http://localhost:3001/api/paper';
- src\features\prediction\PredictionPage.jsx:5: const ML_URL = 'http://localhost:8000';
- src\features\profile\profileApi.js:2: const BASE = 'http://localhost:3001/api/assistant';
- src\features\risk-manager\riskMath.js:107: // values: [{ symbol, exchange, sector, value }]; risk: the "risk" object from /api/data/portfolio-analytics.
- src\features\screener\screenerApi.js:2: const BASE = 'http://localhost:3001/api/screener';
- src\features\signals\signalsApi.js:4: const BASE = 'http://localhost:3001/api/signals';
- src\services\api.js:2: // Change VITE_API_URL in a .env file in the project root if the backend moves.
- src\services\api.js:3: const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
- src\services\api.js:41: export const getMarketOverview = (options) => request('/api/market/overview', options);
- src\services\portfolioApi.js:4: const API_BASE = 'http://localhost:3001/api/portfolio';

## 5. Server route definitions
- server\db\testPortfolioApi.js:19: app.use(express.json());
- server\db\testPortfolioApi.js:20: app.use('/api/portfolio', portfolioRoutes);
- server\db\testStockManagement.js:19: app.use(express.json());
- server\db\testStockManagement.js:20: app.use('/api/portfolio', portfolioRoutes);
- server\features\assistant\routes.js:26: router.get('/profile', (req, res) => {
- server\features\assistant\routes.js:34: router.put('/profile', (req, res) => {
- server\features\assistant\routes.js:42: router.delete('/profile', (req, res) => {
- server\features\assistant\routes.js:51: router.get('/history', (req, res) => {
- server\features\assistant\routes.js:59: router.delete('/history', (req, res) => {
- server\features\assistant\test.js:125: app.use(express.json());
- server\features\assistant\test.js:126: app.use('/api/assistant', createAssistantRouter({ db }));
- server\features\backtest\routes.js:169: router.get('/', (req, res) => {
- server\features\backtest\routes.js:199: router.get('/series/:strategy/:period/:symbol', (req, res) => {
- server\features\backtest\test.js:59: app.use('/api/backtest-v2', createBacktestRouter({ resultsFile, seriesFile }));
- server\features\consensus\routes.js:11: router.get('/:symbol', async (req, res) => {
- server\features\feedback\routes.js:29: router.post('/', (req, res) => {
- server\features\feedback\routes.js:39: router.get('/', (req, res) => {
- server\features\marketdata\routes.js:59: router.get('/indices', async (req, res) => {
- server\features\marketdata\routes.js:94: router.get('/history/:indexId', async (req, res) => {
- server\features\marketdata\routes.js:130: router.post('/refresh-prices', async (req, res) => {
- server\features\marketdata\routes.js:194: router.get('/portfolio-analytics', async (req, res) => {
- server\features\marketdata\stockRoutes.js:13: router.get('/stock/:symbol', async (req, res) => {
- server\features\marketdata\test.js:264: app.use(express.json());
- server\features\marketdata\test.js:265: app.use('/api/data', createMarketDataRouter({ db, fetchCandles, loadEquities, getToday: () => lastDate }));
- server\features\marketdata\testStock.js:63: app.use('/api/data', createMarketDataRouter({ db, fetchCandles, loadEquities, getToday: () => lastDate }));
- server\features\paper\routes.js:148: router.get('/account', async (req, res) => {
- server\features\paper\routes.js:190: router.post('/setup', (req, res) => {
- server\features\paper\routes.js:202: router.post('/transfer', (req, res) => {
- server\features\paper\routes.js:225: router.post('/preview', async (req, res) => {
- server\features\paper\routes.js:233: router.post('/order', async (req, res) => {
- server\features\paper\routes.js:265: router.get('/orders', (req, res) => {
- server\features\paper\routes.js:273: router.post('/review', async (req, res) => {
- server\features\paper\test.js:36: app.use(express.json());
- server\features\paper\test.js:37: app.use('/api/paper', createPaperRouter({ db, askQuanty, getPrice }));
- server\features\screener\routes.js:35: router.get('/', (req, res) => {
- server\features\screener\routes.js:39: router.post('/start', (req, res) => {
- server\features\screener\test.js:166: app.use(
- server\features\signals\routes.js:52: router.get('/scan', (req, res) => {
- server\features\signals\routes.js:58: router.post('/scan/start', async (req, res) => {
- server\features\signals\routes.js:70: router.get('/stock/:symbol', async (req, res) => {
- server\features\signals\routes.js:100: router.post('/explain', async (req, res) => {
- server\features\signals\test.js:315: app.use(express.json());
- server\features\signals\test.js:316: app.use('/api/signals', createSignalsRouter({
- server\routes\goalsAlerts.js:71: router.get('/goals', (req, res) => {
- server\routes\goalsAlerts.js:83: router.put('/goals', (req, res) => {
- server\routes\goalsAlerts.js:112: router.delete('/goals', (req, res) => {
- server\routes\goalsAlerts.js:123: router.get('/alerts', (req, res) => {
- server\routes\goalsAlerts.js:167: router.post('/alerts', (req, res) => {
- server\routes\goalsAlerts.js:201: router.patch('/alerts/:id', (req, res) => {
- server\routes\goalsAlerts.js:216: router.delete('/alerts/:id', (req, res) => {
- server\routes\market.js:31: router.get('/overview', async (req, res) => {
- server\routes\market.js:40: router.get('/status', async (req, res) => {
- server\routes\market.js:50: router.get('/universe', async (req, res) => {
- server\routes\performance.js:18: router.get('/', (req, res) => {
- server\routes\portfolio.js:100: router.post('/transactions', (req, res) => {
- server\routes\portfolio.js:172: router.get('/transactions', (req, res) => {
- server\routes\portfolio.js:191: router.get('/holdings', (req, res) => {
- server\routes\portfolio.js:236: router.patch('/stocks/:id/price', (req, res) => {
- server\routes\portfolio.js:265: router.patch('/stocks/:id', (req, res) => {
- server\routes\portfolio.js:307: router.delete('/stocks/:id', (req, res) => {
- server\services\testGoalsAlerts.js:92: app.use(express.json());
- server\services\testGoalsAlerts.js:93: app.use('/api/portfolio', goalsAlertsRoutes);
- server\index.js:64: app.use(cors());
- server\index.js:65: app.use(express.json());
- server\index.js:67: app.use('/api/data', createMarketDataRouter({ db }));
- server\index.js:68: app.use('/api/portfolio/performance', performanceRoutes);
- server\index.js:69: app.use('/api/portfolio', goalsAlertsRoutes);
- server\index.js:70: app.use('/api/assistant', createAssistantRouter({ db }));
- server\index.js:71: app.use('/api/portfolio', portfolioRoutes);
- server\index.js:91: app.use('/api/paper', createPaperRouter({ db, askQuanty }));
- server\index.js:96: app.use('/api/signals', createSignalsRouter({ db }));
- server\index.js:105: app.use('/api/screener', createScreenerRouter({ db }));
- server\index.js:114: app.use('/api/backtest', createBacktestRouter());
- server\index.js:123: app.use('/api/feedback', createFeedbackRouter());
- server\index.js:132: app.use('/api/consensus', createConsensusRouter());
- server\index.js:141: app.use('/api/backtest-v2', createBacktestRouter());
- server\index.js:151: app.use('/api/market', marketRoutes);
- server\index.js:155: app.use('/api/market', (req, res) => {
- server\index.js:164: app.get('/api/health', (req, res) => {
- server\index.js:172: app.post('/api/chat', async (req, res) => {

## 6. ML service (Python) routes
- ml-service\consensus.py:167: @router.post("/run")
- ml-service\lstm_api.py:104: @router.get("/predict")
- ml-service\lstm_api.py:112: @router.get("/results")
- ml-service\main.py:19: @app.get("/health")
- ml-service\main.py:24: @app.get("/sentiment")
- ml-service\main.py:47: app.include_router(lstm_router)
- ml-service\main.py:52: app.include_router(rag_router)
- ml-service\main.py:57: app.include_router(consensus_router)
- ml-service\rag.py:68: @router.post("/index")
- ml-service\rag.py:85: @router.get("/search")
- dependency file: ml-service\requirements.txt

## 7. External services, credentials, databases
Environment variable names read by server code:
- BACKTEST_V2_JSON
- BACKTEST_V2_SERIES_JSON
- GROQ_API_KEY
- ML_SERVICE_URL
- PORT
- QS_DB_PATH
- UPSTOX_ANALYTICS_TOKEN
Keys present in server/.env (names only, values NOT read):
- GROQ_API_KEY
- PORT
Outbound hosts mentioned in code:
- http://127.0.0.1
- http://a
- http://a2
- http://b
- http://c
- http://localhost
- http://www.w3.org
- https://api.upstox.com
- https://assets.upstox.com
- https://news.google.com
Database files:
- server\data\feedback.db  12288 bytes
- server\data\quantsentinel.backup.db  2088960 bytes
- server\data\quantsentinel.db  2162688 bytes

## 8. Test files and scripts (NOT executed by this script)
- ml-service\test_service.py
- server\db\testDb.js
- server\db\testPortfolioApi.js
- server\db\testStockManagement.js
- server\features\assistant\test.js
- server\features\backtest\test.js
- server\features\backtest\testbacktest.cjs
- server\features\backtest\v2\test.js
- server\features\backtest\v2\diagnostics\test-diagnose.js
- server\features\marketdata\test.js
- server\features\marketdata\testStock.js
- server\features\paper\test.js
- server\features\screener\test.js
- server\features\signals\test.js
- server\services\testCalculator.js
- server\services\testGoalsAlerts.js
- server\services\testPerformance.js
- src\features\analytics\analyticsMath.test.js
- src\features\backtest\backtestMath.test.js
- src\features\risk-manager\riskMath.test.js
- src\features\screener\filters.test.js
package.json scripts:
- dev: vite
- build: vite build
- preview: vite preview
- server: node --watch server/index.js

## 9. Mechanical summary
- routed pages: 18
- routed pages that import sampleData: 0
- routed pages with no API/fetch evidence (candidates for static or sample content): 4
- statuses (PASS/PARTIAL/FAIL/NOT VERIFIED): NOT ASSIGNED, requires reading the evidence above and running the app.
