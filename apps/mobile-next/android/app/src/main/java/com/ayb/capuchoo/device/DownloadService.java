package com.ayb.capuchoo.device;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Keeps the process alive while an APK downloads, so leaving the app does not kill a 200 MB
 * transfer half way. It downloads nothing itself: the plugin's executor does, and this service only
 * holds the foreground slot under the download's own progress notification. The plugin starts it
 * with the download in front and stops it once nothing is left.
 */
public class DownloadService extends Service {
    private static final String EXTRA_KEY = "key";

    /**
     * Holds the foreground slot under `key`'s notification. Android refuses a foreground start from
     * the background; the download then carries on for as long as the app lives, as it did before.
     */
    static void hold(Context context, String key) {
        Intent intent = new Intent(context, DownloadService.class).putExtra(EXTRA_KEY, key);
        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (RuntimeException ignored) {
        }
    }

    static void release(Context context) {
        context.stopService(new Intent(context, DownloadService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String key = intent != null ? intent.getStringExtra(EXTRA_KEY) : null;
        DownloadNotifications notifications = CapuchooDevicePlugin.notifications();
        if (key == null || notifications == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        Notification notification = notifications.progress(key, 0, -1);
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            : 0;
        try {
            ServiceCompat.startForeground(this, DownloadNotifications.progressId(key), notification, type);
        } catch (RuntimeException refused) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
