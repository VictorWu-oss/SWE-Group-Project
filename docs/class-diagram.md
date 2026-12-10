# UML Class Diagram

Diagram last updated: 2026-12-05 (TE4) · Page last updated: 2026-12-10

![ToiletTracker UML class diagram](diagrams/cp-bathrooms-class-diagram.drawio.png)

Source file: [`diagrams/class-diagram.mmd`](diagrams/class-diagram.mmd)
(Mermaid). GitHub renders the same source below; to edit, change the `.mmd`
file and re-export the PNG with the Mermaid CLI or [mermaid.live](https://mermaid.live).

## Classes

| Class | Role |
|---|---|
| `User` | A person using the app; their `UserRole` decides what they may do. |
| `Building` | A campus building that contains one or more bathrooms. |
| `Bathroom` | A restroom with its type, accessibility, changing table, stall count, status and location. |
| `Review` | A user's cleanliness and busyness rating of one bathroom. |
| `IssueReport` | A maintenance problem a user reports about one bathroom; an admin can approve it. |
| `Notification` | An alert to users when a bathroom closes, reopens or is being cleaned. |

Enumerations: `UserRole`, `BathroomType`, `BathroomStatus`, `IssueType`,
`IssueStatus`, `NotificationType`.

## Design vs. implementation

The diagram is the TE4 design. As the app was built, a few parts changed:

| Design | As built |
|---|---|
| `User` with name, email and `UserRole` | `users` table with username and bcrypt password hash. Admins are configured by username (`ADMIN_USERNAMES`), so there is no role column. |
| `Building` class | Building name and number are fields on each bathroom; building coordinates live in the map client. |
| `Bathroom` booleans (`isAccessible`, `hasChangingTable`) | Tri-state amenity and accessibility fields (yes / no / unknown), so missing data is never shown as "no". Restroom type is single-stall or multi-stall, from the official Cal Poly lists. |
| `BathroomStatus` | Open or closed is computed from published hours. Live issues come from maintenance reports. |
| `IssueReport` with `PENDING / APPROVED / RESOLVED` | `maintenance_reports` with categories (cleanliness, supplies, fixture, accessibility, safety, other) and status open, in progress, resolved or dismissed. Admins change the status. |
| `Review` | `reviews` adds an optional comment and anonymous posting, limited to one per bathroom per day. |
| `Notification` | Not built (future work). Open issues appear as red pins and badges instead. |
| — | Added: `favorites` (starred bathrooms) and `feature_reports` (user confirmations of amenities). |

```mermaid
classDiagram
    direction TB
    class User {
        int userID
        String name
        String email
        UserRole role
    }
    class Building {
        int buildingID
        String name
        String buildingNumber
        double latitude
        double longitude
    }
    class Review {
        int reviewID
        int cleanlinessRating
        int busynessRating
        String comment
        DateTime createdAt
    }
    class IssueReport {
        int issueID
        IssueType type
        String description
        IssueStatus status
        DateTime createdAt
    }
    class Bathroom {
        int bathroomID
        int floor
        String roomNumber
        BathroomType type
        boolean isAccessible
        boolean hasChangingTable
        int stallCount
        BathroomStatus status
        double latitude
        double longitude
    }
    class Notification {
        int notificationID
        NotificationType type
        String message
        boolean isRead
        DateTime createdAt
    }
    class UserRole {
        <<enumeration>>
        STUDENT
        FACULTY
        STAFF
        ADMIN
    }
    class BathroomType {
        <<enumeration>>
        WOMENS
        MENS
        GENDER_NEUTRAL
        FAMILY
        STAFF_ONLY
    }
    class BathroomStatus {
        <<enumeration>>
        OPEN
        CLOSED
        CLEANING
    }
    class IssueType {
        <<enumeration>>
        CLEANLINESS
        BROKEN_STALL
        OTHER
    }
    class IssueStatus {
        <<enumeration>>
        PENDING
        APPROVED
        RESOLVED
    }
    class NotificationType {
        <<enumeration>>
        CLOSED
        REOPENED
        CLEANING
    }
    User "1" --> "0..*" Review : writes
    User "1" --> "0..*" IssueReport : reports
    User "0..1" --> "0..*" IssueReport : approves
    Review "0..*" --> "1" Bathroom : rates
    IssueReport "0..*" --> "1" Bathroom : concerns
    Building "1" --> "1..*" Bathroom : contains
    Bathroom "1" --> "0..*" Notification : triggers
    Notification "0..*" --> "1..*" User : alerts
```
