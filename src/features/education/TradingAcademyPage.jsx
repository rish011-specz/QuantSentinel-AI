import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Collapse,
  Col,
  Input,
  Progress,
  Radio,
  Row,
  Segmented,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  CheckOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  ACADEMY_MODULES,
  CANDLE_DEMOS,
  CANDLE_PATTERNS,
  INDICATOR_LESSONS,
  TRADING_GLOSSARY,
} from './curriculum';
import { ACADEMY_QUIZZES, EDUCATION_LABELS, LESSON_COPY_HI } from './bilingual';
import { useSettings } from '../../context/SettingsContext';
import './education.css';

const { Title, Text, Paragraph } = Typography;
const PROGRESS_KEY = 'quantsentinel-academy-progress-v1';

function readProgress() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) || '[]');
    return Array.isArray(saved)
      ? saved.filter((id) => ACADEMY_MODULES.some((module) => module.id === id))
      : [];
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

function CandleSvg({ candles, label, compact = false }) {
  const width = compact ? 128 : 192;
  const gap = compact ? 30 : 42;
  const candleWidth = compact ? 13 : 18;
  const totalWidth = Math.max(width, candles.length * gap + 24);
  const getY = (value) => 112 - (value * 0.9);

  return (
    <svg
      className={`qs-candle-svg${compact ? ' qs-candle-svg--compact' : ''}`}
      viewBox={`0 0 ${totalWidth} 128`}
      role="img"
      aria-label={label}
    >
      <line x1="8" y1="112" x2={totalWidth - 8} y2="112" className="qs-candle-axis" />
      {candles.map((candle, index) => {
        const x = 20 + index * gap;
        const isUp = candle.close >= candle.open;
        const bodyTop = Math.min(getY(candle.open), getY(candle.close));
        const bodyBottom = Math.max(getY(candle.open), getY(candle.close));
        return (
          <g key={`${label}-${index}`} className={isUp ? 'qs-candle-up' : 'qs-candle-down'}>
            <line x1={x} y1={getY(candle.high)} x2={x} y2={getY(candle.low)} className="qs-candle-wick" />
            <rect
              x={x - candleWidth / 2}
              y={bodyTop}
              width={candleWidth}
              height={Math.max(3, bodyBottom - bodyTop)}
              rx="1"
              className="qs-candle-body"
            />
          </g>
        );
      })}
    </svg>
  );
}

function PatternCard({ pattern }) {
  return (
    <Card className="qs-academy-pattern-card" size="small">
      <div className="qs-academy-pattern-visual">
        <CandleSvg candles={pattern.candles} label={`${pattern.name} schematic candle diagram`} compact />
      </div>
      <Title level={5}>{pattern.name}</Title>
      <Paragraph><Text strong>Shape: </Text>{pattern.definition}</Paragraph>
      <Paragraph><Text strong>Common reading: </Text>{pattern.reading}</Paragraph>
      <Paragraph><Text strong>Hypothetical: </Text>{pattern.example.replace(/^Hypothetical:\s*/i, '')}</Paragraph>
      <Paragraph className="qs-academy-limitation"><Text strong>Limit: </Text>{pattern.limitation}</Paragraph>
    </Card>
  );
}

