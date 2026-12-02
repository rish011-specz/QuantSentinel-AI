import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AudioOutlined, CloseOutlined } from '@ant-design/icons';

const STATUS_TEXT = {
    idle: 'Tap the mic and talk to me',
    listening: 'Listening…',
    thinking: 'Thinking…',
    speaking: 'Speaking…',
};

export default function QuantyVoiceMode({
    open,
    onClose,
    name = 'Quanty',
    supported = true,
    listening,
    thinking,
    speaking,
    messages,
    onMicClick,
    onStopSpeaking,
}) {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const status = listening ? 'listening' : thinking ? 'thinking' : speaking ? 'speaking' : 'idle';
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

    return createPortal(
        <div className={`qs-voice-overlay qs-voice-overlay--${status}`}>
            <button className="qs-voice-close" onClick={onClose} aria-label="Close voice mode">
                <CloseOutlined />
            </button>

            <div className="qs-voice-name">{name}</div>

            <div className="qs-voice-orb-wrap">
                <div className="qs-voice-ring qs-voice-ring--1" />
                <div className="qs-voice-ring qs-voice-ring--2" />
                <div className="qs-voice-orb" />
            </div>

            <div className="qs-voice-bars" aria-hidden="true">
                {Array.from({ length: 9 }).map((_, i) => (
                    <span key={i} style={{ animationDelay: `${i * 0.1}s` }} />
                ))}
            </div>

            <div className="qs-voice-status">
                {supported ? STATUS_TEXT[status] : 'Voice input needs Chrome or Edge'}
            </div>

            <div className="qs-voice-transcript">
                {lastUser && <div className="qs-voice-line qs-voice-line--user">{lastUser.content}</div>}
                {lastAssistant && <div className="qs-voice-line qs-voice-line--assistant">{lastAssistant.content}</div>}
            </div>

            <div className="qs-voice-controls">
                <button
                    className={`qs-voice-mic ${listening ? 'active' : ''}`}
                    onClick={onMicClick}
                    disabled={!supported}
                    aria-label="Toggle microphone"
                >
                    <AudioOutlined />
                </button>
                {speaking && (
                    <button className="qs-voice-stop" onClick={onStopSpeaking}>
                        Stop speaking
                    </button>
                )}
            </div>
        </div>,
        document.body
    );
}