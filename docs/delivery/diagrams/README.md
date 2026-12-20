# Diagram exports

Each SVG links back to its editable source below. The numbered block links point to the opening fence in the reviewed Markdown. Re-export after changing the source. Open SVGs separately to zoom, especially for the class and use-case overviews. For a live defense, use the smaller domain views.

For task reassignment, compare [status](sequence/sd-08a-status-lock.svg) with [comment insertion](sequence/sd-08b-comment-lock.svg). Both check access on the locked row. Only the status flow applies a transition strategy.

## Architecture

| SVG | Editable source | Renderer |
|---|---|---|
| [01-system-context](architecture/01-system-context.svg) | [system-architecture.md#L18](../../architecture/system-architecture.md#L18) | Mermaid |
| [02-module-dependencies](architecture/02-module-dependencies.svg) | [system-architecture.md#L46](../../architecture/system-architecture.md#L46) | Mermaid |
| [03-internal-layers](architecture/03-internal-layers.svg) | [system-architecture.md#L75](../../architecture/system-architecture.md#L75) | Mermaid |
| [04-stock-request](architecture/04-stock-request.svg) | [system-architecture.md#L167](../../architecture/system-architecture.md#L167) | Mermaid |
| [05-local-deployment](architecture/05-local-deployment.svg) | [system-architecture.md#L229](../../architecture/system-architecture.md#L229) | Mermaid |

## Database ERD

| SVG | Editable source | Renderer |
|---|---|---|
| [01-overview](erd/01-overview.svg) | [er-diagram.md#L9](../../diagrams/erd/er-diagram.md#L9) | Mermaid |
| [02-livestock](erd/02-livestock.svg) | [er-diagram.md#L32](../../diagrams/erd/er-diagram.md#L32) | Mermaid |
| [03-crops](erd/03-crops.svg) | [er-diagram.md#L73](../../diagrams/erd/er-diagram.md#L73) | Mermaid |
| [04-stock-users-tasks](erd/04-stock-users-tasks.svg) | [er-diagram.md#L118](../../diagrams/erd/er-diagram.md#L118) | Mermaid |

## Use cases

| SVG | Editable source | Renderer |
|---|---|---|
| [overview](use-case/overview.svg) | [overview.puml](../../diagrams/use-case/overview.puml) | PlantUML |
| [livestock](use-case/livestock.svg) | [livestock.puml](../../diagrams/use-case/livestock.puml) | PlantUML |
| [crops-inventory](use-case/crops-inventory.svg) | [crops-inventory.puml](../../diagrams/use-case/crops-inventory.puml) | PlantUML |
| [access-tasks-reports](use-case/access-tasks-reports.svg) | [access-tasks-reports.puml](../../diagrams/use-case/access-tasks-reports.puml) | PlantUML |

## Classes

| SVG | Editable source | Renderer |
|---|---|---|
| [overview](class/overview.svg) | [overview.puml](../../diagrams/class/overview.puml) | PlantUML |
| [auth-users](class/auth-users.svg) | [auth-users.puml](../../diagrams/class/auth-users.puml) | PlantUML |
| [livestock](class/livestock.svg) | [livestock.puml](../../diagrams/class/livestock.puml) | PlantUML |
| [production](class/production.svg) | [production.puml](../../diagrams/class/production.puml) | PlantUML |
| [crops](class/crops.svg) | [crops.puml](../../diagrams/class/crops.puml) | PlantUML |
| [inventory](class/inventory.svg) | [inventory.puml](../../diagrams/class/inventory.puml) | PlantUML |
| [tasks](class/tasks.svg) | [tasks.puml](../../diagrams/class/tasks.puml) | PlantUML |
| [reports](class/reports.svg) | [reports.puml](../../diagrams/class/reports.puml) | PlantUML |

## Patterns

| SVG | Editable source | Renderer |
|---|---|---|
| [01-production-strategy](patterns/01-production-strategy.svg) | [patterns.md#L28](../../design-patterns/patterns.md#L28) | PlantUML |
| [02-task-transition-strategy](patterns/02-task-transition-strategy.svg) | [patterns.md#L65](../../design-patterns/patterns.md#L65) | PlantUML |
| [03-template-method](patterns/03-template-method.svg) | [patterns.md#L126](../../design-patterns/patterns.md#L126) | PlantUML |
| [04-repository](patterns/04-repository.svg) | [patterns.md#L159](../../design-patterns/patterns.md#L159) | PlantUML |
| [05-report-ports](patterns/05-report-ports.svg) | [patterns.md#L183](../../design-patterns/patterns.md#L183) | PlantUML |

## Sequence

| SVG | Editable source | Renderer |
|---|---|---|
| [sd-01-login](sequence/sd-01-login.svg) | [sequence-diagrams.md#L28](../../diagrams/sequence/sequence-diagrams.md#L28) | Mermaid |
| [sd-02-guards](sequence/sd-02-guards.svg) | [sequence-diagrams.md#L80](../../diagrams/sequence/sequence-diagrams.md#L80) | Mermaid |
| [sd-03-animal](sequence/sd-03-animal.svg) | [sequence-diagrams.md#L130](../../diagrams/sequence/sequence-diagrams.md#L130) | Mermaid |
| [sd-04-production](sequence/sd-04-production.svg) | [sequence-diagrams.md#L169](../../diagrams/sequence/sequence-diagrams.md#L169) | Mermaid |
| [sd-05-planting](sequence/sd-05-planting.svg) | [sequence-diagrams.md#L232](../../diagrams/sequence/sequence-diagrams.md#L232) | Mermaid |
| [sd-06-harvest](sequence/sd-06-harvest.svg) | [sequence-diagrams.md#L287](../../diagrams/sequence/sequence-diagrams.md#L287) | Mermaid |
| [sd-07-inventory](sequence/sd-07-inventory.svg) | [sequence-diagrams.md#L344](../../diagrams/sequence/sequence-diagrams.md#L344) | Mermaid |
| [sd-08a-status-lock](sequence/sd-08a-status-lock.svg) | [sequence-diagrams.md#L406](../../diagrams/sequence/sequence-diagrams.md#L406) | Mermaid |
| [sd-08b-comment-lock](sequence/sd-08b-comment-lock.svg) | [sequence-diagrams.md#L466](../../diagrams/sequence/sequence-diagrams.md#L466) | Mermaid |
| [sd-09-health-archive](sequence/sd-09-health-archive.svg) | [sequence-diagrams.md#L509](../../diagrams/sequence/sequence-diagrams.md#L509) | Mermaid |
| [sd-10-dashboard](sequence/sd-10-dashboard.svg) | [sequence-diagrams.md#L565](../../diagrams/sequence/sequence-diagrams.md#L565) | Mermaid |
| [sd-11-employee-tasks](sequence/sd-11-employee-tasks.svg) | [sequence-diagrams.md#L605](../../diagrams/sequence/sequence-diagrams.md#L605) | Mermaid |

## Turkish report figures

| SVG | Editable source | Renderer |
|---|---|---|
| [01-system-context](report/01-system-context.svg) | [final-report.md#L74](../../report/final-report.md#L74) | Mermaid |
| [02-module-dependencies](report/02-module-dependencies.svg) | [final-report.md#L100](../../report/final-report.md#L100) | Mermaid |
| [03-layers](report/03-layers.svg) | [final-report.md#L120](../../report/final-report.md#L120) | Mermaid |
| [04-erd](report/04-erd.svg) | [final-report.md#L161](../../report/final-report.md#L161) | Mermaid |
| [05-use-cases](report/05-use-cases.svg) | [final-report.md#L188](../../report/final-report.md#L188) | PlantUML |
| [06-production-strategy](report/06-production-strategy.svg) | [final-report.md#L223](../../report/final-report.md#L223) | Mermaid |
| [07-stock-transaction](report/07-stock-transaction.svg) | [final-report.md#L341](../../report/final-report.md#L341) | Mermaid |
