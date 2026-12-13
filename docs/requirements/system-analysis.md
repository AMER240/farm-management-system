# System Analysis and Requirements

> Status: Draft — baseline for design and implementation review  
> Project: Farm Management System (Çiftlik Otomasyonu)  
> Course: Yazılım Tasarımı ve Mimarisi  
> Stack: NestJS, Next.js (React), PostgreSQL  
> Team size: 5  
> Delivery window: 8 weeks

## 1. Problem Definition

A farm manages two connected operational areas: livestock and crop cultivation. When animal records, health events, production, fields, planting cycles, harvests, inventory, and employee work are tracked separately or manually, it becomes difficult to maintain consistent information, follow daily operations, monitor resources, and produce reliable summaries.

The Farm Management System is intended to provide one application through which authorized farm users can maintain these records, record operational activity, assign work, and review summarized information.

This project is an academic medium-scope system. It is not intended to be a full ERP, accounting, e-commerce, IoT, or veterinary diagnostic platform.

## 2. Project Objectives

1. Centralize the farm's livestock and crop records.
2. Record animal health and production history.
3. Manage fields, crop types, planting cycles, and harvest records.
4. Track inventory items and stock movements.
5. Assign operational tasks to employees and follow their status.
6. Provide role-based access to protect operational data.
7. Present useful dashboard summaries and date-filtered reports.
8. Demonstrate object-oriented design, modular architecture, design patterns, and software design principles in a working application.

## 3. Scope

### 3.1 In Scope

- Authentication and user/role management.
- Livestock records and animal status.
- Animal health records.
- Animal production records.
- Field records and crop type catalogue.
- Planting cycles and harvest records.
- Inventory catalogue, stock-in/stock-out movements, and low-stock alerts.
- Employee task assignment, status changes, and comments.
- Dashboard summaries and operational reports.
- Validation, authorization, error handling, and automated tests.
- Responsive web interface for the system's core workflows.

### 3.2 Out of Scope for This Delivery

The following are not baseline requirements unless the instructor or team explicitly approves a scope change:

- Financial accounting, payroll, invoicing, and tax management.
- Sales, purchasing, suppliers, and customer relationship management.
- IoT sensors, automatic irrigation, GPS tracking, and hardware integration.
- AI-based animal disease diagnosis or crop prediction.
- Native Android/iOS applications.
- Multi-farm tenancy and cross-farm data isolation. Each farm uses its own deployment/installation; one system instance manages one farm only.
- Public user registration or public-facing marketplace.

## 4. Stakeholders and Actors

| Actor | Description | Main responsibilities |
|---|---|---|
| Administrator | System administrator | Manage users and roles; access and manage all system modules. |
| Manager | Farm manager | Manage farm records, operations, inventory, employee tasks, and reports. |
| Worker | Farm employee | View permitted operational information, access assigned tasks, update allowed task status, and comment on tasks. |

The permission matrix is defined in Section 7.12 as the project baseline. Before finalizing the UML and user manual, verify that the backend authorization implementation matches it and document any discrepancies.

## 5. Functional Requirements

### FR-01 Authentication and Access Control
- The system shall allow an active user to sign in using credentials.
- The system shall identify the authenticated user and their role.
- The system shall restrict protected operations according to role permissions.
- The system shall reject invalid credentials and unauthorized requests.
- The system shall not provide public self-registration in the project baseline.
- Administrators shall create user accounts and assign their roles.
- Users shall sign in using their email address and password.
- Administrators shall be able to deactivate user accounts; deactivated accounts shall not be able to sign in.

### FR-02 User Management
- Authorized administrators shall be able to create, view, update, and deactivate user accounts.
- User roles shall include ADMIN, MANAGER, and WORKER.
- Deactivated accounts shall not be able to authenticate.
- Passwords shall be stored as secure hashes, never as plaintext.

