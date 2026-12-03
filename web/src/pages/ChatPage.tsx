import { useEffect, useState, useRef } from "react";
import { Send, StopCircle, Paperclip, X, Plus } from "lucide-react";
import { api } from "@/lib/api";
import type { ModelInfo } from "@/lib/api";
import { Markdown } from "@/components/Markdown";
import { DnaLoader } from "@/components/DnaLoader";
import { Button } from "@/components/ui/button";

interface ChatMsg {
  role: "user" | "assistant" | "system" | "command";
  content: string;
}

interface ChatPageProps {
  activeSession?: { id: string; title?: string | null } | null;
  onSessionChange?: (session: { id: string; title?: string | null } | null) => void;
}

export default function ChatPage({ activeSession, onSessionChange }: ChatPageProps = {}) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [attachedFile, setAttachedFile] = useState<{ name: string; dataUrl: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    api.getModelInfo().then(setModelInfo).catch(() => {});
  }, []);

  useEffect(() => {
    const targetId = activeSession?.id ?? null;
    if (!targetId || targetId === sessionIdRef.current) return;

    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    sessionIdRef.current = targetId;
    setLoadingSession(true);

    let cancelled = false;
    api
      .getSessionMessages(targetId)
      .then((resp) => {
        if (cancelled) return;
        const loaded: ChatMsg[] = [];
        for (const m of resp.messages || []) {
          if ((m.role === "user" || m.role === "assistant") && m.content && m.content.trim()) {
            loaded.push({ role: m.role, content: m.content });
          }
        }
        setMessages(loaded);
      })
      .catch((err) => {
        if (cancelled) return;
        setMessages([{ role: "system", content: `Failed to load session: ${err instanceof Error ? err.message : String(err)}` }]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSession?.id]);

  const startNewChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    sessionIdRef.current = null;
    setMessages([]);
    onSessionChange?.(null);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileAttach = () => {
    const el = document.createElement("input");
    el.type = "file";
    el.accept = "image/*";
    el.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedFile({ name: file.name, dataUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    };
    el.click();
  };

  const abortStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const send = async () => {
    const text = input.trim();
    if (!text && !attachedFile) return;
    if (streaming) return;

    const displayText = text || "(image)";
    setInput("");
    setStreaming(true);

    // Build the message content
    let content = text;
    if (attachedFile && text) {
      content = `${text}\n[Attached image: ${attachedFile.name}]`;
    } else if (attachedFile) {
      content = `[Attached image: ${attachedFile.name}]`;
    }
    setAttachedFile(null);

    // Show user message
    setMessages((prev) => [...prev, { role: "user", content: displayText }]);

    // Slash commands — proxy to command endpoint
    if (text.startsWith("/")) {
      const parts = text.split(/\s+/);
      const cmd = parts[0].slice(1);
      const args = parts.slice(1).join(" ");
      try {
        const r = await api.executeCommand({ command: "/" + cmd, args });
        setMessages((prev) => [
          ...prev,
          { role: "command", content: r.output || "(no output)" },
        ]);
      } catch (e: any) {
        setMessages((prev) => [
          ...prev,
          { role: "system", content: `Error: ${e.message}` },
        ]);
      }
      setStreaming(false);
      return;
    }

    // Build message history for the API
    // Send last N messages for context (plus the new one)
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));
    history.push({ role: "user", content });

    // Stream response via gateway API
    const controller = new AbortController();
    abortRef.current = controller;
    let assistantContent = "";

    // Create placeholder assistant message
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      for await (const delta of api.streamChat(history, {
        sessionId: sessionIdRef.current || undefined,
        onSessionId: (id) => {
          if (sessionIdRef.current !== id) {
            sessionIdRef.current = id;
            onSessionChange?.({ id, title: activeSession?.title ?? null });
          }
        },
      })) {
        if (controller.signal.aborted) break;
        assistantContent += delta;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: assistantContent };
          return updated;
        });
      }
    } catch (e: any) {
      if (!controller.signal.aborted) {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "system",
            content: `Error: ${e.message}`,
          };
          return updated;
        });
      }
    }

    abortRef.current = null;
    setStreaming(false);
    inputRef.current?.focus();
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Context bar */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-border text-xs text-muted-foreground shrink-0 overflow-hidden">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 overflow-hidden">
          <span className="font-medium truncate">{modelInfo?.model_short || "—"}</span>
          {modelInfo?.provider && <span className="hidden sm:inline opacity-60 truncate">via {modelInfo.provider}</span>}
          <span className="opacity-40 shrink-0">|</span>
          {activeSession ? (
            <span className="text-foreground/80 truncate" title={activeSession.id}>
              {activeSession.title || activeSession.id.slice(0, 12)}
            </span>
          ) : (
            <span className="text-green-500 shrink-0">● Ready</span>
          )}
        </div>
        {(activeSession || messages.length > 0) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs gap-1 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={startNewChat}
            title="Start a new chat"
          >
            <Plus className="h-3 w-3" />
            <span>New</span>
          </Button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {loadingSession && (
          <div className="flex items-center justify-center h-full text-muted-foreground gap-2 text-sm">
            <DnaLoader />
            <span>Loading session...</span>
          </div>
        )}
        {!loadingSession && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <p className="text-lg font-display mb-2">Hermes Agent</p>
            <p className="text-sm opacity-60">Send a message to start chatting</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 ${
                msg.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : msg.role === "system"
                    ? "bg-muted text-muted-foreground italic text-sm"
                    : msg.role === "command"
                      ? "bg-secondary text-secondary-foreground font-mono text-xs whitespace-pre-wrap"
                      : "bg-secondary text-secondary-foreground"
              }`}
            >
              {msg.role === "assistant" ? (
                <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap break-words">
                  {streaming && i === messages.length - 1 && !msg.content ? (
                    <DnaLoader />
                  ) : (
                    <>
                      <Markdown content={msg.content} />
                      {streaming && i === messages.length - 1 && (
                        <span className="inline-block w-1.5 h-4 bg-foreground/70 animate-pulse ml-0.5 align-text-bottom" />
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="whitespace-pre-wrap break-words">{msg.content}</div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Attachment preview */}
      {attachedFile && (
        <div className="flex items-center gap-2 px-4 py-1 border-t border-border text-xs">
          <Paperclip className="h-3 w-3" />
          <span className="truncate">{attachedFile.name}</span>
          <button onClick={() => setAttachedFile(null)} className="text-muted-foreground hover:text-foreground">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Input bar */}
      <div className="flex items-end gap-2 px-4 py-3 border-t border-border shrink-0">
        <Button variant="ghost" size="icon" className="shrink-0 h-9 w-9" onClick={handleFileAttach}>
          <Paperclip className="h-4 w-4" />
        </Button>
        <textarea
          ref={inputRef}
          className="flex-1 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring min-h-[38px] max-h-[120px]"
          placeholder="Message Hermes..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          rows={1}
          disabled={streaming}
        />
        {streaming ? (
          <Button variant="destructive" size="icon" className="shrink-0 h-9 w-9" onClick={abortStream}>
            <StopCircle className="h-4 w-4" />
          </Button>
        ) : (
          <Button size="icon" className="shrink-0 h-9 w-9" onClick={send} disabled={!input.trim() && !attachedFile}>
            <Send className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
