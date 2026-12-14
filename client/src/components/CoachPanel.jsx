import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

export default function CoachPanel() {
  const [suggestions, setSuggestions] = useState([]);
  const [messages, setMessages] = useState([
    { role: 'coach', text: 'Hi! I read your own numbers and answer questions about them. Ask me anything below.' },
  ]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    api('/coach/suggestions')
      .then((data) => setSuggestions(data.suggestions || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  async function ask(text) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setQuestion('');
    setMessages((current) => [...current, { role: 'user', text: trimmed }]);
    try {
      const data = await api('/coach/ask', { method: 'POST', body: { question: trimmed } });
      setMessages((current) => [...current, { role: 'coach', text: data.answer, source: data.source }]);
    } catch (err) {
      setMessages((current) => [
        ...current,
        { role: 'coach', text: err.message, error: true },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card coach-card">
      <header className="report-head">
        <h3>Ask about your data</h3>
        <span className="muted small">grounded in your last 30 days</span>
      </header>

      <div className="coach-messages" ref={listRef} aria-live="polite">
        {messages.map((message, index) => (
          <div key={index} className={`coach-message ${message.role}${message.error ? ' error' : ''}`}>
            {message.text}
            {message.source === 'ai' && <span className="muted small"> · AI</span>}
          </div>
        ))}
        {busy && <div className="coach-message coach typing">Thinking…</div>}
      </div>

      {suggestions.length > 0 && (
        <div className="suggestion-row">
          {suggestions.slice(0, 4).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="suggestion-chip"
              onClick={() => ask(suggestion)}
              disabled={busy}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          ask(question);
        }}
      >
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="e.g. which slot is worst?"
          aria-label="Ask about your data"
          maxLength={500}
        />
        <button type="submit" className="btn primary" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
      <p className="muted small">
        Informational only - not medical advice. Talk to your care team about changes.
      </p>
    </section>
  );
}
