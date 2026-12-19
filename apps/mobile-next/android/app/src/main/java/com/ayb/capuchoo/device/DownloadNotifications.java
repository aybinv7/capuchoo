package com.ayb.capuchoo.device;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The system's view of the APK library: one notification per download. While bytes move it shows
 * progress with Pause; once stopped it says so with Resume, and a finished one opens the library
 * to install. Resume opens the app rather than resuming in place - the download link is
 * short-lived and only the app, with the account's credentials, can fetch a fresh one.
 *
 * A download's progress and its outcome use two ids, so the outcome is never removed by the
 * foreground service letting go of the progress notification a moment later.
 */
final class DownloadNotifications {
    static final String CHANNEL = "downloads";
    static final String EXTRA_ACTION = "capuchoo.download.action";
    static final String EXTRA_KEY = "capuchoo.download.key";
    static final String ACTION_PAUSE = "com.ayb.capuchoo.device.PAUSE_DOWNLOAD";

    private static final long UPDATE_EVERY_MS = 600;

    private final Context context;
    private final NotificationManagerCompat manager;
    private final Map<String, String> titles = new ConcurrentHashMap<>();
    private final Map<String, Long> lastShown = new ConcurrentHashMap<>();

    DownloadNotifications(Context context) {
        this.context = context.getApplicationContext();
        this.manager = NotificationManagerCompat.from(this.context);
        ensureChannel();
    }

    static int progressId(String key) {
        return 0x40000 | (key.hashCode() & 0xffff);
    }

    static int outcomeId(String key) {
        return 0x50000 | (key.hashCode() & 0xffff);
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager system = context.getSystemService(NotificationManager.class);
        if (system == null || system.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel =
            new NotificationChannel(CHANNEL, "Downloads", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Builds downloading to this phone, and the ones that stopped");
        channel.setShowBadge(false);
        system.createNotificationChannel(channel);
    }

    private boolean allowed() {
        return manager.areNotificationsEnabled();
    }

    void begin(String key, String title) {
        titles.put(key, title != null && !title.isEmpty() ? title : "Build");
        lastShown.remove(key);
        manager.cancel(outcomeId(key));
    }

    Notification progress(String key, long bytes, long total) {
        int percent = total > 0 ? (int) Math.min(100, bytes * 100 / total) : 0;
        NotificationCompat.Builder builder = base(key)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setProgress(100, percent, total <= 0)
            .setContentText(total > 0 ? percent + "% · " + size(bytes) + " of " + size(total) : size(bytes))
            .addAction(0, "Pause", pauseIntent(key));
        return builder.build();
    }

    void showProgress(String key, long bytes, long total) {
        long now = System.currentTimeMillis();
        Long last = lastShown.get(key);
        if (last != null && now - last < UPDATE_EVERY_MS) return;
        lastShown.put(key, now);
        post(progressId(key), progress(key, bytes, total));
    }

    void showPaused(String key) {
        finish(key);
        post(outcomeId(key), base(key)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentText("Paused · tap Resume to continue where it stopped")
            .setAutoCancel(true)
            .addAction(0, "Resume", openIntent("resume", key))
            .build());
    }

    void showFailed(String key, String message) {
        finish(key);
        post(outcomeId(key), base(key)
            .setSmallIcon(android.R.drawable.stat_notify_error)
            .setContentText(message != null && !message.isEmpty() ? message : "The download stopped")
            .setAutoCancel(true)
            .addAction(0, "Resume", openIntent("resume", key))
            .build());
    }

    void showReady(String key) {
        finish(key);
        post(outcomeId(key), base(key)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentText("Downloaded · tap to install")
            .setContentIntent(openIntent("open", key))
            .setAutoCancel(true)
            .build());
    }

    void clear(String key) {
        finish(key);
        manager.cancel(outcomeId(key));
    }

    private void finish(String key) {
        lastShown.remove(key);
        manager.cancel(progressId(key));
    }

    private NotificationCompat.Builder base(String key) {
        return new NotificationCompat.Builder(context, CHANNEL)
            .setContentTitle(titles.getOrDefault(key, "Build"))
            .setContentIntent(openIntent("open", key))
            .setPriority(NotificationCompat.PRIORITY_LOW);
    }

    /**
     * Posts only while notifications are allowed. A permission revoked between the check and the
     * post throws; the library page still shows the download, so that is not worth failing it for.
     */
    private void post(int id, Notification notification) {
        if (!allowed()) return;
        try {
            manager.notify(id, notification);
        } catch (SecurityException ignored) {
        }
    }

    private PendingIntent pauseIntent(String key) {
        Intent intent = new Intent(context, DownloadActionReceiver.class)
            .setAction(ACTION_PAUSE)
            .putExtra(EXTRA_KEY, key);
        return PendingIntent.getBroadcast(
            context,
            progressId(key),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private PendingIntent openIntent(String action, String key) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch == null) launch = new Intent();
        launch
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_ACTION, action)
            .putExtra(EXTRA_KEY, key);
        int request = ("resume".equals(action) ? outcomeId(key) : progressId(key)) ^ action.hashCode();
        return PendingIntent.getActivity(
            context,
            request,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static String size(long bytes) {
        if (bytes < 1024 * 1024) return Math.max(1, bytes / 1024) + " KB";
        return String.format(java.util.Locale.ROOT, "%.1f MB", bytes / (1024.0 * 1024.0));
    }
}
