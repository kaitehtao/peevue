package com.peevue.android

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import org.json.*

@Composable
fun AccountPage(store: Store, navigate: (String) -> Unit) {
    val ctx = LocalContext.current
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf(false) }
    Page {
        Panel {
            if (store.user == null) {
                Heading("Welcome to PEEVUE")
                Hint(
                    "Browse and review as a guest. Sign in with an existing PEEVUE account to manage reviews and messages. Sign in again after the app process closes."
                )
                Field("Email address", email) { email = it }
                OutlinedTextField(
                    password,
                    { password = it },
                    Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text("Password") },
                    visualTransformation = PasswordVisualTransformation(),
                )
                Action("Sign in", !store.busy && password.isNotBlank() && email.isNotBlank()) {
                    store.run {
                        try {
                            store.user = store.api.login(email, password)
                            store.accepted = false
                            store.profileName =
                                store
                                    .privateCall("profile")
                                    .optJSONObject("profile")
                                    ?.s("display_name") ?: "Guest"
                        } finally {
                            password = ""
                        }
                    }
                }
                TextButton({ ctx.open("$SITE/account") }) { Text("Manage account on peevue.com") }
            } else {
                Heading("My PEEVUE")
                key(store.user) { ReviewActivity(store, navigate) }
                Action("My profile") { navigate("Profile") }
                Action("My reviews and photos") { navigate("My reviews") }
                Action("Messages · ${store.unread.size} unread") { navigate("Messages") }
                TextButton({ store.clearAccount() }, enabled = !store.busy) { Text("Sign out") }
                TextButton({ confirm = true }, enabled = !store.busy) {
                    Text("Delete account", color = MaterialTheme.colorScheme.error)
                }
            }
        }
        Panel {
            Heading("On this device")
            Hint(
                "Favorites and hidden reviews stay on this device. Hiding an author here does not block private messages."
            )
            if (store.hidden.isNotEmpty() || store.muted.isNotEmpty())
                TextButton({
                    store.local("hidden", emptySet())
                    store.local("muted", emptySet())
                }) {
                    Text("Restore hidden reviews and authors")
                }
            Heading("Privacy on Android")
            Hint(
                "With permission, PEEVUE uses your location while you use the app to sort places and suggest a business after a photo. Android’s address service may process your coordinates. You can enter a place manually."
            )
            Hint(
                "The map requests tiles from OpenStreetMap for the area you view. Photo uploads are re-encoded without the original location metadata. The venue and address you submit can appear publicly after moderation."
            )
            TextButton({ ctx.open("$SITE/privacy") }) { Text("Privacy policy") }
            TextButton({ ctx.open("mailto:kai@lifetopia.com") }) { Text("Contact support") }
            TextButton({ ctx.open("https://www.openstreetmap.org/copyright") }) {
                Text("Map data © OpenStreetMap contributors")
            }
        }
    }
    if (confirm)
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Permanently delete your account?") },
            text = {
                Text(
                    "This removes your shared account, reviews, photos, profile and conversations from PEEVUE on every device. Guest reviews remain. This cannot be undone. You must have signed in within 15 minutes."
                )
            },
            dismissButton = { TextButton({ confirm = false }) { Text("Cancel") } },
            confirmButton = {
                TextButton({
                    confirm = false
                    store.run {
                        store.privateCall(
                            "me/delete",
                            json("account" to store.user, "confirmation" to "DELETE").body(),
                        )
                        store.clearAccount(true)
                        store.reload()
                        store.notice = "Account deleted"
                    }
                }) {
                    Text("Permanently delete")
                }
            },
        )
}

