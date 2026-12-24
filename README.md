# Pega tracer analyzer

Pega Tracer files are long, and the pages inside them are deeply nested. This tool opens a saved trace in your browser and helps you answer three questions:

- What failed?
- What ran, and in what order?
- When did this value change?

There is nothing to install, and your trace stays on your computer.

## Get started

1. Click `index.html` in the list of files above, then use the **Download raw file** button.
2. Open the downloaded file in a current version of Edge or Chrome.
3. Click **Choose a trace file** and pick the XML or ZIP you saved from Pega Tracer.
4. Choose what you want to see:

| Choice | What you get |
|---|---|
| **Whole trace** | Every step, from start to end |
| **One rule or flow** | Only that rule and what it called |
| **One property** | Only the steps where its value changed. You can also search by a value |

You can switch between these at any time without opening the file again.

## What you will see

- **Problems** lists failed steps. It also lists errors stored on a page when the step itself says GOOD.
- **Steps** lists everything in the order it ran. Select a step to see its **Changes** (old and new values) and its **Clipboard** (the pages and lists recorded in the trace).
- **Help** explains how to save a useful trace.

## Save a useful trace

1. In Dev Studio, open Tracer and go to **Settings**.
2. Select only the event types and rulesets you need, plus exceptions.
3. Turn off **Abbreviate Events**. Otherwise page values may be missing.
4. Start Tracer just before the action you want to check, and stop it right after.
5. Save the trace as XML or ZIP.

## Your data

- **Your trace is not uploaded.** The page has no upload code, and it tells the browser to block network requests.
- **Nothing is hidden.** A trace can contain card numbers, passwords, access keys and personal data, and the page shows them as recorded. Check before you share your screen or a screenshot.
- **Never post a real trace here,** in an issue or in a pull request.

## Good to know

- A change appears at the first traced step that has the new value. If the step that made the change was not traced, you see it at the next one.
- The clipboard is rebuilt from the trace, which records only the pages each step used. It may not match the full clipboard at that moment.
- Large files take longer. A trace of about 1 GB took 18 seconds to open on one laptop.
- Testing so far has mostly used made-up traces. An earlier version was also checked with one real trace. If something looks wrong, please report it.
- To compare two traces, use Pega's own [Pega Tracer Viewer](https://github.com/pegasystems/pega-tracerviewer).

## Accessibility

You can use everything from the keyboard, change the text size with **A−** and **A+**, and zoom in or use a narrow screen. The page is designed to meet WCAG 2.2 AA, but people who use screen readers have not tested it yet. Feedback is welcome.

## Report a problem

Open an issue with your Pega version, what you expected and what you saw. If you can, add a small **made-up** example that shows the problem.

## For developers

All the code is in `index.html`, and there is no build step. The part that reads traces is in `<script id="core">`, and the screens are in the script after it. To run the tests, use Node 20 or later:

```
node --test
```

## License

Free to use, change and share under the [MIT License](LICENSE).

This is an independent tool, not affiliated with or endorsed by Pegasystems Inc. Pega is a trademark of Pegasystems Inc. The open-source Pega Tracer Viewer helped in working out the trace format; no code was copied from it.
