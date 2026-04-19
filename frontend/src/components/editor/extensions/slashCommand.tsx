import { Extension } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import tippy, { type Instance } from "tippy.js";
import { SlashMenu, type SlashMenuItem } from "../SlashMenu";

export type AiSlashAction = "complete" | "summarize" | "rewrite" | "translate" | "from-table" | "explain" | "humanize";

export type SlashCommandOptions = {
  onInsertTable: () => void;
  onInsertPageLink: () => void;
  onInsertImage: () => void;
  onInsertBinding: () => void;
  onInsertAsk: () => void;
  onExtractTasks: () => void;
  onAiAction: (action: AiSlashAction) => void;
};

function insertCodeBlockWithParagraph(ed: any) {
  const { from, to, empty } = ed.state.selection;
  const text = empty ? "" : ed.state.doc.textBetween(from, to, "\n");
  ed.chain()
    .focus()
    .insertContentAt({ from, to }, [
      {
        type: "codeBlock",
        content: text ? [{ type: "text", text }] : [],
      },
      { type: "paragraph" },
    ])
    .run();
}

function buildSlashItems(
  query: string,
  onInsertTable: () => void,
  onInsertPageLink: () => void,
  onInsertImage: () => void,
  onInsertBinding: () => void,
  onInsertAsk: () => void,
  onExtractTasks: () => void,
  onAiAction: (action: AiSlashAction) => void
): SlashMenuItem[] {
  const q = query.toLowerCase();
  const all: SlashMenuItem[] = [
    {
      title: "Заголовок 1",
      description: "Крупный заголовок",
      aliases: ["heading", "h1", "заголовок"],
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      title: "Заголовок 2",
      description: "Средний заголовок",
      aliases: ["heading", "h2"],
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      title: "Заголовок 3",
      description: "Мелкий заголовок",
      aliases: ["heading", "h3"],
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      title: "Маркированный список",
      description: "Bullet list",
      aliases: ["list", "bullet", "ul", "список"],
      run: (ed) => void ed.chain().focus().toggleBulletList().run(),
    },
    {
      title: "Нумерованный список",
      description: "Ordered list",
      aliases: ["list", "ordered", "ol", "число"],
      run: (ed) => void ed.chain().focus().toggleOrderedList().run(),
    },
    {
      title: "Цитата",
      description: "Blockquote",
      aliases: ["quote", "цитата"],
      run: (ed) => void ed.chain().focus().toggleBlockquote().run(),
    },
    {
      title: "Разделитель",
      description: "Horizontal rule",
      aliases: ["hr", "divider", "line", "линия"],
      run: (ed) => void ed.chain().focus().setHorizontalRule().run(),
    },
    {
      title: "Обычный текст",
      description: "Paragraph",
      aliases: ["text", "paragraph", "текст", "параграф"],
      run: (ed) => void ed.chain().focus().setParagraph().run(),
    },
    {
      title: "Блок кода",
      description: "Многострочный код",
      aliases: ["code", "codeblock", "код"],
      run: (ed) => void insertCodeBlockWithParagraph(ed),
    },
    {
      title: "Инлайн-код",
      description: "Код в строке",
      aliases: ["inline", "code", "код"],
      run: (ed) => void ed.chain().focus().toggleCode().run(),
    },
    {
      title: "Выноска (инфо)",
      description: "Callout info — подсказка",
      aliases: ["callout", "info", "tip", "подсказка"],
      run: (ed) => void ed.chain().focus().setCallout({ type: "info" }).run(),
    },
    {
      title: "Выноска (внимание)",
      description: "Callout warning — предупреждение",
      aliases: ["callout", "warning", "warn", "внимание"],
      run: (ed) => void ed.chain().focus().setCallout({ type: "warning" }).run(),
    },
    {
      title: "Выноска (успех)",
      description: "Callout success",
      aliases: ["callout", "success", "ok", "успех"],
      run: (ed) => void ed.chain().focus().setCallout({ type: "success" }).run(),
    },
    {
      title: "Выноска (ошибка)",
      description: "Callout error",
      aliases: ["callout", "error", "danger", "ошибка"],
      run: (ed) => void ed.chain().focus().setCallout({ type: "error" }).run(),
    },
    {
      title: "Таблица MWS",
      description: "Вставить блок с данными из MWS Tables",
      aliases: ["table", "mws", "таблица", "данные"],
      run: () => onInsertTable(),
    },
    {
      title: "Live-биндинг",
      description: "Инлайн-число из MWS Tables: count/sum/avg/min/max",
      aliases: ["binding", "live", "биндинг", "метрика", "count", "kpi"],
      run: () => onInsertBinding(),
    },
    {
      title: "Ask: вопрос к таблице",
      description: "/ask — спросить таблицу на естественном языке",
      aliases: ["ask", "nl", "вопрос", "ai-таблица", "query", "natural"],
      run: () => onInsertAsk(),
    },
    {
      title: "Извлечь задачи",
      description: "/extract-tasks — AI найдёт action items и создаст строки в MWS Tables",
      aliases: ["extract", "tasks", "actionitems", "задачи", "action", "todo", "todos"],
      run: () => onExtractTasks(),
    },
    {
      title: "Изображение",
      description: "Вставить изображение в статью",
      aliases: ["image", "img", "photo", "картинка", "фото"],
      run: () => onInsertImage(),
    },
    {
      title: "Ссылка на страницу",
      description: "Wiki-ссылка на другую страницу",
      aliases: ["link", "page", "wiki", "ссылка", "страница"],
      run: () => onInsertPageLink(),
    },
    {
      title: "AI: Продолжить",
      description: "/ai continue — AI дописывает текст",
      aliases: ["ai", "continue", "complete", "продолжить", "дописать"],
      run: () => onAiAction("complete"),
    },
    {
      title: "AI: Саммари",
      description: "/ai summarize — краткое содержание страницы",
      aliases: ["ai", "summary", "summarize", "саммари", "итог"],
      run: () => onAiAction("summarize"),
    },
    {
      title: "AI: Переписать",
      description: "/ai rewrite — улучшить стиль текста",
      aliases: ["ai", "rewrite", "переписать", "улучшить"],
      run: () => onAiAction("rewrite"),
    },
    {
      title: "AI: Перевод",
      description: "/ai translate — перевести текст",
      aliases: ["ai", "translate", "перевод", "перевести"],
      run: () => onAiAction("translate"),
    },
    {
      title: "AI: Отчёт по таблице",
      description: "/ai from-table — генерация текста по данным таблицы",
      aliases: ["ai", "table", "report", "отчёт", "анализ"],
      run: () => onAiAction("from-table"),
    },
    {
      title: "AI: Объяснить",
      description: "/ai explain — объяснить выделенный текст",
      aliases: ["ai", "explain", "объяснить", "разъяснить"],
      run: () => onAiAction("explain"),
    },
    {
      title: "AI: Humanizer",
      description: "/ai humanize — убрать AI-шаблоны, сделать текст живым",
      aliases: ["ai", "humanize", "human", "живой"],
      run: () => onAiAction("humanize"),
    },
  ];
  return all.filter(
    (i) =>
      i.title.toLowerCase().includes(q) ||
      (i.description && i.description.toLowerCase().includes(q)) ||
      (i.aliases && i.aliases.some((a) => a.includes(q)))
  );
}

