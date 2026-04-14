import { useEffect, useRef, useState, useCallback } from "react";
import { aiStream, type AiAction } from "../../api";

type Props = Readonly<{
  text: string;
  action: AiAction;
  onInsert: (text: string) => void;
  onClose: () => void;
}>;

export function AiPanel({ text, action, onInsert, onClose }: Props) {
  const [result, setResult] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState("");
  const [isRefining, setIsRefining] = useState(false);
  const resultRef = useRef("");
  const aborted = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const runStream = useCallback(
    (context?: string, followUpText?: string) => {
      aborted.current = false;
      resultRef.current = "";
      setResult("");
      setDone(false);
      setError(null);
      setIsRefining(!!followUpText);

      aiStream(
        action,
        text,
        (chunk) => {
          if (aborted.current) return;
          resultRef.current += chunk;
          setResult(resultRef.current);
        },
        () => {
          if (!aborted.current) {
            setDone(true);
            setIsRefining(false);
          }
        },
        undefined,
        context,
        followUpText,
      ).catch((e) => {
        if (!aborted.current) {
          setError(String(e.message));
          setIsRefining(false);
        }
      });
    },
    [action, text],
  );

  useEffect(() => {
    runStream();
    return () => {
      aborted.current = true;
    };
  }, [runStream]);

  const handleFollowUp = () => {
    if (!followUp.trim() || !done) return;
    const prevResult = resultRef.current;
    setFollowUp("");
    runStream(prevResult, followUp.trim());
  };

  return (
    <div
      style={{
        margin: "12px 0",
        border: "1px solid var(--color-accent)",
        borderRadius: "var(--radius-lg)",
        background: "var(--color-bg-primary)",
        boxShadow: "var(--shadow-sm)",
        overflow: "hidden",
        animation: "fade-in 200ms ease",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          background: "rgba(255,0,50,0.05)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-accent)" }}>
          ✨ AI — {actionLabel(action)}{" "}
          {!done && !error && <span style={{ animation: "pulse 1s infinite" }}>●</span>}
        </span>
        <button
          type="button"
          className="wl-btn wl-btn-ghost"
          onClick={onClose}
          style={{ fontSize: 11, padding: "2px 6px" }}
        >
          ✕
        </button>
      </div>

      <div style={{ padding: "10px 12px" }}>
        {!result && !error && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="skeleton" style={{ width: "90%", height: 14 }} />
            <div className="skeleton" style={{ width: "70%", height: 14 }} />
            <div className="skeleton" style={{ width: "80%", height: 14 }} />
          </div>
        )}

        {error && (
          <p style={{ margin: 0, fontSize: 13, color: "var(--color-error)" }}>{error}</p>
        )}

        {result && (
          <>
            <div
              style={{
                fontSize: 14,
                lineHeight: "22px",
                color: "var(--color-text-primary)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {result}
              {!done && <span style={{ opacity: 0.4 }}>▌</span>}
            </div>

            {done && (
              <>
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    marginTop: 10,
                    alignItems: "center",
                  }}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={followUp}
                    onChange={(e) => setFollowUp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleFollowUp();
                    }}
                    placeholder="Уточнить: «сделай короче», «добавь примеры»…"
                    disabled={isRefining}
                    style={{
                      flex: 1,
                      fontSize: 13,
                      padding: "6px 10px",
                      border: "1px solid var(--color-border)",
                      borderRadius: "var(--radius-md)",
                      background: "var(--color-bg-secondary, #f9f9f9)",
                      outline: "none",
                    }}
                  />
                  <button
                    type="button"
                    className="wl-btn wl-btn-ghost"
                    onClick={handleFollowUp}
                    disabled={!followUp.trim() || isRefining}
                    style={{ fontSize: 12, padding: "5px 10px", whiteSpace: "nowrap" }}
                    title="Перегенерировать с учётом уточнения"
                  >
                    🔄
                  </button>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 8,
                    justifyContent: "flex-end",
                  }}
                >
                  <button
                    type="button"
                    className="wl-btn wl-btn-ghost"
                    onClick={onClose}
                    style={{ fontSize: 12 }}
                  >
                    Отменить
                  </button>
                  <button
                    type="button"
                    className="wl-btn wl-btn-primary"
                    onClick={() => {
                      onInsert(result);
                      onClose();
                    }}
                    style={{ fontSize: 12 }}
                  >
                    Вставить
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function actionLabel(a: AiAction): string {
  switch (a) {
    case "complete":
      return "Продолжить";
    case "summarize":
      return "Саммари";
    case "rewrite":
      return "Переписать";
    case "translate":
      return "Перевод";
    case "from-table":
      return "Отчёт по таблице";
    case "explain":
      return "Объяснение";
    case "humanize":
      return "Humanizer";
  }
}
