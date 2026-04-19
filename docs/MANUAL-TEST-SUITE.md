# WikiLive Manual Test Suite

Полный набор ручных тестов для команды перед сдачей проекта.

Цель документа:
- дать команде единый QA/UAT пакет;
- покрыть все пользовательские сценарии из `WikiLive`;
- зафиксировать positive, negative и resilience-проверки;
- позволить распределить тесты между несколькими людьми без потери покрытия.

Связанный use case inventory:

- [USE-CASE-INVENTORY.md](./USE-CASE-INVENTORY.md)

---

## 1. Как пользоваться этим документом

### 1.1 Режимы прогона

Рекомендуется три режима:

| Режим | Когда использовать | Что входит |
|---|---|---|
| `Smoke` | Перед каждым демо/фикс-пушем | Только `P0` тесты |
| `Regression` | Перед финальной сдачей | Все `P0` + `P1` |
| `Full Manual Sweep` | Финальный командный прогон | Все тесты из документа, включая `P2` и negative/resilience |

### 1.2 Роли в команде

Минимально удобно делить так:

| Роль | Зона |
|---|---|
| `QA-1` | Pages, editor, navigation |
| `QA-2` | Tables, AI, export |
| `QA-3` | Comments, versions, graph |
| `QA-4` | Offline, conflict, collaboration, restart scenarios |

### 1.3 Обязательные условия перед стартом

1. Поднять стек:

```bash
docker compose up --build -d
docker compose ps
curl http://localhost:3000/actuator/health
curl http://localhost:1234/health
curl http://localhost:3000/api/tables
```

2. Открыть приложение: `http://localhost:3000`
3. Подготовить:
   - основной браузер;
   - `Incognito` или второй браузер для collab/conflict;
   - DevTools для offline mode;
   - уникальный суффикс для тестовых данных, например `qa-2026-04-13-ab`.

### 1.4 Правило оформления результатов

Для каждого test case фиксировать:

- `Pass` / `Fail` / `Blocked`
- краткий комментарий
- при `Fail`:
  - шаг, на котором упало
  - фактический результат
  - screenshot/видео при возможности
  - console/network evidence, если есть

---

## 2. Тестовые данные

Использовать повторяемые маркеры:

| Тип | Значение |
|---|---|
| Новый title | `QA Page qa-2026-04-13-ab` |
| Новый body marker | `body-marker qa-2026-04-13-ab` |
| Новый comment | `comment qa-2026-04-13-ab` |
| Новое значение table cell | `table-edit qa-2026-04-13-ab` |
| AI prompt marker | `ai-marker qa-2026-04-13-ab` |

---

## 3. Test Cases

## A. Pages, Sidebar, Templates

### TC-001: Открытие списка страниц и sidebar

- Priority: `P0`
- Covers: `UC-PG-01`, `UC-PG-16`
- Preconditions:
  - приложение открыто на `http://localhost:3000`

#### Steps

1. Открыть главную страницу.
2. Проверить наличие sidebar.
3. Проверить наличие секций `Страницы`, `Избранное`, `Недавние`.
4. Проверить список страниц в центральной области.

#### Expected Result

- Главная страница открывается без ошибок.
- Sidebar виден.
- Есть кнопка `+ Новая страница`.
- В sidebar есть список recent pages.
- Если есть favorites, они отображаются отдельно.
- Нет пустого белого экрана, infinite spinner или console-visible crash.

### TC-002: Открытие страницы из списка

- Priority: `P0`
- Covers: `UC-PG-02`
- Preconditions:
  - открыта главная страница

#### Steps

1. Кликнуть по любой существующей странице в списке.
2. Дождаться загрузки editor view.

#### Expected Result

- Происходит переход на route `/page/{id}`.
- Показывается title страницы.
- Показывается статус редактора и боковые вкладки.
- Контент страницы загружен.

### TC-003: Создание пустой страницы

- Priority: `P0`
- Covers: `UC-PG-03`

#### Steps

1. На главной странице нажать `+ Новая страница`.
2. Дождаться перехода в editor.

#### Expected Result

- Создаётся новая страница.
- Открывается editor route новой страницы.
- Title доступен для редактирования.
- В списке страниц после возврата/refresh новая страница присутствует.

### TC-004: Создание страницы из шаблонов

- Priority: `P1`
- Covers: `UC-PG-04`, `UC-PG-05`, `UC-PG-06`, `UC-PG-07`

#### Steps

Повторить для каждой кнопки-шаблона:

1. На главной странице нажать кнопку `📋`.
2. Убедиться, что открылась страница с шаблоном `Meeting Notes`.
3. Вернуться на главную и повторить для:
   - `📖`
   - `🎯`
   - `📊`

#### Expected Result

- Каждая кнопка создаёт новую страницу.
- В тело страницы подставляется соответствующая стартовая структура.
- Для шаблонной страницы устанавливается ожидаемый title.
- Иконка шаблона сохраняется в meta страницы, если предусмотрена.

### TC-005: Редактирование title страницы

- Priority: `P0`
- Covers: `UC-PG-08`

#### Steps

1. Открыть любую тестовую страницу.
2. В title field ввести новый заголовок `QA Page qa-2026-04-13-ab`.
3. Дождаться autosave.
4. Обновить страницу браузера.

#### Expected Result

- Новый title отображается сразу.
- После autosave title не откатывается.
- После refresh title остаётся новым.
- В списке/sidebars страница показывается с новым названием.

### TC-006: Удаление страницы

- Priority: `P0`
- Covers: `UC-PG-11`
- Preconditions:
  - есть заведомо тестовая страница, которую можно удалить

#### Steps

1. Открыть тестовую страницу.
2. Нажать кнопку удаления страницы.
3. Подтвердить удаление, если UI запросит подтверждение.
4. Вернуться в список страниц.

#### Expected Result

- Страница удаляется без UI-crash.
- Пользователь больше не видит страницу в списке/недавних.
- Прямое открытие этой страницы больше невозможно или даёт корректный not-found flow.

### TC-007: Toggle `favorite`

- Priority: `P1`
- Covers: `UC-PG-12`, `UC-PG-13`

#### Steps

1. Открыть страницу.
2. Нажать кнопку `★/☆`.
3. Проверить появление страницы в секции `Избранное`.
4. Нажать кнопку ещё раз.

#### Expected Result

- После первого toggle страница становится favorite.
- В sidebar появляется/обновляется запись в секции `Избранное`.
- После второго toggle страница пропадает из favorites.

### TC-008: Cover add/change/remove

- Priority: `P2`
- Covers: `UC-PG-14`, `UC-PG-15`

#### Steps

1. Открыть страницу без обложки.
2. Нажать `+ Добавить обложку`.
3. Выбрать любой доступный вариант.
4. Проверить отображение cover.
5. Сменить cover.
6. Удалить cover.

#### Expected Result

- Обложка появляется в header страницы.
- После смены отображается новая обложка.
- После удаления страница возвращается в состояние без cover.
- После refresh состояние сохраняется.

## B. Editor, Formatting, Links, Shortcuts

### TC-009: Autosave тела страницы

- Priority: `P0`
- Covers: `UC-PG-09`

#### Steps

1. Открыть страницу.
2. В body добавить текст `body-marker qa-2026-04-13-ab`.
3. Ничего не нажимать 2-3 секунды.

#### Expected Result

- Статус проходит через `Несохранённые изменения` / `Сохранение` / `Сохранено`.
- Revision увеличивается.
- После refresh текст остаётся.

### TC-010: Принудительное сохранение через горячую клавишу

- Priority: `P1`
- Covers: `UC-PG-10`

#### Steps

1. Открыть страницу.
2. Изменить текст.
3. Нажать `Cmd+S` или `Ctrl+S`.

#### Expected Result

- Срабатывает сохранение.
- Браузер не открывает свой native save dialog.
- Страница переходит в `Сохранено`.

### TC-011: Slash-menu open/filter/execute

- Priority: `P0`
- Covers: `UC-ED-01`, `UC-ED-02`, `UC-ED-03`

#### Steps

1. Поставить курсор в body.
2. Ввести `/`.
3. Убедиться, что открылся slash-menu.
4. Ввести часть команды, например `hea`.
5. Выбрать `Заголовок 2`.
6. Повторить сценарий для:
   - маркированного списка
   - нумерованного списка
   - цитаты
   - разделителя

#### Expected Result

- Slash-menu открывается рядом с курсором.
- Список фильтруется по введённому тексту.
- Выбранная команда реально вставляет нужный block/node.

