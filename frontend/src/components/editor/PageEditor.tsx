import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Editor } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import GlobalDragHandle from "tiptap-extension-global-drag-handle";
import type { Page } from "../../api";
import {
  createComment,
  createPage,
  getPage,
  savePage,
  deletePage,
  getTableRecords,
  getTableFields,
  type PageSummary,
  type TableSummary,
} from "../../api";
import {
  clearDraft,
  loadDraft,
  saveDraft,
  saveConflictDraft,
  pushSyncQueue,
  cachePage,
  type PageDraft,
} from "../../lib/draftStore";
import { EmbeddedTable } from "./extensions/embeddedTable";
import { LiveBinding } from "./extensions/liveBinding";
import { BindingPickerModal } from "./BindingPickerModal";
import { AskTable } from "./extensions/askTable";
import { AskPromptModal } from "./AskPromptModal";
import { ExtractedTask } from "./extensions/extractedTask";
import { ExtractTasksModal, type CommitResult } from "./ExtractTasksModal";
import { FactCheckHighlight } from "./extensions/factCheckHighlight";
import { ImageBlock } from "./extensions/imageBlock";
import { CalloutBlock } from "./extensions/calloutBlock";
import { SlashCommand } from "./extensions/slashCommand";
import { PagePickerModal } from "./PagePickerModal";
import { TablePickerModal } from "./TablePickerModal";
import { WikiLink } from "./extensions/wikiLink";
import { WikiLinkBracketSuggestion } from "./extensions/wikiLinkBracketSuggestion";
import { WikiLiveKeymap } from "./extensions/wikiLiveKeymap";
import { EditorBubbleMenu } from "./EditorBubbleMenu";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { ShareModal } from "../share/ShareModal";
import { AiPanel } from "./AiPanel";
import Mention from "@tiptap/extension-mention";
import { mentionSuggestion } from "./extensions/mentionSuggestion";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import { CollabPresence } from "./extensions/collabPresence";
import { useWikiCollab } from "../../hooks/useWikiCollab";
import { useCollabHealth } from "../../hooks/useCollabHealth";
import { collabStatusColor, collabStatusLabel } from "../../lib/collabStatus";
import { useIdentity } from "../../hooks/useIdentity";
import { tipTapToMarkdown, downloadMarkdown, copyMarkdown, exportPdf } from "../../lib/exportMarkdown";
import { markdownToHtml } from "../../lib/markdownToHtml";
import type { AiAction } from "../../api";
import { patchPageMeta } from "../../api";

type SaveState = "saved" | "saving" | "dirty" | "error" | "conflict";

const DEBOUNCE_SAVE_MS = 1500;
const DEBOUNCE_IDB_MS = 400;

function isEmptyTipTapDoc(json: unknown): boolean {
  if (!json || typeof json !== "object") return true;
  const o = json as { type?: string; content?: unknown[] };
  if (o.type !== "doc" || !Array.isArray(o.content)) return true;
  if (o.content.length === 0) return true;
  if (o.content.length === 1) {
    const p = o.content[0] as { type?: string; content?: unknown[] };
    if (p?.type === "paragraph" && (!p.content || p.content.length === 0)) return true;
  }
  return false;
}

type Props = Readonly<{
  page: Page;
  onPageUpdated: (p: Page) => void;
  onEditorReady?: (editor: Editor | null) => void;
  onDeleted?: () => void;
}>;