export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: "slashCommand",

  addOptions() {
    return {
      onInsertTable: () => {},
      onInsertPageLink: () => {},
      onInsertImage: () => {},
      onInsertBinding: () => {},
      onInsertAsk: () => {},
      onExtractTasks: () => {},
      onAiAction: () => {},
    };
  },

  addProseMirrorPlugins() {
    const onInsertTable = this.options.onInsertTable;
    const onInsertPageLink = this.options.onInsertPageLink;
    const onInsertImage = this.options.onInsertImage;
    const onInsertBinding = this.options.onInsertBinding;
    const onInsertAsk = this.options.onInsertAsk;
    const onExtractTasks = this.options.onExtractTasks;
    const onAiAction = this.options.onAiAction;

    return [
      Suggestion({
        editor: this.editor,
        char: "/",
        pluginKey: new PluginKey("slashWiki"),
        allow: () => true,
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run(editor);
        },
        items: ({ query }) =>
          buildSlashItems(
            query,
            onInsertTable,
            onInsertPageLink,
            onInsertImage,
            onInsertBinding,
            onInsertAsk,
            onExtractTasks,
            onAiAction
          ),
        render: () => {
          let component: ReactRenderer | null = null;
          let popup: Instance | null = null;

          return {
            onStart: (props) => {
              component = new ReactRenderer(SlashMenu, {
                props,
                editor: props.editor,
              });
              const el = component.element;
              popup = tippy(document.body, {
                getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(0, 0, 0, 0),
                appendTo: () => document.body,
                content: el,
                showOnCreate: true,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start",
              });
            },
            onUpdate(props) {
              component?.updateProps(props);
              popup?.setProps({
                getReferenceClientRect: () => props.clientRect?.() ?? new DOMRect(0, 0, 0, 0),
              });
            },
            onKeyDown(props) {
              if (props.event.key === "Escape") {
                popup?.hide();
                return true;
              }
              const ref = component?.ref as { onKeyDown?: (p: { event: KeyboardEvent }) => boolean } | undefined;
              return ref?.onKeyDown?.(props) ?? false;
            },
            onExit() {
              popup?.destroy();
              component?.destroy();
              popup = null;
              component = null;
            },
          };
        },
      }),
    ];
  },
});