export default function TradingAcademyPage({ onNavigate, initialLesson = null }) {
  const { settings, updateSetting } = useSettings();
  const language = settings.language === 'hi' ? 'hi' : 'en';
  const labels = EDUCATION_LABELS[language];
  const [level, setLevel] = useState('beginner');
  const [quizAnswer, setQuizAnswer] = useState(null);
  const [activeId, setActiveId] = useState(ACADEMY_MODULES[0].id);
  const [completedIds, setCompletedIds] = useState(readProgress);
  const [selectedCandleId, setSelectedCandleId] = useState(CANDLE_DEMOS[0].id);
  const [glossarySearch, setGlossarySearch] = useState('');
  const activeIndex = ACADEMY_MODULES.findIndex((module) => module.id === activeId);
  const activeModule = ACADEMY_MODULES[activeIndex] || ACADEMY_MODULES[0];
  const selectedCandle = CANDLE_DEMOS.find((item) => item.id === selectedCandleId) || CANDLE_DEMOS[0];
  const visibleModules = level === 'beginner'
    ? ACADEMY_MODULES.filter((module) => Number(module.number) <= 6)
    : ACADEMY_MODULES;

  useEffect(() => {
    if (initialLesson && ACADEMY_MODULES.some((module) => module.id === initialLesson)) {
      setActiveId(initialLesson);
    }
  }, [initialLesson]);

  useEffect(() => {
    setQuizAnswer(null);
  }, [activeId]);

  useEffect(() => {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(completedIds));
  }, [completedIds]);

  const filteredGlossary = useMemo(() => {
    const query = glossarySearch.trim().toLowerCase();
    return TRADING_GLOSSARY.filter(([term, definition]) => (
      !query || term.toLowerCase().includes(query) || definition.toLowerCase().includes(query)
    ));
  }, [glossarySearch]);

  const markModuleComplete = () => {
    setCompletedIds((current) => (
      current.includes(activeModule.id)
        ? current.filter((id) => id !== activeModule.id)
        : [...current, activeModule.id]
    ));
  };

  const navigateModule = (offset) => {
    const target = ACADEMY_MODULES[activeIndex + offset];
    if (target) {
      setActiveId(target.id);
      document.querySelector('.qs-education-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="qs-content fade-in qs-education-page qs-academy-page">
      <header className="qs-education-hero">
        <div>
          <Text className="qs-education-eyebrow">QUANTSENTINEL LEARNING PATH</Text>
          <Title level={2}>{labels.academy}</Title>
          <Paragraph>
            {language === 'hi'
              ? 'बाजार की मूल बातें से लेकर सिमुलेटेड अभ्यास तक 12 शिक्षाप्रद मॉड्यूल। सभी कैंडल चित्र काल्पनिक हैं, असली बाजार डेटा नहीं।'
              : 'Twelve beginner-friendly chapters, from market basics to simulated practice. Work through one chapter at a time; all candle drawings are schematic, not market data.'}
          </Paragraph>
        </div>
        <Space>
          <Segmented
            aria-label={labels.level}
            value={language}
            onChange={(value) => updateSetting('language', value)}
            options={[{ label: labels.english, value: 'en' }, { label: labels.hindi, value: 'hi' }]}
          />
        </Space>
      </header>

      <Alert
        className="qs-education-alert"
        type="info"
        showIcon
        message="Learn concepts, not trade instructions"
        description="The material is educational and does not provide personalised investment advice. Every market example and diagram on this page is hypothetical."
      />

      <Card className="qs-academy-progress-card">
        <div className="qs-academy-progress-heading">
          <div>
            <Text className="qs-education-eyebrow">{labels.progress}</Text>
            <Title level={4}>{completedIds.length} / {ACADEMY_MODULES.length} {labels.completed}</Title>
            <Text type="secondary">{labels.localProgress}</Text>
          </div>
          <Space direction="vertical" align="end">
            <Segmented
              value={level}
              onChange={setLevel}
              options={[
                { label: labels.beginner, value: 'beginner' },
                { label: labels.intermediate, value: 'intermediate' },
              ]}
            />
            <Progress
              type="circle"
              percent={Math.round((completedIds.length / ACADEMY_MODULES.length) * 100)}
              size={76}
              strokeColor="#13c2c2"
              format={(percent) => `${percent}%`}
            />
          </Space>
        </div>
        <div className="qs-academy-module-grid">
          {visibleModules.map((module, index) => {
            const isComplete = completedIds.includes(module.id);
            return (
              <button
                type="button"
                key={module.id}
                className={`qs-academy-module-link${module.id === activeModule.id ? ' is-active' : ''}${isComplete ? ' is-complete' : ''}`}
                onClick={() => setActiveId(module.id)}
                aria-current={module.id === activeModule.id ? 'step' : undefined}
              >
                <span className="qs-academy-module-index">
                  {isComplete ? <CheckCircleFilled /> : module.number}
                </span>
                <span className="qs-academy-module-label">{language === 'hi' && module.titleHi ? module.titleHi : module.title}</span>
                <span className="qs-academy-module-state">
                  {isComplete
                    ? (language === 'hi' ? 'पूरा' : 'Done')
                    : `${language === 'hi' ? 'मॉड्यूल' : 'Module'} ${index + 1}`}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="qs-academy-active-module">
        <div className="qs-academy-active-heading">
          <div>
            <Text className="qs-education-eyebrow">
              {language === 'hi' ? 'मॉड्यूल' : 'MODULE'} {activeModule.number} / 12
            </Text>
            <Title level={3}>{language === 'hi' && activeModule.titleHi ? activeModule.titleHi : activeModule.title}</Title>
            <Paragraph type="secondary">{language === 'hi' && activeModule.summaryHi ? activeModule.summaryHi : activeModule.summary}</Paragraph>
          </div>
          {completedIds.includes(activeModule.id) && <Tag color="success" icon={<CheckOutlined />}>Completed</Tag>}
        </div>

        {activeModule.id === 'candlesticks' && (
          <section className="qs-academy-interactive-demo">
            <div className="qs-education-section-heading">
              <div>
                <Title level={4}>Explore one schematic candle</Title>
                <Text type="secondary">The diagram uses no prices and is not connected to a market feed.</Text>
              </div>
            </div>
            <div className="qs-academy-candle-demo">
              <div className="qs-academy-candle-options" role="group" aria-label="Select a schematic candle">
                {CANDLE_DEMOS.map((candle) => (
                  <Button
                    key={candle.id}
                    size="small"
                    type={candle.id === selectedCandleId ? 'primary' : 'default'}
                    onClick={() => setSelectedCandleId(candle.id)}
                  >
                    {candle.label}
                  </Button>
                ))}
              </div>
              <div className="qs-academy-candle-stage">
                <CandleSvg candles={[selectedCandle]} label={`${selectedCandle.label}, schematic only`} />
                <Text strong>{selectedCandle.label}</Text>
                <Text type="secondary">{selectedCandle.note}</Text>
              </div>
            </div>
            <Tag color="gold">Schematic diagram — no market price data</Tag>
          </section>
        )}

        {activeModule.id === 'patterns' && (
          <section className="qs-academy-interactive-demo">
            <div className="qs-education-section-heading">
              <div>
                <Title level={4}>Common candle-pattern names</Title>
                <Text type="secondary">Patterns describe shapes and common interpretations—not reliable predictions.</Text>
              </div>
            </div>
            <Row gutter={[12, 12]}>
              {CANDLE_PATTERNS.map((pattern) => (
                <Col xs={24} sm={12} xl={8} key={pattern.name}>
                  <PatternCard pattern={pattern} />
                </Col>
              ))}
            </Row>
            <Tag color="gold">Every diagram is a hypothetical schematic, not a historical or live chart.</Tag>
          </section>
        )}

        {activeModule.id === 'indicators' && (
          <section className="qs-academy-interactive-demo">
            <div className="qs-education-section-heading">
              <div>
                <Title level={4}>Indicator reference</Title>
                <Text type="secondary">What each calculation measures, how it is commonly read, and its limits.</Text>
              </div>
            </div>
            <Row gutter={[12, 12]}>
              {INDICATOR_LESSONS.map((indicator) => (
                <Col xs={24} md={12} xl={8} key={indicator.name}>
                  <Card className="qs-academy-reference-card" size="small">
                    <Title level={5}>{indicator.name}</Title>
                    <Paragraph><Text strong>Measures: </Text>{indicator.measures}</Paragraph>
                    <Paragraph><Text strong>Why it is used: </Text>{indicator.why}</Paragraph>
                    <Paragraph><Text strong>Common reading: </Text>{indicator.reading}</Paragraph>
                    <Paragraph><Text strong>Hypothetical: </Text>{indicator.example}</Paragraph>
                    <Paragraph className="qs-academy-limitation"><Text strong>Limit: </Text>{indicator.limitation}</Paragraph>
                  </Card>
                </Col>
              ))}
            </Row>
          </section>
        )}

        {(activeModule.id === 'glossary' || activeModule.id === 'charts') && (
          <section className="qs-academy-interactive-demo">
            <div className="qs-education-section-heading">
              <div>
                <Title level={4}>Trading glossary</Title>
                <Text type="secondary">Search plain-language definitions.</Text>
              </div>
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="Search a term"
                value={glossarySearch}
                onChange={(event) => setGlossarySearch(event.target.value)}
                aria-label="Search trading glossary"
              />
            </div>
            {filteredGlossary.length > 0 ? (
              <div className="qs-academy-glossary">
                {filteredGlossary.map(([term, definition]) => (
                  <div key={term} className="qs-academy-glossary-item">
                    <Text strong>{term}</Text>
                    <Text type="secondary">{definition}</Text>
                  </div>
                ))}
              </div>
            ) : <Text type="secondary">No glossary terms match that search.</Text>}
          </section>
        )}

        <Collapse
          className="qs-academy-lessons"
          accordion
          items={activeModule.lessons.map((lesson, index) => {
            const hiCopy = language === 'hi' ? LESSON_COPY_HI[lesson.title] : null;
            return {
              key: `${activeModule.id}-${index}`,
              label: hiCopy?.title || lesson.title,
              children: (
                <div className="qs-academy-lesson">
                  <Paragraph>{hiCopy?.body || lesson.body}</Paragraph>
                  {lesson.example && (
                    <Alert
                      type="info"
                      showIcon
                      message={language === 'hi'
                        ? 'काल्पनिक उदाहरण — यह वास्तविक बाजार डेटा नहीं है।'
                        : lesson.example}
                    />
                  )}
                </div>
              ),
            };
          })}
        />

        {ACADEMY_QUIZZES[activeModule.id] && (
          <Card size="small" className="qs-academy-quiz">
            <Title level={5}>{labels.quiz}</Title>
            {(() => {
              const quiz = ACADEMY_QUIZZES[activeModule.id];
              const question = language === 'hi' ? quiz.questionHi : quiz.question;
              const options = language === 'hi' ? quiz.optionsHi : quiz.options;
              const explanation = language === 'hi' ? quiz.explanationHi : quiz.explanation;
              return (
                <>
                  <Paragraph strong>{question}</Paragraph>
                  <Radio.Group
                    value={quizAnswer}
                    onChange={(event) => setQuizAnswer(event.target.value)}
                  >
                    <Space direction="vertical">
                      {options.map((option, index) => (
                        <Radio key={option} value={index}>{option}</Radio>
                      ))}
                    </Space>
                  </Radio.Group>
                  {quizAnswer !== null && (
                    <Alert
                      style={{ marginTop: 12 }}
                      type={quizAnswer === quiz.correct ? 'success' : 'warning'}
                      showIcon
                      message={quizAnswer === quiz.correct ? labels.correct : labels.tryAgain}
                      description={`${labels.explanation}: ${explanation}`}
                    />
                  )}
                </>
              );
            })()}
          </Card>
        )}

        <div className="qs-academy-module-footer">
          <Button
            icon={<ArrowLeftOutlined />}
            disabled={activeIndex === 0}
            onClick={() => navigateModule(-1)}
          >
            {labels.previous}
          </Button>
          <Button
            type={completedIds.includes(activeModule.id) ? 'default' : 'primary'}
            icon={completedIds.includes(activeModule.id) ? <CheckOutlined /> : <CheckCircleFilled />}
            onClick={markModuleComplete}
          >
            {completedIds.includes(activeModule.id) ? labels.markIncomplete : labels.markComplete}
          </Button>
          <Button
            type="primary"
            ghost
            icon={<ArrowRightOutlined />}
            disabled={activeIndex === ACADEMY_MODULES.length - 1}
            onClick={() => navigateModule(1)}
          >
            {labels.next}
          </Button>
        </div>
      </Card>

      <Alert
        className="qs-education-alert qs-academy-disclaimer"
        type="warning"
        showIcon
        message="Market risk remains"
        description="Learning the terminology does not remove the possibility of loss. Do not treat hypothetical examples or paper-trading results as a recommendation or expected return."
        action={<Button size="small" onClick={() => onNavigate?.('paper')}>Open simulation</Button>}
      />
    </div>
  );
}
