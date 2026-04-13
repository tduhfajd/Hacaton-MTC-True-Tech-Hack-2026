# WikiLive — UML Component Diagram

Этот документ приложен как отдельная компонентная схема редактора и интеграций с API MWS Tables.

## Диаграмма компонентов

Ниже приведена component-view схема в Mermaid, соответствующая текущему коду и deployment-схеме.

```mermaid
flowchart LR
    User["User"]

    subgraph Browser["Browser / React SPA"]
        AppShell["App Shell\nRouting + Sidebar + SearchPalette + GraphModal"]

        subgraph Editor["Page Editor"]
            PageEditor["PageEditor"]
            TipTap["TipTap / ProseMirror Core"]
            Slash["Slash Commands"]
            EmbeddedTable["EmbeddedTableView"]
            AiPanel["AiPanel"]
            Comments["CommentsPanel"]
            Versions["VersionsPanel"]
            Offline["useOfflineSync + draftStore"]
            CollabClient["Y.js Client + HocuspocusProvider"]
        end

        ApiClient["api.ts REST client"]
        Export["Markdown Export"]
    end

    subgraph Edge["Frontend Nginx"]
        FrontProxy["Nginx reverse proxy\n/api -> backend\n/collab -> collab"]
    end

    subgraph Backend["Spring Boot Backend"]
        PageController["PageController"]
        CommentController["CommentController"]
        TablesController["TablesController"]
        AiController["AiController"]
        SearchController["SearchController"]

        PageService["PageService"]
        LinkIndex["LinkIndexService"]
        TablesProxy["TablesProxyService"]
        AiService["AiService"]
    end

    subgraph Data["Durable State"]
        Postgres[("PostgreSQL\nwiki_pages\npage_versions\ncomments\npage_links")]
    end

    subgraph Realtime["Live Collaboration"]
        CollabServer["Hocuspocus Server"]
        CollabStore[("Disk-backed Y.js store")]
    end

    subgraph External["External APIs"]
        MWSTables["MWS Tables API"]
        MWSGPT["MWS GPT API"]
    end

    User --> AppShell
    AppShell --> PageEditor
    PageEditor --> TipTap
    PageEditor --> Slash
    PageEditor --> EmbeddedTable
    PageEditor --> AiPanel
    PageEditor --> Comments
    PageEditor --> Versions
    PageEditor --> Offline
    PageEditor --> Export
    PageEditor --> ApiClient
    PageEditor --> CollabClient

    AppShell --> ApiClient
    ApiClient --> FrontProxy
    CollabClient --> FrontProxy

    FrontProxy --> PageController
    FrontProxy --> CommentController
    FrontProxy --> TablesController
    FrontProxy --> AiController
    FrontProxy --> SearchController
    FrontProxy --> CollabServer

    PageController --> PageService
    CommentController --> PageService
    CommentController --> LinkIndex
    TablesController --> TablesProxy
    AiController --> AiService
    SearchController --> PageService

    PageService --> Postgres
    LinkIndex --> Postgres
    TablesProxy --> MWSTables
    AiService --> MWSGPT

    CollabServer --> CollabStore
    Offline --> ApiClient

    EmbeddedTable -. "GET /api/tables\nGET /records\nPUT /rows/{recordId}" .-> TablesController
    AiPanel -. "POST /api/ai/stream\nPOST /api/ai/from-table" .-> AiController
    Comments -. "POST/PUT/PATCH /comments" .-> CommentController
    Versions -. "GET /versions\nPOST /restore" .-> PageController
```

## PlantUML Source

Если в приложении или презентации нужен именно UML-исходник, можно использовать этот PlantUML-блок:

```plantuml
@startuml
skinparam componentStyle rectangle
left to right direction

actor User

package "Browser / React SPA" {
  component "App Shell\nRouting + Sidebar + SearchPalette + GraphModal" as AppShell

  package "Page Editor" {
    component "PageEditor" as PageEditor
    component "TipTap / ProseMirror Core" as TipTap
    component "Slash Commands" as Slash
    component "EmbeddedTableView" as EmbeddedTable
    component "AiPanel" as AiPanel
    component "CommentsPanel" as Comments
    component "VersionsPanel" as Versions
    component "useOfflineSync + draftStore" as Offline
    component "Y.js Client + HocuspocusProvider" as CollabClient
  }

  component "api.ts REST client" as ApiClient
  component "Markdown Export" as Export
}

package "Frontend Nginx" {
  component "Nginx reverse proxy\n/api -> backend\n/collab -> collab" as FrontProxy
}

package "Spring Boot Backend" {
  component "PageController" as PageController
  component "CommentController" as CommentController
  component "TablesController" as TablesController
  component "AiController" as AiController
  component "SearchController" as SearchController

  component "PageService" as PageService
  component "LinkIndexService" as LinkIndex
  component "TablesProxyService" as TablesProxy
  component "AiService" as AiService
}

database "PostgreSQL\nwiki_pages\npage_versions\ncomments\npage_links" as Postgres

package "Live Collaboration" {
  component "Hocuspocus Server" as CollabServer
  database "Disk-backed Y.js store" as CollabStore
}

package "External APIs" {
  component "MWS Tables API" as MWSTables
  component "MWS GPT API" as MWSGPT
}

User --> AppShell
AppShell --> PageEditor
PageEditor --> TipTap
PageEditor --> Slash
PageEditor --> EmbeddedTable
PageEditor --> AiPanel
PageEditor --> Comments
PageEditor --> Versions
PageEditor --> Offline
PageEditor --> Export
PageEditor --> ApiClient
PageEditor --> CollabClient

AppShell --> ApiClient
ApiClient --> FrontProxy
CollabClient --> FrontProxy

FrontProxy --> PageController
FrontProxy --> CommentController
FrontProxy --> TablesController
FrontProxy --> AiController
FrontProxy --> SearchController
FrontProxy --> CollabServer

PageController --> PageService
CommentController --> PageService
CommentController --> LinkIndex
TablesController --> TablesProxy
AiController --> AiService
SearchController --> PageService

PageService --> Postgres
LinkIndex --> Postgres
TablesProxy --> MWSTables
AiService --> MWSGPT

CollabServer --> CollabStore
Offline --> ApiClient

EmbeddedTable ..> TablesController : GET /api/tables\nGET /records\nPUT /rows/{recordId}
AiPanel ..> AiController : POST /api/ai/stream\nPOST /api/ai/from-table
Comments ..> CommentController : POST/PUT/PATCH /comments
Versions ..> PageController : GET /versions\nPOST /restore
@enduml
```

## Что показывает диаграмма

- `PostgreSQL` хранит durable wiki-state: страницы, версии, комментарии и индекс ссылок.
- `Hocuspocus + Y.js` отвечает только за live collaborative state и хранит CRDT snapshot отдельно от Postgres.
- `TablesProxyService` изолирует frontend от прямой работы с MWS Tables API и выступает BFF-слоем.
- `Frontend Nginx` проксирует и обычные REST-вызовы, и WebSocket collab по same-origin схеме.
- `EmbeddedTableView` и `AiPanel` показывают две ключевые интеграции с MWS: structured table data и AI поверх wiki/table context.