### FR-03 Animal Management
- Authorized users shall be able to register and view animal records.
- Animal records shall support the agreed identification and classification fields, such as tag/identifier, name, species/type, birth date, gender, and status.
- Authorized users shall be able to update animal information and status.
- Animals that are no longer active or were entered incorrectly shall be archived rather than permanently deleted through normal application workflows.
- The system shall preserve the animal's related health and production history.

### FR-04 Animal Health Records
- Authorized users shall be able to record health events associated with an animal.
- A health record shall capture its date and the agreed clinical/operational details, such as diagnosis, treatment, and notes.
- Authorized users may correct/update an existing health record.
- Health records shall not be permanently deleted through normal application workflows; records may be archived/soft-deleted while preserving historical traceability.
- Users shall be able to review an animal's health history.

### FR-05 Animal Production Records
- Authorized users shall be able to record animal production events.
- A production record shall identify the animal, product type, quantity, unit, date, and optional notes.
- Quantities shall be validated and units shall remain explicit; unlike quantities with different units shall not be combined in reports.

### FR-06 Field and Crop Catalogue
- Authorized users shall be able to create, view, and update field records.
- Fields that are no longer in use shall be archived rather than permanently deleted through normal application workflows.
- A field shall have a name and area; location may be recorded when available.
- Authorized users shall be able to maintain crop types and their expected growth duration.
- Crop types that are no longer used shall be archived rather than permanently deleted through normal application workflows.

### FR-07 Planting and Harvest
- Authorized users shall be able to create and update planting cycles linked to a field and crop type.
- A planting shall record planting date, expected harvest date, status, and optional notes.
- The system shall support multiple harvest events linked to a single planting cycle.
- Each harvest event shall record its own date and quantity, allowing the system to calculate the total harvested quantity for the planting cycle.
- The system shall validate positive area/quantity values and valid date relationships.
- The system shall allow only one active planting cycle per field at a time.
- A new planting cycle cannot start until the existing active cycle is completed or otherwise closed.
- Field subdivision into independently managed plots is out of scope for the initial version.

### FR-08 Inventory
- Authorized users shall be able to maintain inventory items with category, unit, current quantity, and minimum quantity.
- Inventory items that are discontinued shall be archived rather than permanently deleted through normal application workflows.
- The initial system shall use one shared inventory for the farm; separate warehouses and inter-warehouse transfers are out of scope.
- The system shall record stock-in and stock-out movements with quantity, reason, actor, and resulting balance.
- The system shall prevent stock from becoming negative.
- The system shall identify items at or below their configured minimum quantity.
- Inventory balances shall be changed through stock movements, not by arbitrary direct editing.

### FR-09 Employee Tasks
- Authorized users shall be able to create tasks and assign them to active users.
- A task shall support title, description, assignee, creator, priority, due date, and status.
- The system shall support TODO, IN_PROGRESS, and DONE task states.
- Workers shall only perform task actions allowed for their role and ownership.
- Authorized users shall be able to add comments to tasks.
- The system shall retain task and comment ownership information.

### FR-10 Dashboard and Reports
- Authorized users shall be able to view a summary of relevant farm operations.
- The dashboard shall show total animals, animal counts by type, active planting cycles, low-stock items, pending tasks, and recent activities.
- The system shall provide date-filtered animal production reports covering milk and eggs.
- The system shall provide date-filtered harvest reports showing harvested crop quantities.
- The system shall provide inventory reports showing current quantities and low-stock items.
- The system shall provide employee task reports showing completed and overdue tasks by employee.
- Reports shall distinguish categories and units and shall not sum incompatible units.
- Empty datasets and invalid date ranges shall be handled clearly.

## 6. Non-Functional Requirements

### NFR-01 Security
- Protected API routes shall require authentication.
- Role authorization shall be enforced by the backend; frontend route guards are not a security boundary.
- Secrets and credentials shall be supplied through environment variables and excluded from version control.
- Passwords shall be stored using a suitable password-hashing algorithm.
- API input shall be validated and errors shall not expose secrets or stack traces.

