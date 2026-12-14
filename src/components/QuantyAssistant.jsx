import React, { useState, useRef, useEffect } from 'react';
import { Alert, Button, Card, Input, message as notification, Popconfirm, Space, Spin, Tooltip, Typography } from 'antd';
import {
  AudioOutlined,
  BookOutlined,
  CopyOutlined,
  DeleteOutlined,
  DislikeOutlined,
  LikeOutlined,
  MenuOutlined,
  MessageOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { useSettings } from '../context/SettingsContext';
import { API_URL } from '../services/config';
import QuantyChatSidebar from './QuantyChatSidebar';
import QuantyMarkdown from './QuantyMarkdown';
import QuantyVoiceMode from './QuantyVoiceMode';
import './quanty-assistant-page.css';


const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRec = !!SpeechRecognitionAPI;
const hasSpeechSyn = !!window.speechSynthesis;
const CHAT_STORAGE_KEY = 'quantsentinel-quanty-chats-v1';
const LEGACY_CHAT_STORAGE_KEY = 'quantsentinel-quanty-chat-v1';
const { Title, Text, Paragraph } = Typography;
const HINDI_VOICE_UNAVAILABLE_MESSAGE = 'Hindi voice is not installed on this device. Please add a Hindi voice in your system settings, or use Hinglish.';
const MAX_SPEECH_CHUNK_LENGTH = 220;

const EMPTY_CHAT_GREETING = 'Hi, I’m Quanty. I can explain general market and investing concepts, describe information shown in QuantSentinel-AI, and help you navigate the app. I can make mistakes and cannot give personalised financial advice or tell you what to buy or sell.';

const NAV_COMMANDS = [
  { triggers: ['dashboard', 'home'], key: 'dashboard', label: 'Dashboard' },
  { triggers: ['global', 'global markets'], key: 'global', label: 'Global Markets' },
  { triggers: ['market', 'markets'], key: 'markets', label: 'Markets' },
  { triggers: ['portfolio'], key: 'portfolio', label: 'Portfolio' },
  { triggers: ['paper', 'practice trading'], key: 'paper', label: 'Practice Trading' },
  { triggers: ['ai signal', 'ai signals', 'signals'], key: 'ai-signals', label: 'AI Signals' },
  { triggers: ['backtest'], key: 'backtest', label: 'Backtest V2' },
  { triggers: ['prediction', 'lstm'], key: 'prediction', label: 'AI Prediction' },
  { triggers: ['consensus', 'langgraph'], key: 'consensus', label: 'Consensus' },
  { triggers: ['signal review', 'review', 'feedback'], key: 'review', label: 'Signal Review' },
  { triggers: ['analytics', 'analysis'], key: 'analytics', label: 'Analytics' },
  { triggers: ['risk', 'risk manager'], key: 'risk', label: 'Risk Manager' },
  { triggers: ['screener', 'stock screener'], key: 'screener', label: 'Stock Screener' },
  { triggers: ['alerts', 'alert'], key: 'alerts', label: 'Alerts' },
  { triggers: ['academy', 'trading academy'], key: 'trading-academy', label: 'Trading Academy' },
  { triggers: ['quanty', 'assistant'], key: 'assistant', label: 'Quanty' },
  { triggers: ['guide'], key: 'guide', label: 'Guide' },
  { triggers: ['caution'], key: 'caution', label: 'Caution' },
  { triggers: ['progress', 'tracker', 'roadmap'], key: 'progress', label: 'Project Progress' },
  { triggers: ['profile'], key: 'profile', label: 'My profile' },
  { triggers: ['settings', 'setting'], key: 'settings', label: 'Settings' },
];

const EDUCATION_LESSONS = [
  { triggers: ['candlestick', 'candle', 'candle chart'], lesson: 'candlesticks', label: 'Candlestick Charts' },
  { triggers: ['pattern', 'doji', 'hammer', 'engulfing'], lesson: 'patterns', label: 'Candlestick Patterns' },
  { triggers: ['rsi', 'macd', 'bollinger', 'technical indicator', 'indicator'], lesson: 'indicators', label: 'Technical Indicators' },
  { triggers: ['fundamental', 'financial statement', 'eps', 'p/e', 'roe'], lesson: 'fundamental-analysis', label: 'Fundamental Analysis' },
  { triggers: ['paper trading', 'practice trading', 'virtual trading'], lesson: 'paper-trading', label: 'Paper Trading' },
  { triggers: ['risk management', 'position size', 'diversification', 'drawdown'], lesson: 'risk', label: 'Risk Management' },
  { triggers: ['stock market basics', 'what is a share', 'nse', 'bse', 'ipo'], lesson: 'market-basics', label: 'Stock Market Fundamentals' },
];

function createId(prefix) {
  const randomId = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${randomId || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
}

function toIsoTimestamp(value, fallback) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function normalizeMessages(source) {
  if (!Array.isArray(source)) return [];
  const fallbackBase = Date.now();
  return source
    .filter((message) => message
      && message.id !== 'quanty-greeting'
      && ['user', 'assistant'].includes(message.role)
      && typeof message.content === 'string')
    .map((message, index) => ({
      id: message.id ?? createId('message'),
      role: message.role,
      content: message.content,
      createdAt: toIsoTimestamp(message.createdAt, new Date(fallbackBase + index).toISOString()),
      ...(Array.isArray(message.ragSources) ? { ragSources: message.ragSources } : {}),
      ...(typeof message.ragAvailable === 'boolean' ? { ragAvailable: message.ragAvailable } : {}),
      ...(message.feedback === 'up' || message.feedback === 'down' ? { feedback: message.feedback } : {}),
      ...(message.localCommand ? { localCommand: true } : {}),
    }));
}

function titleFromMessages(messages) {
  const firstUserMessage = messages.find((message) => message.role === 'user');
  if (!firstUserMessage) return 'New chat';
  const title = firstUserMessage.content.replace(/\s+/g, ' ').trim();
  const characters = Array.from(title);
  return characters.length > 30 ? `${characters.slice(0, 29).join('').trimEnd()}…` : title || 'New chat';
}

function createChat(messages = [], now = new Date().toISOString()) {
  const savedMessages = normalizeMessages(messages);
  const stamps = savedMessages.map((message) => Date.parse(message.createdAt)).filter(Number.isFinite);
  return {
    id: createId('chat'),
    title: titleFromMessages(savedMessages),
    createdAt: stamps.length ? new Date(Math.min(...stamps)).toISOString() : now,
    updatedAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : now,
    messages: savedMessages,
  };
}

function sortChats(chats) {
  return [...chats].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
}

function emptyChatStore() {
  const chat = createChat();
  return { chats: [chat], activeChatId: chat.id, serverHistoryChatId: null };
}

function readChatStore() {
  let savedChats;
  let savedLegacyChat;
  try {
    savedChats = window.localStorage.getItem(CHAT_STORAGE_KEY);
    savedLegacyChat = window.localStorage.getItem(LEGACY_CHAT_STORAGE_KEY);
  } catch {
    return {
      store: emptyChatStore(),
      source: 'unavailable',
      needsServerHistory: true,
      canSave: false,
      migrateLegacy: false,
      error: 'Browser chat storage is unavailable; this session may not persist.',
    };
  }

  if (savedChats) {
    try {
      const parsed = JSON.parse(savedChats);
      if (parsed?.version !== 1 || !Array.isArray(parsed.chats)
        || parsed.chats.some((chat) => !chat || typeof chat !== 'object' || typeof chat.id !== 'string'
          || !Array.isArray(chat.messages)
          || chat.messages.some((message) => !message || !['user', 'assistant'].includes(message.role)
            || typeof message.content !== 'string'))) {
        throw new Error('Invalid saved chat format.');
      }

      const chats = parsed.chats.map((chat) => {
        const messages = normalizeMessages(chat.messages);
        const now = new Date().toISOString();
        return {
          id: chat.id,
          title: messages.some((message) => message.role === 'user')
            ? titleFromMessages(messages)
            : typeof chat.title === 'string' && chat.title.trim() ? chat.title : 'New chat',
          createdAt: toIsoTimestamp(chat.createdAt, now),
          updatedAt: toIsoTimestamp(chat.updatedAt, now),
          messages,
        };
      });
      if (!chats.length) chats.push(createChat());
      const orderedChats = sortChats(chats);
      const activeChatId = orderedChats.some((chat) => chat.id === parsed.activeChatId)
        ? parsed.activeChatId
        : orderedChats[0].id;

      return {
        store: {
          chats: orderedChats,
          activeChatId,
          serverHistoryChatId: orderedChats.some((chat) => chat.id === parsed.serverHistoryChatId)
            ? parsed.serverHistoryChatId
            : null,
        },
        source: 'current',
        needsServerHistory: false,
        canSave: true,
        migrateLegacy: false,
        error: '',
      };
    } catch {
      return {
        store: emptyChatStore(),
        source: 'corrupt',
        needsServerHistory: true,
        canSave: false,
        migrateLegacy: false,
        error: 'Saved chats could not be read. The original browser data has been retained.',
      };
    }
  }

  if (savedLegacyChat) {
    try {
      const parsed = JSON.parse(savedLegacyChat);
      if (parsed?.version !== 1 || !Array.isArray(parsed.messages)) throw new Error('Invalid previous chat format.');
      const chat = createChat(normalizeMessages(parsed.messages));
      return {
        store: {
          chats: [chat],
          activeChatId: chat.id,
          serverHistoryChatId: chat.messages.length ? chat.id : null,
        },
        source: 'legacy',
        needsServerHistory: false,
        canSave: true,
        migrateLegacy: true,
        error: '',
      };
    } catch {
      return {
        store: emptyChatStore(),
        source: 'legacy-corrupt',
        needsServerHistory: true,
        canSave: true,
        migrateLegacy: false,
        error: 'A previous chat could not be read. Its original browser data has been retained.',
      };
    }
  }

  return {
    store: emptyChatStore(),
    source: 'none',
    needsServerHistory: true,
    canSave: true,
    migrateLegacy: false,
    error: '',
  };
}

function writeChatStore(store) {
  window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify({
    version: 1,
    activeChatId: store.activeChatId,
    serverHistoryChatId: store.serverHistoryChatId,
    chats: sortChats(store.chats),
  }));
}

function mergeMessages(existingMessages, incomingMessages) {
  const messages = [...existingMessages];
  for (const message of incomingMessages) {
    if (!messages.some((existing) => existing.role === message.role && existing.content === message.content)) {
      messages.push(message);
    }
  }
  return messages.sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
}

function matchEducationCommand(text) {
  const lower = text.toLowerCase();
  if (!/^(open|go to|navigate to|show me|take me to|learn)\b/.test(lower)) return null;
  return EDUCATION_LESSONS.find((lesson) => lesson.triggers.some((trigger) => lower.includes(trigger))) || null;
}

function matchNavCommand(text) {
  const lower = text.toLowerCase();
  if (!/^(open|go to|navigate to|show me|take me to)\b/.test(lower)) return null;
  for (const cmd of NAV_COMMANDS) {
    if (cmd.triggers.some(t => lower.includes(t))) return cmd;
  }
  return null;
}

function cleanForSpeech(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1 ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, ' ')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    .replace(/\|/g, ', ')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/(?:,\s*)+/g, ', ')
    .replace(/^\s*,+|,+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSpeechLanguage(text, configuredLanguage) {
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return configuredLanguage?.toLowerCase().startsWith('en')
    ? configuredLanguage
    : 'en-IN';
}

function waitForSpeechVoices(synthesis) {
  const voices = synthesis.getVoices();
  if (voices.length > 0) return Promise.resolve(voices);

  return new Promise((resolve) => {
    let timeoutId;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeoutId);
      synthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      resolve(synthesis.getVoices());
    };
    const handleVoicesChanged = () => {
      if (synthesis.getVoices().length > 0) finish();
    };

    synthesis.addEventListener('voiceschanged', handleVoicesChanged);
    timeoutId = window.setTimeout(finish, 1500);
  });
}