### TC-012: Code formatting

- Priority: `P1`
- Covers: `UC-ED-04`

#### Steps

1. Через slash-menu вставить `Блок кода`.
2. Ввести многострочный текст.
3. Выделить часть обычного текста.
4. Применить inline-code через bubble menu или `Cmd+E`.

#### Expected Result

- Code block отображается как отдельный блок.
- Inline code применяет monospaced/code-style к выделенному тексту.

### TC-013: Callout blocks

- Priority: `P1`
- Covers: `UC-ED-05`

#### Steps

1. Через slash-menu поочерёдно вставить:
   - `Callout info`
   - `Callout warning`
   - `Callout success`
   - `Callout error`

#### Expected Result

- Каждый callout рендерится визуально отличимо.
- У каждого типа свой цвет/иконка.
- После сохранения и refresh блоки не ломаются.

### TC-014: Bubble formatting

- Priority: `P0`
- Covers: `UC-ED-06`

#### Steps

1. Выделить текст.
2. Применить в bubble menu:
   - bold
   - italic
   - underline
   - highlight
3. Снять и повторно поставить выделение.

#### Expected Result

- Bubble menu появляется только на выделении.
- Форматирование применяется к тексту.
- После сохранения и refresh форматирование сохраняется.

### TC-015: Keyboard shortcuts help

- Priority: `P2`
- Covers: `UC-ED-07`, `UC-ED-08`

#### Steps

1. Нажать shortcut открытия списка горячих клавиш.
2. Просмотреть модалку.

#### Expected Result

- Модалка открывается.
- Содержит основные shortcuts проекта.
- Закрывается без побочных эффектов.

### TC-016: Wiki-link через picker

- Priority: `P0`
- Covers: `UC-ED-09`

#### Steps

1. На странице вставить ссылку на другую существующую страницу через page picker.
2. Сохранить страницу.
3. Кликнуть по ссылке.

#### Expected Result

- В документ вставляется wiki-link.
- Клик по ссылке ведёт на целевую страницу.
- На целевой странице появляется backlink на исходную страницу.

### TC-017: Wiki-link через `[[...]]`

- Priority: `P0`
- Covers: `UC-ED-10`

#### Steps

1. В body ввести `[[`.
2. Дождаться suggestion.
3. Выбрать страницу из списка.

#### Expected Result

- Открывается suggestion list.
- Выбранная страница превращается в wiki-link.
- После сохранения link продолжает работать.

### TC-018: Mention/autocomplete flow

- Priority: `P2`
- Covers: `UC-ED-11`

#### Steps

1. Ввести trigger для mention/autocomplete.
2. Выбрать страницу из списка.

#### Expected Result

- Suggestion list открывается.
- Выбранное значение вставляется без артефактов.

## C. Search, Graph, Backlinks, TOC

### TC-019: Search palette по title и body

- Priority: `P0`
- Covers: `UC-NAV-01`, `UC-NAV-02`, `UC-NAV-03`

#### Steps

1. Открыть palette через `Cmd+Shift+P`.
2. Ввести часть title существующей страницы.
3. Открыть найденную страницу.
4. Снова открыть palette.
5. Ввести слово, которое есть в тексте страницы, но не в title.

#### Expected Result

- Palette открывается и закрывается корректно.
- Страница находится по заголовку.
- При поиске по body отображается совпадение по тексту страницы.

### TC-020: Search palette по таблице и созданию страницы

- Priority: `P1`
- Covers: `UC-NAV-04`, `UC-NAV-05`, `UC-TBL-11`

#### Steps

1. Открыть palette.
2. Найти таблицу по имени.
3. Выбрать результат типа `Таблица`.
4. Проверить hint на главной.
5. Снова открыть palette.
6. Ввести новый уникальный query.
7. Нажать `Enter` на `+ Создать`.

#### Expected Result

- При выборе таблицы пользователь возвращается на страницу со вспомогательным hint.
- При создании из palette появляется новая страница с ожидаемым title.

### TC-021: Graph modal и навигация по узлу

- Priority: `P1`
- Covers: `UC-NAV-06`, `UC-NAV-07`, `UC-NAV-08`

#### Steps

1. Открыть граф из header.
2. Проверить заголовок `Граф знаний`.
3. Навести мышь на любой узел.
4. Кликнуть по узлу.

#### Expected Result

- Граф открывается как modal.
- В header модалки видна статистика по узлам/связям.
- На hover показывается tooltip.
- По клику происходит переход на страницу выбранного узла.

### TC-022: Backlinks panel

- Priority: `P1`
- Covers: `UC-NAV-09`
- Preconditions:
  - есть хотя бы одна страница, которая ссылается на текущую

#### Steps

1. Открыть страницу, на которую есть входящая ссылка.
2. Перейти на вкладку backlinks.

#### Expected Result

- В панели отображаются страницы-источники backlink.
- Список не пустой.
- Переход по backlink возможен.

### TC-023: Table of contents

- Priority: `P1`
- Covers: `UC-NAV-10`

#### Steps

1. Открыть страницу с несколькими заголовками.
2. Переключиться на вкладку `TOC`.
3. Кликнуть по одному из пунктов.

#### Expected Result

- В TOC отображаются заголовки документа.
- Клик скроллит/переводит фокус к нужной секции.

## D. Tables / MWS Integration

### TC-024: Вставка Grid table через picker

- Priority: `P0`
- Covers: `UC-TBL-01`, `UC-TBL-02`, `UC-TBL-03`

#### Steps

1. Открыть страницу.
2. Вызвать slash-menu `/table`.
3. Выбрать таблицу.
4. Выбрать представление типа `Grid`.

#### Expected Result

- Открывается двухшаговый picker.
- После выбора таблица встраивается в документ.
- Видны колонки, строки и footer таблицы.

### TC-025: Вставка Gallery и Kanban view

- Priority: `P1`
- Covers: `UC-TBL-04`, `UC-TBL-05`

#### Steps

1. Повторить вставку таблицы.
2. Выбрать `Gallery` view.
3. Повторить вставку таблицы.
4. Выбрать `Kanban` view.

#### Expected Result

- `Gallery` отображается как карточки.
- `Kanban` отображается как колонки/lanes.
- View type не деградирует в пустой блок.

### TC-026: Переключение встроенной таблицы в визуализации

- Priority: `P1`
- Covers: `UC-TBL-05A`, `UC-TBL-05B`, `UC-TBL-05C`, `UC-TBL-05D`, `UC-TBL-12`

#### Steps

1. Открыть страницу со встроенной таблицей MWS.
2. В header блока таблицы нажать `Столбцы`.
3. Проверить, что блок стал bar-chart.
4. Переключить режим на `Линия`.
5. Переключить режим на `Кольцо`.
6. Если доступны селекты `Категория` и `Метрика`, сменить оба значения.
7. Обновить страницу браузера.

#### Expected Result

- Блок без перезагрузки переключается между `Таблица`, `Карточки`, `Канбан`, `Столбцы`, `Линия`, `Кольцо`.
- Для chart-режимов отображается визуализация, а не пустой контейнер.
- Если таблица не содержит числовых колонок, доступен fallback `Количество записей`.
- После выбора `Категория`/`Метрика` график перестраивается.
- После refresh сохраняется последний выбранный режим визуализации.

### TC-027: Сортировка таблицы

- Priority: `P1`
- Covers: `UC-TBL-06`

#### Steps

1. Открыть страницу с Grid table.
2. Кликнуть по заголовку сортируемой колонки три раза.

#### Expected Result

- Первый клик включает `asc`.
- Второй клик включает `desc`.
- Третий клик сбрасывает сортировку.
- UI остаётся отзывчивым.

### TC-028: Фильтрация таблицы

- Priority: `P1`
- Covers: `UC-TBL-07`

#### Steps

1. Открыть страницу с Grid table.
2. Применить фильтр по колонке, если UI предлагает это взаимодействие.
3. Очистить фильтр.

#### Expected Result

- Число строк меняется в соответствии с фильтром.
- Очистка возвращает исходный набор строк.

### TC-029: Inline-edit ячейки

- Priority: `P0`
- Covers: `UC-TBL-08`

#### Steps

1. Открыть страницу с Grid table.
2. Сделать двойной клик по editable ячейке.
3. Ввести `table-edit qa-2026-04-13-ab`.
4. Подтвердить edit.
5. Нажать `↻ Обновить`.

#### Expected Result

