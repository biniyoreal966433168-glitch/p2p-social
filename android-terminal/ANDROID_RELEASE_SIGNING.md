# Permanent Android release signing

The Social APK is now built as a signed release APK. Every future release must use the same keystore; changing it prevents Android from accepting an in-place update.

## 1. Create the release keystore once

On the Android phone in Termux (install Java first with `pkg install openjdk-17` if `keytool` is unavailable):

```sh
mkdir -p ~/p2p-social-signing
cd ~/p2p-social-signing
keytool -genkeypair -v \
  -keystore p2p-social-release.jks \
  -alias p2psocial-release \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=P2P Social, O=P2P Social, C=ET"
```

Choose strong passwords and keep them private. Do not lose this keystore or its passwords. Make at least two encrypted offline backups. Never commit the keystore to Git.

## 2. Encode the keystore

In the same Termux directory:

```sh
base64 p2p-social-release.jks | tr -d '\n'
```

Copy the complete output privately. It is the value for the first GitHub secret below. Do not paste it into a chat, issue, commit, or public file.

## 3. Add four GitHub Actions repository secrets

Open the repository on GitHub:
**Settings → Secrets and variables → Actions → New repository secret**

Create these exact names:

| Secret name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Complete Base64 output from step 2 |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password chosen in step 1 |
| `ANDROID_KEY_ALIAS` | `p2psocial-release` |
| `ANDROID_KEY_PASSWORD` | Key password chosen in step 1 |

Do not share the secret values with anyone.

## 4. Run the Android build

After all four secrets are saved, open **Actions → Build P2P Social Full Android APK → Run workflow**.

The workflow verifies the package ID, version code, alignment, and APK signature before publishing. The current app version is 1.1.0 (versionCode 10).

## Important

- The already-installed app must be signed with the same key as the new release to update in place. The new persistent key cannot match the old temporary debug key from builds #46/#50.
- Since you uninstalled the old app, install the first APK signed with this new permanent key. All later releases must keep using this same keystore.
- Keep the keystore and passwords backed up. If they are lost, future updates under this package identity may no longer be possible.
