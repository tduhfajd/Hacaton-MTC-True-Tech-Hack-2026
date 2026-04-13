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
  onAiAction: (action: AiSlashAction) => void
): SlashMenuItem[] {
  const q = query.toLowerCase();
  const all: SlashMenuItem[] = [
    {
      title: "Заголовок 1",
      description: "Крупный заголовок",
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      title: "Заголовок 2",
      description: "Средний заголовок",
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      title: "Заголовок 3",
      description: "Мелкий заголовок",
      run: (ed) => void ed.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      title: "Маркированный список",
      description: "Bullet list",
      run: (ed) => void ed.chain().focus().toggleBulletList().run(),
    },
    {
      title: "Нумерованный список",
      description: "Ordered list",
      run: (ed) => void ed.chain().focus().toggleOrderedList().run(),
    },
    {
      title: "Цитата",
      description: "Blockquote",
      run: (ed) => void ed.chain().focus().toggleBlockquote().run(),
    },
    {
      title: "Разделитель",
      description: "Horizontal rule",
      run: (ed) => void ed.chain().focus().setHorizontalRule().run(),
    },
    {
      title: "Обычный текст",
      description: "Paragraph",
      run: (ed) => void ed.chain().focus().setParagraph().run(),
    },
    {
      title: "Блок кода",
      description: "Многострочный код",
      run: (ed) => void insertCodeBlockWithParagraph(ed),
    },
    {
      title: "Инлайн-код",
      description: "Код в строке",
      run: (ed) => void ed.chain().focus().toggleCode().run(),
    },
    {
      title: "Выноска (инфо)",
      description: "Callout info — подсказка",
      run: (ed) => void ed.chain().focus().setCallout({ type: "info" }).run(),
    },
    {
      title: "Выноска (внимание)",
      description: "Callout warning — предупреждение",
      run: (ed) => void ed.chain().focus().setCallout({ type: "warning" }).run(),
    },
    {
      title: "Выноска (успех)",
      description: "Callout success",
      run: (ed) => void ed.chain().focus().setCallout({ type: "success" }).run(),
    },
    {
      title: "Выноска (ошибка)",
      description: "Callout error",
      run: (ed) => void ed.chain().focus().setCallout({ type: "error" }).run(),
    },
    {
      title: "Таблица MWS",
      description: "Вставить блок с данными из MWS Tables",
      run: () => onInsertTable(),
    },
    {
      title: "Изображение",
      description: "Вставить изображение в статью",
      run: () => onInsertImage(),
    },
    {
      title: "Ссылка на страницу",
      description: "Wiki-ссылка на другую страницу",
      run: () => onInsertPageLink(),
    },
    {
      title: "AI: Продолжить",
      description: "/ai continue — AI дописывает текст",
      run: () => onAiAction("complete"),
    },
    {
      title: "AI: Саммари",
      description: "/ai summarize — краткое содержание страницы",
      run: () => onAiAction("summarize"),
    },
    {
      title: "AI: Переписать",
      description: "/ai rewrite — улучшить стиль текста",
      run: () => onAiAction("rewrite"),
    },
    {
      title: "AI: Перевод",
      description: "/ai translate — перевести текст",
      run: () => onAiAction("translate"),
    },
    {
      title: "AI: Отчёт по таблице",
      description: "/ai from-table — генерация текста по данным таблицы",
      run: () => onAiAction("from-table"),
    },
    {
      title: "AI: Объяснить",
      description: "/ai explain — объяснить выделенный текст",
      run: () => onAiAction("explain"),
    },
    {
      title: "AI: Humanizer",
      description: "/ai humanize — убрать AI-шаблоны, сделать текст живым",
      run: () => onAiAction("humanize"),
    },
  ];
  return all.filter(
    (i) =>
      i.title.toLowerCase().includes(q) ||
      (i.description && i.description.toLowerCase().includes(q))
  );
}

export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: "slashCommand",

  addOptions() {
    return {
      onInsertTable: () => {},
      onInsertPageLink: () => {},
      onInsertImage: () => {},
      onAiAction: () => {},
    };
  },

  addProseMirrorPlugins() {
    const onInsertTable = this.options.onInsertTable;
    const onInsertPageLink = this.options.onInsertPageLink;
    const onInsertImage = this.options.onInsertImage;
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
        items: ({ query }) => buildSlashItems(query, onInsertTable, onInsertPageLink, onInsertImage, onAiAction),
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
