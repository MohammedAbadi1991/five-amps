# Raw output of the measurements

Everything was run on 7 December 2026 against the deployed app. Test accounts made by the scripts
used `@example.com` addresses and were deleted afterwards.

| File | What it is | Made by |
|---|---|---|
| [end-to-end-runs.tsv](end-to-end-runs.tsv) | Every run of the end-to-end script, on the preview and the live app, in the order they were made: checks passed, the time from a tap on one phone to the other phone showing it, the time from "connection back" to the offline tap being sent, and the label read time. | `tests/e2e.mjs` |
| [label-reader-set1.json](label-reader-set1.json) | The label reader on the 16 photos used while writing its instructions. | `scripts/measure-scan.mjs` |
| [label-reader-set2.json](label-reader-set2.json) | The label reader on 10 photos it had never been run on, run once. | `scripts/measure-scan.mjs` |
| [label-reader-set2-misses.txt](label-reader-set2-misses.txt) | A second look, after that run, at the four photos of set 2 that came back empty: the model's raw answer and what the server's checks did with it. | `scripts/try-label.mjs` |
| [last-used-probe.txt](last-used-probe.txt) | Which kind of request moves a quiet backend's "last used" time. | `scripts/probe-last-used.mjs` |
| [sleeping-backend-checks.txt](sleeping-backend-checks.txt) | What the app does when the backend answers HTTP 504: the output of the script on the live app before the change that handles it, and on the preview and the live app after it. Every 504 in it was given by the test in the browser. | `tests/asleep.e2e.mjs` |
| [wake-timing.tsv](wake-timing.tsv) | The first answer of a backend that had been left alone, and the two answers after it: ten timed tries after 7 to 15 minutes on the preview and the live backend, one after 2 hours 18 minutes on the copy of the app that the usage run had used ("copy"), and the one first request that got an HTTP 504. "Quiet minutes" is the time since the last request any of my scripts had sent to that backend. | `scripts/measure-wake.mjs` |
| [awake-new-connection.txt](awake-new-connection.txt) | For comparison with the file above: the first request of a new process to a backend that is awake. | `scripts/measure-wake.mjs` |
| [usage-meter.csv](usage-meter.csv) | What Amplify metered for an untouched board and for a client that asks every 4 seconds, on a copy of the app that nothing else used: one line every 5 minutes with the phase, the requests sent in it so far, the BCU-hours of the month, the backend's "last used" time and its connection count. The lines marked `after-the-run` were read for 45 more minutes after the script had ended, because the figure runs 75 to 90 minutes late. The first column is in UTC; the two times that Amplify reports carry their own offset. | `scripts/measure-bcu.mjs` |
| [demo-recording-marks.json](demo-recording-marks.json) | The times, in seconds from the start of the recording, of each tap and each result in the demo video's live recording. The figures shown in the video's side panel (a change reaching the other phone, the label read, the offline tap sent) are differences between these marks. The file also holds the marks of two earlier recordings that were replaced: the first after the Arabic text was corrected, the second after the Home tab was fixed. | the recording script of the video (not in this repository) |

The photos behind the two label-reader files are listed in [../label-photos.md](../label-photos.md).
