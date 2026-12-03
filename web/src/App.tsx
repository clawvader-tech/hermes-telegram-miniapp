import { useState, useEffect, useRef } from "react";
import { Activity, BarChart3, Bot, Clock, FileText, KeyRound, MessageSquare, Package, Settings, Terminal } from "lucide-react";
import StatusPage from "@/pages/StatusPage";
import ChatPage from "@/pages/ChatPage";
import AgentsPage from "@/pages/AgentsPage";
import ConfigPage from "@/pages/ConfigPage";
import EnvPage from "@/pages/EnvPage";
import SessionsPage from "@/pages/SessionsPage";
import LogsPage from "@/pages/LogsPage";
import AnalyticsPage from "@/pages/AnalyticsPage";
import CronPage from "@/pages/CronPage";
import SkillsPage from "@/pages/SkillsPage";

const NAV_ITEMS = [
  { id: "chat", label: "Chat", icon: Terminal },
  { id: "status", label: "Status", icon: Activity },
  { id: "agents", label: "Agents", icon: Bot },
  { id: "sessions", label: "Sessions", icon: MessageSquare },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "logs", label: "Logs", icon: FileText },
  { id: "cron", label: "Cron", icon: Clock },
  { id: "skills", label: "Skills", icon: Package },
  { id: "config", label: "Config", icon: Settings },
  { id: "env", label: "Keys", icon: KeyRound },
] as const;

type PageId = (typeof NAV_ITEMS)[number]["id"];

const PAGE_COMPONENTS: Record<PageId, React.FC> = {
  chat: ChatPage,
  status: StatusPage,
  agents: AgentsPage,
  sessions: SessionsPage,
  analytics: AnalyticsPage,
  logs: LogsPage,
  cron: CronPage,
  skills: SkillsPage,
  config: ConfigPage,
  env: EnvPage,
};

// Pages that need full height (chat)
const FULL_HEIGHT_PAGES = new Set(["chat"]);

export default function App() {
  const [page, setPage] = useState<PageId>("chat");
  const [animKey, setAnimKey] = useState(0);
  const initialRef = useRef(true);

  useEffect(() => {
    const tg = (window as unknown as { Telegram?: { WebApp?: Record<string, unknown> } }).Telegram?.WebApp as
      | {
          ready?: () => void;
          setHeaderColor?: (color: string) => void;
          setBackgroundColor?: (color: string) => void;
          setBottomBarColor?: (color: string) => void;
        }
      | undefined;
    if (!tg) return;
    try {
      tg.ready?.();
      tg.setHeaderColor?.("#041C1C");
      tg.setBackgroundColor?.("#041C1C");
      tg.setBottomBarColor?.("#041C1C");
    } catch {
      // Ignore on unsupported Telegram client versions
    }
  }, []);

  useEffect(() => {
    if (initialRef.current) {
      initialRef.current = false;
      return;
    }
    setAnimKey((k) => k + 1);
  }, [page]);

  const PageComponent = PAGE_COMPONENTS[page];
  const isFullHeight = FULL_HEIGHT_PAGES.has(page);

  return (
    <div
      className={`flex flex-col bg-background text-foreground ${
        isFullHeight ? "h-[var(--app-height)] overflow-hidden" : "min-h-[var(--app-height)]"
      }`}
    >
      <div className="noise-overlay" />
      <div className="warm-glow" />

      {/* Header */}
      <header
        className="sticky top-0 z-40 shrink-0 border-b border-border bg-background/90 backdrop-blur-sm"
        style={{ paddingTop: "var(--app-safe-top)" }}
      >
        <div className="mx-auto flex h-12 max-w-[1400px] items-stretch">
          <div className="hidden md:flex items-center border-r border-border px-5 shrink-0">
            <span className="font-collapse text-xl font-bold tracking-wider uppercase blend-lighter">
              Hermes<br />Agent
            </span>
          </div>

          <nav className="flex flex-1 min-w-0 items-stretch overflow-x-auto overscroll-x-contain scrollbar-none">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPage(id)}
                className={`group relative inline-flex items-center gap-1.5 border-r border-border px-3 sm:px-4 py-2 font-display text-[0.8rem] tracking-[0.12em] uppercase whitespace-nowrap transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  page === id
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                <span className="absolute inset-0 bg-foreground pointer-events-none transition-opacity duration-150 group-hover:opacity-5 opacity-0" />
                {page === id && (
                  <span className="absolute bottom-0 left-0 right-0 h-px bg-foreground" />
                )}
              </button>
            ))}
          </nav>

          <div className="hidden md:flex ml-auto items-center px-4 text-muted-foreground shrink-0">
            <span className="font-display text-[0.7rem] tracking-[0.15em] uppercase whitespace-nowrap opacity-50">
              Web UI
            </span>
          </div>
        </div>
      </header>

      <main
        key={animKey}
        className={`relative z-2 mx-auto w-full max-w-[1400px] ${
          isFullHeight ? "flex-1 min-h-0 flex flex-col overflow-hidden" : "flex-1 px-4 sm:px-6 py-6 sm:py-8"
        }`}
        style={isFullHeight ? undefined : { animation: "fade-in 150ms ease-out" }}
      >
        <PageComponent />
      </main>

      {!isFullHeight && (
        <footer
          className="relative z-2 border-t border-border"
          style={{ paddingBottom: "var(--app-safe-bottom)" }}
        >
          <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-3">
            <span className="font-display text-[0.8rem] tracking-[0.12em] uppercase opacity-50">
              Hermes Agent
            </span>
            <span className="font-display text-[0.7rem] tracking-[0.15em] uppercase text-foreground/40">
              Nous Research
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
