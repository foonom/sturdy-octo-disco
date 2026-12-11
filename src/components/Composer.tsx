import { useEffect, type RefObject } from "react";
import { ArrowRight, KeyboardIcon, Spark } from "./Icons";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  approx: boolean;
  onApproxChange: (value: boolean) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  examples: string[];
  onExample: (example: string) => void;
  compact?: boolean;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  busy,
  approx,
  onApproxChange,
  inputRef,
  examples,
  onExample,
  compact = false,
}: ComposerProps) {
  useEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(220, Math.max(72, field.scrollHeight))}px`;
  }, [value, inputRef]);

  return (
    <div className={`composer ${compact ? "composer--compact" : ""}`}>
      <form
        className="composer__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        <div className="composer__top">
          <label className="composer__label" htmlFor="problem-input">
            <Spark size={15} /> Your problem
          </label>
          <span className="composer__mode">exact &amp; symbolic</span>
        </div>
        <textarea
          id="problem-input"
          ref={inputRef}
          className="composer__input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              if (!busy) onSubmit();
            }
          }}
          placeholder={"Try  2x + 5 = 17\nor    integrate(x e^x, x)"}
          rows={2}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-describedby="composer-hint"
          disabled={busy}
        />
        <div className="composer__toolbar">
          <div className="composer__tools">
            <label className="toggle" title="Also show a decimal approximation">
              <input
                type="checkbox"
                checked={approx}
                onChange={(event) => onApproxChange(event.target.checked)}
              />
              <span className="toggle__track" aria-hidden="true">
                <span className="toggle__thumb" />
              </span>
              <span className="toggle__text">Decimals</span>
            </label>
            <span className="key-hint" id="composer-hint">
              <KeyboardIcon size={15} />
              <kbd>Ctrl</kbd>
              <span aria-hidden="true">+</span>
              <kbd>↵</kbd>
            </span>
          </div>
          <button type="submit" className="btn btn--primary btn--solve" disabled={busy || !value.trim()}>
            <span>{busy ? "Working" : "Solve"}</span>
            <ArrowRight size={20} />
          </button>
        </div>
      </form>

      {examples.length > 0 ? (
        <div className="composer__examples">
          <span className="composer__examples-label">Try one</span>
          <div className="chip-row">
            {examples.map((example) => (
              <button
                type="button"
                className="example-chip"
                key={example}
                onClick={() => onExample(example)}
                disabled={busy}
              >
                {example.replace(/\n/g, " & ")}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
