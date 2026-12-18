# App update key

The app updates itself from inside (UPD-01, UPD-07). It installs an update only when the package is signed with the key whose public half is in `app/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), compiled into the app. The `release.yml` workflow signs the update packages with the secret half, stored in the `TAURI_SIGNING_PRIVATE_KEY` repository secret, and its password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

This key is separate from the component manifest key (`MANIFEST-KEY.md`) and from the Windows and Apple code signing (DIST-03).

These steps are for the maintainer only. Commands are for PowerShell on Windows, from the repository root, with the toolchain from `DEVELOPMENT.md` installed and `gh` signed in (`gh auth status`).

## 1. Make the key pair

```powershell
New-Item -ItemType Directory -Force $HOME\.socle-keys | Out-Null
pnpm tauri signer generate -w $HOME\.socle-keys\updater.key
```

It asks for a password twice: choose a long one and keep it in a password manager. It writes the secret key to `updater.key` and the public key to `updater.key.pub`, and prints the public key.

## 2. Put the public key in the app

Copy the content of `updater.key.pub` into `plugins.updater.pubkey` in `app/src-tauri/tauri.conf.json`, commit it on a branch and merge it into `dev` before the next release. The public key is not secret.

## 3. Store the secret key and its password on GitHub

```powershell
Get-Content -Raw $HOME\.socle-keys\updater.key | gh secret set TAURI_SIGNING_PRIVATE_KEY --repo ramzy-iam/socle-tools
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo ramzy-iam/socle-tools
gh secret list --repo ramzy-iam/socle-tools
```

The second command asks for the password without showing it. Both names must appear in the list.

## 4. Keep an offline copy

GitHub never shows a secret again. Keep a copy of `updater.key` with its password in a password manager or on a USB key kept aside. Not in a synced folder, an email, a chat or the repository.

## 5. Delete the file from the computer

```powershell
Remove-Item $HOME\.socle-keys\updater.key
```

## Losing or replacing the key

Installed apps only trust the key they were built with. If the secret key is lost, they can no longer update from inside: people must download the next version by hand once, built with a new key. If the key leaked, make a new one at once, release a version with the new public key, and tell people to install it by hand: anyone holding the old key can make older apps install a program of their choice.
