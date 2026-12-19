package com.ayb.capuchoo.device;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Pause from a download's notification: the same cancel the library's Pause button sends. */
public class DownloadActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!DownloadNotifications.ACTION_PAUSE.equals(intent.getAction())) return;
        String key = intent.getStringExtra(DownloadNotifications.EXTRA_KEY);
        if (key != null) CapuchooDevicePlugin.cancelFromNotification(key);
    }
}
