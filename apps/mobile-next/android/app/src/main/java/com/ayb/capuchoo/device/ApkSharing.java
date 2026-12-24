package com.ayb.capuchoo.device;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;

/**
 * Hands a downloaded APK to Android's share sheet as a content URI, so the app that receives it
 * reads the library's own file: nothing is copied, whatever its size. `fileName` is what the other
 * side sees, since the file itself is named after its key.
 */
final class ApkSharing {
    private static final String APK_TYPE = "application/vnd.android.package-archive";

    private ApkSharing() {}

    static void share(Activity activity, File apk, String fileName, String title) {
        Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk, fileName);
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType(APK_TYPE)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_SUBJECT, title)
            .putExtra(Intent.EXTRA_TITLE, title)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        // The chooser passes the read permission on through ClipData, not through EXTRA_STREAM.
        send.setClipData(ClipData.newRawUri(fileName, uri));
        activity.startActivity(Intent.createChooser(send, title));
    }
}