- Ячейка переходит в режим редактирования.
- После подтверждения видно новое значение.
- После refresh новое значение не исчезает.
- Нет падения блока таблицы.

### TC-030: Manual refresh таблицы

- Priority: `P1`
- Covers: `UC-TBL-09`

#### Steps

1. Открыть страницу с embedded table.
2. Нажать `↻ Обновить`.

#### Expected Result

- Таблица перечитывает данные.
- Footer/метка обновления меняется.
- Нет duplicate rows и UI-flicker, ведущего к поломке компонента.

### TC-030A: Несколько таблиц на странице

- Priority: `P2`
- Covers: `UC-TBL-10`

#### Steps

1. Вставить в одну страницу две разные таблицы.
2. Пролистать страницу.
3. Изменить ячейку в одной таблице.

#### Expected Result

- Оба table blocks существуют одновременно.
- Изменение одной таблицы не ломает вторую.

## E. AI

### TC-031: AI `complete`

- Priority: `P1`
- Covers: `UC-AI-02`, `UC-AI-09`, `UC-AI-10`, `UC-AI-11`

#### Steps

1. Открыть страницу с текстом.
2. Вызвать AI `complete`.
3. Дождаться стриминга ответа.
4. Нажать `Вставить`.
5. Повторить сценарий и вместо вставки закрыть панель.

#### Expected Result

- Ответ приходит стримингом, а не только в конце.
- При `Вставить` результат попадает в документ.
- При закрытии без вставки документ не меняется.

### TC-032: AI `summarize`

- Priority: `P1`
- Covers: `UC-AI-03`, `UC-AI-09`, `UC-AI-10`

#### Steps

1. Запустить `summarize` на странице или выделенном тексте.
2. Дождаться результата.
3. Вставить результат.

#### Expected Result

- Результат соответствует сценарию summary.
- Вставка работает корректно.

### TC-033: AI `rewrite`

- Priority: `P1`
- Covers: `UC-AI-04`, `UC-AI-09`, `UC-AI-10`

#### Steps

1. Выделить фрагмент текста.
2. Запустить `rewrite`.
3. Вставить результат.

#### Expected Result

- Результат относится к выделенному контенту.
- Вставка не ломает структуру документа.

### TC-034: AI `translate`

- Priority: `P1`
- Covers: `UC-AI-05`

#### Steps

1. Выделить текст.
2. Запустить `translate`.

#### Expected Result

- AI возвращает перевод, а не повтор исходного текста.

### TC-035: AI `explain`

- Priority: `P1`
- Covers: `UC-AI-06`

#### Steps

1. Выделить технический или сложный фрагмент.
2. Запустить `explain`.

#### Expected Result

- AI возвращает пояснение по выделенному тексту.

### TC-036: AI `humanize`

- Priority: `P1`
- Covers: `UC-AI-07`

#### Steps

1. Подготовить явно шаблонный/AI-похожий текст.
2. Запустить `humanize`.

#### Expected Result

- Стиль результата становится менее шаблонным.
- Смысл текста не теряется.

### TC-037: AI `from-table`

- Priority: `P0`
- Covers: `UC-AI-08`, `UC-AI-09`, `UC-AI-10`
- Preconditions:
  - на странице есть embedded table

#### Steps

1. Открыть страницу со встроенной таблицей.
2. Запустить `AI: Отчёт по таблице`.
3. Дождаться стриминга.
4. Вставить результат в страницу.

#### Expected Result

- AI-запрос уходит по данным embedded table, а не по пустому контексту.
- Ответ содержит выводы, основанные на табличных данных.
- Результат можно вставить в документ.

## F. Comments, Versions, Export

### TC-038: Create/resolve/reopen/delete comment

- Priority: `P0`
- Covers: `UC-CM-01`, `UC-CM-02`, `UC-CM-04`, `UC-CM-05`, `UC-CM-06`

#### Steps

1. Открыть панель комментариев.
2. Создать комментарий `comment qa-2026-04-13-ab`.
3. Нажать `Resolve`.
4. Нажать `Открыть`.
5. Удалить комментарий.

#### Expected Result

- Комментарий создаётся и появляется в списке.
- Resolve меняет его состояние.
- Re-open возвращает его в active state.
- Delete убирает комментарий из списка.

### TC-039: Comment from bubble action

- Priority: `P1`
- Covers: `UC-CM-03`

#### Steps

1. Выделить текст в редакторе.
2. Использовать bubble action создания комментария.
3. Ввести текст комментария.

#### Expected Result

- Комментарий создаётся из контекста выделенного текста.
- В UI нет конфликта между bubble flow и sidebar flow.

### TC-040: Versions list and detail

- Priority: `P0`
- Covers: `UC-VR-01`, `UC-VR-02`, `UC-VR-03`

#### Steps

1. Открыть панель версий.
2. Выбрать одну из ревизий.
3. Посмотреть detail screen.

#### Expected Result

- Список ревизий загружается.
- Видно `author`, `date`, `revision`.
- Detail screen показывает snapshot и visual diff с предыдущей версией.

### TC-041: Restore previous version

- Priority: `P0`
- Covers: `UC-VR-04`

#### Steps

1. Подготовить страницу минимум с двумя разными ревизиями.
2. В панели версий открыть одну из старых ревизий.
3. Нажать `Восстановить версию`.

#### Expected Result

- Текущий текст страницы меняется на restored content.
- Появляется новая revision, а не “откат без следа”.
- Страница остаётся рабочей после restore.

### TC-042: Markdown export

- Priority: `P1`
- Covers: `UC-EX-01`, `UC-EX-02`

#### Steps

1. Нажать `📋 MD`.
2. Проверить, что clipboard flow отрабатывает.
3. Нажать `↓ MD`.

#### Expected Result

- Markdown формируется без падения UI.
- Download инициируется корректно.
- Структура markdown соответствует основным block types.

### TC-043: PDF export

- Priority: `P1`
- Covers: `UC-EX-03`

#### Steps

1. Нажать `↓ PDF`.
2. Проверить print/PDF flow.

#### Expected Result

- Открывается print/PDF сценарий.
- В printable output нет критических визуальных артефактов.

## G. Reliability, Offline, Conflict, Collaboration

### TC-044: Cache-first загрузка

- Priority: `P1`
- Covers: `UC-RL-01`, `UC-RL-10`

#### Steps

1. Открыть страницу и дождаться загрузки.
2. Обновить страницу.

#### Expected Result

- Страница визуально открывается быстро.
- Контент не исчезает после refresh.

### TC-045: Offline editing и reconnect sync

- Priority: `P0`
- Covers: `UC-RL-02`, `UC-RL-03`

#### Steps

1. Открыть страницу.
2. В DevTools включить offline mode.
3. Изменить body текста, добавив `offline-marker qa-2026-04-13-ab`.
4. Подождать локальный autosave/draft-state.
5. Вернуть сеть.
6. Дождаться синхронизации.
7. Обновить страницу.

#### Expected Result

- При offline правки можно вводить.
- После reconnect изменения уходят на сервер автоматически.
- После refresh текст не теряется.

### TC-046: Conflict recovery

- Priority: `P0`
- Covers: `UC-RL-04`, `UC-RL-05`, `UC-RL-06`
- Preconditions:
  - страница открыта в двух клиентах

#### Steps

1. Открыть одну и ту же страницу в двух разных клиентах.
2. В клиенте A выключить сеть.
3. В клиенте B изменить и сохранить страницу.
4. В клиенте A изменить тот же контент локально.
5. Вернуть сеть в клиенте A.
6. Проверить conflict banner.
7. Нажать `Восстановить`.
8. Повторить сценарий и вместо этого выбрать `Отклонить`.

#### Expected Result

- Клиент A не теряет локальные правки silently.
- Появляется recoverable conflict draft banner.
- `Восстановить` возвращает локальный текст.
- `Отклонить` очищает draft осознанно, а не автоматически.

### TC-047: Real-time collaboration

- Priority: `P0`
- Covers: `UC-RL-07`, `UC-RL-08`

#### Steps

1. Открыть одну страницу в двух клиентах.
2. Печатать в клиенте A.
3. Наблюдать изменения в клиенте B.
4. Печатать в клиенте B.
5. Проверить наличие peer/cursor indicators.

#### Expected Result

- Изменения видны почти в реальном времени.
- Оба клиента продолжают работать без ручного refresh.
- Видны признаки второго участника.

### TC-048: Collab restart resilience

- Priority: `P0`
- Covers: `UC-RL-09`
- Preconditions:
  - страница открыта минимум в двух клиентах

