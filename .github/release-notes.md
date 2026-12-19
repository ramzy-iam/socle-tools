Pick the file for your computer:

| System | File |
| --- | --- |
| Windows 10 or 11 | `Socle-Tools_<version>_x64-setup.exe` (or the `.msi`) |
| Mac with Apple Silicon (M1 and later) | `Socle-Tools_<version>_aarch64.dmg` |
| Mac with Intel | `Socle-Tools_<version>_x64.dmg` |
| Linux | `Socle-Tools_<version>_amd64.AppImage` (or the `.deb`) |

`SHA256SUMS` lists the checksum of every file.

### Opening this version

This version is not signed yet, so your system asks for confirmation the first time:

- **Windows**: if SmartScreen says "Windows protected your PC", choose **More info**, then **Run anyway**.
- **macOS**: open the `.dmg` and drag Socle Tools to Applications. The first time you open it, macOS says it cannot check the app: open **System Settings > Privacy & Security**, scroll to the message about Socle Tools, choose **Open Anyway**, then confirm. If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine "/Applications/Socle Tools.app"` in Terminal, then open it again.
- **Linux**: make the AppImage executable (`chmod +x`, or Properties > Permissions), then open it.

Step by step, and how to check a file against `SHA256SUMS`: [Open Socle Tools the first time](https://github.com/socle-hq/socle-tools/blob/main/docs/INSTALL.md).

### Licences and sources

Socle Tools is free software under the GPL-3.0. `THIRD_PARTY_LICENSES.txt` lists every component it includes. The exact source code of the bundled FFmpeg and qpdf, and the scripts they were built with: {{SOURCES}}
