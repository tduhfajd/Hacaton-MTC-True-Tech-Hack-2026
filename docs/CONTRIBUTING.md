# WikiLive — Руководство разработчика

## Стек технологий

| Слой | Технологии | Версии |
|------|-----------|--------|
| Frontend | React, TypeScript, Vite, TipTap 2, Y.js | React 18, TS 5.6, Vite 5 |
| Backend | Spring Boot, Java, JPA, PostgreSQL | Spring Boot 3.3, Java 21, PG 16 |
| Collab | Node.js, Hocuspocus | Node 20, Hocuspocus 2 |
| Infra | Docker Compose, Nginx | Docker 24+ |

## Структура кода

### Backend (`backend/`)

```
src/main/java/com/wikilive/
├── WikiLiveApplication.java     # Entry point
├── config/WebConfig.java        # CORS
├── controller/
│   ├── PageController.java      # CRUD страниц
│   ├── TablesController.java    # BFF прокси к MWS Tables
│   ├── AiController.java       # AI endpoints + SSE streaming
│   ├── CommentController.java  # Комментарии
│   ├── CollabController.java   # CRDT-состояние (GET/PUT/DELETE)
│   └── SearchController.java   # Поиск
├── service/
│   ├── PageService.java         # Бизнес-логика страниц, версий
│   ├── LinkIndexService.java    # Индексация wiki-ссылок
│   ├── TablesProxyService.java  # BFF к MWS Tables API
│   └── AiService.java          # MWS GPT (chat + streaming)
├── model/
│   ├── WikiPage.java            # Страница
│   ├── PageVersion.java         # Версия страницы
│   ├── PageLink.java            # Связь (from → to)
│   ├── Comment.java             # Комментарий
│   └── CollabState.java         # Y.js CRDT-состояние
├── repo/                        # Spring Data JPA репозитории
└── dto/                         # Request/Response DTOs
```

### Frontend (`frontend/src/`)

```
├── api.ts                       # Все API-вызовы + типы
├── App.tsx                      # Router, Layout
├── components/
│   ├── editor/
│   │   ├── PageEditor.tsx       # Главный компонент редактора
│   │   ├── EditorBubbleMenu.tsx # Плавающее меню при выделении
│   │   ├── AiPanel.tsx          # AI-панель с SSE стримингом
│   │   ├── EmbeddedTableView.tsx # Живая таблица MWS
│   │   ├── TablePickerModal.tsx  # Двухшаговый picker
│   │   ├── extensions/
│   │   │   ├── embeddedTable.ts  # TipTap Node
│   │   │   ├── calloutBlock.ts   # Callout Node
│   │   │   ├── wikiLink.ts       # Wiki Link Mark
│   │   │   ├── slashCommand.tsx   # Slash-menu
│   │   │   └── mentionSuggestion.tsx # @mentions
│   │   └── ...
│   ├── sidebar/
│   │   ├── Sidebar.tsx           # Навигация, избранное, недавние
│   │   ├── VersionsPanel.tsx     # Версии + visual diff
│   │   └── CommentsPanel.tsx     # Комментарии
│   ├── SearchPalette.tsx         # Cmd+Shift+P палитра
│   └── SlashMenu.tsx             # UI slash-меню
├── pages/
│   ├── PageList.tsx              # Список страниц + шаблоны
│   └── PageEditorView.tsx        # Обёртка редактора + sidebar
├── hooks/useWikiCollab.ts        # Y.js + Hocuspocus hook
├── hooks/useOfflineSync.ts       # Flush sync queue + conflict draft recovery
└── lib/
    ├── draftStore.ts             # IndexedDB: drafts, cache, sync queue, conflict drafts
    ├── exportMarkdown.ts         # MD + PDF экспорт
    ├── markdownToHtml.ts         # Markdown → HTML конвертер
    ├── textDiff.ts               # Visual word diff
    ├── collabIdentity.ts         # Имя + цвет пользователя
    └── collabUrl.ts              # Формирование URL collab-сервера
```

## Конвенции

### Git

- Ветка `main` — стабильная версия
- Коммиты на русском или английском
- Формат: `feat: описание` / `fix: описание` / `docs: описание`

### Код

- **Backend:** Java стандартные конвенции, record DTOs
- **Frontend:** функциональные компоненты, TypeScript strict mode
- **CSS:** CSS-переменные из Design Kit, без CSS-фреймворков

### API

- REST, JSON
- `kebab-case` в URL
- UUID для идентификаторов
- Optimistic locking через `revision`
- Комментарии всегда адресуются в границе `pageId + commentId`
- Табличный BFF не должен silently подменять live integration demo-ответом при `MOCK_TABLES=false`
