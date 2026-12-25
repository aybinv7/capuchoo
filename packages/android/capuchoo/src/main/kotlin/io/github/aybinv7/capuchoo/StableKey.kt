package io.github.aybinv7.capuchoo

import java.security.MessageDigest
import java.util.Locale

/** An id a known Android 2.2 bug gave to every phone, still shipped by some ROMs. */
private const val SHARED_ID = "9774d56d682e549c"

private val IDENTIFIES_NOTHING = Regex("0+|unknown|$SHARED_ID")

/**
 * The key two installs of one app on one phone have in common, so a reinstall is not a new device;
 * null when `ANDROID_ID` identifies nothing. Computed like `stableKeyOf` in @capuchoo/updater.
 *
 * Hashed with the application id, so `ANDROID_ID` never leaves the phone, two apps cannot be
 * correlated through it, and two flavours installed side by side stay two devices.
 */
internal fun stableKeyOf(applicationId: String, androidId: String?): String? {
    val id = androidId?.trim()?.lowercase(Locale.ROOT).orEmpty()
    if (applicationId.isEmpty() || id.isEmpty() || IDENTIFIES_NOTHING.matches(id)) return null
    return MessageDigest.getInstance("SHA-256")
        .digest("$applicationId:$id".toByteArray())
        .joinToString("") { "%02x".format(Locale.ROOT, it) }
}
