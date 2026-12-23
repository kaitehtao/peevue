package com.peevue.android

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Rule
import org.junit.Test

class GuestFlowTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    private fun preview(name: String) {
        if (InstrumentationRegistry.getArguments().getString("preview") != "true") return
        ui.waitForIdle()
        val screenshot = ui.onRoot().captureToImage().asAndroidBitmap()
        File(ui.activity.filesDir, "$name.png").outputStream().use {
            check(screenshot.compress(Bitmap.CompressFormat.PNG, 100, it))
        }
    }

    @Test
    fun openAccountAsGuest() {
        ui.onNodeWithText("Profile").performClick()
        ui.onNodeWithText("Welcome to PEEVUE").assertIsDisplayed()
        ui.onNodeWithText("Sign in").assertIsNotEnabled()
        preview("account")
        ui.onNodeWithText("Privacy policy").performScrollTo().assertIsDisplayed()
    }

    // Requires the public feed. No login, production writes, camera or GPS.
    @Test
    fun draftAndDiscard() {
        val retry = "Couldn’t refresh. Tap to retry."
        fun awaitFeed() {
            ui.waitUntil(75000) {
                ui.onAllNodesWithText("Review").fetchSemanticsNodes().isNotEmpty() ||
                    ui.onAllNodesWithText(retry).fetchSemanticsNodes().isNotEmpty()
            }
        }
        awaitFeed()
        if (ui.onAllNodesWithText(retry).fetchSemanticsNodes().isNotEmpty()) {
            ui.onNodeWithText(retry).performClick()
            ui.waitUntil(75000) {
                ui.onAllNodesWithText("Review").fetchSemanticsNodes().isNotEmpty() ||
                    ui.onAllNodes(
                            hasProgressBarRangeInfo(
                                androidx.compose.ui.semantics.ProgressBarRangeInfo.Indeterminate
                            )
                        )
                        .fetchSemanticsNodes()
                        .isEmpty()
            }
            awaitFeed()
        }
        preview("explore")
        ui.onNodeWithText("Review").performClick()
        ui.onNodeWithText("Camera").assertExists()
        preview("review")
        ui.onNodeWithText("Continue without photos").performScrollTo().performClick()
        ui.onNodeWithText("Confirm location").performScrollTo().performClick()
        ui.onNodeWithText("4").performScrollTo().performClick()
        ui.onNodeWithText("Cleanliness: 4/5").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("I agree to these community rules.").performScrollTo().performClick()
        ui.onNodeWithText("Community rules accepted for this session.").assertExists()
        ui.onNodeWithText("Submit for review").assertIsNotEnabled()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithText("Keep editing").performClick()
        ui.onNodeWithText("Cleanliness: 4/5").assertExists()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithText("Discard").performClick()
        ui.onNodeWithText("Review").assertIsDisplayed()
    }
}
