# YT Downloader

Desktop app for downloading YouTube and other platform videos as MP4 or MP3. Built with Electron.

![Preview](https://raw.githubusercontent.com/swiftdeskk/youtube-downloader/master/assets/preview.png)

## Features

- Download videos as MP4 or MP3
- Supports YouTube, Twitter/X, Instagram, TikTok and more
- Real-time progress bar with speed, ETA and file size
- Download history
- Configurable default format and output folder
- Custom frameless UI

## Download

Go to [Releases](https://github.com/swiftdeskk/youtube-downloader/releases) and download either:

- **YT Downloader Setup x.x.x.exe** — installer, adds a desktop shortcut
- **YT Downloader x.x.x.exe** — portable, no installation needed

Requires Windows 10/11 x64.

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

## Stack

- [Electron](https://www.electronjs.org)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- [ffmpeg](https://ffmpeg.org)
