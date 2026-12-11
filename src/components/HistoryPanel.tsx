import { useEffect, useRef } from "react";
import type { HistoryEntry } from "../lib/history";
import { LEVEL_LABEL } from "../core/topics";
import { ArrowRight, HistoryIcon, TrashIcon, XIcon } from "./Icons";

interface HistoryPanelProps {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onPick: (query: string) => void;
  onClear: () => void;
}

function relativeTime(timestamp: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function HistoryPanel({ open, entries, onClose, onPick, onClear }: HistoryPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-layer">
      <div className="drawer-scrim" onClick={onClose} aria-hidden="true" />
      <div
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
      >
        <div className="drawer__head">
          <div>
            <p className="eyebrow">On this device</p>
            <h2 id="history-title">
              <HistoryIcon size={20} /> Recent problems
            </h2>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close history">
            <XIcon size={20} />
          </button>
        </div>

        <p className="drawer__note">
          Up to 20 problems are kept in your browser’s local storage. Nothing is sent to a server.
        </p>

        {entries.length === 0 ? (
          <div className="history-empty">
            <span className="history-empty__mark" aria-hidden="true">
              ∅
            </span>
            <h3>Nothing solved yet</h3>
            <p>Your worked solutions will collect here for quick revisits.</p>
          </div>
        ) : (
          <>
            <ol className="history-list">
              {entries.map((entry) => (
                <li key={`${entry.query}-${entry.at}`}>
                  <button type="button" className="history-item" onClick={() => onPick(entry.query)}>
                    <span className="history-item__query">{entry.query.replace(/\n/g, " · ")}</span>
                    <span className="history-item__meta">
                      <span className={`mini-tag mini-tag--${entry.level}`}>{LEVEL_LABEL[entry.level]}</span>
                      <span>{entry.topicTitle}</span>
                      <span className="history-item__time">{relativeTime(entry.at)}</span>
                    </span>
                    <ArrowRight size={18} className="history-item__arrow" />
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn--danger btn--block" onClick={onClear}>
              <TrashIcon size={17} /> Clear history
            </button>
          </>
        )}
      </div>
    </div>
  );
}
