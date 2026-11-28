import exporter from '../../scripts/export-pulls.ps1?raw';

// The trailing newline closes the block when pasted; PowerShell still needs one Enter to run it.
export const EXPORTER_SOURCE = `${exporter.trim()}\n`;

/**
 * What each part of the exporter does, shown beside the script in Settings (the script itself has no comments).
 * Each part starts at the first line, at or after the previous part's start, whose trimmed text begins with
 * `start`; it runs until the next part starts (the last one to the end). guide.test.ts fails when a start
 * line can no longer be found, so an edit to the script can't leave the explanations pointing at the wrong code.
 */
export const EXPORTER_PARTS: readonly { start: string; title: string; text: string }[] = [
  {
    start: '& {',
    title: 'Getting ready',
    text: "Runs everything as one block, so the whole script pastes in one go. It stops at the first error and uses a secure connection. The address is the only server it ever contacts: ef-webview.gryphline.com, Gryphline's official history server, the same one the in-game history page uses. The last line is the shape of the history link it looks for.",
  },
  {
    start: 'function Get-Json(',
    title: 'Asking the server',
    text: "How it fetches one page of your history from that server. If the server turns a request down, it keeps the server's explanation so the script can show it instead of crashing. Replies are read as UTF-8 so names come out right.",
  },
  {
    start: 'function Find-HistoryUrl',
    title: 'Finding your history link',
    text: "Looks through the game's web cache on this PC (AppData\\Local\\PlatformProcess\\Cache), newest file first, for the headhunting history link the game opened last. The link holds a temporary token that lets the server show your history. Files are only read, never changed. A file it can't open means the game is still running.",
  },
  {
    start: 'function Get-QueryValue(',
    title: 'Reading the link',
    text: 'Picks single values, such as the token, out of that link.',
  },
  {
    start: "Write-Host ''",
    title: 'Starting',
    text: "Shows a title and looks for the link. If there is none, it says why (the game is still running, or the history wasn't opened) and stops.",
  },
  {
    start: '$token = ',
    title: 'Preparing the request',
    text: 'Takes your token, server and language from the link; if a part is missing, it stops. These are all the request carries about you, along with which banner type and page it wants.',
  },
  {
    start: '$charPools = ',
    title: 'Banner types',
    text: "Operator pulls are asked for one banner type at a time; arsenal pulls need no type. 40000 is the server's answer for a banner type it doesn't know, and those are skipped.",
  },
  {
    start: 'function Get-Records(',
    title: 'Downloading page by page',
    text: "Downloads one kind of history a page at a time, as the in-game history does, waiting 0.3 seconds between pages so it doesn't rush the server. If the server rejects a request, for example because the link expired, it stops with the server's message.",
  },
  {
    start: 'try {',
    title: 'Downloading your pulls',
    text: 'Fetches your operator pulls for each banner type, then your arsenal pulls. On any error it shows the message and stops, and nothing is saved.',
  },
  {
    start: '$json = ',
    title: 'Saving',
    text: "Saves the pulls to a JSON file on your Desktop (endfield_pulls_<date>.json) and copies them to your clipboard. That's all it writes. Nothing leaves your PC except the requests to Gryphline's server; it needs no administrator rights, changes no settings and installs or downloads nothing else.",
  },
  {
    start: "Write-Host ''",
    title: 'Done',
    text: 'Shows how many pulls it found and where the file is. Go back to ItJustLogs and press Ctrl+V.',
  },
];

export interface ExporterPart {
  title: string;
  text: string;
  /** This part's lines of the script, without the blank lines around it. */
  code: string;
}

/** The script cut into its explained parts; throws when a part's start line isn't there (guide.test.ts). */
export function exporterParts(source = EXPORTER_SOURCE, parts = EXPORTER_PARTS): ExporterPart[] {
  const lines = source.replace(/\s+$/, '').split(/\r?\n/);
  const starts: number[] = [];
  let from = 0;
  for (const p of parts) {
    const at = lines.findIndex((l, i) => i >= from && l.trim().startsWith(p.start));
    if (at < 0) throw new Error(`Exporter part "${p.title}" starts with "${p.start}", which isn't in the script after line ${from + 1}.`);
    if (!starts.length && at !== 0) throw new Error(`The first exporter part must start on line 1, not ${at + 1}.`);
    starts.push(at);
    from = at + 1;
  }
  return parts.map((p, i) => ({
    title: p.title,
    text: p.text,
    code: lines
      .slice(starts[i], i + 1 < starts.length ? starts[i + 1] : lines.length)
      .join('\n')
      .replace(/^\n+|\s+$/g, ''),
  }));
}
