# Component manifest key

The app updates yt-dlp (and later Deno) without an app release (DL-02). It trusts a new version only when the component manifest is signed with the key in `deps/manifest.pub`, which is compiled into the app. The `yt-dlp-watch.yml` workflow signs the manifest with the secret half of that key, stored in the `MANIFEST_SIGNING_KEY` repository secret.

These steps are for the maintainer only. Commands are for PowerShell on Windows, from the repository root, with the toolchain from `DEVELOPMENT.md` installed and `gh` signed in (`gh auth status`).

## 1. Make the key pair

```powershell
New-Item -ItemType Directory -Force $HOME\.socle-keys | Out-Null
cargo run -p socle-net --features keygen --bin manifest-key -- $HOME\.socle-keys\manifest-secret.key
```

The tool writes the public key into `deps/manifest.pub` and the secret key into the file given. It refuses a path inside the repository and a file that already exists, and prints nothing secret. The secret key has no password, so the workflow can sign without a prompt.

## 2. Commit the public key

```powershell
git switch -c chore/manifest-key origin/dev
git add deps/manifest.pub
git commit -m "chore(deps): component manifest public key"
git push -u origin chore/manifest-key
gh pr create --base dev --title "chore(deps): component manifest public key" --body "The key that signs the component manifest; the secret is set as MANIFEST_SIGNING_KEY."
```

Merge it into `dev` before the workflow runs: the workflow checks its signature against `deps/manifest.pub` on its branch.

## 3. Store the secret key on GitHub

```powershell
Get-Content -Raw $HOME\.socle-keys\manifest-secret.key | gh secret set MANIFEST_SIGNING_KEY --repo ramzy-iam/socle-tools
gh secret list --repo ramzy-iam/socle-tools
```

The content goes from the file to GitHub without being shown. `MANIFEST_SIGNING_KEY` must appear in the list.

## 4. Keep an offline copy

GitHub never shows a secret again. Put a copy of `manifest-secret.key` in a password manager or on a USB key kept aside. Not in a synced folder, an email, a chat or the repository: the file has no password.

## 5. Delete the file from the computer

```powershell
Remove-Item $HOME\.socle-keys\manifest-secret.key
```

## 6. Check (optional)

Run the workflow once by hand, then look at the `components` release:

```powershell
gh workflow run yt-dlp-watch.yml --repo ramzy-iam/socle-tools --ref dev
gh run watch --repo ramzy-iam/socle-tools
gh release view components --repo ramzy-iam/socle-tools
```

The release holds `manifest.json` and `manifest.json.minisig`. The app picks them up at its next daily check.

## Replacing the key

Apps already installed only trust the key they were built with. After a new key:

1. Steps 1 to 5 with the new key (step 1 needs the old secret file gone or another path).
2. Release an app version built with the new `deps/manifest.pub`.
3. Until people install it, older apps ignore the new manifests and keep the yt-dlp they have: downloads keep working, but without updates.

If the secret key leaked, replace it at once: anyone holding it can make the app accept a program of their choice.