function selectSpeechVoice(voices, language, selectedVoiceURI) {
  const languagePrefix = language.split('-')[0].toLowerCase();
  const matchingVoices = voices.filter((voice) => voice.lang?.toLowerCase().startsWith(languagePrefix));
  const selectedVoice = matchingVoices.find((voice) => voice.voiceURI === selectedVoiceURI);

  return selectedVoice
    || matchingVoices.find((voice) => (
      !voice.localService || /natural|online|google/i.test(voice.name)
    ))
    || matchingVoices[0]
    || null;
}

function splitSpeechText(text, maxLength = MAX_SPEECH_CHUNK_LENGTH) {
  const sentences = text.match(/[^.!?।]+[.!?।]?/g) || [text];
  const chunks = [];
  let currentChunk = '';

  sentences.forEach((sentence) => {
    let sentenceChunk = '';
    sentence.trim().split(/\s+/).forEach((word) => {
      if (sentenceChunk && sentenceChunk.length + word.length + 1 > maxLength) {
        if (currentChunk) chunks.push(currentChunk);
        currentChunk = sentenceChunk;
        sentenceChunk = word;
        return;
      }
      sentenceChunk = sentenceChunk ? `${sentenceChunk} ${word}` : word;
    });

    if (!sentenceChunk) return;
    if (currentChunk && currentChunk.length + sentenceChunk.length + 1 > maxLength) {
      chunks.push(currentChunk);
      currentChunk = sentenceChunk;
    } else {
      currentChunk = currentChunk ? `${currentChunk} ${sentenceChunk}` : sentenceChunk;
    }
  });

  if (currentChunk) chunks.push(currentChunk);
  return chunks;
}