export function PageEditor({ page, onPageUpdated, onEditorReady, onDeleted }: Props) {
  const [title, setTitle] = useState(page.title);
  const [revision, setRevision] = useState(page.revision);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [bindingPickerOpen, setBindingPickerOpen] = useState(false);
  const [askPromptOpen, setAskPromptOpen] = useState(false);
  // Snapshot of embedded-table ids at the moment /ask was triggered. Used by
  // AskPromptModal to preselect the table when the page has only one embedded.
  const [askPromptTableIds, setAskPromptTableIds] = useState<string[]>([]);
  const [extractTasksState, setExtractTasksState] = useState<{
    open: boolean;
    text: string;
    sourceLabel: string;
  }>({ open: false, text: "", sourceLabel: "текст страницы" });
  const [pageLinkPickerOpen, setPageLinkPickerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pendingDraft, setPendingDraft] = useState<PageDraft | null>(null);
  const [aiAction, setAiAction] = useState<{ action: AiAction; text: string } | null>(null);
  const navigate = useNavigate();

  const collabUser = useIdentity();
  const { ydoc, provider, status: collabStatus, attempts: collabAttempts, collabState, peers } =
    useWikiCollab(page.id, collabUser);
  // Only poll server-side persist health while the collab socket is up — no point
  // pinging /collab/health when we already know the server is unreachable.
  const collabHealth = useCollabHealth(collabStatus === "connected");
  const crdtPersistDegraded =
    collabHealth.status === "degraded" ||
    (collabHealth.store?.consecutiveFailures ?? 0) >= 3;
  const [showCollabRecoveryBanner, setShowCollabRecoveryBanner] = useState(false);
  const prevCollabStatus = useRef(collabStatus);

  useEffect(() => {
    const prev = prevCollabStatus.current;
    // Going from connected to anything else: user keeps editing locally.
    // We don't pop a banner here — the compact status line already flips.
    // Going from a non-connected state back to connected: briefly reassure user.
    if (prev !== "connected" && collabStatus === "connected" && collabState.everConnected && collabAttempts === 0) {
      // everConnected gate skips the banner on first-ever connect.
      // attempts==0 after the reducer merge means a clean restore.
      // In practice this fires when we transition reconnecting/offline → connected.
      if (prev === "reconnecting" || prev === "offline") {
        setShowCollabRecoveryBanner(true);
        const t = setTimeout(() => setShowCollabRecoveryBanner(false), 4000);
        prevCollabStatus.current = collabStatus;
        return () => clearTimeout(t);
      }
    }
    prevCollabStatus.current = collabStatus;
  }, [collabStatus, collabAttempts, collabState.everConnected]);

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleRef = useRef(title);
  const revisionRef = useRef(revision);
  const editorRef = useRef<Editor | null>(null);
  const lastSavedContent = useRef(page.content);
  const lastSavedTitle = useRef(page.title);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  titleRef.current = title;
  revisionRef.current = revision;

  useEffect(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (idbTimer.current) { clearTimeout(idbTimer.current); idbTimer.current = null; }
    setTitle(page.title);
    setRevision(page.revision);
    setSaveState("saved");
    setPendingDraft(null);
    const ed = editorRef.current;
    lastSavedContent.current = ed ? JSON.stringify(ed.getJSON()) : page.content;
    lastSavedTitle.current = page.title;
  }, [page.id, page.title, page.revision, page.content]);

  const persistDraftLocal = useCallback((overrideContent?: string) => {
    const ed = editorRef.current;
    const contentJson = overrideContent ?? (ed ? JSON.stringify(ed.getJSON()) : null);
    if (contentJson == null) return;
    const d: PageDraft = {
      pageId: page.id,
      title: titleRef.current,
      contentJson,
      revision: revisionRef.current,
      savedAt: Date.now(),
    };
    void saveDraft(d);
  }, [page.id]);

  // Keep the latest persistDraftLocal reachable from unmount/beforeunload
  // handlers without re-subscribing those listeners on every render.
  const persistDraftRef = useRef(persistDraftLocal);
  useEffect(() => {
    persistDraftRef.current = persistDraftLocal;
  }, [persistDraftLocal]);

  const scheduleIdb = useCallback(() => {
    if (idbTimer.current) clearTimeout(idbTimer.current);
    idbTimer.current = setTimeout(() => {
      persistDraftLocal();
    }, DEBOUNCE_IDB_MS);
  }, [persistDraftLocal]);

  const flushSave = useCallback(
    async (docJson: string) => {
      const titleChanged = titleRef.current !== lastSavedTitle.current;
      if (docJson === lastSavedContent.current && !titleChanged) {
        setSaveState("saved");
        return;
      }

      if (!navigator.onLine) {
        await pushSyncQueue({
          pageId: page.id,
          title: titleRef.current,
          contentJson: docJson,
          expectedRevision: revisionRef.current,
          queuedAt: Date.now(),
          author: collabUser.name,
        });
        setSaveState("dirty");
        return;
      }

      setSaveState("saving");
      try {
        const updated = await savePage(
          page.id,
          titleRef.current,
          docJson,
          revisionRef.current,
          collabUser.name
        );
        revisionRef.current = updated.revision;
        setRevision(updated.revision);
        lastSavedContent.current = docJson;
        lastSavedTitle.current = updated.title;
        onPageUpdated(updated);
        globalThis.dispatchEvent(new CustomEvent("wiki-page-updated", { detail: updated }));
        setSaveState("saved");
        await clearDraft(page.id);
        await cachePage(updated);
      } catch (e: unknown) {
        if (e instanceof Error && e.message === "conflict") {
          try {
            const fresh = await getPage(page.id);
            const serverUnchanged =
              fresh.content === lastSavedContent.current &&
              fresh.title === lastSavedTitle.current;

            if (serverUnchanged) {
              const retryUpdated = await savePage(
                page.id,
                titleRef.current,
                docJson,
                fresh.revision,
                collabUser.name
              );
              revisionRef.current = retryUpdated.revision;
              setRevision(retryUpdated.revision);
              lastSavedContent.current = docJson;
              lastSavedTitle.current = retryUpdated.title;
              onPageUpdated(retryUpdated);
              globalThis.dispatchEvent(new CustomEvent("wiki-page-updated", { detail: retryUpdated }));
              setSaveState("saved");
              await clearDraft(page.id);
              await cachePage(retryUpdated);
              return;
            }

            const draft = await saveConflictDraft({
              pageId: page.id,
              title: titleRef.current,
              contentJson: docJson,
              revision: revisionRef.current,
              savedAt: Date.now(),
              serverRevision: fresh.revision,
              conflictReason: "autosave",
            });
            setPendingDraft(draft);
            setSaveState("conflict");
          } catch (conflictErr) {
            setSaveState("error");
            console.error(conflictErr);
          }
        } else {
          setSaveState("error");
          console.error(e);
        }
      }
    },
    [page.id, onPageUpdated, collabUser.name]
  );

  const scheduleSave = useCallback(
    (docJson: string) => {
      setSaveState("dirty");
      scheduleIdb();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void flushSave(docJson);
      }, DEBOUNCE_SAVE_MS);
    },
    [flushSave, scheduleIdb]
  );

  const forceSaveNow = useCallback(async () => {
    const ed = editorRef.current;
    if (!ed) return;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (idbTimer.current) {
      clearTimeout(idbTimer.current);
      idbTimer.current = null;
    }
    persistDraftLocal();
    await flushSave(JSON.stringify(ed.getJSON()));
  }, [flushSave, persistDraftLocal]);

  // Flush any pending local draft on unmount. Without this, edits typed within
  // the DEBOUNCE_IDB_MS window before navigation (e.g. user edits offline and
  // clicks another page) are lost because the cleanup below would only cancel
  // the debounce timer. IndexedDB writes via idb-keyval are fire-and-forget —
  // the transaction still commits even after React tears this component down.
  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (idbTimer.current) {
        clearTimeout(idbTimer.current);
        idbTimer.current = null;
        persistDraftRef.current();
      }
    };
  }, []);

  // Hard-reload / tab-close path: same logic as unmount, but for beforeunload.
  // We have to write synchronously enough that the IDB transaction is queued
  // before the page goes away; idb-keyval schedules the put immediately, so the
  // browser will commit it as part of the page-close lifecycle.
  useEffect(() => {
    const handler = () => {
      if (idbTimer.current) {
        clearTimeout(idbTimer.current);
        idbTimer.current = null;
        persistDraftRef.current();
      }
    };
    globalThis.addEventListener("beforeunload", handler);
    globalThis.addEventListener("pagehide", handler);
    return () => {
      globalThis.removeEventListener("beforeunload", handler);
      globalThis.removeEventListener("pagehide", handler);
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    globalThis.addEventListener("online", onOnline);
    globalThis.addEventListener("offline", onOffline);
    return () => {
      globalThis.removeEventListener("online", onOnline);
      globalThis.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const dirty = saveState === "dirty" || saveState === "saving";
    const t = title.trim() || "Без названия";
    document.title = `${dirty ? "● " : ""}${t} · WikiLive`;
  }, [title, saveState]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.code === "KeyK") {
        e.preventDefault();
        setPageLinkPickerOpen(true);
        return;
      }

      if (e.code === "KeyS") {
        e.preventDefault();
        void forceSaveNow();
        return;
      }

      if (e.code === "Slash") {
        if (e.shiftKey) {
          e.preventDefault();
          setHelpOpen(true);
        } else if (document.activeElement?.closest(".ProseMirror")) {
          e.preventDefault();
          editorRef.current?.chain().focus().insertContent("/").run();
        }
        return;
      }

      if (e.key === "?" && mod) {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    globalThis.addEventListener("keydown", onKey, true);
    return () => globalThis.removeEventListener("keydown", onKey, true);
  }, [forceSaveNow]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const draft = await loadDraft(page.id);
      if (cancelled || !draft) return;
      const isConflictDraft = draft.kind === "conflict";
      const matchesCurrentRevision = draft.revision === page.revision;
      if ((isConflictDraft || matchesCurrentRevision) && draft.contentJson !== page.content) {
        setPendingDraft(draft);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page.id, page.revision, page.content]);

  useEffect(() => {
    const onConflict = (event: Event) => {
      const detail = (event as CustomEvent<{ pageId?: string; draft?: PageDraft }>).detail;
      if (!detail || detail.pageId !== page.id || !detail.draft) return;
      setPendingDraft(detail.draft);
      setSaveState("conflict");
    };

    globalThis.addEventListener("wikilive-sync-conflict", onConflict);
    return () => globalThis.removeEventListener("wikilive-sync-conflict", onConflict);
  }, [page.id]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          history: false,
          heading: { levels: [1, 2, 3] },
        }),
        Collaboration.configure({
          document: ydoc,
        }),
        CollaborationCursor.configure({
          provider,
          user: collabUser,
        }),
        CollabPresence.configure({
          provider,
          user: collabUser,
        }),
        Underline,
        Link.configure({
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            class: "wiki-link-external",
            style: "color: var(--color-accent); text-decoration: underline; cursor: pointer;",
          },
        }),
        Highlight.configure({ multicolor: false }),
        WikiLiveKeymap,
        Placeholder.configure({
          placeholder: "Начните писать… / — команды, [[ — ссылка на страницу",
        }),
        WikiLink,
        WikiLinkBracketSuggestion.configure({
          excludePageId: page.id,
        }),
        EmbeddedTable,
        LiveBinding,
        AskTable,
        ExtractedTask,
        FactCheckHighlight,
        ImageBlock,
        CalloutBlock,
        SlashCommand.configure({
          onInsertTable: () => setTablePickerOpen(true),
          onInsertPageLink: () => setPageLinkPickerOpen(true),
          onInsertImage: () => imageInputRef.current?.click(),
          onInsertBinding: () => setBindingPickerOpen(true),
          onInsertAsk: () => {
            const ed = editorRef.current;
            const ids: string[] = [];
            if (ed) {
              ed.state.doc.descendants((node) => {
                if (node.type.name === "embeddedTable" && node.attrs.tableId) {
                  ids.push(String(node.attrs.tableId));
                }
              });
            }
            setAskPromptTableIds(ids);
            setAskPromptOpen(true);
          },
          onExtractTasks: () => {
            const ed = editorRef.current;
            if (!ed) return;
            const { from, to, empty } = ed.state.selection;
            const selected = empty ? "" : ed.state.doc.textBetween(from, to, "\n");
            const source = selected.trim().length > 0 ? selected : ed.getText();
            setExtractTasksState({
              open: true,
              text: source,
              sourceLabel: selected.trim().length > 0 ? "выделенный фрагмент" : "всю страницу",
            });
          },
          onAiAction: (action: AiAction) => {
            const ed = editorRef.current;
            if (!ed) return;

            const collectTables = () => {
              const tables: { tableId: string; viewId?: string; name: string }[] = [];
              ed.state.doc.descendants((node) => {
                if (node.type.name === "embeddedTable" && node.attrs.tableId) {
                  tables.push({
                    tableId: node.attrs.tableId,
                    viewId: node.attrs.viewId || undefined,
                    name: node.attrs.tableName || node.attrs.tableId,
                  });
                }
              });
              return tables;
            };

            const fetchTableMarkdown = async (tables: { tableId: string; viewId?: string; name: string }[]) => {
              const parts: string[] = [];
              for (const t of tables) {
                try {
                  const [recordsResp, fields] = await Promise.all([
                    getTableRecords(t.tableId, t.viewId),
                    getTableFields(t.tableId),
                  ]);
                  const recs = recordsResp?.data?.records ?? [];
                  const fieldNames = fields.map((f) => f.name);
                  const colKeys = fieldNames.length > 0
                    ? fieldNames
                    : Array.from(new Set(recs.flatMap((r) => Object.keys(r.fields))));

                  let md = `### Таблица: ${t.name}\n\n`;
                  md += `| ${colKeys.join(" | ")} |\n`;
                  md += `| ${colKeys.map(() => "---").join(" | ")} |\n`;
                  for (const rec of recs) {
                    const vals = colKeys.map((k) => {
                      const v = rec.fields[k];
                      if (v == null) return "";
                      if (typeof v === "object") return JSON.stringify(v);
                      return String(v);
                    });
                    md += `| ${vals.join(" | ")} |\n`;
                  }
                  parts.push(md);
                } catch {
                  parts.push(`### Таблица: ${t.name}\n\n(Ошибка загрузки данных)\n`);
                }
              }
              return parts.join("\n");
            };

            if (action === "from-table") {
              const tables = collectTables();
              if (tables.length === 0) {
                setAiAction({ action, text: "(На странице нет встроенных таблиц MWS)" });
                return;
              }
              void fetchTableMarkdown(tables).then((md) => setAiAction({ action, text: md }));
              return;
            }

            const text = ed.state.selection.empty
              ? ed.getText()
              : ed.state.doc.textBetween(
                  ed.state.selection.from,
                  ed.state.selection.to,
                  "\n"
                );

            if (text.trim()) {
              const tables = collectTables();
              if (tables.length > 0) {
                void fetchTableMarkdown(tables).then((tableMd) => {
                  setAiAction({ action, text: text + "\n\n" + tableMd });
                });
              } else {
                setAiAction({ action, text });
              }
              return;
            }

            const tables = collectTables();
            if (tables.length > 0) {
              void fetchTableMarkdown(tables).then((md) => setAiAction({ action, text: md }));
              return;
            }

            setAiAction({ action, text });
          },
        }),
        Mention.configure({
          HTMLAttributes: {
            class: "wiki-mention",
            style: "color: var(--color-accent); font-weight: 500; cursor: pointer;",
          },
          suggestion: mentionSuggestion,
          renderText({ node }) {
            return `@${node.attrs.label ?? ""}`;
          },
        }),
        GlobalDragHandle.configure({
          customNodes: ["embeddedTable"],
          scrollTreshold: 80,
        }),
      ],
      editorProps: {
        handleDOMEvents: {
          click: (_view, event) => {
            const target = event.target as HTMLElement;
            const wikiLink = target.closest("a.wiki-link");
            if (wikiLink) {
              event.preventDefault();
              const pid = wikiLink.getAttribute("data-wiki-page-id");
              if (pid) navigateRef.current(`/page/${pid}`);
              return true;
            }
            const extLink = target.closest("a.wiki-link-external");
            if (extLink) {
              event.preventDefault();
              const href = extLink.getAttribute("href");
              if (href) globalThis.open(href, "_blank", "noopener");
              return true;
            }
            return false;
          },
        },
      },
      onUpdate: ({ editor }) => {
        scheduleSave(JSON.stringify(editor.getJSON()));
      },
    },
    [page.id, ydoc, provider, collabUser]
  );

  editorRef.current = editor;

  useEffect(() => {
    onEditorReady?.(editor);
  }, [editor, onEditorReady]);

  useEffect(() => {
    if (!editor) return;
    const t = globalThis.setTimeout(() => {
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest(".wl-modal")) return;
      editor.commands.focus("end");
    }, 80);
    return () => globalThis.clearTimeout(t);
  }, [editor, page.id]);

  const seedCollabRef = useRef(false);
  useEffect(() => {
    seedCollabRef.current = false;
  }, [page.id]);

  useEffect(() => {
    if (!editor || !provider) return;

    const trySeed = () => {
      if (seedCollabRef.current) return;
      const parsed = JSON.parse(page.content) as unknown;
      if (isEmptyTipTapDoc(parsed)) {
        seedCollabRef.current = true;
        return;
      }
      requestAnimationFrame(() => {
        if (seedCollabRef.current) return;
        const t = editor.getText();
        if (!t || t.trim() === "") {
          editor.commands.setContent(parsed as never, false);
        }
        seedCollabRef.current = true;
      });
    };

    if (provider.synced) {
      trySeed();
    }
    provider.on("synced", trySeed);
    return () => {
      provider.off("synced", trySeed);
    };
  }, [editor, provider, page.content, page.id]);

  function onTitleChange(value: string) {
    titleRef.current = value;
    setTitle(value);
    const ed = editorRef.current;
    if (!ed) return;
    setSaveState("dirty");
    scheduleIdb();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void flushSave(JSON.stringify(ed.getJSON()));
    }, DEBOUNCE_SAVE_MS);
  }

  function restoreDraft() {
    if (!pendingDraft || !editor) return;
    setTitle(pendingDraft.title);
    titleRef.current = pendingDraft.title;
    editor.commands.setContent(JSON.parse(pendingDraft.contentJson), false);
    setPendingDraft(null);
    scheduleSave(JSON.stringify(editor.getJSON()));
  }

  function dismissDraft() {
    setPendingDraft(null);
    void clearDraft(page.id);
  }

  function onWikiPagePicked(p: PageSummary) {
    const ed = editorRef.current;
    if (!ed) return;
    const { from, to } = ed.state.selection;
    const label = p.title?.trim() || "Страница";
    if (from === to) {
      ed.chain()
        .focus()
        .insertContent({
          type: "text",
          text: label,
          marks: [{ type: "wikiLink", attrs: { pageId: p.id, title: label } }],
        })
        .run();
    } else {
      ed.chain().focus().setMark("wikiLink", { pageId: p.id, title: label }).run();
    }
    scheduleSave(JSON.stringify(ed.getJSON()));
  }

  function onBindingPicked(b: {
    tableId: string;
    tableName: string;
    aggregation: string;
    field: string | null;
    filter: unknown;
    label: string | null;
  }) {
    const ed = editorRef.current;
    if (!ed) return;
    ed.chain()
      .focus()
      .insertContent({
        type: "liveBinding",
        attrs: {
          tableId: b.tableId,
          aggregation: b.aggregation,
          field: b.field,
          filter: b.filter,
          label: b.label,
        },
      })
      .run();
    scheduleSave(JSON.stringify(ed.getJSON()));
  }

  /**
   * After the /extract-tasks wizard commits the rows, paint {@code extractedTask} marks
   * over the original source text spans so the document shows which sentences turned into
   * MWS Tables rows. We only highlight when the LLM's {@code sourceText} still appears
   * verbatim in the doc — if the user edited the paragraph between extract and commit,
   * we silently skip that row (no crash, no bogus mark).
   */
  function onExtractCommitted(result: CommitResult) {
    const ed = editorRef.current;
    if (!ed) return;
    const { state } = ed;
    const tr = state.tr;
    const markType = state.schema.marks.extractedTask;
    if (!markType) return;

    let applied = 0;
    for (const task of result.created) {
      if (!task.sourceText) continue;
      const needle = task.sourceText.trim();
      if (needle.length < 4) continue;
      let foundFrom = -1;
      let foundTo = -1;
      state.doc.descendants((node, pos) => {
        if (foundFrom !== -1) return false;
        if (!node.isText || !node.text) return;
        const idx = node.text.indexOf(needle);
        if (idx >= 0) {
          foundFrom = pos + idx;
          foundTo = foundFrom + needle.length;
          return false;
        }
      });
      if (foundFrom >= 0 && foundTo > foundFrom) {
        tr.addMark(
          foundFrom,
          foundTo,
          markType.create({
            tableId: result.tableId,
            recordId: task.recordId,
            tableName: result.tableName,
            title: task.title,
          })
        );
        applied++;
      }
    }
    if (applied > 0) {
      ed.view.dispatch(tr);
      scheduleSave(JSON.stringify(ed.getJSON()));
    }
  }

  function onAskPicked(a: { question: string; tableId: string | null }) {
    const ed = editorRef.current;
    if (!ed) return;
    ed.chain()
      .focus()
      .insertContent([
        {
          type: "askTable",
          attrs: {
            question: a.question,
            tableId: a.tableId,
          },
        },
        { type: "paragraph" },
      ])
      .run();
    scheduleSave(JSON.stringify(ed.getJSON()));
  }

  function onTablePicked(t: TableSummary & { viewId?: string | null; viewType?: string }) {
    const ed = editorRef.current;
    if (!ed) return;
    ed.chain()
      .focus()
      .insertContent([
        { type: "paragraph" },
        {
          type: "embeddedTable",
          attrs: {
            tableId: t.id,
            viewId: t.viewId ?? t.defaultViewId ?? null,
            viewType: t.viewType ?? "Grid",
            displayMode: null,
            tableName: t.name,
          },
        },
        { type: "paragraph" },
      ])
      .run();
    scheduleSave(JSON.stringify(ed.getJSON()));
  }

  function insertImage(src: string, alt = "") {
    const ed = editorRef.current;
    if (!ed || !src.trim()) return;
    ed.chain()
      .focus()
      .insertContent([
        {
          type: "imageBlock",
          attrs: { src: src.trim(), alt },
        },
        { type: "paragraph" },
      ])
      .run();
    scheduleSave(JSON.stringify(ed.getJSON()));
  }

  function readImageFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        insertImage(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleImageFiles(files: FileList | File[]) {
    Array.from(files).forEach((file) => {
      if (file.type.startsWith("image/")) {
        readImageFile(file);
      }
    });
  }

  async function handleSelectionComment() {
    const ed = editorRef.current;
    if (!ed) return;
    const { from, to, empty } = ed.state.selection;
    const selectedText = empty ? "" : ed.state.doc.textBetween(from, to, "\n").trim();
    if (!selectedText) return;
    const content = globalThis.prompt("Комментарий:");
    if (!content?.trim()) return;

    try {
      const created = await createComment(
        page.id,
        content.trim(),
        from,
        to,
        collabUser.name
      );
      globalThis.dispatchEvent(
        new CustomEvent("wikilive-open-comments", {
          detail: { pageId: page.id },
        })
      );
      globalThis.dispatchEvent(
        new CustomEvent("wikilive-comment-created", {
          detail: created,
        })
      );
    } catch (error) {
      console.error(error);
      globalThis.alert("Не удалось создать комментарий");
    }
  }

  const statusColor =
    saveState === "saved"
      ? "var(--color-success)"
      : saveState === "saving"
        ? "var(--color-warning)"
        : saveState === "conflict"
          ? "var(--color-warning)"
        : saveState === "error"
          ? "var(--color-error)"
          : "var(--color-text-tertiary)";

  const statusLabel =
    saveState === "saved"
      ? "Сохранено"
      : saveState === "saving"
        ? "Сохранение…"
        : saveState === "conflict"
          ? "Требуется разбор конфликта"
        : saveState === "dirty"
          ? "Несохранённые изменения"
          : "Ошибка сохранения";

  const collabColor = collabStatusColor(collabStatus);
  const collabLabel = collabStatusLabel(collabState);

  return (
    <div>
      <KeyboardShortcutsModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      {shareOpen && (
        <ShareModal
          pageId={page.id}
          pageTitle={title}
          onClose={() => setShareOpen(false)}
        />
      )}
      <TablePickerModal open={tablePickerOpen} onClose={() => setTablePickerOpen(false)} onPick={onTablePicked} />
      <BindingPickerModal
        open={bindingPickerOpen}
        onClose={() => setBindingPickerOpen(false)}
        onPick={onBindingPicked}
      />
      <AskPromptModal
        open={askPromptOpen}
        onClose={() => setAskPromptOpen(false)}
        onPick={onAskPicked}
        pageTableIds={askPromptTableIds}
      />
      <ExtractTasksModal
        open={extractTasksState.open}
        initialText={extractTasksState.text}
        sourceLabel={extractTasksState.sourceLabel}
        onClose={() => setExtractTasksState((s) => ({ ...s, open: false }))}
        onCommitted={onExtractCommitted}
      />
      <PagePickerModal
        open={pageLinkPickerOpen}
        currentPageId={page.id}
        onClose={() => setPageLinkPickerOpen(false)}
        onPick={onWikiPagePicked}
      />

      {/* Banners */}
      {!online && (
        <div className="wl-banner wl-banner-warning" style={{ marginBottom: 12 }}>
          <span>⚡</span>
          Нет сети — изменения останутся локально (IndexedDB). При появлении связи — ⌘S.
        </div>
      )}

      {online && collabStatus === "offline" && (
        <div className="wl-banner wl-banner-warning" style={{ marginBottom: 12 }}>
          <span>🔌</span>
          Collab-сервер недоступен — продолжайте редактировать, правки сохраняются локально.
          Подключение восстановится автоматически{collabAttempts > 0 ? ` (попыток: ${collabAttempts})` : ""}.
        </div>
      )}

      {showCollabRecoveryBanner && (
        <div className="wl-banner wl-banner-info" style={{ marginBottom: 12 }}>
          <span>✅</span>
          Соединение с collab-сервером восстановлено — курсоры и awareness снова онлайн.
        </div>
      )}

      {online && collabStatus === "connected" && crdtPersistDegraded && (
        <div
          className="wl-banner wl-banner-warning"
          style={{ marginBottom: 12 }}
          title={collabHealth.store?.lastFailureReason ?? undefined}
        >
          <span>⚠️</span>
          Collab-сервер работает, но CRDT-snapshot не сохраняется
          {collabHealth.store ? ` (${collabHealth.store.consecutiveFailures} ошибок подряд)` : ""}.
          Текст всё ещё уходит в backend через автосейв, но история совместного редактирования может потеряться при перезапуске сервера. Сообщите админу.
        </div>
      )}

      {pendingDraft && (
        <div className="wl-banner wl-banner-info" style={{ marginBottom: 12, flexWrap: "wrap" }}>
          <span>💾</span>
          <span style={{ flex: 1 }}>
            {pendingDraft.kind === "conflict"
              ? `Локальные правки сохранены после конфликта${pendingDraft.serverRevision ? ` (сервер уже на rev ${pendingDraft.serverRevision})` : ""}.`
              : "Найден локальный черновик."}
          </span>
          <button type="button" className="wl-btn wl-btn-primary" onClick={restoreDraft} style={{ height: 28, fontSize: 12, padding: "0 12px" }}>
            {pendingDraft.kind === "conflict" ? "Открыть мои правки" : "Восстановить"}
          </button>
          <button type="button" className="wl-btn wl-btn-ghost" onClick={dismissDraft}>
            Отклонить
          </button>
        </div>
      )}

      {/* Compact status line — Design Kit style */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
          padding: "6px 0",
          fontSize: 12,
          color: "var(--color-text-tertiary)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: statusColor, display: "inline-block", flexShrink: 0 }} />
          <span>{statusLabel}</span>
        </div>
        <span>·</span>
        <span>rev {revision}</span>
        <span>·</span>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span
            style={{ width: 6, height: 6, borderRadius: "50%", background: collabColor, display: "inline-block", flexShrink: 0 }}
            title={collabLabel}
          />
          <span>{collabLabel}</span>
        </div>

        {peers.length > 0 && (
          <>
            <span>·</span>
            <div style={{ display: "flex", alignItems: "center" }}>
              {peers.map((p) => (
                <span
                  key={p.clientId}
                  title={p.name}
                  style={{
                    width: 20, height: 20, borderRadius: "50%", background: p.color,
                    border: "2px solid var(--color-bg-primary)", fontSize: 9, color: "#fff",
                    display: "inline-flex", alignItems: "center", justifyContent: "center",
                    fontWeight: 700, marginLeft: -4,
                  }}
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          </>
        )}

        <span style={{ flex: 1 }} />

        <button type="button" className="wl-btn wl-btn-ghost" onClick={async () => {
          const isFav = !page.favorite;
          await patchPageMeta(page.id, { favorite: isFav });
          const updated = { ...page, favorite: isFav };
          onPageUpdated(updated);
          globalThis.dispatchEvent(new CustomEvent("wiki-page-updated", { detail: updated }));
        }} style={{ fontSize: 11, color: page.favorite ? "var(--color-accent)" : undefined }} title="Избранное">
          {page.favorite ? "★" : "☆"}
        </button>

        <button type="button" className="wl-btn wl-btn-ghost" onClick={(e) => {
          const ed = editorRef.current;
          if (ed) {
            const md = tipTapToMarkdown(ed.getJSON() as Parameters<typeof tipTapToMarkdown>[0]);
            copyMarkdown(titleRef.current, md);
            const btn = e.currentTarget;
            const prev = btn.textContent;
            btn.textContent = "✓";
            setTimeout(() => { btn.textContent = prev; }, 1500);
          }
        }} style={{ fontSize: 11 }} title="Скопировать как Markdown">📋 MD</button>

        <button type="button" className="wl-btn wl-btn-ghost" onClick={() => {
          const ed = editorRef.current;
          if (ed) { downloadMarkdown(titleRef.current, tipTapToMarkdown(ed.getJSON() as Parameters<typeof tipTapToMarkdown>[0])); }
        }} style={{ fontSize: 11 }} title="Скачать Markdown">↓ MD</button>

        <button type="button" className="wl-btn wl-btn-ghost" onClick={() => exportPdf(titleRef.current)} style={{ fontSize: 11 }} title="PDF">↓ PDF</button>

        <button type="button" className="wl-btn wl-btn-ghost" onClick={() => setHelpOpen(true)} style={{ fontSize: 11 }} title="Горячие клавиши">⌨</button>

        <button
          type="button"
          className="wl-btn wl-btn-ghost"
          onClick={() => setShareOpen(true)}
          style={{ fontSize: 11 }}
          title="Публичная ссылка (только чтение)"
        >
          🔗 Поделиться
        </button>

        <button
          type="button"
          className="wl-btn wl-btn-secondary"
          onClick={async () => {
            try {
              const child = await createPage(undefined, page.id);
              globalThis.dispatchEvent(new CustomEvent("wiki-tree-changed"));
              navigate(`/page/${child.id}`);
            } catch (e) {
              alert(`Не удалось создать подстраницу: ${String(e)}`);
            }
          }}
          style={{ fontSize: 11 }}
          title="Создать вложенную страницу под этой"
        >
          + Подстраница
        </button>

        {onDeleted && (
          <button type="button" className="wl-btn wl-btn-ghost" onClick={async () => {
            if (!confirm("Удалить страницу? Вложенные страницы также будут удалены. Действие необратимо.")) return;
            await deletePage(page.id);
            globalThis.dispatchEvent(new CustomEvent("wiki-tree-changed"));
            onDeleted();
          }} style={{ fontSize: 11, color: "var(--color-error)" }} title="Удалить">🗑</button>
        )}
      </div>

      {/* Cover */}
      <PageCover page={page} onPageUpdated={onPageUpdated} />

      {/* Title — Design Kit header: icon + title + description */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 4 }}>
        <button
          type="button"
          onClick={async () => {
            const icons = ["📄", "📋", "📊", "🎯", "📖", "🔥", "✨", "💡", "🚀", "📝", "🧠", "⭐"];
            const current = page.icon ?? "";
            const next = icons[(icons.indexOf(current) + 1) % icons.length];
            await patchPageMeta(page.id, { icon: next });
            const updated = { ...page, icon: next };
            onPageUpdated(updated);
            globalThis.dispatchEvent(new CustomEvent("wiki-page-updated", { detail: updated }));
          }}
          style={{ fontSize: 28, background: "transparent", border: "none", cursor: "pointer", padding: 0, lineHeight: 1, marginTop: 2 }}
          title="Сменить иконку"
        >
          {page.icon || "📄"}
        </button>
        <div style={{ flex: 1 }}>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            style={{
              width: "100%",
              fontFamily: "var(--font-heading)",
              fontSize: 28,
              fontWeight: 500,
              lineHeight: "36px",
              padding: 0,
              border: "none",
              background: "transparent",
              color: "var(--color-text-primary)",
              outline: "none",
            }}
            placeholder="Новая страница"
          />
          <div style={{ fontSize: 13, color: "var(--color-text-tertiary)", marginTop: 2 }}>
            Добавить описание
          </div>
        </div>
      </div>
      <div style={{ height: 12 }} />

      {/* Editor */}
      <div
        style={{
          minHeight: 320,
          padding: "24px 16px",
          background: "var(--color-bg-primary)",
          borderRadius: "var(--radius-xl)",
          border: "1px solid var(--color-border)",
          transition: "box-shadow var(--transition-normal)",
        }}
        onPasteCapture={(event) => {
          const files = event.clipboardData?.files;
          if (!files?.length) return;
          const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
          if (imageFiles.length === 0) return;
          event.preventDefault();
          handleImageFiles(imageFiles);
        }}
        onDrop={(event) => {
          const files = event.dataTransfer?.files;
          if (!files?.length) return;
          const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
          if (imageFiles.length === 0) return;
          event.preventDefault();
          handleImageFiles(imageFiles);
        }}
        onDragOver={(event) => {
          const hasImage = Array.from(event.dataTransfer?.items ?? []).some((item) =>
            item.type.startsWith("image/")
          );
          if (hasImage) {
            event.preventDefault();
          }
        }}
      >
        {editor && (
          <>
            <EditorBubbleMenu
              editor={editor}
              onAiRewrite={() => {
                const sel = editor.state.doc.textBetween(
                  editor.state.selection.from,
                  editor.state.selection.to,
                  "\n"
                );
                if (sel.trim()) setAiAction({ action: "rewrite", text: sel });
              }}
              onComment={() => void handleSelectionComment()}
            />
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(event) => {
                const files = event.target.files;
                if (files?.length) {
                  handleImageFiles(files);
                }
                event.currentTarget.value = "";
              }}
            />
            <EditorContent editor={editor} />
          </>
        )}

        {aiAction && (
          <AiPanel
            action={aiAction.action}
            text={aiAction.text}
            onInsert={(text) => {
              if (editor) {
                const html = markdownToHtml(text);
                if (!editor.state.selection.empty) {
                  editor.chain().focus().deleteSelection().insertContent(html).run();
                } else {
                  editor.chain().focus().insertContent(html).run();
                }
              }
            }}
            onClose={() => setAiAction(null)}
          />
        )}
      </div>
    </div>
  );
}

const COVER_GRADIENTS = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)",
];

