# Extract-tasks fallback prose (Scene 3 safety net)

Used **only** if the live stand-up protocol on stage returns `count: 0` or an
empty modal from `POST /api/ai/extract-tasks`. The text below is over-indexed
on explicit imperative verbs + named assignees + hard deadlines, so the LLM
extraction is effectively guaranteed to return ≥5 suggestions with correctly
resolved `assignee` and `dueDate` hints.

How to use on stage:

1. Open any empty page in the left sidebar (e.g. create a scratch page).
2. Paste the prose block below into the editor (one block, Cmd+V is fine).
3. Select the whole block (Cmd+A inside the editor) → bubble menu → **AI →
   Извлечь задачи** → the modal returns 6 suggestions.
4. Click **«Добавить в "Задачи спринта"»** and finish Scene 3 as scripted.

DO NOT paste this fallback during the regular flow — it breaks the narrative
about an "ordinary stand-up protocol". This is purely a safety net for the
case where the seeded protocol's LLM output is too cautious.

---

## Fallback prose (copy-paste as-is)

Итоги daily stand-up по WikiLive, 19 апреля 2026.

Action items:

- Вадиму — написать ADR-015 по fact-check и закрыть ревью до пятницы.
- Максу — снять профайлер TipTap на странице «Спринт 1» и принести результаты до четверга.
- Андрею — закрыть пагинацию в embedded-таблицах и поднять PR на ревью к понедельнику.
- Дмитрию — добавить tooltip с ником на hover для dot-аватара C2-presence до четверга.
- Вадиму — подготовить презентацию к финальному демо к субботе 23:59.
- Андрею — провести нагрузочную проверку коллабы на трёх клиентах до пятницы.