#### Steps

1. Открыть страницу в двух клиентах.
2. Убедиться, что collab online.
3. В терминале выполнить:

```bash
docker compose restart collab
```

4. Подождать переподключение клиентов.
5. Проверить, что документ не обнулился.
6. Продолжить редактирование после reconnect.

#### Expected Result

- Клиенты переживают restart collab.
- Текст страницы не обнуляется.
- После reconnect live editing продолжается.

## H. Negative and Boundary Checks

### TC-049: Пустой комментарий не создаётся

- Priority: `P1`
- Covers: `UC-CM-02`

#### Steps

1. Открыть панель комментариев.
2. Оставить поле пустым.
3. Нажать кнопку отправки.

#### Expected Result

- Пустой комментарий не создаётся.
- UI не падает.

### TC-050: Пустой search query

- Priority: `P2`
- Covers: `UC-NAV-01`

#### Steps

1. Открыть palette с пустым query.

#### Expected Result

- Palette показывает базовый набор результатов и команд.
- Нет ошибки или пустого сломанного состояния.

### TC-051: AI from-table без таблицы на странице

- Priority: `P1`
- Covers: `UC-AI-08`

#### Steps

1. Открыть страницу без embedded tables.
2. Запустить `AI: Отчёт по таблице`.

#### Expected Result

- UI корректно сообщает, что на странице нет таблицы для анализа.
- Не отправляется бессмысленный AI request с пустым контекстом.

### TC-052: Restore на самой свежей версии

- Priority: `P2`
- Covers: `UC-VR-04`

#### Steps

1. Открыть detail самой свежей ревизии.
2. Нажать `Восстановить версию`, если UI это позволяет.

#### Expected Result

- Система либо корректно создаёт новую ревизию с тем же контентом, либо не предлагает бессмысленный restore.
- Нет ошибочного состояния в UI.

### TC-053: Обновление после reload/refresh

- Priority: `P1`
- Covers: `UC-PG-09`, `UC-TBL-08`, `UC-VR-04`

#### Steps

1. Изменить страницу.
2. Изменить ячейку таблицы.
3. Восстановить версию.
4. Обновить вкладку браузера.

#### Expected Result

- Все изменения отражают durable state после reload.
- Ничто не “исчезает” из-за client-only state.

### TC-054: Collab crash test и offline recovery (A4)

- Priority: `P0`
- Covers: `UC-CL-01`, `UC-CL-02`, `UC-CL-03`
- Scenario: имитируем падение collab-сервера и проверяем, что редактор остаётся рабочим, UX честно сообщает о состоянии и восстанавливается автоматически.

#### Preconditions

- Стек запущен (`docker compose up -d`).
- Страница открыта в редакторе, в статус-баре горит `• Collab онлайн` (зелёная точка).

#### Steps

1. Ввести пару слов в редактор — убедиться, что `Сохранено · rev N` обновляется.
2. В терминале выполнить `docker compose stop collab`.
3. В течение 1–3 с статус-бар показывает `⟳ Переподключение…` (жёлтая точка).
4. Через ~5–15 с индикатор переходит в `● Оффлайн — правки сохраняются локально (попытки N)` и появляется жёлтый баннер `🔌 Collab-сервер недоступен — продолжайте редактировать…`.
5. Продолжить печатать в редакторе — текст применяется без ошибок, `Сохранено · rev N` растёт (REST autosave идёт напрямую в backend).
6. Выполнить `docker compose start collab` и дождаться старта (5–10 с).
7. Индикатор возвращается в `• Collab онлайн`; на ~4 с появляется info-баннер `✅ Соединение с collab-сервером восстановлено`.
8. Проверить, что контент на экране включает правки, сделанные в оффлайне.
9. Открыть вторую вкладку с этой же страницей и убедиться, что курсоры/awareness снова видны.

#### Expected Result

- Состояния `connecting → connected → reconnecting → offline → connected` отображаются честно и без «зависших» статусов.
- Потери правок нет: всё, что было напечатано в оффлайне, осталось в durable state.
- В логах `docker compose logs collab` видны структурированные JSON-события `listening`, `connect`, `disconnect`, `load_document`, `store_document`, `shutdown` с полями `doc`, `active`, `bytes`.
- После восстановления clients могут выполнять collaborative-редактирование (две вкладки видят изменения друг друга в реальном времени).

#### Edge-cases to record

- Если `attempts` растёт бесконечно без перехода в `offline`, зафиксировать backend/collab logs и сравнить с `OFFLINE_ATTEMPT_THRESHOLD` в `frontend/src/lib/collabStatus.ts`.
- Если recovery-баннер не появился — проверить, что `provider` успевает перейти в `connected` (ping backend: `curl http://localhost:1234/`).

### TC-055: CRDT snapshot persistence и degraded-баннер

- Priority: `P0`
- Covers: `UC-CL-02`, `UC-AD-01`
- Scenario: проверяем, что CRDT-снапшоты реально сохраняются в Postgres (а не теряются в логах), и что при деградации backend'а пользователь получает явный warning-баннер (не только «молчаливый» 500 в логах collab).

#### Preconditions

- Стек запущен (`docker compose up -d`), страница открыта, `• Collab онлайн`.
- Таблица `collab_states` доступна через `docker compose exec db psql -U wikilive -d wikilive`.

#### Steps

1. Напечатать любой текст в редакторе, подождать ~3 с (Hocuspocus debounce).
2. Проверить: `docker compose logs collab --tail 5 | grep store_document` — должен быть `"ok":true`.
3. Проверить: `curl http://localhost:3000/collab/health` → `status: "ok"`, `store.ok ≥ 1`, `consecutiveFailures: 0`.
4. Проверить: `SELECT document_name, octet_length(yjs_state) FROM collab_states;` — строка есть, `octet_length` > 0.
5. Выполнить `docker compose stop backend` (только backend, collab и frontend продолжают работать).
6. Напечатать 3–5 символов в редакторе, каждый раз ждать ~3 с.
7. `curl http://localhost:3000/collab/health` → `status: "degraded"`, `consecutiveFailures ≥ 3`, `lastFailureReason: "fetch failed"`.
8. В течение 15 с UI поллит health — появляется жёлтый баннер:
   `⚠️ Collab-сервер работает, но CRDT-snapshot не сохраняется (N ошибок подряд)…`
9. Выполнить `docker compose start backend`, дождаться `healthy`.
10. Напечатать ещё что-нибудь, подождать ~3 с.
11. В следующий poll-цикл (≤ 15 с) баннер исчезает, `status: "ok"`, `consecutiveFailures: 0`.

#### Expected Result

- Шаг 4 доказывает, что Y.js snapshot реально физически лежит в `collab_states.yjs_state` (а не теряется из-за `@Lob`/OID-бага).
- Баннер появляется только после **3 подряд** неудач — transient hiccup (например, 1 неудачный `fetch`) не должен его триггерить.
- После восстановления backend'а `store.ok` растёт, баннер уходит, никаких «фантомных» degraded-состояний не остаётся.
- В логах collab видны `{"evt":"save_error",...}` события во время простоя backend'а и `{"evt":"store_document","ok":true}` после восстановления.

#### Edge-cases to record

- Если `octet_length` даёт `NULL` или колонка читается как `bigint` — регрессия `ADR-011`: проверить, что в `CollabState.java` нет `@Lob`.
- Если баннер не появляется после 3+ ошибок — проверить, что `/collab/health` проксируется через Nginx (`curl http://localhost:3000/collab/health`), и что `useCollabHealth` поллится (DevTools → Network).

---

### TC-056: Live data bindings — inline метрика из MWS Tables

- Priority: `P0`
- Covers: `UC-TB-01`, Phase 2/B1 (ADR-012)
- Scenario: пользователь вставляет на страницу inline-pill `{{table:id.count where status=...}}`, значение считается на backend, показывается live-цифра с авто-refresh.

#### Preconditions

- Стек запущен (`docker compose up -d`), `curl http://localhost:3000/api/tables` возвращает список, включая `dstiun2FMYk56FlEgS` («Задачи спринта»).
- Страница открыта, редактор в focus.

#### Steps

