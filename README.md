# YT Downloader

Desktop app for downloading YouTube and other platform videos as MP4 or MP3. Built with Electron.

![Preview](https://raw.githubusercontent.com/swiftdeskk/youtube-downloader/master/assets/preview.png)

## Features

- Download videos as MP4 or MP3
- Supports YouTube, Twitter/X, Instagram, TikTok, Facebook and more
- Cookies support for private, age-gated or login-required videos (browser or `cookies.txt`)
- Keeps yt-dlp up to date automatically so extractors don't break over time
- Real-time progress bar with speed, ETA and file size
- Download history
- Configurable default format and output folder
- Custom frameless UI

## Download

Go to [Releases](https://github.com/swiftdeskk/youtube-downloader/releases) and download either:

- **YT Downloader Setup x.x.x.exe** — installer, adds a desktop shortcut
- **YT Downloader x.x.x.exe** — portable, no installation needed

Requires Windows 10/11 x64.

## Cookies (private / login-required videos)

Some videos can't be downloaded anonymously — for example many Facebook reels, private
Instagram posts and age-restricted content require you to be logged in. If a download
fails with a "Cannot parse data" or extraction error, provide your session cookies:

1. Open **Settings**.
2. Either pick your logged-in browser under **Cookies from browser**, or point
   **Cookies file** to a `cookies.txt` you exported.
3. Save and try again.

A `cookies.txt` file is the most reliable option — recent Chromium browsers (Chrome,
Edge, Brave) encrypt their cookie database, so "Cookies from browser" can fail. Export
one with a **"Get cookies.txt LOCALLY"** browser extension while logged in to the site,
then select it in Settings. Cookies never leave your machine.

## Keeping yt-dlp fresh

Sites like YouTube and Facebook change often, which breaks older yt-dlp builds. The app
updates its bundled yt-dlp in the background on startup (at most once every few days) and,
if a download fails because the extractor is out of date, it updates and retries once
automatically.

## Development

### Prerequisites

- [Node.js](https://nodejs.org) 18+
- npm

### Setup

```bash
npm install
npm run setup
```

`npm run setup` downloads yt-dlp and copies ffmpeg into `assets/binaries/`.

### Run

```bash
npm start
```

### Build

```bash
npm run build
```

Outputs the installer and portable to `dist/`.

> **Windows build note:** if the build fails with `Cannot create symbolic link ... a required
> privilege is not held by the client`, it's electron-builder extracting the macOS symlinks in
> its `winCodeSign` cache. Either enable **Developer Mode** (Settings → Privacy & security → For
> developers) or run the build from an elevated PowerShell.

## Stack

- [Electron](https://www.electronjs.org)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- [ffmpeg](https://ffmpeg.org)
