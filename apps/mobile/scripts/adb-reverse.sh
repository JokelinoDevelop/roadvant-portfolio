#!/usr/bin/env sh
set -eu

if ! command -v adb >/dev/null 2>&1; then
  echo "adb not found; skipping Android port forwarding." >&2
  exit 0
fi

if adb devices | grep -qE '^[[:alnum:]._:-]+[[:space:]]+device$'; then
  if ! adb reverse tcp:3000 tcp:3000; then
    echo "Could not set up adb reverse; starting Expo anyway." >&2
  fi
else
  echo "No connected Android device or emulator; skipping adb reverse." >&2
fi