1. В новой строке набрать `/binding` → в slash-menu появляется пункт **«Live-биндинг»**.
2. Выбрать его → открывается `BindingPickerModal`, шаг «Выбор таблицы».
3. Выбрать «Задачи спринта» → шаг «Конфигурация биндинга».
4. Оставить агрегацию `count`, включить фильтр, выбрать `field = "Статус"`, `op = "="`, `value = "Готово"`, label = `задач готово`.
5. Нажать **«Вставить»**.
6. В тексте появляется зелёный pill: `5 задач готово` (значение зависит от данных, но > 0).
7. Кликнуть по pill → открывается popover с формулой `{{table:dstiun2FMYk56FlEgS.count() where Статус="Готово"}}`, `Records: 5`, `Updated: … s ago`, кнопки `Обновить` / `Удалить` / `Закрыть`.
8. Нажать **«Обновить»** → pill кратко мигает в loading-state и возвращается в ok.
9. F5 / перезагрузить страницу → после mount pill снова показывает значение (binding восстановлен из persisted JSON).
10. Backend-health: `curl -X POST http://localhost:3000/api/bindings/evaluate -H 'Content-Type: application/json' -d '{"bindings":[{"tableId":"dstiun2FMYk56FlEgS","aggregation":"count","field":null,"filter":null}]}'` → `200`, `results[0].ok: true`, `displayValue` = число.
11. Вставить 3–4 биндинга подряд на одну страницу → в DevTools → Network виден **один** POST `/api/bindings/evaluate` с массивом из 3–4 элементов (client-side coalesce 50 мс).

#### Expected Result

- Значение pill совпадает с реальными данными таблицы (проверить через `GET /api/tables/dstiun2FMYk56FlEgS/records?view=…` + ручной подсчёт).
- При фильтре `Статус = Готово` backend отдаёт только подходящие записи; `count` = число таких строк.
- Popover показывает ту же формулу, что сохраняется в ProseMirror JSON (`stringifyBinding` ↔ `parseBinding`).
- Несколько биндингов на странице батчатся в один HTTP-запрос; второй запрос в пределах `CACHE_TTL` (10 с) возвращается из backend cache.
- После reload значения снова доступны без ручного клика — auto-fetch на mount + NodeView polling каждые 30 с.

#### Edge-cases to record

- Если `displayValue` = `—` и класс pill = `wl-live-binding-error`, проверить `error` в popover и логи backend (`BindingEvaluationService`).
- Если нужна агрегация `sum/avg/min/max`, в wizard'е появляется обязательный select «Поле»; без него кнопка `Вставить` disabled.
- Фильтр на пустом значении блокирует insert (валидация в modal).
- Удаление pill через popover → `deleteNode()` убирает его из документа без battles с TipTap history.

---

### TC-057: Natural-language `/ask` — LLM переводит вопрос в фильтр таблицы

- Priority: `P0`
- Covers: `UC-TB-01`, `UC-AI-02`, Phase 3/B2 (ADR-013)
- Scenario: пользователь набирает `/ask`, задаёт вопрос на естественном языке, LLM выбирает таблицу и генерирует структурированный filter/sort-запрос к MWS Tables, результат рендерится inline как таблица с возможностью пересчитать.

#### Preconditions

- Стек запущен (`docker compose up -d`), `MWS_GPT_API_KEY` выставлен (иначе TC покроет только degraded-ветку).
- `curl http://localhost:3000/api/tables` возвращает каталог таблиц, включая «Задачи проекта WikiLive».
- Страница открыта, редактор в focus.

#### Steps

1. В новой строке набрать `/ask` → в slash-menu появляется пункт **«Ask: вопрос к таблице»**.
2. Выбрать его → открывается `AskPromptModal` с textarea для вопроса, dropdown «Таблица» (значение по умолчанию — «пусть AI решит»), и блоком примеров.
3. Кликнуть пример **«Задачи с приоритетом > 2»** → текст попадает в textarea.
4. Нажать **«Вставить»** → модалка закрывается, в редакторе появляется block-node `/ask` с текстом «AI переводит вопрос → фильтр таблицы…».
5. Через 1-3 с node переходит в состояние `ok`: показывает имя выбранной таблицы («Задачи проекта WikiLive»), счётчик «N записей», human-readable фильтр `Приоритет > "2"` и таблицу со строками (колонки — «Задача», «Статус», «Приоритет», «Ответственный», «Срок»).
6. Кликнуть **«Обновить»** → node мигает в loading и обновляется (LLM переведёт вопрос заново — полезно для формулировок вида «на этой неделе», где дата плывёт).
7. Кликнуть по тексту вопроса («Задачи с приоритетом > 2») → появляется input для редактирования вопроса, Enter сохраняет, node автоматически пересчитывается.
8. F5 / перезагрузить страницу → после mount node снова сам поднимает данные (вопрос и `tableId` персистнуты в ProseMirror JSON).
9. Smoke через curl: `curl -X POST http://localhost:3000/api/ai/ask-table -H 'Content-Type: application/json' -d '{"question":"Задачи с оценкой больше 5, сортируй по приоритету по убыванию"}'` → `200`, `ok: true`, `generatedQuery.filter.clauses[0].op` = `">"`, `generatedQuery.sort.direction` = `desc`.
10. Error-path: `curl -X POST …/ask-table -d '{"question":"Отсортируй по несуществующему полю ZZZ"}'` → `200`, `ok: false`, `error` содержит `"неизвестное поле для сортировки"` — ошибка в payload, не 500.

#### Expected Result

- LLM возвращает строго JSON-объект с полями `filter` (clauses/logic), `sort` (field/direction) и опциональным `limit`; backend валидирует поля по схеме таблицы перед применением.
- Если таблица не указана в запросе — сработала **двухшаговая LLM-цепочка** (`pick_table` → `translate`), в логах backend видны оба шага без ошибок.
- Неизвестное поле, невалидный оператор, невалидный JSON или выключённый AI → `ok: false` + человекочитаемый `error`, UI показывает красный inline-блок с сообщением и не ломает страницу.
- Фильтр/сортировка применяются на backend через shared `TableFilterUtil` — семантика идентична live-bindings (ADR-012): `>`, `<`, `=`, `!=`, `contains`, numeric-cast если обе стороны числовые.
- После reload node `ask-table` сериализуется обратно через `parseHTML`/`renderHTML` с атрибутами `data-question` и `data-table-id`, auto-fetch на mount.

#### Edge-cases to record

- **AI disabled (`MWS_GPT_API_KEY` пуст)** → backend сразу отдаёт `ok:false, error:"AI отключён…"`; UI показывает красный блок с тем же текстом, без попыток ретрая.
- **LLM возвращает JSON в markdown-fence** (````json{...}````) → `parseJsonStrict` снимает fence и парсит — assert через моковые тесты (`AskTableServiceTest#strips_code_fences`).
- **Пустой вопрос** (`"   "`) → `ok:false`, `error:"пустой вопрос"`; фронт тоже блокирует кнопку «Вставить» при длине < 2.
- **AI поставил несуществующее `limit` (например, 99999)** → `AskTableService` клампит до `MAX_LIMIT = 200`, чтобы ответ не пух.
- **Не-MVP сценарий:** если LLM постоянно галлюцинирует поля, TC-057 всё равно должен показать **красный блок с осмысленной ошибкой**, а не generic 500 — это acceptance-критерий «AI off/error is visible».

---

### TC-058: `/extract-tasks` — AI находит action items и создаёт строки в MWS Tables

- Priority: `P0`
- Covers: `UC-TB-01`, `UC-AI-03`, Phase 4/B3 (ADR-014)
- Scenario: пользователь набирает `/extract-tasks` на протоколе встречи, AI извлекает задачи, пользователь проверяет и редактирует список, одной пачкой создаются строки в MWS Tables, в тексте источники подсвечиваются и линкуются на recordId.

#### Preconditions

- Стек запущен (`docker compose up -d`), `MWS_GPT_API_KEY` выставлен (иначе TC покроет только AI-off ветку).
- `curl http://localhost:3000/api/tables` возвращает каталог таблиц, включая «Задачи спринта» (или «Tasks») с колонкой под title.
- Открыта новая страница, в редакторе есть текст с 2-4 явными action items (например, «Alice: подготовит отчёт по Q3 до пятницы. Bob обещал согласовать бюджет. Нужно обновить landing до конца месяца»).

#### Steps

