---
name: data-storage
description: Where data lives — application data in Drizzle, user settings in expo-sqlite/kv-store.
paths:
  - "src/db/**"
  - "src/features/*/repository*.ts"
  - "src/utils/settings/**"
  - "src/hooks/**"
  - "drizzle/**"
---

# Data storage

- **Decision:** The application data (movements, savings, planned purchases, etc.) goes in the Drizzle database (`src/db/`).
  - **Why:** The relational database holds all of the model data, with a typed schema and migrations.
- **Decision:** User settings (language, amount masking, payday) go in `expo-sqlite/kv-store` (`src/utils/settings/`), not in the Drizzle database.
  - **Why:** Settings are read when the app starts, before the Drizzle migrations run, so the Drizzle tables may not exist yet. kv-store needs no migrations and can be read synchronously.
  - **Implications:** kv-store keeps its data in its own database file, so resetting or exporting the Drizzle database doesn't include the settings.