### NFR-02 Data Integrity
- Relational constraints and foreign keys shall preserve valid relationships.
- Quantities and areas shall use suitable decimal types where fractional values are possible.
- Stock movements shall update balances atomically.
- Invalid or conflicting operations shall fail without leaving partial data changes.

### NFR-03 Maintainability and Design Quality
- Backend responsibilities shall be separated into modules and layers.
- Business rules shall not be placed in controllers or UI components.
- Dependencies shall be structured to support low coupling and high cohesion.
- OOP, SOLID, DRY, KISS, YAGNI, and selected design patterns shall be demonstrated by real code and documented with rationale.

### NFR-04 Usability
- Core workflows shall have clear validation and feedback.
- The interface shall provide loading, empty, success, and error states.
- The interface shall be usable on common desktop and mobile viewport sizes.
- Turkish shall be the primary interface language; English may be provided as an additional language if time permits.

### NFR-05 Reliability and Testability
- Core business rules and authorization behavior shall have automated tests.
- Critical database operations shall be tested for consistency and failure cases.
- The application shall provide a health endpoint for basic service checks.

### NFR-06 Documentation
- Setup instructions, environment variables, API documentation, architecture decisions, and UML diagrams shall be maintained in the repository.
- Documentation shall reflect the implemented system, not only the original plan.

## 7. Confirmed Domain Decisions

### 7.1 Animal Types
The initial supported livestock types are:
- Cattle
- Sheep
- Goats
- Chickens

The animal type design should allow additional types to be introduced later. Guard dogs and other working animals are not part of the initial livestock-management scope.

### 7.2 Animal Production Types and Units
The initial animal production records cover:
- Milk — Liter (L), for cattle, sheep, and goats.
- Eggs — Piece (pcs), for chickens.

Wool production is not included in the initial version. It may be considered as a future enhancement.

Meat production and slaughter management are out of scope. If an animal is sold to a customer, the system may record the animal's status as SOLD; customer management and sales workflows are not included in this project baseline.

### 7.3 Health Record Lifecycle
Health records may be corrected/updated by authorized users, but must not be permanently deleted through normal application workflows. Archiving/soft deletion should preserve historical traceability.

### 7.4 Harvest Lifecycle
A single planting cycle may have multiple harvest events. Each event is recorded independently with its own date and quantity, and the planting cycle may report the accumulated harvest quantity.

### 7.5 Field Planting Restriction
Each field may have only one active planting cycle at a time. A new cycle may start only after the existing cycle has been completed or closed. Managing subdivisions/plots within a field is outside the initial project scope.

### 7.6 Inventory Location Model
The initial system uses one shared inventory for the farm. Inventory items and stock movements are not assigned to separate warehouses or storage locations. Multi-warehouse management and stock transfers between locations are outside the initial project scope.

### 7.7 Dashboard and Reporting Baseline
The initial dashboard indicators are total animals, animals by type, active planting cycles, low-stock items, pending tasks, and recent activities.

The initial reports are:
- Animal production by date range (milk and eggs).
- Harvest quantities by date range and crop.
- Current inventory quantities and low-stock items.
- Employee task completion and overdue tasks by employee.

Financial, sales, and profitability reports are outside the initial scope.

### 7.8 Deployment and Localization Scope
Each deployed/installed instance is intended for one farm only. The system does not manage multiple farms or provide multi-tenant farm switching. A different farm may deploy its own independent instance.

Turkish is the primary user-interface language. English may be added as a secondary language if schedule and implementation capacity allow; multilingual support is not a release blocker for the initial version.

### 7.9 Media and Image Handling
Uploading or managing animal, field, crop, or inventory images is not required for the initial version. The core workflows rely on structured records and text data. Image support may be considered later if a clear operational need emerges.

