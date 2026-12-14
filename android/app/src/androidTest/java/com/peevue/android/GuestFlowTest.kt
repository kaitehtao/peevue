package com.peevue.android

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test

class GuestFlowTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    @Test
    fun openAccountAsGuest() {
        ui.onNodeWithContentDescription("Account and messages").performClick()
        ui.onNodeWithText("Welcome to PEEVUE").assertIsDisplayed()
        ui.onNodeWithText("Sign in").assertIsNotEnabled()
        ui.onNodeWithText("Privacy policy").performScrollTo().assertIsDisplayed()
    }

    // Requires the public feed. No login, production writes, camera or GPS.
    @Test
    fun draftAndDiscard() {
        ui.waitUntil(60000) {
            ui.onAllNodesWithText("Review").fetchSemanticsNodes().isNotEmpty()
        }
        ui.onNodeWithText("Review").performClick()
        ui.onNodeWithText("Camera").assertExists()
        ui.onNodeWithText("4").performScrollTo().performClick()
        ui.onNodeWithText("Cleanliness: 4/5").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("Submit for review").assertIsNotEnabled()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithText("Keep editing").performClick()
        ui.onNodeWithText("Cleanliness: 4/5").assertExists()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithText("Discard").performClick()
        ui.onNodeWithText("Take a photo").assertIsDisplayed()
    }
}