function PageCover({
  page,
  onPageUpdated,
}: {
  page: { id: string; coverType?: string | null; coverValue?: string | null };
  onPageUpdated: (p: any) => void;
}) {
  const ct = page.coverType;
  const cv = page.coverValue;

  async function setCover(type: string, value: string) {
    await patchPageMeta(page.id, { coverType: type, coverValue: value });
    onPageUpdated({ ...page, coverType: type, coverValue: value });
  }

  async function removeCover() {
    await patchPageMeta(page.id, { coverType: "", coverValue: "" });
    onPageUpdated({ ...page, coverType: null, coverValue: null });
  }

  if (ct === "gradient" && cv) {
    return (
      <div
        style={{
          height: 140,
          borderRadius: "var(--radius-lg)",
          background: cv,
          marginBottom: 16,
          position: "relative",
          cursor: "pointer",
        }}
        onClick={() => {
          const idx = COVER_GRADIENTS.indexOf(cv);
          const next = COVER_GRADIENTS[(idx + 1) % COVER_GRADIENTS.length];
          setCover("gradient", next);
        }}
        title="Клик — сменить обложку"
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); removeCover(); }}
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            background: "rgba(0,0,0,0.3)",
            color: "#fff",
            border: "none",
            borderRadius: "var(--radius-sm)",
            padding: "3px 8px",
            cursor: "pointer",
            fontSize: 11,
          }}
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setCover("gradient", COVER_GRADIENTS[0])}
      style={{
        display: "block",
        width: "100%",
        padding: "8px 0",
        marginBottom: 8,
        background: "transparent",
        border: "none",
        cursor: "pointer",
        fontSize: 12,
        color: "var(--color-text-tertiary)",
        textAlign: "left",
      }}
    >
      + Добавить обложку
    </button>
  );
}
