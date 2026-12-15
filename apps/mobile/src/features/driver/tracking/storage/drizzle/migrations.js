// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import m0000 from "./20261030123907_tracking_storage/migration.sql";
import m0001 from "./20261109223144_upload_sync/migration.sql";
import m0002 from "./20261110100817_progress_commands/migration.sql";
import m0003 from "./20261110133659_open_session_per_device/migration.sql";
import m0004 from "./20261110191519_proof_uploads/migration.sql";

export default {
  migrations: {
    "20261030123907_tracking_storage": m0000,
    "20261109223144_upload_sync": m0001,
    "20261110100817_progress_commands": m0002,
    "20261110133659_open_session_per_device": m0003,
    "20261110191519_proof_uploads": m0004,
  },
};