1. Курсор на пустой строке → набрать `/extract` → в slash-menu появляется пункт **«Извлечь задачи» / `/extract-tasks`**.
2. Выбрать его → открывается `ExtractTasksModal` фаза **input**: textarea с скопированным текстом страницы (или выделением, если был selection), dropdown «Целевая таблица» (первая подходящая таблица pre-selected).
3. Кликнуть **«Извлечь задачи»** → фаза **extracting** (спиннер + текст «AI читает текст…»).
4. Через 2-5 с фаза **review**: показан mapping логических полей в колонки целевой таблицы («title → Задача, assignee → Исполнитель, due → Дедлайн»), список из 2-4 строк с чекбоксами, title (обязательный), assignee, dueDate, цитата «sourceText».
5. Снять чекбокс с одной строки, у другой отредактировать title → кнопка снизу показывает «Создать N задачи», где N = число включённых строк.
6. Нажать **«Создать N задачи»** → фаза **committing** (спиннер).
7. Через ~1 с фаза **done**: зелёный чек «Создано N задачи в таблице X», список `recordId` (rec…), кнопка **«Готово»**.
8. В редакторе на соответствующих фрагментах появилась подсветка (`<span class="wl-extracted-task">`): hover → tooltip `→ Tasks · <title> (<recordId>)`.
9. F5 / reload → подсветки сохранились (mark хранится в ProseMirror JSON вместе с атрибутами `tableId`/`recordId`/`tableName`/`title`).
10. Smoke через curl: `curl -X POST http://localhost:3000/api/ai/extract-tasks -H 'Content-Type: application/json' -d '{"text":"Alice должна подготовить отчёт до пятницы","tableId":"<id>"}'` → `200`, `ok:true`, `tasks[0].title` не пустой, `fieldMapping.title` = имя title-колонки таблицы.
11. Error-path 1: тот же curl, но `"text": ""` → `200`, `ok:false`, `error` содержит `"пустой текст"`.
12. Error-path 2: `curl -X POST …/ai/extract-tasks -d '{"text":"...","tableId":"DOES_NOT_EXIST"}'` → `200`, `ok:false`, `error:"таблица не найдена"`.
13. Batch-endpoint: `curl -X POST …/api/tables/<id>/rows/batch -H 'Content-Type: application/json' -d '{"rows":[{"clientRef":"r1","fields":{"Задача":"тест"}}]}'` → `200`, `ok:true`, `created[0].recordId` начинается с `rec`, `clientRef="r1"` вернулся как есть (корреляция).

#### Expected Result

- LLM возвращает строго JSON-массив объектов `{title, assignee?, dueDate?, sourceText}`; сервис применяет поле-маппинг (сначала hints, потом синонимы `Задача/Title/Name/Задание` и т.п.), валидирует обязательное title.
- Ни одна строка **не создаётся** в MWS Tables до явного нажатия «Создать N задач» (destructive-safe).
- `POST /api/tables/{id}/rows/batch` принимает массив `rows` с `clientRef` для корреляции результатов и возвращает массив `created` с `recordId` от upstream (или mock).
- На successful commit каждый **создан** task получает TipTap-mark `extractedTask` поверх своего `sourceText` в документе; mark хранит `tableId/recordId/tableName/title`, `inclusive:false` (не залипает при печати дальше).
- Невалидные LLM-ответы, отсутствие title-поля, AI off, пустой ввод — все возвращают `200 OK` + `ok:false` + `error`, UI показывает inline-сообщение и не ломает модалку.

#### Edge-cases to record

- **Несколько вхождений одинакового `sourceText`** в документе → mark применяется ко всем найденным вхождениям, чтобы пользователь видел все места-источники (expected, это не баг).
- **LLM возвращает задачу, чей `sourceText` не встречается в документе** (перефразировал) → создаётся запись в таблице, но mark **не ставится** — это осознанный компромисс: не искажать документ, если не нашли верного анкера.
- **AI disabled** (`MWS_GPT_API_KEY` пуст) → сразу `ok:false, error:"AI отключён…"`, UI в фазе `review` никогда не показывает — остаётся в `input` c сообщением об ошибке.
- **Таблица без title-подобной колонки** → `ok:false, error:"в таблице нет поля для заголовка задачи"` — спасает от создания пустых строк.
- **LLM клеймил markdown-fence** (` ```json[...]``` `) вокруг массива → парсер снимает fence, запись проходит штатно.
- **Mock-режим** (нет реального `MWS_TABLES_TOKEN`) → `/rows/batch` всё равно возвращает фейковые `recordId` вида `rec` + 10 base36-символов, так что демо можно прогонять на локалке без токена.

---

### TC-059: `/fact-check` — AI сверяет числа/даты/имена в тексте со встроенными таблицами

- Priority: `P0`
- Covers: `UC-TB-01`, `UC-AI-04`, Phase 4/C1 (ADR-015)
- Scenario: пользователь открывает панель «Проверка фактов» (✓) в сайдбаре страницы, где есть встроенные таблицы и prose с числами/датами/именами; LLM сверяет утверждения со снапшотом таблиц и возвращает список расхождений; несогласованные claims подсвечиваются красным inline через ProseMirror-декорации (не marks), клик по карточке проскроливает редактор к claim'у.

#### Preconditions

- Стек запущен (`docker compose up -d`), `MWS_GPT_API_KEY` выставлен (иначе покроется только ветка «AI off»).
- `curl http://localhost:3000/api/tables` возвращает каталог с хотя бы одной таблицей с данными (например, «Задачи спринта» на 25 записей).
- Страница содержит 1-3 `embeddedTable` и prose ≥20 символов с **явно проверяемыми** утверждениями: «В спринте всего 5 задач», «Дедлайн по OAuth — 14 ноября 2025», «Исполнитель Алексей К. закрыл все задачи».

#### Steps

1. Открыть страницу с таблицами и текстом → в правом сайдбаре выбрать таб **✓ (tooltip «Fact-check»)**.
2. Панель показывает заголовок «Проверка фактов» и кнопку **«Проверить факты»**.
3. Нажать кнопку → кнопка переходит в состояние «Проверяем…», старые подсветки (если были) сбрасываются.
4. Через 2-8 с панель отображает блок **«Найдено расхождений: N · подтверждено: M»** и список карточек: красные (Расхождение) сверху, голубые (Совпадает) снизу; каждая карточка показывает имя таблицы, дословную цитату из prose, сравнение `в тексте: X · в таблице (Field): Y` и пояснение LLM.
5. В самом редакторе фрагменты, процитированные в карточках, получили inline-подсветку: расхождения — **красное** подчёркивание/фон (`.wl-fact-mismatch`), подтверждения — **голубое** (`.wl-fact-match`); hover → tooltip `Расхождение с таблицей\n...\n<explanation>`.
6. Клик по карточке — редактор фокусируется и скроллится к claim'у, текст подсвечен selection'ом.
7. Отредактировать текст (например, стереть «5» и написать «25») → подсветка того claim'а остаётся на новом диапазоне, пока пользователь не запустит проверку заново; (после rerun — уже `ok`, потому что цифры совпали).
8. Перейти на другую страницу → подсветки исчезают на unmount панели, на новой странице их нет.
9. Сохранить страницу (`POST /api/pages`) и заглянуть в `content` → в сохранённом JSON **нет** атрибута/mark'а fact-check: подсветка — decoration, она не сериализуется (ключевой acceptance-критерий ADR-015).
10. Smoke через curl (happy):
    `curl -s -X POST http://localhost:3000/api/ai/fact-check -H 'Content-Type: application/json' -d '{"pageText":"В спринте всего 5 задач.","tables":[{"tableId":"<real-table-id>"}]}'` → `200`, `ok:true`, хотя бы один `issues[]` с `isMismatch:true`, `claim` совпадает с подстрокой prose, `tableId` равен переданному.
