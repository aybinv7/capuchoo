package com.ayb.capuchoo.device;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.lang.ref.WeakReference;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

/**
 * `CapuchooDevice`: what a WebView cannot do for a tester's phone - read other apps' packages, keep
 * a library of downloaded APKs, install or uninstall one. The contract is
 * `src/shared/native/device.ts`. Downloading and installing are separate calls on purpose: an
 * install only ever reads a file that is already complete and verified.
 */
@CapacitorPlugin(name = "CapuchooDevice")
public class CapuchooDevicePlugin extends Plugin {
    private static WeakReference<CapuchooDevicePlugin> current = new WeakReference<>(null);
    private static volatile String pendingPackage = null;

    private final ExecutorService work = Executors.newFixedThreadPool(3);
    private ApkLibrary library;

    @Override
    public void load() {
        current = new WeakReference<>(this);
        library = new ApkLibrary(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        work.shutdownNow();
    }

    static void emitInstall(String packageName, String status, String message) {
        CapuchooDevicePlugin plugin = current.get();
        if (plugin == null) return;
        JSObject payload = new JSObject();
        payload.put("packageName", packageName != null ? packageName : pendingPackage);
        payload.put("status", status);
        if (message != null) payload.put("message", message);
        plugin.notifyListeners("installStatus", payload);
    }

    @PluginMethod
    public void packages(PluginCall call) {
        JSArray names = call.getArray("packageNames", new JSArray());
        JSONArray out = new JSONArray();
        try {
            for (int index = 0; index < names.length(); index++) {
                out.put(PackageQueries.describe(getContext().getPackageManager(), names.getString(index)));
            }
            JSObject result = new JSObject();
            result.put("packages", out);
            call.resolve(result);
        } catch (Exception error) {
            call.reject(error.getMessage(), error);
        }
    }

    @PluginMethod
    public void open(PluginCall call) {
        String packageName = call.getString("packageName");
        JSObject result = new JSObject();
        result.put("opened", packageName != null && PackageQueries.open(getContext(), packageName));
        call.resolve(result);
    }

    @PluginMethod
    public void download(PluginCall call) {
        String key = call.getString("key");
        String url = call.getString("url");
        if (key == null || url == null) {
            call.reject("download needs a key and a url");
            return;
        }
        String expected = call.getString("expectedSha256");
        work.execute(() -> {
            try {
                call.resolve(library.download(key, url, expected, (k, bytes, total) -> {
                    JSObject progress = new JSObject();
                    progress.put("key", k);
                    progress.put("bytes", bytes);
                    progress.put("total", total);
                    notifyListeners("downloadProgress", progress);
                }));
            } catch (ApkLibrary.ExpiredLink expired) {
                call.reject(expired.getMessage(), "expired", expired);
            } catch (SecurityException mismatch) {
                call.reject(mismatch.getMessage(), "checksum", mismatch);
            } catch (Exception error) {
                String code = "cancelled".equals(error.getMessage()) ? "cancelled" : "failed";
                call.reject(error.getMessage(), code, error);
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        String key = call.getString("key");
        if (key != null) library.cancel(key);
        call.resolve();
    }

    @PluginMethod
    public void deleteDownload(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("deleteDownload needs a key");
            return;
        }
        library.cancel(key);
        JSObject result = new JSObject();
        result.put("deleted", library.delete(key));
        call.resolve(result);
    }

    @PluginMethod
    public void files(PluginCall call) {
        JSArray keys = call.getArray("keys", new JSArray());
        JSONArray out = new JSONArray();
        try {
            for (int index = 0; index < keys.length(); index++) out.put(library.describe(keys.getString(index)));
            JSObject result = new JSObject();
            result.put("files", out);
            result.put("freeBytes", library.freeBytes());
            call.resolve(result);
        } catch (Exception error) {
            call.reject(error.getMessage(), error);
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("install needs a key");
            return;
        }
        File apk = library.target(key);
        if (!apk.exists()) {
            call.reject("The downloaded file is gone; download it again", "missing");
            return;
        }
        work.execute(() -> {
            try {
                android.content.pm.PackageInfo archive = PackageQueries.archive(getContext().getPackageManager(), apk);
                pendingPackage = archive != null ? archive.packageName : null;
                ApkInstaller.install(getContext(), apk);
                call.resolve();
            } catch (Exception error) {
                call.reject("Could not hand the file to Android: " + error.getMessage(), "failed", error);
            }
        });
    }

    @PluginMethod
    public void uninstall(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null) {
            call.reject("uninstall needs a packageName");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + packageName));
        startActivityForResult(call, intent, "uninstallClosed");
    }

    @ActivityCallback
    private void uninstallClosed(PluginCall call, ActivityResult ignored) {
        String packageName = call.getString("packageName");
        JSObject result = new JSObject();
        result.put("uninstalled", PackageQueries.installed(getContext().getPackageManager(), packageName) == null);
        call.resolve(result);
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(result);
    }

    /**
     * Whether this build carries a Firebase configuration. The google-services Gradle plugin writes
     * google_app_id only when google-services.json is present, and registering for push without it
     * throws inside Firebase on the plugin thread, which takes the whole app down.
     */
    @PluginMethod
    public void pushConfigured(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject result = new JSObject();
        result.put("configured", id != 0);
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
