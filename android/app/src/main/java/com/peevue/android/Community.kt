package com.peevue.android

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.*
import androidx.compose.runtime.*

@Composable
fun Rules(store: Store) {
    if (!store.accepted) {
        Heading("Community rules")
        Hint(
            "Share honest experiences and only images you have permission to use. Restroom photos must show empty rooms. Check mirrors. No personal information, nudity, sexual content, child exploitation, threats, hate, harassment, illegal activity or spam. We may remove content or suspend accounts. Report violations from a review, profile or message."
        )
        Check("I agree to these community rules.", false) { if (it) store.accepted = true }
    } else Hint("Community rules accepted for this session.")
}

@Composable
fun ReportContent(store: Store, kind: String, id: String) {
    var open by remember(kind, id) { mutableStateOf(false) }
    var reason by remember(kind, id) { mutableStateOf("") }
    val options =
        listOf(
            "Privacy or people in photo",
            "Harassment or hate",
            "Sexual content",
            "Child safety",
            "Spam or misleading content",
            "Other unsafe content",
        )
    TextButton({
        reason = ""
        open = true
    }) {
        Text(if (kind == "review") "Report review or author" else "Report member")
    }
    if (open)
        AlertDialog(
            onDismissRequest = { open = false },
            title = { Text("Report to moderators") },
            text = {
                Column {
                    Hint(
                        "The moderation team receives the $kind ID and reason. The reported content will be hidden on this device."
                    )
                    Choice("Reason", reason.ifBlank { "Choose one" }, options) { reason = it }
                }
            },
            confirmButton = {
                TextButton(
                    {
                        store.run {
                            val response =
                                store.api.call(
                                    "/api/content-reports",
                                    json("kind" to kind, "target" to id, "reason" to reason).body(),
                                )
                            if (!response.optBoolean("ok"))
                                throw Problem("Report not confirmed. Please retry.")
                            if (kind == "review") store.local("hidden", store.hidden + id)
                            else store.local("muted", store.muted + id)
                            open = false
                            store.notice = "Report received by PEEVUE."
                        }
                    },
                    enabled = reason in options && !store.busy,
                ) {
                    Text("Send report")
                }
            },
            dismissButton = { TextButton({ open = false }) { Text("Cancel") } },
        )
}
