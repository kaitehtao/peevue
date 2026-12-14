package com.peevue.android

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.request.CachePolicy
import coil.request.ImageRequest
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject

@Composable
fun ReviewActivity(store: Store, navigate: (String) -> Unit) {
    var version by remember { mutableIntStateOf(0) }
    var info by remember { mutableStateOf<JSONObject?>(null) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(version) {
        try {
            info = store.privateCall("me/activity")
            failed = false
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { failed = true; info = null }
    }
    if (failed) TextButton({ version++ }) { Text("Retry review updates") }
    info?.let {
        if (it.s("standing") == "trusted") Text("Trusted contributor")
        if (it.s("standing") == "paused") Hint("Contributions paused. Contact PEEVUE support.")
        it.optJSONObject("latest")?.let { latest ->
            Hint("Latest review decision · " + latest.s("status"))
        }
        if (it.optBoolean("isAdmin")) {
            Action("Admin · ${it.optInt("pending")} pending reviews") { navigate("Admin") }
        }
    }
}

@Composable
fun Moderation(store: Store) {
    val context = LocalContext.current
    var version by remember { mutableIntStateOf(0) }
    var queue by remember { mutableStateOf<JSONObject?>(null) }
    var failed by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<JSONObject?>(null) }
    LaunchedEffect(version) {
        failed = false
        queue = null
        try { queue = store.privateCall("admin?view=mobile") }
        catch (e: CancellationException) { throw e }
        catch (_: Exception) { failed = true }
    }
    val review = selected
    if (review != null) {
        BackHandler { if (!store.busy) selected = null }
        InspectReview(store, review, { selected = null }) {
            selected = null
            queue = null
            version++
        }
        return
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Panel {
                Heading("Moderation")
                if (failed) Hint("Unable to load the queue. Check access and refresh.")
                else if (queue == null) LinearProgressIndicator()
                else Hint("${queue?.optInt("total")} pending · Oldest first")
                TextButton({ version++ }) { Text("Refresh queue") }
                TextButton({ context.open("$SITE/account") }) { Text("Community reports · Web sign-in") }
                TextButton({ context.open("$SITE/admin") }) { Text("Full moderation tools · Web sign-in") }
            }
        }
        items(queue?.rows("reviews").orEmpty(), key = { it.s("id") }) { row ->
            Panel {
                Heading(row.s("place").ifBlank { "Review on website" })
                Text(row.s("address"))
                Hint("${row.optInt("rating")}/5 · ${row.strings("photos").size} photos · ${row.s("visited")}")
                Action("Check submission") { selected = row }
            }
        }
    }
}

@Composable
private fun InspectReview(store: Store, row: JSONObject, back: () -> Unit, done: () -> Unit) {
    val context = LocalContext.current
    var name by remember { mutableStateOf(row.s("place")) }
    var address by remember { mutableStateOf(row.s("address")) }
    var room by remember { mutableStateOf(row.s("location")) }
    var note by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf(false) }
    var keepCode by remember { mutableStateOf(false) }
    var keep by remember { mutableStateOf(setOf<String>()) }
    var decision by remember { mutableStateOf("") }
    val keys = row.strings("photo_keys")
    Page {
        TextButton(back, enabled = !store.busy) { Text("Back to queue") }
        Panel {
            Heading("${row.optInt("rating")}/5 · ${row.s("display_name")}")
            Text(row.s("body"))
            Hint(row.s("visited"))
            Field("Business", name) { name = it }
            Field("Full address", address, 2) { address = it }
            Field("Bathroom location", room) { room = it }
            Text(row.s("gender"))
            if (row.s("yelp").isNotBlank()) Text(row.s("yelp"))
            Hint("Changes apply to the shared listing. Address corrections trigger a new map lookup.")
            if (row.s("passcode").isNotBlank())
                Check("Publish door code: " + row.s("passcode"), keepCode) { keepCode = it }
        }
        row.strings("photos").zip(keys).forEachIndexed { index, (url, key) ->
            Panel {
                var loaded by remember(key) { mutableStateOf(false) }
                var unavailable by remember(key) { mutableStateOf(false) }
                val request = remember(url) {
                    ImageRequest.Builder(context).data(url).diskCachePolicy(CachePolicy.DISABLED)
                        .memoryCachePolicy(CachePolicy.DISABLED).build()
                }
                AsyncImage(request, "Submission photo ${index+1}", Modifier.fillMaxWidth().height(320.dp),
                    contentScale = ContentScale.Fit, onSuccess = { loaded = true },
                    onError = { unavailable = true })
                if (loaded) Check("Include photo ${index+1}", key in keep) { keep = if (it) keep + key else keep - key }
                else if (unavailable) Hint("Photo unavailable. Refresh the queue.")
                else LinearProgressIndicator()
            }
        }
        Panel {
            Field("Note for the reviewer", note, 3) { note = it.take(500) }
            Check("I checked the text, place and selected photos for privacy and accuracy.", checked) { checked = it }
            Action("Approve · ${keep.size} photos", checked && !store.busy) { decision = "approved" }
            TextButton({ decision = "rejected" }, enabled = checked && !store.busy) { Text("Reject") }
        }
    }
    if (decision.isNotBlank()) {
        val publishing = decision == "approved"
        AlertDialog(
            onDismissRequest = { decision = "" },
            title = { Text("Confirm decision") },
            text = { Text(if (publishing) "Publish with ${keep.size} of ${keys.size} photos across PEEVUE? Unchecked photos will be excluded." else "Keep this submission off PEEVUE?") },
            dismissButton = { TextButton({ decision = "" }) { Text("Cancel") } },
            confirmButton = {
                TextButton({
                    val payload = json("id" to row.s("id"), "updatedAt" to row.s("updated_at"),
                        "status" to decision, "note" to note, "checked" to checked,
                        "photos" to JSONArray(keep.toList()), "keepPasscode" to keepCode,
                        "name" to name, "address" to address, "location" to room)
                    decision = ""
                    store.run {
                        if (!store.privateCall("admin?view=mobile", payload.body()).optBoolean("ok"))
                            throw Problem("Decision could not be confirmed. Refresh the queue.")
                        store.notice = if (publishing) "Review published." else "Review rejected."
                        done()
                    }
                }, enabled = !store.busy) { Text(if (publishing) "Publish" else "Reject") }
            }
        )
    }
}
