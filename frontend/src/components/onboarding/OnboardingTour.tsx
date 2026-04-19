import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Lightweight 4-step onboarding tour shown on the first visit.
 *
 * Persistence: a flag in localStorage (`wl-onboarding-tour-seen-v1`) marks
 * the tour as completed. Users can reopen it from the identity modal; the
 * reset emits a `wl-tour-reset` event that App listens to.
 *
 * Rendering strategy:
 *  - A spotlight ring is drawn over the target element (found via the step's
 *    CSS selector) using a fixed-position box with a huge `box-shadow` to dim
 *    the rest of the viewport. `pointer-events: none` lets users keep
 *    interacting with underlying UI (e.g. open a page) while the tour runs.
 *  - The instruction card is pinned to the bottom-right corner so layout is
 *    stable across viewports and routes. It has `pointer-events: auto` for
 *    its buttons.
 *  - If the target selector doesn't match anything on the current route
 *    (e.g. we're on /pages and step 2 points at the editor), the spotlight is
 *    omitted and only the card is shown — the tour keeps flowing.
 */

const TOUR_SEEN_KEY = "wl-onboarding-tour-seen-v1";

type Step = Readonly<{
  id: string;
  title: string;
  body: string;
  /** CSS selector of the element to highlight. */
  target: string;
}>;

const STEPS: readonly Step[] = [
  {
    id: "sidebar",
    title: "Слева — дерево страниц",
    body:
      "Кликайте страницы мгновенно, перетаскивайте мышкой, чтобы менять порядок или вкладывать. Правый клик — меню, плюс — вложенная страница.",
    target: '[data-tour="sidebar"]',
  },
  {
    id: "slash",
    title: "Нажмите /, чтобы позвать блоки",
    body:
      "Откройте любую страницу и введите «/». Заголовки, списки, цитаты и embedded MWS-таблицы — одной командой. Таблица остаётся живой: редактируете здесь — меняется там.",
    target: ".ProseMirror",
  },
  {
    id: "ai",
    title: "Справа — AI-панели",
    body:
      "✓ fact-check и ⚡ дайджест умеют читать встроенные таблицы и собирать готовые списки: «что изменилось», «что сломано», «что предложить». Одной кнопкой — в документ.",
    target: '[data-tour="right-tabs"]',
  },
  {
    id: "identity",
    title: "Внизу слева — ваш профиль",
    body:
      "Имя и цвет видят соавторы в курсорах, комментариях, а теперь ещё и в ячейках таблиц. Откройте ту же страницу во втором окне — вы увидите друг друга в реальном времени.",
    target: ".wl-identity-badge",
  },
] as const;

/**
 * Mark the tour as seen and close the currently-open instance.
 * Exported so App can persist on close from its own state.
 */
export function markTourSeen() {
  try {
    localStorage.setItem(TOUR_SEEN_KEY, "1");
  } catch {
    /* storage may be blocked in incognito */
  }
}

/**
 * Clear the persisted flag and emit a DOM event so App can re-open the tour
 * without a full reload. Safe no-op if storage is unavailable.
 */
export function resetOnboardingTour() {
  try {
    localStorage.removeItem(TOUR_SEEN_KEY);
  } catch {
    /* ignore */
  }
  globalThis.dispatchEvent(new CustomEvent("wl-tour-reset"));
}

export function hasSeenOnboardingTour(): boolean {
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

type Props = Readonly<{ onClose: () => void }>;

export function OnboardingTour({ onClose }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;
  const rect = useTargetRect(step.target);

  const finish = useCallback(() => {
    markTourSeen();
    onClose();
  }, [onClose]);

  const next = useCallback(() => {
    if (isLast) finish();
    else setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  }, [isLast, finish]);

  const back = useCallback(() => {
    setStepIdx((i) => Math.max(i - 1, 0));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") back();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [finish, next, back]);

  return (
    <>
      {rect && <Spotlight rect={rect} />}
      <Card
        step={step}
        stepIdx={stepIdx}
        total={STEPS.length}
        isLast={isLast}
        onBack={stepIdx > 0 ? back : null}
        onSkip={finish}
        onNext={next}
      />
    </>
  );
}

/**
 * Track the bounding rect of a selector. Polls via `requestAnimationFrame`
 * so we follow scrolling, resizing, and layout shifts without wiring up
 * every possible listener. RAF is paused automatically when the tab is
 * backgrounded, so cost is negligible for short-lived tour sessions.
 */
function useTargetRect(selector: string): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const prevRef = useRef<DOMRect | null>(null);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    prevRef.current = null;
    setRect(null);

    const tick = () => {
      if (cancelled) return;
      const el = document.querySelector<HTMLElement>(selector);
      const next = el ? el.getBoundingClientRect() : null;
      const prev = prevRef.current;
      if (!rectsEqual(prev, next)) {
        prevRef.current = next;
        setRect(next);
      }
      rafId = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [selector]);

  return rect;
}

function rectsEqual(a: DOMRect | null, b: DOMRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height
  );
}

function Spotlight({ rect }: { rect: DOMRect }) {
  const padding = 6;
  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        top: rect.top - padding,
        left: rect.left - padding,
        width: rect.width + padding * 2,
        height: rect.height + padding * 2,
        borderRadius: 12,
        border: "2px solid var(--color-accent)",
        boxShadow:
          "0 0 0 9999px rgba(15, 23, 42, 0.55), 0 0 0 4px rgba(79, 70, 229, 0.25)",
        pointerEvents: "none",
        zIndex: 1999,
        transition: "top 180ms ease, left 180ms ease, width 180ms ease, height 180ms ease",
      }}
    />
  );
}