export default function QuantyAssistant({ onNavigate }) {
  const [isThinking, setIsThinking] = useState(false);
  const { settings } = useSettings();
  const [chatData] = useState(readChatStore);
  const [chatStore, setChatStore] = useState(chatData.store);
  const activeChatId = chatStore.activeChatId;
  const activeChat = chatStore.chats.find((chat) => chat.id === activeChatId) || null;
  const messages = activeChat?.messages || [];
  const [text, setText] = useState('');
  const [historyLoading, setHistoryLoading] = useState(chatData.needsServerHistory);
  const [historyError, setHistoryError] = useState('');
  const [chatError, setChatError] = useState('');
  const [retryRequest, setRetryRequest] = useState(null);
  const [localStorageError, setLocalStorageError] = useState(chatData.error);
  const [canSaveChatStore, setCanSaveChatStore] = useState(chatData.canSave);
  const [historyReload, setHistoryReload] = useState(0);
  const [isClearing, setIsClearing] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [chatListOpen, setChatListOpen] = useState(() => window.innerWidth > 767);
  const [typingTarget, setTypingTarget] = useState(null);
  const [visibleCharacters, setVisibleCharacters] = useState(0);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const recognizerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const continueVoiceRef = useRef(false);
  const isListeningRef = useRef(false);
  const speakIdRef = useRef(0);
  const voiceModeRef = useRef(false);
  const chatStoreRef = useRef(chatStore);
  const migrateLegacyRef = useRef(chatData.migrateLegacy);
  const serverHistoryLoadedRef = useRef(false);

  useEffect(() => {
    chatStoreRef.current = chatStore;
  }, [chatStore]);

  useEffect(() => {
    if (!settings.assistantEnabled) {
      setHistoryLoading(false);
      return undefined;
    }
    if (!chatData.needsServerHistory && historyReload === 0) return undefined;
    if (historyReload === 0 && serverHistoryLoadedRef.current) return undefined;

    let active = true;
    setHistoryLoading(true);
    setHistoryError('');
    fetch(`${API_URL}/api/assistant/history`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load Quanty chat history.');
        return data;
      })
      .then((data) => {
        if (!active) return;
        serverHistoryLoadedRef.current = true;
        const storedMessages = normalizeMessages(data.messages);
        if (historyReload === 0) {
          const serverChat = createChat(storedMessages);
          setChatStore((previous) => ({
            ...previous,
            chats: [serverChat],
            activeChatId: serverChat.id,
            serverHistoryChatId: storedMessages.length ? serverChat.id : null,
          }));
        } else {
          const serverChatId = chatStoreRef.current.serverHistoryChatId;
          if (serverChatId) {
            setChatStore((previous) => {
              const existing = previous.chats.find((chat) => chat.id === serverChatId);
              if (!existing) return previous;
              const mergedMessages = mergeMessages(existing.messages, storedMessages);
              return {
                ...previous,
                chats: sortChats(previous.chats.map((chat) => chat.id === serverChatId
                  ? {
                    ...chat,
                    title: titleFromMessages(mergedMessages),
                    updatedAt: new Date().toISOString(),
                    messages: mergedMessages,
                  }
                  : chat)),
              };
            });
          } else if (storedMessages.length) {
            const serverChat = createChat(storedMessages);
            setChatStore((previous) => ({
              ...previous,
              chats: sortChats([...previous.chats, serverChat]),
              serverHistoryChatId: serverChat.id,
            }));
          }
        }
      })
      .catch((error) => {
        if (!active) return;
        serverHistoryLoadedRef.current = true;
        console.error('Quanty history error:', error);
        setHistoryError(error.message || 'Could not load Quanty chat history.');
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => { active = false; };
  }, [settings.assistantEnabled, historyReload, chatData.needsServerHistory]);

  useEffect(() => {
    if (historyLoading || !settings.assistantEnabled || !canSaveChatStore) return;
    try {
      writeChatStore(chatStore);
      if (migrateLegacyRef.current) {
        window.localStorage.removeItem(LEGACY_CHAT_STORAGE_KEY);
        migrateLegacyRef.current = false;
      }
      setLocalStorageError('');
    } catch (error) {
      console.error('Quanty local history save error:', error);
      setLocalStorageError('Chat history could not be saved in this browser.');
    }
  }, [chatStore, historyLoading, settings.assistantEnabled, canSaveChatStore]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({
      behavior: typingTarget ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, isThinking, visibleCharacters, typingTarget]);

  useEffect(() => {
    if (!typingTarget) return undefined;
    const characterCount = typingTarget.content.length;
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const finishTyping = () => {
      setVisibleCharacters(characterCount);
      setTypingTarget(null);
    };

    if (motionPreference?.matches || characterCount === 0) {
      finishTyping();
      return undefined;
    }

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const nextCount = Math.min(characterCount, Math.floor(((Date.now() - startedAt) * 25) / 1000));
      setVisibleCharacters(nextCount);
      if (nextCount >= characterCount) {
        window.clearInterval(timer);
        setTypingTarget(null);
      }
    }, 80);
    const handleMotionChange = (event) => {
      if (event.matches) finishTyping();
    };
    motionPreference?.addEventListener?.('change', handleMotionChange);

    return () => {
      window.clearInterval(timer);
      motionPreference?.removeEventListener?.('change', handleMotionChange);
    };
  }, [typingTarget]);

  useEffect(() => () => {
    continueVoiceRef.current = false;
    speakIdRef.current += 1;
    recognizerRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const speak = async (msg, onEnd) => {
    if ((!settings.spokenResponseEnabled && !voiceModeRef.current) || !hasSpeechSyn) return;
    const myId = ++speakIdRef.current;
    const reportSpeechFailure = (error) => {
      if (myId !== speakIdRef.current) return;
      setSpeaking(false);
      console.error('Quanty speech synthesis error:', error);
      notification.info('Quanty could not play the spoken reply. Check your device’s speech settings and try again.');
      onEnd?.();
    };

    try {
      const synthesis = window.speechSynthesis;
      synthesis.cancel();
      setSpeaking(false);

      const speechText = cleanForSpeech(msg);
      if (!speechText) {
        onEnd?.();
        return;
      }

      const language = getSpeechLanguage(speechText, settings.selectedVoiceLang);
      const voices = await waitForSpeechVoices(synthesis);
      if (myId !== speakIdRef.current) return;

      const voice = selectSpeechVoice(voices, language, settings.selectedVoiceURI);
      if (import.meta.env.DEV) {
        console.info('[Quanty voice] Available voices:', voices.map(({ name, lang, localService }) => ({
          name,
          lang,
          localService,
        })));
        console.info('[Quanty voice] Selected voice:', voice
          ? { name: voice.name, lang: voice.lang, localService: voice.localService }
          : 'none');
      }

      if (language.startsWith('hi') && !voice) {
        notification.info(HINDI_VOICE_UNAVAILABLE_MESSAGE);
        onEnd?.();
        return;
      }

      const chunks = splitSpeechText(speechText);
      let nextChunkIndex = 0;
      const speakNextChunk = () => {
        if (myId !== speakIdRef.current) return;
        if (nextChunkIndex >= chunks.length) {
          setSpeaking(false);
          onEnd?.();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[nextChunkIndex]);
        nextChunkIndex += 1;
        utterance.lang = language;
        if (voice) utterance.voice = voice;
        utterance.onstart = () => {
          if (myId === speakIdRef.current) setSpeaking(true);
        };
        utterance.onend = speakNextChunk;
        utterance.onerror = (event) => reportSpeechFailure(event.error);
        try {
          synthesis.speak(utterance);
        } catch (error) {
          reportSpeechFailure(error);
        }
      };

      speakNextChunk();
    } catch (error) {
      reportSpeechFailure(error);
    }
  };

  const afterSpeak = () => {
    if (continueVoiceRef.current) beginListening();
  };

  const updateChatMessages = (chatId, updater, attachToServerHistory = false) => {
    setChatStore((previous) => {
      const currentChat = previous.chats.find((chat) => chat.id === chatId);
      if (!currentChat) return previous;
      const nextMessages = typeof updater === 'function' ? updater(currentChat.messages) : updater;
      const generatedTitle = titleFromMessages(nextMessages);
      const updatedChat = {
        ...currentChat,
        title: generatedTitle === 'New chat' ? currentChat.title : generatedTitle,
        updatedAt: new Date().toISOString(),
        messages: nextMessages,
      };
      return {
        ...previous,
        serverHistoryChatId: attachToServerHistory ? chatId : previous.serverHistoryChatId,
        chats: sortChats(previous.chats.map((chat) => chat.id === chatId ? updatedChat : chat)),
      };
    });
  };

  const requestChatReply = async (raw, replaceMessageId = null, chatId = chatStore.activeChatId) => {
    setIsThinking(true);
    setChatError('');
    setRetryRequest(null);

    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: raw })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'AI request failed.');
      }

      const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';
      if (!reply || reply === 'I could not generate a response.') {
        throw new Error('Quanty returned an empty reply. Please retry.');
      }
      const messageId = replaceMessageId ?? createId('message');
      const assistantMessage = {
        id: messageId,
        role: 'assistant',
        content: reply,
        createdAt: new Date().toISOString(),
        ragSources: Array.isArray(data.ragSources) ? data.ragSources : [],
        ragAvailable: data.ragAvailable,
      };

      updateChatMessages(chatId, (previous) => (
        replaceMessageId
          ? previous.map((item) => item.id === replaceMessageId ? assistantMessage : item)
          : [...previous, assistantMessage]
      ), true);
      setVisibleCharacters(0);
      setTypingTarget({ chatId, messageId, content: reply });
      setRetryRequest(null);

      speak(reply, afterSpeak);
    } catch (error) {
      console.error('Quanty chat error:', error);
      setChatError(error instanceof Error && error.message
        ? error.message
        : 'Quanty could not get a reply. Please try again.');
      setRetryRequest({ raw, replaceMessageId, chatId });
    } finally {
      setIsThinking(false);
    }
  };

  const handleSend = async (inputText, fromVoice = false) => {
    const raw = (inputText ?? text).trim();

    if (!settings.assistantEnabled || historyLoading || !raw || isThinking) return;
    if (!fromVoice) continueVoiceRef.current = false;

    const chatId = chatStore.activeChatId;
    if (typingTarget) {
      setVisibleCharacters(typingTarget.content.length);
      setTypingTarget(null);
    }

    const matched = matchNavCommand(raw);
    const educationMatched = matchEducationCommand(raw);
    updateChatMessages(chatId, (previous) => [
      ...previous,
      { id: createId('message'), role: 'user', content: raw, createdAt: new Date().toISOString() }
    ], !matched && !educationMatched);
    setText('');

    if (matched || educationMatched) {
      const target = educationMatched
        ? { key: 'trading-academy', label: educationMatched.label, lesson: educationMatched.lesson }
        : matched;
      const reply = `Opening ${target.label}…`;

      updateChatMessages(chatId, (previous) => [
        ...previous,
        { id: createId('message'), role: 'assistant', content: reply, createdAt: new Date().toISOString(), localCommand: true }
      ]);

      speak(reply, afterSpeak);
      if (voiceModeRef.current) {
        setTimeout(() => {
          closeVoiceMode();
          if (target.lesson) onNavigate?.(target.key, null, target.lesson);
          else onNavigate?.(target.key);
        }, 1800);
      } else {
        setTimeout(() => {
          if (target.lesson) onNavigate?.(target.key, null, target.lesson);
          else onNavigate?.(target.key);
        }, 500);
      }
      return;
    }

    await requestChatReply(raw, null, chatId);
  };

  const beginListening = () => {
    if (!hasSpeechRec || isListeningRef.current) return;
    const rec = new SpeechRecognitionAPI();
    rec.lang = settings.selectedVoiceLang || 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      if (transcript) handleSend(transcript, true);
    };
    rec.onerror = () => { isListeningRef.current = false; setListening(false); };
    rec.onend = () => { isListeningRef.current = false; setListening(false); };
    recognizerRef.current = rec;
    try {
      rec.start();
      isListeningRef.current = true;
      setListening(true);
    } catch (err) {
      console.error('Mic start failed:', err);
    }
  };

  const startListening = () => {
    if (!hasSpeechRec) return;
    if (isListeningRef.current) {
      continueVoiceRef.current = false;
      recognizerRef.current?.stop();
      return;
    }
    speakIdRef.current += 1;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    continueVoiceRef.current = true;
    beginListening();
  };

  const stopSpeaking = () => {
    speakIdRef.current += 1;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const openVoiceMode = () => {
    voiceModeRef.current = true;
    setVoiceMode(true);
    startListening();
  };

  const closeVoiceMode = () => {
    voiceModeRef.current = false;
    continueVoiceRef.current = false;
    recognizerRef.current?.stop();
    stopSpeaking();
    setVoiceMode(false);
  };

  useEffect(() => {
    if (copiedMessageId === null) return undefined;
    const timeout = window.setTimeout(() => setCopiedMessageId(null), 1400);
    return () => window.clearTimeout(timeout);
  }, [copiedMessageId]);

  const startNewChat = () => {
    const newChat = createChat();
    setChatStore((previous) => ({
      ...previous,
      chats: sortChats([...previous.chats, newChat]),
      activeChatId: newChat.id,
    }));
    setTypingTarget(null);
    setVisibleCharacters(0);
    setHistoryError('');
    setChatError('');
    setRetryRequest(null);
    setCopiedMessageId(null);
    setChatListOpen(false);
  };

  const selectChat = (chatId) => {
    if (historyLoading || isThinking || isClearing) return;
    setChatStore((previous) => ({ ...previous, activeChatId: chatId }));
    setTypingTarget(null);
    setVisibleCharacters(0);
    setChatError('');
    setRetryRequest(null);
    setCopiedMessageId(null);
    setChatListOpen(false);
  };

  const deleteChat = (chatId) => {
    setChatStore((previous) => {
      const remainingChats = previous.chats.filter((chat) => chat.id !== chatId);
      if (!remainingChats.length) remainingChats.push(createChat());
      const orderedChats = sortChats(remainingChats);
      const activeChatWasDeleted = previous.activeChatId === chatId;
      return {
        ...previous,
        chats: orderedChats,
        activeChatId: activeChatWasDeleted ? orderedChats[0].id : previous.activeChatId,
        serverHistoryChatId: previous.serverHistoryChatId === chatId ? null : previous.serverHistoryChatId,
      };
    });
    setTypingTarget(null);
    setVisibleCharacters(0);
    setChatError('');
    setRetryRequest(null);
  };

  const copyResponse = async (item) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(item.content);
      setCopiedMessageId(item.id);
    } catch (error) {
      console.error('Quanty response copy error:', error);
      notification.error('Could not copy this response in the current browser.');
    }
  };

  const setResponseFeedback = (id, feedback) => {
    updateChatMessages(activeChatId, (previous) => previous.map((item) => (
      item.id === id
        ? { ...item, feedback: item.feedback === feedback ? undefined : feedback }
        : item
    )));
  };

  const regenerateResponse = async (item, messageIndex) => {
    const precedingUserMessage = messages
      .slice(0, messageIndex)
      .reverse()
      .find((message) => message.role === 'user');
    if (!precedingUserMessage || item.localCommand || isThinking || historyLoading) return;
    await requestChatReply(precedingUserMessage.content, item.id, activeChatId);
  };

  const clearHistory = async () => {
    setIsClearing(true);
    try {
      const response = await fetch(`${API_URL}/api/assistant/history`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not clear chat history.');
      setChatStore((previous) => ({ ...previous, serverHistoryChatId: null }));
      setChatError('');
      setRetryRequest(null);
      setCopiedMessageId(null);
      setHistoryError('');
      notification.success('Shared server history cleared. Saved browser chats were kept.');
    } catch (error) {
      console.error('Quanty history clear error:', error);
      setHistoryError(error.message || 'Could not clear chat history.');
    } finally {
      setIsClearing(false);
    }
  };

  const showFullReply = () => {
    if (!typingTarget) return;
    setVisibleCharacters(typingTarget.content.length);
    setTypingTarget(null);
  };

  return (
    <div className="qs-content fade-in qs-quanty-page">
      <header className="qs-quanty-page-heading">
        <div
          className={`qs-quanty-heading-mark${isThinking ? ' qs-quanty-heading-mark--thinking' : ''}`}
          aria-hidden="true"
        >
          Q
        </div>
        <div>
          <Text className="qs-education-eyebrow">AI LEARNING COMPANION</Text>
          <Title level={2}>{settings.assistantName}</Title>
          <Paragraph>Ask general questions about markets, investing concepts, and the information in this app.</Paragraph>
        </div>
        <Space className="qs-quanty-heading-actions" wrap>
          <Button icon={<BookOutlined />} onClick={() => onNavigate?.('trading-academy')}>Trading Academy</Button>
          <Button
            icon={<PlusOutlined />}
            onClick={startNewChat}
            disabled={historyLoading || isThinking || isClearing}
          >
            New chat
          </Button>
          <Popconfirm
            title="Clear shared chat history?"
            description="This clears the service's shared context. Saved chats in this browser will remain."
            okText="Clear chat"
            cancelText="Keep it"
            onConfirm={clearHistory}
          >
            <Button icon={<DeleteOutlined />} danger disabled={historyLoading || isThinking || isClearing}>
              Clear chat
            </Button>
          </Popconfirm>
          {hasSpeechRec && settings.assistantEnabled && (
            <Button icon={<AudioOutlined />} onClick={openVoiceMode}>Voice mode</Button>
          )}
        </Space>
      </header>

      <Alert
        className="qs-quanty-education-notice"
        type="info"
        showIcon
        message="For education and app navigation—not personalised financial advice"
        description="Quanty can explain general concepts and app features, but cannot tell you what to buy, sell, or invest in. AI responses can be inaccurate; verify important information independently."
      />

      {!settings.assistantEnabled ? (
        <Alert
          type="warning"
          showIcon
          message="Quanty is disabled in Settings"
          description="Enable the assistant in Settings to use chat and voice features."
          action={<Button size="small" onClick={() => onNavigate?.('settings')}>Open Settings</Button>}
        />
      ) : (
        <Card className="qs-quanty-chat-card">
          <div className="qs-quanty-chat-toolbar">
            <div className="qs-quanty-chat-toolbar-title">
              <Button
                className="qs-quanty-chat-list-toggle"
                icon={<MenuOutlined aria-hidden="true" />}
                aria-label={chatListOpen ? 'Hide saved chats' : 'Show saved chats'}
                aria-expanded={chatListOpen}
                onClick={() => setChatListOpen((open) => !open)}
                disabled={historyLoading || isThinking || isClearing}
              >
                Chats
              </Button>
              <div>
                <Text strong><MessageOutlined /> &nbsp;Conversation</Text>
                <Text type="secondary"> Saved in this browser. The service keeps one shared model history.</Text>
              </div>
            </div>
            <Button
              type="link"
              onClick={() => setHistoryReload((revision) => revision + 1)}
              disabled={historyLoading}
            >
              Refresh history
            </Button>
          </div>

          <div className={`qs-quanty-chat-layout${chatListOpen ? ' qs-quanty-chat-layout--list-open' : ''}`}>
            <QuantyChatSidebar
              chats={chatStore.chats}
              activeChatId={activeChatId}
              onNewChat={startNewChat}
              onSelectChat={selectChat}
              onDeleteChat={deleteChat}
              isOpen={chatListOpen}
              disabled={historyLoading || isThinking || isClearing}
            />
            <section className="qs-quanty-chat-main" aria-label="Chat conversation">
              {historyError && (
                <Alert
                  className="qs-quanty-history-error"
                  type="error"
                  showIcon
                  message="Chat history could not be loaded or updated"
                  description={historyError}
                />
              )}
              {chatError && (
                <Alert
                  className="qs-quanty-history-error"
                  type="error"
                  showIcon
                  message="Quanty could not reply"
                  description={chatError}
                  action={retryRequest && (
                    <Button
                      size="small"
                      onClick={() => requestChatReply(
                        retryRequest.raw,
                        retryRequest.replaceMessageId,
                        retryRequest.chatId
                      )}
                      disabled={isThinking}
                    >
                      Retry
                    </Button>
                  )}
                />
              )}
              {localStorageError && (
                <Alert
                  className="qs-quanty-history-error"
                  type="warning"
                  showIcon
                  message="Browser chat storage"
                  description={localStorageError}
                />
              )}

              <div className="qs-quanty-page-messages" aria-live="polite">
                {historyLoading ? (
                  <div className="qs-quanty-history-loading"><Spin /><Text type="secondary">Loading saved conversation…</Text></div>
                ) : (
                  <>
                    {messages.length === 0 && (
                      <div className="qs-quanty-empty-welcome">
                        <Text strong>{settings.assistantName}</Text>
                        <Paragraph>{EMPTY_CHAT_GREETING}</Paragraph>
                      </div>
                    )}
                    {messages.map((message, messageIndex) => {
                      const isTypingMessage = typingTarget?.chatId === activeChatId
                        && typingTarget.messageId === message.id;
                      const displayedContent = isTypingMessage
                        ? message.content.slice(0, visibleCharacters)
                        : message.content;
                      return (
                        <div key={message.id} className={`qs-quanty-page-message qs-quanty-page-message--${message.role}`}>
                          <Text className="qs-quanty-page-message-role">{message.role === 'assistant' ? settings.assistantName : 'You'}</Text>
                          <div className="qs-quanty-page-message-content">
                            {message.role === 'assistant'
                              ? <QuantyMarkdown>{displayedContent}</QuantyMarkdown>
                              : displayedContent}
                          </div>
                          {isTypingMessage && (
                            <Button className="qs-quanty-show-all" type="link" size="small" onClick={showFullReply}>
                              Show all
                            </Button>
                          )}
                          {message.role === 'assistant' && message.ragSources?.length > 0 && (
                            <div className="qs-quanty-page-sources">
                              {message.ragSources.map((source) => <span key={source}>Source: {source}</span>)}
                            </div>
                          )}
                          {message.role === 'assistant' && message.ragAvailable === false && (
                            <Text className="qs-quanty-rag-status" type="secondary">Knowledge retrieval is currently unavailable for this response.</Text>
                          )}
                          {message.role === 'assistant' && (
                            <div className="qs-quanty-message-actions">
                              <Button
                                type="text"
                                size="small"
                                icon={<CopyOutlined aria-hidden="true" />}
                                aria-label={copiedMessageId === message.id ? 'Response copied' : 'Copy response'}
                                onClick={() => copyResponse(message)}
                              >
                                {copiedMessageId === message.id ? 'Copied' : 'Copy'}
                              </Button>
                              <Button
                                type="text"
                                size="small"
                                icon={<ReloadOutlined aria-hidden="true" />}
                                aria-label="Regenerate response"
                                onClick={() => regenerateResponse(message, messageIndex)}
                                disabled={message.localCommand || !messages.slice(0, messageIndex).some((item) => item.role === 'user') || historyLoading || isThinking}
                              >
                                Regenerate
                              </Button>
                              <Button
                                type="text"
                                size="small"
                                icon={<LikeOutlined aria-hidden="true" />}
                                aria-label="Mark response helpful"
                                aria-pressed={message.feedback === 'up'}
                                onClick={() => setResponseFeedback(message.id, 'up')}
                              />
                              <Button
                                type="text"
                                size="small"
                                icon={<DislikeOutlined aria-hidden="true" />}
                                aria-label="Mark response not helpful"
                                aria-pressed={message.feedback === 'down'}
                                onClick={() => setResponseFeedback(message.id, 'down')}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
                {isThinking && (
                  <div
                    className="qs-quanty-page-message qs-quanty-page-message--assistant qs-quanty-page-thinking"
                    role="status"
                    aria-label={`${settings.assistantName} is preparing a response`}
                  >
                    <Text className="qs-quanty-page-message-role">{settings.assistantName}</Text>
                    <div className="qs-quanty-page-message-content">
                      <span className="qs-quanty-typing-dots" aria-hidden="true">
                        <span className="qs-quanty-typing-dot" />
                        <span className="qs-quanty-typing-dot" />
                        <span className="qs-quanty-typing-dot" />
                      </span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {!messages.some((message) => message.role === 'user') && (
                <div className="qs-quanty-page-suggestions">
                  {(settings.language === 'hi'
                    ? ['कैंडलस्टिक क्या है?', 'EOD डेटा का क्या मतलब है?', 'पेपर ट्रेडिंग कैसे काम करता है?', 'RSI क्या बताता है?']
                    : ['What is a candlestick?', 'What does end-of-day data mean?', 'How does Paper Trading work?', 'What does RSI measure?']
                  ).map((question, index) => (
                    <Button
                      key={question}
                      className="qs-quanty-suggestion"
                      style={{ animationDelay: `${index * 50}ms` }}
                      size="small"
                      onClick={() => handleSend(question)}
                      disabled={historyLoading || isThinking}
                    >
                      {question}
                    </Button>
                  ))}
                </div>
              )}

              <div className="qs-quanty-page-input">
                <Input.TextArea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onPressEnter={(event) => {
                    if (!event.shiftKey) {
                      event.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Ask a general finance or app question…"
                  autoSize={{ minRows: 2, maxRows: 5 }}
                  disabled={historyLoading || isThinking}
                  aria-label="Message Quanty"
                />
                {hasSpeechRec && (
                  <Tooltip title={listening ? 'Stop listening' : 'Push to talk'}>
                    <Button
                      aria-label={listening ? 'Stop listening' : 'Start voice input'}
                      icon={<AudioOutlined />}
                      type={listening ? 'primary' : 'default'}
                      danger={listening}
                      onClick={startListening}
                      disabled={historyLoading || isThinking}
                    />
                  </Tooltip>
                )}
                <Button
                  type="primary"
                  className="qs-quanty-send-button"
                  icon={<SendOutlined />}
                  onClick={() => handleSend()}
                  disabled={!text.trim() || historyLoading || isThinking}
                  loading={isThinking}
                >
                  Send
                </Button>
              </div>
              <Text className="qs-quanty-page-footer" type="secondary">
                Shift + Enter for a new line. Quanty is an AI assistant. Not investment advice.
              </Text>
            </section>
          </div>
        </Card>
      )}

      <QuantyVoiceMode
        open={voiceMode}
        onClose={closeVoiceMode}
        name={settings.assistantName}
        supported={hasSpeechRec}
        listening={listening}
        thinking={isThinking}
        speaking={speaking}
        messages={messages}
        onMicClick={startListening}
        onStopSpeaking={stopSpeaking}
      />
    </div>
  );
}