11. Error-path 1 (пустой текст): `curl ... -d '{"pageText":"","tables":[]}'` → `200`, `ok:false`, `error:"пустой текст — нечего проверять"`.
12. Error-path 2 (нет таблиц): `curl ... -d '{"pageText":"осмысленный текст","tables":[]}'` → `200`, `ok:false`, `error:"на странице нет встроенных таблиц — нечего сверять"`.
13. Error-path 3 (unknown tableId): `curl ... -d '{"pageText":"осмысленный текст","tables":[{"tableId":"DOES_NOT_EXIST"}]}'` → `200`, `ok:false`, `error:"таблица не найдена: DOES_NOT_EXIST"`.
14. `docker logs task-repo-backend-1 --tail 200 | grep -E "ERROR|Exception"` — пусто (error-paths не должны оставлять stack trace'ов).

#### Expected Result

- Запрос всегда возвращает `200 OK`. Успех → `ok:true` + `issues:[…]`; ошибка → `ok:false` + `error` с человеческим сообщением. Никаких HTTP 500 на прикладные ошибки.
- Backend собирает compact snapshot: не более 5 таблиц × 50 записей, pageText ≤ 6 КБ. Перебор клампится, не падает.
- LLM не придумывает `tableId` — строка c неизвестным `tableId` отфильтровывается в `parseIssues`. Пустой/`null`-`claim` тоже отфильтрован.
- На фронте подсветка реализована через `DecorationSet` в plugin'е `factCheckHighlight`; декорации авто-маппятся через `tr.mapping` при правках и чистятся через `setFactCheckIssues(editor, [])` на unmount панели.
- Сохранённый `content` страницы не содержит никакой meta про fact-check — это эфемерное UI-состояние (ADR-015).

#### Edge-cases to record

- **LLM возвращает `claimValue` числом, а не строкой** (`"claimValue": 5`) → парсер тихо кастит через `asText(null)`, запись проходит.
- **Одинаковый `claim` встречается в документе несколько раз** → decoration подсвечивает все вхождения (сознательное поведение, не баг).
- **`claim` слишком короткий** (<2 символов) → отфильтрован на фронте в `buildDecorations`, чтобы не подсвечивать случайные совпадения единичных букв.
- **LLM возвращает `isMismatch:false` для пары, которая визуально выглядит как расхождение** → показываем карточку в секции «Совпадает», UI не перетрактовывает вердикт LLM в обратную сторону (сознательное: trust the model, дать пользователю данные, а не спорить).
- **Таблица с пустыми значениями** (нулевой recordCount) → LLM просто возвращает `{"issues":[]}`, панель рендерит «Проверяемых утверждений не найдено».
- **Timeout LLM / network flap** → ловится в panel, ставится state=`error` с message из `Error.message`; повторный клик по «Проверить факты» — fresh attempt.

---

### TC-060: Daily Digest — AI-сводка по таблицам страницы с инсертом в документ

- Priority: `P0`
- Covers: `UC-AI-08` (AI поверх embedded table), `UC-AI-10` (вставка AI-результата в документ), Phase 5/D2 (ADR-018)
- Scenario: пользователь открывает страницу с 1–3 встроенными таблицами, жмёт «⚡ Дайджест» в сайдбаре, получает структурированный обзор (Изменения / Требует внимания / Рекомендации) и одной кнопкой вставляет его в документ как TipTap-блок.

#### Preconditions

- Стек запущен (`docker compose up -d`), `MWS_GPT_API_KEY` выставлен, на странице есть `embeddedTable` с данными (например, seed-страница «Спринт 1 · Статус»).
- `curl http://localhost:3000/api/ai/status` → `{"enabled":true}`.

#### Steps

1. Открыть seed-страницу «Спринт 1 · Статус» → в правом сайдбаре выбрать таб **⚡ (tooltip «Дневной дайджест»)**.
2. Панель показывает заголовок «Дневной дайджест», кнопку «Собрать дайджест» и hint-параграф.
3. Нажать кнопку → состояние «Собираем…», через 3–10 с появляется три блока: **📈 Изменения**, **⚠️ Требует внимания**, **💡 Рекомендации**, каждый со своими bullet'ами (≤6 пунктов на группу, ≤220 символов на bullet).
4. Нажать **«Вставить в документ»** → в документе на текущей позиции каретки появляется блок: заголовок H2 `📊 Дайджест · YYYY-MM-DD`, три подзаголовка H3 с эмодзи и `bulletList` под каждым; текст совпадает с bullet'ами панели.
5. Вставленный блок попадает в undo-стек (`Cmd/Ctrl+Z` его удаляет), и при открытом втором окне пользователь видит его через Y.js-sync без перезагрузки.
6. Страница с пустым `embeddedTable`-набором: убрать все таблицы из документа, нажать «Собрать дайджест» → панель рисует inline-error `На странице нет встроенных таблиц — нечего суммировать…`, без 500-ок.
7. Smoke через curl (happy):
   `curl -s -X POST http://localhost:3000/api/ai/digest -H 'Content-Type: application/json' -d '{"tables":[{"tableId":"<seed-tasks-id>"}],"timeWindowHours":24}'` → `200`, `ok:true`, `summary.changed.length + needsAttention.length + recommendations.length > 0`.
8. Error-path 1 (AI off): временно снять `MWS_GPT_API_KEY`, перезапустить backend → тот же curl → `200`, `ok:false`, `error:"AI отключён…"`.
9. Error-path 2 (нет таблиц): `curl ... -d '{"tables":[],"timeWindowHours":24}'` → `200`, `ok:false`, `error:"…нет встроенных таблиц…"`.
10. Error-path 3 (unknown tableId): `curl ... -d '{"tables":[{"tableId":"DOES_NOT_EXIST"}]}'` → `200`, `ok:false`, `error:"таблица не найдена: DOES_NOT_EXIST"`.
11. `docker logs task-repo-backend-1 --tail 200 | grep -E "ERROR|Exception"` — пусто; `WARN digest: recovered N bullets from truncated JSON` допустим — это сработавший forgiving parser.

#### Expected Result

- Запрос всегда `200 OK`: успех → `ok:true` + `summary:{changed,needsAttention,recommendations}`; ошибка → `ok:false` + человекочитаемый `error`.
- Backend лимитирует ≤5 таблиц × ≤30 записей и `max_tokens=2200` (см. ADR-018). LLM-ответ без markdown-fence, если с fence — парсер снимает. Если ответ обрезан по токенам — `salvageArrays` восстанавливает завершённые bullet'ы (логируется как WARN, для пользователя прозрачно).
- Фронт `DigestPanel` превращает `summary` в TipTap-JSON (`heading level=2` + три пары `heading level=3` + `bulletList`) и вставляет одной `editor.chain().focus().insertContent(nodes).run()` командой.
- Сохранённый `content` страницы после инсерта содержит обычные `heading`/`bulletList` узлы — никакой мета-информации про дайджест; повторный инсерт добавляет второй блок (сознательно: дайджест — это snapshot-во-времени).

#### Edge-cases to record

- **Пустой ответ AI** (`{"changed":[],"needsAttention":[],"recommendations":[]}`) → `ok:false`, `error:"AI не сформировал дайджест — возможно, в таблицах недостаточно данных"`, панель рисует ошибку, а не пустые блоки.
- **Один гигантский bullet** (модель игнорирует few-shot и вываливает 14 названий задач в одной строке) → bullet клампится до 220 символов на сервере + `recovery path` даёт хоть какой-то вывод даже при обрезании. Если выглядит плохо — повторный клик даёт новый draft.
- **Таблицы с русскими значениями + кириллицей в именах полей** → `TableSnapshotUtil.jsonToPlain` флэттит мультиселект/attachment в строку, LLM получает `"Статус":"В работе"` как есть. Сам промпт требует не ссылаться на `tableId`, использовать человеческое имя.
- **Timeout / network flap** → ловится в panel, ставится state=`error` с `Error.message`; повторный клик — fresh attempt.
- **Несколько окон открыто, в одном кликнули «Вставить»** → блок появится у всех через Y.js-sync, конфликта нет (обычный TipTap-insert, CRDT разруливает).

### TC-061: C2-lite presence — видно, кто редактирует ячейку embedded-таблицы

- Priority: `P0`
- Covers: `UC-COLLAB-*` (вторая пара глаз на документе), Phase 5/D3 (ADR-019)
- Scenario: два пользователя открыли одну страницу в разных окнах, оба видят друг друга не только по текстовому курсору, но и по фокусу на конкретную ячейку встроенной таблицы — цветной border + dot-аватар + tooltip с ником.

#### Preconditions

- Стек запущен (`docker compose up -d`), WebSocket backend работает (`/ws` доступен).
- Seed-страница с `embeddedTable` (например, «Спринт 1 · Статус» с таблицей задач) открыта.
- Два окна браузера: обычное + приватное/другой профиль, чтобы было два независимых `CollabUser` (разные имена/цвета в `collabIdentity`).

#### Steps

1. Окно A: открыть seed-страницу, переключить embedded-таблицу в режим **Сетка**.
2. Окно B: открыть ту же страницу в приватном окне. Убедиться, что оба окна видят друг друга в верхней панели присутствия (avatar + name).
3. В **окне A** сделать двойной клик по ячейке «Статус» первой задачи → появляется input для редактирования.
4. В **окне B** (без каких-либо действий внутри таблицы): та же ячейка у первой задачи должна подсветиться цветом автора окна A (`inset box-shadow` 2px) + в верхнем-правом углу ячейки — dot-аватар 14×14 с первой буквой ника автора A.
5. Навести курсор на подсвеченную ячейку в окне B → tooltip `«{имя из A} редактирует эту ячейку»`.
6. Окно A: `Esc` (отмена редактирования) → подсветка и dot-аватар в окне B исчезают в течение секунды.
7. Окно A: повторить двойной клик по другой ячейке (например, «Исполнитель» второй задачи) → в окне B подсветка переезжает на неё; **прежняя** ячейка чистая.
8. Окно A: начать редактирование, затем ввести текст и нажать `Enter` → в окне B подсветка сразу исчезает (commitEdit → `clearLocalCellFocus`), а новое значение приезжает через Y.js-документ/перезагрузку таблицы.
9. Окно A: начать редактирование, закрыть вкладку (crash-path) → в окне B подсветка исчезает в течение ≤30 секунд (Hocuspocus awareness heartbeat).
10. В оба окна открыть **разные** страницы → подсветка ячеек не должна утекать между документами (`cellFocus.tableId` фильтруется в `EmbeddedTableView`).

#### Expected Result

- В окне B чужой фокус виден как `inset 0 0 0 2px <peer.color>` + dot-аватар + tooltip с ником; своя подсветка в окне A — обычный «editing input» (не переопределяется presence).
- Presence не мешает редактированию: клик по подсвеченной чужим фокусом ячейке в окне B разрешён (двойной клик → локальный input поверх подсветки), backend не блокирует write.
- Никаких «призраков»: unmount-цепочка (`useEffect` cleanup + `CollabPresence.onDestroy`) очищает `cellFocus=null` на своём клиенте, awareness heartbeat убирает «мёртвых» пиров.
- `docker logs task-repo-backend-1 --tail 200` не содержит ошибок Hocuspocus/awareness.

#### Edge-cases to record

- **Узкая ячейка** (поле «Приоритет» с одним символом) — dot-аватар всё равно виден (абсолютное позиционирование с `z-index:1`, вынесен за bounds ячейки через `top:-6;right:-6`).
- **Три и больше окон на одной ячейке** — показывается последний фокус (awareness перезаписывает `cellFocus` per-clientId, карта `remoteByCell` использует последний `set`). Это намеренно: для демо важнее чистый UI, чем стекирование.
- **Режимы Cards/Kanban** — presence реализована только в Grid-режиме (inline-edit есть только там). Переключение режима снимает подсветку автоматически.
- **AI-панели (ask / fact-check / digest)** — не трогают `cellFocus`, presence живёт поверх независимо.
- **Смена идентичности в ProfilePanel** — `awareness.setLocalStateField("user", newUser)` приедет сам через Y.js; dot-аватар в другом окне меняет цвет/букву без перезагрузки.

---

### TC-062: Первый запуск — landing redirect + onboarding tour

- Priority: `P0`
- Covers: Phase 5/D4 (landing на seed-страницу + 4-шаговый обзорный тур), `UC-ONBOARD-*`
- Scenario: новый (без `localStorage`) пользователь попадает на сайт и должен за 10 секунд понять, что WikiLive — живая wiki с embedded-таблицами, AI-панелями и real-time collab. Проверяем, что root-redirect ведёт на seed-страницу, а онбординг-тур запускается сразу после identity-модалки и корректно сохраняет прогресс.

#### Preconditions

- Стек запущен (`docker compose up -d`), seed данные на месте (`npm run seed` в `tools/seed/`), в том числе страница с заголовком, начинающимся на **«🏠 Добро пожаловать»**.
- Чистый профиль: DevTools → Application → Storage → «Clear site data» (или приватное окно).
- Backend AI можно оставить выключенным — тур от AI не зависит.

#### Steps

1. Открыть `http://localhost:5173/` в чистом окне (без localStorage/sessionStorage).
2. Убедиться, что URL сразу заменяется на `/page/<welcome-id>`, а не остаётся на `/pages` (default redirect на seed).
3. Откроется **IdentityModal** (required). Ввести имя → «Сохранить». Модалка закрывается.
4. В нижнем-правом углу появляется **OnboardingTour**: карточка «Шаг 1 из 4 — Слева — дерево страниц», а вокруг `.wl-sidebar` — accent-ring + затемнение остального вьюпорта.
5. Клавиша `→` или кнопка «Дальше» → шаг 2 «Нажмите /, чтобы позвать блоки», ring переезжает на `.ProseMirror` редактора.
6. Шаг 3 «Справа — AI-панели» → ring на табах (`data-tour="right-tabs"` — TOC / ⚡ / ✓).
7. Шаг 4 «Внизу слева — ваш профиль» → ring на `.wl-identity-badge`. Кнопка теперь подписана **«Готово»**.
8. Нажать «Готово» → карточка и ring исчезают; `localStorage.wl-onboarding-tour-seen-v1 === "1"`.
9. Полная перезагрузка (`F5`) → тур **не** открывается повторно, страница открывается сразу без модалок.
10. Перейти на `/pages` вручную → отображается `PageList`, breadcrumb «Страницы» ведёт туда же.
11. Открыть `IdentityBadge` (клик по профилю в сайдбаре) → внизу модалки видна ссылка **«Показать тур ещё раз»**. Нажать её → модалка закрывается, тур запускается с шага 1 (флаг сброшен через `wl-tour-reset`).
12. Во время тура нажать `Esc` → тур закрывается, флаг проставляется, больше не показывается.
13. Новая вкладка на `/` в той же сессии (с `sessionStorage.wl.root.redirected=1`) → теперь `/` показывает `PageList`, **не** редиректит снова.

#### Expected Result

- Первое посещение: `/` → `/page/<welcome>` (ровно один редирект), без цикла.
- Тур не стартует, пока IdentityModal открыта (проверяется через `onboardingOpen` в `App.tsx`).
- Ring-подсветка корректно следует за scroll/resize целевого элемента (внутри `useTargetRect` — RAF-poller).
- Управление клавиатурой: `→` / `Enter` — вперёд, `←` — назад, `Esc` — закрыть.
- Тур не блокирует клики по UI под ним (`pointer-events: none` на backdrop), только карточка кликабельна.
- Повторный визит без очистки localStorage — без модалок/туров; новые вкладки тоже.
- Reset из IdentityModal снова включает тур и не сохраняет предыдущий прогресс (`stepIdx` сбрасывается в 0).

#### Edge-cases to record

- **Target selector отсутствует** (например, `/pages` → `.ProseMirror` не в DOM) — spotlight не рендерится, карточка показывается сама. Тур продолжает работать.
- **Localstorage заблокирован** (incognito + strict) — `markTourSeen`/`hasSeenOnboardingTour` ловят исключение и молча отдают `false`. Тур откроется каждый раз — это намеренно безопасное поведение.
- **Welcome-страница удалена/переименована (без префикса «🏠 Добро пожаловать»)** — `RootLanding` не находит совпадение и рендерит `PageList`. Никаких ошибок в консоли.
- **Два окна одновременно** (один localStorage) — в первом окне тур закрыли, второе окно узнает об этом только после перезагрузки. Это ok для демо.
- **`/share/<token>` маршрут** — `isSharedView` в `App.tsx` полностью отключает identity-модалку и тур.

---

## 4. Командный прогон перед сдачей

Если времени мало, но нужен сильный confidence pass, обязательно выполнить:

1. `TC-001`, `TC-002`, `TC-003`, `TC-005`, `TC-006`
2. `TC-009`, `TC-011`, `TC-014`, `TC-016`, `TC-017`
3. `TC-019`, `TC-021`, `TC-022`
4. `TC-024`, `TC-028`, `TC-029`
5. `TC-037`
6. `TC-038`, `TC-040`, `TC-041`
7. `TC-045`, `TC-046`, `TC-047`, `TC-048`

---

## 5. Что обязательно сохранить по итогам прогона

- список `Fail` и `Blocked` test cases;
- screenshots критических дефектов;
- если дефект связан с сетью:
  - URL запроса
  - HTTP method
  - status code
- если дефект связан с collaboration/offline:
  - абсолютное время сценария
  - что происходило в клиенте A и клиенте B
  - был ли restart `collab`

---

## 6. Связанные документы

- [USE-CASE-INVENTORY.md](./USE-CASE-INVENTORY.md)
- [FEATURES.md](./FEATURES.md)
- [SMOKE-CHECKLIST.md](./SMOKE-CHECKLIST.md)
- [API.md](./API.md)
