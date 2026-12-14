# Database backups (free)

Every night at 02:00 India time, GitHub Actions (`.github/workflows/backup.yml`):
1. copies the whole Neon database with `pg_dump` (Postgres 18),
2. checks the copy contains the core tables,
3. encrypts it with your backup password (AES-256, `gpg`) **if** the optional `BACKUP_PASSPHRASE` secret is set. Without it the file is stored as is, protected by your Google account (turn on 2-Step Verification and never share the folder),
4. uploads it to Google Drive → `AlphaFitnessBackups/daily`. The first backup of each month is also kept in `monthly`.

Kept: about 30 daily copies plus 12 monthly copies. If a run fails, GitHub emails the repo owner.

## One-time setup

1. **Google Drive access (rclone).** On your computer:
   ```bash
   sudo apt install rclone
   rclone config create gdrive drive scope=drive.file
   ```
   A browser opens: pick the Google account whose Drive should hold the backups, then click Allow.
   `drive.file` means rclone can only see files it creates, not the rest of your Drive.
   Then copy the config as one line:
   ```bash
   base64 -w0 ~/.config/rclone/rclone.conf
   ```
2. **GitHub secrets.** In the repo: Settings → Secrets and variables → Actions → New repository secret:
   | Name | Value |
   |---|---|
   | `BACKUP_DATABASE_URL` | the `DATABASE_URL_UNPOOLED` value from `apps/api/.env` (direct, no `-pooler`) |
   | `BACKUP_PASSPHRASE` | *optional.* A backup password. If you add it, **save a copy: without it the backups can't be opened.** Leave it out for unencrypted backups. |
   | `RCLONE_CONFIG_B64` | the line printed by `base64 -w0 …` above |
3. **Test it.** Actions tab → *Nightly database backup* → **Run workflow**. It should finish green in about 1–2 minutes, and a file `alpha-fitness-….dump` (or `.dump.gpg` if encrypted) should appear in Drive.

## Restore

1. Download the `.dump` / `.dump.gpg` file (and its `.sha256`) from Drive.
2. Safest: in the Neon console create a new branch, and copy its direct connection string.
3. Run:
   ```bash
   tools/backup/restore.sh alpha-fitness-2026-12-15_0200.dump "postgresql://…direct…"
   ```
   (For a `.gpg` file it first asks for the backup password.) It shows how many tables it found and asks you to type YES.
4. Check the data on that branch, then point the app's `DATABASE_URL` at it (Render → Environment), or restore into production the same way.

Practise a restore into a test branch once every few months, so you know it works when you need it.
