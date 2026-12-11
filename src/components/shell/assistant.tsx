"use client";

import { ArrowUp, RotateCcw, Square } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Module } from "@/lib/auth/roles";
import { useApp } from "./app-context";
import { Markdown } from "./markdown";

type Message = { role: "user" | "assistant"; content: string; error?: string };

type Chat = {
  messages: Message[];
  busy: boolean;
  status: string;
  send: (text: string) => void;
  stop: () => void;
  clear: () => void;
  open: boolean;
  setOpen: (open: boolean) => void;
};

const Context = createContext<Chat | null>(null);

export function useAssistant() {
  const chat = useContext(Context);
  if (!chat) throw new Error("useAssistant must be used inside AssistantProvider");
  return chat;
}

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const history = useRef<Message[]>([]);
  const running = useRef(false);

  const update = useCallback((next: Message[]) => {
    history.current = next;
    setMessages(next);
  }, []);

  const send = useCallback(async (text: string) => {
    const question = text.trim();
    if (!question || running.current) return;
    running.current = true;
    setBusy(true);
    setStatus("Thinking");

    const asked: Message[] = [...history.current, { role: "user", content: question }];
    const reply: Message = { role: "assistant", content: "" };
    update([...asked, reply]);
    const paint = () => update([...asked, { ...reply }]);
    const abort = new AbortController();
    controller.current = abort;

    try {
      // Failed turns are left out of the history sent to the model.
      const turns = asked.filter((m) => m.content && !m.error).slice(-20).map(({ role, content }) => ({ role, content: content.slice(0, 8000) }));
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: turns }),
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "The assistant is unavailable.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line);
          if (event.type === "text") {
            reply.content += event.text;
            setStatus("");
          } else if (event.type === "break" && reply.content && !reply.content.endsWith("\n\n")) reply.content += "\n\n";
          else if (event.type === "status") setStatus(event.label);
          else if (event.type === "error") reply.error = event.message;
          paint();
        }
      }
    } catch (error) {
      if (!abort.signal.aborted) reply.error = (error as Error).message;
    } finally {
      if (controller.current === abort) {
        if (abort.signal.aborted && !reply.content) reply.error = "Stopped.";
        paint();
        running.current = false;
        setBusy(false);
        setStatus("");
      }
    }
  }, [update]);

  const stop = useCallback(() => controller.current?.abort(), []);
  const clear = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    running.current = false;
    setBusy(false);
    setStatus("");
    update([]);
  }, [update]);

  return <Context.Provider value={{ messages, busy, status, send, stop, clear, open, setOpen }}>{children}</Context.Provider>;
}

const QUESTIONS: { needs: Module; text: string }[] = [
  { needs: "orders", text: "Which orders are due in the next three days?" },
  { needs: "orders", text: "Which orders are at risk of missing delivery commitments?" },
  { needs: "dispatch", text: "What quantities are ready for dispatch today?" },
  { needs: "materials", text: "Which raw materials are required for upcoming production?" },
  { needs: "collections", text: "What payments need to be collected today?" },
  { needs: "payables", text: "Which supplier payments are due this week?" },
  { needs: "inquiries", text: "Which customer inquiries are awaiting responses?" },
  { needs: "production", text: "What should we prioritise on the extrusion lines?" },
  { needs: "hr", text: "How is attendance by department today?" },
  { needs: "hr", text: "Which leave requests are waiting for a decision?" },
];

export function AssistantChat({ className = "" }: { className?: string }) {
  const { messages, busy, status, send, stop, clear } = useAssistant();
  const { assistantReady, canSee, user } = useApp();
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const suggestions = QUESTIONS.filter((q) => canSee(q.needs)).slice(0, 6);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, status]);

  const submit = () => {
    if (busy) return;
    send(draft);
    setDraft("");
  };

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {!assistantReady && (
          <p className="rounded border border-line bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
            The assistant is not connected. Add <b>ANTHROPIC_API_KEY</b> to <b>.env.local</b> and restart the server.
          </p>
        )}
        {messages.length === 0 && (
          <div>
            <p className="text-[13px] text-muted">
              Ask about your operational data, {user.name.split(" ")[0]}. Answers are limited to what your role can see.
            </p>
            <ul className="mt-3 space-y-1.5">
              {suggestions.map((q) => (
                <li key={q.text}>
                  <button type="button" className="w-full rounded border border-line bg-white px-3 py-2 text-left text-[13px] text-ink hover:border-brand hover:bg-brand-soft/50" onClick={() => send(q.text)}>
                    {q.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-8 w-fit max-w-[88%] justify-self-end rounded-lg bg-brand-soft px-3 py-2 text-[13px] text-ink [margin-inline-start:auto]">{m.content}</div>
          ) : (
            <div key={i} className="text-[13px] leading-relaxed">
              {m.content && <Markdown text={m.content} />}
              {m.error && <p className="mt-1 rounded bg-bad-soft px-3 py-2 text-[12.5px] text-bad">{m.error}</p>}
              {busy && i === messages.length - 1 && (status || !m.content) && <p className="mt-1 text-[12px] text-muted">{status || "Thinking"}…</p>}
            </div>
          ),
        )}
      </div>
      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            className="input min-h-10 flex-1 resize-none"
            rows={2}
            maxLength={2000}
            aria-label="Ask the assistant"
            placeholder="Ask a question"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
          />
          {busy ? (
            <button type="button" className="btn !w-10 !px-0" aria-label="Stop" onClick={stop}><Square size={14} /></button>
          ) : (
            <button type="submit" className="btn btn-primary !w-10 !px-0" aria-label="Send" disabled={!draft.trim()}><ArrowUp size={16} /></button>
          )}
        </div>
        {messages.length > 0 && (
          <button type="button" onClick={clear} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-muted hover:text-ink">
            <RotateCcw size={12} /> New conversation
          </button>
        )}
      </form>
    </div>
  );
}