function Card({
  step,
  stepIdx,
  total,
  isLast,
  onBack,
  onSkip,
  onNext,
}: {
  step: Step;
  stepIdx: number;
  total: number;
  isLast: boolean;
  onBack: (() => void) | null;
  onSkip: () => void;
  onNext: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="wl-tour-title"
      style={{
        position: "fixed",
        right: 24,
        bottom: 24,
        width: 340,
        maxWidth: "calc(100vw - 32px)",
        padding: 18,
        background: "var(--color-bg-primary)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-lg)",
        zIndex: 2000,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        fontSize: 13,
        lineHeight: 1.5,
        color: "var(--color-text-primary)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: "var(--color-accent)",
            textTransform: "uppercase",
            letterSpacing: 0.4,
          }}
        >
          Шаг {stepIdx + 1} из {total}
        </span>
        <button
          type="button"
          onClick={onSkip}
          title="Закрыть и больше не показывать"
          aria-label="Закрыть тур"
          style={{
            background: "transparent",
            border: "none",
            fontSize: 16,
            lineHeight: 1,
            color: "var(--color-text-tertiary)",
            cursor: "pointer",
            padding: 2,
          }}
        >
          ×
        </button>
      </div>

      <h3
        id="wl-tour-title"
        style={{ margin: 0, fontSize: 15, fontWeight: 600 }}
      >
        {step.title}
      </h3>
      <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>{step.body}</p>

      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            aria-hidden
            style={{
              flex: 1,
              height: 3,
              borderRadius: 2,
              background:
                i <= stepIdx ? "var(--color-accent)" : "var(--color-border)",
              transition: "background 180ms ease",
            }}
          />
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 8,
          marginTop: 4,
        }}
      >
        {onBack && (
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={onBack}
          >
            Назад
          </button>
        )}
        {!isLast && (
          <button
            type="button"
            className="wl-btn wl-btn-ghost"
            onClick={onSkip}
          >
            Пропустить
          </button>
        )}
        <button
          type="button"
          className="wl-btn wl-btn-primary"
          onClick={onNext}
        >
          {isLast ? "Готово" : "Дальше"}
        </button>
      </div>
    </div>
  );
}
