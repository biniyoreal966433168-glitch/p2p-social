# P2P Social Engine Audit (Android / Termux)

This folder contains **diagnostic and test-only** tools for evaluating Bicycle, Cloudflared, and PostgreSQL before packaging them in the P2P Social Android app.

## Safety boundaries

- Run scripts locally on the Android device in Termux. GitHub cannot execute commands on the phone.
- Do not upload `.env`, wallet seeds, private keys, keystores, database files, PostgreSQL dumps, or raw logs containing credentials.
- Keep the original Bicycle executable and PostgreSQL data directory untouched.
- The CGO-disabled Bicycle build is written to a separate temporary test path; it never replaces the current executable.
- A successful Go build is not proof of Android runtime compatibility. Test the resulting binary on the target Android device.
- Do not bundle PostgreSQL's live data directory into the APK. Back it up locally, then migrate/restore into app-private storage with a tested restore procedure.

## Run the audit

From Termux:

```sh
cd ~/bicycle/bicycle-mainnet
bash /path/to/engine-audit/diagnose-termux.sh
```

If the scripts are checked out with the P2P Social repository, use the actual checkout path, for example:

```sh
bash ~/p2p-social/engine-audit/diagnose-termux.sh
```

## Test a pure-Go Bicycle build

```sh
cd ~/bicycle/bicycle-mainnet
bash ~/p2p-social/engine-audit/rebuild-bicycle-cgo0-test.sh
```

The script creates a separate test binary under `$TMPDIR` (or `/tmp`) and reports dynamic dependencies when `readelf` is available. It does not overwrite `bicycle-processor`.

## PostgreSQL backup

Use `backup-postgres-local.sh` only after confirming the correct PostgreSQL data directory and that the server is running. The dump is stored locally with restrictive permissions. Keep it out of GitHub and APK assets.

## APK integration status

These scripts establish a safe audit workflow. They do **not** yet embed the engines into the APK or grant the browser terminal native process control. That requires reviewing and updating the Android app's Kotlin service/bridge, packaging ABI-compatible executables and shared libraries, service lifecycle, foreground-service permissions, and app-private database migration. Do not advertise engines as bundled until on-device tests pass.

## Release gate

1. Preserve a verified PostgreSQL backup.
2. Identify the exact source of `libemulator.so` in the current Bicycle build.
3. Build a separate candidate with `CGO_ENABLED=0`.
4. Verify ELF architecture and dynamic dependencies.
5. Run the candidate on the target Android version.
6. Test Cloudflared and PostgreSQL independently.
7. Test app-private storage, process supervision, restart/reboot behavior, and clean shutdown.
8. Build and install a signed APK; verify existing release signing continuity before replacing an installed app.
