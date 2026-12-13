# UML Use Case Diagram

> Status: Draft based on the confirmed actor definitions, Functional Requirements (FR-01 to FR-10), and the role permission baseline in System Analysis Section 7.12.  
> System boundary: Farm Management System — one farm per installation.

## 1. Use Case Diagram

```mermaid
flowchart LR
    Admin[/"ADMIN"/]
    Manager[/"MANAGER"/]
    Worker[/"WORKER"/]

    subgraph System["Farm Management System"]
        UC1(["Sign in"])
        UC2(["Manage user accounts and roles"])
        UC3(["Deactivate user accounts"])
        UC4(["View animal records"])
        UC5(["Manage animal records"])
        UC6(["View animal health history"])
        UC7(["Manage animal health records"])
        UC8(["View animal production records"])
        UC9(["Manage animal production records"])
        UC10(["View fields and crop types"])
        UC11(["Manage fields and crop types"])
        UC12(["View planting cycles and harvests"])
        UC13(["Manage planting cycles and harvests"])
        UC14(["View inventory"])
        UC15(["Manage inventory items and stock movements"])
        UC16(["View assigned tasks"])
        UC17(["Update own task status"])
        UC18(["Comment on assigned tasks"])
        UC19(["Manage and assign employee tasks"])
        UC20(["View dashboard"])
        UC21(["View operational reports"])
    end

    Admin --> UC1
    Manager --> UC1
    Worker --> UC1

    Admin --> UC2
    Admin --> UC3

    Admin --> UC4
    Manager --> UC4
    Worker --> UC4
    Admin --> UC5
    Manager --> UC5

    Admin --> UC6
    Manager --> UC6
    Worker --> UC6
    Admin --> UC7
    Manager --> UC7

    Admin --> UC8
    Manager --> UC8
    Worker --> UC8
    Admin --> UC9
    Manager --> UC9

    Admin --> UC10
    Manager --> UC10
    Worker --> UC10
    Admin --> UC11
    Manager --> UC11

    Admin --> UC12
    Manager --> UC12
    Worker --> UC12
    Admin --> UC13
    Manager --> UC13

    Admin --> UC14
    Manager --> UC14
    Worker --> UC14
    Admin --> UC15
    Manager --> UC15

    Admin --> UC16
    Manager --> UC19
    Worker --> UC16
    Worker --> UC17
    Worker --> UC18

    Admin --> UC20
    Manager --> UC20
    Admin --> UC21
    Manager --> UC21
```

## 2. Actor Responsibilities

| Actor | Main use cases |
|---|---|
| ADMIN | Sign in; manage/deactivate users; manage and view all operational records; manage employee tasks; view dashboard and reports. |
| MANAGER | Sign in; manage and view farm operations; manage and assign employee tasks; view dashboard and reports. Cannot manage user accounts. |
| WORKER | Sign in; view permitted animal, health, production, field/crop, planting/harvest, and inventory information; view assigned tasks; update own assigned task status; comment on assigned tasks. |

## 3. Use Case to Requirement Traceability

| Use case group | Related requirements |
|---|---|
| Sign in | FR-01 |
| Manage user accounts and roles; deactivate accounts | FR-01, FR-02 |
| Animal records | FR-03 |
| Animal health history and records | FR-04 |
| Animal production records | FR-05 |
| Fields and crop types | FR-06 |
| Planting cycles and harvests | FR-07 |
| Inventory and stock movements | FR-08 |
| Employee tasks and comments | FR-09 |
| Dashboard and operational reports | FR-10 |

## 4. Permission Interpretation

- ADMIN has full access to the system capabilities represented in the diagram.
- MANAGER can manage farm operational modules and employee tasks, but cannot manage user accounts.
- WORKER has view access to the operational records listed in the approved permission matrix, and can view/update/comment only on their own assigned tasks.
- WORKER has no dashboard or reports access in the approved baseline.
- Authentication and authorization must be enforced by the backend. Hiding a use case in the frontend does not enforce access control.

## 5. Scope Notes

- Public self-registration is excluded. User accounts are created by ADMIN.
- The system represents one farm per installation.
- Customer management, sales, slaughter management, accounting, and multi-farm tenancy are outside this use-case scope.
- This diagram represents the agreed requirements baseline. Verify the final backend guards and implemented endpoints against it before marking it final.

## 6. Source

This diagram is derived from `docs/requirements/system-analysis.md`, especially Sections 4, 5, and 7.12. If the role matrix or functional requirements change, update this diagram and its traceability table together.
