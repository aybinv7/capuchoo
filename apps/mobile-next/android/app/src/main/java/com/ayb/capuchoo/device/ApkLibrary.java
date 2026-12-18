package com.ayb.capuchoo.device;

import android.content.Context;
import android.content.pm.PackageInfo;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The phone's APK library: files that stay until the person deletes them, so installing again -
 * after a refusal, a conflict, an uninstall - never downloads again.
 *
 * A download streams into `<key>.apk.part` while hashing. An interrupted one resumes with a Range
 * request after re-hashing the bytes already on disk; a server that ignores the range answers 200
 * and the part is restarted from zero. A link that expired answers 403 or 410, which is reported
 * as `expired` so the caller can fetch a fresh link and resume the same part. A file whose digest
 * differs from the server's, or that Android cannot read as an APK, is deleted before anything can
 * open it.
 */
final class ApkLibrary {
    interface Progress {
        void report(String key, long bytes, long total);
    }

    static final class ExpiredLink extends IOException {
        ExpiredLink(int status) {
            super("The download link expired (" + status + ")");
        }
    }

    private static final int BUFFER = 64 * 1024;
    private static final long PROGRESS_EVERY_MS = 150;
    private static final int TIMEOUT_MS = 30_000;

    private final Context context;
    private final Map<String, Boolean> cancelled = new ConcurrentHashMap<>();

    ApkLibrary(Context context) {
        this.context = context;
    }

    File directory() {
        File base = context.getExternalFilesDir("apks");
        File dir = base != null ? base : new File(context.getFilesDir(), "apks");
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Could not create " + dir);
        return dir;
    }

    static String safe(String key) {
        return key.replaceAll("[^A-Za-z0-9_-]", "_");
    }

    File target(String key) {
        return new File(directory(), safe(key) + ".apk");
    }

    File partial(String key) {
        return new File(directory(), safe(key) + ".apk.part");
    }

    void cancel(String key) {
        cancelled.put(key, true);
    }

    boolean delete(String key) {
        boolean part = partial(key).delete();
        boolean done = target(key).delete();
        return part || done;
    }

    long freeBytes() {
        return directory().getUsableSpace();
    }

    JSObject describe(String key) {
        JSObject state = new JSObject();
        File done = target(key);
        File part = partial(key);
        state.put("key", key);
        state.put("ready", done.exists());
        state.put("path", done.exists() ? done.getAbsolutePath() : null);
        state.put("partialBytes", part.exists() ? part.length() : 0);
        return state;
    }

    JSObject download(String key, String url, String expectedSha256, Progress progress) throws Exception {
        cancelled.remove(key);
        File part = partial(key);
        File target = target(key);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long offset = part.exists() ? hashInto(digest, part) : 0;

        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        if (offset > 0) connection.setRequestProperty("Range", "bytes=" + offset + "-");
        long received = offset;
        try {
            int status = connection.getResponseCode();
            if (status == 403 || status == 410) throw new ExpiredLink(status);
            if (status == 416) {
                part.delete();
                throw new IOException("The partial file no longer matches the server's; download it again");
            }
            if (status < 200 || status >= 300) throw new IOException("The download answered " + status);
            boolean resumed = status == 206 && offset > 0;
            if (!resumed && offset > 0) {
                digest.reset();
                received = 0;
            }
            long length = connection.getContentLengthLong();
            long total = length > 0 ? length + (resumed ? offset : 0) : -1;
            long lastReport = 0;
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(part, resumed)) {
                byte[] buffer = new byte[BUFFER];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (Boolean.TRUE.equals(cancelled.get(key))) throw new IOException("cancelled");
                    output.write(buffer, 0, read);
                    digest.update(buffer, 0, read);
                    received += read;
                    long now = System.currentTimeMillis();
                    if (now - lastReport >= PROGRESS_EVERY_MS) {
                        lastReport = now;
                        progress.report(key, received, total);
                    }
                }
                output.getFD().sync();
            }
            progress.report(key, received, total > 0 ? total : received);
        } finally {
            connection.disconnect();
            cancelled.remove(key);
        }

        String sha256 = Signatures.hex(digest.digest());
        if (expectedSha256 != null && !expectedSha256.isEmpty() && !expectedSha256.equalsIgnoreCase(sha256)) {
            part.delete();
            throw new SecurityException("The downloaded file does not match the checksum the server recorded, so it was deleted.");
        }
        if (target.exists()) target.delete();
        if (!part.renameTo(target)) throw new IOException("Could not move the download into place");

        PackageInfo archive = PackageQueries.archive(context.getPackageManager(), target);
        if (archive == null) {
            target.delete();
            throw new IOException("The download is not an APK this phone can read, so it was deleted.");
        }

        JSObject result = new JSObject();
        result.put("key", key);
        result.put("path", target.getAbsolutePath());
        result.put("bytes", received);
        result.put("sha256", sha256);
        result.put("packageName", archive.packageName);
        result.put("versionName", archive.versionName);
        result.put("versionCode", PackageQueries.versionCode(archive));
        String certificate = Signatures.certificateSha256(archive);
        if (certificate != null) result.put("signingCertSha256", certificate);
        return result;
    }

    private static long hashInto(MessageDigest digest, File file) throws IOException {
        long total = 0;
        try (InputStream input = new FileInputStream(file)) {
            byte[] buffer = new byte[BUFFER];
            int read;
            while ((read = input.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
                total += read;
            }
        }
        return total;
    }
}
