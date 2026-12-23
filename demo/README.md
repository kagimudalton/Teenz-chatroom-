# Amiko demo-video recorder

Records a ~1-minute tour of Amiko on the website and on the Windows app.

## One-time setup (PC)
```
cd demo
npm install
npx playwright install chromium
```

## Run
PowerShell:
```
$env:DEMO_EMAIL="demo@example.com"; $env:DEMO_PASSWORD="your-demo-password"
node record-demo.mjs both
```
`web` or `desktop` records only one. The videos appear in `demo/out/`.

- Use a **demo account** with a couple of chats and a status, so nothing private is shown.
- The Windows app is found at `%LOCALAPPDATA%\Programs\Amiko\Amiko.exe`. If yours is elsewhere: `$env:AMIKO_EXE="C:\path\to\Amiko.exe"`.
- Close the Windows app before recording it.
- Steps that cannot find their button are skipped, so the video always finishes.
