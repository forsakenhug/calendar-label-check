# Calendar Label Check

Compare a date picker snapshot with the app's explicit locale instead of the browser's default. Captures are JSON and can come from a browser test, a fixture, or a manually checked reproduction. The tool does not open a browser.

    node calendar-label-check.mjs capture.json
    node --test

Example capture:

    {
      "locale": "ja-JP",
      "date": "2026-12-14",
      "firstWeekday": 0,
      "observed": {
        "month": "2026年12月",
        "selected": "2026/12/14",
        "dayLabel": "2026年12月14日月曜日",
        "weekdays": ["日", "月", "火", "水", "木", "金", "土"]
      }
    }

Capture the displayed month containing the selected date, the selection text, the selected day's accessible label and the weekday row in display order. The expected week start is an explicit application setting (Sunday 0 to Saturday 6), not inferred by this tool. Labels follow standard Intl long month/year, medium selected date, full accessible date and short weekdays. Check on a Node build with the intended ICU locale data. The tool deliberately uses UTC for the test date to avoid machine-local midnight drift; custom formats or nonstandard calendar views are outside this contract.

Exit 0 matches, 1 includes mismatched fields, 2 indicates invalid input. The synthetic fixtures model [Inkwell Kit #9](https://github.com/coros-hq/inkwell-kit/issues/9); they are not an upstream browser run.

## Check an elapsed calendar-day display

Use the same CLI with a different capture:

    {
      "kind": "calendar-elapsed",
      "since": "2026-12-23",
      "asOf": "2026-12-24T03:00:00Z",
      "timeZone": "America/Fortaleza",
      "observedDays": 1
    }

This counts Gregorian date boundaries in the board timezone instead of complete 24-hour intervals. Future dates clamp to zero. Supply an instant with an explicit offset and an IANA timezone; the host timezone is not used. The comparison does not fetch data or schedule a midnight refresh.