@Composable
fun Load(store: Store, path: String, version: Int = 0, content: @Composable (JSONObject) -> Unit) {
    var result by remember(path, version) { mutableStateOf<JSONObject?>(null) }
    var failed by remember(path, version) { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(path, version, attempt) {
        failed = false
        try {
            result = store.privateCall(path)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            failed = true
        }
    }
    when {
        failed -> Action("Couldn’t load. Retry") { attempt++ }
        result == null -> LinearProgressIndicator(Modifier.fillMaxWidth())
        else -> content(result!!)
    }
}

@Composable
fun Profile(store: Store) {
    var version by remember { mutableIntStateOf(0) }
    Load(store, "profile", version) { data ->
        val profile = data.optJSONObject("profile") ?: JSONObject()
        var name by remember { mutableStateOf(profile.s("display_name")) }
        var bio by remember { mutableStateOf(profile.s("bio")) }
        var public by remember { mutableStateOf(profile.optBoolean("is_public")) }
        var messages by remember { mutableStateOf(profile.optBoolean("allow_messages")) }
        var contact by remember { mutableStateOf(profile.optBoolean("share_email")) }
        var remove by remember { mutableStateOf(false) }
        var images by remember { mutableStateOf(emptyList<ByteArray>()) }
        Page {
            Panel {
                Heading("Profile photo")
                if (images.isEmpty() && data.s("avatarUrl").isNotBlank()) {
                    if (!remove) Picture(data.s("avatarUrl"), "Profile photo", Modifier.size(94.dp))
                    Check("Remove existing photo", remove) { remove = it }
                }
                Photos(store, images, max = 1, camera = false, onChange = { images = it })
                Field("Display name", name) { name = it }
                Field("About me", bio, 6) { bio = it }
            }
            Panel {
                Check("Public profile", public) {
                    public = it
                    if (!it) {
                        messages = false
                        contact = false
                    }
                }
                Hint(
                    "A public profile shows your photo, display name, bio and approved review history."
                )
                if (public) {
                    Check("Allow private messages", messages) { messages = it }
                    if (profile.optBoolean("share_email"))
                        Check("Show my email publicly", contact) { contact = it }
                }
                Rules(store)
                Action(
                    "Save profile",
                    store.accepted &&
                        !store.busy &&
                        name.trim().length in 2..50 &&
                        bio.length <= 500,
                ) {
                    store.run {
                        val payload =
                            json(
                                "display_name" to name.trim(),
                                "bio" to bio,
                                "is_public" to public,
                                "allow_messages" to (public && messages),
                                "share_email" to (public && contact),
                                "remove_photo" to remove,
                            )
                        store.privateCall("profile", multipart("profile", payload, images))
                        store.profileName = name.trim()
                        version++
                        store.notice = "Profile saved"
                    }
                }
            }
        }
    }
}

fun editPayload(
    item: JSONObject,
    stars: Int,
    text: String,
    name: String,
    keep: Set<String>,
): JSONObject {
    val keys = item.strings("photo_keys")
    require(keys.containsAll(keep) && keep.size <= 5)
    return json(
        "id" to item.s("id"),
        "updatedAt" to item.s("updated_at"),
        "rating" to stars,
        "body" to summary(stars, text),
        "name" to name,
        "visited" to item.s("visited"),
        "passcode" to item.s("passcode"),
        "keepPhotos" to JSONArray(keys.filter { it in keep }),
    )
}

@Composable
fun History(store: Store) {
    var version by remember { mutableIntStateOf(0) }
    var editing by remember { mutableStateOf<JSONObject?>(null) }
    val item = editing
    if (item != null) {
        BackHandler { if (!store.busy) editing = null }
        var name by remember { mutableStateOf(item.s("display_name")) }
        var rating by remember { mutableIntStateOf(item.optInt("rating")) }
        var notes by remember {
            mutableStateOf(
                item.s("body").removePrefix("Cleanliness: $rating/5").removePrefix(" · ")
            )
        }
        var keep by remember { mutableStateOf(item.strings("photo_keys").toSet()) }
        var images by remember { mutableStateOf(emptyList<ByteArray>()) }
        var agree by remember { mutableStateOf(false) }
        Page {
            TextButton({ editing = null }, enabled = !store.busy) { Text("Back to history") }
            Panel {
                Rating(rating) { rating = it }
                Field("Public display name", name) { name = it }
                Field("Optional comment", notes, 6) { notes = it }
                Hint(summary(rating, notes))
                item.strings("photo_keys").forEachIndexed { i, k ->
                    item.strings("photos").getOrNull(i)?.let {
                        Picture(it, "Photo ${i+1}", Modifier.size(100.dp))
                    }
                    Check("Keep photo ${i+1}", k in keep) {
                        if (!it) keep = keep - k
                        else if (keep.size + images.size < 5) keep = keep + k
                    }
                }
                Photos(store, images, max = 5 - keep.size, onChange = { images = it })
                Hint(
                    "Empty restrooms only. Editing an approved review hides it until it’s approved again. Admin edits can publish immediately."
                )
                Rules(store)
                Check("I agree to publish these changes.", agree) { agree = it }
                Action(
                    "Save changes",
                    store.accepted &&
                        agree &&
                        !store.busy &&
                        name.trim().length in 2..50 &&
                        summary(rating, notes).length <= 1500,
                ) {
                    store.run {
                        store.privateCall(
                            "reviews/edit",
                            multipart("edit", editPayload(item, rating, notes, name, keep), images),
                        )
                        editing = null
                        version++
                        store.reload()
                        store.notice = "Changes received"
                    }
                }
            }
        }
    } else
        Load(store, "me", version) { data ->
            Page {
                if (data.rows("reviews").isEmpty())
                    Hint("Reviews you submit while signed in will appear here.")
                data.rows("reviews").forEach { r ->
                    Panel {
                        Heading(
                            (r.optJSONObject("proposed_venue") ?: r.optJSONObject("venues"))?.s(
                                "name"
                            ) ?: "Bathroom review"
                        )
                        Hint(r.s("visited") + " · " + r.s("status") + " · " + r.s("rating") + "/5")
                        Text(r.s("body"))
                        if (r.s("moderation_note").isNotBlank()) Hint(r.s("moderation_note"))
                        TextButton({ editing = r }) { Text("Edit review and photos") }
                    }
                }
            }
        }
}

@Composable
fun Inbox(store: Store) {
    var version by remember { mutableIntStateOf(0) }
    var chat by remember { mutableStateOf<JSONObject?>(null) }
    val person = chat
    if (person != null) {
        BackHandler { if (!store.busy) chat = null }
        val id = person.s("user_id")
        val letters = store.letters.filter { it.s("sender") == id || it.s("recipient") == id }
        var text by remember { mutableStateOf("") }
        var block by remember { mutableStateOf(false) }
        var report by remember { mutableStateOf("") }
        var reason by remember { mutableStateOf("") }
        Page {
            TextButton({ chat = null }, enabled = !store.busy) { Text("All conversations") }
            Panel {
                Heading(person.s("display_name"))
                if (person.s("bio").isNotEmpty()) Hint(person.s("bio"))
                if (
                    store.blocks.none { it.s("user_id") == id } &&
                        person.optBoolean("allow_messages", true)
                ) {
                    Field("Private message", text, 5) { text = it }
                    Rules(store)
                    Action("Send", store.accepted && text.trim().length in 1..2000 && !store.busy) {
                        store.run {
                            store.privateCall(
                                "messages",
                                json("action" to "send", "recipient" to id, "body" to text.trim())
                                    .body(),
                            )
                            text = ""
                            store.refreshMail()
                        }
                    }
                } else Hint("Messaging unavailable")
                TextButton({ block = true }) { Text("Block member") }
            }
            if (store.unread.any { it.s("sender") == id })
                TextButton({
                    store.run {
                        for (msg in store.unread.filter { it.s("sender") == id }) {
                            store.privateCall(
                                "messages",
                                json("action" to "read", "id" to msg.s("id")).body(),
                            )
                        }
                        store.refreshMail()
                    }
                }) {
                    Text("Mark as read")
                }
            letters.forEach { m ->
                Panel {
                    val incoming = m.s("sender") == id
                    Hint(
                        (if (incoming) person.s("display_name") else "You") +
                            " · " +
                            m.s("created_at").take(16).replace('T', ' ') +
                            " UTC"
                    )
                    Text(m.s("body"))
                    if (incoming)
                        TextButton({
                            reason = ""
                            report = m.s("id")
                        }) {
                            Text("Report message")
                        }
                }
            }
        }
        if (block)
            AlertDialog(
                onDismissRequest = { block = false },
                title = { Text("Block this member?") },
                text = { Text("This stops new messages and removes follows across PEEVUE.") },
                dismissButton = { TextButton({ block = false }) { Text("Cancel") } },
                confirmButton = {
                    TextButton({
                        block = false
                        store.run {
                            store.privateCall(
                                "social",
                                json("action" to "block", "target" to id).body(),
                            )
                            store.blocks = store.blocks + person
                            chat = null
                            version++
                        }
                    }) {
                        Text("Block")
                    }
                },
            )
        if (report != "")
            AlertDialog(
                onDismissRequest = { report = "" },
                title = { Text("Report to moderators") },
                text = {
                    Column {
                        Hint("Moderators can read this message.")
                        Field("Reason (5–500 characters)", reason, 4) { reason = it }
                    }
                },
                dismissButton = { TextButton({ report = "" }) { Text("Cancel") } },
                confirmButton = {
                    TextButton(
                        {
                            val payload =
                                json("action" to "report", "id" to report, "reason" to reason)
                            store.run {
                                store.privateCall("messages", payload.body())
                                report = ""
                                store.notice = "Report sent"
                            }
                        },
                        enabled = !store.busy && reason.trim().length in 5..500,
                    ) {
                        Text("Report")
                    }
                },
            )
    } else {
        var query by rememberSaveable { mutableStateOf("") }
        LaunchedEffect(version) {
            try {
                store.refreshMail()
            } catch (_: java.io.IOException) {
                store.notice = "Unable to refresh your inbox."
            }
        }
        Load(store, "members", version) { data ->
            val ids =
                store.letters
                    .map { if (it.s("sender") == store.user) it.s("recipient") else it.s("sender") }
                    .distinct()
            val people =
                (data.rows("members") + store.mail.rows("profiles"))
                    .distinctBy { it.s("user_id") }
                    .filter { p ->
                        p.s("user_id") != store.user &&
                            p.s("user_id") !in store.muted &&
                            p.s("display_name").contains(query, true) &&
                            store.blocks.none { it.s("user_id") == p.s("user_id") }
                    }
                    .sortedBy {
                        ids.indexOf(it.s("user_id")).let { i -> if (i < 0) Int.MAX_VALUE else i }
                    }
            Page {
                Heading("Inbox · ${store.unread.size} unread")
                Hint(
                    "Both members must enable messages on public profiles. Verify your email before sending. Alerts appear while the app is open."
                )
                Field("Find a member", query) { query = it }
                TextButton({ version++ }) { Text("Refresh") }
                if (people.isEmpty()) Hint("No matching members yet.")
                people.forEach { p ->
                    val id = p.s("user_id")
                    Panel {
                        if (p.optBoolean("hasAvatar"))
                            Picture("$SITE/api/members/$id/avatar", "Profile", Modifier.size(58.dp))
                        val count = store.unread.count { it.s("sender") == id }
                        TextButton({ chat = p }) {
                            Text(
                                p.s("display_name") +
                                    if (count > 0) " · $count unread"
                                    else if (id in ids) " · Conversation" else ""
                            )
                        }
                        if (p.s("bio").isNotBlank()) Hint(p.s("bio"))
                        ReportContent(store, "member", id)
                    }
                }
                store.blocks.forEach { p ->
                    TextButton({
                        store.run {
                            store.privateCall(
                                "social",
                                json("action" to "unblock", "target" to p.s("user_id")).body(),
                            )
                            version++
                        }
                    }) {
                        Text("Unblock " + p.s("display_name"))
                    }
                }
            }
        }
    }
}
