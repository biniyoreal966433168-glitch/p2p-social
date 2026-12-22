# Native P2P Social Terminal integration

## Imported upstream source

- Upstream: https://github.com/termux/termux-app
- Pinned revision: e61a5bec9cb0a4b69476c35d08381a3ab94c6c4d
- Import path: vendor/termux-app
- License: GPL-3.0-only for the Termux application, with stated exceptions for the terminal emulator libraries. Review upstream LICENSE.md and all dependency licenses before distribution.

## Integration status

This commit vendors the official Termux application source as a pinned Git submodule and makes CI check out submodules. It does **not** yet embed or execute the Termux runtime inside the P2P Social APK.

The current P2P Social Android app uses application ID `com.p2psocial.app`. Termux's app and package environment contain assumptions about the `com.termux` package identity and filesystem locations, including paths used by installed binaries. Merely adding the Java/Kotlin source or terminal emulator library will not create an independent shell environment.

## Required implementation phases

1. Audit upstream source, licenses, Android manifest, services, bootstrap installer, native libraries and package-path assumptions.
2. Build a P2P Social fork with a unique app identity and consistently patched private prefix/home paths.
3. Build and package the ARM64 bootstrap for Android (the user's Galaxy A23 5G is ARM64), verifying checksums and upstream provenance.
4. Replace the current external RUN_COMMAND bridge with an app-private process/session service. Do not expose arbitrary shell execution to WebView JavaScript.
5. Add a strict command allowlist, authenticated native bridge, private secret storage, process lifecycle controls, logs and health checks.
6. Integrate PostgreSQL, Cloudflared and Bicycle only after each dependency has been built/tested for the app's Android ABI and private filesystem.
7. Build the APK and test installation, first-run bootstrap, shell commands, background behavior and process recovery on a physical Android 14 device.

## Safety constraints

- Never put wallet mnemonics, signing keys, API secrets or .env contents in HTML, JavaScript, public repository files or logs.
- Do not expose a public Cloudflare tunnel to an unauthenticated Bicycle API.
- Do not enable live withdrawals or sweeps until authentication, idempotency, signer isolation and audit logging are tested.
- Android may suspend or kill long-running processes; a phone runtime cannot promise VPS-like uptime.

## Build

The existing Android workflow checks out this submodule for source inspection. The current APK build remains the existing P2P Social wrapper until the phases above are implemented and verified.