### 7.10 Account Provisioning and Authentication
User accounts are provisioned by an administrator; public self-registration is not supported. Users authenticate using email and password. Administrators can deactivate accounts, and deactivated users cannot sign in.

### 7.11 Core Record Lifecycle
Animals, fields, crop types, and inventory items should be archived/soft-deleted rather than permanently deleted through normal application workflows. Archiving must preserve historical relationships and operational records. Records referenced by historical transactions must not be physically removed in a way that breaks data integrity.

### 7.12 Role Permission Baseline
The initial role permission matrix is:

| Capability | ADMIN | MANAGER | WORKER |
|---|---|---|---|
| User management | Full access | No access | No access |
| Animal management | Full access | Manage | View |
| Animal health records | Full access | Manage | View |
| Animal production | Full access | Manage | View |
| Fields and crops | Full access | Manage | View |
| Inventory | Full access | Manage | View |
| Employee tasks | Full access | Manage and assign | View and update own assigned tasks; add comments |
| Dashboard and reports | Full access | View | No access |

This is the confirmed project permission baseline. Backend guards and authorization logic must enforce these permissions; frontend restrictions alone are insufficient. If implementation differs, document and review the discrepancy rather than silently changing this baseline.

## 8. Business Rules and Constraints

1. User roles are ADMIN, MANAGER, and WORKER.
2. Only active users may authenticate or be assigned new tasks.
3. Stock-out operations must not produce a negative inventory balance.
4. Inventory changes must be represented by stock movement records.
5. Planting and harvest records must be linked to their parent field/crop/planting records.
6. Quantities must be positive and associated with explicit units.
7. Task status transitions and worker permissions must be enforced on the server.
8. Health records may be updated but not permanently deleted through normal workflows; archiving must preserve history.
9. Animal production types and units must follow the confirmed list in Section 7.2; incompatible units must not be aggregated.
10. The system uses PostgreSQL as its relational database.
11. The backend is implemented with NestJS; the frontend uses Next.js and React.
12. The project is delivered by a five-person team within an eight-week academic schedule.
13. Role permissions must follow the confirmed baseline in Section 7.12 and be enforced by the backend.

## 9. Assumptions and Items Requiring Confirmation

The following points are provisional and must be confirmed with the team, instructor, and implemented code:

- The final required animal attributes and whether additional livestock types are needed.
- Whether the instructor expects any additional diagrams or report sections beyond the supplied evaluation rubric.

## 10. Acceptance Criteria

The system analysis baseline is acceptable when:

- Every in-scope module has an agreed purpose and boundary.
- Each actor's permissions are documented and checked against backend guards.
- Functional requirements can be traced to an Issue, API endpoint, UI workflow, or test.
- Non-functional requirements have a practical verification method.
- Out-of-scope items are explicit to prevent uncontrolled scope growth.
- Open assumptions are resolved or clearly marked before final UML and architecture approval.

## 11. Traceability to the Course Evaluation Rubric

| Evaluation criterion | Weight | Evidence planned |
|---|---:|---|
| Problem definition and requirements analysis | 5% | This document: problem, scope, actors, FRs, NFRs, constraints |
| Architecture selection and design patterns | 45% | Architecture decision record, component/module design, pattern rationale and code evidence |
| UML Class Diagram | 10% | Classes, attributes, methods, relationships, multiplicities |
| UML Use Case Diagram | 5% | Actors, use cases, system boundary, relationships |
| Software design principles | 15% | SOLID, DRY, KISS, YAGNI, low coupling, high cohesion with code examples |
| Application functionality and code quality | 5% | Build/test evidence, validation, modularity, error handling |
| Project report and documentation | 5% | Consistent report and maintained diagrams/design decisions |
| Presentation and defense | 10% | Demonstration and explanation of design decisions |

---

**Document status:** Draft. This is the initial analysis baseline, not a claim that every listed feature has already been implemented. Update it when requirements are confirmed and implementation changes are accepted.
