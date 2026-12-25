package io.github.aybinv7.capuchoo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StableKeyTest {
    private val androidId = "4f1d2c3b4a596877"

    @Test
    fun `matches the key @capuchoo-updater computes for the same phone and app`() {
        assertEquals(
            "17d0964a625257553d5f6b870e35e8e18d6ef1b0e9ab3853f83a73dfc6e9c704",
            stableKeyOf("com.acme.app", androidId),
        )
        assertEquals(stableKeyOf("com.acme.app", androidId), stableKeyOf("com.acme.app", " 4F1D2C3B4A596877 "))
        assertNotEquals(stableKeyOf("com.acme.app", androidId), stableKeyOf("com.acme.app.dev", androidId))
    }

    @Test
    fun `refuses ids that many phones share`() {
        for (id in listOf(null, "", "unknown", "0000000000000000", "9774d56d682e549c"))
            assertNull(stableKeyOf("com.acme.app", id))
        assertNull(stableKeyOf("", androidId))
    }
}
