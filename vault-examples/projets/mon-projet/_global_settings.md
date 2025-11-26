---
projectId: "mon-projet"
projectName: "Mon projet exemple"

columnsOrder:
  - todo
  - doing
  - done
  - mails
  - tests

cardsOrder:
  todo:
    - task-ae72f91a
  doing: []
  done: []
  mails:
    - bug-921bc421
  tests: []
cardTypes:
  task:
    icon: "list-checks"
    color: "#0ea5e9"
    required:
      - title
    optional:
      - priority
  bug:
    icon: "bug"
    color: "#ef4444"
    required:
      - title
      - severity
    optional: []
  note:
    icon: "sticky-note"
    color: "#a8a29e"
    required: []
    optional: []
settings:
  themeColor: "#0ea5e9"
  defaultType: "task"
  watcherEnabled: true
  allowExtras: true
  allowInvalidFolder: true
---
