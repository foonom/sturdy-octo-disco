import { useMemo } from "react";
import katex from "katex";

interface MathProps {
  latex: string;
  block?: boolean;
  className?: string;
}

/**
 * KaTeX is configured with `trust: false`, so user input can never inject
 * HTML or unsafe commands. Rendering failures fall back to visible source.
 */
export function Math({ latex, block = false, className = "" }: MathProps) {
  const html = useMemo(() => {
    const source = (latex ?? "").trim();
    if (!source) return "";
    try {
      return katex.renderToString(source, {
        displayMode: block,
        throwOnError: false,
        strict: "ignore",
        trust: false,
        output: "htmlAndMathml",
      });
    } catch {
      return "";
    }
  }, [latex, block]);

  if (!html) {
    return <code className={`math-fallback ${className}`}>{latex}</code>;
  }
  return (
    <span
      className={`math ${block ? "math-block" : "math-inline"} ${className}`}
      // KaTeX output is generated locally from a restricted renderer.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
