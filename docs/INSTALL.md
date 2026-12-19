# Open Socle Tools the first time

Version 0.1 is not signed yet. That is why Windows and macOS ask you to confirm the first time you open it: they cannot tell who made the app. Signing costs money and takes time; it is planned for a later version.

Until then, you can check what you install: the code is public, and every file of a release has its checksum in `SHA256SUMS` (see [Check your download](#check-your-download)).

Download the file for your computer from the [latest release](https://github.com/socle-hq/socle-tools/releases/latest), then follow the steps for your system.

## Windows

1. Open `Socle-Tools_<version>_x64-setup.exe`.
2. If a blue window says **Windows protected your PC**, choose **More info**, then **Run anyway**.
3. Follow the installer. Socle Tools is then in the Start menu.

## macOS

### The usual way

1. Open the `.dmg` and drag **Socle Tools** to **Applications**.
2. Open Socle Tools from Applications. macOS says it cannot check the app: close the message.
3. Open **System Settings > Privacy & Security**, scroll down to the message about Socle Tools, and choose **Open Anyway**. Confirm with your password.
4. Open Socle Tools again. From now on it opens normally.

### If macOS says the app "is damaged"

Sometimes macOS refuses the app, saying it "is damaged and can't be opened", even after **Open Anyway**. The app is not damaged: macOS is refusing an unsigned app it downloaded from the internet.

1. Open **Terminal** (in **Applications > Utilities**).
2. Copy this line, paste it in Terminal and press Return:

   ```
   xattr -dr com.apple.quarantine "/Applications/Socle Tools.app"
   ```

3. Open Socle Tools again.

This command removes the "downloaded from the internet" mark that macOS puts on the app. It changes nothing else.

## Linux

**AppImage** (any distribution):

1. Make the file executable: right-click it, **Properties > Permissions**, tick **Allow executing file as program**. Or in a terminal:

   ```
   chmod +x Socle-Tools_*.AppImage
   ```

2. Open it.

**Ubuntu and Debian**: you can instead open the `.deb` file to install Socle Tools with your other apps.

## Check your download

This step is optional. It proves that the file you downloaded is exactly the one we published.

1. In a terminal, run the command for your system, with the name of the file you downloaded:

   | System | Command |
   | --- | --- |
   | Windows (PowerShell or Command Prompt) | `certutil -hashfile <file> SHA256` |
   | macOS | `shasum -a 256 <file>` |
   | Linux | `sha256sum <file>` |

2. Open `SHA256SUMS` from the same release. The long code shown by the command must be the same as the one next to your file's name. Windows shows it in capital letters; that makes no difference.

If the codes differ, do not open the file: download it again from the release page.

## Still stuck?

[Tell us what happens](https://github.com/socle-hq/socle-tools/issues/new?template=bug_report.yml): your system, the file you downloaded and the message you see. Without a GitHub account, write to socle@heyramzy.com.
